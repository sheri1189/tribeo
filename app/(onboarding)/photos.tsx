import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { OnboardingLayout, useStepNav } from '@/features/onboarding/OnboardingLayout';
import { call, refreshOnboarding, type CallResult, type MyOnboarding, type Photo } from '@/features/onboarding/api';
import { addPhoto, deletePhoto, moved, reorderPhotos, replacePhoto, submitSelfie, useSignedUrl, type Asset } from '@/features/onboarding/photos';
import { SelfieCapture, type Shot } from '@/features/onboarding/SelfieCapture';
import { photoProblem } from '@/features/onboarding/model';
import { useAuth } from '@/features/auth/useAuth';
import { Banner } from '@/components/ui/Banner';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { ListItem } from '@/components/ui/ListItem';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { openAppSettings } from '@/lib/permissions';
import { MAX_PHOTOS, MIN_PHOTOS } from '@/lib/constants';
import { colors } from '@/theme/colors';
import { radius } from '@/theme/spacing';
import { t } from '@/i18n';

function Tile({ photo, index, onPress }: { photo?: Photo; index: number; onPress: () => void }) {
  const url = useSignedUrl('photos', photo?.thumb_path);
  return (
    <Pressable
      testID={photo ? `photo-${index}` : `photo-add-${index}`}
      accessibilityRole="button"
      accessibilityLabel={photo ? t('onboarding.photos.tile', { n: index + 1 }) : t('photo.add')}
      onPress={onPress}
      style={styles.tile}
    >
      {photo ? <Image source={url ? { uri: url } : null} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Icon name="plus" size={28} color="primary" />}
      {photo && index === 0 ? (
        <View style={styles.badge}>
          <Text variant="caption">{t('photo.main')}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

type Target = { index: number; photo?: Photo };

function PhotosStep({ data }: { data: MyOnboarding }) {
  const userId = useAuth((s) => s.session?.user.id ?? '');
  const photos = data.photos;
  const [menu, setMenu] = useState<Target | null>(null);
  const [source, setSource] = useState<Target | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState<(() => void) | null>(null);
  const [denied, setDenied] = useState(false);
  const [selfie, setSelfie] = useState(false);
  const [sending, setSending] = useState(false);

  const run = async (work: () => Promise<CallResult<unknown>>) => {
    setError(null);
    setRetry(null);
    setProgress(0);
    const r = await work();
    await refreshOnboarding();
    setProgress(null);
    if (!r.ok) {
      setError(r.message);
      if (r.code === 'upload') setRetry(() => () => void run(work));
    }
  };

  const pick = async (from: 'camera' | 'gallery', target: Target) => {
    setSource(null);
    setError(null);
    setDenied(false);
    const perm = from === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return setDenied(true);
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 };
    const res = from === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    const asset: Asset | undefined = res.canceled ? undefined : res.assets[0];
    if (!asset) return;
    const problem = photoProblem(asset);
    if (problem) return setError(t(`photo.${problem}`));
    await run(() => (target.photo ? replacePhoto(userId, photos, target.index, asset, setProgress) : addPhoto(userId, asset, setProgress)));
  };

  const reorder = (from: number, to: number) => {
    setMenu(null);
    void run(() => reorderPhotos(moved(photos, from, to).map((p) => p.id)));
  };

  const sendSelfie = async (shot: Shot) => {
    setSending(true);
    const r = await submitSelfie(userId, shot.uri, shot.width, shot.height);
    setSending(false);
    if (!r.ok) return toast.error(r.message);
    setSelfie(false);
    await refreshOnboarding();
  };

  const busy = progress !== null;
  return (
    <>
      <Text variant="caption" color="textMuted" testID="photo-count">
        {t('onboarding.photos.count', { count: photos.length, max: MAX_PHOTOS })}
      </Text>
      <View style={styles.grid}>
        {Array.from({ length: MAX_PHOTOS }, (_, i) => (
          <Tile
            key={photos[i]?.id ?? `empty-${i}`}
            photo={photos[i]}
            index={i}
            onPress={() => {
              if (busy) return;
              const photo = photos[i];
              if (photo) setMenu({ index: i, photo });
              else setSource({ index: photos.length });
            }}
          />
        ))}
      </View>
      {busy ? <ProgressBar progress={progress} label={t('photo.uploading')} /> : null}
      {error ? <Banner tone="error" message={error} testID="photo-error" /> : null}
      {retry ? <Button title={t('common.retry')} leadingIcon="retry" variant="secondary" size="sm" onPress={retry} /> : null}
      {denied ? (
        <>
          <Banner tone="warning" message={t('photo.denied')} />
          <Button title={t('voice.openSettings')} leadingIcon="settings" variant="ghost" size="sm" onPress={() => void openAppSettings()} />
        </>
      ) : null}
      {photos.length < MIN_PHOTOS ? (
        <Text variant="bodySmall" color="warning">
          {t('onboarding.photos.need', { n: MIN_PHOTOS - photos.length })}
        </Text>
      ) : null}

      <Card>
        <Text variant="h3">{t('onboarding.selfie.title')}</Text>
        <Text variant="caption" color="textMuted">
          {`${t('onboarding.selfie.helper')} ${t('onboarding.selfie.optional')}`}
        </Text>
        {data.verification !== 'none' ? <Banner tone={data.verification === 'approved' ? 'success' : data.verification === 'rejected' ? 'error' : 'info'} message={t(`onboarding.selfie.${data.verification}`)} /> : null}
        {data.verification === 'approved' ? null : (
          <Button title={t(data.verification === 'none' ? 'onboarding.selfie.take' : 'onboarding.selfie.retake')} leadingIcon="face" variant="secondary" size="md" onPress={() => setSelfie(true)} />
        )}
      </Card>

      <BottomSheet visible={!!menu} onClose={() => setMenu(null)} title={t('onboarding.photos.tile', { n: (menu?.index ?? 0) + 1 })}>
        {menu && menu.index > 0 ? <ListItem icon="star" title={t('photo.makeMain')} onPress={() => reorder(menu.index, 0)} testID="photo-main" /> : null}
        {menu && menu.index > 0 ? <ListItem icon="chevronLeft" title={t('photo.moveLeft')} onPress={() => reorder(menu.index, menu.index - 1)} /> : null}
        {menu && menu.index < photos.length - 1 ? <ListItem icon="chevronRight" title={t('photo.moveRight')} onPress={() => reorder(menu.index, menu.index + 1)} /> : null}
        <ListItem
          icon="repeat"
          title={t('onboarding.photos.replace')}
          onPress={() => {
            setSource(menu);
            setMenu(null);
          }}
        />
        <ListItem
          icon="trash"
          destructive
          title={t('photo.remove')}
          testID="photo-remove"
          onPress={() => {
            const id = menu?.photo?.id;
            setMenu(null);
            if (id) void run(() => deletePhoto(id));
          }}
        />
      </BottomSheet>
      <BottomSheet visible={!!source} onClose={() => setSource(null)} title={t('photo.add')}>
        <ListItem icon="camera" title={t('photo.camera')} chevron onPress={() => source && void pick('camera', source)} testID="pick-camera" />
        <ListItem icon="gallery" title={t('photo.gallery')} chevron onPress={() => source && void pick('gallery', source)} testID="pick-gallery" />
      </BottomSheet>
      <SelfieCapture visible={selfie} busy={sending} onClose={() => setSelfie(false)} onSubmit={(shot) => void sendSelfie(shot)} />
    </>
  );
}

export default function Photos() {
  const nav = useStepNav('photos');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    const r = await call('finish_photos');
    if (r.ok) {
      await refreshOnboarding();
      nav.next();
    } else toast.error(r.message);
    setBusy(false);
  };
  return (
    <OnboardingLayout
      step="photos"
      title={t('onboarding.photos.title')}
      subtitle={t('onboarding.photos.sub')}
      footer={(data) => <Button title={t('common.next')} trailingIcon="chevronRight" loading={busy} disabled={data.photos.length < MIN_PHOTOS} onPress={() => void submit()} testID="btn-submit" />}
    >
      {(data) => <PhotosStep data={data} />}
    </OnboardingLayout>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: {
    width: '31%', aspectRatio: 1, borderRadius: radius.input, overflow: 'hidden', alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border,
  },
  badge: { position: 'absolute', bottom: 6, start: 6, paddingHorizontal: 8, borderRadius: radius.chip, backgroundColor: colors.overlay },
});
