import { ModulePlaceholder } from "@/components/data-display/module-placeholder";
import { getPlaceholderModule } from "@/services/modules-service";

export default function NotificationsPage() {
	return <ModulePlaceholder spec={getPlaceholderModule("notifications")} />;
}

