"use client";

import Link from "next/link";
import { BellIcon, LifeBuoyIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { AppBreadcrumbs } from "@/components/layout/app-breadcrumbs";
import { CustomSidebarTrigger } from "@/components/layout/custom-sidebar-trigger";
import { NavUser } from "@/components/layout/nav-user";
import { AdminHeaderBadge } from "@/components/layout/admin-header-badge";
import { PukurBondhuLogoIcon } from "@/components/layout/pukurbondhu-logo";
import { findNavItemByPath } from "@/lib/navigation";
import { cn } from "@/lib/utils";

export function AppHeader({
	pathname,
	minimal = false,
}: {
	pathname?: string;
	minimal?: boolean;
}) {
	const activeItem = findNavItemByPath(pathname);

	if (minimal) {
		return (
			<header
				className={cn(
					"sticky top-0 z-50 flex h-14 shrink-0 items-center justify-between gap-2 border-b bg-background/95 px-4 backdrop-blur-xs md:px-6"
				)}
			>
				<div className="flex min-w-0 items-center gap-2">
					<Link
						className="flex items-center gap-2 text-foreground text-sm"
						href="/"
					>
						<span className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
							<PukurBondhuLogoIcon className="size-5" />
						</span>
						<span className="font-semibold tracking-tight">PukurBondhu</span>
					</Link>
				</div>
			</header>
		);
	}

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
				<AdminHeaderBadge />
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

