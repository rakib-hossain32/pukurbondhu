"use client";

import Link from "next/link";
import { AlertTriangleIcon, LogInIcon, RefreshCwIcon, ShieldOffIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";

export function DashboardErrorState({
	status,
	code,
	message,
	onRetry,
}: {
	status: number | null;
	code: string;
	message: string;
	onRetry: () => void;
}) {
	const isAuth = status === 401 || code === "NO_SESSION" || code === "ADMIN_SESSION_REVOKED";
	const isForbidden = status === 403;

	if (isAuth) {
		return (
			<Card className="shadow-none">
				<CardHeader>
					<div className="flex items-center gap-2">
						<LogInIcon className="size-4 text-primary" />
						<CardTitle>Administrator sign-in required</CardTitle>
					</div>
					<CardDescription>
						Your admin session is missing or has expired. Sign in again to load
						live platform telemetry.
					</CardDescription>
				</CardHeader>
				<CardContent className="flex flex-wrap gap-2">
					<Button asChild size="sm">
						<Link href="/login?next=/">Sign in</Link>
					</Button>
					<Button onClick={onRetry} size="sm" type="button" variant="outline">
						<RefreshCwIcon aria-hidden="true" />
						Retry
					</Button>
				</CardContent>
			</Card>
		);
	}

	if (isForbidden) {
		return (
			<Card className="shadow-none">
				<CardHeader>
					<div className="flex items-center gap-2">
						<ShieldOffIcon className="size-4 text-destructive" />
						<CardTitle>Permission denied</CardTitle>
					</div>
					<CardDescription>
						{message ||
							"Your administrator role does not include permission to read platform telemetry."}
					</CardDescription>
				</CardHeader>
				<CardContent>
					<p className="text-muted-foreground text-xs">
						This request was denied by the PukurBondhu backend authorization
						guard and recorded in the audit ledger. Contact a Super
						Administrator if you need dashboard access.
					</p>
				</CardContent>
			</Card>
		);
	}

	return (
		<Card className="shadow-none">
			<CardHeader>
				<div className="flex items-center gap-2">
					<AlertTriangleIcon className="size-4 text-destructive" />
					<CardTitle>Dashboard data unavailable</CardTitle>
				</div>
				<CardDescription>
					The backend did not return live telemetry, so no figures are shown.
					Nothing has been replaced with sample data.
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-wrap items-center gap-3">
				<Button onClick={onRetry} size="sm" type="button" variant="outline">
					<RefreshCwIcon aria-hidden="true" />
					Retry
				</Button>
				<span className="text-muted-foreground text-xs">
					{code}
					{status ? ` · HTTP ${status}` : ""} · {message}
				</span>
			</CardContent>
		</Card>
	);
}
