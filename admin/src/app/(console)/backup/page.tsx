import { ModulePlaceholder } from "@/components/data-display/module-placeholder";
import { getPlaceholderModule } from "@/services/modules-service";

export default function BackupPage() {
	return <ModulePlaceholder spec={getPlaceholderModule("backup")} />;
}

