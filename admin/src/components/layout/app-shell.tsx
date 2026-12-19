"use client";

import { usePathname } from "next/navigation";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppHeader } from "@/components/layout/app-header";
import { AppSidebar } from "@/components/layout/app-sidebar";

export function AppShell({
	children,
	pathname: pathnameOverride,
}: {
	children: React.ReactNode;
	pathname?: string;
}) {
	const routerPathname = usePathname();
	const activePathname = pathnameOverride ?? routerPathname ?? "/";

	return (
		<div className="overflow-hidden">
			<SidebarProvider className="relative h-svh">
				<AppSidebar pathname={activePathname} />
		<SidebarInset className="min-h-0 md:peer-data-[variant=inset]:ml-0">
			<AppHeader pathname={activePathname} />
			<main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 md:p-6">
						{children}
					</main>
				</SidebarInset>
			</SidebarProvider>
		</div>
	);
}

