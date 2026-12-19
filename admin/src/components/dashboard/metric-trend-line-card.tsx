"use client";

import type { ComponentProps, ReactNode } from "react";
import { CartesianGrid, LabelList, Line, LineChart, XAxis } from "recharts";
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
	ChartTooltip,
	ChartTooltipContent,
} from "@/components/ui/chart";
import { Delta, DeltaIcon, DeltaValue } from "@/components/data-display/delta";
import { cn } from "@/lib/utils";

type ChartDatum = Record<string, string | number>;

type MetricTrendLineCardProps = ComponentProps<typeof Card> & {
	title: string;
	description: string;
	data: readonly ChartDatum[];
	categoryKey: string;
	valueKey: string;
	colorVar: string;
	chartConfig: ChartConfig;
	deltaValue?: number | null;
	favorable?: boolean;
	pointUnitSuffix?: string;
	precision?: number;
	headerRight?: ReactNode;
	emptyMessage?: string;
};

export function MetricTrendLineCard({
	title,
	description,
	data,
	categoryKey,
	valueKey,
	colorVar,
	chartConfig,
	deltaValue,
	favorable,
	pointUnitSuffix = "",
	precision = 1,
	headerRight,
	emptyMessage = "No data reported for this window.",
	className,
	...props
}: MetricTrendLineCardProps) {
	return (
		<Card
			className={cn("shadow-none md:col-span-2 dark:ring-0", className)}
			{...props}
		>
			<CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
				<div className="space-y-1">
					<div className="flex flex-wrap items-center gap-2">
						<CardTitle>{title}</CardTitle>
			{deltaValue === undefined || deltaValue === null ? null : (
				<Delta favorable={favorable} value={deltaValue} variant="badge">
					<DeltaIcon variant="trend" />
					<DeltaValue />
				</Delta>
			)}
					</div>
					<CardDescription>{description}</CardDescription>
				</div>
				{headerRight}
			</CardHeader>
			<CardContent>
				{data.length === 0 ? (
					<div className="flex aspect-video w-full items-center justify-center rounded-lg border border-dashed text-muted-foreground text-sm">
						{emptyMessage}
					</div>
				) : (
				<ChartContainer className="aspect-video w-full" config={chartConfig}>
					<LineChart
						accessibilityLayer
						data={[...data]}
						margin={{ top: 24, left: 20, right: 16, bottom: 8 }}
					>
						<CartesianGrid className="stroke-border" vertical={false} />
						<XAxis
							axisLine={false}
							dataKey={categoryKey}
							interval={0}
							tickFormatter={(value) => String(value).slice(0, 3)}
							tickLine={false}
							tickMargin={8}
						/>
						<ChartTooltip
							content={<ChartTooltipContent indicator="line" />}
							cursor={false}
						/>
						<Line
							activeDot={{ r: 6 }}
							dataKey={valueKey}
							dot={{ fill: colorVar }}
							stroke={colorVar}
							strokeWidth={2}
							type="natural"
						>
							<LabelList
								className="fill-foreground"
								dataKey={valueKey}
								fontSize={12}
								formatter={(label) => {
									const n = Number(label);
									return Number.isFinite(n)
										? `${n.toFixed(precision)}${pointUnitSuffix}`
										: String(label ?? "");
								}}
								offset={12}
								position="top"
							/>
						</Line>
					</LineChart>
				</ChartContainer>
				)}
			</CardContent>
		</Card>
	);
}
