import React from 'react';
import { Slot } from 'expo-router';
import { PermissionGate } from '@/components/feedback/PermissionGate';

export default function FinanceGroupLayout() {
  return (
    <PermissionGate routeKey="finance/expenses">
      <Slot />
    </PermissionGate>
  );
}
