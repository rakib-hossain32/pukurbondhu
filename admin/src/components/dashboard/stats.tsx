import { Badge } from "@/components/ui/badge";
import {
	Card,
	CardContent,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Delta, DeltaIcon, DeltaValue } from "@/components/data-display/delta";
import type { KpiStat } from "@/types/admin";
import { cn } from "@/lib/utils";

export function DashboardStats({ stats }: { stats: readonly KpiStat[] }) {
	return (
		<>
			{stats.map((s) => {
				const isFavorable = s.lowerIsBetter
					? (s.delta ?? 0) < 0
					: (s.delta ?? 0) > 0;

				return (
					<Card className={cn("shadow-none dark:ring-0")} key={s.id}>
						<CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
							<CardTitle className="font-normal text-muted-foreground text-xs">
								{s.label}
							</CardTitle>
							{s.badge ? (
								<Badge
									className="h-4.5 px-1.5 font-normal text-[10px] text-muted-foreground"
									variant="secondary"
								>
									{s.badge}
								</Badge>
							) : s.isDemo ? (
								<Badge
									className="h-4.5 px-1.5 font-normal text-[10px] text-muted-foreground"
									variant="secondary"
								>
									Demo
								</Badge>
							) : null}
						</CardHeader>
						<CardContent className="flex flex-col gap-2">
							<p className="font-semibold text-2xl tabular-nums text-foreground">
								{s.value}
							</p>
	<div className="flex items-center gap-1.5 text-xs">
		{s.delta === null || s.delta === undefined ? null : (
			<Delta favorable={isFavorable} value={s.delta}>
				<DeltaIcon />
				<DeltaValue />
			</Delta>
		)}
		<span className="min-w-0 flex-1 text-muted-foreground">
			{s.footnote}
		</span>
	</div>
						</CardContent>
					</Card>
				);
			})}
		</>
	);
}

