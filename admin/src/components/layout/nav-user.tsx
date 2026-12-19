"use client";

import Link from "next/link";
import {
	BellIcon,
	DatabaseBackupIcon,
	LifeBuoyIcon,
	LogOutIcon,
	Settings2Icon,
	ShieldCheckIcon,
	UserIcon,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAdminSession } from "@/components/layout/admin-session-context";

function initials(name: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean);
	if (parts.length === 0) return "AD";
	if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
	return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

export function NavUser() {
	const admin = useAdminSession();
	const name = admin?.displayName ?? "Not signed in";
	const role = admin
		? admin.roleCode.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())
		: "Sign in required";
	const fallbackInitials = admin ? initials(admin.displayName) : "?";

	async function handleSignOut() {
		await fetch("/api/admin/auth/logout", {
			method: "POST",
			credentials: "same-origin",
		}).catch(() => null);
		window.location.replace("/login");
	}

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<button
					aria-label={`Account menu for ${name}`}
					className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
					type="button"
				>
					<Avatar className="size-8">
						<AvatarFallback className="bg-primary/12 text-primary font-medium text-xs">
							{fallbackInitials}
						</AvatarFallback>
					</Avatar>
				</button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-64">
				<DropdownMenuGroup>
					<DropdownMenuLabel className="flex items-center gap-2.5 font-normal">
						<Avatar className="size-8 shrink-0">
							<AvatarFallback className="bg-primary/12 text-primary font-medium text-xs">
								{fallbackInitials}
							</AvatarFallback>
						</Avatar>
						<div className="min-w-0">
							<p className="truncate font-medium text-foreground text-sm">{name}</p>
							<p className="truncate text-muted-foreground text-xs">{role}</p>
							{admin ? (
								<p className="truncate text-muted-foreground text-[11px]">
									{admin.email}
								</p>
							) : null}
						</div>
					</DropdownMenuLabel>
				</DropdownMenuGroup>
				<DropdownMenuSeparator />
				<DropdownMenuGroup>
					<DropdownMenuItem asChild>
						<Link href="/admins">
							<UserIcon />
							Admin profile & role
						</Link>
					</DropdownMenuItem>
					<DropdownMenuItem asChild>
						<Link href="/settings">
							<Settings2Icon />
							Console settings
						</Link>
					</DropdownMenuItem>
				</DropdownMenuGroup>
				<DropdownMenuSeparator />
				<DropdownMenuGroup>
					<DropdownMenuItem asChild>
						<Link href="/notifications">
							<BellIcon />
							Notifications
						</Link>
					</DropdownMenuItem>
					<DropdownMenuItem asChild>
						<Link href="/support">
							<LifeBuoyIcon />
							Support desk
						</Link>
					</DropdownMenuItem>
					<DropdownMenuItem asChild>
						<Link href="/audit-logs">
							<ShieldCheckIcon />
							Audit ledger
						</Link>
					</DropdownMenuItem>
				</DropdownMenuGroup>
				<DropdownMenuSeparator />
				<DropdownMenuGroup>
					<DropdownMenuItem asChild>
						<Link href="/backup">
							<DatabaseBackupIcon />
							Backup & Security
						</Link>
					</DropdownMenuItem>
				</DropdownMenuGroup>
				<DropdownMenuSeparator />
				<DropdownMenuGroup>
					{admin ? (
						<DropdownMenuItem onSelect={handleSignOut} variant="destructive">
							<LogOutIcon />
							Sign out
						</DropdownMenuItem>
					) : (
						<DropdownMenuItem asChild>
							<Link href="/login">
								<LogOutIcon />
								Sign in
							</Link>
						</DropdownMenuItem>
					)}
				</DropdownMenuGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
