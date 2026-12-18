import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatusIndicator } from "@/components/data-display/indicator";
import type { DataSourceMeta } from "@/types/admin";
import { ArrowRightIcon } from "lucide-react";

type DemoDataNoticeProps = {
	title: string;
	subtitle: string;
	meta: DataSourceMeta;
	actionHref?: string;
	actionLabel?: string;
};

export function DemoDataNotice({
	title,
	subtitle,
	meta,
	actionHref,
	actionLabel,
}: DemoDataNoticeProps) {
	return (
		<div className="flex flex-col gap-3 rounded-lg border bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
			<div className="min-w-0 flex flex-col gap-1">
				<div className="flex flex-wrap items-center gap-2">
					<h1 className="font-semibold text-base tracking-tight text-foreground sm:text-lg">
						{title}
					</h1>
					<Badge className="gap-1.5 font-normal" variant="secondary">
						<StatusIndicator color="amber" pulse={false} />
						{meta.label}
					</Badge>
				</div>
				<p className="text-pretty text-muted-foreground text-xs sm:text-sm">
					{subtitle} — <span className="text-foreground/80">{meta.generatedWindow}</span>.{" "}
					{meta.disclaimer}
				</p>
			</div>
			{actionHref && actionLabel ? (
				<Button asChild className="w-fit shrink-0" size="sm" variant="outline">
					<Link href={actionHref}>
						{actionLabel}
						<ArrowRightIcon aria-hidden="true" data-icon="inline-end" />
					</Link>
				</Button>
			) : null}
		</div>
	);
}

