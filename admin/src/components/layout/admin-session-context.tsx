"use client";

import { createContext, useContext } from "react";

export type AdminSessionSummary = {
	id: string;
	email: string;
	displayName: string;
	roleCode: string;
	requiresMfa: boolean;
	mfaVerified: boolean;
	permissions: string[];
} | null;

const AdminSessionContext = createContext<AdminSessionSummary>(null);

export function AdminSessionProvider({
	admin,
	children,
}: {
	admin: AdminSessionSummary;
	children: React.ReactNode;
}) {
	return (
		<AdminSessionContext.Provider value={admin}>
			{children}
		</AdminSessionContext.Provider>
	);
}

export function useAdminSession(): AdminSessionSummary {
	return useContext(AdminSessionContext);
}
