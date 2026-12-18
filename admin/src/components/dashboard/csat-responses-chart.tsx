"use client";

import type { ComponentProps } from "react";
import type { ChartConfig } from "@/components/ui/chart";
import { StackedCapsuleBarCard } from "@/components/dashboard/stacked-capsule-bar-card";
import type { SupportCsatRow } from "@/services/support-service";

const csatConfig = {
	appChat: {
		label: "In-app Chat",
		color: "var(--chart-1)",
	},
	phoneSms: {
		label: "Phone & SMS",
		color: "var(--chart-3)",
	},
	emailPortal: {
		label: "Email Portal",
		color: "var(--chart-5)",
	},
} satisfies ChartConfig;

export function CsatResponsesChart({
	rows,
	className,
	...props
}: ComponentProps<"div"> & {
	rows: readonly SupportCsatRow[];
}) {
	return (
		<StackedCapsuleBarCard
			badgeDelta={8.4}
			categoryKey="day"
			chartConfig={csatConfig}
			className={className}
			data={rows}
			description="Post-resolution farmer satisfaction surveys by support channel, last 10 days."
			series={[
				{ dataKey: "emailPortal", colorVar: "var(--color-emailPortal)", position: "bottom" },
				{ dataKey: "phoneSms", colorVar: "var(--color-phoneSms)", position: "middle" },
				{ dataKey: "appChat", colorVar: "var(--color-appChat)", position: "top" },
			]}
			stackId="csat"
			title="CSAT responses"
			{...props}
		/>
	);
}

