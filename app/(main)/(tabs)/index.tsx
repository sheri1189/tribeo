import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { ListItem } from '@/components/ui/ListItem';
import { Skeleton } from '@/components/ui/Skeleton';
import { toast } from '@/components/ui/Toast';
import { SECTIONS, type Card } from '@/features/discover/model';
import { SwipeDeck } from '@/features/discover/SwipeDeck';
import { loadSavedFilters, useDeck, useFilters } from '@/features/discover/useDeck';
import { FriendRequestSheet } from '@/features/social/RelationActions';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { call } from '@/lib/rpc';
import { t } from '@/i18n';

const NOT_INTERESTED_REASONS = ['not_my_vibe', 'too_far', 'inactive', 'other'] as const;

export default function Discover() {
  const router = useRouter();
  const deck = useDeck();
  const section = useFilters((s) => s.section);
  const setSection = useFilters((s) => s.setSection);
  const [requestFor, setRequestFor] = useState<Card | null>(null);
  const [feedbackFor, setFeedbackFor] = useState<Card | null>(null);
  const shownIds = useRef(new Set<string>());

  useEffect(() => {
    void loadSavedFilters();
  }, []);

  const go = (path: string) => router.push(path as never);
  const open = (c: Card) => router.push({ pathname: '/(main)/profile/[id]', params: { id: c.user_id } } as never);
  const top = deck.cards[0];

  useEffect(() => {
    if (!top || shownIds.current.has(top.user_id)) return;
    shownIds.current.add(top.user_id);
    void call('record_interaction', { p_target: top.user_id, p_action: 'shown' });
  }, [top]);

  const sendNotInterested = async (card: Card, reason: string) => {
    setFeedbackFor(null);
    deck.remove(card.user_id);
    const r = await call('record_interaction', { p_target: card.user_id, p_action: 'not_interested', p_reason: reason });
    if (!r.ok) {
      toast.error(r.message);
    } else {
      toast.info(t('discover.feedbackSaved'));
    }
  };

  return (
    <Screen
      title={t('tabs.discover')}
      back={false}
      scroll={false}
      edges={{ bottom: false }}
      testID="screen-discover"
      right={
        <>
          <NotificationBell />
          <IconButton icon="heart" label={t('saved.title')} onPress={() => go('/(main)/saved')} testID="btn-saved" />
          <IconButton icon="search" label={t('filters.title')} onPress={() => go('/(main)/filters')} testID="btn-filters" />
          <IconButton icon="name" label={t('menu.title')} onPress={() => go('/(main)/menu')} testID="btn-menu" />
        </>
      }
    >
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sections}>
          {SECTIONS.map((s) => (
            <Chip key={s} testID={`section-${s}`} label={t(`discover.section.${s}`)} selected={s === section} onPress={() => setSection(s)} />
          ))}
        </ScrollView>
      </View>
      <View style={styles.deck}>
        <StateView loading={deck.loading} error={deck.cards.length ? null : deck.error} onRetry={() => void deck.reload()} skeleton={<Skeleton height={360} />}>
          {top ? (
            <SwipeDeck cards={deck.cards} onOpen={open} onSwipe={(c, a) => void deck.act(c, a)} />
          ) : (
            <EmptyState icon="compass" title={t('discover.empty.title')} message={t('discover.empty.message')} actionLabel={t('filters.title')} onAction={() => go('/(main)/filters')} testID="state-empty" />
          )}
        </StateView>
      </View>
      <View style={styles.actions}>
        <IconButton icon="undo" label={t('discover.undo')} onPress={() => void deck.undo()} testID="btn-undo" />
        <View style={styles.action}>
          <Button title={t('discover.skip')} leadingIcon="close" variant="secondary" size="md" disabled={!top} onPress={() => top && void deck.act(top, 'skipped')} testID="btn-skip" />
        </View>
        <View style={styles.action}>
          <Button title={t('discover.save')} leadingIcon="heart" size="md" disabled={!top} onPress={() => top && void deck.act(top, 'saved')} testID="btn-save" />
        </View>
        <IconButton icon="userAdd" label={t('social.addFriend')} filled disabled={!top} onPress={() => top && setRequestFor(top)} testID="btn-friend-request" />
        <IconButton icon="more" label={t('discover.notInterested')} disabled={!top} onPress={() => top && setFeedbackFor(top)} testID="btn-not-interested" />
      </View>

      {requestFor ? (
        <FriendRequestSheet
          userId={requestFor.user_id}
          name={requestFor.first_name}
          visible
          onClose={() => setRequestFor(null)}
          onSent={() => deck.remove(requestFor.user_id)}
        />
      ) : null}

      <BottomSheet visible={!!feedbackFor} onClose={() => setFeedbackFor(null)} title={t('discover.notInterested')}>
        <View style={styles.reasons}>
          {NOT_INTERESTED_REASONS.map((r) => (
            <ListItem
              key={r}
              icon="info"
              title={t(`discover.notInterestedReasons.${r}`)}
              chevron
              onPress={() => feedbackFor && void sendNotInterested(feedbackFor, r)}
              testID={`not-interested-${r}`}
            />
          ))}
        </View>
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  sections: { gap: 8 },
  deck: { flex: 1 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingBottom: 8 },
  action: { flex: 1 },
  reasons: { gap: 4 },
});
