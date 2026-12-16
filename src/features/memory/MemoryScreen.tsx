import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListItem } from '@/components/ui/ListItem';
import { PhotoPicker } from '@/components/ui/PhotoPicker';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Switch } from '@/components/ui/Switch';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { toast } from '@/components/ui/Toast';
import { StateView } from '@/components/StateView';
import { useMyCircles } from '@/features/pool/usePool';
import { useAuth } from '@/features/auth/useAuth';
import { signedUrl } from '@/lib/storage';
import { useMemoryActions, useMemoryBook, type MemoryBook } from './api';
import { shareMemoryBook } from './export';
import { t } from '@/i18n';
import { radius, spacing } from '@/theme/spacing';

function Photo({ item }: { item: MemoryBook['items'][number] }) {
  const q = useQuery({ queryKey: ['memory-photo', item.media_path], staleTime: 50 * 60_000, queryFn: () => signedUrl('responses', item.media_path!) });
  return q.data ? <Image source={{ uri: q.data }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: radius.card }} contentFit="cover" accessibilityLabel={t('memory.photoBy', { name: item.name })} /> : null;
}

export function MemoryScreen() {
  const router = useRouter();
  const circles = useMyCircles();
  const circle = circles.data?.find((c) => ['active', 'paused'].includes(c.my_status));
  const uid = useAuth((s) => s.session?.user.id) ?? '';
  const q = useMemoryBook(circle?.id);
  const actions = useMemoryActions(circle?.id ?? '', uid);
  const [joke, setJoke] = useState('');
  const book = q.data;
  const fail = () => toast.error(t('common.genericError'));
  const empty = !!book && !book.answers.length && !book.items.length && !book.meetups.length;

  const exportPdf = () => void shareMemoryBook(book!, { answers: t('memory.best'), jokes: t('memory.jokes'), meetups: t('memory.meetups') }).catch(fail);

  return (
    <AuthLayout title={t('memory.title')} onBack={() => router.back()} testID="screen-memory">
      <StateView loading={q.isLoading || circles.isLoading} error={q.error} onRetry={() => void q.refetch()} empty={!circle} emptyProps={{ icon: 'memoryBook', title: t('state.noCircleTitle') }}>
        {book ? (
          <>
            <Card>
              <View style={{ gap: spacing.sm }}>
                <Switch label={t('memory.consent')} value={book.my_consent} onChange={(v) => actions.consent.mutate(v, { onError: fail })} testID="switch-consent" />
                <Text variant="caption" color="textMuted">{t('memory.consentSub')}</Text>
              </View>
            </Card>
            {empty ? <Text variant="body" color="textMuted">{t('memory.empty')}</Text> : null}

            {book.answers.length ? <SectionHeader title={t('memory.best')} /> : null}
            {book.answers.map((a) => (
              <Card key={a.id}>
                <Text variant="caption" color="petal">{a.name} · {t('common.day', { n: a.day })}</Text>
                <Text variant="caption" color="textMuted">{a.prompt}</Text>
                <Text variant="body">{a.body}</Text>
              </Card>
            ))}

            <SectionHeader title={t('memory.jokes')} />
            {book.items.map((i) => (
              <Card key={i.id}>
                {i.kind === 'photo' ? <Photo item={i} /> : <Text variant="body">{i.body}</Text>}
                <Text variant="caption" color="textMuted">{i.name}</Text>
                {i.mine ? <Button leadingIcon="trash" title={t('common.delete')} variant="ghost" size="sm" fullWidth={false} onPress={() => actions.remove.mutate(i, { onError: fail })} testID={`remove-${i.id}`} /> : null}
              </Card>
            ))}
            <TextField label={t('memory.addJoke')} placeholder={t('memory.jokePlaceholder')} icon="smile" value={joke} onChangeValue={setJoke} maxLength={200} testID="joke-input" />
            <Button leadingIcon="plus" title={t('memory.save')} variant="secondary" disabled={!joke.trim()} loading={actions.addJoke.isPending}
              onPress={() => actions.addJoke.mutate(joke.trim(), { onSuccess: () => setJoke(''), onError: fail })} testID="btn-add-joke" />
            <Text variant="caption" color="textMuted">{t('memory.photoConsent')}</Text>
            <PhotoPicker value={null} uploading={actions.addPhoto.isPending} onChange={(img) => { if (img) actions.addPhoto.mutate(img.uri, { onError: fail }); }} testID="memory-photo" />

            {book.meetups.length ? <SectionHeader title={t('memory.meetups')} /> : null}
            {book.meetups.map((m) => <ListItem key={m.week} icon="cafe" title={t('season.week', { n: m.week, theme: m.theme })} subtitle={m.cafe ?? undefined} />)}

            <Button title={t('memory.export')} leadingIcon="share" onPress={exportPdf} disabled={empty} testID="btn-export-memory" />
          </>
        ) : null}
      </StateView>
    </AuthLayout>
  );
}
