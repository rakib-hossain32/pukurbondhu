"use client";

import Link from "next/link";
import { PlusIcon, SearchIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarGroup,
	SidebarHeader,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
} from "@/components/ui/sidebar";
import { LatestChange } from "@/components/layout/latest-change";
import { NavGroup } from "@/components/layout/nav-group";
import { PukurBondhuLogoIcon } from "@/components/layout/pukurbondhu-logo";
import { footerNavLinks, navGroups } from "@/lib/navigation";

export function AppSidebar({ pathname }: { pathname?: string }) {
	return (
		<Sidebar collapsible="icon" variant="inset">
			<SidebarHeader className="h-14 justify-center">
				<SidebarMenu>
					<SidebarMenuItem>
						<SidebarMenuButton asChild size="lg" tooltip="PukurBondhu Admin">
							<Link href="/">
								<div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
									<PukurBondhuLogoIcon className="size-5" />
								</div>
								<div className="grid flex-1 text-left leading-tight">
									<span className="truncate font-semibold text-sm tracking-tight">
										PukurBondhu
									</span>
									<span className="truncate text-[11px] text-muted-foreground">
										পুকুরবন্ধু · Platform Admin
									</span>
								</div>
							</Link>
						</SidebarMenuButton>
					</SidebarMenuItem>
				</SidebarMenu>
			</SidebarHeader>
			<SidebarContent>
				<SidebarGroup>
					<SidebarMenu>
						<SidebarMenuItem className="flex items-center gap-2">
							<SidebarMenuButton
								asChild
								className="min-w-8 bg-primary text-primary-foreground duration-200 ease-linear hover:bg-primary/90 hover:text-primary-foreground active:bg-primary/90 active:text-primary-foreground"
								tooltip="Support Queue"
							>
								<Link href="/support">
									<PlusIcon />
									<span>New Ticket</span>
								</Link>
							</SidebarMenuButton>
							<Button
								asChild
								aria-label="Browse farms directory"
								className="size-8 shrink-0 group-data-[collapsible=icon]:hidden"
								size="icon"
								variant="outline"
							>
								<Link href="/farms">
									<SearchIcon />
									<span className="sr-only">Browse farms directory</span>
								</Link>
							</Button>
						</SidebarMenuItem>
					</SidebarMenu>
				</SidebarGroup>
				{navGroups.map((group, index) => (
					<NavGroup
						key={group.label ?? `sidebar-group-${index}`}
						{...group}
						pathname={pathname}
					/>
				))}
			</SidebarContent>
			<SidebarFooter>
				<LatestChange />
				<SidebarMenu className="mt-2">
					{footerNavLinks.map((item) => (
						<SidebarMenuItem key={item.title}>
							<SidebarMenuButton
								asChild
								className="text-muted-foreground"
								isActive={item.path === pathname}
								size="sm"
								tooltip={item.title}
							>
								<Link href={item.path}>
									{item.icon ? <item.icon /> : null}
									<span>{item.title}</span>
								</Link>
							</SidebarMenuButton>
						</SidebarMenuItem>
					))}
				</SidebarMenu>
			</SidebarFooter>
		</Sidebar>
	);
}
