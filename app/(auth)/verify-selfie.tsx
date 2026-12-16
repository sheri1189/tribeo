import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { PhotoPicker } from '@/components/ui/PhotoPicker';
import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { Icon, type IconName } from '@/components/ui/Icon';
import { EmptyState } from '@/components/ui/EmptyState';
import { toast } from '@/components/ui/Toast';
import { Banner } from '@/components/ui/Banner';
import { useAuth } from '@/features/auth/useAuth';
import { signOut } from '@/features/auth/api';
import { supabase } from '@/lib/supabase';
import { uploadImage } from '@/lib/storage';
import type { PickedImage } from '@/lib/media';
import { t } from '@/i18n';
import { spacing } from '@/theme/spacing';

const TIPS: { icon: IconName; key: string }[] = [
  { icon: 'sun', key: 'auth.tipLight' },
  { icon: 'name', key: 'auth.tipFace' },
  { icon: 'camera', key: 'auth.tipAlone' },
];

export default function VerifySelfie() {
  const { session, verification, refresh } = useAuth();
  const [img, setImg] = useState<PickedImage | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();

  // While pending, poll gently so approval moves the user on without manual action.
  useEffect(() => {
    if (verification !== 'pending') return;
    const id = setInterval(() => void refresh(), 8000);
    return () => clearInterval(id);
  }, [verification, refresh]);

  const submit = useCallback(async () => {
    if (!img || !session) return;
    setBusy(true);
    setError(undefined);
    try {
      const path = await uploadImage('selfies', session.user.id, img.uri);
      const { error: e } = await supabase.rpc('submit_verification', { p_selfie_path: path });
      if (e) throw new Error(e.message);
      await refresh();
    } catch {
      setError(t('common.genericError'));
    } finally {
      setBusy(false);
    }
  }, [img, session, refresh]);

  if (verification === 'pending') {
    return (
      <AuthLayout
        title=""
        back={false}
        testID="screen-under-review"
        footer={<Button leadingIcon="retry" title={t('auth.checkAgain')} variant="secondary" onPress={async () => { await refresh(); toast.info(t('auth.underReviewSub')); }} testID="btn-check" />}
        right={<Text variant="bodySmall" color="textMuted" onPress={() => void signOut()}>{t('buttons.logOut')}</Text>}
      >
        <EmptyState icon="safety" title={t('auth.underReviewTitle')} message={t('auth.underReviewSub')} />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title={verification === 'rejected' ? t('auth.rejectedTitle') : t('auth.verifyTitle')}
      subtitle={verification === 'rejected' ? t('auth.rejectedSub') : t('auth.verifySub')}
      icon="verified"
      testID="screen-verify-selfie"
      onBack={() => void signOut()}
      footer={<Button leadingIcon="userCheck" title={t('auth.submitSelfie')} loading={busy} disabled={!img} onPress={submit} testID="btn-submit" />}
    >
      {error ? <Banner tone="error" message={error} /> : null}
      <PhotoPicker value={img} onChange={setImg} front uploading={busy} error={error} onRetry={submit} />
      <View style={styles.tips}>
        {TIPS.map((tip) => (
          <View key={tip.key} style={styles.tip}>
            <Icon name={tip.icon} size={20} color="petal" />
            <Text variant="bodySmall" color="textSecondary">
              {t(tip.key)}
            </Text>
          </View>
        ))}
      </View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({ tips: { gap: spacing.md }, tip: { flexDirection: 'row', alignItems: 'center', gap: spacing.md } });
