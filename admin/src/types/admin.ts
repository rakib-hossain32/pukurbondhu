import type { LucideIcon } from "lucide-react";

export type DataSourceMode = "demo" | "production";

export type DataSourceMeta = {
	mode: DataSourceMode;
	label: string;
	disclaimer: string;
	generatedWindow: string;
};

export type SidebarNavItem = {
	title: string;
	path: string;
	subtitle?: string;
	icon?: LucideIcon;
	badge?: string;
	permission?: string;
	anyPermissions?: readonly string[];
	subItems?: SidebarNavItem[];
};

export type SidebarNavGroup = {
	label?: string;
	items: SidebarNavItem[];
};

export type KpiStat = {
	id: string;
	label: string;
	value: string;
	/** Null/undefined when the backend does not provide a comparable previous period. */
	delta: number | null;
	footnote: string;
	/** When true, negative deltas indicate improvement (e.g. error rate, queue wait). */
	lowerIsBetter: boolean;
	isDemo?: boolean;
	badge?: string;
};

export type ActiveUserRow = {
	date: string;
	dau: number;
	mau: number;
	registrations: number;
};

export type SubscriptionPlanKey = "pro" | "standard" | "trial";

export type SubscriptionMixRow = {
	plan: SubscriptionPlanKey;
	share: number;
	count: number;
	fill: string;
};

export type DailyRegistrationRow = {
	day: string;
	farmers: number;
	farms: number;
	ponds: number;
};

export type ApiErrorRateRow = {
	day: string;
	errorRatePct: number;
	requestsK: number;
};

export type PlatformServiceStatus = "Operational" | "Degraded";

export type PlatformSubsystem = {
	id: string;
	name: string;
	region: string;
	uptimePct: string;
	latencyMs: number;
	status: PlatformServiceStatus;
};

export type FarmOnboardingState = "verified" | "pending" | "sync-check";

export type FarmOnboardingRow = {
	id: string;
	farmName: string;
	location: string;
	ownerName: string;
	pondCount: number;
	plan: "Pro" | "Standard" | "Trial";
	waitMinutes: number;
	state: FarmOnboardingState;
};

export type AdminActivityItem = {
	id: string;
	title: string;
	actor: string;
	time: string;
	category: "farm" | "subscription" | "system" | "security";
};

export type SupportTicketRow = {
	id: string;
	farmOrUser: string;
	subject: string;
	channel: "email" | "chat";
	waitMinutes: number;
	state: "waiting" | "open" | "snoozed";
};

export type SupportTeammate = {
	id: string;
	name: string;
	role: string;
	status: "Online" | "Away";
	open: number;
};

export type PlaceholderModuleSpec = {
	slug: string;
	title: string;
	bengaliTitle: string;
	category: string;
	summary: string;
	targetPhase: string;
	plannedCapabilities: readonly string[];
	reservedEntities: readonly string[];
};
