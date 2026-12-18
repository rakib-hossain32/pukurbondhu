import React from 'react';
import { Slot } from 'expo-router';
import { PermissionGate } from '@/components/feedback/PermissionGate';

export default function CyclesGroupLayout() {
  return (
    <PermissionGate routeKey="cycles/setup">
      <Slot />
    </PermissionGate>
  );
}
