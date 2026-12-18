import {
	ActivityIcon,
	BellIcon,
	Building2Icon,
	CreditCardIcon,
	DatabaseBackupIcon,
	FileTextIcon,
	FishIcon,
	LayoutGridIcon,
	LifeBuoyIcon,
	Settings2Icon,
	ShieldCheckIcon,
	SlidersHorizontalIcon,
	UsersIcon,
} from "lucide-react";
import type { SidebarNavGroup, SidebarNavItem } from "@/types/admin";

export const navGroups: SidebarNavGroup[] = [
	{
		items: [
			{
				title: "Overview",
				path: "/",
				subtitle: "Platform overview · পুকুরবন্ধু অ্যাডমিন",
				icon: LayoutGridIcon,
			},
		],
	},
	{
		label: "Platform Operations",
		items: [
			{
				title: "Users",
				path: "/users",
				subtitle: "Owners, managers, workers & accountants",
				icon: UsersIcon,
			},
			{
				title: "Farms",
				path: "/farms",
				subtitle: "Registered farms & active pond estates",
				icon: Building2Icon,
			},
			{
				title: "Subscriptions",
				path: "/subscriptions",
				subtitle: "Plans, renewals & billing ledger",
				icon: CreditCardIcon,
			},
			{
				title: "Species & Content",
				path: "/content",
				subtitle: "Fish species, feed presets & thresholds",
				icon: FishIcon,
			},
		],
	},
	{
		label: "Support & Outreach",
		items: [
			{
				title: "Support Tickets",
				path: "/support",
				subtitle: "Farmer helpdesk, conversations & SLA queue",
				badge: "18",
				icon: LifeBuoyIcon,
			},
			{
				title: "Notifications",
				path: "/notifications",
				subtitle: "Platform broadcasts & push alerts",
				icon: BellIcon,
			},
		],
	},
	{
		label: "Governance & System",
		items: [
			{
				title: "System Monitoring",
				path: "/monitoring",
				subtitle: "API health, error rates & sync latency",
				icon: ActivityIcon,
			},
			{
				title: "App Configuration",
				path: "/configuration",
				subtitle: "Feature flags, client builds & defaults",
				icon: SlidersHorizontalIcon,
			},
			{
				title: "Admin Staff & Permissions",
				path: "/admins",
				subtitle: "Internal roles & access policies",
				icon: ShieldCheckIcon,
			},
			{
				title: "Audit Logs",
				path: "/audit-logs",
				subtitle: "Immutable administrative trail",
				icon: FileTextIcon,
			},
			{
				title: "Backup & Security",
				path: "/backup",
				subtitle: "Snapshots, encryption & PDPA controls",
				icon: DatabaseBackupIcon,
			},
		],
	},
];

export const footerNavLinks: SidebarNavItem[] = [
	{
		title: "Settings",
		path: "/settings",
		subtitle: "Console preferences & environment info",
		icon: Settings2Icon,
	},
];

export const navLinks: SidebarNavItem[] = [
	...navGroups.flatMap((group) =>
		group.items.flatMap((item) =>
			item.subItems?.length ? [item, ...item.subItems] : [item]
		)
	),
	...footerNavLinks,
];

export function findNavItemByPath(
	pathname?: string | null
): SidebarNavItem | undefined {
	if (!pathname) {
		return navLinks[0];
	}
	return navLinks.find((item) => item.path === pathname);
}
