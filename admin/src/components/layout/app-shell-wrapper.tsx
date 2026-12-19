import "server-only";

import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton";
import { AppShell } from "@/components/layout/app-shell";
import {
	AdminSessionProvider,
	type AdminSessionSummary,
} from "@/components/layout/admin-session-context";
import { callBackendWithSession } from "@/lib/server/backend-client";
import type { DashboardMeResponse } from "@/lib/server/dashboard-types";
import { readAdminSession } from "@/lib/server/session";

async function loadAdminSummary(): Promise<AdminSessionSummary> {
	const session = await readAdminSession();
	if (!session) {
		redirect("/login");
	}
	const result = await callBackendWithSession<DashboardMeResponse>({
		path: "/auth/me",
		session,
	});
	if (!result.ok) {
		if (result.status === 401 || result.status === 403) {
			redirect("/login");
		}
		return null;
	}
	const admin = result.data.admin;
	return {
		id: admin.id,
		email: admin.email,
		displayName: admin.displayName,
		roleCode: admin.roleCode,
		requiresMfa: admin.requiresMfa,
		mfaVerified: admin.mfaVerified,
		permissions: admin.permissions,
	};
}

export async function AdminShellFrame({ children }: { children: ReactNode }) {
	const admin = await loadAdminSummary();
	return (
		<AdminSessionProvider admin={admin}>
			<AppShell>{children}</AppShell>
		</AdminSessionProvider>
	);
}

export function AdminShellFallback() {
	return (
		<div className="flex h-svh overflow-hidden bg-background">
			<div className="hidden w-64 shrink-0 flex-col gap-3 border-r bg-sidebar p-4 md:flex">
				<div className="h-8 w-40 rounded-md bg-muted/70" />
				<div className="mt-4 h-8 w-full rounded-md bg-muted/70" />
				<div className="mt-2 h-7 w-full rounded-md bg-muted/50" />
				<div className="h-7 w-5/6 rounded-md bg-muted/50" />
				<div className="h-7 w-4/5 rounded-md bg-muted/50" />
			</div>
			<div className="flex min-h-0 flex-1 flex-col gap-4 p-4 md:p-6">
				<div className="h-14 shrink-0 rounded-lg bg-muted/70" />
				<div className="min-h-0 flex-1 overflow-hidden">
					<DashboardSkeleton />
				</div>
			</div>
		</div>
	);
}
