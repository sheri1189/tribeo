import * as Sentry from '@sentry/react-native';
import { env } from './env';

/** Crash reporting, off until EXPO_PUBLIC_SENTRY_DSN is set. No PII is attached. */
export function initMonitoring() {
  if (env.sentryDsn) Sentry.init({ dsn: env.sentryDsn, sendDefaultPii: false, tracesSampleRate: 0.1 });
}
export const reportError = (error: unknown) => {
  if (env.sentryDsn) Sentry.captureException(error);
};
