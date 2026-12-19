import { handleLogin } from "@/server/admin-session";

export async function POST(request: Request) {
	return handleLogin(request);
}
