import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { MeetupScreen } from '@/features/season/MeetupScreen';

export default function Meetup() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <MeetupScreen id={id} />;
}
