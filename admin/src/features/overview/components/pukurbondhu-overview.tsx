"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRightIcon } from "lucide-react";
import { ActivityFeed, type AuditActivityItem } from "@/components/dashboard/activity-feed";
import { DashboardStats } from "@/components/dashboard/stats";
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton";
import { StatusIndicator } from "@/components/data-display/indicator";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import type { DashboardViewModel } from "@/lib/server/dashboard-types";
import { formatCurrency, formatInteger } from "@/lib/formater";
import type { KpiStat } from "@/types/admin";
import { ActiveUsersChart } from "@/features/overview/components/active-users-chart";
import { ApiErrorHealthChart, type HealthTone } from "@/features/overview/components/api-error-health-chart";
import {
	DashboardToolbar,
	type DashboardRangeDays,
} from "@/features/overview/components/dashboard-toolbar";
import { DashboardErrorState } from "@/features/overview/components/dashboard-states";
import { FarmGrowthChart } from "@/features/overview/components/farm-growth-chart";
import {
	PlatformHealthList,
	type PlatformHealthItem,
	type PlatformHealthTone,
} from "@/features/overview/components/platform-health-list";
import {
	RecentFarmSignups,
	type RecentFarmRow,
} from "@/features/overview/components/recent-farm-signups";
import { SubscriptionMixChart } from "@/features/overview/components/subscription-mix-chart";

type DashboardApiResponse =
	| {
			ok: true;
			admin: {
				id: string;
				email: string;
				displayName: string;
				roleCode: string;
				permissions: string[];
			};
			data: DashboardViewModel;
	  }
	| {
			ok: false;
			status: number;
			code: string;
			message: string;
	  };

const VALID_RANGES: readonly DashboardRangeDays[] = [7, 14, 30, 60, 90];

function parseRangeParam(raw: string | null): DashboardRangeDays {
	const n = Number(raw);
	return VALID_RANGES.includes(n as DashboardRangeDays)
		? (n as DashboardRangeDays)
		: 30;
}

function healthToneFromApi(
	health: NonNullable<DashboardViewModel["health"]>
): {
	apiTone: HealthTone;
	systemTone: PlatformHealthTone;
	errorRatePct: number | null;
} {
	const errorRatePct = health.api.errorRatePct;
	if (health.api.sampleCount === 0 || errorRatePct === null) {
		return { apiTone: "unknown", systemTone: "unknown", errorRatePct };
	}
	if (errorRatePct >= 5) {
		return { apiTone: "critical", systemTone: "critical", errorRatePct };
	}
	if (errorRatePct >= 1) {
		return { apiTone: "degraded", systemTone: "degraded", errorRatePct };
	}
	return { apiTone: "healthy", systemTone: "healthy", errorRatePct };
}

function externalProviderTone(
	status: "CONFIGURED" | "NOT_CONFIGURED"
): PlatformHealthTone {
	return status === "CONFIGURED" ? "healthy" : "not_configured";
}

function PermissionNotice({
	title,
	description,
	className,
}: {
	title: string;
	description: string;
	className?: string;
}) {
	return (
		<Card className={`shadow-none dark:ring-0 ${className ?? ""}`}>
			<CardHeader>
				<CardTitle>{title}</CardTitle>
				<CardDescription>{description}</CardDescription>
			</CardHeader>
			<CardContent>
				<p className="text-muted-foreground text-sm">
					Access is restricted by your administrator role. Restricted backend
					endpoints were not requested.
				</p>
			</CardContent>
		</Card>
	);
}

export function PukurBondhuOverview() {
	const router = useRouter();
	const searchParams = useSearchParams();
	const rangeDays = parseRangeParam(searchParams.get("days"));
	const [data, setData] = useState<DashboardViewModel | null>(null);
	const [admin, setAdmin] = useState<{ permissions: string[]; roleCode: string } | null>(null);
	const [loading, setLoading] = useState(true);
	const [refreshing, setRefreshing] = useState(false);
	const [error, setError] = useState<{
		status: number;
		code: string;
		message: string;
	} | null>(null);
	const requestCounter = useRef(0);

	const fetchFromNetwork = useCallback(
		async (days: DashboardRangeDays, requestId: number) => {
			try {
				const response = await fetch(
					`/api/admin/dashboard?days=${days}`,
					{ cache: "no-store", credentials: "same-origin" }
				);
				const payload = (await response.json().catch(() => null)) as
					| DashboardApiResponse
					| null;

				if (requestId !== requestCounter.current) return;

				if (!response.ok || !payload || payload.ok !== true) {
					const errPayload = payload && payload.ok === false ? payload : null;
					setError({
						status: errPayload?.status ?? response.status,
						code: errPayload?.code ?? "BACKEND_ERROR",
						message:
							errPayload?.message ??
							`Dashboard request failed (HTTP ${response.status}).`,
					});
					setData(null);
					return;
				}

				setData(payload.data);
				setAdmin({
					permissions: payload.admin.permissions,
					roleCode: payload.admin.roleCode,
				});
				setError(null);
			} catch {
				if (requestId !== requestCounter.current) return;
				setError({
					status: 0,
					code: "NETWORK_ERROR",
					message: "Could not reach the admin server route. Check connectivity and retry.",
				});
				setData(null);
			} finally {
				if (requestId === requestCounter.current) {
					setLoading(false);
					setRefreshing(false);
				}
			}
		},
		[]
	);

	useEffect(() => {
		const requestId = ++requestCounter.current;
		void fetchFromNetwork(rangeDays, requestId);
	}, [fetchFromNetwork, rangeDays]);

	const handleRefresh = () => {
		const requestId = ++requestCounter.current;
		setRefreshing(true);
		void fetchFromNetwork(rangeDays, requestId);
	};

	const handleRangeChange = (next: DashboardRangeDays) => {
		if (next === rangeDays) return;
		setRefreshing(true);
		const params = new URLSearchParams(searchParams.toString());
		params.set("days", String(next));
		router.replace(`/?${params.toString()}`, { scroll: false });
	};

	const handleExport = () => {
		if (!data) return;
		const blob = new Blob([JSON.stringify(data, null, 2)], {
			type: "application/json",
		});
		const url = URL.createObjectURL(blob);
		const anchor = document.createElement("a");
		anchor.href = url;
		anchor.download = `pukurbondhu-dashboard-${rangeDays}d.json`;
		anchor.click();
		URL.revokeObjectURL(url);
	};

	const permissions = admin?.permissions ?? [];
	const canExport = permissions.includes("platform.dashboard.read");
	const canViewSupportTickets = permissions.includes(
		"platform.support.tickets.read"
	);

	const kpis: readonly KpiStat[] = useMemo(() => {
		if (!data || !data.capabilities.overview) return [];
		const m = data.metrics;
		const stats: KpiStat[] = [];
		if (m.registeredUsers !== undefined) {
			stats.push({
				id: "registered-users",
				label: "Registered Users",
				value: formatInteger(m.registeredUsers),
				delta: null,
				footnote: "All roles (non-deleted)",
				lowerIsBetter: false,
				badge: "Live",
			});
		}
		if (m.dailyActiveUsers !== undefined) {
			stats.push({
				id: "active-users",
				label: "Active Users (24h)",
				value: formatInteger(m.dailyActiveUsers),
				delta: null,
				footnote: "Active in last 24h",
				lowerIsBetter: false,
				badge: "Live",
			});
		}
		if (m.activeFarms !== undefined) {
			stats.push({
				id: "active-farms",
				label: "Active Farms",
				value: formatInteger(m.activeFarms),
				delta: null,
				footnote: "Status ACTIVE",
				lowerIsBetter: false,
				badge: "Live",
			});
		}
		if (m.registeredPonds !== undefined) {
			stats.push({
				id: "registered-ponds",
				label: "Total Ponds",
				value: formatInteger(m.registeredPonds),
				delta: null,
				footnote: `${formatInteger(m.activeCultureCycles ?? 0)} active cycles`,
				lowerIsBetter: false,
				badge: "Live",
			});
		}
		if (m.activeSubscriptions !== undefined) {
			stats.push({
				id: "active-subscriptions",
				label: "Active Subscriptions",
				value: formatInteger(m.activeSubscriptions),
				delta: null,
				footnote: `${formatInteger(m.trialSubscriptions ?? 0)} trialing`,
				lowerIsBetter: false,
				badge: "Live",
			});
		}
		if (m.newRegistrations !== undefined) {
			stats.push({
				id: "new-registrations",
				label: "New Registrations",
				value: formatInteger(m.newRegistrations),
				delta: null,
				footnote: `Within ${data.rangeDays}-day window`,
				lowerIsBetter: false,
				badge: "Live",
			});
		}
		if (m.monthlyActiveUsers !== undefined) {
			stats.push({
				id: "monthly-active-users",
				label: "Monthly Active Users",
				value: formatInteger(m.monthlyActiveUsers),
				delta: null,
				footnote: "Active in last 30 days",
				lowerIsBetter: false,
				badge: "Live",
			});
		}
		if (data.capabilities.subscriptionAnalytics && data.subscription) {
			stats.push({
				id: "mrr",
				label: "Monthly Recurring Revenue",
				value: formatCurrency(data.subscription.activeMrrBdt),
				delta: null,
				footnote: `From ${formatInteger(data.subscription.totalSubscriptions)} subscriptions`,
				lowerIsBetter: false,
				badge: "Live",
			});
		}
		return stats;
	}, [data]);

	const activeUserSeries = useMemo(
		() =>
			(data?.userAnalytics ?? []).map((point) => ({
				date: point.date,
				dau: point.activeSessions,
				registrations: point.registrations,
			})),
		[data]
	);

	const healthItems: readonly PlatformHealthItem[] = useMemo(() => {
		if (!data || !data.capabilities.monitoring || !data.health) return [];
		const h = data.health;
		const { systemTone: overallTone, errorRatePct } = healthToneFromApi(h);
		const overallLabel =
			overallTone === "healthy"
				? "Healthy"
				: overallTone === "degraded"
					? "Degraded"
					: overallTone === "critical"
						? "Critical"
						: "Unknown";
		const backupTone: PlatformHealthTone =
			h.backups.status === "VERIFIED"
				? "healthy"
				: h.backups.status === "FAILED"
					? "critical"
					: "not_configured";
		const syncTone: PlatformHealthTone =
			h.sync.failedCount > 0 || h.sync.conflictCount > 0
				? "degraded"
				: "healthy";
		const crashAnrConfigured =
			h.externalProviders.crashFreeSessions.status === "CONFIGURED" &&
			h.externalProviders.androidAnr.status === "CONFIGURED";
		return [
			{
				id: "api-status",
				name: "API status",
				detail:
					h.api.sampleCount === 0
						? "No samples in last hour"
						: `${h.api.sampleCount} samples in last hour`,
				value: overallLabel,
				tone: overallTone,
			},
			{
				id: "api-latency",
				name: "API latency",
				detail: "Average request duration (last hour)",
				value:
					h.api.avgLatencyMs === null
						? "Unavailable"
						: `${h.api.avgLatencyMs} ms`,
				tone: h.api.avgLatencyMs === null ? "unknown" : "healthy",
			},
			{
				id: "error-rate",
				name: "Error rate",
				detail: `HTTP 5xx share of ${h.api.sampleCount} requests (last hour)`,
				value:
					errorRatePct === null
						? "Unavailable"
						: `${errorRatePct.toFixed(2)}%`,
				tone: overallTone,
			},
			{
				id: "database",
				name: "Database status",
				detail: `PostgreSQL ping ${h.database.latencyMs} ms`,
				value: h.database.status === "HEALTHY" ? "Healthy" : "Unknown",
				tone: h.database.status === "HEALTHY" ? "healthy" : "unknown",
			},
			{
				id: "sync",
				name: "Sync queue",
				detail: `${h.sync.conflictCount} conflicts · ${h.sync.failedCount} failed`,
				value: syncTone === "healthy" ? "Healthy" : "Degraded",
				tone: syncTone,
			},
			{
				id: "failed-sync",
				name: "Failed sync jobs",
				detail: "Sync operations in FAILED state",
				value: formatInteger(h.sync.failedCount),
				tone: h.sync.failedCount > 0 ? "degraded" : "healthy",
			},
			{
				id: "crash-anr",
				name: "Crash & ANR telemetry",
				detail: `Crash-free ${h.externalProviders.crashFreeSessions.status === "CONFIGURED" ? "configured" : "not configured"} · ANR ${h.externalProviders.androidAnr.status === "CONFIGURED" ? "configured" : "not configured"}`,
				value: crashAnrConfigured ? "Configured" : "Not configured",
				tone: crashAnrConfigured ? "healthy" : "not_configured",
			},
			{
				id: "backup",
				name: "Backup status",
				detail: h.backups.lastBackupAt
					? `Last run ${new Date(h.backups.lastBackupAt).toLocaleDateString("en-US", { day: "numeric", month: "short" })}`
					: "No recorded backup runs",
				value:
					h.backups.status === "NOT_CONFIGURED"
						? "Not configured"
						: h.backups.status,
				tone: backupTone,
			},
			{
				id: "cloud-backup",
				name: "Cloud backup provider",
				detail: "Encrypted off-site snapshot integration",
				value:
					h.externalProviders.cloudBackup.status === "CONFIGURED"
						? "Configured"
						: "Not configured",
				tone: externalProviderTone(h.externalProviders.cloudBackup.status),
			},
		];
	}, [data]);

	const recentFarms: readonly RecentFarmRow[] = useMemo(
		() =>
			(data?.capabilities.farms ? data.recentFarms : []).map((farm) => ({
				id: farm.id,
				nameBn: farm.nameBn,
				nameEn: farm.nameEn,
				districtBn: farm.districtBn,
				upazilaBn: farm.upazilaBn,
				status: farm.status,
				pondCount: farm._count.ponds,
				plan: farm.subscription?.plan ?? null,
				subscriptionStatus: farm.subscription?.status ?? null,
			})),
		[data]
	);

	const activities: readonly AuditActivityItem[] = useMemo(
		() =>
			(data?.capabilities.audit ? data.activities : []).map((activity) => ({
				id: activity.id,
				action: activity.action,
				targetType: activity.targetType,
				targetId: activity.targetId,
				reason: activity.reason,
				result: activity.result,
				createdAt: activity.createdAt,
				actorName: activity.admin?.displayName ?? "System",
				actorRole: activity.admin?.role.code ?? null,
			})),
		[data]
	);

	if (loading && !data) {
		return <DashboardSkeleton />;
	}

	if (error && !data) {
		return (
			<div className="flex flex-col gap-4">
				<DashboardToolbar
					canExport={canExport}
					generatedAt={null}
					isRefreshing={refreshing}
					onExport={handleExport}
					onRangeChange={handleRangeChange}
					onRefresh={handleRefresh}
					rangeDays={rangeDays}
				/>
				<DashboardErrorState
					code={error.code}
					message={error.message}
					onRetry={handleRefresh}
					status={error.status}
				/>
			</div>
		);
	}

	if (!data) {
		return <DashboardSkeleton />;
	}

	const healthState = data.health ? healthToneFromApi(data.health) : null;
	const apiTone = healthState?.apiTone ?? "unknown";
	const errorRatePct = healthState?.errorRatePct ?? null;
	const systemTone = healthState?.systemTone ?? "unknown";
	const hasHealth = Boolean(data.capabilities.monitoring && data.health);
	const overallBadgeLabel = hasHealth
		? systemTone === "healthy"
			? "Live"
			: systemTone === "degraded"
				? "Degraded"
				: systemTone === "critical"
					? "Critical"
					: "Unknown"
		: "Scoped";

	const overallSubtitle = !data.capabilities.overview
		? "Your administrator role receives a permission-scoped dashboard. Restricted sections were not requested from the backend."
		: data.isEmpty
			? "No platform records exist yet; metrics will appear as farmers onboard."
			: `Live PostgreSQL aggregates for the last ${data.rangeDays} days${hasHealth && data.health ? ` (${data.health.database.status.toLowerCase()} DB, ${data.health.api.sampleCount} API samples in the last hour)` : ""}.`;

	const restrictedSections: string[] = [];
	if (!data.capabilities.overview) restrictedSections.push("Overview metrics");
	if (!data.capabilities.userAnalytics) restrictedSections.push("User analytics");
	if (!data.capabilities.farmAnalytics) restrictedSections.push("Farm analytics");
	if (!data.capabilities.subscriptionAnalytics) {
		restrictedSections.push("Subscription analytics");
	}
	if (!data.capabilities.monitoring) restrictedSections.push("System health");

	return (
		<div className="flex flex-col gap-4">
			{error ? (
				<DashboardErrorState
					code={error.code}
					message={error.message}
					onRetry={handleRefresh}
					status={error.status}
				/>
			) : null}

			<div className="flex flex-col gap-3 rounded-lg border bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
				<div className="min-w-0 flex flex-col gap-1">
					<div className="flex flex-wrap items-center gap-2">
						<h1 className="font-semibold text-base tracking-tight text-foreground sm:text-lg">
							Platform Overview
						</h1>
						<Badge className="gap-1.5 font-normal" variant="secondary">
							<StatusIndicator
								color={
									!hasHealth
										? "sky"
										: systemTone === "healthy"
											? "emerald"
											: systemTone === "critical"
												? "rose"
												: "amber"
								}
								pulse={hasHealth && systemTone === "degraded"}
							/>
							{overallBadgeLabel}
						</Badge>
					</div>
					<p className="text-pretty text-muted-foreground text-xs sm:text-sm">
						{overallSubtitle}
					</p>
				</div>
				{canViewSupportTickets ? (
					<Button asChild className="w-fit shrink-0" size="sm" variant="outline">
						<Link href="/support">
							Support Tickets
							<ArrowRightIcon aria-hidden="true" data-icon="inline-end" />
						</Link>
					</Button>
				) : null}
			</div>

			<DashboardToolbar
				canExport={canExport}
				generatedAt={data.generatedAt}
				isRefreshing={refreshing}
				onExport={handleExport}
				onRangeChange={handleRangeChange}
				onRefresh={handleRefresh}
				rangeDays={rangeDays}
			/>

			{data.capabilities.overview && data.isEmpty ? (
				<div className="rounded-lg border border-dashed bg-muted/40 px-4 py-3 text-muted-foreground text-sm">
					No users, farms, ponds or subscriptions exist in the database yet.
					Figures below are zero until real records are created.
				</div>
			) : null}

			<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
				{restrictedSections.length > 0 ? (
					<PermissionNotice
						className="md:col-span-2 lg:col-span-4"
						description={`Not available to your role: ${restrictedSections.join(", ")}.`}
						title="Permission-scoped dashboard"
					/>
				) : null}

				{kpis.length > 0 ? (
					<DashboardStats stats={kpis} />
				) : data.capabilities.overview ? (
					<div className="flex min-h-24 items-center justify-center rounded-lg border border-dashed bg-muted/40 px-4 text-center text-muted-foreground text-sm md:col-span-2 lg:col-span-4">
						No overview metrics are available for your role.
					</div>
				) : null}

				{data.capabilities.userAnalytics && data.userAnalytics ? (
					<ActiveUsersChart
						dauToday={data.metrics.dailyActiveUsers ?? 0}
						mauCurrent={data.metrics.monthlyActiveUsers ?? 0}
						rangeDays={data.rangeDays}
						rows={activeUserSeries}
					/>
				) : null}
				{data.capabilities.subscriptionAnalytics && data.subscription ? (
					<SubscriptionMixChart
						activeMrrBdt={data.subscription.activeMrrBdt}
						byPlan={data.subscription.byPlan}
						currency={data.subscription.currency ?? "BDT"}
						totalSubscriptions={data.subscription.totalSubscriptions}
					/>
				) : null}

				{data.capabilities.farmAnalytics && data.farmRegistrations ? (
					<FarmGrowthChart
						rangeDays={data.rangeDays}
						rows={data.farmRegistrations}
					/>
				) : null}
				{hasHealth && data.health ? (
					<>
						<ApiErrorHealthChart
							errorRatePct={errorRatePct}
							sampleCount={data.health.api.sampleCount}
							tone={apiTone}
						/>

						<PlatformHealthList
							badgeLabel={
								systemTone === "healthy"
									? "Healthy"
									: systemTone === "unknown"
										? "Unknown"
										: systemTone === "degraded"
											? "Degraded"
											: "Critical"
							}
							items={healthItems}
						/>
					</>
				) : null}
				<RecentFarmSignups
					canViewFarms={data.capabilities.farms}
					canViewPlan={
						data.capabilities.farms && data.capabilities.subscriptions
					}
					farms={recentFarms}
					total={data.capabilities.farms ? data.recentFarmsTotal : 0}
				/>
				{data.capabilities.audit ? (
					<ActivityFeed
						description="Live audit ledger entries from the PukurBondhu backend."
						items={activities}
						title="Recent administrative activities"
					/>
				) : (
					<PermissionNotice
						description="Recent administrative activities require platform.audit.read."
						title="Recent administrative activities"
					/>
				)}
			</div>
		</div>
	);
}
