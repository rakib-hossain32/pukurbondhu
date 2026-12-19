"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ShieldCheckIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";

function sanitizeNextPath(raw: string | null): string {
	if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
		return "/";
	}
	if (/[\\\u0000-\u001f\u007f]/.test(raw)) {
		return "/";
	}
	try {
		const base = "http://admin.local";
		const parsed = new URL(raw, base);
		if (parsed.origin !== base) {
			return "/";
		}
		let decodedPath: string;
		try {
			decodedPath = decodeURIComponent(parsed.pathname);
		} catch {
			return "/";
		}
		if (
			decodedPath.startsWith("//") ||
			decodedPath.includes("\\") ||
			/[\u0000-\u001f\u007f]/.test(decodedPath)
		) {
			return "/";
		}
		return `${parsed.pathname}${parsed.search}${parsed.hash}`;
	} catch {
		return "/";
	}
}

function LoginForm() {
	const router = useRouter();
	const searchParams = useSearchParams();
	const nextPath = sanitizeNextPath(searchParams.get("next"));
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [otpCode, setOtpCode] = useState("");
	const [challengeToken, setChallengeToken] = useState<string | null>(null);
	const [mfaEnrolled, setMfaEnrolled] = useState(false);
	const [enrollment, setEnrollment] = useState<{
		otpauthUri: string;
		secretBase32: string;
		recoveryCodes: string[];
	} | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);

	async function handleLogin(event: React.FormEvent) {
		event.preventDefault();
		setError(null);
		setBusy(true);
		try {
			const res = await fetch("/api/admin/auth/login", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				credentials: "same-origin",
				body: JSON.stringify({ email, password }),
			});
			const json = await res.json().catch(() => null);
			if (!res.ok || !json?.ok) {
				setError(json?.message ?? `Sign-in failed (HTTP ${res.status}).`);
				return;
			}
			if (json.requiresMfa) {
				setChallengeToken(json.challengeToken);
				setMfaEnrolled(Boolean(json.mfaEnrolled));
				setEnrollment(null);
				return;
			}
			router.replace(nextPath);
			router.refresh();
		} finally {
			setBusy(false);
		}
	}

	async function handleEnroll() {
		if (!challengeToken) return;
		setError(null);
		setBusy(true);
		try {
			const res = await fetch("/api/admin/auth/mfa/enroll", {
				method: "POST",
				headers: { "x-mfa-challenge-token": challengeToken },
				credentials: "same-origin",
			});
			const json = await res.json().catch(() => null);
			if (!res.ok || !json?.ok) {
				setError(json?.message ?? `MFA enrollment failed (HTTP ${res.status}).`);
				return;
			}
			setEnrollment({
				otpauthUri: json.otpauthUri,
				secretBase32: json.secretBase32,
				recoveryCodes: json.recoveryCodes,
			});
		} finally {
			setBusy(false);
		}
	}

	async function handleVerify(event: React.FormEvent) {
		event.preventDefault();
		if (!challengeToken) return;
		setError(null);
		setBusy(true);
		try {
			const res = await fetch("/api/admin/auth/mfa/verify", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"x-mfa-challenge-token": challengeToken,
				},
				credentials: "same-origin",
				body: JSON.stringify({ code: otpCode }),
			});
			const json = await res.json().catch(() => null);
			if (!res.ok || !json?.ok) {
				setError(json?.message ?? `MFA verification failed (HTTP ${res.status}).`);
				return;
			}
			router.replace(nextPath);
			router.refresh();
		} finally {
			setBusy(false);
		}
	}

	return (
		<div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 px-4 py-10">
			<div className="flex items-center gap-2">
				<span className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
					<ShieldCheckIcon className="size-4" />
				</span>
				<div>
					<p className="font-semibold text-foreground text-sm">
						PukurBondhu Platform Admin
					</p>
					<p className="text-muted-foreground text-xs">
						পুকুরবন্ধু · Administrative console
					</p>
				</div>
			</div>

			<Card className="shadow-none">
				<CardHeader>
					<div className="flex items-center justify-between gap-2">
						<CardTitle>
							{challengeToken ? "Two-factor verification" : "Administrator sign-in"}
						</CardTitle>
						<Badge className="font-normal" variant="secondary">
							Secure session
						</Badge>
					</div>
					<CardDescription>
						{challengeToken
							? "Enter the 6-digit TOTP code from your authenticator, or a single-use recovery code."
							: "Credentials are verified by the PukurBondhu backend. The session token is stored in an HTTP-only cookie and never exposed to browser JavaScript."}
					</CardDescription>
				</CardHeader>
				<CardContent>
					{!challengeToken ? (
						<form className="flex flex-col gap-3" onSubmit={handleLogin}>
							<label className="flex flex-col gap-1.5 text-sm">
								<span className="font-medium">Work email</span>
								<Input
									autoComplete="username"
									onChange={(e) => setEmail(e.target.value)}
									placeholder="ops-admin@pukurbondhu.app"
									required
									type="email"
									value={email}
								/>
							</label>
							<label className="flex flex-col gap-1.5 text-sm">
								<span className="font-medium">Password</span>
								<Input
									autoComplete="current-password"
									minLength={8}
									onChange={(e) => setPassword(e.target.value)}
									required
									type="password"
									value={password}
								/>
							</label>
							{error ? (
								<p className="text-destructive text-xs" role="alert">
									{error}
								</p>
							) : null}
							<Button disabled={busy} type="submit">
								{busy ? "Signing in…" : "Continue"}
							</Button>
						</form>
					) : (
						<form className="flex flex-col gap-3" onSubmit={handleVerify}>
							{enrollment ? (
								<div className="flex flex-col gap-2 rounded-lg border bg-muted/40 p-3 text-xs">
									<p className="font-medium">
										Add this account to your authenticator app:
									</p>
									<p className="break-all font-mono text-[11px]">
										{enrollment.otpauthUri}
									</p>
									<p>
										Secret:{" "}
										<span className="font-mono">{enrollment.secretBase32}</span>
									</p>
									<p>
										Recovery codes (store securely, single-use):{" "}
										<span className="font-mono">
											{enrollment.recoveryCodes.join(", ")}
										</span>
									</p>
								</div>
							) : !mfaEnrolled ? (
								<Button
									disabled={busy}
									onClick={handleEnroll}
									type="button"
									variant="outline"
								>
									Generate authenticator enrollment (first-time MFA only)
								</Button>
							) : null}
							<label className="flex flex-col gap-1.5 text-sm">
								<span className="font-medium">Verification code</span>
								<Input
									autoComplete="one-time-code"
									inputMode="numeric"
									onChange={(e) => setOtpCode(e.target.value)}
									placeholder="123456 or recovery code"
									required
									value={otpCode}
								/>
							</label>
							{error ? (
								<p className="text-destructive text-xs" role="alert">
									{error}
								</p>
							) : null}
							<Button disabled={busy} type="submit">
								{busy ? "Verifying…" : "Verify & continue"}
							</Button>
						</form>
					)}
				</CardContent>
			</Card>
		</div>
	);
}

export default function LoginPage() {
	return (
		<Suspense>
			<LoginForm />
		</Suspense>
	);
}
