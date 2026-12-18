import { PukurBondhuOverview } from "@/features/overview/components/pukurbondhu-overview";
import { getOverviewSnapshot } from "@/services/overview-service";

export function Dashboard() {
	const snapshot = getOverviewSnapshot();
	return <PukurBondhuOverview snapshot={snapshot} />;
}

