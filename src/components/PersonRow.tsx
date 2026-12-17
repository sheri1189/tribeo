import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Avatar } from '@/components/ui/Avatar';
import { Text } from '@/components/ui/Text';
import { useSignedUrl } from '@/features/onboarding/photos';

export type PersonSummary = { user_id: string; first_name: string | null; username: string | null; photo: string | null; verified: boolean };

export function PersonAvatar({ person, size = 48 }: { person: Pick<PersonSummary, 'photo' | 'first_name' | 'verified'>; size?: number }) {
  const uri = useSignedUrl('photos', person.photo ?? undefined);
  return <Avatar uri={uri} name={person.first_name} size={size} verified={person.verified} />;
}

/** A person in a list; tapping opens their profile. `trailing` holds the row's actions. */
export function PersonRow({ person, subtitle, trailing, onPress }: { person: PersonSummary; subtitle?: string; trailing?: React.ReactNode; onPress?: () => void }) {
  const router = useRouter();
  return (
    <View style={styles.row} testID={`person-${person.user_id}`}>
      <Pressable
        style={styles.main}
        accessibilityRole="button"
        accessibilityLabel={person.first_name ?? person.username ?? ''}
        onPress={onPress ?? (() => router.push({ pathname: '/(main)/profile/[id]', params: { id: person.user_id } } as never))}
      >
        <PersonAvatar person={person} />
        <View style={styles.text}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {person.first_name ?? person.username}
          </Text>
          <Text variant="caption" color="textMuted" numberOfLines={1}>
            {subtitle ?? (person.username ? `@${person.username}` : '')}
          </Text>
        </View>
      </Pressable>
      {trailing}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 64 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  text: { flex: 1, gap: 2 },
});
