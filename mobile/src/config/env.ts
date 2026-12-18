export type AppEnvironment = 'development' | 'staging' | 'production';

export const Env = {
  appEnv: (process.env.EXPO_PUBLIC_APP_ENV as AppEnvironment) ?? 'development',
  apiUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1',
  defaultLocale: (process.env.EXPO_PUBLIC_DEFAULT_LOCALE as 'bn' | 'en') ?? 'bn',
  enableDemoSeed: process.env.EXPO_PUBLIC_ENABLE_DEMO_SEED !== 'false',
} as const;
