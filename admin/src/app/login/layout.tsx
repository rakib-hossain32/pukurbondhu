import { PukurBondhuLogoIcon } from "@/components/layout/pukurbondhu-logo";

export default function LoginLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	return (
		<div className="flex min-h-svh flex-col bg-background">
			<header className="flex h-14 shrink-0 items-center gap-2.5 border-b bg-background px-4 md:px-6">
				<span className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
					<PukurBondhuLogoIcon className="size-5" />
				</span>
				<div className="leading-tight">
					<p className="font-semibold text-foreground text-sm tracking-tight">
						PukurBondhu
					</p>
					<p className="text-[11px] text-muted-foreground">
						পুকুরবন্ধু · Platform Admin
					</p>
				</div>
			</header>
			<main className="flex flex-1 flex-col">{children}</main>
		</div>
	);
}
