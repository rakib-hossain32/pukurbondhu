import { PukurBondhuSupportView } from "@/features/support/components/pukurbondhu-support-view";
import { getSupportSnapshot } from "@/services/support-service";

export default function SupportPage() {
	const snapshot = getSupportSnapshot();
	return <PukurBondhuSupportView snapshot={snapshot} />;
}

