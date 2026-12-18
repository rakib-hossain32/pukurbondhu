import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

/** Current page segment shown in the header — pass a nav item or `{ title, icon? }`. */
export type AppBreadcrumbPage = {
	title: string;
	path?: string;
	icon?: LucideIcon;
};

export function AppBreadcrumbs({ page }: { page?: AppBreadcrumbPage | null }) {
	if (!page?.title) {
		return null;
	}

	const isOverview = page.path === "/" || page.title === "Overview";
	const Icon = page.icon;

	return (
		<Breadcrumb>
			<BreadcrumbList>
				<BreadcrumbItem className="hidden sm:inline-flex">
					<BreadcrumbLink asChild>
						<Link href="/">PukurBondhu Admin</Link>
					</BreadcrumbLink>
				</BreadcrumbItem>
				<BreadcrumbSeparator className="hidden sm:inline-flex" />
				<BreadcrumbItem>
					<BreadcrumbPage className="flex items-center gap-2 [&>svg]:size-3.5">
						{Icon ? <Icon /> : null}
						{isOverview ? "Overview" : page.title}
					</BreadcrumbPage>
				</BreadcrumbItem>
			</BreadcrumbList>
		</Breadcrumb>
	);
}
