-- AB-05: additive indexes for bounded admin analytics aggregations.
-- No existing columns, constraints or data are modified.

CREATE INDEX "users_status_lastActiveAt_idx" ON "users"("status", "lastActiveAt");
CREATE INDEX "users_createdAt_idx" ON "users"("createdAt");
CREATE INDEX "user_sessions_lastSeenAt_idx" ON "user_sessions"("lastSeenAt");
CREATE INDEX "farms_status_createdAt_idx" ON "farms"("status", "createdAt");
CREATE INDEX "ponds_status_idx" ON "ponds"("status");
CREATE INDEX "culture_cycles_status_idx" ON "culture_cycles"("status");
CREATE INDEX "subscriptions_status_idx" ON "subscriptions"("status");
CREATE INDEX "admin_audit_logs_createdAt_idx" ON "admin_audit_logs"("createdAt");
