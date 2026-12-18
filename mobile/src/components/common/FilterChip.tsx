import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Colours, ComponentSizes, Radii, Spacing } from '@/theme';
import { AppText } from '@/components/typography';
import { AppIcon, type AppIconName } from '@/components/common/AppIcon';

export interface FilterChipProps {
  label: string;
  count?: number | string;
  selected?: boolean;
  onPress?: () => void;
  icon?: AppIconName;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function FilterChip({
  label,
  count,
  selected = false,
  onPress,
  icon,
  disabled = false,
  style,
  testID,
}: FilterChipProps) {
  const fullLabel = count !== undefined ? `${label} (${count})` : label;

  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      hitSlop={{ top: 5, bottom: 5 }}
      android_ripple={{ color: 'rgba(11, 102, 87, 0.1)' }}
      accessibilityRole="tab"
      accessibilityState={{ selected, disabled }}
      accessibilityLabel={fullLabel}
      testID={testID}
      style={({ pressed }) => [
        styles.chip,
        selected && styles.chipSelected,
        pressed && !disabled && styles.chipPressed,
        disabled && styles.disabled,
        style,
      ]}
    >
      {icon ? (
        <AppIcon
          name={icon}
          size={14}
          color={selected ? Colours.deepTeal : Colours.textBody}
        />
      ) : null}
      <AppText
        variant="caption"
        weight="semibold"
        color={selected ? Colours.deepTeal : Colours.textBody}
        numberOfLines={1}
      >
        {fullLabel}
      </AppText>
    </Pressable>
  );
}

export interface FilterChipRowProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function FilterChipRow({ children, style }: FilterChipRowProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[styles.row, style]}
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 2,
    paddingRight: Spacing.md,
  },
  chip: {
    minHeight: ComponentSizes.chipHeight,
    paddingHorizontal: 13,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colours.border,
    backgroundColor: Colours.surfaceWhite,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  chipSelected: {
    backgroundColor: Colours.paleGreen,
    borderColor: Colours.deepTeal,
  },
  chipPressed: {
    backgroundColor: Colours.softSurface,
  },
  disabled: {
    opacity: 0.45,
  },
});
