import React from 'react';
import { View } from 'react-native';
import { t } from '@/i18n';
import { Banner, useIsOffline } from './ui/Banner';
import { EmptyState, type EmptyStateProps } from './ui/EmptyState';
import { SkeletonList } from './ui/Skeleton';

export type StateViewProps = {
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  /** True when there is no data to show. */
  empty?: boolean;
  emptyProps?: Omit<EmptyStateProps, 'tone'>;
  skeletonCount?: number;
  /** Skeleton placeholder override. */
  skeleton?: React.ReactNode;
  children: React.ReactNode;
};

/**
 * Standard loading / error / offline / empty handling used by every data screen (Section 0.1 #9).
 * Offline + cached data shows the content with a banner; offline with nothing cached shows the offline state.
 */
export function StateView({ loading, error, onRetry, empty, emptyProps, skeletonCount = 3, skeleton, children }: StateViewProps) {
  const offline = useIsOffline();
  if (loading) return <View testID="state-loading">{skeleton ?? <SkeletonList count={skeletonCount} />}</View>;
  if (error && offline) {
    return <EmptyState icon="offline" tone="offline" title={t('state.offlineTitle')} message={t('state.offlineBody')} actionLabel={t('common.retry')} onAction={onRetry} testID="state-offline" />;
  }
  if (error) {
    return <EmptyState icon="error" tone="error" title={t('common.errorTitle')} message={t('common.genericError')} actionLabel={t('common.retry')} onAction={onRetry} testID="state-error" />;
  }
  if (empty && emptyProps) return <EmptyState {...emptyProps} testID="state-empty" />;
  return (
    <View style={{ gap: 16 }}>
      {offline ? <Banner tone="offline" message={t('common.offline')} testID="offline-banner" /> : null}
      {children}
    </View>
  );
}
