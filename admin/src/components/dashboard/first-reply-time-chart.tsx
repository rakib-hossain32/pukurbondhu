"use client";

import type { ComponentProps } from "react";
import type { ChartConfig } from "@/components/ui/chart";
import { MetricTrendLineCard } from "@/components/dashboard/metric-trend-line-card";
import type { SupportReplyTimeRow } from "@/services/support-service";

const replyConfig = {
	minutes: {
		label: "Minutes",
		color: "var(--chart-2)",
	},
} satisfies ChartConfig;

export function FirstReplyTimeChart({
	rows,
	className,
	...props
}: ComponentProps<"div"> & {
	rows: readonly SupportReplyTimeRow[];
}) {
	const firstMinutes = rows[0]?.minutes ?? 0;
	const lastMinutes = rows.at(-1)?.minutes ?? firstMinutes;
	const improvementPct =
		firstMinutes > 0
			? ((lastMinutes - firstMinutes) / firstMinutes) * 100
			: 0;

	return (
		<MetricTrendLineCard
			categoryKey="day"
			chartConfig={replyConfig}
			className={className}
			colorVar="var(--color-minutes)"
			data={rows}
			deltaValue={improvementPct}
			description="Median minutes to first specialist response, last 7 days."
			favorable={improvementPct < 0}
			pointUnitSuffix="m"
			precision={1}
			title="Median first reply"
			valueKey="minutes"
			{...props}
		/>
	);
}

