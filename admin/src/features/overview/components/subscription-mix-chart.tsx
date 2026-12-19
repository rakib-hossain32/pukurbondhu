"use client";

import type { ComponentProps } from "react";
import { Cell, LabelList, Pie, PieChart } from "recharts";
import { Badge } from "@/components/ui/badge";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import {
	type ChartConfig,
	ChartContainer,
	ChartLegend,
	ChartLegendContent,
	ChartTooltip,
	ChartTooltipContent,
} from "@/components/ui/chart";
import { formatFullCurrency } from "@/lib/formater";
import { cn } from "@/lib/utils";

export type SubscriptionSlice = {
	label: string;
	count: number;
	sharePct: number;
	color: string;
};

/**
 * Builds chart slices strictly from backend-provided plan counts and MRR.
 * The backend only supplies total MRR (not per-plan revenue), so the chart
 * shows subscription counts and labels the total MRR in the description.
 */
export function SubscriptionMixChart({
	byPlan,
	totalSubscriptions,
	activeMrrBdt,
	currency,
	className,
	...props
}: ComponentProps<typeof Card> & {
	byPlan: Record<string, number>;
	totalSubscriptions: number;
	activeMrrBdt: number;
	currency: string;
}) {
	const palette = [
		"var(--chart-1)",
		"var(--chart-4)",
		"var(--chart-3)",
		"var(--chart-5)",
		"var(--chart-2)",
	];

	const entries = Object.entries(byPlan)
		.filter(([, count]) => count > 0)
		.sort(([, a], [, b]) => b - a);

	const total = entries.reduce((sum, [, count]) => sum + count, 0);
	const slices: SubscriptionSlice[] = entries.map(([plan, count], index) => ({
		label: plan,
		count,
		sharePct: total > 0 ? Math.round((count / total) * 100) : 0,
		color: palette[index % palette.length] ?? palette[0],
	}));

	const chartConfig: ChartConfig = {
		share: { label: "Share" },
		...Object.fromEntries(
			slices.map((slice) => [
				slice.label,
				{ label: slice.label, color: slice.color },
			])
		),
	};

	return (
		<Card
			className={cn("flex flex-col shadow-none dark:ring-0", className)}
			{...props}
		>
			<CardHeader className="items-center space-y-1 pb-0 sm:items-start">
				<div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
					<CardTitle>Subscription mix</CardTitle>
					<Badge className="font-normal tabular-nums" variant="outline">
						{currency} MRR {formatFullCurrency(activeMrrBdt)}
					</Badge>
				</div>
				<CardDescription>
					{totalSubscriptions} subscriptions · {slices.length} plans (live)
				</CardDescription>
			</CardHeader>
			<CardContent className="my-auto">
				{slices.length === 0 ? (
					<div className="flex aspect-square max-h-72 w-full items-center justify-center rounded-lg border border-dashed text-muted-foreground text-sm">
						No subscription data yet.
					</div>
				) : (
					<ChartContainer
						className="mx-auto aspect-square max-h-72 w-full"
						config={chartConfig}
					>
						<PieChart accessibilityLayer>
							<ChartTooltip
								content={
									<ChartTooltipContent hideLabel nameKey="label" />
								}
							/>
							<Pie
								cornerRadius={8}
								data={slices}
								dataKey="sharePct"
								innerRadius={36}
								nameKey="label"
								outerRadius="88%"
								stroke="var(--card)"
								strokeWidth={4}
							>
							{slices.map((slice) => (
								<Cell fill={slice.color} key={slice.label} />
							))}
								<LabelList
									className="fill-background font-medium"
									dataKey="sharePct"
									fill="currentColor"
									fontWeight={500}
									formatter={(label) => {
										const n = Number(label);
										return Number.isFinite(n)
											? `${n}%`
											: String(label ?? "");
									}}
									position="inside"
									stroke="none"
								/>
							</Pie>
							<ChartLegend content={<ChartLegendContent nameKey="label" />} />
						</PieChart>
					</ChartContainer>
				)}
			</CardContent>
		</Card>
	);
}
