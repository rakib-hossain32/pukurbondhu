import { generateLocalId, type SqlExecutor } from '@/database/types';
import {
  assertRoleCanAccessDomain,
  RolePermissionError,
} from '@/domain/ponds';
import {
  ApprovalCreateSchema,
  ApprovalResolveSchema,
  TaskCreateSchema,
} from '@/domain/schemas';
import { getRolePermissionProfile } from '@/features/permissions/role-permissions';
import { enqueueSyncOperation } from '@/sync/outbox-engine';
import type {
  ActivityFeedItem,
  Approval,
  AuditEvent,
  Notification,
  Task,
  UserRole,
} from '@/types/domain';

export async function listTasksByFarm(
  db: SqlExecutor,
  farmId: string,
  role: UserRole = 'owner',
  assignedPondIds?: readonly string[] | null
): Promise<Task[]> {
  const rows = await db.getAllAsync<{
    id: string;
    farm_id: string;
    pond_id: string | null;
    pond_name_bn: string;
    title_bn: string;
    assignee_member_id: string | null;
    assignee_name_bn: string;
    due_label_bn: string;
    due_date: string;
    completed: number;
    completed_at: string | null;
    completed_by_bn: string | null;
    notes_bn: string;
    sync_status: Task['syncStatus'];
    created_at: string;
  }>(
    'SELECT * FROM tasks WHERE farm_id = ? ORDER BY completed ASC, due_date ASC',
    farmId
  );

  const mapped = rows.map((r) => ({
    id: r.id,
    farmId: r.farm_id,
    pondId: r.pond_id,
    pondNameBn: r.pond_name_bn,
    titleBn: r.title_bn,
    assigneeMemberId: r.assignee_member_id,
    assigneeNameBn: r.assignee_name_bn,
    dueLabelBn: r.due_label_bn,
    dueDate: r.due_date,
    completed: Boolean(r.completed),
    completedAt: r.completed_at,
    completedByBn: r.completed_by_bn,
    notesBn: r.notes_bn,
    syncStatus: r.sync_status,
    createdAt: r.created_at,
  }));

  if (role === 'worker') {
    const profile = getRolePermissionProfile('worker');
    const allowedPonds = assignedPondIds ?? profile.assignedPondIds ?? [];
    return mapped.filter(
      (tk) =>
        tk.assigneeMemberId === 'm-3' ||
        (tk.pondId !== null && allowedPonds.includes(tk.pondId))
    );
  }

  return mapped;
}

export async function createTask(
  db: SqlExecutor,
  role: UserRole,
  rawInput: unknown
): Promise<Task> {
  assertRoleCanAccessDomain(role, 'team_view');
  const parsed = TaskCreateSchema.parse(rawInput);
  const id = generateLocalId('task');
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO tasks (
         id, farm_id, pond_id, pond_name_bn, title_bn, assignee_member_id,
         assignee_name_bn, due_label_bn, due_date, completed, notes_bn,
         sync_status, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'PENDING', ?)`,
      id,
      parsed.farmId,
      parsed.pondId,
      parsed.pondNameBn,
      parsed.titleBn,
      parsed.assigneeMemberId,
      parsed.assigneeNameBn,
      parsed.dueLabelBn,
      parsed.dueDate,
      parsed.notesBn,
      now
    );

    await db.runAsync(
      `INSERT INTO audit_events (
         id, farm_id, entity_type, entity_id, action_bn, actor_id, actor_name_bn, reason_bn, created_at
       ) VALUES (?, ?, 'TASK', ?, ?, ?, ?, ?, ?)`,
      generateLocalId('au'),
      parsed.farmId,
      id,
      `নতুন কাজ নির্ধারণ: ${parsed.titleBn}`,
      parsed.actorId,
      parsed.actorNameBn,
      `${parsed.pondNameBn} · ${parsed.assigneeNameBn}`,
      now
    );

    await enqueueSyncOperation(db, {
      entityType: 'TASK',
      entityId: id,
      operation: 'CREATE',
      payload: { ...parsed, id, createdAt: now },
      baseVersion: 1,
    });
  });

  return {
    id,
    farmId: parsed.farmId,
    pondId: parsed.pondId,
    pondNameBn: parsed.pondNameBn,
    titleBn: parsed.titleBn,
    assigneeMemberId: parsed.assigneeMemberId,
    assigneeNameBn: parsed.assigneeNameBn,
    dueLabelBn: parsed.dueLabelBn,
    dueDate: parsed.dueDate,
    completed: false,
    completedAt: null,
    completedByBn: null,
    notesBn: parsed.notesBn,
    syncStatus: 'PENDING',
    createdAt: now,
  };
}

export async function completeTask(
  db: SqlExecutor,
  taskId: string,
  completedByBn: string
): Promise<void> {
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      "UPDATE tasks SET completed = 1, completed_at = ?, completed_by_bn = ?, sync_status = 'PENDING' WHERE id = ?",
      now,
      completedByBn,
      taskId
    );
    await enqueueSyncOperation(db, {
      entityType: 'TASK',
      entityId: taskId,
      operation: 'UPDATE',
      payload: { taskId, completed: true, completedByBn, completedAt: now },
    });
  });
}

export async function toggleTaskCompletion(
  db: SqlExecutor,
  role: UserRole,
  taskId: string,
  completedByBn: string
): Promise<boolean> {
  assertRoleCanAccessDomain(role, 'ops_edit');
  const row = await db.getFirstAsync<{ completed: number; farm_id: string; title_bn: string }>(
    'SELECT completed, farm_id, title_bn FROM tasks WHERE id = ?',
    taskId
  );
  if (!row) {
    throw new Error(`Task not found: ${taskId}`);
  }
  const nextCompleted = row.completed ? 0 : 1;
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE tasks
       SET completed = ?,
           completed_at = ?,
           completed_by_bn = ?,
           sync_status = 'PENDING'
       WHERE id = ?`,
      nextCompleted,
      nextCompleted ? now : null,
      nextCompleted ? completedByBn : null,
      taskId
    );

    await enqueueSyncOperation(db, {
      entityType: 'TASK',
      entityId: taskId,
      operation: 'UPDATE',
      payload: { taskId, completed: Boolean(nextCompleted), completedByBn, updatedAt: now },
    });
  });

  return Boolean(nextCompleted);
}

export async function listAuditEventsByFarm(
  db: SqlExecutor,
  farmId: string
): Promise<AuditEvent[]> {
  const rows = await db.getAllAsync<{
    id: string;
    farm_id: string;
    entity_type: string;
    entity_id: string;
    action_bn: string;
    actor_id: string;
    actor_name_bn: string;
    reason_bn: string;
    previous_json: string | null;
    next_json: string | null;
    created_at: string;
  }>(
    'SELECT * FROM audit_events WHERE farm_id = ? ORDER BY created_at DESC',
    farmId
  );

  return rows.map((r) => ({
    id: r.id,
    farmId: r.farm_id,
    entityType: r.entity_type,
    entityId: r.entity_id,
    actionBn: r.action_bn,
    actorId: r.actor_id,
    actorNameBn: r.actor_name_bn,
    reasonBn: r.reason_bn,
    previousJson: r.previous_json,
    nextJson: r.next_json,
    createdAt: r.created_at,
  }));
}

export async function listApprovalsByFarm(
  db: SqlExecutor,
  farmId: string,
  role: UserRole = 'owner'
): Promise<Approval[]> {
  if (role === 'worker') {
    throw new RolePermissionError(role, 'ops_edit', 'কর্মী অ্যাকাউন্টে অনুমোদন অনুরোধ দেখা অনুমোদিত নয়');
  }
  const canSeeAmount = getRolePermissionProfile(role).canSeeFinance;

  const rows = await db.getAllAsync<{
    id: string;
    farm_id: string;
    title_bn: string;
    requester_member_id: string | null;
    requester_name_bn: string;
    amount: number | null;
    request_date: string;
    status: Approval['status'];
    decision_reason_bn: string | null;
    decided_by_bn: string | null;
    decided_at: string | null;
    sync_status: Approval['syncStatus'];
    created_at: string;
  }>(
    'SELECT * FROM approvals WHERE farm_id = ? ORDER BY created_at DESC',
    farmId
  );

  return rows.map((r) => ({
    id: r.id,
    farmId: r.farm_id,
    titleBn: r.title_bn,
    requesterMemberId: r.requester_member_id,
    requesterNameBn: r.requester_name_bn,
    amount: canSeeAmount ? r.amount : null,
    requestDate: r.request_date,
    status: r.status,
    decisionReasonBn: r.decision_reason_bn,
    decidedByBn: r.decided_by_bn,
    decidedAt: r.decided_at,
    syncStatus: r.sync_status,
    createdAt: r.created_at,
  }));
}

export async function createApprovalRequest(
  db: SqlExecutor,
  role: UserRole,
  rawInput: unknown
): Promise<Approval> {
  if (role === 'worker') {
    throw new RolePermissionError(role, 'ops_edit', 'কর্মী অ্যাকাউন্ট থেকে অনুমোদন অনুরোধ তৈরি করা যাবে না');
  }
  const parsed = ApprovalCreateSchema.parse(rawInput);
  const id = generateLocalId('ap');
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO approvals (
         id, farm_id, title_bn, requester_member_id, requester_name_bn,
         amount, request_date, status, sync_status, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 'PENDING', ?)`,
      id,
      parsed.farmId,
      parsed.titleBn,
      parsed.requesterMemberId,
      parsed.requesterNameBn,
      parsed.amount,
      parsed.requestDate,
      now
    );

    await enqueueSyncOperation(db, {
      entityType: 'APPROVAL',
      entityId: id,
      operation: 'CREATE',
      payload: { ...parsed, id, status: 'pending', createdAt: now },
      baseVersion: 1,
    });
  });

  return {
    id,
    farmId: parsed.farmId,
    titleBn: parsed.titleBn,
    requesterMemberId: parsed.requesterMemberId,
    requesterNameBn: parsed.requesterNameBn,
    amount: parsed.amount,
    requestDate: parsed.requestDate,
    status: 'pending',
    decisionReasonBn: null,
    decidedByBn: null,
    decidedAt: null,
    syncStatus: 'PENDING',
    createdAt: now,
  };
}

export async function resolveApprovalRequest(
  db: SqlExecutor,
  role: UserRole,
  rawInput: unknown
): Promise<void> {
  assertRoleCanAccessDomain(role, 'pond_archive'); // canApprove (owner & manager)
  const parsed = ApprovalResolveSchema.parse(rawInput);
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    const existing = await db.getFirstAsync<{ id: string; title_bn: string }>(
      'SELECT id, title_bn FROM approvals WHERE id = ? AND farm_id = ?',
      parsed.approvalId,
      parsed.farmId
    );
    if (!existing) {
      throw new Error(`Approval request not found: ${parsed.approvalId}`);
    }

    await db.runAsync(
      `UPDATE approvals
       SET status = ?, decision_reason_bn = ?, decided_by_bn = ?, decided_at = ?, sync_status = 'PENDING'
       WHERE id = ?`,
      parsed.status,
      parsed.decisionReasonBn || null,
      parsed.actorNameBn,
      now,
      parsed.approvalId
    );

    await db.runAsync(
      `INSERT INTO audit_events (
         id, farm_id, entity_type, entity_id, action_bn, actor_id, actor_name_bn, reason_bn, created_at
       ) VALUES (?, ?, 'APPROVAL', ?, ?, ?, ?, ?, ?)`,
      generateLocalId('au'),
      parsed.farmId,
      parsed.approvalId,
      parsed.status === 'approved'
        ? `অনুমোদিত: ${existing.title_bn}`
        : `প্রত্যাখ্যাত: ${existing.title_bn}`,
      parsed.actorId,
      parsed.actorNameBn,
      parsed.decisionReasonBn || 'অনুমোদন পর্যালোচনা সম্পন্ন',
      now
    );

    await enqueueSyncOperation(db, {
      entityType: 'APPROVAL',
      entityId: parsed.approvalId,
      operation: 'UPDATE',
      payload: { ...parsed, decidedAt: now },
    });
  });
}

export async function listNotificationsByFarm(
  db: SqlExecutor,
  farmId: string,
  role: UserRole = 'owner'
): Promise<Notification[]> {
  const rows = await db.getAllAsync<{
    id: string;
    farm_id: string;
    target_role: Notification['targetRole'];
    tone: Notification['tone'];
    title_bn: string;
    body_bn: string;
    deep_link_screen: string | null;
    read: number;
    created_at: string;
  }>(
    `SELECT * FROM notifications
     WHERE farm_id = ? AND (target_role = 'all' OR target_role = ?)
     ORDER BY read ASC, created_at DESC`,
    farmId,
    role
  );

  return rows.map((r) => ({
    id: r.id,
    farmId: r.farm_id,
    targetRole: r.target_role,
    tone: r.tone,
    titleBn: r.title_bn,
    bodyBn: r.body_bn,
    deepLinkScreen: r.deep_link_screen,
    read: Boolean(r.read),
    createdAt: r.created_at,
  }));
}

export async function markNotificationRead(
  db: SqlExecutor,
  notificationId: string
): Promise<void> {
  await db.runAsync(
    'UPDATE notifications SET read = 1 WHERE id = ?',
    notificationId
  );
}

export async function toggleNotificationReadState(
  db: SqlExecutor,
  notificationId: string,
  nextRead: boolean
): Promise<void> {
  await db.runAsync(
    'UPDATE notifications SET read = ? WHERE id = ?',
    nextRead ? 1 : 0,
    notificationId
  );
}

export async function markAllNotificationsRead(
  db: SqlExecutor,
  farmId: string,
  role: UserRole
): Promise<void> {
  await db.runAsync(
    `UPDATE notifications SET read = 1 WHERE farm_id = ? AND (target_role = 'all' OR target_role = ?)`,
    farmId,
    role
  );
}

export async function createNotification(
  db: SqlExecutor,
  input: Omit<Notification, 'id' | 'read' | 'createdAt'>
): Promise<Notification> {
  const id = generateLocalId('ntf');
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO notifications (
       id, farm_id, target_role, tone, title_bn, body_bn, deep_link_screen, read, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    id,
    input.farmId,
    input.targetRole,
    input.tone,
    input.titleBn,
    input.bodyBn,
    input.deepLinkScreen,
    now
  );
  return { ...input, id, read: false, createdAt: now };
}

export async function listFarmActivityHistory(
  db: SqlExecutor,
  farmId: string,
  role: UserRole,
  assignedPondIds?: readonly string[] | null
): Promise<ActivityFeedItem[]> {
  const profile = getRolePermissionProfile(role);
  const canSeeFinance = profile.canSeeFinance;
  const scopedPonds =
    role === 'worker' ? assignedPondIds ?? profile.assignedPondIds ?? [] : null;

  const pondRows = await db.getAllAsync<{ id: string; name_bn: string }>(
    'SELECT id, name_bn FROM ponds WHERE farm_id = ?',
    farmId
  );
  const pondMap = new Map(pondRows.map((p) => [p.id, p.name_bn]));

  const items: ActivityFeedItem[] = [];

  const feedRows = await db.getAllAsync<{
    id: string;
    pond_id: string;
    quantity_kg: number;
    feed_name_snapshot_bn: string;
    feed_date: string;
    feed_time: string;
    recorded_by_bn: string;
    sync_status: string;
    created_at: string;
  }>(
    'SELECT id, pond_id, quantity_kg, feed_name_snapshot_bn, feed_date, feed_time, recorded_by_bn, sync_status, created_at FROM feed_logs WHERE farm_id = ? ORDER BY feed_date DESC, feed_time DESC LIMIT 15',
    farmId
  );
  for (const r of feedRows) {
    if (scopedPonds && !scopedPonds.includes(r.pond_id)) continue;
    const pName = pondMap.get(r.pond_id) ?? 'পুকুর';
    items.push({
      id: `act-feed-${r.id}`,
      category: 'feeding',
      icon: 'feed',
      titleBn: `${pName}: ${r.quantity_kg} কেজি ${r.feed_name_snapshot_bn}`,
      metaBn: `${r.recorded_by_bn} · ${r.feed_date} (${r.feed_time})`,
      badgeBn: r.sync_status === 'SYNCED' ? 'সিঙ্কড' : 'লোকাল সংরক্ষিত',
      tone: 'positive',
      timestampIso: `${r.feed_date}T${r.feed_time.slice(0, 5)}:00Z`,
      pondId: r.pond_id,
    });
  }

  const waterRows = await db.getAllAsync<{
    id: string;
    pond_id: string;
    dissolved_oxygen_mg_l: number | null;
    measured_at: string;
    flag_status: 'normal' | 'warning' | 'critical';
    recorded_by_bn: string;
  }>(
    'SELECT id, pond_id, dissolved_oxygen_mg_l, measured_at, flag_status, recorded_by_bn FROM water_quality_logs WHERE farm_id = ? ORDER BY measured_at DESC LIMIT 12',
    farmId
  );
  for (const r of waterRows) {
    if (scopedPonds && !scopedPonds.includes(r.pond_id)) continue;
    const pName = pondMap.get(r.pond_id) ?? 'পুকুর';
    items.push({
      id: `act-water-${r.id}`,
      category: 'water',
      icon: 'droplet',
      titleBn: `${pName}: পানির গুণমান ${r.dissolved_oxygen_mg_l !== null ? `(DO ${r.dissolved_oxygen_mg_l} mg/L)` : 'পরীক্ষা'}`,
      metaBn: `${r.recorded_by_bn} · ${r.measured_at.slice(0, 10)}`,
      badgeBn: r.flag_status === 'critical' ? 'জরুরি সতর্কতা' : r.flag_status === 'warning' ? 'সতর্কতা' : 'স্বাভাবিক',
      tone: r.flag_status === 'critical' ? 'danger' : r.flag_status === 'warning' ? 'warning' : 'positive',
      timestampIso: r.measured_at,
      pondId: r.pond_id,
    });
  }

  const mortRows = await db.getAllAsync<{
    id: string;
    pond_id: string;
    species_bn: string;
    mortality_count: number;
    recorded_date: string;
    recorded_by_bn: string;
  }>(
    'SELECT id, pond_id, species_bn, mortality_count, recorded_date, recorded_by_bn FROM mortality_logs WHERE farm_id = ? ORDER BY recorded_date DESC LIMIT 10',
    farmId
  );
  for (const r of mortRows) {
    if (scopedPonds && !scopedPonds.includes(r.pond_id)) continue;
    const pName = pondMap.get(r.pond_id) ?? 'পুকুর';
    items.push({
      id: `act-mort-${r.id}`,
      category: 'health',
      icon: 'fish',
      titleBn: `${pName}: মৃত্যুহার লগ (${r.species_bn} · ${r.mortality_count}টি)`,
      metaBn: `${r.recorded_by_bn} · ${r.recorded_date}`,
      badgeBn: 'স্বাস্থ্য লগ',
      tone: 'warning',
      timestampIso: `${r.recorded_date}T09:00:00Z`,
      pondId: r.pond_id,
    });
  }

  if (canSeeFinance) {
    const expRows = await db.getAllAsync<{
      id: string;
      pond_id: string | null;
      category_bn: string;
      amount: number;
      expense_date: string;
      created_by_bn: string;
      voided: number;
    }>(
      'SELECT id, pond_id, category_bn, amount, expense_date, created_by_bn, voided FROM expenses WHERE farm_id = ? ORDER BY expense_date DESC LIMIT 12',
      farmId
    );
    for (const r of expRows) {
      items.push({
        id: `act-exp-${r.id}`,
        category: 'finance',
        icon: 'wallet',
        titleBn: `খরচ ৳${r.amount.toLocaleString('en-US')} (${r.category_bn})`,
        metaBn: `${r.created_by_bn} · ${r.expense_date}`,
        badgeBn: r.voided ? 'বাতিল (Void)' : 'অডিট লগড',
        tone: r.voided ? 'danger' : 'neutral',
        timestampIso: `${r.expense_date}T12:00:00Z`,
        pondId: r.pond_id,
      });
    }

    const harvRows = await db.getAllAsync<{
      id: string;
      pond_id: string;
      harvest_type: string;
      species_bn: string;
      total_weight_kg: number;
      harvest_date: string;
      recorded_by_bn: string;
    }>(
      'SELECT id, pond_id, harvest_type, species_bn, total_weight_kg, harvest_date, recorded_by_bn FROM harvests WHERE farm_id = ? ORDER BY harvest_date DESC LIMIT 10',
      farmId
    );
    for (const r of harvRows) {
      items.push({
        id: `act-hv-${r.id}`,
        category: 'harvest',
        icon: 'scale',
        titleBn: `${r.harvest_type === 'FINAL' ? 'চূড়ান্ত' : 'আংশিক'} আহরণ ${r.total_weight_kg} কেজি ${r.species_bn}`,
        metaBn: `${r.recorded_by_bn} · ${r.harvest_date}`,
        badgeBn: 'বিক্রয় লগ',
        tone: 'positive',
        timestampIso: `${r.harvest_date}T14:00:00Z`,
        pondId: r.pond_id,
      });
    }

    const audits = await listAuditEventsByFarm(db, farmId);
    for (const a of audits.slice(0, 12)) {
      items.push({
        id: `act-au-${a.id}`,
        category: 'audit',
        icon: 'shield',
        titleBn: a.actionBn,
        metaBn: `${a.actorNameBn} · ${a.reasonBn || a.entityType}`,
        badgeBn: 'অডিট ট্রেইল',
        tone: 'neutral',
        timestampIso: a.createdAt,
        pondId: null,
      });
    }
  }

  return items.sort((a, b) => b.timestampIso.localeCompare(a.timestampIso));
}
