import React from 'react';
import { Colours } from '@/theme';
import { AppText, type AppTextProps } from './AppText';

export interface AppLabelProps extends Omit<AppTextProps, 'variant'> {
  required?: boolean;
  compact?: boolean;
}

export function AppLabel({
  required = false,
  compact = false,
  weight = 'semibold',
  color = Colours.textSecondary,
  children,
  ...rest
}: AppLabelProps) {
  return (
    <AppText
      variant={compact ? 'caption' : 'label'}
      weight={weight}
      color={color}
      {...rest}
    >
      {children}
      {required ? (
        <AppText
          variant={compact ? 'caption' : 'label'}
          weight="bold"
          color={Colours.error}
          latinOnly
        >
          {' *'}
        </AppText>
      ) : null}
    </AppText>
  );
}
