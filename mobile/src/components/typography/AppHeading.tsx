import React from 'react';
import { AppText, type AppTextProps } from './AppText';

export type HeadingLevel = 'heroDisplay' | 'display' | 'h1' | 'h2' | 'h3';

export interface AppHeadingProps extends Omit<AppTextProps, 'variant'> {
  level?: HeadingLevel;
}

export function AppHeading({
  level = 'h2',
  weight = 'bold',
  ...rest
}: AppHeadingProps) {
  return (
    <AppText
      accessibilityRole="header"
      variant={level}
      weight={weight}
      {...rest}
    />
  );
}
