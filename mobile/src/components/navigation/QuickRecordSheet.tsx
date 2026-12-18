import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useQuery } from '@tanstack/react-query';
import { Colours, ComponentSizes, IconSizes, Radii, Spacing } from '@/theme';
import { useSessionStore } from '@/services/session-store';
import { listActiveFarms } from '@/repositories/farm-repository';
import { listPondsByFarm } from '@/repositories/pond-repository';
import {
  getQuickRecordActions,
  getRolePermissionProfile,
} from '@/features/permissions/role-permissions';
import { AppText } from '@/components/typography';
import { AppIcon } from '@/components/common/AppIcon';
import { AppBottomSheet } from '@/components/overlays';

export interface QuickRecordSheetProps {
  visible: boolean;
  onClose: () => void;
}

export function QuickRecordSheet({ visible, onClose }: QuickRecordSheetProps) {
  const router = useRouter();
  const db = useSQLiteContext();
  const role = useSessionStore((s) => s.role);
  const locale = useSessionStore((s) => s.locale);
  const selectedFarmId = useSessionStore((s) => s.selectedFarmId);
  const selectedPondId = useSessionStore((s) => s.selectedPondId);

  const { data: farms = [] } = useQuery({
    queryKey: ['farms'],
    queryFn: () => listActiveFarms(db),
  });

  const { data: ponds = [] } = useQuery({
    queryKey: ['ponds', selectedFarmId, role],
    queryFn: () => listPondsByFarm(db, selectedFarmId, role),
  });

  const persona = getRolePermissionProfile(role);
  const actions = getQuickRecordActions(role);
  const activeFarm = farms.find((f) => f.id === selectedFarmId) ?? farms[0];
  const activePond = ponds.find((p) => p.id === selectedPondId) ?? ponds[0];

  const subtitleParts: string[] = [];
  if (activeFarm) {
    subtitleParts.push(locale === 'en' ? activeFarm.nameEn : activeFarm.nameBn);
  }
  if (activePond) {
    subtitleParts.push(locale === 'en' ? activePond.nameEn : activePond.nameBn);
  }

  return (
    <AppBottomSheet
      visible={visible}
      onClose={onClose}
      title={locale === 'en' ? 'Quick Record Actions' : 'দ্রুত রেকর্ড নির্বাচন করুন'}
      badgeLabel={locale === 'en' ? persona.roleEn : persona.roleBn}
      subtitle={subtitleParts.join(' · ')}
      testID="quick-record-sheet"
    >
      <View style={styles.list}>
        {actions.map((item, idx) => (
          <Pressable
            key={item.id}
            onPress={() => {
              onClose();
              router.push(item.route);
            }}
            android_ripple={{ color: 'rgba(11, 102, 87, 0.08)' }}
            accessibilityRole="button"
            accessibilityLabel={locale === 'en' ? item.titleEn : item.titleBn}
            style={({ pressed }) => [
              styles.row,
              idx === actions.length - 1 && styles.lastRow,
              pressed && styles.rowPressed,
            ]}
          >
            <View style={styles.rowLeft}>
              <View style={styles.iconTile}>
                <AppIcon name={item.icon} size={IconSizes.md} color={Colours.deepTeal} />
              </View>
              <View style={styles.textCol}>
                <AppText variant="bodySm" weight="semibold" color={Colours.forestText}>
                  {locale === 'en' ? item.titleEn : item.titleBn}
                </AppText>
                <AppText variant="caption" color={Colours.textSecondary}>
                  {locale === 'en' ? item.subEn : item.subBn}
                </AppText>
              </View>
            </View>

            <AppIcon
              name="chevronRight"
              size={IconSizes.md}
              color={Colours.textMuted}
            />
          </Pressable>
        ))}
      </View>
    </AppBottomSheet>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 2,
  },
  row: {
    minHeight: ComponentSizes.touchMin + 10,
    paddingVertical: Spacing.sm + 2,
    borderBottomWidth: 1,
    borderBottomColor: Colours.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  lastRow: {
    borderBottomWidth: 0,
  },
  rowPressed: {
    backgroundColor: Colours.softSurface,
    borderRadius: Radii.sm,
  },
  rowLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  iconTile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: Colours.softSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
    gap: 2,
  },
});
