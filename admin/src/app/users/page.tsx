import { ModulePlaceholder } from "@/components/data-display/module-placeholder";
import { getPlaceholderModule } from "@/services/modules-service";

export default function UsersPage() {
	return <ModulePlaceholder spec={getPlaceholderModule("users")} />;
}

