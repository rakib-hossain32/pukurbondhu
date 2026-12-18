"use client";

import { type ComponentProps, useState } from "react";
import { EllipsisIcon, ListChecksIcon, SendIcon } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { StatusIndicator } from "@/components/data-display/indicator";
import type { SupportTeammate } from "@/types/admin";
import { cn } from "@/lib/utils";

function getInitials(name: string) {
	return name
		.split(" ")
		.slice(0, 2)
		.map((word) => word.charAt(0).toUpperCase())
		.join("");
}

export function TeamOnDuty({
	teammates: initialTeammates,
	title = "Team on duty",
	description = "Support operators managing the PukurBondhu queue",
	className,
	...props
}: ComponentProps<typeof Card> & {
	teammates: readonly SupportTeammate[];
	title?: string;
	description?: string;
}) {
	const [teammates, setTeammates] = useState<SupportTeammate[]>(() => [
		...initialTeammates,
	]);

	function resolveNextTicket(id: string) {
		setTeammates((prev) =>
			prev.map((t) =>
				t.id === id ? { ...t, open: Math.max(0, t.open - 1) } : t
			)
		);
	}

	return (
		<Card className={cn("shadow-none dark:ring-0", className)} {...props}>
			<CardHeader className="border-b">
				<CardTitle>{title}</CardTitle>
				<CardDescription>{description}</CardDescription>
			</CardHeader>
			<CardContent className="p-0">
				<ul className="flex flex-col divide-y divide-border">
					{teammates.map((t) => (
						<li
							className="flex items-center gap-2.5 p-3 sm:gap-3"
							key={t.id}
						>
							<Avatar className="size-8 shrink-0">
								<AvatarFallback className="bg-primary/10 text-primary font-medium text-xs">
									{getInitials(t.name)}
								</AvatarFallback>
							</Avatar>
							<div className="min-w-0 flex-1 pr-1">
								<p className="truncate font-medium text-foreground text-sm leading-snug">
									{t.name}
								</p>
								<p className="flex items-center gap-2 text-[11px] text-muted-foreground leading-snug">
									<span className="flex shrink-0 items-center gap-1">
										<StatusIndicator
											color={t.status === "Online" ? "emerald" : "amber"}
											pulse={t.status === "Online"}
										/>
										{t.status}
									</span>
									<span className="inline-flex size-1 rounded-full bg-border" />
									<span className="tabular-nums">{t.open} assigned</span>
								</p>
							</div>
							<DropdownMenu>
								<DropdownMenuTrigger asChild>
									<Button
										aria-label={`Actions for ${t.name}`}
										size="icon-xs"
										variant="ghost"
									>
										<EllipsisIcon />
									</Button>
								</DropdownMenuTrigger>
								<DropdownMenuContent align="end" className="min-w-52">
									<DropdownMenuLabel className="font-normal text-muted-foreground text-xs">
										{t.name} · {t.role}
									</DropdownMenuLabel>
									<DropdownMenuSeparator />
									<DropdownMenuItem className="gap-2">
										<SendIcon className="size-4 opacity-70" />
										Message operator
									</DropdownMenuItem>
									<DropdownMenuItem
										className="gap-2"
										onClick={() => resolveNextTicket(t.id)}
									>
										<ListChecksIcon className="size-4 opacity-70" />
										Mark 1 ticket resolved
									</DropdownMenuItem>
								</DropdownMenuContent>
							</DropdownMenu>
						</li>
					))}
				</ul>
			</CardContent>
		</Card>
	);
}

