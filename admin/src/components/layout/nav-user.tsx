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

const operator = {
	name: "Tanvir Ahmed",
	initials: "TA",
	email: "ops-admin@pukurbondhu.demo",
	role: "Platform Super Admin",
};

export function NavUser() {
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<button
					aria-label={`Account menu for ${operator.name}`}
					className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
					type="button"
				>
					<Avatar className="size-8">
						<AvatarFallback className="bg-primary/12 text-primary font-medium text-xs">
							{operator.initials}
						</AvatarFallback>
					</Avatar>
				</button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-64">
				<DropdownMenuGroup>
					<DropdownMenuLabel className="flex items-center gap-2.5 font-normal">
						<Avatar className="size-8 shrink-0">
							<AvatarFallback className="bg-primary/12 text-primary font-medium text-xs">
								{operator.initials}
							</AvatarFallback>
						</Avatar>
						<div className="min-w-0">
							<p className="truncate font-medium text-foreground text-sm">
								{operator.name}
							</p>
							<p className="truncate text-muted-foreground text-xs">
								{operator.role}
							</p>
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
					<DropdownMenuItem disabled variant="destructive">
						<LogOutIcon />
						Sign out (Preview mode)
					</DropdownMenuItem>
				</DropdownMenuGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

