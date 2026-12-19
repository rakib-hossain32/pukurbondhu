import { ModulePlaceholder } from "@/components/data-display/module-placeholder";
import { getPlaceholderModule } from "@/services/modules-service";

export default function ContentPage() {
	return <ModulePlaceholder spec={getPlaceholderModule("content")} />;
}

