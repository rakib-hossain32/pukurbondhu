import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Colours, ComponentSizes, Spacing } from '@/theme';
import { useAppContext } from '@/hooks/use-app-context';
import { AppHeading, AppText } from '@/components/typography';
import {
  AppCard,
  CultureCycleSelector,
  FarmSelector,
  IconButton,
  PrimaryButton,
  StatusIndicator,
  PondSelector,
} from '@/components';

export default function ContextSwitcherModal() {
  const router = useRouter();
  const {
    role,
    locale,
    profile,
    selectedFarmId,
    selectedPondId,
    selectedCycleId,
    selectFarm,
    selectPond,
    selectCycle,
  } = useAppContext();

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <StatusBar style="dark" />
      <View style={styles.topbar}>
        <View style={styles.titleCol}>
          <AppHeading level="h2">
            {locale === 'en' ? 'Active Farm & Pond Context' : 'খামার ও পুকুর পরিবর্তন'}
          </AppHeading>
          <AppText variant="caption" color={Colours.textSecondary}>
            {locale === 'en' ? profile.roleEn : profile.roleBn}
          </AppText>
        </View>
        <IconButton
          icon="plus"
          variant="ghost"
          accessibilityLabel={locale === 'en' ? 'Close' : 'বন্ধ করুন'}
          onPress={() => router.back()}
          style={styles.closeRotate}
        />
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        <AppCard>
          <View style={styles.roleRow}>
            <AppText variant="caption" color={Colours.textSecondary}>
              {locale === 'en' ? 'Role scope:' : 'ভূমিকা অনুযায়ী সীমা:'}
            </AppText>
            <StatusIndicator
              mode="badge"
              tone="positive"
              label={locale === 'en' ? profile.roleEn : profile.roleBn}
            />
          </View>

          <FarmSelector
            selectedFarmId={selectedFarmId}
            disabled={role === 'worker'}
            onSelectFarm={(id) => {
              void selectFarm(id);
            }}
          />

          <PondSelector
            farmId={selectedFarmId}
            selectedPondId={selectedPondId}
            onSelectPond={(id) => {
              void selectPond(id);
            }}
          />

          <CultureCycleSelector
            pondId={selectedPondId}
            selectedCycleId={selectedCycleId}
            onSelectCycle={(id) => {
              void selectCycle(id);
            }}
          />
        </AppCard>
      </ScrollView>

      <View style={styles.footer}>
        <PrimaryButton
          title={locale === 'en' ? 'Confirm Context' : 'নির্বাচিত তথ্য নিশ্চিত করুন'}
          leftIcon="check"
          onPress={() => router.back()}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colours.bgMain,
  },
  topbar: {
    minHeight: ComponentSizes.topBarMinHeight,
    backgroundColor: Colours.surfaceWhite,
    borderBottomWidth: 1,
    borderBottomColor: Colours.border,
    paddingHorizontal: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  titleCol: {
    flex: 1,
    gap: 2,
  },
  closeRotate: {
    transform: [{ rotate: '45deg' }],
  },
  body: {
    padding: Spacing.lg,
  },
  roleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  footer: {
    padding: Spacing.lg,
    backgroundColor: Colours.surfaceWhite,
    borderTopWidth: 1,
    borderTopColor: Colours.border,
  },
});
