import React from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Colours, Shadows } from '@/theme';
import { AppText } from '@/components/typography';

export interface AppTabItem<T extends string = string> {
  id: T;
  label: string;
}

export interface AppTabsProps<T extends string = string> {
  tabs: readonly AppTabItem<T>[];
  activeTab: T;
  onChange: (tabId: T) => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function AppTabs<T extends string = string>({
  tabs,
  activeTab,
  onChange,
  style,
  testID,
}: AppTabsProps<T>) {
  return (
    <View testID={testID} accessibilityRole="tablist" style={[styles.container, style]}>
      {tabs.map((tab) => {
        const selected = tab.id === activeTab;
        return (
          <Pressable
            key={tab.id}
            onPress={() => onChange(tab.id)}
            hitSlop={{ top: 5, bottom: 5 }}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={tab.label}
            style={({ pressed }) => [
              styles.tab,
              selected && [styles.tabActive, Shadows.subtle],
              pressed && !selected && { opacity: 0.78 },
            ]}
          >
            <AppText
              variant="label"
              weight="semibold"
              color={selected ? Colours.forestText : Colours.textSecondary}
              numberOfLines={1}
            >
              {tab.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    backgroundColor: Colours.surfaceSubtle,
    padding: 4,
    borderRadius: 12,
    borderCurve: 'continuous',
    gap: 4,
  },
  tab: {
    flex: 1,
    minHeight: 38,
    borderRadius: 9,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  tabActive: {
    backgroundColor: Colours.surfaceWhite,
  },
});
