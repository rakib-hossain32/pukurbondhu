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
import { Delta, DeltaIcon, DeltaValue } from "@/components/data-display/delta";
import { TimeRangeSelect, type TimeRangeOption } from "@/components/forms/time-range-select";
import {
	formatChartAxisTick,
	formatChartTooltipDate,
	formatInteger,
	parseIsoCalendarDate,
} from "@/lib/formater";
import type { ActiveUserRow } from "@/types/admin";
import { cn } from "@/lib/utils";

type PeriodDays = 7 | 30 | 60;
type SeriesMetric = "dau" | "mau";

const RANGE_OPTIONS: readonly TimeRangeOption<PeriodDays>[] = [
	{ value: 7, label: "Last 7 days" },
	{ value: 30, label: "Last 30 days" },
	{ value: 60, label: "Last 60 days" },
];

const METRIC_OPTIONS: readonly TimeRangeOption<SeriesMetric>[] = [
	{ value: "dau", label: "Daily Active Users" },
	{ value: "mau", label: "Monthly Active Users" },
];

const chartConfig = {
	dau: {
		label: "Daily Active Users",
		color: "var(--chart-1)",
	},
	mau: {
		label: "Monthly Active Users",
		color: "var(--chart-2)",
	},
} satisfies ChartConfig;

export function ActiveUsersChart({
	rows,
	dauToday,
	mauCurrent,
	className,
	...props
}: ComponentProps<typeof Card> & {
	rows: readonly ActiveUserRow[];
	dauToday: number;
	mauCurrent: number;
}) {
	const chartUid = useId().replace(/:/g, "");
	const gradientId = `active-users-area-grad-${chartUid}`;

	const [periodDays, setPeriodDays] = useState<PeriodDays>(30);
	const [metric, setMetric] = useState<SeriesMetric>("dau");

	const chartRows = useMemo(() => {
		const latest = rows.at(-1);
		if (!latest) {
			return [];
		}
		const referenceDate = parseIsoCalendarDate(latest.date);
		const startDate = new Date(referenceDate);
		startDate.setDate(startDate.getDate() - periodDays);
		return rows.filter(
			(item) => parseIsoCalendarDate(item.date) >= startDate
		);
	}, [rows, periodDays]);

	const growthPctNum = useMemo(() => {
		const first = chartRows[0];
		const last = chartRows.at(-1);
		if (!first || !last) {
			return 0;
		}
		const a = first[metric];
		const b = last[metric];
		return a ? ((b - a) / a) * 100 : 0;
	}, [chartRows, metric]);

	const xAxisMinTickGap =
		periodDays <= 7 ? undefined : periodDays >= 60 ? 20 : 28;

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
							{metric === "dau"
								? "Daily Active Users (DAU)"
								: "Monthly Active Users (MAU)"}
						</CardTitle>
						<Delta value={growthPctNum} variant="badge">
							<DeltaIcon variant="trend" />
							<DeltaValue />
						</Delta>
						<Badge className="font-normal tabular-nums" variant="outline">
							DAU {formatInteger(dauToday)} · MAU {formatInteger(mauCurrent)} (
							{stickinessPct}% ratio)
						</Badge>
					</div>
					<CardDescription>
						Active mobile sessions across Bangladeshi fish farms for the selected
						window (demo telemetry).
					</CardDescription>
				</div>
				<div className="flex flex-col gap-2 sm:flex-row sm:items-center">
					<TimeRangeSelect
						ariaLabel="Select active user series"
						onChange={setMetric}
						options={METRIC_OPTIONS}
						value={metric}
					/>
					<TimeRangeSelect
						ariaLabel="Active users time range"
						onChange={setPeriodDays}
						options={RANGE_OPTIONS}
						value={periodDays}
					/>
				</div>
			</CardHeader>
			<CardContent>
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
							interval={periodDays <= 7 ? 0 : "preserveStartEnd"}
							minTickGap={xAxisMinTickGap}
							tickFormatter={(value) =>
								formatChartAxisTick(String(value), periodDays)
							}
							tickLine={false}
							tickMargin={8}
						/>
						<YAxis
							axisLine={false}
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
											| ActiveUserRow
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
			</CardContent>
		</Card>
	);
}

