import type { ComponentProps } from "react";
import Link from "next/link";
import {
	ArrowRightIcon,
	Building2Icon,
	CreditCardIcon,
	LayersIcon,
	ShieldCheckIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

export type AuditActivityItem = {
	id: string;
	action: string;
	targetType: string;
	targetId: string;
	reason: string;
	result: "SUCCESS" | "DENIED" | "FAILURE";
	createdAt: string;
	actorName: string;
	actorRole: string | null;
};

function activityIcon(targetType: string) {
	if (targetType.includes("farm")) {
		return <Building2Icon className="text-primary" />;
	}
	if (targetType.includes("subscription") || targetType.includes("backup")) {
		return <CreditCardIcon className="text-primary" />;
	}
	if (
		targetType.includes("admin") ||
		targetType.includes("permission") ||
		targetType.includes("user")
	) {
		return <ShieldCheckIcon className="text-primary" />;
	}
	return <LayersIcon className="text-muted-foreground" />;
}

function relativeTime(iso: string): string {
	const diffMs = Date.now() - Date.parse(iso);
	if (!Number.isFinite(diffMs)) return iso;
	const minutes = Math.floor(diffMs / 60000);
	if (minutes < 1) return "just now";
	if (minutes < 60) return `${minutes}m ago`;
	const hours = Math.floor(minutes / 60);
	if (hours < 24) return `${hours}h ago`;
	const days = Math.floor(hours / 24);
	return `${days}d ago`;
}

export function ActivityFeed({
	items,
	title = "Recent administrative activities",
	description = "Live audit ledger entries from the PukurBondhu backend.",
	actionHref = "/audit-logs",
	actionLabel = "View Audit Logs",
	className,
	...props
}: ComponentProps<typeof Card> & {
	items: readonly AuditActivityItem[];
	title?: string;
	description?: string;
	actionHref?: string;
	actionLabel?: string;
}) {
	return (
		<Card
			className={cn("flex flex-col gap-0 shadow-none dark:ring-0", className)}
			{...props}
		>
			<CardHeader className="border-b">
				<CardTitle>{title}</CardTitle>
				<CardDescription>{description}</CardDescription>
			</CardHeader>
			<CardContent className="flex-1 px-0">
				{items.length === 0 ? (
					<div className="flex min-h-32 items-center justify-center px-4 text-muted-foreground text-sm">
						No administrative activity recorded yet.
					</div>
				) : (
					<ul className="flex flex-col divide-y divide-border">
						{items.map((item) => (
							<li
								className="flex min-h-18 items-center gap-3 px-4 py-2.5"
								key={item.id}
							>
								<span
									aria-hidden="true"
									className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted [&_svg]:size-4"
								>
									{activityIcon(item.targetType)}
								</span>
								<div className="min-w-0 flex-1 space-y-1">
									<div className="flex items-start justify-between gap-2">
										<p className="line-clamp-2 text-pretty text-foreground text-xs leading-snug">
											<span className="font-medium">{item.action}</span> ·{" "}
											{item.targetType}
										</p>
										<Badge
											className="shrink-0 font-normal text-[10px]"
											variant={
												item.result === "SUCCESS"
													? "secondary"
													: "destructive"
											}
										>
											{item.result}
										</Badge>
									</div>
									<p className="truncate text-muted-foreground text-xs tabular-nums">
										{item.actorName}
										{item.actorRole ? ` (${item.actorRole})` : ""} ·{" "}
										{relativeTime(item.createdAt)}
									</p>
								</div>
							</li>
						))}
					</ul>
				)}
			</CardContent>
			<div className="mt-auto flex items-center justify-center border-t py-2.5">
				<Button asChild size="sm" variant="ghost">
					<Link href={actionHref}>
						{actionLabel}
						<ArrowRightIcon aria-hidden="true" data-icon="inline-end" />
					</Link>
				</Button>
			</div>
		</Card>
	);
}
