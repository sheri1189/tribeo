import type { ComponentRef } from 'react';
import type { HostInstance, ScrollView, TextInput } from 'react-native';

export type TextInputRef = ComponentRef<typeof TextInput>;
export type ViewRef = HostInstance;
export type ScrollViewRef = ComponentRef<typeof ScrollView>;
