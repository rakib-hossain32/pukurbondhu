import type { ComponentProps } from "react";
import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { StatusIndicator } from "@/components/data-display/indicator";
import { cn } from "@/lib/utils";

export type PlatformHealthTone =
	| "healthy"
	| "degraded"
	| "critical"
	| "unknown"
	| "not_configured";

export type PlatformHealthItem = {
	id: string;
	name: string;
	detail: string;
	value: string;
	tone: PlatformHealthTone;
};

function indicatorColor(
	tone: PlatformHealthTone
): "emerald" | "amber" | "rose" | "sky" {
	switch (tone) {
		case "healthy":
			return "emerald";
		case "degraded":
			return "amber";
		case "critical":
			return "rose";
		default:
			return "sky";
	}
}

export function PlatformHealthList({
	items,
	badgeLabel,
	className,
	...props
}: ComponentProps<typeof Card> & {
	items: readonly PlatformHealthItem[];
	badgeLabel: string;
}) {
	return (
		<Card className={cn("flex flex-col gap-0 shadow-none dark:ring-0", className)} {...props}>
			<CardHeader className="border-b">
				<div className="flex items-center justify-between gap-2">
					<CardTitle>Platform health</CardTitle>
					<Badge className="font-normal tabular-nums" variant="secondary">
						{badgeLabel}
					</Badge>
				</div>
				<CardDescription>Live backend health & sync subsystems</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-1 flex-col p-0">
				<ul className="flex flex-1 flex-col divide-y divide-border">
					{items.map((item) => (
						<li className="flex items-center gap-3 px-4 py-3" key={item.id}>
							<StatusIndicator
								color={indicatorColor(item.tone)}
								pulse={item.tone === "degraded" || item.tone === "critical"}
							/>
							<div className="min-w-0 flex-1">
								<p className="truncate font-medium text-foreground text-sm leading-snug">
									{item.name}
								</p>
								<p className="truncate text-muted-foreground text-xs leading-snug">
									{item.detail}
								</p>
							</div>
							<span className="shrink-0 font-medium text-xs tabular-nums text-foreground">
								{item.value}
							</span>
						</li>
					))}
				</ul>
				<div className="mt-auto flex justify-center border-t py-2.5">
					<Button asChild size="sm" variant="ghost">
						<Link href="/monitoring">
							System Monitoring
							<ArrowRightIcon aria-hidden="true" data-icon="inline-end" />
						</Link>
					</Button>
				</div>
			</CardContent>
		</Card>
	);
}
