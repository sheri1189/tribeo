import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { FieldShell } from '@/components/ui/FieldShell';
import { useAuth } from '@/features/auth/useAuth';
import { useSignedUrl } from '@/features/onboarding/photos';
import { photoProblem } from '@/features/onboarding/model';
import { compressImage } from '@/lib/media';
import { uploadImage, type Bucket } from '@/lib/storage';
import { colors } from '@/theme/colors';
import { radius } from '@/theme/spacing';
import { t } from '@/i18n';

/** Picks, shrinks and uploads one picture. The value is the storage path; preview, replace and remove included. */
export function ImageField({ label, value, onChangeValue, bucket, aspect = [1, 1], error, testID }: {
  label: string;
  value: string;
  onChangeValue: (path: string) => void;
  bucket: Bucket;
  aspect?: [number, number];
  error?: string;
  testID?: string;
}) {
  const userId = useAuth((s) => s.session?.user.id);
  const url = useSignedUrl(bucket, value || undefined);
  const [picked, setPicked] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const upload = async (asset: ImagePicker.ImagePickerAsset) => {
    setBusy(true);
    setProblem(null);
    try {
      const small = await compressImage(asset.uri, asset.width, asset.height);
      onChangeValue(await uploadImage(bucket, userId as string, small.uri));
    } catch {
      setProblem(t('errors.upload'));
    }
    setBusy(false);
  };

  const pick = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsEditing: true, aspect });
    const asset = result.canceled ? null : result.assets[0];
    if (!asset) return;
    const bad = photoProblem(asset);
    if (bad) return setProblem(t(`forms.photos.${bad}`));
    setPicked(asset);
    await upload(asset);
  };

  const preview = picked?.uri ?? url;
  return (
    <FieldShell label={label} error={error} testID={testID}>
      <View style={styles.wrap}>
        {preview && (value || busy) ? <Image source={{ uri: preview }} style={[styles.preview, { aspectRatio: aspect[0] / aspect[1] }]} contentFit="cover" /> : null}
        {problem ? <Banner tone="error" message={problem} /> : null}
        {problem && picked ? <Button title={t('common.retry')} leadingIcon="retry" variant="secondary" size="md" onPress={() => void upload(picked)} /> : null}
        <Button title={value ? t('forms.image.replace') : t('forms.image.choose')} leadingIcon="gallery" variant="secondary" size="md" loading={busy} onPress={() => void pick()} testID={`${testID}-pick`} />
        {value ? (
          <Button title={t('common.remove')} leadingIcon="trash" variant="ghost" size="sm" onPress={() => {
            setPicked(null);
            onChangeValue('');
          }} />
        ) : null}
      </View>
    </FieldShell>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  preview: { width: '100%', maxHeight: 220, borderRadius: radius.card, backgroundColor: colors.surfaceHigh },
});
