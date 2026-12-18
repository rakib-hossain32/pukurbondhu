import { generateLocalId, type SqlExecutor } from '@/database/types';
import { FarmCreateSchema, FarmUpdateSchema } from '@/domain/schemas';
import { assertRoleCanAccessDomain } from '@/domain/ponds';
import { enqueueSyncOperation } from '@/sync/outbox-engine';
import type { Farm, FarmMember, UserRole } from '@/types/domain';

interface FarmRow {
  id: string;
  owner_user_id: string;
  name_bn: string;
  name_en: string;
  district_bn: string;
  upazila_bn: string;
  address_bn: string;
  coordinates: string | null;
  farm_type_bn: string;
  image_uri: string | null;
  status: 'ACTIVE' | 'ARCHIVED';
  version: number;
  sync_status: Farm['syncStatus'];
  created_at: string;
  updated_at: string;
}

function mapFarmRow(r: FarmRow): Farm {
  return {
    id: r.id,
    ownerUserId: r.owner_user_id,
    nameBn: r.name_bn,
    nameEn: r.name_en,
    districtBn: r.district_bn,
    upazilaBn: r.upazila_bn,
    addressBn: r.address_bn,
    coordinates: r.coordinates,
    farmTypeBn: r.farm_type_bn,
    imageUri: r.image_uri,
    status: r.status,
    version: r.version,
    syncStatus: r.sync_status,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export async function listActiveFarms(db: SqlExecutor): Promise<Farm[]> {
  const rows = await db.getAllAsync<FarmRow>(
    "SELECT * FROM farms WHERE status = 'ACTIVE' ORDER BY created_at ASC"
  );
  return rows.map(mapFarmRow);
}

export async function listAllFarms(db: SqlExecutor): Promise<Farm[]> {
  const rows = await db.getAllAsync<FarmRow>(
    'SELECT * FROM farms ORDER BY status ASC, created_at ASC'
  );
  return rows.map(mapFarmRow);
}

export async function getFarmById(
  db: SqlExecutor,
  farmId: string
): Promise<Farm | null> {
  const row = await db.getFirstAsync<FarmRow>(
    'SELECT * FROM farms WHERE id = ?',
    farmId
  );
  return row ? mapFarmRow(row) : null;
}

export async function updateFarm(
  db: SqlExecutor,
  role: UserRole,
  farmId: string,
  rawInput: unknown,
  actorId: string = 'user-local',
  actorNameBn: string = 'খামার মালিক'
): Promise<Farm> {
  assertRoleCanAccessDomain(role, 'farm_create');
  const parsed = FarmUpdateSchema.parse(rawInput);
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    const existing = await db.getFirstAsync<FarmRow>(
      'SELECT * FROM farms WHERE id = ?',
      farmId
    );
    if (!existing) {
      throw new Error(`Farm not found: ${farmId}`);
    }

    await db.runAsync(
      `UPDATE farms
       SET name_bn = ?, name_en = ?, district_bn = ?, upazila_bn = ?,
           address_bn = ?, coordinates = ?, farm_type_bn = ?, image_uri = ?,
           status = ?, version = version + 1, sync_status = 'PENDING', updated_at = ?
       WHERE id = ?`,
      parsed.nameBn,
      parsed.nameEn || parsed.nameBn,
      parsed.districtBn,
      parsed.upazilaBn,
      parsed.addressBn,
      parsed.coordinates,
      parsed.farmTypeBn,
      parsed.imageUri,
      parsed.status,
      now,
      farmId
    );

    await db.runAsync(
      `INSERT INTO audit_events (
         id, farm_id, entity_type, entity_id, action_bn, actor_id, actor_name_bn, reason_bn, created_at
       ) VALUES (?, ?, 'FARM', ?, 'খামারের তথ্য হালনাগাদ', ?, ?, 'সম্পাদনা সংরক্ষণ', ?)`,
      generateLocalId('au'),
      farmId,
      farmId,
      actorId,
      actorNameBn,
      now
    );

    await enqueueSyncOperation(db, {
      entityType: 'FARM',
      entityId: farmId,
      operation: 'UPDATE',
      payload: { ...parsed, farmId, updatedAt: now },
      baseVersion: existing.version,
    });
  });

  const updated = await db.getFirstAsync<FarmRow>('SELECT * FROM farms WHERE id = ?', farmId);
  return mapFarmRow(updated!);
}

export async function createFarm(
  db: SqlExecutor,
  role: UserRole,
  rawInput: unknown
): Promise<Farm> {
  assertRoleCanAccessDomain(role, 'farm_create');
  const parsed = FarmCreateSchema.parse(rawInput);
  const id = parsed.id ?? generateLocalId('farm');
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO farms (
         id, owner_user_id, name_bn, name_en, district_bn, upazila_bn,
         address_bn, coordinates, farm_type_bn, image_uri,
         status, version, sync_status, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 1, 'PENDING', ?, ?)`,
      id,
      parsed.ownerUserId,
      parsed.nameBn,
      parsed.nameEn || parsed.nameBn,
      parsed.districtBn,
      parsed.upazilaBn,
      parsed.addressBn,
      parsed.coordinates,
      parsed.farmTypeBn,
      parsed.imageUri,
      now,
      now
    );

    await db.runAsync(
      `INSERT INTO audit_events (
         id, farm_id, entity_type, entity_id, action_bn, actor_id, actor_name_bn, reason_bn, created_at
       ) VALUES (?, ?, 'FARM', ?, 'নতুন খামার তৈরি', ?, 'খামার মালিক', 'লোকাল এন্ট্রি', ?)`,
      generateLocalId('au'),
      id,
      id,
      parsed.ownerUserId,
      now
    );

    await enqueueSyncOperation(db, {
      entityType: 'FARM',
      entityId: id,
      operation: 'CREATE',
      payload: { ...parsed, id, createdAt: now },
      baseVersion: 1,
    });
  });

  const saved = await db.getFirstAsync<FarmRow>('SELECT * FROM farms WHERE id = ?', id);
  return mapFarmRow(saved!);
}

export async function archiveFarm(
  db: SqlExecutor,
  role: UserRole,
  farmId: string,
  actorId: string,
  actorNameBn: string
): Promise<void> {
  assertRoleCanAccessDomain(role, 'farm_create');
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      "UPDATE farms SET status = 'ARCHIVED', version = version + 1, sync_status = 'PENDING', updated_at = ? WHERE id = ?",
      now,
      farmId
    );
    await db.runAsync(
      `INSERT INTO audit_events (
         id, farm_id, entity_type, entity_id, action_bn, actor_id, actor_name_bn, reason_bn, created_at
       ) VALUES (?, ?, 'FARM', ?, 'খামার আর্কাইভ করা হয়েছে', ?, ?, 'মালিকের অনুরোধে আর্কাইভ', ?)`,
      generateLocalId('au'),
      farmId,
      farmId,
      actorId,
      actorNameBn,
      now
    );
    await enqueueSyncOperation(db, {
      entityType: 'FARM',
      entityId: farmId,
      operation: 'ARCHIVE',
      payload: { farmId, status: 'ARCHIVED', updatedAt: now },
    });
  });
}

export async function listFarmMembers(
  db: SqlExecutor,
  farmId: string
): Promise<FarmMember[]> {
  const rows = await db.getAllAsync<{
    id: string;
    farm_id: string;
    user_id: string | null;
    name_bn: string;
    phone: string;
    role: UserRole;
    invite_status: 'ACCEPTED' | 'PENDING' | 'REVOKED';
    status: 'ACTIVE' | 'ARCHIVED';
    created_at: string;
    updated_at: string;
  }>(
    "SELECT * FROM farm_members WHERE farm_id = ? AND status = 'ACTIVE' ORDER BY created_at ASC",
    farmId
  );

  const scopes = await db.getAllAsync<{ member_id: string; pond_id: string }>(
    'SELECT member_id, pond_id FROM member_pond_scope'
  );
  const scopeByMember = new Map<string, string[]>();
  for (const s of scopes) {
    const arr = scopeByMember.get(s.member_id) ?? [];
    arr.push(s.pond_id);
    scopeByMember.set(s.member_id, arr);
  }

  return rows.map((r) => ({
    id: r.id,
    farmId: r.farm_id,
    userId: r.user_id,
    nameBn: r.name_bn,
    phone: r.phone,
    role: r.role,
    inviteStatus: r.invite_status,
    assignedPondIds: scopeByMember.get(r.id) ?? [],
    status: r.status,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function assignMemberPonds(
  db: SqlExecutor,
  role: UserRole,
  farmId: string,
  memberId: string,
  pondIds: string[],
  actorId: string
): Promise<void> {
  assertRoleCanAccessDomain(role, 'team_manage');
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM member_pond_scope WHERE member_id = ?', memberId);
    for (const pondId of pondIds) {
      await db.runAsync(
        'INSERT INTO member_pond_scope (member_id, pond_id) VALUES (?, ?)',
        memberId,
        pondId
      );
    }
    await enqueueSyncOperation(db, {
      entityType: 'MEMBER_POND_SCOPE',
      entityId: memberId,
      operation: 'UPDATE',
      payload: { farmId, memberId, pondIds, updatedBy: actorId, updatedAt: now },
    });
  });
}
