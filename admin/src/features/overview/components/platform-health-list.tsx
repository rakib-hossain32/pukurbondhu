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
import type { PlatformSubsystem } from "@/types/admin";
import { cn } from "@/lib/utils";

export function PlatformHealthList({
	subsystems,
	uptimePct,
	className,
	...props
}: ComponentProps<typeof Card> & {
	subsystems: readonly PlatformSubsystem[];
	uptimePct: string;
}) {
	return (
		<Card className={cn("flex flex-col gap-0 shadow-none dark:ring-0", className)} {...props}>
			<CardHeader className="border-b">
				<div className="flex items-center justify-between gap-2">
					<CardTitle>Platform health</CardTitle>
					<Badge className="font-normal tabular-nums" variant="secondary">
						{uptimePct} SLA
					</Badge>
				</div>
				<CardDescription>Core backend & sync services</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-1 flex-col p-0">
				<ul className="flex flex-1 flex-col divide-y divide-border">
					{subsystems.map((svc) => (
						<li className="flex items-center gap-3 px-4 py-3" key={svc.id}>
							<StatusIndicator
								color={svc.status === "Operational" ? "emerald" : "amber"}
								pulse={svc.status === "Degraded"}
							/>
							<div className="min-w-0 flex-1">
								<p className="truncate font-medium text-foreground text-sm leading-snug">
									{svc.name}
								</p>
								<p className="truncate text-muted-foreground text-xs leading-snug">
									{svc.region} · {svc.latencyMs} ms
								</p>
							</div>
							<span className="shrink-0 font-medium text-xs tabular-nums text-foreground">
								{svc.uptimePct}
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
