import type { ComponentProps } from "react";
import Link from "next/link";
import { ArrowRightIcon, MailIcon, MessageCircleIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";
import type { SupportTicketRow } from "@/types/admin";
import { cn } from "@/lib/utils";

function formatWaitTime(minutes: number): string {
	if (minutes <= 0) {
		return "Just now";
	}
	if (minutes === 1) {
		return "1 min";
	}
	if (minutes < 60) {
		return `${minutes} mins`;
	}
	const hours = Math.round(minutes / 60);
	return hours === 1 ? "About 1 hr" : `About ${hours} hrs`;
}

function statusVariant(
	state: SupportTicketRow["state"]
): ComponentProps<typeof Badge>["variant"] {
	if (state === "waiting") {
		return "destructive";
	}
	if (state === "snoozed") {
		return "outline";
	}
	return "secondary";
}

function statusLabel(state: SupportTicketRow["state"]): string {
	if (state === "waiting") {
		return "In queue";
	}
	if (state === "snoozed") {
		return "Snoozed";
	}
	return "Active";
}

function channelIcon(channel: SupportTicketRow["channel"]) {
	if (channel === "email") {
		return <MailIcon className="size-3.5 shrink-0" />;
	}
	return <MessageCircleIcon className="size-3.5 shrink-0" />;
}

export function RecentConversations({
	tickets,
	title = "Recent support threads",
	description = "Latest farmer & operator inquiries in queue",
	actionHref = "/support",
	actionLabel = "View all tickets",
	className,
	...props
}: ComponentProps<typeof Card> & {
	tickets: readonly SupportTicketRow[];
	title?: string;
	description?: string;
	actionHref?: string;
	actionLabel?: string;
}) {
	return (
		<Card
			className={cn(
				"flex flex-col gap-0 shadow-none md:col-span-2 dark:ring-0",
				className
			)}
			{...props}
		>
			<CardHeader className="border-b">
				<CardTitle>{title}</CardTitle>
				<CardDescription>{description}</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-1 flex-col p-0">
				<Table>
					<TableHeader>
						<TableRow className="hover:bg-transparent">
							<TableHead className="pl-4">Farm / Account</TableHead>
							<TableHead className="hidden sm:table-cell">Topic</TableHead>
							<TableHead>Channel</TableHead>
							<TableHead className="text-right">Wait</TableHead>
							<TableHead className="pr-4 text-right">Status</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{tickets.map((r) => (
							<TableRow className="h-14 hover:bg-transparent" key={r.id}>
								<TableCell className="max-w-36 truncate pl-4 font-medium">
									{r.farmOrUser}
								</TableCell>
								<TableCell className="hidden max-w-40 sm:table-cell">
									<div className="truncate text-muted-foreground text-sm">
										{r.subject}
									</div>
								</TableCell>
								<TableCell>
									<span className="inline-flex items-center gap-1.5 font-medium text-sm capitalize">
										{channelIcon(r.channel)}
										{r.channel}
									</span>
								</TableCell>
								<TableCell className="text-right text-muted-foreground text-sm tabular-nums">
									{formatWaitTime(r.waitMinutes)}
								</TableCell>
								<TableCell className="pr-4 text-right">
									<Badge variant={statusVariant(r.state)}>
										{statusLabel(r.state)}
									</Badge>
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
				<div className="mt-auto flex justify-center border-t py-2.5">
					<Button asChild size="sm" variant="ghost">
						<Link href={actionHref}>
							{actionLabel}
							<ArrowRightIcon aria-hidden="true" data-icon="inline-end" />
						</Link>
					</Button>
				</div>
			</CardContent>
		</Card>
	);
}
