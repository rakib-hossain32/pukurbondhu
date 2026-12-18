import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useQuery } from '@tanstack/react-query';
import { Colours, Radii, Spacing } from '@/theme';
import { listActiveFarms } from '@/repositories/farm-repository';
import { listCyclesByPond, listPondsByFarm } from '@/repositories/pond-repository';
import { useSessionStore } from '@/services/session-store';
import { AppLabel, AppText } from '@/components/typography';
import { TertiaryButton } from '@/components/buttons';

export interface ContextLockBarProps {
  showPond?: boolean;
  showCycle?: boolean;
}

export function ContextLockBar({
  showPond = true,
  showCycle = true,
}: ContextLockBarProps) {
  const router = useRouter();
  const db = useSQLiteContext();
  const role = useSessionStore((s) => s.role);
  const locale = useSessionStore((s) => s.locale);
  const selectedFarmId = useSessionStore((s) => s.selectedFarmId);
  const selectedPondId = useSessionStore((s) => s.selectedPondId);
  const selectedCycleId = useSessionStore((s) => s.selectedCycleId);

  const { data: farms = [] } = useQuery({
    queryKey: ['farms'],
    queryFn: () => listActiveFarms(db),
  });
  const { data: ponds = [] } = useQuery({
    queryKey: ['ponds', selectedFarmId, role],
    queryFn: () => listPondsByFarm(db, selectedFarmId, role),
  });
  const { data: cycles = [] } = useQuery({
    queryKey: ['cycles', selectedPondId],
    queryFn: () =>
      selectedPondId ? listCyclesByPond(db, selectedPondId) : Promise.resolve([]),
  });

  const farm = farms.find((f) => f.id === selectedFarmId) ?? farms[0];
  const pond = ponds.find((p) => p.id === selectedPondId) ?? ponds[0];
  const cycle =
    cycles.find((c) => c.id === selectedCycleId) ??
    cycles.find((c) => c.status === 'ACTIVE') ??
    cycles[0];

  const parts: string[] = [];
  if (farm) parts.push(locale === 'en' ? farm.nameEn : farm.nameBn);
  if (showPond && pond) parts.push(locale === 'en' ? pond.nameEn : pond.nameBn);
  if (showCycle && pond) {
    parts.push(
      cycle?.nameBn ??
        (locale === 'en' ? 'No active cycle' : 'সক্রিয় চক্র নেই')
    );
  }

  return (
    <View
      accessibilityLabel={
        locale === 'en'
          ? 'Selected Farm and Pond Context'
          : 'নির্বাচিত খামার ও পুকুর'
      }
      style={styles.bar}
    >
      <View style={styles.meta}>
        <AppLabel compact>
          {locale === 'en'
            ? 'Active Context (Locked)'
            : 'বর্তমান খামার ও পুকুর (নিশ্চিতকৃত)'}
        </AppLabel>
        <AppText variant="label" weight="bold" color={Colours.forestText} numberOfLines={2}>
          {parts.join(' · ') || '—'}
        </AppText>
      </View>

      <TertiaryButton
        appearance="soft"
        size="sm"
        title={locale === 'en' ? 'Switch' : 'বদলান'}
        onPress={() => router.push('/farms/context-switcher')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: Colours.softSurface,
    borderWidth: 1,
    borderColor: Colours.border,
    borderRadius: Radii.md,
    borderCurve: 'continuous',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  meta: {
    flex: 1,
    gap: 2,
  },
});
