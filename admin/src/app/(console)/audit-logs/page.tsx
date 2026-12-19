import { ModulePlaceholder } from "@/components/data-display/module-placeholder";
import { getPlaceholderModule } from "@/services/modules-service";

export default function AuditLogsPage() {
	return <ModulePlaceholder spec={getPlaceholderModule("audit-logs")} />;
}

