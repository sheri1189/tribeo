import React, { useState } from 'react';
import { FlatList, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Text } from '@/components/ui/Text';
import type { DeckCard } from './api';
import { t } from '@/i18n';
import { spacing } from '@/theme/spacing';

/** AI Table Host: swipeable cards filtered by the intensity dial. */
export function DeckView({ cards }: { cards: DeckCard[] }) {
  const { width } = useWindowDimensions();
  const [level, setLevel] = useState<'1' | '2' | '3'>('1');
  const shown = cards.filter((c) => String(c.intensity) === level);
  const cardWidth = width - spacing.xl * 2;
  return (
    <View style={{ gap: spacing.md }} testID="deck">
      <SectionHeader title={t('season.deck')} subtitle={t('season.deckSub')} />
      <SegmentedControl segments={[{ value: '1', label: t('season.level.easy') }, { value: '2', label: t('season.level.medium') }, { value: '3', label: t('season.level.deep') }]} value={level} onChange={setLevel} testID="seg-intensity" />
      <FlatList
        key={level}
        horizontal
        data={shown}
        keyExtractor={(c) => c.id}
        snapToInterval={cardWidth + spacing.md}
        decelerationRate="fast"
        showsHorizontalScrollIndicator={false}
        ItemSeparatorComponent={() => <View style={{ width: spacing.md }} />}
        renderItem={({ item, index }) => (
          <View style={{ width: cardWidth }}>
            <Card glow style={styles.card}>
              <Badge label={`${index + 1}/${shown.length} · ${t(`season.type.${item.type}`)} · ${t('season.minutes', { n: item.duration_min })}`} tone="primary" />
              <Text variant="h2">{item.title}</Text>
              <Text variant="body" color="textSecondary">{item.body}</Text>
            </Card>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({ card: { minHeight: 200, gap: spacing.md } });
