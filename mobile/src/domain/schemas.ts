import { z } from 'zod';

export const UserRoleSchema = z.enum(['owner', 'manager', 'worker', 'accountant']);
export const LocaleSchema = z.enum(['bn', 'en']);
export const AreaUnitSchema = z.enum(['decimal', 'acre', 'hectare', 'bigha']);
export const WeightUnitSchema = z.enum(['g', 'kg']);
export const EntityStatusSchema = z.enum(['ACTIVE', 'ARCHIVED']);
export const CycleStatusSchema = z.enum(['ACTIVE', 'CLOSED']);
export const PaymentStatusSchema = z.enum(['paid', 'partial', 'due']);
export const PaymentMethodSchema = z.enum(['cash', 'bkash', 'nagad', 'bank', 'other']);
export const HarvestTypeSchema = z.enum(['PARTIAL', 'FINAL']);
export const FeedingSessionSchema = z.enum(['morning', 'noon', 'afternoon', 'evening']);
export const SyncRecordStatusSchema = z.enum([
  'LOCAL_ONLY',
  'PENDING',
  'SYNCING',
  'SYNCED',
  'FAILED',
  'CONFLICT',
]);

export const FarmCreateSchema = z.object({
  id: z.string().min(1).optional(),
  ownerUserId: z.string().min(1),
  nameBn: z.string().trim().min(2, 'খামারের নাম কমপক্ষে ২ অক্ষরের হতে হবে'),
  nameEn: z.string().trim().min(2).optional().default(''),
  districtBn: z.string().trim().min(2, 'জেলা নির্বাচন করুন'),
  upazilaBn: z.string().trim().min(2, 'উপজেলা লিখুন'),
  addressBn: z.string().trim().optional().default(''),
  coordinates: z.string().trim().nullable().optional().default(null),
  farmTypeBn: z.string().trim().min(2).optional().default('বাণিজ্যিক মৎস্য খামার'),
  status: EntityStatusSchema.optional().default('ACTIVE'),
  imageUri: z.string().nullable().optional().default(null),
});

export const FarmUpdateSchema = z.object({
  nameBn: z.string().trim().min(2, 'খামারের নাম কমপক্ষে ২ অক্ষরের হতে হবে'),
  nameEn: z.string().trim().optional().default(''),
  districtBn: z.string().trim().min(2, 'জেলা নির্বাচন করুন'),
  upazilaBn: z.string().trim().min(2, 'উপজেলা লিখুন'),
  addressBn: z.string().trim().optional().default(''),
  coordinates: z.string().trim().nullable().optional().default(null),
  farmTypeBn: z.string().trim().min(2).optional().default('বাণিজ্যিক মৎস্য খামার'),
  status: EntityStatusSchema.default('ACTIVE'),
  imageUri: z.string().nullable().optional().default(null),
});

export const PondUpdateSchema = z.object({
  nameBn: z.string().trim().min(1, 'পুকুরের নাম লিখুন'),
  nameEn: z.string().trim().optional().default(''),
  areaValue: z.number().positive('পুকুরের আয়তন ০-এর বেশি হতে হবে'),
  areaUnit: AreaUnitSchema.default('decimal'),
  waterDepthFt: z.number().positive().nullable().optional().default(null),
  pondTypeBn: z.string().trim().min(1).default('মাটির পুকুর (স্থায়ী)'),
  cultureSystemBn: z.string().trim().min(1).default('মিশ্র চাষ'),
  locationBn: z.string().trim().optional().default(''),
  imageUri: z.string().nullable().optional().default(null),
});

export const PondCreateSchema = z.object({
  id: z.string().min(1).optional(),
  farmId: z.string().min(1, 'খামার নির্বাচন করুন'),
  nameBn: z.string().trim().min(1, 'পুকুরের নাম লিখুন'),
  nameEn: z.string().trim().optional().default(''),
  areaValue: z.number().positive('পুকুরের আয়তন ০-এর বেশি হতে হবে'),
  areaUnit: AreaUnitSchema.default('decimal'),
  waterDepthFt: z.number().positive().nullable().optional().default(null),
  pondTypeBn: z.string().trim().min(1).default('মাটির পুকুর (স্থায়ী)'),
  cultureSystemBn: z.string().trim().min(1).default('মিশ্র চাষ'),
  locationBn: z.string().trim().optional().default(''),
  imageUri: z.string().nullable().optional().default(null),
});

export const CultureCycleCreateSchema = z.object({
  id: z.string().min(1).optional(),
  pondId: z.string().min(1, 'পুকুর নির্বাচন করুন'),
  nameBn: z.string().trim().min(2, 'চাষ চক্রের নাম লিখুন'),
  cultureMethodBn: z.string().trim().min(1).default('মিশ্র চাষ'),
  speciesIds: z.array(z.string()).default([]),
  speciesBn: z.string().trim().min(1, 'মাছের প্রজাতি লিখুন'),
  speciesEn: z.string().trim().optional().default(''),
  responsibleMemberId: z.string().nullable().optional().default(null),
  responsibleManagerBn: z.string().trim().optional().default(''),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'সঠিক তারিখ দিন (YYYY-MM-DD)'),
  expectedEndDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional()
    .default(null),
  notesBn: z.string().trim().optional().default(''),
});

export const StockingEventCreateSchema = z.object({
  farmId: z.string().min(1),
  pondId: z.string().min(1),
  cycleId: z.string().min(1),
  speciesId: z.string().nullable().optional().default(null),
  speciesBn: z.string().trim().min(1, 'মাছের প্রজাতি লিখুন'),
  hatcheryBn: z.string().trim().min(1, 'হ্যাচারির নাম লিখুন'),
  stockingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  fingerlingCount: z.number().int().positive('পোনার সংখ্যা ০-এর বেশি হতে হবে'),
  avgInitialWeight: z.number().positive('গড় ওজন ০-এর বেশি হতে হবে'),
  weightUnit: WeightUnitSchema.default('g'),
  unitPrice: z.number().nonnegative(),
  receiptUri: z.string().nullable().optional().default(null),
  notesBn: z.string().trim().optional().default(''),
});

export const FishTransferCreateSchema = z.object({
  farmId: z.string().min(1),
  fromPondId: z.string().min(1, 'উৎস পুকুর নির্বাচন করুন'),
  toPondId: z.string().min(1, 'গন্তব্য পুকুর নির্বাচন করুন'),
  fromCycleId: z.string().min(1),
  toCycleId: z.string().min(1),
  speciesBn: z.string().trim().min(1, 'মাছের প্রজাতি লিখুন'),
  transferDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'সঠিক তারিখ দিন'),
  fishCount: z.number().int().positive('স্থানান্তরিত মাছের সংখ্যা ০-এর বেশি হতে হবে'),
  estimatedWeightKg: z.number().nonnegative('ওজন ০ বা তার বেশি হতে হবে'),
  actorNameBn: z.string().min(1),
  notesBn: z.string().trim().optional().default(''),
}).refine((v) => v.fromPondId !== v.toPondId, {
  message: 'উৎস এবং গন্তব্য পুকুর একই হতে পারবে না',
  path: ['toPondId'],
});

export const FeedLogCreateSchema = z.object({
  farmId: z.string().min(1),
  pondId: z.string().min(1, 'পুকুর নির্বাচন করুন'),
  cycleId: z.string().min(1, 'চাষ চক্র নির্বাচন করুন'),
  feedProductId: z.string().min(1, 'খাদ্যের ধরন নির্বাচন করুন'),
  feedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  feedTime: z.string().min(1).default('07:30'),
  feedingSession: FeedingSessionSchema.default('morning'),
  quantityKg: z.number().positive('খাদ্যের পরিমাণ ০ কেজির বেশি হতে হবে'),
  recordedById: z.string().min(1),
  recordedByBn: z.string().min(1),
  overrideReasonBn: z.string().nullable().optional().default(null),
  notesBn: z.string().trim().optional().default(''),
});

export const FeedPurchaseCreateSchema = z.object({
  farmId: z.string().min(1),
  feedProductId: z.string().min(1),
  supplierBn: z.string().trim().min(1, 'সরবরাহকারীর নাম লিখুন'),
  purchaseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  quantityKg: z.number().positive('ক্রয়ের পরিমাণ ০ কেজির বেশি হতে হবে'),
  unitCost: z.number().positive('প্রতি কেজি মূল্য ০-এর বেশি হতে হবে'),
  paymentStatus: PaymentStatusSchema.default('paid'),
  receiptUri: z.string().nullable().optional().default(null),
  notesBn: z.string().trim().optional().default(''),
  actorId: z.string().min(1),
  actorNameBn: z.string().min(1),
});

export const StockAdjustmentSchema = z.object({
  farmId: z.string().min(1),
  feedProductId: z.string().min(1),
  quantityDeltaKg: z.number().refine((v) => v !== 0, 'সমন্বয় পরিমাণ ০ হতে পারে না'),
  reasonBn: z.string().trim().min(3, 'স্টক সমন্বয়ের কারণ লিখুন'),
  actorId: z.string().min(1),
  actorNameBn: z.string().min(1),
  movementDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const WaterQualityCreateSchema = z.object({
  farmId: z.string().min(1),
  pondId: z.string().min(1),
  cycleId: z.string().nullable().optional().default(null),
  measuredAt: z.string().min(1),
  ph: z.number().min(0).max(14).nullable().optional().default(null),
  dissolvedOxygenMgL: z.number().min(0).max(30).nullable().optional().default(null),
  tempCelsius: z.number().min(0).max(50).nullable().optional().default(null),
  ammoniaMgL: z.number().min(0).max(20).nullable().optional().default(null),
  alkalinityMgL: z.number().min(0).nullable().optional().default(null),
  transparencyCm: z.number().min(0).nullable().optional().default(null),
  methodBn: z.string().trim().min(1).default('ডিজিটাল মিটার'),
  deviceBn: z.string().trim().min(1).default('ডিজিটাল মিটার'),
  calibrated: z.boolean().default(true),
  photoUri: z.string().nullable().optional().default(null),
  notesBn: z.string().trim().optional().default(''),
  recordedByBn: z.string().min(1),
});

export const MortalityCreateSchema = z.object({
  farmId: z.string().min(1),
  pondId: z.string().min(1),
  cycleId: z.string().min(1),
  recordedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  recordedTime: z.string().default('09:00'),
  speciesBn: z.string().trim().min(1),
  mortalityCount: z.number().int().positive('মৃত্যুর সংখ্যা ০-এর বেশি হতে হবে'),
  estimatedWeightKg: z.number().nonnegative().nullable().optional().default(null),
  symptomsBn: z.string().trim().optional().default(''),
  fishBehaviourBn: z.string().trim().optional().default(''),
  actionTakenBn: z.string().trim().optional().default(''),
  consultedOfficer: z.boolean().default(false),
  nonDiagnosticDisclaimerAccepted: z.boolean().default(true),
  photoUri: z.string().nullable().optional().default(null),
  recordedByBn: z.string().min(1),
});

export const GrowthSampleCreateSchema = z.object({
  farmId: z.string().min(1),
  pondId: z.string().min(1),
  cycleId: z.string().min(1),
  sampleDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sampleCount: z.number().int().positive('নমুনা মাছের সংখ্যা ০-এর বেশি হতে হবে'),
  totalSampleWeightKg: z.number().positive('নমুনার মোট ওজন ০ কেজির বেশি হতে হবে'),
  measurementMethodBn: z.string().trim().min(1).default('ঝাঁকি জাল নমুনা'),
  notesBn: z.string().trim().optional().default(''),
  recordedByBn: z.string().min(1),
});

export const ExpenseCreateSchema = z.object({
  farmId: z.string().min(1),
  pondId: z.string().nullable().optional().default(null),
  cycleId: z.string().nullable().optional().default(null),
  categoryBn: z.string().trim().min(1, 'খরচের খাত নির্বাচন করুন'),
  amount: z.number().positive('টাকার পরিমাণ ০-এর বেশি হতে হবে'),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  paymentDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional()
    .default(null),
  supplierBn: z.string().trim().optional().default(''),
  paymentStatus: PaymentStatusSchema.default('paid'),
  isInventoryPurchase: z.boolean().default(false),
  receiptUri: z.string().nullable().optional().default(null),
  notesBn: z.string().trim().optional().default(''),
  createdById: z.string().min(1),
  createdByBn: z.string().min(1),
});

export const ExpenseUpdateSchema = z.object({
  pondId: z.string().nullable().optional().default(null),
  cycleId: z.string().nullable().optional().default(null),
  categoryBn: z.string().trim().min(1, 'খরচের খাত নির্বাচন করুন'),
  amount: z.number().positive('টাকার পরিমাণ ০-এর বেশি হতে হবে'),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  paymentDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional()
    .default(null),
  supplierBn: z.string().trim().optional().default(''),
  paymentStatus: PaymentStatusSchema.default('paid'),
  receiptUri: z.string().nullable().optional().default(null),
  notesBn: z.string().trim().optional().default(''),
  correctionReasonBn: z.string().trim().min(3, 'সংশোধনের কারণ লিখুন'),
  actorId: z.string().min(1),
  actorNameBn: z.string().min(1),
});

export const HarvestSaleCreateSchema = z.object({
  farmId: z.string().min(1),
  pondId: z.string().min(1),
  cycleId: z.string().min(1),
  harvestType: HarvestTypeSchema.default('PARTIAL'),
  harvestDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  speciesBn: z.string().trim().min(1),
  fishCount: z.number().int().positive('মাছের সংখ্যা ০-এর বেশি হতে হবে'),
  totalWeightKg: z.number().positive('ওজন ০ কেজির বেশি হতে হবে'),
  pricePerKg: z.number().positive('প্রতি কেজি দর ০-এর বেশি হতে হবে'),
  deductions: z.number().nonnegative().default(0),
  buyerNameBn: z.string().trim().min(1, 'ক্রেতা বা আড়তের নাম লিখুন'),
  buyerPhone: z.string().trim().optional().default(''),
  initialPaymentAmount: z.number().nonnegative().default(0),
  paymentMethod: PaymentMethodSchema.default('cash'),
  referenceNo: z.string().trim().optional().default(''),
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional()
    .default(null),
  closeCycleOnFinal: z.boolean().default(false),
  notesBn: z.string().trim().optional().default(''),
  recordedById: z.string().min(1),
  recordedByBn: z.string().min(1),
});

export const PaymentRecordSchema = z.object({
  farmId: z.string().min(1),
  saleId: z.string().min(1),
  amount: z.number().positive('পেমেন্টের পরিমাণ ০-এর বেশি হতে হবে'),
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  method: PaymentMethodSchema.default('cash'),
  referenceNo: z.string().trim().optional().default(''),
  notesBn: z.string().trim().optional().default(''),
  recordedById: z.string().min(1),
  recordedByBn: z.string().min(1),
});

export const TeamInviteCreateSchema = z.object({
  farmId: z.string().min(1),
  nameBn: z.string().trim().min(2, 'সদস্যের নাম কমপক্ষে ২ অক্ষরের হতে হবে'),
  phone: z
    .string()
    .trim()
    .regex(/^(\+?88)?01[3-9]\d{2}-?\d{6}$/, 'সঠিক বাংলাদেশি মোবাইল নম্বর দিন (যেমন 01712345678)'),
  role: z.enum(['manager', 'worker', 'accountant']),
  assignedPondIds: z.array(z.string().min(1)).default([]),
  actorId: z.string().min(1),
  actorNameBn: z.string().min(1),
});

export const TaskCreateSchema = z.object({
  farmId: z.string().min(1),
  pondId: z.string().nullable().optional().default(null),
  pondNameBn: z.string().trim().optional().default('সকল পুকুর'),
  titleBn: z.string().trim().min(3, 'কাজের বিবরণ লিখুন'),
  assigneeMemberId: z.string().nullable().optional().default(null),
  assigneeNameBn: z.string().trim().min(1, 'দায়িত্বপ্রাপ্ত সদস্য নির্বাচন করুন'),
  dueLabelBn: z.string().trim().optional().default('আজ'),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notesBn: z.string().trim().optional().default(''),
  actorId: z.string().min(1),
  actorNameBn: z.string().min(1),
});

export const ApprovalCreateSchema = z.object({
  farmId: z.string().min(1),
  titleBn: z.string().trim().min(3, 'অনুমোদনের বিবরণ লিখুন'),
  requesterMemberId: z.string().nullable().optional().default(null),
  requesterNameBn: z.string().trim().min(1),
  amount: z.number().nonnegative().nullable().optional().default(null),
  requestDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const ApprovalResolveSchema = z.object({
  farmId: z.string().min(1),
  approvalId: z.string().min(1),
  status: z.enum(['approved', 'rejected']),
  decisionReasonBn: z.string().trim().optional().default(''),
  actorId: z.string().min(1),
  actorNameBn: z.string().min(1),
});
