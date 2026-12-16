import React, { useState } from 'react';
import { StyleSheet, View, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Text } from '@/components/ui/Text';
import { Card } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';
import { AVATAR_KEYS } from '@/components/ui/avatars';
import { Badge } from '@/components/ui/Badge';
import { ListItem } from '@/components/ui/ListItem';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { TimelineItem } from '@/components/ui/TimelineItem';
import { PhotoPicker } from '@/components/ui/PhotoPicker';
import { confirm } from '@/components/ui/Dialog';
import { toast } from '@/components/ui/Toast';
import { MyStats } from '@/features/circle/MyStats';
import { setThemeChoice, themeChoice } from '@/theme/mode';
import { useAuth } from '@/features/auth/useAuth';
import { signOut } from '@/features/auth/api';
import { supabase } from '@/lib/supabase';
import { uploadImage } from '@/lib/storage';
import { devToolsEnabled } from '@/lib/env';
import { t, useLanguage } from '@/i18n';
import type { PickedImage } from '@/lib/media';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';

export default function Me() {
  const router = useRouter();
  const qc = useQueryClient();
  const { profile, session, refresh } = useAuth();
  const language = useLanguage((s) => s.language);
  const setLanguage = useLanguage((s) => s.setLanguage);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [photo, setPhoto] = useState<PickedImage | null>(null);
  const [uploading, setUploading] = useState(false);

  const update = async (patch: Record<string, unknown>) => {
    if (!session) return;
    const { error } = await supabase.from('profiles').update(patch as never).eq('id', session.user.id);
    if (error) toast.error(t('common.genericError'));
    else {
      toast.success(t('profile.saved'));
      await refresh();
    }
  };

  const changeLanguage = async (l: 'en' | 'ur') => {
    await setLanguage(l);
    await update({ language: l });
  };

  const uploadPhoto = async (img: PickedImage | null) => {
    setPhoto(img);
    if (!img || !session) return;
    setUploading(true);
    try {
      const path = await uploadImage('photos', session.user.id, img.uri);
      await update({ photo_path: path });
    } catch {
      toast.error(t('common.genericError'));
    } finally {
      setUploading(false);
    }
  };

  const logOut = async () => {
    if (await confirm({ title: t('profile.logOutConfirm'), message: t('profile.logOutBody'), confirmLabel: t('buttons.logOut'), icon: 'leave' })) {
      await signOut();
      qc.clear();
    }
  };

  const exportData = async () => {
    const { error } = await supabase.rpc('export_my_data');
    if (error) toast.error(t('common.genericError'));
    else toast.success(t('profile.exportDone'));
  };

  return (
    <ScreenContainer testID="screen-me">
      <Text variant="h1" accessibilityRole="header" style={{ marginBottom: spacing.lg }}>{t('profile.title')}</Text>
      <Card>
        <View style={styles.head}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('profile.avatar')} onPress={() => setAvatarOpen(true)} testID="btn-avatar">
            <Avatar avatarKey={profile?.avatar_key} size={72} photoLocked={!!profile?.photo_path} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text variant="h2">{profile?.first_name}</Text>
            <Badge label={profile?.verified ? t('profile.verified') : t('profile.notVerified')} tone={profile?.verified ? 'success' : 'warning'} icon={profile?.verified ? 'verified' : 'hourglass'} />
          </View>
        </View>
      </Card>

      <SectionHeader title={t('profile.reveal')} />
      <Card>
        <TimelineItem title={t('profile.revealNow')} subtitle={t('profile.nowSees')} icon="name" state="done" />
        <TimelineItem title={t('profile.revealDay10')} subtitle={t('profile.day10Sees')} icon="camera" state="locked" />
        <TimelineItem title={t('profile.revealDay30')} subtitle={t('profile.day30Sees')} icon="video" state="locked" last />
      </Card>

      <SectionHeader title={t('profile.photo')} subtitle={t('profile.photoHint')} />
      <PhotoPicker value={photo} onChange={uploadPhoto} uploading={uploading} />

      <SectionHeader title={t('profile.language')} />
      <SegmentedControl segments={[{ value: 'en', label: t('profile.english') }, { value: 'ur', label: t('profile.urdu') }]} value={language === 'ur' ? 'ur' : 'en'} onChange={(v) => void changeLanguage(v)} testID="seg-language" />

      <SectionHeader title={t('theme.title')} subtitle={t('theme.hint')} />
      <SegmentedControl segments={[{ value: 'dark', label: t('theme.dark') }, { value: 'light', label: t('theme.light') }, { value: 'system', label: t('theme.system') }]} value={themeChoice()} onChange={(v) => void setThemeChoice(v)} testID="seg-theme" />

      <MyStats />

      <SectionHeader title={t('profile.account')} />
      <Card>
        <ListItem icon="bellRing" accent="gold" title={t('push.inbox')} chevron onPress={() => router.push('/notifications')} testID="li-inbox" />
        <ListItem icon="bell" accent="gold" title={t('profile.notifications')} chevron onPress={() => router.push('/settings/notifications')} testID="li-notifications" />
        <ListItem icon="password" accent="orchid" title={t('profile.security')} chevron onPress={() => router.push('/settings/security')} testID="li-security" />
        <ListItem icon="safety" accent="mint" title={t('safety.center')} chevron onPress={() => router.push('/safety')} testID="li-safety" />
        <ListItem icon="crown" accent="gold" title={t('pay.title')} chevron onPress={() => router.push('/paywall')} testID="li-paywall" />
        <ListItem icon="download" accent="coral" title={t('profile.exportData')} onPress={() => void exportData()} testID="li-export" />
        {profile?.role === 'admin' || profile?.role === 'moderator' ? <ListItem icon="shield" title={t('admin.title')} chevron onPress={() => router.push('/admin')} testID="li-admin" /> : null}
        {devToolsEnabled() ? <ListItem icon="settings" title={t('profile.devTools')} chevron onPress={() => router.push('/dev')} testID="li-dev" /> : null}
        <ListItem icon="leave" title={t('buttons.logOut')} destructive onPress={() => void logOut()} testID="li-logout" />
      </Card>

      <BottomSheet visible={avatarOpen} onClose={() => setAvatarOpen(false)} title={t('profile.avatar')}>
        <View style={styles.grid}>
          {AVATAR_KEYS.map((k) => (
            <Pressable key={k} accessibilityRole="radio" accessibilityState={{ selected: profile?.avatar_key === k }} accessibilityLabel={`${t('profile.avatar')} ${k.slice(1)}`} onPress={() => { setAvatarOpen(false); void update({ avatar_key: k }); }} style={[styles.cell, profile?.avatar_key === k && styles.cellOn]}>
              <Avatar avatarKey={k} size={60} />
            </Pressable>
          ))}
        </View>
      </BottomSheet>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, justifyContent: 'center', paddingBottom: spacing.xl },
  cell: { padding: 4, borderRadius: 40, borderWidth: 2, borderColor: 'transparent' },
  cellOn: { borderColor: colors.primary },
});
