import React, { useEffect } from 'react';
import { Redirect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useSessionStore } from '@/services/session-store';
import { loadPersistedSession } from '@/features/auth/session-persistence';
import { LoadingScreen } from '@/components/common/LoadingScreen';

export default function EntryIndex() {
  const db = useSQLiteContext();
  const hydrated = useSessionStore((s) => s.hydrated);
  const hasCompletedOnboarding = useSessionStore((s) => s.hasCompletedOnboarding);
  const isAuthenticated = useSessionStore((s) => s.isAuthenticated);
  const hydrateFromSqlite = useSessionStore((s) => s.hydrateFromSqlite);

  useEffect(() => {
    let active = true;
    if (!hydrated) {
      loadPersistedSession(db)
        .then((record) => {
          if (active && record) {
            hydrateFromSqlite(record);
          }
        })
        .catch(() => {
          // Safe default session fallback already set in Zustand
        });
    }
    return () => {
      active = false;
    };
  }, [db, hydrated, hydrateFromSqlite]);

  if (!hydrated) {
    return <LoadingScreen messageBn="সেশন ও খামার কনটেক্সট লোড হচ্ছে..." />;
  }

  if (hasCompletedOnboarding || isAuthenticated) {
    return <Redirect href="/(tabs)" />;
  }

  return <Redirect href="/(auth)/splash" />;
}
