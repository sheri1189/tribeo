import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Contacts from 'expo-contacts/legacy';
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { PersonRow, type PersonSummary } from '@/components/PersonRow';
import { Badge } from '@/components/ui/Badge';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { SkeletonList } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { FriendRequestSheet } from '@/features/social/RelationActions';
import { formatDate } from '@/lib/format';
import { call, useRpc } from '@/lib/rpc';
import { supabase } from '@/lib/supabase';
import { t } from '@/i18n';

type SocialConnections = {
  accounts: { provider: 'facebook' | 'instagram'; connected_at: string; token_expires_at: string | null }[];
  contacts_count: number;
  consents: { contacts: boolean; facebook: boolean; instagram: boolean };
  logs: { source: string; imported: number; matched: number; error: string | null; created_at: string }[];
};

type MetaResponse = {
  configured?: boolean;
  authUrl?: string;
  people?: PersonSummary[];
  limitation?: string;
  error?: string;
};

async function contactHashes(): Promise<string[]> {
  const { data } = await Contacts.getContactsAsync({ fields: [Contacts.Fields.Emails] });
  const emails = new Set(data.flatMap((c) => (c.emails ?? []).map((e) => e.email?.trim().toLowerCase() ?? '')).filter(Boolean));
  return Promise.all([...emails].slice(0, 2000).map((e) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, e)));
}

export default function FindContacts() {
  const router = useRouter();
  const statusQuery = useRpc<SocialConnections>('social_connections');
  const [found, setFound] = useState<PersonSummary[] | null>(null);
  const [busySource, setBusySource] = useState<'phone' | 'facebook' | 'instagram' | null>(null);
  const [denied, setDenied] = useState(false);
  const [metaNotice, setMetaNotice] = useState<string | null>(null);
  const [requestTarget, setRequestTarget] = useState<PersonSummary | null>(null);

  const searchContacts = async () => {
    setBusySource('phone');
    try {
      const permission = await Contacts.requestPermissionsAsync();
      setDenied(!permission.granted);
      if (permission.granted) {
        const r = await call<PersonSummary[]>('match_contacts', { p_hashes: await contactHashes() });
        if (r.ok) {
          setFound(r.data);
          await statusQuery.refetch();
        } else {
          toast.error(r.message);
        }
      }
    } catch {
      toast.error(t('common.genericError'));
    }
    setBusySource(null);
  };

  const declineConsent = async (source: 'contacts' | 'facebook' | 'instagram') => {
    await call('record_social_consent', { p_source: source, p_allow: false });
    await statusQuery.refetch();
    toast.info(t('contacts.declinedSource'));
  };

  const connectMeta = async (provider: 'facebook' | 'instagram') => {
    setBusySource(provider);
    setMetaNotice(null);
    try {
      await call('record_social_consent', { p_source: provider, p_allow: true });
      const redirectUri = Linking.createURL('auth/callback');
      const { data: startData, error: startErr } = await supabase.functions.invoke<MetaResponse>('meta-oauth', {
        body: { action: 'start', provider, redirect_uri: redirectUri },
      });
      if (startErr) {
        setMetaNotice(t(`contacts.meta.${provider}Limitation`));
        setBusySource(null);
        return;
      }
      if (!startData?.configured || !startData.authUrl) {
        setMetaNotice(startData?.limitation ?? t(`contacts.meta.${provider}Limitation`));
        await statusQuery.refetch();
        setBusySource(null);
        return;
      }

      const authRes = await WebBrowser.openAuthSessionAsync(startData.authUrl, redirectUri);
      if (authRes.type === 'success') {
        const parsed = Linking.parse(authRes.url);
        const code = typeof parsed.queryParams?.code === 'string' ? parsed.queryParams.code : undefined;
        if (code) {
          const { data: exch, error: exErr } = await supabase.functions.invoke<MetaResponse>('meta-oauth', {
            body: { action: 'exchange', provider, redirect_uri: redirectUri, code },
          });
          if (!exErr && exch) {
            if (exch.limitation) setMetaNotice(exch.limitation);
            if (Array.isArray(exch.people)) setFound(exch.people);
            await statusQuery.refetch();
          } else {
            toast.error(t('common.genericError'));
          }
        }
      }
    } catch {
      setMetaNotice(t(`contacts.meta.${provider}Limitation`));
    }
    setBusySource(null);
  };

  const disconnectMeta = async (provider: 'facebook' | 'instagram') => {
    const r = await call('disconnect_social_account', { p_provider: provider });
    if (!r.ok) return toast.error(r.message);
    toast.success(t('contacts.meta.disconnected'));
    await statusQuery.refetch();
  };

  const conn = statusQuery.data;
  const fb = conn?.accounts.find((a) => a.provider === 'facebook');
  const ig = conn?.accounts.find((a) => a.provider === 'instagram');

  return (
    <Screen title={t('contacts.title')} testID="screen-contacts">
      <StateView
        loading={statusQuery.isPending}
        error={statusQuery.error}
        onRetry={() => void statusQuery.refetch()}
        skeleton={<SkeletonList count={3} />}
      >
        <Card testID="consent-phone">
          <View style={styles.cardHeader}>
            <Text variant="h3" style={styles.flex}>{t('contacts.phoneTitle')}</Text>
            {conn?.consents.contacts ? <Badge label={t('contacts.allowedBadge')} tone="success" /> : null}
          </View>
          <Text variant="bodySmall" color="textSecondary">{t('contacts.consent')}</Text>
          {denied ? <Banner tone="warning" message={t('contacts.denied')} /> : null}
          <Button
            title={t('contacts.allow')}
            leadingIcon="contacts"
            loading={busySource === 'phone'}
            onPress={() => void searchContacts()}
            testID="btn-allow"
          />
          <Button
            title={t('contacts.notNow')}
            leadingIcon="close"
            variant="secondary"
            size="md"
            onPress={() => void declineConsent('contacts')}
            testID="btn-not-now-phone"
          />
          {(conn?.contacts_count ?? 0) > 0 ? (
            <Button
              title={t('contacts.delete')}
              leadingIcon="trash"
              variant="ghost"
              size="sm"
              testID="btn-delete-contacts"
              onPress={async () => {
                const r = await call('delete_contacts');
                if (!r.ok) return toast.error(r.message);
                setFound(null);
                await statusQuery.refetch();
                toast.success(t('contacts.deleted'));
              }}
            />
          ) : null}
        </Card>

        <Card testID="consent-facebook">
          <View style={styles.cardHeader}>
            <Text variant="h3" style={styles.flex}>{t('contacts.meta.facebookTitle')}</Text>
            {fb ? <Badge label={t('contacts.meta.connected')} tone="success" /> : null}
          </View>
          <Text variant="bodySmall" color="textSecondary">{t('contacts.meta.facebookConsent')}</Text>
          <Banner tone="info" message={t('contacts.meta.facebookLimitation')} />
          {fb ? (
            <>
              <Text variant="caption" color="textMuted">
                {t('contacts.meta.connectedAt', { date: formatDate(fb.connected_at) })}
              </Text>
              <Button
                title={t('contacts.meta.disconnect')}
                leadingIcon="close"
                variant="ghost"
                size="sm"
                onPress={() => void disconnectMeta('facebook')}
                testID="btn-disconnect-facebook"
              />
            </>
          ) : (
            <>
              <Button
                title={t('contacts.allow')}
                leadingIcon="globe"
                variant="secondary"
                loading={busySource === 'facebook'}
                onPress={() => void connectMeta('facebook')}
                testID="btn-allow-facebook"
              />
              <Button
                title={t('contacts.notNow')}
                leadingIcon="close"
                variant="ghost"
                size="sm"
                onPress={() => void declineConsent('facebook')}
                testID="btn-not-now-facebook"
              />
            </>
          )}
        </Card>

        <Card testID="consent-instagram">
          <View style={styles.cardHeader}>
            <Text variant="h3" style={styles.flex}>{t('contacts.meta.instagramTitle')}</Text>
            {ig ? <Badge label={t('contacts.meta.connected')} tone="success" /> : null}
          </View>
          <Text variant="bodySmall" color="textSecondary">{t('contacts.meta.instagramConsent')}</Text>
          <Banner tone="warning" message={t('contacts.meta.instagramLimitation')} />
          {ig ? (
            <>
              <Text variant="caption" color="textMuted">
                {t('contacts.meta.connectedAt', { date: formatDate(ig.connected_at) })}
              </Text>
              <Button
                title={t('contacts.meta.disconnect')}
                leadingIcon="close"
                variant="ghost"
                size="sm"
                onPress={() => void disconnectMeta('instagram')}
                testID="btn-disconnect-instagram"
              />
            </>
          ) : (
            <>
              <Button
                title={t('contacts.allow')}
                leadingIcon="camera"
                variant="secondary"
                loading={busySource === 'instagram'}
                onPress={() => void connectMeta('instagram')}
                testID="btn-allow-instagram"
              />
              <Button
                title={t('contacts.notNow')}
                leadingIcon="close"
                variant="ghost"
                size="sm"
                onPress={() => void declineConsent('instagram')}
                testID="btn-not-now-instagram"
              />
            </>
          )}
        </Card>

        {metaNotice ? <Banner tone="info" message={metaNotice} testID="meta-limitation-banner" /> : null}

        {found?.map((p) => (
          <PersonRow
            key={p.user_id}
            person={p}
            trailing={
              <IconButton
                icon="userAdd"
                label={t('social.addFriend')}
                onPress={() => setRequestTarget(p)}
                testID={`add-matched-${p.user_id}`}
              />
            }
          />
        ))}
        {found && !found.length ? (
          <EmptyState
            icon="contacts"
            title={t('contacts.none')}
            actionLabel={t('invite.title')}
            onAction={() => router.push('/(main)/invite-friends' as never)}
          />
        ) : null}

        <Button
          title={t('invite.title')}
          leadingIcon="share"
          variant="secondary"
          size="md"
          onPress={() => router.push('/(main)/invite-friends' as never)}
          testID="btn-go-invite"
        />
      </StateView>

      {requestTarget ? (
        <FriendRequestSheet
          userId={requestTarget.user_id}
          name={requestTarget.first_name ?? ''}
          visible
          onClose={() => setRequestTarget(null)}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
});
