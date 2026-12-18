import React from 'react';
import { AppButton, type AppButtonProps } from './AppButton';

export type PrimaryButtonProps = Omit<AppButtonProps, 'variant'>;

export function PrimaryButton(props: PrimaryButtonProps) {
  return <AppButton variant="primary" {...props} />;
}
