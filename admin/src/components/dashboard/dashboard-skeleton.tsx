import { cn } from "@/lib/utils";

export function DashboardSkeleton() {
	return (
		<div className="flex flex-1 flex-col gap-4">
			<div className="h-18 w-full rounded-lg bg-muted/70" />
			<div
				className={cn(
					"grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4",
					"*:min-h-32 *:w-full *:bg-muted/70"
				)}
			>
				<div className="rounded-lg" />
				<div className="rounded-lg" />
				<div className="rounded-lg" />
				<div className="rounded-lg" />
				<div className="col-span-1 min-h-88! rounded-lg sm:col-span-2 lg:col-span-3" />
				<div className="col-span-1 min-h-88! rounded-lg" />
				<div className="col-span-1 min-h-76! rounded-lg sm:col-span-2" />
				<div className="col-span-1 min-h-76! rounded-lg sm:col-span-2" />
			</div>
		</div>
	);
}

