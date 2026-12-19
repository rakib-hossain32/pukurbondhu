import { ModulePlaceholder } from "@/components/data-display/module-placeholder";
import { getPlaceholderModule } from "@/services/modules-service";

export default function MonitoringPage() {
	return <ModulePlaceholder spec={getPlaceholderModule("monitoring")} />;
}

