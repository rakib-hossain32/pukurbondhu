import React from 'react';
import { AppButton, type AppButtonProps } from './AppButton';

export type SecondaryButtonProps = Omit<AppButtonProps, 'variant'>;

export function SecondaryButton(props: SecondaryButtonProps) {
  return <AppButton variant="secondary" {...props} />;
}
