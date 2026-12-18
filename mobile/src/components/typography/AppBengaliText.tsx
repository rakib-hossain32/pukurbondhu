import React from 'react';
import { Typography } from '@/theme';
import { AppText, type AppTextProps } from './AppText';

export type AppBengaliTextProps = Omit<AppTextProps, 'latinOnly' | 'bengaliOnly'>;

/**
 * Strictly enforces Noto Sans Bengali for pure Bengali interface copy and ensures
 * generous vertical clearance so conjuncts, matra bars, and vowel signs never clip.
 */
export function AppBengaliText({
  variant = 'body',
  style,
  ...rest
}: AppBengaliTextProps) {
  const scale = Typography.scale[variant];
  const minLineHeight = Math.max(scale.lineHeight, Math.round(scale.fontSize * 1.48));

  return (
    <AppText
      bengaliOnly
      variant={variant}
      style={[{ lineHeight: minLineHeight }, style]}
      {...rest}
    />
  );
}
