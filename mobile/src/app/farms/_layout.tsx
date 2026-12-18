import React from 'react';
import { Stack } from 'expo-router';
import { Colours } from '@/theme';

export default function FarmsGroupLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: Colours.bgMain },
      }}
    >
      <Stack.Screen name="form" />
      <Stack.Screen
        name="context-switcher"
        options={{ presentation: 'modal' }}
      />
    </Stack>
  );
}
