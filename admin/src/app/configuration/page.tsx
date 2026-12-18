import { ModulePlaceholder } from "@/components/data-display/module-placeholder";
import { getPlaceholderModule } from "@/services/modules-service";

export default function ConfigurationPage() {
	return <ModulePlaceholder spec={getPlaceholderModule("configuration")} />;
}

