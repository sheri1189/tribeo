import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import * as Contacts from 'expo-contacts/legacy';
import * as Crypto from 'expo-crypto';
import { Screen } from '@/components/Screen';
import { PersonRow, type PersonSummary } from '@/components/PersonRow';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { call } from '@/lib/rpc';
import { t } from '@/i18n';

/** Hashes on the device; names, numbers and addresses never leave the phone. */
async function contactHashes(): Promise<string[]> {
  const { data } = await Contacts.getContactsAsync({ fields: [Contacts.Fields.Emails] });
  const emails = new Set(data.flatMap((c) => (c.emails ?? []).map((e) => e.email?.trim().toLowerCase() ?? '')).filter(Boolean));
  return Promise.all([...emails].slice(0, 2000).map((e) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, e)));
}

export default function FindContacts() {
  const router = useRouter();
  const [found, setFound] = useState<PersonSummary[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(false);

  const search = async () => {
    setBusy(true);
    try {
      const permission = await Contacts.requestPermissionsAsync();
      setDenied(!permission.granted);
      if (permission.granted) {
        const r = await call<PersonSummary[]>('match_contacts', { p_hashes: await contactHashes() });
        if (r.ok) setFound(r.data);
        else toast.error(r.message);
      }
    } catch {
      toast.error(t('common.genericError'));
    }
    setBusy(false);
  };

  return (
    <Screen title={t('contacts.title')} testID="screen-contacts">
      <Text variant="body" color="textSecondary">{t('contacts.consent')}</Text>
      {denied ? <Banner tone="warning" message={t('contacts.denied')} /> : null}
      <Button title={t('contacts.allow')} leadingIcon="contacts" loading={busy} onPress={() => void search()} testID="btn-allow" />
      <Button title={t('contacts.notNow')} leadingIcon="close" variant="secondary" size="md" onPress={() => router.back()} />
      {found?.map((p) => <PersonRow key={p.user_id} person={p} />)}
      {found && !found.length ? <EmptyState icon="contacts" title={t('contacts.none')} /> : null}
      <Button title={t('contacts.delete')} leadingIcon="trash" variant="ghost" size="sm" testID="btn-delete-contacts" onPress={async () => {
        const r = await call('delete_contacts');
        if (!r.ok) return toast.error(r.message);
        setFound(null);
        toast.success(t('contacts.deleted'));
      }} />
    </Screen>
  );
}
