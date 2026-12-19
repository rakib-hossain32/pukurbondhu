"use client";

import type { ComponentProps } from "react";
import { Badge } from "@/components/ui/badge";
import type { ChartConfig } from "@/components/ui/chart";
import { MetricTrendLineCard } from "@/components/dashboard/metric-trend-line-card";
import { StatusIndicator } from "@/components/data-display/indicator";

const errorConfig = {
	errorRatePct: {
		label: "Error Rate (%)",
		color: "var(--chart-2)",
	},
} satisfies ChartConfig;

export type ApiErrorRateRow = {
	day: string;
	errorRatePct: number;
};

export type HealthTone = "healthy" | "degraded" | "critical" | "unknown";

function toneColor(tone: HealthTone): "emerald" | "amber" | "rose" | "sky" {
	if (tone === "healthy") return "emerald";
	if (tone === "degraded") return "amber";
	if (tone === "critical") return "rose";
	return "sky";
}

function toneLabel(tone: HealthTone): string {
	return tone.charAt(0).toUpperCase() + tone.slice(1);
}

export function ApiErrorHealthChart({
	rows = [],
	tone,
	errorRatePct,
	sampleCount,
	className,
	...props
}: ComponentProps<"div"> & {
	rows?: readonly ApiErrorRateRow[];
	tone: HealthTone;
	errorRatePct: number | null;
	sampleCount: number;
}) {
	return (
		<MetricTrendLineCard
			categoryKey="day"
			chartConfig={errorConfig}
			className={className}
			colorVar="var(--color-errorRatePct)"
			data={rows}
			deltaValue={null}
			description={`HTTP 5xx share of ${sampleCount} recorded API requests in the last hour (live ApiRequestMetricLog).`}
			emptyMessage={
				sampleCount === 0
					? "No API telemetry samples were recorded in the last hour."
					: "Daily error-rate history is not exposed by the backend; the live 1-hour rate is shown above."
			}
			headerRight={
				<Badge className="w-fit gap-1.5 font-normal tabular-nums" variant="secondary">
					<StatusIndicator color={toneColor(tone)} pulse={tone === "degraded"} />
					{toneLabel(tone)} ·{" "}
					{errorRatePct === null ? "Unavailable" : `${errorRatePct.toFixed(2)}%`}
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
