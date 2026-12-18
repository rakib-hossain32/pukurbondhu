"use client";

import type { ComponentProps } from "react";
import { Bar, BarChart, Rectangle, XAxis } from "recharts";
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
import { cn } from "@/lib/utils";

const BAR_RADIUS = 5;

function ColumnHoverCursor(props: ComponentProps<typeof Rectangle>) {
	return (
		<Rectangle
			fill="var(--muted)"
			fillOpacity={0.5}
			radius={BAR_RADIUS * 2}
			stroke="none"
			{...props}
		/>
	);
}

export type StackedCapsuleSeries = {
	dataKey: string;
	colorVar: string;
	position: "bottom" | "middle" | "top";
};

type ChartDatum = Record<string, string | number>;

type StackedCapsuleBarCardProps = ComponentProps<typeof Card> & {
	title: string;
	description: string;
	data: readonly ChartDatum[];
	categoryKey: string;
	series: readonly [StackedCapsuleSeries, StackedCapsuleSeries, StackedCapsuleSeries];
	chartConfig: ChartConfig;
	stackId: string;
	badgeDelta?: number;
	badgeSuffix?: string;
};

export function StackedCapsuleBarCard({
	title,
	description,
	data,
	categoryKey,
	series,
	chartConfig,
	stackId,
	badgeDelta,
	badgeSuffix = "%",
	className,
	...props
}: StackedCapsuleBarCardProps) {
	return (
		<Card
			className={cn("shadow-none md:col-span-2 dark:ring-0", className)}
			{...props}
		>
			<CardHeader className="space-y-1">
				<div className="flex flex-wrap items-center gap-2">
					<CardTitle>{title}</CardTitle>
					{badgeDelta !== undefined ? (
						<Delta value={badgeDelta} variant="badge">
							<DeltaIcon variant="trend" />
							<DeltaValue suffix={badgeSuffix} />
						</Delta>
					) : null}
				</div>
				<CardDescription>{description}</CardDescription>
			</CardHeader>
			<CardContent>
				<ChartContainer className="aspect-video w-full" config={chartConfig}>
					<BarChart accessibilityLayer data={[...data]}>
						<XAxis
							axisLine={false}
							dataKey={categoryKey}
							interval={0}
							minTickGap={8}
							tickFormatter={(value) => String(value)}
							tickLine={false}
							tickMargin={10}
						/>
						<ChartTooltip
							content={<ChartTooltipContent hideLabel />}
							cursor={<ColumnHoverCursor />}
						/>
						<ChartLegend content={<ChartLegendContent />} />
						{series.map((s) => (
							<Bar
								background={
									s.position === "bottom"
										? { fill: "var(--muted)", radius: BAR_RADIUS }
										: undefined
								}
								barSize={8}
								dataKey={s.dataKey}
								fill={s.colorVar}
								key={s.dataKey}
								overflow="visible"
								radius={
									s.position === "bottom"
										? [0, 0, BAR_RADIUS, BAR_RADIUS]
										: s.position === "top"
											? [BAR_RADIUS, BAR_RADIUS, 0, 0]
											: 0
								}
								stackId={stackId}
							/>
						))}
					</BarChart>
				</ChartContainer>
			</CardContent>
		</Card>
	);
}
