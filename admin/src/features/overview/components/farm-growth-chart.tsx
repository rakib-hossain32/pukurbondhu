"use client";

import type { ComponentProps } from "react";
import {
	Bar,
	BarChart,
	CartesianGrid,
	XAxis,
	YAxis,
} from "recharts";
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
import {
	formatChartAxisTick,
	formatChartTooltipDate,
} from "@/lib/formater";
import { cn } from "@/lib/utils";

const chartConfig = {
	farms: {
		label: "New farms",
		color: "var(--chart-3)",
	},
} satisfies ChartConfig;

export function FarmGrowthChart({
	rows,
	rangeDays,
	className,
	...props
}: ComponentProps<typeof Card> & {
	rows: readonly { date: string; count: number }[];
	rangeDays: number;
}) {
	return (
		<Card
			className={cn("shadow-none md:col-span-2 dark:ring-0", className)}
			{...props}
		>
			<CardHeader className="space-y-1">
				<CardTitle>Farm growth</CardTitle>
				<CardDescription>
					New farms registered per day for the last {rangeDays} days
					(Asia/Dhaka).
				</CardDescription>
			</CardHeader>
			<CardContent>
				{rows.length === 0 ? (
					<div className="flex aspect-video w-full items-center justify-center rounded-lg border border-dashed text-muted-foreground text-sm">
						No farm registrations in this window.
					</div>
				) : (
					<ChartContainer className="aspect-video w-full" config={chartConfig}>
						<BarChart accessibilityLayer data={[...rows]}>
							<CartesianGrid className="stroke-border" vertical={false} />
							<XAxis
								axisLine={false}
								dataKey="date"
								interval="preserveStartEnd"
								minTickGap={24}
								tickFormatter={(value) =>
									formatChartAxisTick(String(value), rangeDays)
								}
								tickLine={false}
								tickMargin={10}
							/>
							<YAxis
								axisLine={false}
								allowDecimals={false}
								tick={{ className: "tabular-nums" }}
								tickLine={false}
								tickMargin={8}
								width={36}
							/>
							<ChartTooltip
								content={
									<ChartTooltipContent
										indicator="line"
										labelFormatter={(_, payload) => {
											const row = payload?.[0]?.payload as
												| { date?: string }
												| undefined;
											return row?.date
												? formatChartTooltipDate(row.date, "long")
												: "";
										}}
									/>
								}
								cursor={false}
							/>
							<Bar
								barSize={10}
								dataKey="count"
								fill="var(--color-farms)"
								radius={[4, 4, 0, 0]}
							/>
						</BarChart>
					</ChartContainer>
				)}
			</CardContent>
		</Card>
	);
}
