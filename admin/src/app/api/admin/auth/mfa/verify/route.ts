import { handleMfaVerify } from "@/server/admin-session";

export async function POST(request: Request) {
	return handleMfaVerify(request);
}
