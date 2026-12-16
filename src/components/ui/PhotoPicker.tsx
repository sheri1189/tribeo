import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { colors } from '@/theme/colors';
import { radius } from '@/theme/spacing';
import { t } from '@/i18n';
import { compressImage, type PickedImage } from '@/lib/media';
import { openAppSettings } from '@/lib/permissions';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { Icon } from './Icon';
import { ListItem } from './ListItem';
import { Text } from './Text';

export type PhotoPickerProps = {
  value: PickedImage | null;
  onChange: (img: PickedImage | null) => void;
  /** Use the front camera (selfie flows). */
  front?: boolean;
  uploading?: boolean;
  error?: string;
  onRetry?: () => void;
  testID?: string;
};

/** Camera + Gallery sheet, preview, compress to <=1600px, upload progress + retry (Section 8.6-M). */
export function PhotoPicker({ value, onChange, front, uploading, error, onRetry, testID = 'photo-picker' }: PhotoPickerProps) {
  const [open, setOpen] = useState(false);
  const [denied, setDenied] = useState(false);
  const [busy, setBusy] = useState(false);

  const pick = async (source: 'camera' | 'gallery') => {
    setOpen(false);
    setDenied(false);
    const perm = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setDenied(true);
      return;
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1, cameraType: front ? ImagePicker.CameraType.front : ImagePicker.CameraType.back };
    const res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    const asset = res.canceled ? null : res.assets[0];
    if (!asset) return;
    setBusy(true);
    try {
      onChange(await compressImage(asset.uri, asset.width, asset.height));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.wrap} testID={testID}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={value ? t('photo.change') : t('photo.add')}
        onPress={() => setOpen(true)}
        style={[styles.frame, !!error && styles.frameError]}
      >
        {value ? (
          <Image source={{ uri: value.uri }} style={styles.img} contentFit="cover" />
        ) : (
          <View style={styles.empty}>
            <Icon name="camera" size={32} color="primary" />
            <Text variant="bodySmall" color="textSecondary" align="center">
              {t('photo.add')}
            </Text>
          </View>
        )}
        {busy || uploading ? (
          <View style={styles.progress}>
            <Text variant="caption">{t('photo.uploading')}</Text>
          </View>
        ) : null}
      </Pressable>
      {error ? (
        <View style={styles.err}>
          <Icon name="error" size={16} color="danger" />
          <Text variant="caption" color="danger" style={styles.errText}>
            {error}
          </Text>
          {onRetry ? <Button leadingIcon="retry" title={t('common.retry')} onPress={onRetry} size="sm" variant="ghost" fullWidth={false} /> : null}
        </View>
      ) : null}
      {denied ? (
        <View style={styles.err}>
          <Icon name="warning" size={16} color="warning" />
          <Text variant="caption" color="warning" style={styles.errText}>
            {t('photo.denied')}
          </Text>
          <Button leadingIcon="settings" title={t('voice.openSettings')} size="sm" variant="ghost" fullWidth={false} onPress={() => void openAppSettings()} />
        </View>
      ) : null}
      <BottomSheet visible={open} onClose={() => setOpen(false)} title={t('photo.add')}>
        <ListItem icon="camera" title={t('photo.camera')} onPress={() => void pick('camera')} chevron testID="pick-camera" />
        <ListItem icon="gallery" title={t('photo.gallery')} onPress={() => void pick('gallery')} chevron testID="pick-gallery" />
        {value ? <ListItem icon="trash" title={t('photo.remove')} destructive onPress={() => { onChange(null); setOpen(false); }} /> : null}
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8, alignItems: 'center' },
  frame: { width: 200, height: 200, borderRadius: radius.card, backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  frameError: { borderColor: colors.danger },
  img: { width: '100%', height: '100%' },
  empty: { alignItems: 'center', gap: 8, padding: 16 },
  progress: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: 8, backgroundColor: colors.overlay, alignItems: 'center' },
  err: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'stretch' },
  errText: { flex: 1 },
});
