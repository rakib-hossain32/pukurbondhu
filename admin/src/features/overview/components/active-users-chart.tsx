"use client";

import { type ComponentProps, useId, useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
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
	ChartTooltip,
	ChartTooltipContent,
} from "@/components/ui/chart";
import { TimeRangeSelect, type TimeRangeOption } from "@/components/forms/time-range-select";
import {
	formatChartAxisTick,
	formatChartTooltipDate,
	formatInteger,
	parseIsoCalendarDate,
} from "@/lib/formater";
import { cn } from "@/lib/utils";

type SeriesMetric = "dau" | "registrations";

export type ActiveUserSeriesPoint = {
	date: string;
	/** Active sessions on that local date (DAU). */
	dau: number;
	/** Registration count on that local date. */
	registrations: number;
};

const METRIC_OPTIONS: readonly TimeRangeOption<SeriesMetric>[] = [
	{ value: "dau", label: "Active Sessions" },
	{ value: "registrations", label: "New Registrations" },
];

const chartConfig = {
	dau: {
		label: "Active Sessions",
		color: "var(--chart-1)",
	},
	registrations: {
		label: "New Registrations",
		color: "var(--chart-2)",
	},
} satisfies ChartConfig;

function buildDateRange(rangeDays: number): string[] {
	const dates: string[] = [];
	const today = new Date();
	for (let offset = rangeDays - 1; offset >= 0; offset -= 1) {
		const d = new Date(today);
		d.setDate(d.getDate() - offset);
		dates.push(d.toISOString().slice(0, 10));
	}
	return dates;
}

function pickTicks(dates: string[], rangeDays: number): string[] {
	if (dates.length === 0) return [];
	const desired = rangeDays <= 7 ? 7 : 5;
	if (dates.length <= desired) return dates;
	const step = Math.ceil(dates.length / desired);
	return dates.filter((_, index) => index % step === 0 || index === dates.length - 1);
}

export function ActiveUsersChart({
	rows,
	dauToday,
	mauCurrent,
	rangeDays,
	className,
	...props
}: ComponentProps<typeof Card> & {
	rows: readonly ActiveUserSeriesPoint[];
	dauToday: number;
	mauCurrent: number;
	rangeDays: number;
}) {
	const chartUid = useId().replace(/:/g, "");
	const gradientId = `active-users-area-grad-${chartUid}`;
	const [metric, setMetric] = useState<SeriesMetric>("dau");

	const chartRows = useMemo(() => {
		const fullRange = buildDateRange(rangeDays);
		const lastDataDate = rows.at(-1)?.date;
		const endDate = lastDataDate
			? parseIsoCalendarDate(lastDataDate)
			: parseIsoCalendarDate(fullRange.at(-1) ?? "");
		const startDate = new Date(endDate);
		startDate.setDate(startDate.getDate() - (rangeDays - 1));

		const all = new Map<string, ActiveUserSeriesPoint>();
		for (const date of fullRange) all.set(date, { date, dau: 0, registrations: 0 });
		for (const point of rows) all.set(point.date, point);

		return [...all.values()]
			.filter((point) => {
				const d = parseIsoCalendarDate(point.date);
				return d >= startDate && d <= endDate;
			})
			.sort((a, b) => a.date.localeCompare(b.date));
	}, [rows, rangeDays]);

	const ticks = useMemo(() => pickTicks(chartRows.map((r) => r.date), rangeDays), [chartRows, rangeDays]);

	const stickinessPct =
		mauCurrent > 0 ? Math.round((dauToday / mauCurrent) * 100) : 0;

	return (
		<Card
			className={cn(
				"shadow-none md:col-span-2 lg:col-span-3 dark:ring-0",
				className
			)}
			{...props}
		>
			<CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
				<div className="min-w-0 space-y-2">
					<div className="flex flex-wrap items-center gap-2">
						<CardTitle>
							{metric === "dau" ? "Active sessions" : "New registrations"}
						</CardTitle>
						<Badge className="font-normal tabular-nums" variant="outline">
							DAU {formatInteger(dauToday)} · MAU {formatInteger(mauCurrent)} (
							{stickinessPct}% ratio)
						</Badge>
					</div>
					<CardDescription>
						Daily active sessions and new user registrations for the last{" "}
						{rangeDays} days (Asia/Dhaka). Gaps indicate days with no activity.
					</CardDescription>
				</div>
				<div className="flex flex-col gap-2 sm:flex-row sm:items-center">
					<TimeRangeSelect
						ariaLabel="Select user activity series"
						onChange={setMetric}
						options={METRIC_OPTIONS}
						value={metric}
					/>
				</div>
			</CardHeader>
			<CardContent>
				{chartRows.length === 0 ? (
					<div className="flex aspect-22/8 w-full items-center justify-center rounded-lg border border-dashed text-muted-foreground text-sm">
						No user activity recorded in this window.
					</div>
				) : (
					<ChartContainer className="aspect-22/8 w-full" config={chartConfig}>
						<AreaChart
							accessibilityLayer
							data={chartRows}
							margin={{ left: 4, right: 8, top: 8, bottom: 0 }}
						>
							<defs>
								<linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
									<stop
										offset="0%"
										stopColor={`var(--color-${metric})`}
										stopOpacity={0.38}
									/>
									<stop
										offset="55%"
										stopColor={`var(--color-${metric})`}
										stopOpacity={0.12}
									/>
									<stop
										offset="100%"
										stopColor={`var(--color-${metric})`}
										stopOpacity={0}
									/>
								</linearGradient>
							</defs>
							<CartesianGrid className="stroke-border" vertical={false} />
							<XAxis
								axisLine={false}
								dataKey="date"
								minTickGap={rangeDays <= 7 ? undefined : 16}
								tickFormatter={(value) =>
									formatChartAxisTick(String(value), rangeDays)
								}
								tickLine={false}
								tickMargin={8}
								ticks={ticks}
							/>
							<YAxis
								axisLine={false}
								allowDecimals={false}
								tick={{ className: "tabular-nums" }}
								tickLine={false}
								tickMargin={8}
								width={44}
							/>
							<ChartTooltip
								content={
									<ChartTooltipContent
										className="min-w-36"
										indicator="line"
										labelFormatter={(_, payload) => {
											const row = payload?.[0]?.payload as
												| ActiveUserSeriesPoint
												| undefined;
											if (!row?.date) {
												return "";
											}
											return formatChartTooltipDate(row.date, "long");
										}}
									/>
								}
								cursor={false}
							/>
							<Area
								dataKey={metric}
								dot={false}
								fill={`url(#${gradientId})`}
								stroke={`var(--color-${metric})`}
								strokeWidth={2}
								type="natural"
							/>
						</AreaChart>
					</ChartContainer>
				)}
			</CardContent>
		</Card>
	);
}
