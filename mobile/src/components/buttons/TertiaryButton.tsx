import React from 'react';
import { AppButton, type AppButtonProps } from './AppButton';

export interface TertiaryButtonProps extends Omit<AppButtonProps, 'variant'> {
  appearance?: 'soft' | 'link';
}

export function TertiaryButton({
  appearance = 'soft',
  ...rest
}: TertiaryButtonProps) {
  return (
    <AppButton
      variant={appearance === 'link' ? 'link' : 'tertiary'}
      {...rest}
    />
  );
}
