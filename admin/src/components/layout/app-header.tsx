"use client";

import Link from "next/link";
import { BellIcon, LifeBuoyIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { AppBreadcrumbs } from "@/components/layout/app-breadcrumbs";
import { CustomSidebarTrigger } from "@/components/layout/custom-sidebar-trigger";
import { NavUser } from "@/components/layout/nav-user";
import { StatusIndicator } from "@/components/data-display/indicator";
import { findNavItemByPath } from "@/lib/navigation";
import { cn } from "@/lib/utils";

export function AppHeader({ pathname }: { pathname?: string }) {
	const activeItem = findNavItemByPath(pathname);

	return (
		<header
			className={cn(
				"sticky top-0 z-50 flex h-14 shrink-0 items-center justify-between gap-2 border-b bg-background/95 px-4 backdrop-blur-xs md:px-6"
			)}
		>
			<div className="flex min-w-0 items-center gap-3">
				<CustomSidebarTrigger />
				<Separator
					className="mr-1 h-4 data-[orientation=vertical]:self-center"
					orientation="vertical"
				/>
				<AppBreadcrumbs page={activeItem} />
			</div>
			<div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
				<Badge
					className="hidden gap-1.5 font-normal text-xs sm:inline-flex"
					variant="secondary"
				>
					<StatusIndicator color="amber" pulse={false} />
					Demo Telemetry
				</Badge>
				<Button
					asChild
					aria-label="Open support tickets"
					size="icon-sm"
					variant="outline"
				>
					<Link href="/support">
						<LifeBuoyIcon />
					</Link>
				</Button>
				<Button
					asChild
					aria-label="View platform notifications"
					size="icon-sm"
					variant="outline"
				>
					<Link href="/notifications">
						<BellIcon />
					</Link>
				</Button>
				<Separator
					className="h-4 data-[orientation=vertical]:self-center"
					orientation="vertical"
				/>
				<NavUser />
			</div>
		</header>
	);
}

