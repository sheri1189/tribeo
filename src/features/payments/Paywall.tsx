import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { Badge } from '@/components/ui/Badge';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListItem } from '@/components/ui/ListItem';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { StateView } from '@/components/StateView';
import { useMyCircles } from '@/features/pool/usePool';
import { useEntitlements, usePricing, usePurchase } from './api';
import { formatPrice, type Product } from './provider';
import { t } from '@/i18n';
import { useTrackOnce } from '@/lib/analytics';
import { spacing } from '@/theme/spacing';

const PERKS: Record<Product, string[]> = { season_pass: ['concierge', 'host', 'cafes', 'safety'], plus_monthly: ['priority', 'seasons'] };

export function Paywall() {
  const router = useRouter();
  const circles = useMyCircles();
  const circle = circles.data?.find((c) => ['active', 'paused'].includes(c.my_status));
  const ent = useEntitlements(circle?.id);
  const prices = usePricing();
  const purchase = usePurchase();
  useTrackOnce('season_paywall_viewed', true);

  const owned = (p: Product) => (p === 'season_pass' ? !!ent.data?.season_pass : !!ent.data?.plus);
  const buy = (product: Product) =>
    purchase.mutate(
      { product, seasonId: ent.data?.season_id ?? undefined, mock: !!ent.data?.mock },
      { onSuccess: () => toast.success(t('pay.success')), onError: () => toast.error(t('pay.unavailable')) },
    );
  const restore = () => void ent.refetch().then(() => toast.info(t('pay.restored')));

  return (
    <AuthLayout title={t('pay.title')} onBack={() => router.back()} testID="screen-paywall">
      <StateView loading={ent.isLoading || prices.isLoading} error={ent.error ?? prices.error} onRetry={() => { void ent.refetch(); void prices.refetch(); }}>
        {ent.data?.mock ? <Banner tone="info" message={t('pay.sandbox')} /> : null}
        {(['season_pass', 'plus_monthly'] as const).map((product) => {
          const price = prices.data?.find((p) => p.product === product);
          const unavailable = product === 'season_pass' && !ent.data?.season_id;
          return (
            <Card key={product} glow={product === 'season_pass'}>
              <View style={{ gap: spacing.sm }}>
                <Text variant="h2">{t(`pay.${product}.title`)}</Text>
                <Text variant="h3" color="petal">{price ? formatPrice(price) : ''} {t(`pay.${product}.period`)}</Text>
                {PERKS[product].map((k) => <ListItem key={k} icon="success" title={t(`pay.perks.${k}`)} />)}
                {owned(product) ? (
                  <Badge label={t('pay.owned')} tone="success" icon="success" />
                ) : (
                  <Button title={t(unavailable ? 'pay.afterVote' : 'pay.buy')} leadingIcon="card" disabled={unavailable || !price} loading={purchase.isPending} onPress={() => buy(product)} testID={`buy-${product}`} />
                )}
              </View>
            </Card>
          );
        })}
        <Button leadingIcon="retry" title={t('pay.restore')} variant="ghost" onPress={restore} testID="btn-restore" />
        <Text variant="caption" color="textMuted" align="center">{t('pay.terms')}</Text>
      </StateView>
    </AuthLayout>
  );
}
