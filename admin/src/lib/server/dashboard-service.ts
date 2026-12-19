import "server-only";

import { callBackendWithSession, type SessionBoundResult } from "@/lib/server/backend-client";
import type { AdminSessionCookiePayload } from "@/lib/server/session";
import type {
	DashboardAdminUser,
	DashboardCapabilities,
	DashboardFarmAnalyticsResponse,
	DashboardFarmsListResponse,
	DashboardMeResponse,
	DashboardOverviewMetrics,
	DashboardOverviewResponse,
	DashboardRecentActivitiesResponse,
	DashboardSubscriptionAnalyticsResponse,
	DashboardSystemHealthResponse,
	DashboardUserAnalyticsResponse,
	DashboardViewModel,
} from "@/lib/server/dashboard-types";

export type DashboardFailure = {
	ok: false;
	status: number;
	code: string;
	message: string;
	fieldErrors?: Record<string, string>;
};

type DashboardLoadResult =
	| { ok: true; data: DashboardViewModel; admin: DashboardAdminUser }
	| DashboardFailure;

type SectionLoad<T> =
	| { kind: "ok"; data: T }
	| { kind: "forbidden" }
	| { kind: "failed"; failure: DashboardFailure };

function normalizeRangeDays(raw: string | string[] | undefined): number {
	const value = Number(Array.isArray(raw) ? raw[0] : raw ?? 30);
	if (!Number.isFinite(value) || value < 1 || value > 365) {
		return 30;
	}
	return Math.floor(value);
}

function failureFrom<T>(result: Extract<SessionBoundResult<T>, { ok: false }>): DashboardFailure {
	return {
		ok: false,
		status: result.status,
		code: result.error.code ?? "BACKEND_ERROR",
		message: result.error.message ?? "Backend request failed.",
		...(("fieldErrors" in result.error && result.error.fieldErrors)
			? { fieldErrors: result.error.fieldErrors }
			: {}),
	};
}

async function loadSection<T>(params: {
	path: string;
	query?: Record<string, string | undefined>;
	session: AdminSessionCookiePayload;
}): Promise<SectionLoad<T>> {
	const result = await callBackendWithSession<T>(params);
	if (result.ok) {
		return { kind: "ok", data: result.data };
	}
	if (result.status === 403) {
		return { kind: "forbidden" };
	}
	return { kind: "failed", failure: failureFrom(result) };
}

function skipSection<T>(): Promise<SectionLoad<T>> {
	return Promise.resolve({ kind: "forbidden" });
}

function firstFailure(loads: SectionLoad<unknown>[]): DashboardFailure | null {
	for (const load of loads) {
		if (load.kind === "failed") {
			return load.failure;
		}
	}
	return null;
}

export async function loadDashboardData(params: {
	days: number;
	session: AdminSessionCookiePayload | null;
}): Promise<DashboardLoadResult> {
	const { days, session } = params;
	const query = { days: String(days), tz: "Asia/Dhaka" };

	const meRes = await callBackendWithSession<DashboardMeResponse>({
		path: "/auth/me",
		session,
	});
	if (meRes.ok === false) {
		return failureFrom(meRes);
	}
	if (!session) {
		return {
			ok: false,
			status: 401,
			code: "NO_SESSION",
			message: "Administrator session missing or expired.",
		};
	}

	const permissions = new Set(meRes.data.admin.permissions);
	const can = (permission: string): boolean => permissions.has(permission);
	const sectionParams = { session };

	const [overviewLoad, userLoad, farmAnalyticsLoad, subscriptionLoad, healthLoad, activityLoad, farmsLoad] =
		await Promise.all([
			can("platform.dashboard.read")
				? loadSection<DashboardOverviewResponse>({
						path: "/dashboard/overview",
						query,
						...sectionParams,
					})
				: skipSection<DashboardOverviewResponse>(),
			can("platform.users.read")
				? loadSection<DashboardUserAnalyticsResponse>({
						path: "/dashboard/user-analytics",
						query,
						...sectionParams,
					})
				: skipSection<DashboardUserAnalyticsResponse>(),
			can("platform.farms.read")
				? loadSection<DashboardFarmAnalyticsResponse>({
						path: "/dashboard/farm-analytics",
						query,
						...sectionParams,
					})
				: skipSection<DashboardFarmAnalyticsResponse>(),
			can("platform.billing.analytics.read")
				? loadSection<DashboardSubscriptionAnalyticsResponse>({
						path: "/dashboard/subscription-analytics",
						...sectionParams,
					})
				: skipSection<DashboardSubscriptionAnalyticsResponse>(),
			can("platform.monitoring.read")
				? loadSection<DashboardSystemHealthResponse>({
						path: "/dashboard/system-health",
						...sectionParams,
					})
				: skipSection<DashboardSystemHealthResponse>(),
			can("platform.audit.read")
				? loadSection<DashboardRecentActivitiesResponse>({
						path: "/dashboard/recent-activities",
						query: { limit: "8" },
						...sectionParams,
					})
				: skipSection<DashboardRecentActivitiesResponse>(),
			can("platform.farms.read")
				? loadSection<DashboardFarmsListResponse>({
						path: "/farms",
						query: { page: "1", pageSize: "5" },
						...sectionParams,
					})
				: skipSection<DashboardFarmsListResponse>(),
		]);

	const failure = firstFailure([
		overviewLoad,
		userLoad,
		farmAnalyticsLoad,
		subscriptionLoad,
		healthLoad,
		activityLoad,
		farmsLoad,
	]);
	if (failure) {
		return failure;
	}

	const metrics: DashboardOverviewMetrics =
		overviewLoad.kind === "ok" ? overviewLoad.data.metrics : {};
	const capabilities: DashboardCapabilities = {
		overview: overviewLoad.kind === "ok",
		userAnalytics: userLoad.kind === "ok",
		farmAnalytics: farmAnalyticsLoad.kind === "ok",
		subscriptionAnalytics: subscriptionLoad.kind === "ok",
		monitoring: healthLoad.kind === "ok",
		audit: activityLoad.kind === "ok",
		farms: farmsLoad.kind === "ok",
		subscriptions: can("platform.subscriptions.read"),
	};

	const viewModel: DashboardViewModel = {
		generatedAt: new Date().toISOString(),
		rangeDays: days,
		isEmpty: overviewLoad.kind === "ok" ? overviewLoad.data.isEmpty : false,
		capabilities,
		metrics,
		userAnalytics: userLoad.kind === "ok" ? userLoad.data.series : null,
		farmByDistrict: farmAnalyticsLoad.kind === "ok" ? farmAnalyticsLoad.data.byDistrict : null,
		farmRegistrations:
			farmAnalyticsLoad.kind === "ok" ? farmAnalyticsLoad.data.registrationsSeries : null,
		subscription:
			subscriptionLoad.kind === "ok"
				? {
						totalSubscriptions: subscriptionLoad.data.totalSubscriptions,
						activeMrrBdt: subscriptionLoad.data.activeMrrBdt,
						currency: subscriptionLoad.data.currency,
						byPlan: subscriptionLoad.data.byPlan,
						byStatus: subscriptionLoad.data.byStatus,
					}
				: null,
		health:
			healthLoad.kind === "ok"
				? {
						database: healthLoad.data.database,
						api: healthLoad.data.api,
						sync: healthLoad.data.sync,
						backups: healthLoad.data.backups,
						externalProviders: healthLoad.data.externalProviders,
					}
				: null,
		activities: activityLoad.kind === "ok" ? activityLoad.data.activities : [],
		recentFarms: farmsLoad.kind === "ok" ? farmsLoad.data.farms : [],
		recentFarmsTotal: farmsLoad.kind === "ok" ? farmsLoad.data.total : 0,
	};

	return { ok: true, data: viewModel, admin: meRes.data.admin };
}

export function parseDashboardRangeDays(
	raw: string | string[] | undefined
): number {
	return normalizeRangeDays(raw);
}
