import { DemoDataNotice } from "@/components/data-display/demo-data-notice";
import { CsatResponsesChart } from "@/components/dashboard/csat-responses-chart";
import { FirstReplyTimeChart } from "@/components/dashboard/first-reply-time-chart";
import { RecentConversations } from "@/components/dashboard/recent-conversations";
import { DashboardStats } from "@/components/dashboard/stats";
import { SupportActivity } from "@/components/dashboard/support-activity";
import { TeamOnDuty } from "@/components/dashboard/team-on-duty";
import type { SupportSnapshot } from "@/services/support-service";

export function PukurBondhuSupportView({
	snapshot,
}: {
	snapshot: SupportSnapshot;
}) {
	return (
		<div className="flex flex-col gap-4">
			<DemoDataNotice
				actionHref="/"
				actionLabel="Back to Overview"
				meta={snapshot.meta}
				subtitle="Farmer Helpdesk & Queue · সাপোর্ট ডেস্ক"
				title="Support Tickets"
			/>
			<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
				<DashboardStats stats={snapshot.kpis} />
				<RecentConversations
					actionHref="/audit-logs"
					actionLabel="Inspect audit events"
					description="Latest 4 farmer & manager conversations across in-app chat and email"
					tickets={snapshot.tickets}
					title="Recent support tickets"
				/>
				<TeamOnDuty
					description="Assigned Dhaka & regional support specialists right now"
					teammates={snapshot.teammates}
					title="Support team on duty"
				/>
				<SupportActivity
					actionHref="/notifications"
					actionLabel="Broadcasts & alerts"
					description="Recent SLA escalations & triage updates."
					items={snapshot.activities}
					title="Support activity"
				/>
				<CsatResponsesChart rows={snapshot.csatRows} />
				<FirstReplyTimeChart rows={snapshot.replyTimeRows} />
			</div>
		</div>
	);
}
