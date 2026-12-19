"use client";

import { DownloadIcon, RefreshCwIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TimeRangeSelect, type TimeRangeOption } from "@/components/forms/time-range-select";

export type DashboardRangeDays = 7 | 14 | 30 | 60 | 90;

const RANGE_OPTIONS: readonly TimeRangeOption<DashboardRangeDays>[] = [
	{ value: 7, label: "Last 7 days" },
	{ value: 14, label: "Last 14 days" },
	{ value: 30, label: "Last 30 days" },
	{ value: 60, label: "Last 60 days" },
	{ value: 90, label: "Last 90 days" },
];

export function DashboardToolbar({
	rangeDays,
	onRangeChange,
	onRefresh,
	onExport,
	isRefreshing,
	canExport,
	generatedAt,
}: {
	rangeDays: DashboardRangeDays;
	onRangeChange: (next: DashboardRangeDays) => void;
	onRefresh: () => void;
	onExport: () => void;
	isRefreshing: boolean;
	canExport: boolean;
	generatedAt: string | null;
}) {
	return (
		<div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card px-4 py-2.5">
			<div className="flex flex-wrap items-center gap-2">
				<Badge className="gap-1.5 font-normal" variant="secondary">
					Live backend telemetry
				</Badge>
				{generatedAt ? (
					<span className="text-muted-foreground text-xs tabular-nums">
						Updated{" "}
						{new Date(generatedAt).toLocaleTimeString("en-US", {
							hour: "2-digit",
							minute: "2-digit",
						})}
					</span>
				) : null}
			</div>
			<div className="flex flex-wrap items-center gap-2">
				<TimeRangeSelect
					ariaLabel="Dashboard date range"
					name="range"
					onChange={onRangeChange}
					options={RANGE_OPTIONS}
					value={rangeDays}
				/>
				<Button
					disabled={isRefreshing}
					onClick={onRefresh}
					size="sm"
					type="button"
					variant="outline"
				>
					<RefreshCwIcon
						aria-hidden="true"
						className={isRefreshing ? "animate-spin" : undefined}
					/>
					Refresh
				</Button>
				{canExport ? (
					<Button
						disabled={isRefreshing}
						onClick={onExport}
						size="sm"
						type="button"
						variant="outline"
					>
						<DownloadIcon aria-hidden="true" />
						Export JSON
					</Button>
				) : null}
			</div>
		</div>
	);
}
