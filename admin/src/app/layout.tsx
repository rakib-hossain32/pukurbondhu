import type { Metadata } from "next";
import localFont from "next/font/local";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppShell } from "@/components/layout/app-shell";
import "./globals.css";

const inter = localFont({
	variable: "--font-inter",
	display: "swap",
	preload: false,
	src: [
		{
			path: "../assets/fonts/inter-latin-400-normal.woff2",
			weight: "400",
			style: "normal",
		},
		{
			path: "../assets/fonts/inter-latin-500-normal.woff2",
			weight: "500",
			style: "normal",
		},
		{
			path: "../assets/fonts/inter-latin-600-normal.woff2",
			weight: "600",
			style: "normal",
		},
		{
			path: "../assets/fonts/inter-latin-700-normal.woff2",
			weight: "700",
			style: "normal",
		},
	],
});

const notoSansBengali = localFont({
	variable: "--font-noto-bengali",
	display: "swap",
	preload: false,
	src: [
		{
			path: "../assets/fonts/noto-sans-bengali-bengali-400-normal.woff2",
			weight: "400",
			style: "normal",
		},
		{
			path: "../assets/fonts/noto-sans-bengali-bengali-500-normal.woff2",
			weight: "500",
			style: "normal",
		},
		{
			path: "../assets/fonts/noto-sans-bengali-bengali-600-normal.woff2",
			weight: "600",
			style: "normal",
		},
		{
			path: "../assets/fonts/noto-sans-bengali-bengali-700-normal.woff2",
			weight: "700",
			style: "normal",
		},
	],
});

export const metadata: Metadata = {
	title: "PukurBondhu Admin Console · পুকুরবন্ধু",
	description:
		"Platform administration console for PukurBondhu commercial aquaculture management in Bangladesh.",
};

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	return (
		<html
			className={`${inter.variable} ${notoSansBengali.variable} h-full antialiased`}
			lang="en"
		>
			<body className="min-h-full font-sans">
				<TooltipProvider>
					<AppShell>{children}</AppShell>
				</TooltipProvider>
			</body>
		</html>
	);
}
