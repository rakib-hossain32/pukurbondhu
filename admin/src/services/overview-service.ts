import type {
	ActiveUserRow,
	AdminActivityItem,
	ApiErrorRateRow,
	DailyRegistrationRow,
	DataSourceMeta,
	FarmOnboardingRow,
	KpiStat,
	PlatformSubsystem,
	SubscriptionMixRow,
} from "@/types/admin";
import { ADMIN_DEMO_META } from "@/services/demo-data-guard";

export type OverviewSnapshot = {
	meta: DataSourceMeta;
	kpis: readonly KpiStat[];
	activeUsersSeries: readonly ActiveUserRow[];
	dauToday: number;
	mauCurrent: number;
	dauGrowthPct: number;
	subscriptionMix: readonly SubscriptionMixRow[];
	paidSubscriptionsCount: number;
	totalActiveFarms: number;
	dailyRegistrations: readonly DailyRegistrationRow[];
	apiErrorRates: readonly ApiErrorRateRow[];
	platformUptimePct: string;
	platformSubsystems: readonly PlatformSubsystem[];
	recentFarmOnboarding: readonly FarmOnboardingRow[];
	recentAdminActivities: readonly AdminActivityItem[];
};

const OVERVIEW_KPIS: readonly KpiStat[] = [
	{
		id: "registered-users",
		label: "Registered Users",
		value: "1,482",
		delta: 12.4,
		footnote: "All 4 commercial farm roles",
		lowerIsBetter: false,
		isDemo: true,
	},
	{
		id: "active-farms",
		label: "Active Farms",
		value: "624",
		delta: 8.1,
		footnote: "Active estates synced (30d)",
		lowerIsBetter: false,
		isDemo: true,
	},
	{
		id: "registered-ponds",
		label: "Registered Ponds",
		value: "2,940",
		delta: 9.6,
		footnote: "2,184 active culture cycles",
		lowerIsBetter: false,
		isDemo: true,
	},
	{
		id: "active-subscriptions",
		label: "Active Subscriptions",
		value: "418",
		delta: 6.3,
		footnote: "146 Pro · 272 Standard tiers",
		lowerIsBetter: false,
		isDemo: true,
	},
];

const ACTIVE_USERS_60D: readonly ActiveUserRow[] = [
	{ date: "2026-04-17", dau: 412, mau: 945, registrations: 14 },
	{ date: "2026-04-18", dau: 408, mau: 951, registrations: 12 },
	{ date: "2026-04-19", dau: 416, mau: 956, registrations: 15 },
	{ date: "2026-04-20", dau: 424, mau: 963, registrations: 16 },
	{ date: "2026-04-21", dau: 429, mau: 969, registrations: 15 },
	{ date: "2026-04-22", dau: 431, mau: 974, registrations: 17 },
	{ date: "2026-04-23", dau: 428, mau: 980, registrations: 14 },
	{ date: "2026-04-24", dau: 435, mau: 986, registrations: 18 },
	{ date: "2026-04-25", dau: 441, mau: 992, registrations: 19 },
	{ date: "2026-04-26", dau: 438, mau: 997, registrations: 15 },
	{ date: "2026-04-27", dau: 444, mau: 1004, registrations: 16 },
	{ date: "2026-04-28", dau: 449, mau: 1010, registrations: 18 },
	{ date: "2026-04-29", dau: 453, mau: 1015, registrations: 20 },
	{ date: "2026-04-30", dau: 451, mau: 1021, registrations: 17 },
	{ date: "2026-05-01", dau: 458, mau: 1026, registrations: 21 },
	{ date: "2026-05-02", dau: 462, mau: 1031, registrations: 19 },
	{ date: "2026-05-03", dau: 460, mau: 1036, registrations: 16 },
	{ date: "2026-05-04", dau: 466, mau: 1042, registrations: 18 },
	{ date: "2026-05-05", dau: 472, mau: 1048, registrations: 22 },
	{ date: "2026-05-06", dau: 475, mau: 1054, registrations: 20 },
	{ date: "2026-05-07", dau: 471, mau: 1059, registrations: 18 },
	{ date: "2026-05-08", dau: 479, mau: 1065, registrations: 21 },
	{ date: "2026-05-09", dau: 484, mau: 1072, registrations: 23 },
	{ date: "2026-05-10", dau: 481, mau: 1076, registrations: 19 },
	{ date: "2026-05-11", dau: 488, mau: 1083, registrations: 24 },
	{ date: "2026-05-12", dau: 492, mau: 1089, registrations: 21 },
	{ date: "2026-05-13", dau: 496, mau: 1094, registrations: 20 },
	{ date: "2026-05-14", dau: 495, mau: 1101, registrations: 22 },
	{ date: "2026-05-15", dau: 502, mau: 1108, registrations: 25 },
	{ date: "2026-05-16", dau: 507, mau: 1114, registrations: 23 },
	{ date: "2026-05-17", dau: 504, mau: 1119, registrations: 19 },
	{ date: "2026-05-18", dau: 511, mau: 1126, registrations: 24 },
	{ date: "2026-05-19", dau: 516, mau: 1132, registrations: 26 },
	{ date: "2026-05-20", dau: 519, mau: 1138, registrations: 22 },
	{ date: "2026-05-21", dau: 523, mau: 1143, registrations: 25 },
	{ date: "2026-05-22", dau: 520, mau: 1148, registrations: 21 },
	{ date: "2026-05-23", dau: 527, mau: 1152, registrations: 24 },
	{ date: "2026-05-24", dau: 525, mau: 1157, registrations: 20 },
	{ date: "2026-05-25", dau: 531, mau: 1161, registrations: 26 },
	{ date: "2026-05-26", dau: 535, mau: 1166, registrations: 25 },
	{ date: "2026-05-27", dau: 538, mau: 1170, registrations: 27 },
	{ date: "2026-05-28", dau: 534, mau: 1174, registrations: 22 },
	{ date: "2026-05-29", dau: 541, mau: 1178, registrations: 28 },
	{ date: "2026-05-30", dau: 545, mau: 1182, registrations: 25 },
	{ date: "2026-05-31", dau: 542, mau: 1185, registrations: 23 },
	{ date: "2026-06-01", dau: 549, mau: 1189, registrations: 27 },
	{ date: "2026-06-02", dau: 553, mau: 1192, registrations: 26 },
	{ date: "2026-06-03", dau: 551, mau: 1195, registrations: 24 },
	{ date: "2026-06-04", dau: 556, mau: 1198, registrations: 29 },
	{ date: "2026-06-05", dau: 560, mau: 1200, registrations: 28 },
	{ date: "2026-06-06", dau: 558, mau: 1201, registrations: 24 },
	{ date: "2026-06-07", dau: 564, mau: 1203, registrations: 30 },
	{ date: "2026-06-08", dau: 567, mau: 1204, registrations: 29 },
	{ date: "2026-06-09", dau: 565, mau: 1205, registrations: 26 },
	{ date: "2026-06-10", dau: 571, mau: 1206, registrations: 31 },
	{ date: "2026-06-11", dau: 574, mau: 1207, registrations: 28 },
	{ date: "2026-06-12", dau: 572, mau: 1208, registrations: 25 },
	{ date: "2026-06-13", dau: 578, mau: 1209, registrations: 32 },
	{ date: "2026-06-14", dau: 581, mau: 1209, registrations: 29 },
	{ date: "2026-06-15", dau: 584, mau: 1210, registrations: 33 },
];

const SUBSCRIPTION_MIX: readonly SubscriptionMixRow[] = [
	{ plan: "standard", share: 44, count: 272, fill: "var(--color-standard)" },
	{ plan: "pro", share: 23, count: 146, fill: "var(--color-pro)" },
	{ plan: "trial", share: 33, count: 206, fill: "var(--color-trial)" },
];

const DAILY_REGISTRATIONS_10D: readonly DailyRegistrationRow[] = [
	{ day: "Jun 6", farmers: 11, farms: 5, ponds: 14 },
	{ day: "Jun 7", farmers: 14, farms: 6, ponds: 18 },
	{ day: "Jun 8", farmers: 13, farms: 5, ponds: 16 },
	{ day: "Jun 9", farmers: 12, farms: 5, ponds: 15 },
	{ day: "Jun 10", farmers: 16, farms: 7, ponds: 21 },
	{ day: "Jun 11", farmers: 14, farms: 6, ponds: 19 },
	{ day: "Jun 12", farmers: 13, farms: 5, ponds: 16 },
	{ day: "Jun 13", farmers: 17, farms: 8, ponds: 22 },
	{ day: "Jun 14", farmers: 15, farms: 6, ponds: 18 },
	{ day: "Jun 15", farmers: 18, farms: 8, ponds: 24 },
];

const API_ERROR_RATES_7D: readonly ApiErrorRateRow[] = [
	{ day: "Tue", errorRatePct: 0.34, requestsK: 112 },
	{ day: "Wed", errorRatePct: 0.29, requestsK: 118 },
	{ day: "Thu", errorRatePct: 0.31, requestsK: 124 },
	{ day: "Fri", errorRatePct: 0.24, requestsK: 119 },
	{ day: "Sat", errorRatePct: 0.21, requestsK: 129 },
	{ day: "Sun", errorRatePct: 0.23, requestsK: 134 },
	{ day: "Mon", errorRatePct: 0.18, requestsK: 141 },
];

const PLATFORM_SUBSYSTEMS: readonly PlatformSubsystem[] = [
	{
		id: "auth-otp",
		name: "Auth & OTP",
		region: "SMS BD",
		uptimePct: "99.98%",
		latencyMs: 92,
		status: "Operational",
	},
	{
		id: "sync-engine",
		name: "Offline Sync API",
		region: "Outbox Queue",
		uptimePct: "99.95%",
		latencyMs: 118,
		status: "Operational",
	},
	{
		id: "farm-core",
		name: "Farm & Pond API",
		region: "Postgres Core",
		uptimePct: "99.97%",
		latencyMs: 64,
		status: "Operational",
	},
	{
		id: "billing-webhooks",
		name: "Billing Webhooks",
		region: "MFS Queue",
		uptimePct: "99.82%",
		latencyMs: 245,
		status: "Degraded",
	},
	{
		id: "backup-vault",
		name: "Backup Vault",
		region: "Snapshot Store",
		uptimePct: "100.0%",
		latencyMs: 76,
		status: "Operational",
	},
];

const RECENT_FARM_ONBOARDING: readonly FarmOnboardingRow[] = [
	{
		id: "FRM-624",
		farmName: "রহমান ফিশ ফার্ম",
		location: "Mymensingh",
		ownerName: "Tariqur Rahman",
		pondCount: 8,
		plan: "Pro",
		waitMinutes: 14,
		state: "verified",
	},
	{
		id: "FRM-623",
		farmName: "ব্রহ্মপুত্র হ্যাচারি",
		location: "Bogura",
		ownerName: "Mahmudul Hasan",
		pondCount: 12,
		plan: "Pro",
		waitMinutes: 28,
		state: "sync-check",
	},
	{
		id: "FRM-622",
		farmName: "পদ্মা অ্যাগ্রো ফিশারিজ",
		location: "Rajshahi",
		ownerName: "Kamrul Islam",
		pondCount: 5,
		plan: "Standard",
		waitMinutes: 46,
		state: "pending",
	},
	{
		id: "FRM-621",
		farmName: "মেঘনা তেলাপিয়া হ্যাচারি",
		location: "Cumilla",
		ownerName: "Nasrin Akter",
		pondCount: 6,
		plan: "Trial",
		waitMinutes: 68,
		state: "verified",
	},
];

const RECENT_ADMIN_ACTIVITIES: readonly AdminActivityItem[] = [
	{
		id: "ACT-901",
		title: "Pro tier activated for Rahman Fish Farm (Trishal)",
		actor: "Nusrat Jahan",
		time: "12m ago",
		category: "subscription",
	},
	{
		id: "ACT-900",
		title: "Approved monsoon dissolved oxygen advisory",
		actor: "Dr. Ariful Haque",
		time: "34m ago",
		category: "farm",
	},
	{
		id: "ACT-899",
		title: "Cleared offline outbox retry alert on shard-2",
		actor: "Tanvir Ahmed",
		time: "1h ago",
		category: "system",
	},
	{
		id: "ACT-898",
		title: "Verified encrypted nightly snapshot checksum",
		actor: "System Job",
		time: "3h ago",
		category: "security",
	},
];

export function getOverviewSnapshot(): OverviewSnapshot {
	const firstDay = ACTIVE_USERS_60D[0];
	const latestDay = ACTIVE_USERS_60D.at(-1);
	const dauToday = latestDay?.dau ?? 0;
	const mauCurrent = latestDay?.mau ?? 0;
	const dauGrowthPct =
		firstDay && firstDay.dau > 0
			? ((dauToday - firstDay.dau) / firstDay.dau) * 100
			: 0;

	return {
		meta: ADMIN_DEMO_META,
		kpis: OVERVIEW_KPIS,
		activeUsersSeries: ACTIVE_USERS_60D,
		dauToday,
		mauCurrent,
		dauGrowthPct,
		subscriptionMix: SUBSCRIPTION_MIX,
		paidSubscriptionsCount: 418,
		totalActiveFarms: 624,
		dailyRegistrations: DAILY_REGISTRATIONS_10D,
		apiErrorRates: API_ERROR_RATES_7D,
		platformUptimePct: "99.94%",
		platformSubsystems: PLATFORM_SUBSYSTEMS,
		recentFarmOnboarding: RECENT_FARM_ONBOARDING,
		recentAdminActivities: RECENT_ADMIN_ACTIVITIES,
	};
}
