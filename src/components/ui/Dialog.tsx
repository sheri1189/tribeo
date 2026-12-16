import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { create } from 'zustand';
import { colors } from '@/theme/colors';
import { radius } from '@/theme/spacing';
import { t } from '@/i18n';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type ConfirmOptions = {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  icon?: IconName;
  /** If set, the user must type this word to enable the confirm button (e.g. delete account). */
  typeToConfirm?: string;
};

type DialogState = {
  current: (ConfirmOptions & { resolve: (ok: boolean) => void }) | null;
  open: (o: ConfirmOptions) => Promise<boolean>;
  close: (ok: boolean) => void;
};

export const useDialogStore = create<DialogState>((set, get) => ({
  current: null,
  open: (o) => new Promise<boolean>((resolve) => set({ current: { ...o, resolve } })),
  close: (ok) => {
    get().current?.resolve(ok);
    set({ current: null });
  },
}));

/** Promise-based confirm dialog: `if (await confirm({...})) ...` — replaces Alert.alert for product flows. */
export const confirm = (o: ConfirmOptions) => useDialogStore.getState().open(o);

export type DialogViewProps = ConfirmOptions & { visible: boolean; onResult: (ok: boolean) => void };

export function DialogView({ visible, title, message, confirmLabel, cancelLabel, destructive, icon, typeToConfirm, onResult }: DialogViewProps) {
  const [typed, setTyped] = useState('');
  const canConfirm = !typeToConfirm || typed.trim().toLowerCase() === typeToConfirm.toLowerCase();
  const iconName: IconName = icon ?? (destructive ? 'warning' : 'info');
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={() => onResult(false)} statusBarTranslucent>
      <View style={styles.scrim}>
        <View style={styles.card} accessibilityViewIsModal testID="dialog">
          <View style={[styles.iconWrap, destructive ? styles.iconDanger : styles.iconPrimary]}>
            <Icon name={iconName} size={28} color={destructive ? 'danger' : 'primary'} />
          </View>
          <Text variant="h2" align="center">
            {title}
          </Text>
          {message ? (
            <Text variant="bodySmall" color="textSecondary" align="center">
              {message}
            </Text>
          ) : null}
          {typeToConfirm ? (
            <View style={styles.typeWrap}>
              <Text variant="caption" color="textMuted">
                {t('forms.typeToConfirm', { word: typeToConfirm })}
              </Text>
              <TextInput
                value={typed}
                onChangeText={setTyped}
                autoCapitalize="none"
                autoCorrect={false}
                accessibilityLabel={t('forms.typeToConfirm', { word: typeToConfirm })}
                placeholder={typeToConfirm}
                placeholderTextColor={colors.placeholder}
                style={styles.typeInput}
              />
            </View>
          ) : null}
          <View style={styles.actions}>
            <Button
              leadingIcon={destructive ? 'warning' : 'check'}
              title={confirmLabel ?? t('common.confirm')}
              variant={destructive ? 'danger' : 'primary'}
              disabled={!canConfirm}
              onPress={() => onResult(true)}
              haptic="medium"
              testID="dialog-confirm"
            />
            <Pressable accessibilityRole="button" onPress={() => onResult(false)} style={styles.cancel} testID="dialog-cancel">
              <Text variant="bodyStrong" color="textSecondary">
                {cancelLabel ?? t('common.cancel')}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function DialogHost() {
  const current = useDialogStore((s) => s.current);
  const close = useDialogStore((s) => s.close);
  if (!current) return null;
  return <DialogView key={current.title} visible {...current} onResult={close} />;
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: {
    width: '100%', maxWidth: 420, backgroundColor: colors.surfaceRaised, borderRadius: radius.card, borderWidth: 1,
    borderColor: colors.border, padding: 24, gap: 12, alignItems: 'stretch',
  },
  iconWrap: { alignSelf: 'center', width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  iconPrimary: { backgroundColor: colors.primarySoft },
  iconDanger: { backgroundColor: colors.dangerSoft },
  typeWrap: { gap: 6, marginTop: 4 },
  typeInput: {
    height: 48, borderRadius: radius.input, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface,
    color: colors.textPrimary, paddingHorizontal: 14,
  },
  actions: { gap: 4, marginTop: 8 },
  cancel: { height: 48, alignItems: 'center', justifyContent: 'center' },
});
