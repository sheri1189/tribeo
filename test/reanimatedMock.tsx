/* Minimal Reanimated stand-in for Jest: just the APIs the app uses, no native worklets runtime. */
import React from 'react';
import { View, Text, ScrollView, Image } from 'react-native';

const sv = <T,>(v: T) => ({ value: v });
const passthrough = <T,>(v: T) => v;
const layoutAnim = () => ({ duration: () => layoutAnim(), delay: () => layoutAnim(), springify: () => layoutAnim() });

const Animated = { View, Text, ScrollView, Image, createAnimatedComponent: <C,>(c: C) => c };

module.exports = {
  __esModule: true,
  default: Animated,
  ...Animated,
  useSharedValue: sv,
  useAnimatedStyle: (fn: () => object) => fn(),
  useDerivedValue: (fn: () => unknown) => ({ value: fn() }),
  withTiming: passthrough,
  withSpring: passthrough,
  withDelay: (_d: number, v: unknown) => v,
  withRepeat: passthrough,
  withSequence: (...v: unknown[]) => v[v.length - 1],
  interpolateColor: (_v: number, _i: number[], o: string[]) => o[0],
  interpolate: (_v: number, _i: number[], o: number[]) => o[0],
  runOnJS: <F,>(f: F) => f,
  useReducedMotion: () => true,
  Easing: { out: passthrough, in: passthrough, inOut: passthrough, quad: 1, cubic: 1, linear: 1, ease: 1 },
  FadeInUp: layoutAnim(),
  FadeOutUp: layoutAnim(),
  FadeIn: layoutAnim(),
  FadeOut: layoutAnim(),
  Layout: layoutAnim(),
  React,
};
