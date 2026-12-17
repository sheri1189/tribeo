import React, { useEffect } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { Skeleton } from '@/components/ui/Skeleton';
import { SECTIONS, type Card } from '@/features/discover/model';
import { SwipeDeck } from '@/features/discover/SwipeDeck';
import { loadSavedFilters, useDeck, useFilters } from '@/features/discover/useDeck';
import { t } from '@/i18n';

export default function Discover() {
  const router = useRouter();
  const deck = useDeck();
  const section = useFilters((s) => s.section);
  const setSection = useFilters((s) => s.setSection);
  useEffect(() => {
    void loadSavedFilters();
  }, []);

  const go = (path: string) => router.push(path as never);
  const open = (c: Card) => router.push({ pathname: '/(main)/profile/[id]', params: { id: c.user_id } } as never);
  const top = deck.cards[0];

  return (
    <Screen
      title={t('tabs.discover')}
      back={false}
      scroll={false}
      edges={{ bottom: false }}
      testID="screen-discover"
      right={
        <>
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
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  sections: { gap: 8 },
  deck: { flex: 1 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 8 },
  action: { flex: 1 },
});
