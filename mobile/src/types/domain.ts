export type UserRole = 'owner' | 'manager' | 'worker' | 'accountant';

export type AppLocale = 'bn' | 'en';

export type AreaUnit = 'decimal' | 'acre' | 'hectare' | 'bigha';

export type WeightUnit = 'g' | 'kg';

export type FeedWeightPref = 'kg' | 'maund';

export type SyncRecordStatus =
  | 'LOCAL_ONLY'
  | 'PENDING'
  | 'SYNCING'
  | 'SYNCED'
  | 'FAILED'
  | 'CONFLICT';

export type SyncState =
  | 'synced'
  | 'local'
  | 'pending'
  | 'syncing'
  | 'offline'
  | 'failed'
  | 'conflict';

export type EntityStatus = 'ACTIVE' | 'ARCHIVED';
export type CultureCycleStatus = 'ACTIVE' | 'CLOSED';

export type InventoryMovementType =
  | 'OPENING'
  | 'PURCHASE'
  | 'RETURN'
  | 'TRANSFER_IN'
  | 'CONSUMPTION'
  | 'SPOILAGE'
  | 'TRANSFER_OUT'
  | 'ADJUSTMENT';

export type PaymentStatus = 'paid' | 'partial' | 'due';
export type PaymentMethod = 'cash' | 'bkash' | 'nagad' | 'bank' | 'other';
export type HarvestType = 'PARTIAL' | 'FINAL';
export type FeedingSession = 'morning' | 'noon' | 'afternoon' | 'evening';

export type SyncOperationType =
  | 'CREATE'
  | 'UPDATE'
  | 'VOID'
  | 'ARCHIVE'
  | 'TRANSFER'
  | 'CLOSE_CYCLE';

export type SyncOutboxStatus = 'PENDING' | 'IN_FLIGHT' | 'FAILED' | 'CONFLICT';

export interface User {
  id: string;
  phone: string | null;
  displayNameBn: string;
  displayNameEn: string;
  locale: AppLocale;
  activeRole: UserRole;
  isLocalOnly: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Farm {
  id: string;
  ownerUserId: string;
  nameBn: string;
  nameEn: string;
  districtBn: string;
  upazilaBn: string;
  addressBn: string;
  coordinates: string | null;
  farmTypeBn: string;
  imageUri: string | null;
  status: EntityStatus;
  version: number;
  syncStatus: SyncRecordStatus;
  createdAt: string;
  updatedAt: string;
}

export interface FarmMember {
  id: string;
  farmId: string;
  userId: string | null;
  nameBn: string;
  phone: string;
  role: UserRole;
  inviteStatus: 'ACCEPTED' | 'PENDING' | 'REVOKED';
  assignedPondIds: string[];
  status: EntityStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Species {
  id: string;
  code: string;
  nameBn: string;
  nameEn: string;
  scientificName: string;
  category: 'carp' | 'catfish' | 'tilapia' | 'small_indigenous' | 'other';
  status: EntityStatus;
}

export interface Pond {
  id: string;
  farmId: string;
  nameBn: string;
  nameEn: string;
  areaValue: number;
  areaUnit: AreaUnit;
  areaDecimal: number;
  waterDepthFt: number | null;
  pondTypeBn: string;
  cultureSystemBn: string;
  locationBn: string;
  imageUri: string | null;
  status: EntityStatus;
  version: number;
  syncStatus: SyncRecordStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CultureCycle {
  id: string;
  pondId: string;
  nameBn: string;
  cultureMethodBn: string;
  speciesIds: string[];
  speciesBn: string;
  speciesEn: string;
  responsibleMemberId: string | null;
  responsibleManagerBn: string;
  startDate: string;
  expectedEndDate: string | null;
  actualEndDate: string | null;
  status: CultureCycleStatus;
  notesBn: string;
  version: number;
  syncStatus: SyncRecordStatus;
  createdAt: string;
  updatedAt: string;
}

export interface StockingEvent {
  id: string;
  farmId: string;
  pondId: string;
  cycleId: string;
  speciesId: string | null;
  speciesBn: string;
  hatcheryBn: string;
  stockingDate: string;
  fingerlingCount: number;
  avgInitialWeight: number;
  weightUnit: WeightUnit;
  avgInitialWeightG: number;
  initialBiomassKg: number;
  unitPrice: number;
  totalCost: number;
  receiptUri: string | null;
  notesBn: string;
  syncStatus: SyncRecordStatus;
  createdAt: string;
}

export interface FishTransfer {
  id: string;
  farmId: string;
  fromPondId: string;
  toPondId: string;
  fromCycleId: string;
  toCycleId: string;
  speciesBn: string;
  transferDate: string;
  fishCount: number;
  estimatedWeightKg: number;
  actorNameBn: string;
  notesBn: string;
  syncStatus: SyncRecordStatus;
  createdAt: string;
}

export interface FeedProduct {
  id: string;
  farmId: string;
  nameBn: string;
  brandBn: string;
  feedTypeBn: string;
  categoryBn: string;
  unit: 'kg';
  openingKg: number;
  purchasedKg: number;
  consumedKg: number;
  adjustedKg: number;
  remainingKg: number;
  minAlertKg: number;
  pricePerKg: number;
  supplierBn: string;
  status: EntityStatus;
  version: number;
  updatedAt: string;
}

export interface FeedPurchase {
  id: string;
  farmId: string;
  feedProductId: string;
  supplierBn: string;
  purchaseDate: string;
  quantityKg: number;
  unitCost: number;
  totalCost: number;
  paymentStatus: PaymentStatus;
  receiptUri: string | null;
  notesBn: string;
  syncStatus: SyncRecordStatus;
  createdAt: string;
}

export interface FeedLog {
  id: string;
  farmId: string;
  pondId: string;
  cycleId: string;
  feedProductId: string;
  feedNameSnapshotBn: string;
  feedBrandSnapshotBn: string;
  feedCategorySnapshotBn: string;
  feedDate: string;
  feedTime: string;
  feedingSession: FeedingSession;
  quantityKg: number;
  costSnapshot: number;
  recordedById: string;
  recordedByBn: string;
  overrideReasonBn: string | null;
  notesBn: string;
  syncStatus: SyncRecordStatus;
  createdAt: string;
}

export interface InventoryMovement {
  id: string;
  farmId: string;
  feedProductId: string;
  movementType: InventoryMovementType;
  quantityDeltaKg: number;
  unitCost: number;
  referenceId: string | null;
  actorNameBn: string;
  movementDate: string;
  reasonBn: string;
  createdAt: string;
}

export interface WaterQualityLog {
  id: string;
  farmId: string;
  pondId: string;
  cycleId: string | null;
  measuredAt: string;
  ph: number | null;
  dissolvedOxygenMgL: number | null;
  tempCelsius: number | null;
  ammoniaMgL: number | null;
  alkalinityMgL: number | null;
  transparencyCm: number | null;
  methodBn: string;
  deviceBn: string;
  calibrated: boolean;
  flagStatus: 'normal' | 'warning' | 'critical';
  photoUri: string | null;
  notesBn: string;
  recordedByBn: string;
  syncStatus: SyncRecordStatus;
  createdAt: string;
}

export interface MortalityLog {
  id: string;
  farmId: string;
  pondId: string;
  cycleId: string;
  recordedDate: string;
  recordedTime: string;
  speciesBn: string;
  mortalityCount: number;
  estimatedWeightKg: number | null;
  symptomsBn: string;
  fishBehaviourBn: string;
  actionTakenBn: string;
  consultedOfficer: boolean;
  nonDiagnosticDisclaimerAccepted: boolean;
  photoUri: string | null;
  recordedByBn: string;
  syncStatus: SyncRecordStatus;
  createdAt: string;
}

export interface GrowthSample {
  id: string;
  farmId: string;
  pondId: string;
  cycleId: string;
  sampleDate: string;
  sampleCount: number;
  totalSampleWeightKg: number;
  avgWeightG: number;
  prevAvgWeightG: number | null;
  measurementMethodBn: string;
  estimatedBiomassKg: number | null;
  notesBn: string;
  recordedByBn: string;
  syncStatus: SyncRecordStatus;
  createdAt: string;
}

export interface Expense {
  id: string;
  farmId: string;
  pondId: string | null;
  cycleId: string | null;
  categoryBn: string;
  amount: number;
  currency: 'BDT';
  expenseDate: string;
  paymentDate: string | null;
  supplierBn: string;
  paymentStatus: PaymentStatus;
  isInventoryPurchase: boolean;
  receiptUri: string | null;
  notesBn: string;
  createdById: string;
  createdByBn: string;
  voided: boolean;
  voidedAt: string | null;
  voidedByBn: string | null;
  voidReasonBn: string | null;
  version: number;
  syncStatus: SyncRecordStatus;
  createdAt: string;
}

export interface Harvest {
  id: string;
  farmId: string;
  pondId: string;
  cycleId: string;
  harvestType: HarvestType;
  harvestDate: string;
  speciesBn: string;
  fishCount: number;
  totalWeightKg: number;
  avgWeightG: number;
  pricePerKg: number;
  grossTotal: number;
  notesBn: string;
  closedCycle: boolean;
  recordedByBn: string;
  syncStatus: SyncRecordStatus;
  createdAt: string;
}

export interface Sale {
  id: string;
  farmId: string;
  pondId: string | null;
  cycleId: string | null;
  harvestId: string | null;
  buyerNameBn: string;
  buyerPhone: string;
  speciesBn: string;
  fishCount: number;
  weightKg: number;
  pricePerKg: number;
  grossAmount: number;
  deductions: number;
  netTotal: number;
  receivedAmount: number;
  dueAmount: number;
  saleDate: string;
  dueDate: string | null;
  notesBn: string;
  voided: boolean;
  version: number;
  syncStatus: SyncRecordStatus;
  createdAt: string;
}

export interface Payment {
  id: string;
  farmId: string;
  saleId: string;
  amount: number;
  currency: 'BDT';
  paymentDate: string;
  method: PaymentMethod;
  referenceNo: string;
  notesBn: string;
  recordedByBn: string;
  voided: boolean;
  syncStatus: SyncRecordStatus;
  createdAt: string;
}

export interface Notification {
  id: string;
  farmId: string;
  targetRole: UserRole | 'all';
  tone: 'info' | 'warning' | 'danger' | 'positive';
  titleBn: string;
  bodyBn: string;
  deepLinkScreen: string | null;
  read: boolean;
  createdAt: string;
}

export interface Task {
  id: string;
  farmId: string;
  pondId: string | null;
  pondNameBn: string;
  titleBn: string;
  assigneeMemberId: string | null;
  assigneeNameBn: string;
  dueLabelBn: string;
  dueDate: string;
  completed: boolean;
  completedAt: string | null;
  completedByBn: string | null;
  notesBn: string;
  syncStatus: SyncRecordStatus;
  createdAt: string;
}

export interface Approval {
  id: string;
  farmId: string;
  titleBn: string;
  requesterMemberId: string | null;
  requesterNameBn: string;
  amount: number | null;
  requestDate: string;
  status: 'pending' | 'approved' | 'rejected';
  decisionReasonBn: string | null;
  decidedByBn: string | null;
  decidedAt: string | null;
  syncStatus: SyncRecordStatus;
  createdAt: string;
}

export interface AuditEvent {
  id: string;
  farmId: string;
  entityType: string;
  entityId: string;
  actionBn: string;
  actorId: string;
  actorNameBn: string;
  reasonBn: string;
  previousJson: string | null;
  nextJson: string | null;
  createdAt: string;
}

export interface SyncOutboxRow {
  id: string;
  clientMutationId: string;
  entityType: string;
  entityId: string;
  operation: SyncOperationType;
  dependsOnId: string | null;
  payloadJson: string;
  baseVersion: number | null;
  status: SyncOutboxStatus;
  attempts: number;
  nextRetryAt: string | null;
  lastError: string | null;
  conflictSnapshotJson: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SyncMetadata {
  deviceId: string;
  lastSyncedAt: string | null;
  lastPullCursor: string | null;
  hasCloudSession: boolean;
}

export interface ActivityFeedItem {
  id: string;
  category: 'feeding' | 'water' | 'health' | 'finance' | 'audit' | 'approval' | 'harvest';
  icon: 'feed' | 'droplet' | 'fish' | 'wallet' | 'scale' | 'shield' | 'check';
  titleBn: string;
  metaBn: string;
  badgeBn: string;
  tone: 'positive' | 'warning' | 'danger' | 'neutral';
  timestampIso: string;
  pondId: string | null;
}

export interface IntegrationGatewayStatus {
  key: 'auth_otp' | 'cloud_sync' | 'cloud_backup' | 'push_notifications' | 'billing' | 'team_sms';
  titleBn: string;
  titleEn: string;
  connected: boolean;
  localFallbackBn: string;
  blockerBn: string;
  requiredConfigBn: string;
}
