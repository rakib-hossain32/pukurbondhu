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
				permission: "platform.dashboard.read",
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
				permission: "platform.users.read",
			},
			{
				title: "Farms",
				path: "/farms",
				subtitle: "Registered farms & active pond estates",
				icon: Building2Icon,
				permission: "platform.farms.read",
			},
			{
				title: "Subscriptions",
				path: "/subscriptions",
				subtitle: "Plans, renewals & billing ledger",
				icon: CreditCardIcon,
				permission: "platform.subscriptions.read",
			},
			{
				title: "Species & Content",
				path: "/content",
				subtitle: "Fish species, feed presets & thresholds",
				icon: FishIcon,
				permission: "platform.content.read",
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
							icon: LifeBuoyIcon,
				permission: "platform.support.tickets.read",
			},
			{
				title: "Notifications",
				path: "/notifications",
				subtitle: "Platform broadcasts & push alerts",
				icon: BellIcon,
				anyPermissions: [
					"platform.content.read",
					"platform.notifications.send",
				],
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
				permission: "platform.monitoring.read",
			},
			{
				title: "App Configuration",
				path: "/configuration",
				subtitle: "Feature flags, client builds & defaults",
				icon: SlidersHorizontalIcon,
				permission: "platform.config.read",
			},
			{
				title: "Admin Staff & Permissions",
				path: "/admins",
				subtitle: "Internal roles & access policies",
				icon: ShieldCheckIcon,
				permission: "platform.staff.read",
			},
			{
				title: "Audit Logs",
				path: "/audit-logs",
				subtitle: "Immutable administrative trail",
				icon: FileTextIcon,
				permission: "platform.audit.read",
			},
			{
				title: "Backup & Security",
				path: "/backup",
				subtitle: "Snapshots, encryption & PDPA controls",
				icon: DatabaseBackupIcon,
				permission: "platform.backup.read",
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

export function canAccessNavItem(
	item: SidebarNavItem,
	permissions: readonly string[]
): boolean {
	const permissionSet = new Set(permissions);
	if (item.permission && !permissionSet.has(item.permission)) {
		return false;
	}
	if (
		item.anyPermissions?.length &&
		!item.anyPermissions.some((permission) => permissionSet.has(permission))
	) {
		return false;
	}
	if (item.subItems?.length) {
		return item.subItems.some((subItem) =>
			canAccessNavItem(subItem, permissions)
		);
	}
	return true;
}

function filterNavItem(
	item: SidebarNavItem,
	permissions: readonly string[]
): SidebarNavItem | null {
	if (!canAccessNavItem(item, permissions)) {
		return null;
	}
	if (!item.subItems?.length) {
		return item;
	}
	const subItems = item.subItems
		.map((subItem) => filterNavItem(subItem, permissions))
		.filter((subItem): subItem is SidebarNavItem => subItem !== null);
	return subItems.length > 0 ? { ...item, subItems } : null;
}

export function filterNavGroups(
	groups: readonly SidebarNavGroup[],
	permissions: readonly string[]
): SidebarNavGroup[] {
	return groups
		.map((group) => ({
			...group,
			items: group.items
				.map((item) => filterNavItem(item, permissions))
				.filter((item): item is SidebarNavItem => item !== null),
		}))
		.filter((group) => group.items.length > 0);
}
