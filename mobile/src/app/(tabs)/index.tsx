import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Colours, ComponentSizes } from '@/theme';
import { useSessionStore } from '@/services/session-store';
import {
  AccountantHomeDashboard,
  ManagerHomeDashboard,
  OwnerHomeDashboard,
  WorkerHomeDashboard,
} from '@/features/home';

export default function HomeTabRoute() {
  const role = useSessionStore((s) => s.role);
  const isLightCanopy = role === 'worker' || role === 'accountant';

  return (
    <SafeAreaView
      style={[
        styles.root,
        role === 'worker'
          ? { backgroundColor: Colours.paleGreen }
          : role === 'accountant'
          ? { backgroundColor: Colours.bgMain }
          : { backgroundColor: Colours.forestText },
      ]}
      edges={['top']}
    >
      <StatusBar style={isLightCanopy ? 'dark' : 'light'} />
      <ScrollView
        style={styles.scrollBg}
        contentContainerStyle={styles.scrollContent}
      >
        {role === 'owner' && <OwnerHomeDashboard />}
        {role === 'manager' && <ManagerHomeDashboard />}
        {role === 'worker' && <WorkerHomeDashboard />}
        {role === 'accountant' && <AccountantHomeDashboard />}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scrollBg: {
    flex: 1,
    backgroundColor: Colours.bgMain,
  },
  scrollContent: {
    paddingBottom:
      ComponentSizes.bottomNavHeight + ComponentSizes.bottomScrollClearance,
  },
});
