import React, { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Crypto from 'expo-crypto';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Chip } from '@/components/ui/Chip';
import { IconButton } from '@/components/ui/IconButton';
import { ListItem } from '@/components/ui/ListItem';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { compressImage } from '@/lib/media';
import { uploadFile } from '@/lib/storage';
import { call, refresh } from '@/lib/rpc';
import { colors } from '@/theme/colors';
import { t } from '@/i18n';
import { EMOJI, type Attachment, type Message } from './types';

type Props = {
  conversationId: string;
  userId: string;
  members: { user_id: string; first_name?: string | null; username: string | null }[];
  replyTo: Message | null;
  editing: Message | null;
  onDone: () => void;
  onTyping: () => void;
};

const FILE_ACCEPT = '.pdf,.txt,.zip,.doc,.docx,application/pdf,text/plain,application/zip,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const FILE_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'application/zip',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);
const MAX_CHAT_BYTES = 26_214_400;

export function Composer({ conversationId, userId, members, replyTo, editing, onDone, onTyping }: Props) {
  const [text, setText] = useState('');
  const [editId, setEditId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState<'attach' | 'emoji' | null>(null);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recording = useAudioRecorderState(recorder);

  if ((editing?.id ?? null) !== editId) {
    setEditId(editing?.id ?? null);
    setText(editing?.body ?? '');
  }

  const mentionMatch = useMemo(() => /(?:^|\s)@([a-zA-Z0-9._]*)$/.exec(text), [text]);
  const mentionChoices = useMemo(() => {
    if (!mentionMatch || editing) return [];
    const needle = (mentionMatch[1] ?? '').toLowerCase();
    return members
      .filter((m) => m.user_id !== userId && m.username && (!needle || m.username.toLowerCase().includes(needle) || (m.first_name ?? '').toLowerCase().includes(needle)))
      .slice(0, 6);
  }, [editing, members, mentionMatch, userId]);

  const applyMention = (username: string) => {
    setText((prev) => prev.replace(/@([a-zA-Z0-9._]*)$/, `@${username} `));
  };

  const send = async (kind: Message['kind'], attachments: Attachment[] = [], body = '') => {
    const mentions = members.filter((m) => m.username && body.includes(`@${m.username}`)).map((m) => m.user_id);
    const r = await call('send_message', { p: { conversation_id: conversationId, client_id: Crypto.randomUUID(), kind, body, attachments, reply_to: replyTo?.id, mentions } });
    if (!r.ok) toast.error(r.message);
    else {
      onDone();
      await refresh('list_messages', 'my_conversations');
    }
    return r.ok;
  };

  const submit = async () => {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    if (editing) {
      const r = await call('edit_message', { p_id: editing.id, p_body: body });
      if (r.ok) {
        setText('');
        onDone();
        await refresh('list_messages', 'my_conversations');
      } else toast.error(r.message);
    } else if (await send('text', [], body)) setText('');
    setBusy(false);
  };

  const sendFile = async (kind: 'image' | 'video' | 'voice' | 'file', uri: string, ext: string, mime: string, size: number, duration?: number, fileName?: string | null) => {
    if (size > MAX_CHAT_BYTES) return toast.error(t('chat.fileTooLarge'));
    setBusy(true);
    try {
      const path = await uploadFile('chat', `${conversationId}/${userId}`, uri, ext, mime);
      await send(kind, [{ path, mime_type: mime, size_bytes: size || 1, duration_seconds: duration ?? null, file_name: fileName ?? null }]);
    } catch {
      toast.error(t('errors.upload'));
    }
    setBusy(false);
  };

  const pick = async (camera: boolean) => {
    setMenu(null);
    if (busy) return;
    if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
      toast.error(t('chat.cameraDenied'));
      return;
    }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images', 'videos'], quality: 0.8, videoMaxDuration: 60 };
    const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    const a = result.canceled ? null : result.assets[0];
    if (!a) return;
    if (a.type === 'video') return sendFile('video', a.uri, 'mp4', 'video/mp4', a.fileSize ?? 1, Math.round((a.duration ?? 0) / 1000), a.fileName ?? null);
    const small = await compressImage(a.uri, a.width, a.height);
    return sendFile('image', small.uri, 'jpg', 'image/jpeg', a.fileSize ?? 1);
  };

  const pickDocument = () => {
    setMenu(null);
    if (busy) return;
    if (Platform.OS !== 'web' || typeof document === 'undefined') {
      toast.error(t('chat.documentUnsupported'));
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = FILE_ACCEPT;
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      const mime = file.type || 'application/octet-stream';
      if (!FILE_TYPES.has(mime)) {
        toast.error(t('chat.badFileType'));
        return;
      }
      const ext = (file.name.split('.').pop() || 'pdf').toLowerCase();
      const url = URL.createObjectURL(file);
      void sendFile('file', url, ext, mime, file.size, undefined, file.name).finally(() => URL.revokeObjectURL(url));
    };
    input.click();
  };

  const record = async () => {
    if (busy) return;
    try {
      if (!recording.isRecording) {
        if (!(await requestRecordingPermissionsAsync()).granted) return toast.error(t('chat.micDenied'));
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await recorder.prepareToRecordAsync();
        recorder.record();
      } else {
        const seconds = Math.round(recording.durationMillis / 1000);
        await recorder.stop();
        await setAudioModeAsync({ allowsRecording: false });
        if (recorder.uri && seconds > 0) await sendFile('voice', recorder.uri, 'm4a', 'audio/mp4', seconds * 16000, seconds);
      }
    } catch {
      toast.error(t('errors.upload'));
    }
  };

  const context = editing ? t('chat.editingLabel') : replyTo ? `${t('chat.replyingTo')} ${replyTo.sender ?? ''}: ${replyTo.body ?? t(`chat.kind.${replyTo.kind}`)}` : null;

  return (
    <View style={styles.wrap}>
      {mentionChoices.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.mentions}>
          {mentionChoices.map((m) => (
            <Chip key={m.user_id} label={`@${m.username ?? ''}`} onPress={() => applyMention(m.username ?? '')} />
          ))}
        </ScrollView>
      ) : null}
      {context ? (
        <View style={styles.context}>
          <Text variant="caption" color="textMuted" numberOfLines={1} style={styles.flex}>{context}</Text>
          <IconButton icon="close" label={t('common.cancel')} onPress={onDone} />
        </View>
      ) : null}
      <View style={styles.row}>
        <IconButton icon="plus" label={t('chat.attach')} onPress={() => setMenu('attach')} disabled={busy} testID="btn-attach" />
        <IconButton icon="smile" label={t('chat.emoji')} onPress={() => setMenu('emoji')} disabled={busy} />
        <TextInput
          testID="composer-input"
          style={styles.input}
          value={text}
          onChangeText={(v) => {
            setText(v);
            onTyping();
          }}
          placeholder={recording.isRecording ? t('chat.recording') : busy ? t('common.loading') : t('chat.placeholder')}
          placeholderTextColor={colors.placeholder}
          multiline
          maxLength={2000}
        />
        {text.trim() ? (
          <IconButton icon="send" label={t('common.send')} onPress={() => void submit()} disabled={busy} testID="btn-send" />
        ) : (
          <IconButton icon={recording.isRecording ? 'stop' : 'mic'} label={t('chat.voice')} onPress={() => void record()} disabled={busy} testID="btn-voice" />
        )}
      </View>
      <BottomSheet visible={menu === 'attach'} onClose={() => setMenu(null)} title={t('chat.attach')}>
        <ListItem icon="camera" title={t('chat.camera')} onPress={() => void pick(true)} />
        <ListItem icon="gallery" title={t('chat.gallery')} onPress={() => void pick(false)} />
        <ListItem icon="document" title={t('chat.document')} onPress={pickDocument} />
      </BottomSheet>
      <BottomSheet visible={menu === 'emoji'} onClose={() => setMenu(null)} title={t('chat.emoji')}>
        <View style={styles.grid}>
          {EMOJI.map((e) => (
            <Pressable key={e} style={styles.emoji} onPress={() => setText((v) => v + e)}>
              <Text variant="h2">{e}</Text>
            </Pressable>
          ))}
        </View>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 4, paddingBottom: 8 },
  mentions: { gap: 8, paddingVertical: 4 },
  context: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  input: { flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: colors.surfaceRaised, color: colors.textPrimary },
  emoji: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
});
