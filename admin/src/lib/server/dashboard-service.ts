import "server-only";

import { callBackendWithSession, type SessionBoundResult } from "@/lib/server/backend-client";
import type { AdminSessionCookiePayload } from "@/lib/server/session";
import type {
	DashboardAdminUser,
	DashboardFarmAnalyticsResponse,
	DashboardFarmsListResponse,
	DashboardMeResponse,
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

export async function loadDashboardData(params: {
	days: number;
	session: AdminSessionCookiePayload | null;
}): Promise<DashboardLoadResult> {
	const { days, session } = params;
	const query = { days: String(days), tz: "Asia/Dhaka" };

	const endpoints = {
		overview: "/dashboard/overview",
		userAnalytics: "/dashboard/user-analytics",
		farmAnalytics: "/dashboard/farm-analytics",
		subscriptionAnalytics: "/dashboard/subscription-analytics",
		systemHealth: "/dashboard/system-health",
		recentActivities: "/dashboard/recent-activities",
	} as const;

	const [
		meRes,
		overviewRes,
		userAnalyticsRes,
		farmAnalyticsRes,
		subscriptionRes,
		healthRes,
		activitiesRes,
	] = await Promise.all([
		callBackendWithSession<DashboardMeResponse>({
			path: "/auth/me",
			session,
		}),
		callBackendWithSession<DashboardOverviewResponse>({
			path: endpoints.overview,
			query,
			session,
		}),
		callBackendWithSession<DashboardUserAnalyticsResponse>({
			path: endpoints.userAnalytics,
			query,
			session,
		}),
		callBackendWithSession<DashboardFarmAnalyticsResponse>({
			path: endpoints.farmAnalytics,
			query,
			session,
		}),
		callBackendWithSession<DashboardSubscriptionAnalyticsResponse>({
			path: endpoints.subscriptionAnalytics,
			session,
		}),
		callBackendWithSession<DashboardSystemHealthResponse>({
			path: endpoints.systemHealth,
			session,
		}),
		callBackendWithSession<DashboardRecentActivitiesResponse>({
			path: endpoints.recentActivities,
			query: { limit: "8" },
			session,
		}),
	]);

	if (meRes.ok === false) {
		return failureFrom(meRes);
	}
	if (overviewRes.ok === false) return failureFrom(overviewRes);
	if (userAnalyticsRes.ok === false) return failureFrom(userAnalyticsRes);
	if (farmAnalyticsRes.ok === false) return failureFrom(farmAnalyticsRes);
	if (subscriptionRes.ok === false) return failureFrom(subscriptionRes);
	if (healthRes.ok === false) return failureFrom(healthRes);
	if (activitiesRes.ok === false) return failureFrom(activitiesRes);

	let recentFarms: DashboardFarmsListResponse | null = null;
	const canReadFarms = meRes.data.admin.permissions.includes("admin.farms.read");
	if (canReadFarms) {
		const farmsRes = await callBackendWithSession<DashboardFarmsListResponse>({
			path: "/farms",
			query: { page: "1", pageSize: "5" },
			session,
		});
		if (farmsRes.ok) {
			recentFarms = farmsRes.data;
		}
	}

	const overview = overviewRes.data;
	const userAnalytics = userAnalyticsRes.data;
	const farmAnalytics = farmAnalyticsRes.data;
	const subscription = subscriptionRes.data;
	const healthData = healthRes.data;
	const activities = activitiesRes.data;

	const viewModel: DashboardViewModel = {
		generatedAt: new Date().toISOString(),
		rangeDays: days,
		isEmpty: overview.isEmpty,
		metrics: overview.metrics,
		userAnalytics: userAnalytics.series,
		farmByDistrict: farmAnalytics.byDistrict,
		farmRegistrations: farmAnalytics.registrationsSeries,
		subscription: {
			totalSubscriptions: subscription.totalSubscriptions,
			activeMrrBdt: subscription.activeMrrBdt,
			currency: subscription.currency,
			byPlan: subscription.byPlan,
			byStatus: subscription.byStatus,
		},
		health: {
			database: healthData.database,
			api: healthData.api,
			sync: healthData.sync,
			backups: healthData.backups,
			externalProviders: healthData.externalProviders,
		},
		activities: activities.activities,
		recentFarms: recentFarms?.farms ?? [],
		recentFarmsTotal: recentFarms?.total ?? 0,
	};

	return { ok: true, data: viewModel, admin: meRes.data.admin };
}

export function parseDashboardRangeDays(
	raw: string | string[] | undefined
): number {
	return normalizeRangeDays(raw);
}
