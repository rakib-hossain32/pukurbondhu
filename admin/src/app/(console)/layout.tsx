import { Suspense } from "react";
import {
	AdminShellFallback,
	AdminShellFrame,
} from "@/components/layout/app-shell-wrapper";

export default function ConsoleLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	return (
		<Suspense fallback={<AdminShellFallback />}>
			<AdminShellFrame>{children}</AdminShellFrame>
		</Suspense>
	);
}
