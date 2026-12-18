import type { ComponentProps } from "react";
import Link from "next/link";
import {
	ArrowRightIcon,
	Building2Icon,
	CreditCardIcon,
	LayersIcon,
	ShieldCheckIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import type { AdminActivityItem } from "@/types/admin";
import { cn } from "@/lib/utils";

function activityIcon(category: AdminActivityItem["category"]) {
	switch (category) {
		case "farm":
			return <Building2Icon className="text-primary" />;
		case "subscription":
			return <CreditCardIcon className="text-primary" />;
		case "security":
			return <ShieldCheckIcon className="text-primary" />;
		default:
			return <LayersIcon className="text-muted-foreground" />;
	}
}

export function SupportActivity({
	items,
	title = "Administrative activities",
	description = "Recent governance & operational events.",
	actionHref = "/audit-logs",
	actionLabel = "View Audit Logs",
	className,
	...props
}: ComponentProps<typeof Card> & {
	items: readonly AdminActivityItem[];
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
								{activityIcon(item.category)}
							</span>
							<div className="min-w-0 flex-1 space-y-1">
								<p className="line-clamp-2 text-pretty text-foreground text-xs leading-snug">
									{item.title}
								</p>
								<p className="truncate text-muted-foreground text-xs tabular-nums">
									{item.actor} · {item.time}
								</p>
							</div>
						</li>
					))}
				</ul>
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
