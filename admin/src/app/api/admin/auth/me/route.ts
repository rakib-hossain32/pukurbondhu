import { handleMe } from "@/server/admin-session";

export async function GET() {
	return handleMe();
}
