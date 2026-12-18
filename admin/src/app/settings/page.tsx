import { ModulePlaceholder } from "@/components/data-display/module-placeholder";
import { getPlaceholderModule } from "@/services/modules-service";

export default function SettingsPage() {
	return <ModulePlaceholder spec={getPlaceholderModule("settings")} />;
}

