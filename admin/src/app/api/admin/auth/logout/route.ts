import { handleLogout } from "@/server/admin-session";

export async function POST() {
	return handleLogout();
}
