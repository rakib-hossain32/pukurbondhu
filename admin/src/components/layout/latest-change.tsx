"use client";

import { useState } from "react";
import Link from "next/link";
import { XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const latestChange = {
		badge: "PHASE 12C",
		title: "Live telemetry connected",
		description: "Efferd foundation · PukurBondhu backend.",
	readMore: { href: "/monitoring", label: "System status" },
} as const;

export function LatestChange() {
	const [isOpen, setIsOpen] = useState(true);

	if (!isOpen) {
		return null;
	}

	return (
		<div
			className={cn(
				"group/latest-change relative flex size-full min-h-27 flex-col justify-center gap-1 overflow-hidden rounded-lg border bg-background px-4 pt-3 pb-1 *:text-nowrap",
				"transition-opacity group-data-[collapsible=icon]:pointer-events-none group-data-[collapsible=icon]:opacity-0"
			)}
		>
			<span className="font-mono font-light text-[10px] text-primary">
				{latestChange.badge}
			</span>
			<p className="font-heading font-medium text-xs text-foreground">
				{latestChange.title}
			</p>
			<span className="text-[10px] text-muted-foreground">
				{latestChange.description}
			</span>
			<Button
				asChild
				className="w-max px-0 font-normal text-xs text-primary"
				size="sm"
				variant="link"
			>
				<Link href={latestChange.readMore.href}>{latestChange.readMore.label}</Link>
			</Button>
			<Button
				aria-label="Dismiss release notice"
				className="absolute top-2 right-2 z-10 size-6 rounded-full opacity-0 transition-opacity group-hover/latest-change:opacity-100 focus-visible:opacity-100"
				onClick={() => setIsOpen(false)}
				size="icon-sm"
				type="button"
				variant="ghost"
			>
				<XIcon className="size-3.5 text-muted-foreground" />
			</Button>
		</div>
	);
}

