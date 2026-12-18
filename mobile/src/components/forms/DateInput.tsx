import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Colours, IconSizes, Radii, Spacing } from '@/theme';
import { useSessionStore } from '@/services/session-store';
import { formatNum } from '@/utils/formatters';
import { AppLabel, AppText } from '@/components/typography';
import { AppIcon } from '@/components/common/AppIcon';
import { FilterChip } from '@/components/common/FilterChip';
import { PrimaryButton, SecondaryButton } from '@/components/buttons';
import { AppModal } from '@/components/overlays';

export interface DateInputProps {
  label?: string;
  value: string; // YYYY-MM-DD
  onChange: (isoDate: string) => void;
  required?: boolean;
  helperText?: string;
  errorText?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

function addDaysIso(baseIso: string, delta: number): string {
  const parsed = new Date(`${baseIso}T00:00:00`);
  const safe = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  safe.setDate(safe.getDate() + delta);
  const y = safe.getFullYear();
  const m = String(safe.getMonth() + 1).padStart(2, '0');
  const d = String(safe.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatReadableDate(iso: string, locale: 'bn' | 'en'): string {
  if (!iso) return locale === 'en' ? 'Select date' : 'তারিখ নির্বাচন করুন';
  return locale === 'bn' ? formatNum('bn', iso) : iso;
}

export function DateInput({
  label,
  value,
  onChange,
  required = false,
  helperText,
  errorText,
  style,
  testID,
}: DateInputProps) {
  const locale = useSessionStore((s) => s.locale);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value || getTodayIso());

  const todayIso = getTodayIso();
  const yesterdayIso = addDaysIso(todayIso, -1);

  const openPicker = () => {
    setDraft(value || todayIso);
    setOpen(true);
  };

  return (
    <View style={[styles.field, style]}>
      {label ? <AppLabel required={required}>{label}</AppLabel> : null}

      <Pressable
        testID={testID}
        onPress={openPicker}
        accessibilityRole="button"
        accessibilityLabel={label ?? (locale === 'en' ? 'Select date' : 'তারিখ')}
        style={({ pressed }) => [
          styles.trigger,
          Boolean(errorText) && styles.errorBox,
          pressed && styles.pressed,
        ]}
      >
        <AppText variant="body" color={value ? Colours.forestText : Colours.textMuted}>
          {formatReadableDate(value, locale)}
        </AppText>
        <AppIcon name="calendar" size={IconSizes.md} color={Colours.deepTeal} />
      </Pressable>

      {errorText ? (
        <AppText variant="caption" weight="semibold" color={Colours.error}>
          {errorText}
        </AppText>
      ) : helperText ? (
        <AppText variant="caption" color={Colours.textSecondary}>
          {helperText}
        </AppText>
      ) : null}

      <AppModal
        visible={open}
        onClose={() => setOpen(false)}
        title={locale === 'en' ? 'Select Date' : 'তারিখ নির্বাচন'}
        subtitle={label}
        footer={
          <View style={styles.footerRow}>
            <View style={styles.footerBtn}>
              <SecondaryButton
                size="sm"
                title={locale === 'en' ? 'Cancel' : 'বাতিল'}
                onPress={() => setOpen(false)}
                fullWidth
              />
            </View>
            <View style={styles.footerBtn}>
              <PrimaryButton
                size="sm"
                title={locale === 'en' ? 'Confirm' : 'নিশ্চিত করুন'}
                onPress={() => {
                  onChange(draft);
                  setOpen(false);
                }}
                fullWidth
              />
            </View>
          </View>
        }
      >
        <View style={styles.quickRow}>
          <FilterChip
            label={locale === 'en' ? 'Today' : 'আজ'}
            selected={draft === todayIso}
            onPress={() => setDraft(todayIso)}
          />
          <FilterChip
            label={locale === 'en' ? 'Yesterday' : 'গতকাল'}
            selected={draft === yesterdayIso}
            onPress={() => setDraft(yesterdayIso)}
          />
          <FilterChip
            label={locale === 'en' ? '-7 Days' : '৭ দিন আগে'}
            selected={draft === addDaysIso(todayIso, -7)}
            onPress={() => setDraft(addDaysIso(todayIso, -7))}
          />
        </View>

        <View style={styles.stepperRow}>
          <Pressable
            onPress={() => setDraft(addDaysIso(draft, -1))}
            hitSlop={6}
            style={styles.stepBtn}
            accessibilityRole="button"
            accessibilityLabel="Previous day"
          >
            <AppIcon name="chevronLeft" size={IconSizes.md} color={Colours.deepTeal} />
          </Pressable>
          <AppText variant="h2" weight="bold" latinOnly color={Colours.forestText}>
            {draft}
          </AppText>
          <Pressable
            onPress={() => setDraft(addDaysIso(draft, 1))}
            hitSlop={6}
            style={styles.stepBtn}
            accessibilityRole="button"
            accessibilityLabel="Next day"
          >
            <AppIcon name="chevronRight" size={IconSizes.md} color={Colours.deepTeal} />
          </Pressable>
        </View>
      </AppModal>
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: 6,
  },
  trigger: {
    minHeight: 50,
    borderWidth: 1,
    borderColor: Colours.borderStrong,
    backgroundColor: Colours.surfaceWhite,
    borderRadius: Radii.md,
    borderCurve: 'continuous',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  errorBox: {
    borderColor: Colours.error,
    backgroundColor: Colours.errorSoft,
  },
  pressed: {
    backgroundColor: Colours.softSurface,
  },
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colours.softSurface,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: Colours.surfaceWhite,
    borderWidth: 1,
    borderColor: Colours.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  footerBtn: {
    flex: 1,
  },
});
