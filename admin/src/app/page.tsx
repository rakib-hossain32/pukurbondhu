import { PukurBondhuOverview } from "@/features/overview/components/pukurbondhu-overview";
import { getOverviewSnapshot } from "@/services/overview-service";

export default function OverviewPage() {
	const snapshot = getOverviewSnapshot();
	return <PukurBondhuOverview snapshot={snapshot} />;
}
