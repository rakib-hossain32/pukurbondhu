import "server-only";

import { getBackendApiBaseUrl } from "@/lib/server/api-config";
import {
	readAdminSession,
	type AdminSessionCookiePayload,
} from "@/lib/server/session";

export type BackendErrorPayload = {
	code?: string;
	message?: string;
	fieldErrors?: Record<string, string>;
	requestId?: string;
};

export type UpstreamResult<T> =
	| {
			ok: true;
			status: number;
			data: T;
	  }
	| {
			ok: false;
			status: number;
			error: BackendErrorPayload;
	  };

function joinUrl(path: string, query?: URLSearchParams): string {
	const normalized = path.startsWith("/") ? path : `/${path}`;
	const base = `${getBackendApiBaseUrl()}${normalized}`;
	if (!query || [...query.keys()].length === 0) {
		return base;
	}
	return `${base}?${query.toString()}`;
}

export async function callBackendWithToken<T>(params: {
	path: string;
	method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
	token?: string;
	query?: Record<string, string | undefined>;
	body?: unknown;
	timeoutMs?: number;
}): Promise<UpstreamResult<T>> {
	const query = new URLSearchParams();
	for (const [key, value] of Object.entries(params.query ?? {})) {
		if (value !== undefined && value !== "") {
			query.set(key, value);
		}
	}

	const controller = new AbortController();
	const timeout = setTimeout(
		() => controller.abort(),
		params.timeoutMs ?? 8000
	);

	try {
		const response = await fetch(
			joinUrl(params.path, query.size > 0 ? query : undefined),
			{
				method: params.method ?? "GET",
				headers: {
					...(params.token
						? { Authorization: `Bearer ${params.token}` }
						: {}),
					Accept: "application/json",
					...(params.body !== undefined
						? { "Content-Type": "application/json" }
						: {}),
				},
				body:
					params.body !== undefined ? JSON.stringify(params.body) : undefined,
				cache: "no-store",
				signal: controller.signal,
			}
		);

		let parsed: unknown = null;
		try {
			parsed = await response.json();
		} catch {
			parsed = null;
		}

		if (!response.ok) {
			const err = (parsed ?? {}) as BackendErrorPayload;
			return {
				ok: false,
				status: response.status,
				error: {
					code: err.code ?? "BACKEND_ERROR",
					message: err.message ?? `Backend responded with ${response.status}.`,
					fieldErrors: err.fieldErrors,
					requestId: err.requestId,
				},
			};
		}

		return {
			ok: true,
			status: response.status,
			data: (parsed ?? {}) as T,
		};
	} catch (err) {
		const isTimeout = err instanceof Error && err.name === "AbortError";
		return {
			ok: false,
			status: isTimeout ? 504 : 0,
			error: {
				code: isTimeout ? "BACKEND_TIMEOUT" : "BACKEND_UNREACHABLE",
				message: isTimeout
					? "The PukurBondhu backend did not respond before the timeout."
					: "Unable to reach the PukurBondhu backend server.",
			},
		};
	} finally {
		clearTimeout(timeout);
	}
}

export type SessionBoundResult<T> =
	| UpstreamResult<T>
	| {
			ok: false;
			status: 401;
			error: { code: "NO_SESSION"; message: string };
	  };

export async function callBackendWithSession<T>(params: {
	path: string;
	query?: Record<string, string | undefined>;
	session?: AdminSessionCookiePayload | null;
}): Promise<SessionBoundResult<T>> {
	const session = params.session ?? (await readAdminSession());
	if (!session) {
		return {
			ok: false,
			status: 401,
			error: {
				code: "NO_SESSION",
				message: "Administrator session missing or expired.",
			},
		};
	}
	return callBackendWithToken<T>({
		path: params.path,
		token: session.accessToken,
		query: params.query,
	});
}
