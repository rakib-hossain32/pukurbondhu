import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useQuery } from '@tanstack/react-query';
import { Colours, Radii, Spacing } from '@/theme';
import { useAppContext } from '@/hooks/use-app-context';
import { listActiveFarms } from '@/repositories/farm-repository';
import {
  getFarmFinancialSummary,
  listExpensesByFarm,
  listSalesByFarm,
} from '@/repositories/finance-repository';
import { formatNum } from '@/utils/formatters';
import {
  AppAlert,
  AppCard,
  AppCurrency,
  AppHeading,
  AppIcon,
  AppLabel,
  AppText,
  FilterChip,
  FilterChipRow,
  StatusIndicator,
} from '@/components';
import type { UserRole } from '@/types/domain';
import { AquaticCanopyHeader } from './AquaticCanopyHeader';

const ROLE_CHIPS: { id: UserRole; label: string }[] = [
  { id: 'owner', label: 'মালিক' },
  { id: 'manager', label: 'ম্যানেজার' },
  { id: 'worker', label: 'কর্মী' },
  { id: 'accountant', label: 'হিসাবরক্ষক' },
];

export function AccountantHomeDashboard() {
  const router = useRouter();
  const db = useSQLiteContext();
  const { role, locale, selectedFarmId, switchRole } = useAppContext();

  const { data: farms = [] } = useQuery({
    queryKey: ['farms'],
    queryFn: () => listActiveFarms(db),
  });
  const { data: finance } = useQuery({
    queryKey: ['finance-summary', selectedFarmId, 'accountant'],
    queryFn: () => getFarmFinancialSummary(db, selectedFarmId, 'accountant'),
  });
  const { data: farmSales = [] } = useQuery({
    queryKey: ['sales', selectedFarmId, 'accountant'],
    queryFn: () => listSalesByFarm(db, selectedFarmId, 'accountant'),
  });
  const { data: farmExpenses = [] } = useQuery({
    queryKey: ['expenses', selectedFarmId, 'accountant'],
    queryFn: () => listExpensesByFarm(db, selectedFarmId, 'accountant'),
  });

  const farm = farms.find((f) => f.id === selectedFarmId) ?? farms[0];
  const revenue = finance?.totalRevenue ?? 0;
  const cashReceived = finance?.cashReceived ?? 0;
  const receivables = finance?.totalReceivable ?? 0;
  const netBalance = finance?.estimatedOperatingProfit ?? 0;
  const payables = farmExpenses
    .filter((e) => !e.voided && e.paymentStatus !== 'paid')
    .reduce((s, e) => s + Number(e.amount || 0), 0);
  const dueSale = farmSales.find((s) => !s.voided && s.dueAmount > 0);
  const recentExpenses = farmExpenses.filter((e) => !e.voided).slice(0, 3);
  const collectedPct = revenue > 0 ? Math.round((cashReceived / revenue) * 100) : 0;
  const duePct = revenue > 0 ? Math.max(0, 100 - collectedPct) : 0;

  return (
    <View style={styles.root}>
      <AquaticCanopyHeader
        role="accountant"
        title={farm ? (locale === 'en' ? farm.nameEn : farm.nameBn) : 'রহমান ফিশ ফার্ম'}
        subtitle={
          locale === 'en'
            ? 'Financial Treasury · Salma Akter'
            : 'আর্থিক হিসাব ও খাতা · সালমা আক্তার'
        }
      >
        <View style={styles.heroStats}>
          <AppLabel compact color={Colours.deepTeal}>
            হাতে নগদ আদায় (নমুনা)
          </AppLabel>
          <AppCurrency amount={cashReceived} variant="display" />
          <AppText variant="caption" color={Colours.textSecondary}>
            মোট বিক্রি থেকে {formatNum(locale, collectedPct)}% আদায় সম্পন্ন
          </AppText>
        </View>
      </AquaticCanopyHeader>

      <View style={styles.canvas}>
        <FilterChipRow>
          {ROLE_CHIPS.map((r) => (
            <FilterChip
              key={r.id}
              label={r.label}
              selected={role === r.id}
              onPress={() => {
                void switchRole(r.id);
              }}
            />
          ))}
        </FilterChipRow>

        {/* Cash vs Revenue & Settlement Reconciliation Panel */}
        <AppCard variant="soft">
          <View style={styles.reconHead}>
            <AppText variant="caption" color={Colours.textSecondary}>
              বিক্রি আদায় অবস্থা
            </AppText>
            <AppText variant="caption" weight="bold">
              {formatNum(locale, collectedPct)}% আদায়
            </AppText>
          </View>
          <View style={styles.splitTrack}>
            <View style={[styles.cashFill, { width: `${collectedPct}%` }]} />
            <View style={[styles.dueFill, { width: `${duePct}%` }]} />
          </View>

          <View style={styles.trioRow}>
            <View style={styles.trioCol}>
              <AppLabel compact>ক্রেতা বকেয়া</AppLabel>
              <AppCurrency amount={receivables} variant="bodySm" tone="warning" />
            </View>
            <View style={styles.trioCol}>
              <AppLabel compact>পরিশোধ বাকি</AppLabel>
              <AppCurrency amount={payables} variant="bodySm" tone="loss" />
            </View>
            <View style={[styles.trioCol, styles.trioLast]}>
              <AppLabel compact>আয়-ব্যয়</AppLabel>
              <AppCurrency
                amount={netBalance}
                variant="bodySm"
                tone={netBalance >= 0 ? 'profit' : 'loss'}
              />
            </View>
          </View>
        </AppCard>

        {/* Accountant 2x2 Precision Ledger Grid */}
        <View style={styles.grid2}>
          <Pressable style={styles.acctTile} onPress={() => router.push('/finance/expenses')}>
            <AppIcon name="wallet" size={18} color={Colours.deepTeal} />
            <AppText variant="bodySm" weight="bold">খরচ লিখুন</AppText>
            <AppText variant="caption" color={Colours.textSecondary}>ভাউচার ও খাতা</AppText>
          </Pressable>
          <Pressable style={styles.acctTile} onPress={() => router.push('/finance/harvest')}>
            <AppIcon name="scale" size={18} color={Colours.deepTeal} />
            <AppText variant="bodySm" weight="bold">বিক্রি এন্ট্রি</AppText>
            <AppText variant="caption" color={Colours.textSecondary}>আহরণ ও দর</AppText>
          </Pressable>
          <Pressable style={styles.acctTile} onPress={() => router.push('/finance/payments')}>
            <AppIcon name="check" size={18} color={Colours.deepTeal} />
            <AppText variant="bodySm" weight="bold">পেমেন্ট গ্রহণ</AppText>
            <AppText variant="caption" color={Colours.textSecondary}>নগদ / বিকাশ</AppText>
          </Pressable>
          <Pressable style={styles.acctTile} onPress={() => router.push('/(tabs)/reports')}>
            <AppIcon name="report" size={18} color={Colours.deepTeal} />
            <AppText variant="bodySm" weight="bold">পূর্ণ রিপোর্ট</AppText>
            <AppText variant="caption" color={Colours.textSecondary}>আয় ও বকেয়া</AppText>
          </Pressable>
        </View>

        {dueSale ? (
          <AppAlert
            variant="warning"
            mode="tiered"
            title={`বকেয়া আদায় বাকি: ${dueSale.buyerNameBn} (৳${formatNum(locale, receivables)})`}
            body={`মোট ৳${formatNum(locale, revenue)} বিক্রয়ের মধ্যে ৳${formatNum(locale, cashReceived)} নগদ আদায় হয়েছে।`}
            ctaLabel="পেমেন্ট জমা লিখুন"
            onPress={() => router.push('/finance/payments')}
          />
        ) : null}

        <AppCard>
          <AppHeading level="h3">সাম্প্রতিক লেনদেন খাতা</AppHeading>
          {recentExpenses.length === 0 ? (
            <AppText variant="caption" color={Colours.textSecondary}>
              এই খামারে এখনো কোনো খরচ রেকর্ড হয়নি।
            </AppText>
          ) : (
            recentExpenses.map((ex) => (
              <View key={ex.id} style={styles.ledgerRow}>
                <View style={styles.ledgerMeta}>
                  <AppText variant="bodySm" weight="semibold">
                    {ex.categoryBn}
                  </AppText>
                  <AppText variant="caption" color={Colours.textSecondary}>
                    {formatNum(locale, ex.expenseDate)} · {ex.supplierBn || 'নগদ ক্রয়'}
                  </AppText>
                </View>
                <View style={styles.ledgerRight}>
                  <AppCurrency amount={ex.amount} variant="bodySm" />
                  <StatusIndicator
                    mode="badge"
                    tone={ex.paymentStatus === 'paid' ? 'positive' : 'warning'}
                    label={ex.paymentStatus === 'paid' ? 'পরিশোধিত' : 'বাকি'}
                  />
                </View>
              </View>
            ))
          )}
        </AppCard>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: Spacing.sm,
  },
  heroStats: {
    gap: 2,
  },
  canvas: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
  },
  reconHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  splitTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: Colours.border,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  cashFill: {
    height: '100%',
    backgroundColor: Colours.deepTeal,
  },
  dueFill: {
    height: '100%',
    backgroundColor: Colours.warmAccent,
  },
  trioRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  trioCol: {
    flex: 1,
    borderRightWidth: 1,
    borderRightColor: Colours.border,
    paddingRight: Spacing.xs,
    gap: 2,
  },
  trioLast: {
    borderRightWidth: 0,
    paddingRight: 0,
  },
  grid2: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  acctTile: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: Colours.surfaceWhite,
    borderWidth: 1,
    borderColor: Colours.border,
    borderRadius: Radii.md,
    borderCurve: 'continuous',
    padding: Spacing.md,
    gap: 3,
  },
  ledgerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  ledgerMeta: {
    flex: 1,
  },
  ledgerRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
});
