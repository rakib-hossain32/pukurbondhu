"use client";

import type { ComponentProps } from "react";
import { LabelList, Pie, PieChart } from "recharts";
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
import { Delta, DeltaIcon, DeltaValue } from "@/components/data-display/delta";
import type { SubscriptionMixRow } from "@/types/admin";
import { cn } from "@/lib/utils";

const chartConfig = {
	share: {
		label: "Share",
	},
	standard: {
		label: "Standard",
		color: "var(--chart-1)",
	},
	trial: {
		label: "Trial",
		color: "var(--chart-3)",
	},
	pro: {
		label: "Pro",
		color: "var(--chart-4)",
	},
} satisfies ChartConfig;

export function SubscriptionMixChart({
	rows,
	totalActiveFarms,
	className,
	...props
}: ComponentProps<typeof Card> & {
	rows: readonly SubscriptionMixRow[];
	totalActiveFarms: number;
}) {
	return (
		<Card
			className={cn("flex flex-col shadow-none dark:ring-0", className)}
			{...props}
		>
			<CardHeader className="items-center space-y-1 pb-0 sm:items-start">
				<div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
					<CardTitle>Subscription mix</CardTitle>
					<Delta value={6.3} variant="badge">
						<DeltaIcon variant="trend" />
						<DeltaValue />
					</Delta>
				</div>
				<CardDescription>
					Share across {totalActiveFarms} active demo farms
				</CardDescription>
			</CardHeader>
			<CardContent className="my-auto">
				<ChartContainer
					className="mx-auto aspect-square max-h-72 w-full"
					config={chartConfig}
				>
					<PieChart accessibilityLayer>
						<ChartTooltip
							content={<ChartTooltipContent hideLabel nameKey="plan" />}
						/>
						<Pie
							cornerRadius={8}
							data={[...rows]}
							dataKey="share"
							innerRadius={36}
							nameKey="plan"
							outerRadius="88%"
							stroke="var(--card)"
							strokeWidth={4}
						>
							<LabelList
								className="fill-background font-medium"
								dataKey="share"
								fill="currentColor"
								fontWeight={500}
								formatter={(label) => {
									const n = Number(label);
									return Number.isFinite(n) ? `${n}%` : String(label ?? "");
								}}
								position="inside"
								stroke="none"
							/>
						</Pie>
						<ChartLegend content={<ChartLegendContent nameKey="plan" />} />
					</PieChart>
				</ChartContainer>
			</CardContent>
		</Card>
	);
}

