import React, { useEffect, useState } from 'react';
import { BackHandler } from 'react-native';
import { Tabs, usePathname, useRouter } from 'expo-router';
import { BottomTabBar } from '@/components/navigation/BottomTabBar';
import { QuickRecordSheet } from '@/components/navigation/QuickRecordSheet';

export default function TabsLayout() {
  const [sheetOpen, setSheetOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();

  // Explicit Android hardware Back behavior inside tab shell:
  // 1) Close QuickRecordSheet if open
  // 2) From secondary tabs (/ponds, /reports, /profile), navigate back to Home (/) instead of jumping to auth/exiting
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (sheetOpen) {
        setSheetOpen(false);
        return true;
      }
      if (pathname === '/ponds' || pathname === '/reports' || pathname === '/profile') {
        router.replace('/(tabs)');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [sheetOpen, pathname, router]);

  return (
    <>
      <Tabs
        screenOptions={{ headerShown: false }}
        tabBar={(props) => (
          <BottomTabBar
            {...props}
            onPressQuickRecord={() => setSheetOpen(true)}
          />
        )}
      >
        <Tabs.Screen name="index" options={{ title: 'হোম' }} />
        <Tabs.Screen name="ponds" options={{ title: 'পুকুর' }} />
        <Tabs.Screen name="reports" options={{ title: 'রিপোর্ট' }} />
        <Tabs.Screen name="profile" options={{ title: 'প্রোফাইল' }} />
      </Tabs>

      <QuickRecordSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
      />
    </>
  );
}
