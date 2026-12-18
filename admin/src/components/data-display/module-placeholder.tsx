import Link from "next/link";
import { ArrowLeftIcon, CheckCircle2Icon, DatabaseIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import type { PlaceholderModuleSpec } from "@/types/admin";

export function ModulePlaceholder({ spec }: { spec: PlaceholderModuleSpec }) {
	return (
		<div className="flex flex-col gap-4">
			<div className="flex flex-col gap-2 rounded-lg border bg-card px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
				<div className="min-w-0 flex flex-col gap-1">
					<div className="flex flex-wrap items-center gap-2">
						<Badge variant="secondary">{spec.category}</Badge>
						<Badge variant="outline">Planned · {spec.targetPhase}</Badge>
					</div>
					<h1 className="font-semibold text-lg tracking-tight text-foreground sm:text-xl">
						{spec.title}{" "}
						<span className="font-normal text-muted-foreground text-sm">
							({spec.bengaliTitle})
						</span>
					</h1>
					<p className="max-w-2xl text-pretty text-muted-foreground text-sm">
						{spec.summary}
					</p>
				</div>
				<Button asChild className="w-fit shrink-0" size="sm" variant="outline">
					<Link href="/">
						<ArrowLeftIcon aria-hidden="true" data-icon="inline-start" />
						Back to Overview
					</Link>
				</Button>
			</div>

			<div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
				<Card className="shadow-none lg:col-span-2 dark:ring-0">
					<CardHeader className="border-b">
						<CardTitle>Reserved Capabilities</CardTitle>
						<CardDescription>
							Module route verified; operational workflows connect in{" "}
							{spec.targetPhase}.
						</CardDescription>
					</CardHeader>
					<CardContent className="pt-4">
						<ul className="flex flex-col gap-3">
							{spec.plannedCapabilities.map((item) => (
								<li className="flex items-start gap-2.5 text-sm" key={item}>
									<CheckCircle2Icon className="mt-0.5 size-4 shrink-0 text-primary" />
									<span className="text-foreground/90">{item}</span>
								</li>
							))}
						</ul>
					</CardContent>
				</Card>

				<Card className="shadow-none dark:ring-0">
					<CardHeader className="border-b">
						<CardTitle>Domain Entities</CardTitle>
						<CardDescription>
							Locked schema dependencies without live API wiring yet.
						</CardDescription>
					</CardHeader>
					<CardContent className="flex flex-col gap-3 pt-4">
						<div className="flex flex-wrap gap-2">
							{spec.reservedEntities.map((entity) => (
								<Badge className="gap-1.5 font-mono text-xs" key={entity} variant="secondary">
									<DatabaseIcon className="size-3" />
									{entity}
								</Badge>
							))}
						</div>
						<Separator />
						<p className="text-xs leading-relaxed text-muted-foreground">
							Phase 12A preserves clean sidebar routing and Efferd Dashboard-3
							visual cadence while keeping production API mutations disconnected.
						</p>
					</CardContent>
				</Card>
			</div>
		</div>
	);
}

