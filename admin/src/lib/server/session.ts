import "server-only";

import { cookies } from "next/headers";
import type { NextResponse } from "next/server";

export const ADMIN_SESSION_COOKIE = "pb_admin_session";

export const ADMIN_SESSION_MAX_AGE_SECONDS = 8 * 60 * 60;

/**
 * Secure cookies require HTTPS. In production deployments behind TLS the
 * cookie is always Secure; in local development over plain HTTP (localhost)
 * the Secure flag is omitted so the browser can store the session.
 */
function isSecureCookie(): boolean {
	if (process.env.NODE_ENV === "production") {
		return true;
	}
	const override = process.env.ADMIN_COOKIE_SECURE;
	if (override === "true") return true;
	if (override === "false") return false;
	return false;
}

export type AdminSessionCookiePayload = {
	accessToken: string;
	sessionId: string;
	expiresAt: string;
};

export async function readAdminSession(): Promise<AdminSessionCookiePayload | null> {
	const store = await cookies();
	const raw = store.get(ADMIN_SESSION_COOKIE)?.value;
	if (!raw) {
		return null;
	}

	try {
		const parsed = JSON.parse(raw) as Partial<AdminSessionCookiePayload>;
		if (
			typeof parsed.accessToken !== "string" ||
			typeof parsed.sessionId !== "string" ||
			typeof parsed.expiresAt !== "string"
		) {
			return null;
		}
		if (Date.parse(parsed.expiresAt) <= Date.now()) {
			return null;
		}
		return {
			accessToken: parsed.accessToken,
			sessionId: parsed.sessionId,
			expiresAt: parsed.expiresAt,
		};
	} catch {
		return null;
	}
}

export function attachAdminSessionCookie(
	response: NextResponse,
	session: AdminSessionCookiePayload
): NextResponse {
	response.cookies.set({
		name: ADMIN_SESSION_COOKIE,
		value: JSON.stringify(session),
		httpOnly: true,
		sameSite: "lax",
		secure: isSecureCookie(),
		path: "/",
		maxAge: ADMIN_SESSION_MAX_AGE_SECONDS,
	});
	return response;
}

export function clearAdminSessionCookie(response: NextResponse): NextResponse {
	response.cookies.set({
		name: ADMIN_SESSION_COOKIE,
		value: "",
		httpOnly: true,
		sameSite: "lax",
		secure: isSecureCookie(),
		path: "/",
		maxAge: 0,
	});
	return response;
}
