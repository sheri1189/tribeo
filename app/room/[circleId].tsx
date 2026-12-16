import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { VideoRoom } from '@/features/video/VideoRoom';

export default function Room() {
  const { circleId, mode } = useLocalSearchParams<{ circleId: string; mode?: string }>();
  return <VideoRoom circleId={circleId} mode={mode === 'audio' ? 'audio' : 'video'} />;
}
