import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { Colours, ComponentSizes, Radii, SemanticColours, Spacing } from '@/theme';
import { useAppContext } from '@/hooks/use-app-context';
import {
  listNotificationsByFarm,
  markAllNotificationsRead,
  markNotificationRead,
  toggleNotificationReadState,
} from '@/repositories/operations-repository';
import { getExternalIntegrationStatuses } from '@/services/integrations';
import { evaluateRouteAccess, type ProtectedRouteKey } from '@/features/permissions/route-guards';
import { formatNum } from '@/utils/formatters';
import type { Notification } from '@/types/domain';
import {
  AppAlert,
  AppHeading,
  AppText,
  EmptyState,
  FilterChip,
  FilterChipRow,
  IconButton,
  LoadingState,
  PermissionGate,
  StatusIndicator,
  TertiaryButton,
} from '@/components';

type NotificationFilter = 'all' | 'unread';

export default function NotificationsRoute() {
  const router = useRouter();
  const db = useSQLiteContext();
  const queryClient = useQueryClient();
  const { role, locale, selectedFarmId } = useAppContext();

  const [filter, setFilter] = useState<NotificationFilter>('all');

  const { data: notifications = [], isLoading } = useQuery({
    queryKey: ['notifications', selectedFarmId, role],
    queryFn: () => listNotificationsByFarm(db, selectedFarmId, role),
  });

  const pushGateway = useMemo(
    () => getExternalIntegrationStatuses().find((g) => g.key === 'push_notifications'),
    []
  );

  const unreadCount = notifications.filter((n) => !n.read).length;
  const visible = useMemo(
    () => (filter === 'unread' ? notifications.filter((n) => !n.read) : notifications),
    [notifications, filter]
  );

  const handleTapNotification = async (ntf: Notification) => {
    if (!ntf.read) {
      await markNotificationRead(db, ntf.id);
      await queryClient.invalidateQueries({ queryKey: ['notifications'] });
    }
    if (ntf.deepLinkScreen) {
      const stripped = ntf.deepLinkScreen.replace(/^\//, '') as ProtectedRouteKey;
      const access = evaluateRouteAccess({ routeKey: stripped, role });
      if (access.allowed) {
        router.push(ntf.deepLinkScreen as never);
      }
    }
  };

  const handleToggleRead = async (ntf: Notification) => {
    await toggleNotificationReadState(db, ntf.id, !ntf.read);
    await queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const handleMarkAllRead = async () => {
    await markAllNotificationsRead(db, selectedFarmId, role);
    await queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  return (
    <PermissionGate routeKey="notifications">
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <StatusBar style="dark" />
        <View style={styles.topbar}>
          <IconButton
            icon="chevronLeft"
            variant="ghost"
            accessibilityLabel={locale === 'en' ? 'Back' : 'পিছনে যান'}
            onPress={() => router.back()}
          />
          <AppHeading level="h2" numberOfLines={1} style={styles.topbarTitle}>
            {locale === 'en' ? 'Notification Center' : 'বিজ্ঞপ্তি কেন্দ্র'}
          </AppHeading>
          <StatusIndicator mode="sync" onPress={() => router.push('/sync')} />
        </View>

        {isLoading ? (
          <LoadingState message="বিজ্ঞপ্তি লোড হচ্ছে..." />
        ) : (
          <ScrollView contentContainerStyle={styles.body}>
            <View style={styles.filterHeaderRow}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <FilterChipRow>
                  <FilterChip
                    label={`সকল (${formatNum(locale, notifications.length)})`}
                    selected={filter === 'all'}
                    onPress={() => setFilter('all')}
                  />
                  <FilterChip
                    label={`অপঠিত (${formatNum(locale, unreadCount)})`}
                    selected={filter === 'unread'}
                    onPress={() => setFilter('unread')}
                  />
                </FilterChipRow>
              </View>
              {unreadCount > 0 ? (
                <TertiaryButton
                  appearance="link"
                  size="sm"
                  title="সব পঠিত"
                  onPress={() => {
                    void handleMarkAllRead();
                  }}
                />
              ) : null}
            </View>

            {pushGateway && !pushGateway.connected ? (
              <AppAlert
                variant="info"
                icon="bell"
                title="অ্যাপ-অভ্যন্তরীণ বিজ্ঞপ্তি সক্রিয়"
                body={pushGateway.localFallbackBn + ' (' + pushGateway.blockerBn + ')'}
              />
            ) : null}

            {visible.length === 0 ? (
              <EmptyState
                artwork="offline"
                title={filter === 'unread' ? 'সব বিজ্ঞপ্তি পঠিত হয়েছে' : 'কোনো বিজ্ঞপ্তি নেই'}
                description="কম খাদ্য মজুদ, পানির অক্সিজেন সতর্কতা বা অনুমোদনের তথ্য এখানে প্রদর্শিত হবে।"
              />
            ) : (
              visible.map((n) => {
                const isWarning = n.tone === 'warning';
                const isDanger = n.tone === 'danger';
                const borderLeftColor = isDanger
                  ? Colours.error
                  : isWarning
                  ? Colours.warmAccent
                  : Colours.deepTeal;
                const bg = isDanger
                  ? Colours.errorSoft
                  : isWarning
                  ? SemanticColours.warningSurface
                  : Colours.surfaceWhite;

                return (
                  <Pressable
                    key={n.id}
                    onPress={() => {
                      void handleTapNotification(n);
                    }}
                    style={[
                      styles.alertRow,
                      {
                        borderLeftColor,
                        backgroundColor: bg,
                        opacity: n.read ? 0.78 : 1,
                      },
                    ]}
                  >
                    <View style={styles.rowHeader}>
                      <View style={styles.titleRow}>
                        {!n.read ? <View style={styles.unreadDot} /> : null}
                        <AppText variant="bodySm" weight="bold" style={{ flex: 1 }}>
                          {n.titleBn}
                        </AppText>
                      </View>
                      <StatusIndicator
                        mode="badge"
                        tone={n.read ? 'neutral' : 'positive'}
                        label={n.read ? 'পঠিত' : 'নতুন'}
                      />
                    </View>
                    <AppText variant="caption" color={Colours.textSecondary}>
                      {n.bodyBn}
                    </AppText>
                    <View style={styles.footerRow}>
                      <AppText variant="micro" color={Colours.textMuted}>
                        {formatNum(locale, n.createdAt.slice(0, 10))}
                      </AppText>
                      <TertiaryButton
                        appearance="link"
                        size="sm"
                        title={n.read ? 'অপঠিত চিহ্নিত করুন' : 'পঠিত চিহ্নিত করুন'}
                        onPress={() => {
                          void handleToggleRead(n);
                        }}
                      />
                    </View>
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        )}
      </SafeAreaView>
    </PermissionGate>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colours.bgMain,
  },
  topbar: {
    minHeight: ComponentSizes.topBarMinHeight,
    backgroundColor: Colours.surfaceWhite,
    borderBottomWidth: 1,
    borderBottomColor: Colours.border,
    paddingHorizontal: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  topbarTitle: {
    flex: 1,
    minWidth: 0,
  },
  body: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  filterHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  alertRow: {
    borderRadius: Radii.lg,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: Colours.border,
    borderLeftWidth: 4,
    padding: Spacing.md,
    gap: 6,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  titleRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colours.deepTeal,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
});
