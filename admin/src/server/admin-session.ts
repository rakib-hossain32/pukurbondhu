import "server-only";

import { NextResponse } from "next/server";
import { callBackendWithToken, type UpstreamResult } from "@/lib/server/backend-client";
import {
	ADMIN_SESSION_MAX_AGE_SECONDS,
	attachAdminSessionCookie,
	clearAdminSessionCookie,
	readAdminSession,
} from "@/lib/server/session";
import type { DashboardAdminUser, DashboardMeResponse } from "@/lib/server/dashboard-types";

type LoginResponse = {
	requiresMfa: false;
	accessToken: string;
	sessionId: string;
	admin: DashboardAdminUser;
	requestId: string;
};

type MfaChallengeResponse = {
	requiresMfa: true;
	challengeToken: string;
	sessionId: string;
	expiresInSeconds: number;
	mfaEnrolled: boolean;
	admin: DashboardAdminUser;
	requestId: string;
};

type MfaVerifyResponse = {
	accessToken: string;
	sessionId: string;
	admin: DashboardAdminUser;
	requestId: string;
};

function jsonError(
	status: number,
	code: string,
	message: string,
	fieldErrors?: Record<string, string>
): NextResponse {
	return NextResponse.json(
		{ ok: false, code, message, ...(fieldErrors ? { fieldErrors } : {}) },
		{ status }
	);
}

function failureResponse(result: Extract<UpstreamResult<unknown>, { ok: false }>): NextResponse {
	return jsonError(
		result.status || 502,
		result.error.code ?? "BACKEND_ERROR",
		result.error.message ?? "Backend request failed.",
		result.error.fieldErrors
	);
}

export async function handleLogin(request: Request): Promise<NextResponse> {
	let body: { email?: string; password?: string };
	try {
		body = (await request.json()) as { email?: string; password?: string };
	} catch {
		return jsonError(400, "INVALID_JSON", "Invalid request body.");
	}
	if (!body.email || !body.password) {
		return jsonError(400, "MISSING_FIELDS", "Email and password are required.");
	}

	const result = await callBackendWithToken<
		LoginResponse | MfaChallengeResponse
	>({
		path: "/auth/login",
		method: "POST",
		token: "",
		body: { email: body.email, password: body.password },
	});
	if (!result.ok) {
		return failureResponse(result);
	}

	const payload = result.data;
	if (payload.requiresMfa) {
		return NextResponse.json({
			ok: true,
			requiresMfa: true,
			challengeToken: payload.challengeToken,
			expiresInSeconds: payload.expiresInSeconds,
			mfaEnrolled: payload.mfaEnrolled,
			admin: payload.admin,
		});
	}

	const response = NextResponse.json({
		ok: true,
		requiresMfa: false,
		admin: payload.admin,
	});
	return attachAdminSessionCookie(response, {
		accessToken: payload.accessToken,
		sessionId: payload.sessionId,
		expiresAt: new Date(
			Date.now() + ADMIN_SESSION_MAX_AGE_SECONDS * 1000
		).toISOString(),
	});
}

export async function handleMfaEnroll(request: Request): Promise<NextResponse> {
	const challengeToken = request.headers.get("x-mfa-challenge-token");
	if (!challengeToken) {
		return jsonError(400, "MISSING_CHALLENGE_TOKEN", "MFA challenge token is required.");
	}
	const result = await callBackendWithToken<{
		otpauthUri: string;
		secretBase32: string;
		recoveryCodes: string[];
	}>({
		path: "/auth/mfa/enroll",
		method: "POST",
		token: challengeToken,
	});
	if (!result.ok) {
		return failureResponse(result);
	}
	return NextResponse.json({ ok: true, ...result.data });
}

export async function handleMfaVerify(request: Request): Promise<NextResponse> {
	const challengeToken = request.headers.get("x-mfa-challenge-token");
	if (!challengeToken) {
		return jsonError(400, "MISSING_CHALLENGE_TOKEN", "MFA challenge token is required.");
	}
	let body: { code?: string };
	try {
		body = (await request.json()) as { code?: string };
	} catch {
		return jsonError(400, "INVALID_JSON", "Invalid request body.");
	}
	if (!body.code) {
		return jsonError(400, "MISSING_CODE", "Verification code is required.");
	}

	const result = await callBackendWithToken<MfaVerifyResponse>({
		path: "/auth/mfa/verify",
		method: "POST",
		token: challengeToken,
		body: { code: body.code },
	});
	if (!result.ok) {
		return failureResponse(result);
	}

	const response = NextResponse.json({
		ok: true,
		requiresMfa: false,
		admin: result.data.admin,
	});
	return attachAdminSessionCookie(response, {
		accessToken: result.data.accessToken,
		sessionId: result.data.sessionId,
		expiresAt: new Date(
			Date.now() + ADMIN_SESSION_MAX_AGE_SECONDS * 1000
		).toISOString(),
	});
}

export async function handleLogout(): Promise<NextResponse> {
	const session = await readAdminSession();
	if (session) {
		await callBackendWithToken({
			path: "/auth/logout",
			method: "POST",
			token: session.accessToken,
		});
	}
	return clearAdminSessionCookie(NextResponse.json({ ok: true }));
}

export async function handleMe(): Promise<NextResponse> {
	const session = await readAdminSession();
	if (!session) {
		return jsonError(401, "NO_SESSION", "Not authenticated.");
	}
	const result = await callBackendWithToken<DashboardMeResponse>({
		path: "/auth/me",
		token: session.accessToken,
	});
	if (!result.ok) {
		if (result.status === 401) {
			return clearAdminSessionCookie(failureResponse(result));
		}
		return failureResponse(result);
	}
	return NextResponse.json({ ok: true, admin: result.data.admin });
}
