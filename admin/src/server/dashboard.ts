import "server-only";

import { NextResponse } from "next/server";
import { loadDashboardData, parseDashboardRangeDays } from "@/lib/server/dashboard-service";
import {
	clearAdminSessionCookie,
	readAdminSession,
} from "@/lib/server/session";

export async function handleDashboard(request: Request): Promise<NextResponse> {
	const url = new URL(request.url);
	const days = parseDashboardRangeDays(url.searchParams.get("days") ?? undefined);
	const session = await readAdminSession();

	if (!session) {
		return NextResponse.json(
			{
				ok: false,
				status: 401,
				code: "NO_SESSION",
				message: "Administrator session missing or expired. Sign in again.",
			},
			{ status: 401 }
		);
	}

	const result = await loadDashboardData({ days, session });
	if (!result.ok) {
		const response = NextResponse.json(result, { status: result.status || 502 });
		return result.status === 401 ? clearAdminSessionCookie(response) : response;
	}

	return NextResponse.json({
		ok: true,
		admin: result.admin,
		data: result.data,
	});
}
