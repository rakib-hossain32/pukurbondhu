import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useQueryClient } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { Colours, ComponentSizes, IconSizes, Radii, Spacing } from '@/theme';
import { useAppContext } from '@/hooks/use-app-context';
import {
  eraseAllLocalAccountData,
  getExternalIntegrationStatuses,
} from '@/services/integrations';
import {
  AppAlert,
  AppCard,
  AppHeading,
  AppIcon,
  AppModal,
  AppText,
  DestructiveButton,
  IconButton,
  PermissionGate,
  PrimaryButton,
  SecondaryButton,
  StatusIndicator,
  TertiaryButton,
} from '@/components';

const FAQS = [
  {
    q: 'ইন্টারনেট না থাকলে কি খামারের হিসাব ও খাদ্য এন্ট্রি করা যাবে?',
    a: 'হ্যাঁ। পুকুরবন্ধু অফলাইন-ফার্স্ট আর্কিটেকচারে তৈরি; আপনার প্রতিটি এন্ট্রি সাথে সাথে ফোনের SQLite ডেটাবেসে সংরক্ষিত হয়।',
  },
  {
    q: 'পানির পরীক্ষা ও মৃত্যুহার লগ কি চিকিৎসকের পরামর্শের বিকল্প?',
    a: 'না। পুকুরবন্ধু কেবল বিশেষজ্ঞ নির্দেশিত প্রাথমিক সীমা অনুযায়ী সতর্কতা দেখায়; রোগ নির্ণয় বা ওষুধ মাত্রার জন্য উপজেলা মৎস্য কর্মকর্তার পরামর্শ নিন।',
  },
  {
    q: 'ফিড ক্রয় ও দৈনিক খাওয়ানো কি খরচে দুইবার গণনা হয়?',
    a: 'না। খাদ্য ক্রয় ইনভেন্টরি স্টক হিসেবে জমা হয় এবং দৈনিক খাদ্য এন্ট্রির খরচই পরিচালন ব্যয়ে গণনা করা হয়।',
  },
];

export default function SupportPrivacyRoute() {
  const router = useRouter();
  const db = useSQLiteContext();
  const queryClient = useQueryClient();
  const { locale, profile, signOut } = useAppContext();

  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [supportNotice, setSupportNotice] = useState('');

  const integrations = useMemo(() => getExternalIntegrationStatuses(), []);

  const handleConfirmDeleteAccount = async () => {
    setDeleting(true);
    try {
      await eraseAllLocalAccountData(db);
      await queryClient.invalidateQueries();
      await signOut();
      setDeleteModalOpen(false);
      router.replace('/(auth)/sign-in');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <PermissionGate routeKey="settings/support-privacy">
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
            {locale === 'en' ? 'Help & Privacy' : 'সহায়তা ও গোপনীয়তা'}
          </AppHeading>
          <StatusIndicator mode="sync" onPress={() => router.push('/sync')} />
        </View>

        <ScrollView contentContainerStyle={styles.body}>
          {/* Help & Support Card */}
          <AppCard style={styles.card}>
            <AppHeading level="h3">সহায়তা ও যোগাযোগ</AppHeading>
            <AppText variant="bodySm" color={Colours.textSecondary}>
              অ্যাপ ব্যবহারে কোনো প্রশ্ন থাকলে নিচের সাধারণ প্রশ্নোত্তর দেখুন বা অফলাইন নির্দেশিকা ব্যবহার করুন। (লাইভ কল সেন্টার ও সাপোর্ট টিকিট API এখনো সংযুক্ত নয়)
            </AppText>
            {supportNotice ? <AppAlert variant="info" title="যোগাযোগের তথ্য" body={supportNotice} /> : null}
            <TertiaryButton
              appearance="soft"
              leftIcon="phone"
              title="+880 9612-000000 (নমুনা)"
              onPress={() =>
                setSupportNotice(
                  'হেল্পলাইন +880 9612-000000 (নমুনা নম্বর — সরাসরি ফোন/সাপোর্ট ব্যাকএন্ড সংযোগ এখনো যুক্ত হয়নি)।'
                )
              }
            />
          </AppCard>

          {/* FAQ Accordion */}
          <AppCard style={styles.card}>
            <AppHeading level="h3">সাধারণ প্রশ্নোত্তর (FAQ)</AppHeading>
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <Pressable
                  key={item.q}
                  onPress={() => setOpenFaq(isOpen ? null : idx)}
                  style={[styles.faqRow, idx === FAQS.length - 1 && styles.faqLast]}
                >
                  <View style={styles.faqHead}>
                    <AppText variant="bodySm" weight="bold" style={{ flex: 1 }}>
                      {item.q}
                    </AppText>
                    <View style={isOpen ? { transform: [{ rotate: '180deg' }] } : undefined}>
                      <AppIcon name="chevronDown" size={IconSizes.sm} color={Colours.deepTeal} />
                    </View>
                  </View>
                  {isOpen ? (
                    <AppText variant="caption" color={Colours.textSecondary}>
                      {item.a}
                    </AppText>
                  ) : null}
                </Pressable>
              );
            })}
          </AppCard>

          {/* Privacy Policy Summary */}
          <AppCard style={styles.card}>
            <AppHeading level="h3">গোপনীয়তা নীতি ও মালিকানা (সংক্ষেপ)</AppHeading>
            <AppText variant="bodySm" color={Colours.textSecondary}>
              আপনার খামারের হিসাব, মাছের তথ্য ও ক্রেতা তালিকা সম্পূর্ণ ব্যক্তিগত। কর্মী অ্যাকাউন্ট থেকে কখনোই মুনাফা বা বিক্রির টাকা দেখা যায় না এবং কোনো তৃতীয় পক্ষের সাথে অনুমতি ছাড়া তথ্য ভাগ করা হয় না।
            </AppText>
          </AppCard>

          {/* Transparent External Integration Readiness Status */}
          <AppCard variant="soft" style={styles.card}>
            <AppHeading level="h3">বাহ্যিক সার্ভার ও ইন্টিগ্রেশন অবস্থা</AppHeading>
            {integrations.map((g, idx) => (
              <View key={g.key} style={[styles.intRow, idx === integrations.length - 1 && styles.faqLast]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="caption" weight="bold">
                    {g.titleBn}
                  </AppText>
                  <AppText variant="micro" color={Colours.textSecondary}>
                    {g.connected ? g.localFallbackBn : g.blockerBn}
                  </AppText>
                </View>
                <StatusIndicator
                  mode="badge"
                  tone={g.connected ? 'positive' : 'neutral'}
                  label={g.connected ? 'সক্রিয়' : 'সংযুক্ত নয়'}
                />
              </View>
            ))}
          </AppCard>

          {/* Account & Data Deletion Zone matching S29 */}
          <AppCard style={styles.dangerCard}>
            <AppHeading level="h3" color={Colours.error}>
              অ্যাকাউন্ট ও সমস্ত তথ্য মুছে ফেলুন
            </AppHeading>
            <AppText variant="caption" color="#7C2B25">
              নিশ্চিত করলে এই ডিভাইসে সংরক্ষিত খামার, পুকুর, খাদ্য এবং হিসাবের সমস্ত স্থানীয় তথ্য মুছে যাবে। আগে রিপোর্ট বা ব্যাকআপ সংরক্ষণ করুন।
            </AppText>
            <DestructiveButton
              leftIcon="trash"
              title="অ্যাকাউন্ট মুছে ফেলার অনুরোধ"
              onPress={() => setDeleteModalOpen(true)}
            />
          </AppCard>
        </ScrollView>

        {/* E21 — Two-step Account Deletion Confirmation Modal */}
        <AppModal
          visible={deleteModalOpen}
          onClose={() => setDeleteModalOpen(false)}
          title="অ্যাকাউন্ট মুছে ফেলার নিশ্চিতকরণ"
          subtitle="অবস্থা E21 · স্থায়ী স্থানীয় তথ্য অপসারণ"
          footer={
            <View style={styles.modalFooter}>
              <PrimaryButton
                title="সবকিছু বুঝে নিশ্চিত করুন"
                loading={deleting}
                onPress={() => {
                  void handleConfirmDeleteAccount();
                }}
              />
              <SecondaryButton
                title="আগের স্ক্রিনে ফিরুন"
                onPress={() => setDeleteModalOpen(false)}
              />
            </View>
          }
        >
          <View style={styles.e21Center}>
            <View style={styles.e21Ring}>
              <AppIcon name="alert" size={28} color={Colours.error} />
            </View>
            <AppHeading level="h3" color={Colours.error}>
              স্থায়ীভাবে সমস্ত স্থানীয় তথ্য মুছবেন?
            </AppHeading>
            <AppText variant="bodySm" color={Colours.textSecondary} style={{ textAlign: 'center' }}>
              নিশ্চিত করলে এই ডিভাইসের সমস্ত পুকুর, চাষ চক্র ও হিসাব মুছে গিয়ে নতুন অবস্থায় ফিরে যাবে। (দূরবর্তী ক্লাউড সার্ভার মুছে ফেলা অনলাইন Auth API যুক্ত হলে কার্যকর হবে।)
            </AppText>
            {profile.canSeeFinance ? (
              <TertiaryButton
                appearance="soft"
                leftIcon="download"
                title="প্রথমে ব্যাকআপ স্ক্রিনে যান"
                onPress={() => {
                  setDeleteModalOpen(false);
                  router.push('/settings/backup-subscription');
                }}
              />
            ) : null}
          </View>
        </AppModal>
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
  card: {
    gap: Spacing.sm,
  },
  faqRow: {
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colours.border,
    gap: 6,
  },
  faqHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  faqLast: {
    borderBottomWidth: 0,
    paddingBottom: 0,
  },
  intRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: Colours.border,
  },
  dangerCard: {
    borderColor: '#E5B4AE',
    backgroundColor: Colours.errorSoft,
    gap: Spacing.sm,
  },
  modalFooter: {
    gap: Spacing.sm,
  },
  e21Center: {
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  e21Ring: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colours.errorSoft,
    borderWidth: 1.5,
    borderColor: '#E5B4AE',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
