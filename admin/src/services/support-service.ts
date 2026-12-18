import type {
	AdminActivityItem,
	DataSourceMeta,
	KpiStat,
	SupportTeammate,
	SupportTicketRow,
} from "@/types/admin";
import { ADMIN_DEMO_META } from "@/services/demo-data-guard";

export type SupportCsatRow = {
	day: string;
	appChat: number;
	phoneSms: number;
	emailPortal: number;
};

export type SupportReplyTimeRow = {
	day: string;
	minutes: number;
};

export type SupportSnapshot = {
	meta: DataSourceMeta;
	kpis: readonly KpiStat[];
	teammates: readonly SupportTeammate[];
	tickets: readonly SupportTicketRow[];
	csatRows: readonly SupportCsatRow[];
	replyTimeRows: readonly SupportReplyTimeRow[];
	activities: readonly AdminActivityItem[];
};

const SUPPORT_KPIS: readonly KpiStat[] = [
	{
		id: "open-tickets",
		label: "Open queue",
		value: "18",
		delta: -14.2,
		footnote: "vs yesterday",
		lowerIsBetter: true,
		isDemo: true,
	},
	{
		id: "active-conversations",
		label: "Active farmer threads",
		value: "64",
		delta: 4.8,
		footnote: "Bangla & English support",
		lowerIsBetter: false,
		isDemo: true,
	},
	{
		id: "median-first-reply",
		label: "Median first reply",
		value: "3.8m",
		delta: -9.5,
		footnote: "vs last week",
		lowerIsBetter: true,
		isDemo: true,
	},
	{
		id: "support-csat",
		label: "CSAT (30d)",
		value: "95%",
		delta: 1.4,
		footnote: "vs prior 30d",
		lowerIsBetter: false,
		isDemo: true,
	},
];

const SUPPORT_TEAM: readonly SupportTeammate[] = [
	{
		id: "farhana",
		name: "Farhana Yasmin",
		role: "Mymensingh Desk",
		status: "Online",
		open: 7,
	},
	{
		id: "rafiq",
		name: "Rafiqul Islam",
		role: "Sync & Mobile QA",
		status: "Online",
		open: 5,
	},
	{
		id: "nusrat",
		name: "Nusrat Jahan",
		role: "Subscription Billing",
		status: "Away",
		open: 3,
	},
	{
		id: "mehedi",
		name: "Mehedi Hasan",
		role: "Rajshahi Aquaculture",
		status: "Online",
		open: 6,
	},
	{
		id: "sadia",
		name: "Sadia Afrin",
		role: "Onboarding Specialist",
		status: "Away",
		open: 2,
	},
];

const SUPPORT_TICKETS: readonly SupportTicketRow[] = [
	{
		id: "TCK-412",
		farmOrUser: "রহমান ফিশ ফার্ম",
		subject: "Pond 03 feed sync",
		channel: "chat",
		waitMinutes: 4,
		state: "waiting",
	},
	{
		id: "TCK-411",
		farmOrUser: "ব্রহ্মপুত্র হ্যাচারি",
		subject: "Manager OTP delay",
		channel: "chat",
		waitMinutes: 2,
		state: "open",
	},
	{
		id: "TCK-410",
		farmOrUser: "পদ্মা অ্যাগ্রো",
		subject: "Pro VAT invoice",
		channel: "email",
		waitMinutes: 48,
		state: "snoozed",
	},
	{
		id: "TCK-409",
		farmOrUser: "মেঘনা তেলাপিয়া",
		subject: "Worker pond access",
		channel: "email",
		waitMinutes: 9,
		state: "open",
	},
];

const SUPPORT_CSAT_10D: readonly SupportCsatRow[] = [
	{ day: "Jun 6", appChat: 12, phoneSms: 8, emailPortal: 4 },
	{ day: "Jun 7", appChat: 15, phoneSms: 10, emailPortal: 5 },
	{ day: "Jun 8", appChat: 14, phoneSms: 9, emailPortal: 4 },
	{ day: "Jun 9", appChat: 16, phoneSms: 11, emailPortal: 5 },
	{ day: "Jun 10", appChat: 13, phoneSms: 10, emailPortal: 4 },
	{ day: "Jun 11", appChat: 17, phoneSms: 9, emailPortal: 6 },
	{ day: "Jun 12", appChat: 14, phoneSms: 8, emailPortal: 5 },
	{ day: "Jun 13", appChat: 18, phoneSms: 11, emailPortal: 5 },
	{ day: "Jun 14", appChat: 15, phoneSms: 10, emailPortal: 6 },
	{ day: "Jun 15", appChat: 19, phoneSms: 12, emailPortal: 6 },
];

const SUPPORT_REPLY_TIMES_7D: readonly SupportReplyTimeRow[] = [
	{ day: "Tue", minutes: 5.1 },
	{ day: "Wed", minutes: 4.8 },
	{ day: "Thu", minutes: 4.9 },
	{ day: "Fri", minutes: 4.4 },
	{ day: "Sat", minutes: 4.2 },
	{ day: "Sun", minutes: 4.5 },
	{ day: "Mon", minutes: 3.8 },
];

const SUPPORT_ACTIVITY: readonly AdminActivityItem[] = [
	{
		id: "SACT-21",
		title: "Resolved Pond 02 sync conflict ticket for Trishal Estate",
		actor: "Rafiqul Islam",
		time: "8 min ago",
		category: "farm",
	},
	{
		id: "SACT-20",
		title: "Escalated MFS webhook reconciliation ticket to Billing",
		actor: "Farhana Yasmin",
		time: "24 min ago",
		category: "subscription",
	},
	{
		id: "SACT-19",
		title: "Published Bangla quick-reply macro for Bigha-to-Decimal help",
		actor: "Mehedi Hasan",
		time: "1 hr ago",
		category: "system",
	},
	{
		id: "SACT-18",
		title: "Verified owner phone reassignment with OTP audit trail",
		actor: "Nusrat Jahan",
		time: "3 hr ago",
		category: "security",
	},
];

export function getSupportSnapshot(): SupportSnapshot {
	return {
		meta: ADMIN_DEMO_META,
		kpis: SUPPORT_KPIS,
		teammates: SUPPORT_TEAM,
		tickets: SUPPORT_TICKETS,
		csatRows: SUPPORT_CSAT_10D,
		replyTimeRows: SUPPORT_REPLY_TIMES_7D,
		activities: SUPPORT_ACTIVITY,
	};
}
