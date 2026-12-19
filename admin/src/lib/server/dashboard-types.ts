export type DashboardWindow = {
	from: string;
	to: string;
	days: number;
	timezone: string;
};

export type DashboardOverviewMetrics = {
	registeredUsers?: number;
	activeFarms?: number;
	registeredPonds?: number;
	activeCultureCycles?: number;
	activeSubscriptions?: number;
	trialSubscriptions?: number;
	dailyActiveUsers?: number;
	monthlyActiveUsers?: number;
	newRegistrations?: number;
	failedSyncCount?: number;
	failedSyncCountInWindow?: number;
	apiErrorRatePct?: number | null;
	apiSampleCount?: number;
};

export type DashboardOverviewResponse = {
	window: DashboardWindow;
	isEmpty: boolean;
	metrics: DashboardOverviewMetrics;
	requestId: string;
};

export type DashboardUserAnalyticsResponse = {
	window: DashboardWindow;
	totalActiveUsers: number;
	isEmpty: boolean;
	series: Array<{
		date: string;
		registrations: number;
		activeUsers: number;
		activeSessions: number;
	}>;
	requestId: string;
};

export type DashboardFarmAnalyticsResponse = {
	window: DashboardWindow;
	totalActiveFarms: number;
	totalActivePonds: number;
	totalActiveCycles: number;
	isEmpty: boolean;
	byDistrict: Array<{ district: string; count: number }>;
	registrationsSeries: Array<{ date: string; count: number }>;
	requestId: string;
};

export type DashboardSubscriptionAnalyticsResponse = {
	totalSubscriptions: number;
	activeMrrBdt: number;
	currency: string | null;
	contractedMrr: string | null;
	collectedRevenue: null;
	recognizedRevenue: null;
	revenueDataStatus: "NO_BILLING_LEDGER";
	isEmpty: boolean;
	byPlan: Record<string, number>;
	byStatus: Record<string, number>;
	byCurrency: Array<{
		currency: string;
		subscriptionCount: number;
		activeSubscriptions: number;
		contractedMrr: string;
	}>;
	requestId: string;
};

export type ExternalProviderState = {
	status: "CONFIGURED" | "NOT_CONFIGURED";
};

export type DashboardSystemHealthResponse = {
	database: { status: "HEALTHY"; latencyMs: number };
	api: {
		sampleCount: number;
		errorRatePct: number | null;
		avgLatencyMs: number | null;
	};
	sync: {
		failedCount: number;
		conflictCount: number;
		failedLastHour: number;
		conflictLastHour: number;
	};
	backups: { status: string; lastBackupAt: string | null };
	externalProviders: {
		crashFreeSessions: ExternalProviderState;
		androidAnr: ExternalProviderState;
		cloudBackup: ExternalProviderState;
	};
	requestId: string;
};

export type DashboardAuditActivity = {
	id: string;
	adminId: string | null;
	action: string;
	targetType: string;
	targetId: string;
	reason: string;
	requestId: string;
	ipHash: string;
	result: "SUCCESS" | "DENIED" | "FAILURE";
	createdAt: string;
	admin: {
		id: string;
		displayName: string;
		role: { code: string };
	} | null;
};

export type DashboardRecentActivitiesResponse = {
	activities: DashboardAuditActivity[];
	isEmpty: boolean;
	requestId: string;
};

export type DashboardFarmListItem = {
	id: string;
	nameBn: string;
	nameEn: string;
	districtBn: string;
	upazilaBn: string;
	status: string;
	createdAt: string;
	subscription?: { plan: string; status: string } | null;
	_count: { ponds: number; cultureCycles: number; members: number };
};

export type DashboardFarmsListResponse = {
	farms: DashboardFarmListItem[];
	total: number;
	page: number;
	pageSize: number;
	requestId: string;
};

export type DashboardAdminUser = {
	id: string;
	email: string;
	displayName: string;
	roleCode: string;
	requiresMfa: boolean;
	mfaVerified: boolean;
	permissions: string[];
};

export type DashboardMeResponse = {
	admin: DashboardAdminUser;
	requestId: string;
};

export type DashboardCapabilities = {
	overview: boolean;
	userAnalytics: boolean;
	farmAnalytics: boolean;
	subscriptionAnalytics: boolean;
	monitoring: boolean;
	audit: boolean;
	farms: boolean;
	subscriptions: boolean;
};

export type DashboardViewModel = {
	generatedAt: string;
	rangeDays: number;
	isEmpty: boolean;
	capabilities: DashboardCapabilities;
	metrics: DashboardOverviewMetrics;
	userAnalytics: DashboardUserAnalyticsResponse["series"] | null;
	farmByDistrict: DashboardFarmAnalyticsResponse["byDistrict"] | null;
	farmRegistrations: DashboardFarmAnalyticsResponse["registrationsSeries"] | null;
	subscription: {
		totalSubscriptions: number;
		activeMrrBdt: number;
		currency: string | null;
		byPlan: Record<string, number>;
		byStatus: Record<string, number>;
	} | null;
	health: Omit<DashboardSystemHealthResponse, "requestId"> | null;
	activities: DashboardAuditActivity[];
	recentFarms: DashboardFarmListItem[];
	recentFarmsTotal: number;
};
