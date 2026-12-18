import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Colours, ComponentSizes, FontFamilies, Radii, Spacing } from '@/theme';
import { useAppContext } from '@/hooks/use-app-context';
import {
  AppCard,
  AppHeading,
  AppIcon,
  AppInput,
  AppLabel,
  AppText,
  FilterChip,
  FilterChipRow,
  IconButton,
  PrimaryButton,
  SecondaryButton,
  TertiaryButton,
} from '@/components';
import type { UserRole } from '@/types/domain';

const ROLES: { id: UserRole; bn: string; en: string }[] = [
  { id: 'owner', bn: 'মালিক', en: 'Owner' },
  { id: 'manager', bn: 'ম্যানেজার', en: 'Manager' },
  { id: 'worker', bn: 'কর্মী', en: 'Worker' },
  { id: 'accountant', bn: 'হিসাবরক্ষক', en: 'Accountant' },
];

export default function SignInRoute() {
  const router = useRouter();
  const { locale, role, completeSignIn } = useAppContext();

  const [selectedRole, setSelectedRole] = useState<UserRole>(role);
  const [phone, setPhone] = useState('01712345678');
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [resendSec, setResendSec] = useState(45);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!otpSent || resendSec <= 0) return;
    const timer = setTimeout(() => setResendSec((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(timer);
  }, [otpSent, resendSec]);

  const validatePhone = (raw: string): boolean => {
    const clean = raw.replace(/\s|-/g, '');
    return /^01[3-9]\d{8}$/.test(clean);
  };

  const handleOtpAction = async () => {
    setErrorMsg('');
    if (!otpSent) {
      if (!validatePhone(phone)) {
        setErrorMsg(
          locale === 'en'
            ? 'Enter a valid 11-digit Bangladesh mobile number (e.g. 01712345678).'
            : 'সঠিক ১১ সংখ্যার বাংলাদেশি মোবাইল নম্বর লিখুন (যেমন: 01712345678)।'
        );
        return;
      }
      setOtpSent(true);
      setResendSec(45);
      return;
    }

    if (!/^\d{6}$/.test(otp.trim())) {
      setErrorMsg(
        locale === 'en'
          ? 'Enter the 6-digit verification code (e.g. 123456).'
          : '৬ সংখ্যার ওটিপি কোড লিখুন (নমুনা: ১২৩৪৫৬)।'
      );
      return;
    }

    await completeSignIn({ isLocalMode: false, role: selectedRole });
    router.replace('/(tabs)');
  };

  const handlePreviewError = () => {
    setErrorMsg(
      otpSent
        ? locale === 'en'
          ? 'OTP code mismatch or expired. Please try again.'
          : 'ওটিপি কোডটি সঠিক নয় বা মেয়াদ শেষ হয়েছে।'
        : locale === 'en'
        ? 'Invalid Bangladesh mobile number format (must start with 01).'
        : 'সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন (01 দিয়ে শুরু)।'
    );
  };

  const handleLocalMode = async () => {
    await completeSignIn({ isLocalMode: true, role: selectedRole });
    router.replace('/(tabs)');
  };

  const otpDigits = Array.from({ length: 6 }, (_, i) => otp[i] ?? '');

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <View style={styles.topbar}>
        <IconButton
          icon="chevronLeft"
          variant="ghost"
          accessibilityLabel={locale === 'en' ? 'Go back' : 'পিছনে যান'}
          onPress={() => router.back()}
        />
        <AppHeading level="h2" style={styles.topbarTitle}>
          {locale === 'en' ? 'Account & Local Mode' : 'অ্যাকাউন্ট ও লোকাল মোড'}
        </AppHeading>
      </View>

      <ScrollView
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.heroIntro}>
          <AppHeading level="h1">
            {locale === 'en'
              ? 'Connect with Mobile Number'
              : 'মোবাইল নম্বর দিয়ে যুক্ত হোন'}
          </AppHeading>
          <AppText variant="bodySm" color={Colours.textSecondary}>
            {locale === 'en'
              ? 'Verify OTP for cloud backup & team coordination — or start directly in offline Local Mode.'
              : 'ক্লাউড ব্যাকআপ ও কর্মী ব্যবস্থাপনার জন্য ওটিপি যাচাই করুন—অথবা সরাসরি লোকাল মোডে শুরু করুন।'}
          </AppText>
        </View>

        <AppCard>
          {/* Phone Header Row with +880 Badge */}
          <View style={styles.phoneHeaderRow}>
            <AppLabel required>
              {locale === 'en' ? 'Mobile Number' : 'মোবাইল নম্বর'}
            </AppLabel>
            <AppText
              variant="label"
              weight="bold"
              latinOnly
              color={Colours.textSecondary}
            >
              +880
            </AppText>
          </View>

          <AppInput
            latinOnly
            keyboardType="phone-pad"
            value={phone}
            onChangeText={(val) => {
              setPhone(val);
              if (errorMsg) setErrorMsg('');
            }}
            placeholder="01712345678"
            editable={!otpSent}
            helperText={
              !otpSent
                ? locale === 'en'
                  ? 'A 6-digit verification code (OTP) will be sent.'
                  : 'একটি ৬ সংখ্যার যাচাইকরণ কোড (OTP) পাঠানো হবে।'
                : undefined
            }
            errorText={!otpSent && errorMsg ? errorMsg : undefined}
          />

          {otpSent ? (
            <View style={styles.otpSection}>
              <View style={styles.phoneHeaderRow}>
                <AppLabel required>
                  {locale === 'en' ? '6-Digit OTP Code' : '৬ সংখ্যার ওটিপি কোড'}
                </AppLabel>
                <TertiaryButton
                  appearance="link"
                  size="sm"
                  title={locale === 'en' ? 'Change Number' : 'নম্বর বদলান'}
                  onPress={() => {
                    setOtpSent(false);
                    setOtp('');
                    setErrorMsg('');
                  }}
                />
              </View>

              {/* Visual 6-box OTP display backed by single hidden/direct numeric input */}
              <View style={styles.otpBoxRow}>
                {otpDigits.map((d, idx) => (
                  <View
                    key={idx}
                    style={[
                      styles.otpCell,
                      Boolean(d) && styles.otpCellFilled,
                      idx === otp.length && styles.otpCellActive,
                    ]}
                  >
                    <AppText variant="h2" weight="bold" latinOnly color={Colours.forestText}>
                      {d || '·'}
                    </AppText>
                  </View>
                ))}
              </View>

              <TextInput
                value={otp}
                onChangeText={(val) => {
                  const cleaned = val.replace(/\D/g, '').slice(0, 6);
                  setOtp(cleaned);
                  if (errorMsg) setErrorMsg('');
                }}
                keyboardType="number-pad"
                maxLength={6}
                placeholder="123456"
                placeholderTextColor={Colours.textMuted}
                style={styles.otpInputField}
                accessibilityLabel="6-digit OTP input"
              />

              {errorMsg ? (
                <AppText variant="caption" weight="semibold" color={Colours.error}>
                  {errorMsg}
                </AppText>
              ) : null}

              <View style={styles.resendRow}>
                <AppText variant="caption" color={Colours.textSecondary} latinOnly>
                  {resendSec > 0
                    ? locale === 'en'
                      ? `Resend available in 0:${String(resendSec).padStart(2, '0')}`
                      : `পুনরায় পাঠাতে পারবেন 0:${String(resendSec).padStart(2, '0')}`
                    : locale === 'en'
                    ? 'Did not receive code?'
                    : 'কোড পাননি?'}
                </AppText>
                {resendSec === 0 ? (
                  <TertiaryButton
                    appearance="link"
                    size="sm"
                    title={locale === 'en' ? 'Resend OTP' : 'পুনরায় ওটিপি পাঠান'}
                    onPress={() => setResendSec(45)}
                  />
                ) : null}
              </View>
            </View>
          ) : null}

          <PrimaryButton
            title={
              otpSent
                ? locale === 'en'
                  ? 'Verify OTP & Enter App'
                  : 'যাচাই করে প্রবেশ করুন'
                : locale === 'en'
                ? 'Send OTP Code'
                : 'ওটিপি কোড পাঠান'
            }
            onPress={() => {
              void handleOtpAction();
            }}
          />

          <View style={styles.errorPreviewWrap}>
            <TertiaryButton
              appearance="link"
              size="sm"
              title={locale === 'en' ? 'Preview Error State' : 'ত্রুটি অবস্থা দেখুন'}
              onPress={handlePreviewError}
            />
          </View>
        </AppCard>

        {/* Role Selector Strip */}
        <AppCard>
          <AppLabel>
            {locale === 'en'
              ? 'Demo Role Profile (Optional)'
              : 'খামারের ভূমিকা (ডেমো প্রোফাইল)'}
          </AppLabel>
          <FilterChipRow>
            {ROLES.map((r) => (
              <FilterChip
                key={r.id}
                label={locale === 'en' ? r.en : r.bn}
                selected={selectedRole === r.id}
                onPress={() => setSelectedRole(r.id)}
              />
            ))}
          </FilterChipRow>
        </AppCard>

        {/* Local Mode Card */}
        <AppCard variant="soft">
          <View style={styles.localTitleRow}>
            <AppIcon name="shield" size={20} color={Colours.deepTeal} />
            <AppHeading level="h3">
              {locale === 'en'
                ? 'Usable Without Account'
                : 'অ্যাকাউন্ট ছাড়াই ব্যবহারযোগ্য'}
            </AppHeading>
          </View>
          <AppText variant="caption" color={Colours.textSecondary}>
            {locale === 'en'
              ? 'In Local Mode all pond logs and accounts stay protected on your phone. Connect to cloud anytime later.'
              : 'লোকাল মোডে আপনার সব হিসাব ও পুকুরের তথ্য ফোনেই সুরক্ষিত থাকবে। পরে যেকোনো সময় ক্লাউডে যুক্ত হতে পারবেন।'}
          </AppText>
          <SecondaryButton
            title={
              locale === 'en' ? 'Start in Local Mode' : 'লোকাল মোডে চালু করুন'
            }
            onPress={() => {
              void handleLocalMode();
            }}
          />
        </AppCard>
      </ScrollView>
    </SafeAreaView>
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
  },
  body: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  heroIntro: {
    gap: Spacing.xs,
    paddingVertical: Spacing.xs,
  },
  phoneHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  otpSection: {
    gap: Spacing.sm,
  },
  otpBoxRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
    justifyContent: 'space-between',
  },
  otpCell: {
    flex: 1,
    height: 48,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colours.border,
    backgroundColor: Colours.softSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpCellFilled: {
    borderColor: Colours.deepTeal,
    backgroundColor: Colours.paleGreen,
  },
  otpCellActive: {
    borderColor: Colours.deepTeal,
    borderWidth: 1.5,
  },
  otpInputField: {
    minHeight: 46,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colours.borderStrong,
    backgroundColor: Colours.surfaceWhite,
    paddingHorizontal: Spacing.md,
    fontFamily: FontFamilies.latin['600'],
    fontSize: 16,
    letterSpacing: 4,
    color: Colours.textPrimary,
    minWidth: 0,
  },
  resendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  errorPreviewWrap: {
    alignItems: 'flex-end',
  },
  localTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
});
