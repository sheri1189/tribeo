import React, { useState } from 'react';
import { Linking, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { Avatar } from '@/components/ui/Avatar';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { confirm } from '@/components/ui/Dialog';
import { ListItem } from '@/components/ui/ListItem';
import { PhoneInput, deviceCountry, initialPhone } from '@/components/ui/PhoneInput';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { toast } from '@/components/ui/Toast';
import { StateView } from '@/components/StateView';
import { isValidPhone, toE164 } from '@/lib/phone';
import { useMyBlocks, useMyReports, useSafetyActions, useTrustedContacts } from './api';
import { emergencyNumbers } from './emergency';
import { SosButton } from './SosButton';
import i18n, { t } from '@/i18n';
import { spacing } from '@/theme/spacing';

const TIPS = ['public', 'tell', 'money', 'leave', 'report'] as const;
const MAX_CONTACTS = 3;

function ContactForm() {
  const { add } = useTrustedContacts();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState(initialPhone);
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});

  const submit = () => {
    const next = {
      name: name.trim() ? undefined : t('forms.required'),
      phone: isValidPhone(phone) ? undefined : t('forms.phone.invalid'),
    };
    setErrors(next);
    if (next.name || next.phone) return;
    add.mutate(
      { name: name.trim().slice(0, 60), phone: toE164(phone)! },
      { onSuccess: () => { setName(''); setPhone(initialPhone()); toast.success(t('safety.contactSaved')); }, onError: () => toast.error(t('common.genericError')) },
    );
  };

  return (
    <View style={{ gap: spacing.md }}>
      <TextField label={t('forms.contactName.label')} placeholder={t('forms.contactName.placeholder')} icon="name" value={name} onChangeValue={setName} error={errors.name} maxLength={60} testID="contact-name" />
      <PhoneInput label={t('forms.contactPhone.label')} helper={t('forms.contactPhone.helper')} value={phone} onChangeValue={setPhone} error={errors.phone} testID="contact-phone" />
      <Button title={t('safety.addContact')} leadingIcon="userAdd" onPress={submit} loading={add.isPending} testID="btn-add-contact" />
    </View>
  );
}

export function SafetyCenter() {
  const router = useRouter();
  const { list, remove } = useTrustedContacts();
  const blocks = useMyBlocks();
  const reports = useMyReports();
  const { unblock } = useSafetyActions();
  const contacts = list.data ?? [];

  const removeContact = async (id: string, name: string) => {
    if (await confirm({ title: t('safety.removeContact', { name }), confirmLabel: t('common.delete'), destructive: true, icon: 'trash' }))
      remove.mutate(id, { onError: () => toast.error(t('common.genericError')) });
  };

  return (
    <AuthLayout title={t('safety.center')} onBack={() => router.back()} testID="screen-safety">
      <SosButton />
      <SectionHeader title={t('safety.emergencyTitle')} />
      <Card>
        {emergencyNumbers(deviceCountry()).map((e) => (
          <ListItem key={e.number} icon="sos" title={t(`safety.emergency.${e.key}`)} subtitle={e.number} chevron onPress={() => void Linking.openURL(`tel:${e.number}`)} testID={`emergency-${e.number}`} />
        ))}
      </Card>

      <SectionHeader title={t('safety.contacts')} subtitle={t('safety.contactsSub', { n: MAX_CONTACTS })} />
      <StateView loading={list.isLoading} error={list.error} onRetry={() => void list.refetch()}>
        {contacts.length ? (
          <Card>
            {contacts.map((c) => (
              <ListItem key={c.id} icon="contacts" title={c.name} subtitle={c.phone} onPress={() => void removeContact(c.id, c.name)} testID={`contact-${c.id}`} />
            ))}
          </Card>
        ) : (
          <Banner tone="info" message={t('safety.noContacts')} />
        )}
        {contacts.length < MAX_CONTACTS ? <ContactForm /> : null}
      </StateView>

      <SectionHeader title={t('safety.tipsTitle')} />
      <Card>
        {TIPS.map((k) => (
          <ListItem key={k} icon="safety" title={t(`safety.tips.${k}`)} />
        ))}
      </Card>

      <SectionHeader title={t('safety.blocked')} />
      <StateView loading={blocks.isLoading} error={blocks.error} onRetry={() => void blocks.refetch()}>
        {(blocks.data ?? []).length === 0 ? <Text variant="caption" color="textMuted">{t('safety.noBlocked')}</Text> : null}
        {(blocks.data ?? []).map((b) => (
          <Card key={b.user_id}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <Avatar avatarKey={b.avatar_key} size={40} />
              <Text variant="bodyStrong" style={{ flex: 1 }}>{b.first_name}</Text>
              <Button leadingIcon="unlocked" title={t('safety.unblock')} variant="secondary" size="sm" fullWidth={false} onPress={() => unblock.mutate(b.user_id)} testID={`unblock-${b.user_id}`} />
            </View>
          </Card>
        ))}
      </StateView>

      <SectionHeader title={t('safety.history')} />
      <StateView loading={reports.isLoading} error={reports.error} onRetry={() => void reports.refetch()}>
        {(reports.data ?? []).length === 0 ? <Text variant="caption" color="textMuted">{t('safety.noReports')}</Text> : null}
        {(reports.data ?? []).map((r) => (
          <ListItem key={r.id} icon="report" title={t(`safety.reason.${r.reason}`)} subtitle={`${new Date(r.created_at).toLocaleDateString(i18n.language)} · ${t(`safety.status.${r.status}`)}`} />
        ))}
      </StateView>
    </AuthLayout>
  );
}
