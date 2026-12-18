import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { PersonRow, type PersonSummary } from '@/components/PersonRow';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { Badge } from '@/components/ui/Badge';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { toast } from '@/components/ui/Toast';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { IconButton } from '@/components/ui/IconButton';
import { ListItem } from '@/components/ui/ListItem';
import { SkeletonList } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { useAuth } from '@/features/auth/useAuth';
import { RelationActions } from '@/features/social/RelationActions';
import type { Profile } from '@/features/discover/model';
import { ProfilePhoto, placeLine } from '@/features/discover/ProfileCard';
import { call, useRpc } from '@/lib/rpc';
import { useUnits } from '@/lib/units';
import { colors } from '@/theme/colors';
import { layout, radius } from '@/theme/spacing';
import { t } from '@/i18n';

function Chips({ title, items, highlight = [] }: { title: string; items: string[]; highlight?: string[] }) {
  if (!items.length) return null;
  return (
    <View style={styles.block}>
      <Text variant="h3">{title}</Text>
      <View style={styles.chips}>
        {items.map((x) => (
          <Chip key={x} label={x} tone="soft" selected={highlight.includes(x)} />
        ))}
      </View>
    </View>
  );
}

function Body({ p }: { p: Profile }) {
  const { width } = useWindowDimensions();
  const units = useUnits((s) => s.units);
  const router = useRouter();
  const own = useAuth((s) => s.session?.user.id) === p.user_id;
  const [mutualOpen, setMutualOpen] = useState(false);
  const mutualList = useRpc<PersonSummary[]>('my_friends', { p_mutual_with: p.user_id }, { enabled: mutualOpen && !own });
  const follows = (kind: string) => router.push({ pathname: '/(main)/follows/[id]', params: { id: p.user_id, kind } } as never);
  const photoWidth = width - layout.screenPadding * 2;
  const facts = [
    p.pronouns && { icon: 'smile' as const, title: p.pronouns },
    p.occupation && { icon: 'layers' as const, title: p.occupation },
    p.education && { icon: 'document' as const, title: p.education },
    p.hometown && { icon: 'home' as const, title: t('profile.from', { place: p.hometown }) },
    p.relationship_status && p.relationship_status !== 'undisclosed' && { icon: 'heart' as const, title: t(`options.relationship.${p.relationship_status}`) },
  ].filter((x) => !!x);
  const activity = (a: string) => t(`options.activity.${a}`);

  return (
    <>
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={styles.photos}>
        {p.photos.map((path, i) => (
          <View key={path} style={{ width: photoWidth, height: photoWidth * 1.2 }}>
            <ProfilePhoto path={path} label={t('discover.photoOf', { name: `${p.first_name} ${i + 1}` })} />
          </View>
        ))}
      </ScrollView>
      <View style={styles.block}>
        <Text variant="h1">
          {[p.first_name, p.last_name].filter(Boolean).join(' ')}, {p.age}
        </Text>
        <Text variant="bodySmall" color="textMuted">
          @{p.username}
        </Text>
        <Text variant="bodySmall" color="textSecondary">
          {placeLine(p, units)}
        </Text>
        {p.verified ? <Badge label={t('discover.verified')} icon="verified" tone="accent" /> : null}
        <View style={styles.statsRow}>
          <Text variant="bodySmall" color="textMuted">
            {[t('profile.friends', { n: p.friends }), t('profile.followers', { n: p.followers })].join(' · ')}
          </Text>
          {!own && p.mutual_friends ? (
            <Pressable accessibilityRole="button" onPress={() => setMutualOpen(true)} testID="btn-mutual-friends">
              <Text variant="bodySmall" color="primary">
                {`· ${t('discover.mutual', { n: p.mutual_friends })}`}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      {own ? null : <RelationActions person={p} />}
      {own ? null : <Button title={t('chat.message')} leadingIcon="chat" size="md" testID="btn-message" onPress={async () => {
        const r = await call<string>('open_direct', { p_user: p.user_id });
        if (r.ok) router.push({ pathname: '/(main)/chat/[id]', params: { id: r.data } } as never);
        else toast.error(r.message);
      }} />}
      <ListItem icon="users" title={t('social.followsTitle')} chevron onPress={() => follows('followers')} testID="btn-follows" />
      <BottomSheet visible={mutualOpen} onClose={() => setMutualOpen(false)} title={t('social.mutualTitle')} testID="sheet-mutual">
        <StateView
          loading={mutualList.isPending}
          error={mutualList.error}
          empty={!mutualList.isPending && !(mutualList.data?.length ?? 0)}
          emptyProps={{ icon: 'users', title: t('social.noFriends') }}
          onRetry={() => void mutualList.refetch()}
          skeleton={<SkeletonList count={2} />}
        >
          {(mutualList.data ?? []).map((m) => (
            <PersonRow key={m.user_id} person={m} onPress={() => {
              setMutualOpen(false);
              router.push({ pathname: '/(main)/profile/[id]', params: { id: m.user_id } } as never);
            }} />
          ))}
        </StateView>
      </BottomSheet>
      {p.bio ? (
        <Card>
          <Text variant="body">{p.bio}</Text>
        </Card>
      ) : null}
      {facts.length ? (
        <View>
          {facts.map((f) => (
            <ListItem key={f.title} icon={f.icon} title={f.title} />
          ))}
        </View>
      ) : null}
      <Chips title={t('profile.interests')} items={p.interests} highlight={p.shared_interests} />
      <Chips title={t('profile.activities')} items={p.activities.map(activity)} highlight={p.shared_activities.map(activity)} />
      <Chips title={t('forms.languages.label')} items={p.languages.map((l) => t(`options.language.${l}`))} />
    </>
  );
}

export default function ProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const me = useAuth((s) => s.session?.user.id);
  const profile = useRpc<Profile>('get_profile', { p_user: id });
  const isOwn = !!me && me === id;
  return (
    <Screen
      title={profile.data?.first_name ?? t('profile.title')}
      testID="screen-profile"
      right={isOwn ? <IconButton icon="edit" label={t('menu.edit')} onPress={() => router.push('/(main)/menu' as never)} testID="btn-edit-profile" /> : undefined}
    >
      <StateView
        loading={profile.isPending}
        error={profile.error}
        empty={!profile.isPending && !profile.data}
        emptyProps={{ icon: 'name', title: t('errors.not_found') }}
        onRetry={() => void profile.refetch()}
        skeleton={<SkeletonList />}
      >
        {profile.data ? <Body p={profile.data} /> : null}
      </StateView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  photos: { borderRadius: radius.card, backgroundColor: colors.surfaceHigh, flexGrow: 0 },
  block: { gap: 6 },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
