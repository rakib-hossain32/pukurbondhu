import { Suspense } from "react";
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton";
import { PukurBondhuOverview } from "@/features/overview/components/pukurbondhu-overview";

export default function OverviewPage() {
	return (
		<Suspense fallback={<DashboardSkeleton />}>
			<PukurBondhuOverview />
		</Suspense>
	);
}
