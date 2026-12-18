"use client";

import type { ComponentProps } from "react";
import type { ChartConfig } from "@/components/ui/chart";
import { StackedCapsuleBarCard } from "@/components/dashboard/stacked-capsule-bar-card";
import type { DailyRegistrationRow } from "@/types/admin";

const registrationsConfig = {
	farmers: {
		label: "Users",
		color: "var(--chart-1)",
	},
	farms: {
		label: "Farms",
		color: "var(--chart-3)",
	},
	ponds: {
		label: "Ponds",
		color: "var(--chart-5)",
	},
} satisfies ChartConfig;

export function RegistrationsChart({
	rows,
	className,
	...props
}: ComponentProps<"div"> & {
	rows: readonly DailyRegistrationRow[];
}) {
	return (
		<StackedCapsuleBarCard
			badgeDelta={15.6}
			categoryKey="day"
			chartConfig={registrationsConfig}
			className={className}
			data={rows}
			description="New users, farms & ponds registered per day, last 10 days (demo)."
			series={[
				{ dataKey: "ponds", colorVar: "var(--color-ponds)", position: "bottom" },
				{ dataKey: "farms", colorVar: "var(--color-farms)", position: "middle" },
				{ dataKey: "farmers", colorVar: "var(--color-farmers)", position: "top" },
			]}
			stackId="registrations"
			title="New registrations"
			{...props}
		/>
	);
}

