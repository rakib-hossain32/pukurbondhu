import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Radii, Spacing } from '@/theme';
import { AppText } from '@/components/common/AppText';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class AppErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'অপ্রত্যাশিত ত্রুটি ঘটেছে।',
    };
  }

  componentDidCatch(_error: Error, _errorInfo: ErrorInfo) {
    // Telemetry hook (PII-scrubbed) to be connected during telemetry phase
  }

  private handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <SafeAreaView style={styles.root}>
          <View style={styles.card}>
            <AppText variant="h2" weight="bold" color={Colors.error}>
              অ্যাপ লোড করতে সমস্যা হয়েছে
            </AppText>
            <AppText variant="bodySm" color={Colors.textSecondary}>
              আপনার ফোনে সংরক্ষিত তথ্য নিরাপদ আছে। পুনরায় চেষ্টা করুন।
            </AppText>
            <AppText variant="caption" latinOnly color={Colors.textMuted}>
              {this.state.errorMessage}
            </AppText>
            <Pressable
              onPress={this.handleRetry}
              style={({ pressed }) => [styles.retryBtn, pressed && styles.pressed]}
              accessibilityRole="button"
            >
              <AppText variant="label" weight="semibold" color="#FFFFFF">
                আবার চেষ্টা করুন
              </AppText>
            </Pressable>
          </View>
        </SafeAreaView>
      );
    }

    return this.props.children;
  }
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.bgMain,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  card: {
    width: '100%',
    backgroundColor: Colors.surfaceWhite,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.errorSoft,
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  retryBtn: {
    minHeight: Spacing.touchMin,
    borderRadius: Radii.button,
    backgroundColor: Colors.deepTeal,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.sm,
  },
  pressed: {
    backgroundColor: Colors.deepTealPressed,
  },
});
