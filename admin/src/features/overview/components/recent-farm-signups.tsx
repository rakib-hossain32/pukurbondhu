import type { ComponentProps } from "react";
import Link from "next/link";
import { ArrowRightIcon, MapPinIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

export type RecentFarmRow = {
	id: string;
	nameBn: string;
	nameEn: string;
	districtBn: string;
	upazilaBn: string;
	status: string;
	pondCount: number;
	plan: string | null;
	subscriptionStatus: string | null;
};

function statusVariant(
	status: string
): ComponentProps<typeof Badge>["variant"] {
	if (status === "ARCHIVED") {
		return "outline";
	}
	return "secondary";
}

export function RecentFarmSignups({
	farms,
	total,
	canViewFarms = false,
	canViewPlan = false,
	className,
	...props
}: ComponentProps<typeof Card> & {
	farms: readonly RecentFarmRow[];
	total: number;
	canViewFarms?: boolean;
	canViewPlan?: boolean;
}) {
	return (
		<Card
			className={cn(
				"flex flex-col gap-0 shadow-none md:col-span-2 dark:ring-0",
				className
			)}
			{...props}
		>
			<CardHeader className="border-b">
				<CardTitle>Recent farm registrations</CardTitle>
				<CardDescription>
				{canViewFarms
					? `Latest farms from the live registry (${total} total)`
					: "Farm registry access is not granted to your role"}
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-1 flex-col p-0">
			{!canViewFarms ? (
				<div className="flex min-h-40 flex-1 items-center justify-center px-4 text-center text-muted-foreground text-sm">
					Your administrator role does not include farm registry access.
				</div>
			) : farms.length === 0 ? (
					<div className="flex min-h-40 flex-1 items-center justify-center px-4 text-muted-foreground text-sm">
						No farms registered yet.
					</div>
				) : (
					<Table>
						<TableHeader>
							<TableRow className="hover:bg-transparent">
								<TableHead className="pl-4">Farm</TableHead>
								<TableHead className="hidden sm:table-cell">District</TableHead>
								<TableHead className="text-right">Ponds</TableHead>
								{canViewPlan ? (
									<TableHead className="text-right">Plan</TableHead>
								) : null}
								<TableHead className="pr-4 text-right">Status</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{farms.map((farm) => (
								<TableRow className="h-14 hover:bg-transparent" key={farm.id}>
									<TableCell className="max-w-40 truncate pl-4 font-medium">
										<div className="truncate">{farm.nameBn}</div>
										<div className="truncate font-normal text-muted-foreground text-xs">
											{farm.nameEn}
										</div>
									</TableCell>
									<TableCell className="hidden sm:table-cell">
										<span className="inline-flex items-center gap-1.5 text-muted-foreground text-sm">
											<MapPinIcon className="size-3.5 shrink-0" />
											<span className="truncate">{farm.districtBn}</span>
										</span>
									</TableCell>
									<TableCell className="text-right font-medium text-sm tabular-nums">
										{farm.pondCount}
									</TableCell>
									{canViewPlan ? (
										<TableCell className="text-right text-muted-foreground text-sm">
											{farm.plan ?? "—"}
										</TableCell>
									) : null}
									<TableCell className="pr-4 text-right">
										<Badge variant={statusVariant(farm.status)}>
											{farm.status}
										</Badge>
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				)}
			{canViewFarms ? (
				<div className="mt-auto flex justify-center border-t py-2.5">
					<Button asChild size="sm" variant="ghost">
						<Link href="/farms">
							View all farms
							<ArrowRightIcon aria-hidden="true" data-icon="inline-end" />
						</Link>
					</Button>
				</div>
			) : null}
			</CardContent>
		</Card>
	);
}
