"use client";

import type { ComponentProps } from "react";
import { Badge } from "@/components/ui/badge";
import type { ChartConfig } from "@/components/ui/chart";
import { MetricTrendLineCard } from "@/components/dashboard/metric-trend-line-card";
import { StatusIndicator } from "@/components/data-display/indicator";
import type { ApiErrorRateRow } from "@/types/admin";

const errorConfig = {
	errorRatePct: {
		label: "Error Rate (%)",
		color: "var(--chart-2)",
	},
} satisfies ChartConfig;

export function ApiErrorHealthChart({
	rows,
	platformUptimePct,
	className,
	...props
}: ComponentProps<"div"> & {
	rows: readonly ApiErrorRateRow[];
	platformUptimePct: string;
}) {
	const firstRate = rows[0]?.errorRatePct ?? 0;
	const latestRate = rows.at(-1)?.errorRatePct ?? firstRate;
	const errorChangePct =
		firstRate > 0 ? ((latestRate - firstRate) / firstRate) * 100 : 0;

	return (
		<MetricTrendLineCard
			categoryKey="day"
			chartConfig={errorConfig}
			className={className}
			colorVar="var(--color-errorRatePct)"
			data={rows}
			deltaValue={errorChangePct}
			description="HTTP 5xx & sync rejection percentage across API endpoints, last 7 days."
			favorable={errorChangePct <= 0}
			headerRight={
				<Badge className="w-fit gap-1.5 font-normal tabular-nums" variant="secondary">
					<StatusIndicator color="emerald" pulse />
					Healthy · {platformUptimePct}
				</Badge>
			}
			pointUnitSuffix="%"
			precision={2}
			title="API error rate"
			valueKey="errorRatePct"
			{...props}
		/>
	);
}

