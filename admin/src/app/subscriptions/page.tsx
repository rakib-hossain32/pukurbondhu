import { ModulePlaceholder } from "@/components/data-display/module-placeholder";
import { getPlaceholderModule } from "@/services/modules-service";

export default function SubscriptionsPage() {
	return <ModulePlaceholder spec={getPlaceholderModule("subscriptions")} />;
}

