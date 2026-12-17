import React, { useState } from 'react';
import { View } from 'react-native';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Icon } from '@/components/ui/Icon';
import { ListItem } from '@/components/ui/ListItem';
import { LANGUAGES, type LanguageCode } from '@/lib/constants';
import { t, useLanguage } from '@/i18n';
import { spacing } from '@/theme/spacing';

/** Sheet with every app language, each written in its own script. */
export function LanguageSheet({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick?: (l: LanguageCode) => Promise<void> }) {
  const language = useLanguage((s) => s.language);
  const setLanguage = useLanguage((s) => s.setLanguage);
  const pick = async (l: LanguageCode) => {
    onClose();
    if (l === language) return;
    await onPick?.(l);
    await setLanguage(l);
  };
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('common.language')}>
      <View style={{ paddingBottom: spacing.xl }}>
        {LANGUAGES.map((l) => (
          <ListItem key={l.code} icon="globe" accent={l.code === language ? 'success' : 'primary'} title={l.native} testID={`lang-${l.code}`}
            trailing={l.code === language ? <Icon name="check" size={20} color="success" /> : undefined} onPress={() => void pick(l.code)} />
        ))}
      </View>
    </BottomSheet>
  );
}

/** Settings row showing the current language; opens the sheet. */
export function LanguageRow({ onPick }: { onPick?: (l: LanguageCode) => Promise<void> }) {
  const language = useLanguage((s) => s.language);
  const [open, setOpen] = useState(false);
  return (
    <>
      <ListItem icon="language" accent="secondary" title={LANGUAGES.find((l) => l.code === language)?.native ?? language} subtitle={t('common.language')} chevron onPress={() => setOpen(true)} testID="li-language" />
      <LanguageSheet visible={open} onClose={() => setOpen(false)} onPick={onPick} />
    </>
  );
}
