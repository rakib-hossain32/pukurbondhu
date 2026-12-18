import React, { useEffect } from 'react';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import { QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useFonts } from 'expo-font';

import { Colors, FontAssets } from '@/theme';
import { queryClient } from '@/services/query-client';
import { initializeDatabase } from '@/database/client';
import { useSessionStore } from '@/services/session-store';
import { loadPersistedSession } from '@/features/auth/session-persistence';
import { resetStaleInFlightOperations, computeSyncStatusSnapshot } from '@/sync/outbox-engine';
import { AppErrorBoundary } from '@/components/feedback/AppErrorBoundary';
import { LoadingScreen } from '@/components/common/LoadingScreen';

void SplashScreen.preventAutoHideAsync();

const PukurLightTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: Colors.deepTeal,
    background: Colors.bgMain,
    card: Colors.surfaceWhite,
    text: Colors.textPrimary,
    border: Colors.border,
    notification: Colors.warmAccent,
  },
};

function SessionBootstrap({ children }: { children: React.ReactNode }) {
  const db = useSQLiteContext();
  const hydrateFromSqlite = useSessionStore((s) => s.hydrateFromSqlite);
  const setSyncState = useSessionStore((s) => s.setSyncState);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await resetStaleInFlightOperations(db);
        const session = await loadPersistedSession(db);
        if (active && session) {
          hydrateFromSqlite(session);
        }
        const snap = await computeSyncStatusSnapshot(db, { isOnline: true });
        if (active) {
          setSyncState(snap.state);
        }
      } catch {
        // Resilient cold start even if optional sync metadata isn't ready yet
      }
    })();
    return () => {
      active = false;
    };
  }, [db, hydrateFromSqlite, setSyncState]);

  return <>{children}</>;
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(FontAssets);

  useEffect(() => {
    if (fontsLoaded || fontError) {
      void SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return (
      <SafeAreaProvider>
        <LoadingScreen messageBn="ফন্ট ও ফাউন্ডেশন চালু হচ্ছে..." />
      </SafeAreaProvider>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AppErrorBoundary>
          <QueryClientProvider client={queryClient}>
            <SQLiteProvider
              databaseName="pukurbondhu.db"
              onInit={initializeDatabase}
              useSuspense={false}
            >
              <SessionBootstrap>
                <ThemeProvider value={PukurLightTheme}>
                  <StatusBar style="dark" />
                  <Stack
                    screenOptions={{
                      headerShown: false,
                      contentStyle: { backgroundColor: Colors.bgMain },
                    }}
                  >
                    <Stack.Screen name="index" />
                    <Stack.Screen name="(auth)" />
                    <Stack.Screen name="(tabs)" />
                    <Stack.Screen name="farms" />
                    <Stack.Screen name="ponds/[pondId]" />
                    <Stack.Screen name="ponds/form" />
                    <Stack.Screen name="ponds/stocking" />
                    <Stack.Screen name="cycles" />
                    <Stack.Screen name="operations/feeding" />
                    <Stack.Screen name="operations/inventory" />
                    <Stack.Screen name="operations/water-quality" />
                    <Stack.Screen name="operations/mortality" />
                    <Stack.Screen name="operations/growth" />
                    <Stack.Screen name="finance" />
                    <Stack.Screen name="team/members" />
                    <Stack.Screen name="team/invite" />
                    <Stack.Screen name="team/roles" />
                    <Stack.Screen name="team/tasks" />
                    <Stack.Screen name="team/approvals" />
                    <Stack.Screen name="activity" />
                    <Stack.Screen name="notifications" />
                    <Stack.Screen name="sync" />
                    <Stack.Screen name="settings/preferences" />
                    <Stack.Screen name="settings/backup-subscription" />
                    <Stack.Screen name="settings/support-privacy" />
                    <Stack.Screen name="settings/components-preview" />
                  </Stack>
                </ThemeProvider>
              </SessionBootstrap>
            </SQLiteProvider>
          </QueryClientProvider>
        </AppErrorBoundary>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
