import { handleMfaEnroll } from "@/server/admin-session";

export async function POST(request: Request) {
	return handleMfaEnroll(request);
}
