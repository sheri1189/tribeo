import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Checkbox } from '@/components/ui/Checkbox';
import { Text } from '@/components/ui/Text';
import { t } from '@/i18n';

export type LegalDoc = 'terms' | 'privacy' | 'guidelines';
const LABEL = { terms: 'auth.acceptTerms', privacy: 'auth.acceptPrivacy', guidelines: 'auth.acceptGuidelines' } as const;

/** A required consent with a tappable link to the document. */
export function ConsentCheckbox({ doc, checked, onChange, error }: { doc: LegalDoc; checked: boolean; onChange: (v: boolean) => void; error?: string }) {
  const router = useRouter();
  return (
    <Checkbox testID={`check-${doc}`} checked={checked} onChange={onChange} label={t(LABEL[doc])} error={error}>
      <View>
        <Text variant="bodySmall" color="textSecondary">
          {t(LABEL[doc])}
          {' · '}
          <Text variant="bodySmall" color="primary" accessibilityRole="link" onPress={() => router.push(`/legal/${doc}`)}>
            {t('auth.read')}
          </Text>
        </Text>
      </View>
    </Checkbox>
  );
}
