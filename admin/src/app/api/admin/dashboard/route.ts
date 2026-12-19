import { handleDashboard } from "@/server/dashboard";

export async function GET(request: Request) {
	return handleDashboard(request);
}
