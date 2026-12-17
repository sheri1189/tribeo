import React, { useRef, useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { openAppSettings } from '@/lib/permissions';
import { colors } from '@/theme/colors';
import { t } from '@/i18n';

export type Shot = { uri: string; width: number; height: number };

/** Full-screen front camera with a face guide, lighting tips and retake before submitting. */
export function SelfieCapture({ visible, busy, onClose, onSubmit }: { visible: boolean; busy: boolean; onClose: () => void; onSubmit: (shot: Shot) => void }) {
  const [permission, request] = useCameraPermissions();
  const [shot, setShot] = useState<Shot | null>(null);
  const camera = useRef<CameraView>(null);
  const insets = useSafeAreaInsets();

  const close = () => {
    setShot(null);
    onClose();
  };
  const take = async () => {
    const photo = await camera.current?.takePictureAsync({ quality: 0.9 });
    if (photo) setShot({ uri: photo.uri, width: photo.width, height: photo.height });
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close}>
      <View style={[styles.root, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
        <Text variant="h2">{t('onboarding.selfie.title')}</Text>
        <Text variant="bodySmall" color="textSecondary">
          {t('onboarding.selfie.tips')}
        </Text>
        <View style={styles.stage}>
          {!permission?.granted ? (
            <View style={styles.center}>
              <Text variant="body" align="center">
                {t('photo.denied')}
              </Text>
              <Button title={t('onboarding.selfie.allow')} leadingIcon="camera" onPress={() => void (permission?.canAskAgain === false ? openAppSettings() : request())} />
            </View>
          ) : shot ? (
            <Image source={{ uri: shot.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
          ) : (
            <>
              <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="front" mirror />
              <View pointerEvents="none" style={styles.guideWrap}>
                <View style={styles.guide} />
              </View>
            </>
          )}
        </View>
        {shot ? (
          <>
            <Button title={t('onboarding.selfie.submit')} leadingIcon="check" loading={busy} onPress={() => onSubmit(shot)} />
            <Button title={t('onboarding.selfie.retake')} leadingIcon="retry" variant="secondary" disabled={busy} onPress={() => setShot(null)} />
          </>
        ) : (
          <Button title={t('onboarding.selfie.take')} leadingIcon="camera" disabled={!permission?.granted} onPress={() => void take()} />
        )}
        <Button title={t('common.cancel')} variant="ghost" disabled={busy} onPress={close} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 20, gap: 12 },
  stage: { flex: 1, borderRadius: 20, overflow: 'hidden', backgroundColor: colors.surfaceRaised },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  guideWrap: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  guide: { width: '65%', aspectRatio: 0.75, borderRadius: 999, borderWidth: 3, borderColor: colors.primary },
});
