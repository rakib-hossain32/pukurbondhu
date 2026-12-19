-- AB-09: additive indexes for bounded support and monitoring queries.
-- No existing columns, constraints or data are modified.

CREATE INDEX "support_tickets_status_createdAt_idx" ON "support_tickets"("status", "createdAt");
CREATE INDEX "support_tickets_createdAt_idx" ON "support_tickets"("createdAt");
CREATE INDEX "support_access_grants_ticketId_status_idx" ON "support_access_grants"("ticketId", "status");
CREATE INDEX "notifications_createdAt_idx" ON "notifications"("createdAt");
CREATE INDEX "notification_campaigns_createdAt_idx" ON "notification_campaigns"("createdAt");
CREATE INDEX "backup_records_createdAt_idx" ON "backup_records"("createdAt");
