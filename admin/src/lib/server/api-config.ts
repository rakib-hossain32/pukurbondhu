const DEFAULT_BACKEND_API_ORIGIN = "http://localhost:4000";

/**
 * Server-only backend origin. Never expose privileged tokens to the browser.
 */
export function getBackendApiOrigin(): string {
	return (
		process.env.PUKURBONDHU_API_ORIGIN?.replace(/\/+$/, "") ??
		DEFAULT_BACKEND_API_ORIGIN
	);
}

export function getBackendApiBaseUrl(): string {
	return `${getBackendApiOrigin()}/api/v1/admin`;
}
