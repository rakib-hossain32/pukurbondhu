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
	badgeDelta?: number | null;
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
					{badgeDelta === undefined || badgeDelta === null ? null : (
						<Delta value={badgeDelta} variant="badge">
							<DeltaIcon variant="trend" />
							<DeltaValue suffix={badgeSuffix} />
						</Delta>
					)}
				</div>
				<CardDescription>{description}</CardDescription>
			</CardHeader>
			<CardContent>
				{data.length === 0 ? (
					<div className="flex aspect-video w-full items-center justify-center rounded-lg border border-dashed text-muted-foreground text-sm">
						No data reported for this window.
					</div>
				) : (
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
				)}
			</CardContent>
		</Card>
	);
}
