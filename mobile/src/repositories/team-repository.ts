import { generateLocalId, type SqlExecutor } from '@/database/types';
import { TeamInviteCreateSchema } from '@/domain/schemas';
import { assertRoleCanAccessDomain } from '@/domain/ponds';
import { enqueueSyncOperation } from '@/sync/outbox-engine';
import type { FarmMember, UserRole } from '@/types/domain';
import { listFarmMembers } from './farm-repository';

export async function listFarmTeamMembers(
  db: SqlExecutor,
  farmId: string,
  role: UserRole
): Promise<FarmMember[]> {
  assertRoleCanAccessDomain(role, 'team_view');
  return listFarmMembers(db, farmId);
}

export async function inviteFarmMember(
  db: SqlExecutor,
  role: UserRole,
  rawInput: unknown
): Promise<FarmMember> {
  assertRoleCanAccessDomain(role, 'team_manage');
  const parsed = TeamInviteCreateSchema.parse(rawInput);

  if (parsed.role === 'worker' && parsed.assignedPondIds.length === 0) {
    throw new Error('পুকুর কর্মীর জন্য কমপক্ষে একটি দায়িত্বপ্রাপ্ত পুকুর নির্বাচন করুন');
  }

  const normalizedPhone = parsed.phone.replace(/^\+?88/, '').replace(/-/g, '');
  const id = generateLocalId('mbr');
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO farm_members (
         id, farm_id, user_id, name_bn, phone, role, invite_status, status, created_at, updated_at
       ) VALUES (?, ?, NULL, ?, ?, ?, 'PENDING', 'ACTIVE', ?, ?)`,
      id,
      parsed.farmId,
      parsed.nameBn,
      normalizedPhone,
      parsed.role,
      now,
      now
    );

    for (const pondId of parsed.assignedPondIds) {
      await db.runAsync(
        'INSERT OR IGNORE INTO member_pond_scope (member_id, pond_id) VALUES (?, ?)',
        id,
        pondId
      );
    }

    await db.runAsync(
      `INSERT INTO audit_events (
         id, farm_id, entity_type, entity_id, action_bn, actor_id, actor_name_bn, reason_bn, next_json, created_at
       ) VALUES (?, ?, 'FARM_MEMBER', ?, 'নতুন সদস্য আমন্ত্রণ সংরক্ষিত', ?, ?, ?, ?, ?)`,
      generateLocalId('au'),
      parsed.farmId,
      id,
      parsed.actorId,
      parsed.actorNameBn,
      `${parsed.nameBn} (${parsed.role}) কে আমন্ত্রণ প্রস্তুত`,
      JSON.stringify({ phone: normalizedPhone, role: parsed.role, assignedPondIds: parsed.assignedPondIds }),
      now
    );

    await enqueueSyncOperation(db, {
      entityType: 'FARM_MEMBER',
      entityId: id,
      operation: 'CREATE',
      payload: { ...parsed, phone: normalizedPhone, id, inviteStatus: 'PENDING', createdAt: now },
      baseVersion: 1,
    });
  });

  const members = await listFarmMembers(db, parsed.farmId);
  const created = members.find((m) => m.id === id);
  if (!created) {
    throw new Error('Failed to load newly invited member');
  }
  return created;
}

export async function updateMemberInviteStatus(
  db: SqlExecutor,
  role: UserRole,
  params: {
    farmId: string;
    memberId: string;
    inviteStatus: 'ACCEPTED' | 'PENDING' | 'REVOKED';
    actorId: string;
    actorNameBn: string;
  }
): Promise<void> {
  assertRoleCanAccessDomain(role, 'team_manage');
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    const existing = await db.getFirstAsync<{ id: string; name_bn: string; invite_status: string }>(
      'SELECT id, name_bn, invite_status FROM farm_members WHERE id = ? AND farm_id = ?',
      params.memberId,
      params.farmId
    );
    if (!existing) {
      throw new Error(`Member not found: ${params.memberId}`);
    }

    await db.runAsync(
      'UPDATE farm_members SET invite_status = ?, updated_at = ? WHERE id = ?',
      params.inviteStatus,
      now,
      params.memberId
    );

    await db.runAsync(
      `INSERT INTO audit_events (
         id, farm_id, entity_type, entity_id, action_bn, actor_id, actor_name_bn, reason_bn, created_at
       ) VALUES (?, ?, 'FARM_MEMBER', ?, ?, ?, ?, ?, ?)`,
      generateLocalId('au'),
      params.farmId,
      params.memberId,
      `আমন্ত্রণ অবস্থা: ${params.inviteStatus}`,
      params.actorId,
      params.actorNameBn,
      `${existing.name_bn}: ${existing.invite_status} -> ${params.inviteStatus}`,
      now
    );

    await enqueueSyncOperation(db, {
      entityType: 'FARM_MEMBER',
      entityId: params.memberId,
      operation: 'UPDATE',
      payload: { farmId: params.farmId, memberId: params.memberId, inviteStatus: params.inviteStatus, updatedAt: now },
    });
  });
}
