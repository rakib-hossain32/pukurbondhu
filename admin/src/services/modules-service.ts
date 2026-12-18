import type { PlaceholderModuleSpec } from "@/types/admin";

export const PLACEHOLDER_MODULES: Record<string, PlaceholderModuleSpec> = {
	users: {
		slug: "users",
		title: "Users",
		bengaliTitle: "ব্যবহারকারী ও অ্যাকাউন্ট",
		category: "Platform Operations",
		summary:
			"Directory of commercial farmers, farm owners, managers, workers, and farm accountants with phone/OTP verification status.",
		targetPhase: "Phase 12B",
		plannedCapabilities: [
			"Search and filter farmers by division, district, verification state, and primary role",
			"Inspect linked farms, last Android sync timestamp, and app version",
			"Manage account suspension, recovery requests, and PDPA deletion queues",
		],
		reservedEntities: ["User", "FarmMember", "UserSession", "AccountDeletionRequest"],
	},
	farms: {
		slug: "farms",
		title: "Farms",
		bengaliTitle: "নিবন্ধিত মৎস্য খামার",
		category: "Platform Operations",
		summary:
			"Cross-tenant registry of commercial aquaculture farms, total registered ponds, active culture cycles, and regional distribution.",
		targetPhase: "Phase 12B",
		plannedCapabilities: [
			"Inspect farm water area totals, active ponds, and stocking/cycle activity",
			"Verify newly registered commercial aquaculture estates and district metadata",
			"Review farm-scoped sync health without exposing unauthorized worker views",
		],
		reservedEntities: ["Farm", "Pond", "CultureCycle", "StockingEvent"],
	},
	subscriptions: {
		slug: "subscriptions",
		title: "Subscriptions",
		bengaliTitle: "সাবস্ক্রিপশন ও বিলিং",
		category: "Platform Operations",
		summary:
			"Plan entitlements, billing cycles, renewal tracking, and payment reconciliation for PukurBondhu farm tiers.",
		targetPhase: "Phase 12B",
		plannedCapabilities: [
			"Monitor active Free Trial, Standard, and Pro plans across farms",
			"Reconcile local MFS/gateway invoices, receipts, and grace periods",
			"Separate booked plan revenue from settled payments cleanly",
		],
		reservedEntities: ["SubscriptionPlan", "FarmSubscription", "Invoice", "PaymentWebhook"],
	},
	content: {
		slug: "content",
		title: "Species & Content",
		bengaliTitle: "মাছের প্রজাতি ও গাইড",
		category: "Platform Operations",
		summary:
			"Curated Bangladeshi freshwater species catalog (Pangas, Rui, Tilapia, Catla, Silver Carp), feed presets, and water thresholds.",
		targetPhase: "Phase 12C",
		plannedCapabilities: [
			"Manage localized Bangla/English species profiles and reference parameters",
			"Publish expert-reviewed non-diagnostic water quality range advisories",
			"Version feed product catalogs consumed by the mobile offline database",
		],
		reservedEntities: ["SpeciesCatalog", "FeedPreset", "WaterThresholdRule", "AdvisoryGuide"],
	},
	notifications: {
		slug: "notifications",
		title: "Notifications",
		bengaliTitle: "নোটিফিকেশন ও ঘোষণা",
		category: "Support & Outreach",
		summary:
			"Targeted platform announcements, critical app-update broadcasts, and notification delivery diagnostics.",
		targetPhase: "Phase 12C",
		plannedCapabilities: [
			"Compose Bangla-first advisory banners and critical release alerts",
			"Target recipients by role, division, app version, or plan tier",
			"Inspect push delivery rates and scheduled queue status",
		],
		reservedEntities: ["BroadcastCampaign", "PushTemplate", "NotificationDeliveryLog"],
	},
	monitoring: {
		slug: "monitoring",
		title: "System Monitoring",
		bengaliTitle: "সিস্টেম ও এপিআই মনিটরিং",
		category: "Governance & System",
		summary:
			"API latency, endpoint error budget, offline sync queue throughput, and PostgreSQL health telemetry.",
		targetPhase: "Phase 12C",
		plannedCapabilities: [
			"Track REST endpoint p95 response times and 4xx/5xx error spikes",
			"Monitor Android offline outbox batch ingestion and conflict rates",
			"Inspect background workers, backup jobs, and SMS/OTP gateway uptime",
		],
		reservedEntities: ["ApiMetricSample", "SyncQueueMetric", "IncidentAlert"],
	},
	configuration: {
		slug: "configuration",
		title: "App Configuration",
		bengaliTitle: "অ্যাপ কনফিগারেশন ও ফিচার ফ্ল্যাগ",
		category: "Governance & System",
		summary:
			"Feature flags, Android minimum supported version gates, synchronization intervals, and regional defaults.",
		targetPhase: "Phase 12C",
		plannedCapabilities: [
			"Toggle experimental modules cleanly per rollout percentage",
			"Enforce minimum Android app builds without breaking offline users",
			"Configure default land units (Decimal/Bigha) and validation guardrails",
		],
		reservedEntities: ["FeatureFlag", "ClientReleasePolicy", "SystemParameter"],
	},
	admins: {
		slug: "admins",
		title: "Admin Staff & Permissions",
		bengaliTitle: "অ্যাডমিন টিম ও অনুমতি",
		category: "Governance & System",
		summary:
			"Internal PukurBondhu operator accounts, RBAC role matrix, two-factor requirements, and least-privilege scopes.",
		targetPhase: "Phase 12C",
		plannedCapabilities: [
			"Assign Super Admin, Operations Reviewer, Billing Admin, and Support Specialist roles",
			"Enforce MFA and IP/session timeout policies across internal operators",
			"Prevent privilege escalation on sensitive financial or account-deletion routes",
		],
		reservedEntities: ["AdminUser", "AdminRole", "PermissionPolicy"],
	},
	"audit-logs": {
		slug: "audit-logs",
		title: "Audit Logs",
		bengaliTitle: "নিরাপত্তা ও অডিট লগ",
		category: "Governance & System",
		summary:
			"Immutable chronological ledger of administrative actions, data exports, suspension changes, and billing edits.",
		targetPhase: "Phase 12C",
		plannedCapabilities: [
			"Filter immutable events by actor, resource type, severity, and date range",
			"Inspect before/after diff metadata without modifying historical entries",
			"Export compliance audit bundles for internal review",
		],
		reservedEntities: ["AdminAuditEvent", "SecurityAccessLog", "ExportRecord"],
	},
	backup: {
		slug: "backup",
		title: "Backup & Security",
		bengaliTitle: "ব্যাকআপ ও ডাটা নিরাপত্তা",
		category: "Governance & System",
		summary:
			"Automated encrypted snapshots, recovery verification status, encryption key rotation, and PDPA retention controls.",
		targetPhase: "Phase 12D",
		plannedCapabilities: [
			"Monitor automated database backup snapshots and integrity checksums",
			"Review farm export requests and scheduled cryptographic key rotations",
			"Verify backup restore drills cleanly before production scaling",
		],
		reservedEntities: ["BackupSnapshot", "RetentionPolicy", "SecurityKeyStatus"],
	},
	settings: {
		slug: "settings",
		title: "Settings",
		bengaliTitle: "অ্যাডমিন পোর্টাল সেটিংস",
		category: "Console Preferences",
		summary:
			"Operator workspace preferences, display defaults, notification routing, and console security profile.",
		targetPhase: "Phase 12D",
		plannedCapabilities: [
			"Configure console display preferences and default analytics windows",
			"Manage operator alert subscriptions and session management",
			"Inspect API environment target and read-only safety locks",
		],
		reservedEntities: ["OperatorPreference", "ConsoleEnvironment"],
	},
};

export function getPlaceholderModule(slug: string): PlaceholderModuleSpec {
	return PLACEHOLDER_MODULES[slug] ?? PLACEHOLDER_MODULES.settings;
}

