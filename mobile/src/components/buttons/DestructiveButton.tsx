import React from 'react';
import { AppButton, type AppButtonProps } from './AppButton';

export type DestructiveButtonProps = Omit<AppButtonProps, 'variant'>;

export function DestructiveButton(props: DestructiveButtonProps) {
  return <AppButton variant="destructive" {...props} />;
}
