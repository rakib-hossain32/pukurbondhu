"use client";

import { StatusIndicator } from "@/components/data-display/indicator";
import { Badge } from "@/components/ui/badge";
import { useAdminSession } from "@/components/layout/admin-session-context";

export function AdminHeaderBadge() {
	const admin = useAdminSession();
	if (!admin) {
		return (
			<Badge
				className="hidden gap-1.5 font-normal text-xs sm:inline-flex"
				variant="secondary"
			>
				<StatusIndicator color="amber" pulse={false} />
				Signed out
			</Badge>
		);
	}
	return (
		<Badge
			className="hidden gap-1.5 font-normal text-xs sm:inline-flex"
			variant="secondary"
		>
			<StatusIndicator color="emerald" pulse={false} />
			{admin.roleCode.replaceAll("_", " ")}
		</Badge>
	);
}
