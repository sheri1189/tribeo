import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { OnboardingLayout } from '@/features/onboarding/OnboardingLayout';
import { call, refreshOnboarding, useInterests, type MyOnboarding, type Photo } from '@/features/onboarding/api';
import { missingSteps } from '@/features/onboarding/model';
import { useSignedUrl } from '@/features/onboarding/photos';
import type { OnboardingStep } from '@/features/auth/routing';
import { Badge } from '@/components/ui/Badge';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { colors } from '@/theme/colors';
import { radius } from '@/theme/spacing';
import { t } from '@/i18n';

function PhotoView({ photo, main }: { photo: Photo; main?: boolean }) {
  const url = useSignedUrl('photos', main ? photo.path : photo.thumb_path);
  return <Image source={url ? { uri: url } : null} style={main ? styles.main : styles.thumb} contentFit="cover" accessibilityLabel={t('onboarding.photos.title')} />;
}

function Section({ step, children }: { step: OnboardingStep; children: React.ReactNode }) {
  const router = useRouter();
  return (
    <Card>
      <View style={styles.head}>
        <Text variant="h3" style={styles.grow}>
          {t(`onboarding.steps.${step}`)}
        </Text>
        <Button title={t('common.edit')} leadingIcon="edit" variant="ghost" size="sm" fullWidth={false} testID={`edit-${step}`} onPress={() => router.replace({ pathname: `/(onboarding)/${step}`, params: { from: 'review' } } as never)} />
      </View>
      {children}
    </Card>
  );
}

/** The profile as other people will see it: no birthday, address or exact location. */
function Preview({ data }: { data: MyOnboarding }) {
  const interests = useInterests();
  const p = data.profile;
  const names = [...(interests.data ?? []).filter((i) => data.interest_ids.includes(i.id)).map((i) => i.name), ...data.custom_interests];
  const missing = missingSteps(data);
  const details = [p.occupation, p.education, p.hometown, p.pronouns, p.show_relationship && p.relationship_status ? t(`options.relationship.${p.relationship_status}`) : null].filter(Boolean);
  const [first, ...rest] = data.photos;
  return (
    <>
      {missing.length ? <Banner tone="warning" message={t('onboarding.review.missing', { items: missing.map((s) => t(`onboarding.steps.${s}`)).join(', ') })} testID="review-missing" /> : null}

      <Section step="photos">
        {first ? <PhotoView photo={first} main /> : null}
        <View style={styles.row}>
          {rest.map((photo) => (
            <PhotoView key={photo.id} photo={photo} />
          ))}
        </View>
      </Section>

      <Section step="basics">
        <Text variant="h2">{[p.first_name, data.age !== null ? t('onboarding.review.age', { age: data.age }) : null].filter(Boolean).join(', ')}</Text>
        {p.username ? (
          <Text variant="caption" color="textMuted">
            @{p.username}
          </Text>
        ) : null}
        {data.verification === 'approved' ? <Badge tone="accent" label={t('onboarding.selfie.approved')} /> : null}
        {p.bio ? <Text variant="body">{p.bio}</Text> : null}
        {details.length ? (
          <Text variant="bodySmall" color="textSecondary">
            {details.join(' · ')}
          </Text>
        ) : null}
      </Section>

      <Section step="location">
        <Text variant="body">{data.location ? `${data.location.city}, ${data.location.country}` : '—'}</Text>
      </Section>

      <Section step="interests">
        <View style={styles.row}>
          {names.map((name) => (
            <Chip key={name} label={name} tone="soft" />
          ))}
        </View>
      </Section>

      <Section step="lifestyle">
        <Text variant="bodySmall" color="textSecondary">
          {data.languages.map((l) => t(`options.language.${l.code}`)).join(', ') || '—'}
        </Text>
        <View style={styles.row}>
          {(data.lifestyle?.activities ?? []).map((a) => (
            <Chip key={a} label={t(`options.activity.${a}`)} />
          ))}
        </View>
      </Section>

      <Section step="preferences">
        <Text variant="bodySmall" color="textSecondary">
          {`${t('forms.profileVisibility.label')}: ${t(`options.audience.${data.preferences.profile_visibility}`)}`}
        </Text>
      </Section>
    </>
  );
}

export default function Review() {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const finish = async () => {
    setBusy(true);
    const r = await call('complete_onboarding');
    // Once the account is marked complete the router leaves onboarding by itself.
    if (r.ok) {
      await refreshOnboarding();
      router.replace('/(main)' as never);
    } else toast.error(r.message);
    setBusy(false);
  };
  return (
    <OnboardingLayout
      step="review"
      title={t('onboarding.review.title')}
      subtitle={t('onboarding.review.sub')}
      footer={(data) => <Button title={t('buttons.finish')} leadingIcon="check" loading={busy} disabled={missingSteps(data).length > 0} onPress={() => void finish()} testID="btn-finish" />}
    >
      {(data) => <Preview data={data} />}
    </OnboardingLayout>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  main: { width: '100%', aspectRatio: 1, borderRadius: radius.card, backgroundColor: colors.surfaceRaised },
  thumb: { width: 72, height: 72, borderRadius: radius.input, backgroundColor: colors.surfaceRaised },
});
