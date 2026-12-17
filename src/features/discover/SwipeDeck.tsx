import React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { Badge } from '@/components/ui/Badge';
import { haptics } from '@/lib/haptics';
import { fill } from '@/theme/spacing';
import { t } from '@/i18n';
import { ProfileCard } from './ProfileCard';
import type { Card } from './model';

const THRESHOLD = 110;

function SwipeCard({ card, onOpen, onSwipe }: { card: Card; onOpen: () => void; onSwipe: (a: 'skipped' | 'saved') => void }) {
  const { width } = useWindowDimensions();
  const x = useSharedValue(0);
  const done = (action: 'skipped' | 'saved') => {
    haptics.light();
    onSwipe(action);
  };

  const pan = Gesture.Pan()
    .activeOffsetX([-16, 16])
    .onUpdate((e) => {
      x.value = e.translationX;
    })
    .onEnd((e) => {
      if (Math.abs(e.translationX) < THRESHOLD) {
        x.value = withSpring(0);
        return;
      }
      const action = e.translationX > 0 ? 'saved' : 'skipped';
      x.value = withTiming(Math.sign(e.translationX) * width * 1.4, { duration: 180 }, () => runOnJS(done)(action));
    });

  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { rotate: `${x.value / 25}deg` }] }));
  const saveStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, x.value / THRESHOLD)) }));
  const skipStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, -x.value / THRESHOLD)) }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.fill, style]}>
        <ProfileCard card={card} onOpen={onOpen} />
        <Animated.View style={[styles.stamp, styles.left, saveStyle]} pointerEvents="none">
          <Badge label={t('discover.save')} icon="heart" tone="success" />
        </Animated.View>
        <Animated.View style={[styles.stamp, styles.right, skipStyle]} pointerEvents="none">
          <Badge label={t('discover.skip')} icon="close" tone="danger" />
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

/** Swipe right to save, left to skip. Swiping never sends a friend request. */
export function SwipeDeck({ cards, onOpen, onSwipe }: { cards: Card[]; onOpen: (c: Card) => void; onSwipe: (c: Card, a: 'skipped' | 'saved') => void }) {
  const [top, next] = cards;
  if (!top) return null;
  return (
    <View style={styles.fill}>
      {next ? (
        <View style={[fill, styles.behind]} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <ProfileCard key={next.user_id} card={next} onOpen={() => undefined} />
        </View>
      ) : null}
      <SwipeCard key={top.user_id} card={top} onOpen={() => onOpen(top)} onSwipe={(a) => onSwipe(top, a)} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  behind: { transform: [{ scale: 0.95 }], opacity: 0.6 },
  stamp: { position: 'absolute', top: 28 },
  left: { left: 20 },
  right: { right: 20 },
});
