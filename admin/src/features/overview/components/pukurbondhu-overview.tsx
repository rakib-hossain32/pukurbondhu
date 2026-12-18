import { DemoDataNotice } from "@/components/data-display/demo-data-notice";
import { DashboardStats } from "@/components/dashboard/stats";
import { SupportActivity } from "@/components/dashboard/support-activity";
import { ActiveUsersChart } from "@/features/overview/components/active-users-chart";
import { ApiErrorHealthChart } from "@/features/overview/components/api-error-health-chart";
import { PlatformHealthList } from "@/features/overview/components/platform-health-list";
import { RecentFarmSignups } from "@/features/overview/components/recent-farm-signups";
import { RegistrationsChart } from "@/features/overview/components/registrations-chart";
import { SubscriptionMixChart } from "@/features/overview/components/subscription-mix-chart";
import type { OverviewSnapshot } from "@/services/overview-service";

export function PukurBondhuOverview({
	snapshot,
}: {
	snapshot: OverviewSnapshot;
}) {
	return (
		<div className="flex flex-col gap-4">
			<DemoDataNotice
				actionHref="/support"
				actionLabel="Support Tickets"
				meta={snapshot.meta}
				subtitle="পুকুরবন্ধু অপারেশনস"
				title="Platform Overview"
			/>
			<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
				<DashboardStats stats={snapshot.kpis} />
				<ActiveUsersChart
					dauToday={snapshot.dauToday}
					mauCurrent={snapshot.mauCurrent}
					rows={snapshot.activeUsersSeries}
				/>
				<SubscriptionMixChart
					rows={snapshot.subscriptionMix}
					totalActiveFarms={snapshot.totalActiveFarms}
				/>
				<RegistrationsChart rows={snapshot.dailyRegistrations} />
				<ApiErrorHealthChart
					platformUptimePct={snapshot.platformUptimePct}
					rows={snapshot.apiErrorRates}
				/>
				<PlatformHealthList
					subsystems={snapshot.platformSubsystems}
					uptimePct={snapshot.platformUptimePct}
				/>
				<RecentFarmSignups farms={snapshot.recentFarmOnboarding} />
				<SupportActivity
					actionHref="/audit-logs"
					actionLabel="View Audit Logs"
					description="Recent governance & operational actions."
					items={snapshot.recentAdminActivities}
					title="Recent administrative activities"
				/>
			</div>
		</div>
	);
}
