import React, { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { Banner } from '@/components/ui/Banner';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListItem } from '@/components/ui/ListItem';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Text } from '@/components/ui/Text';
import { TextArea } from '@/components/ui/TextArea';
import { TextField } from '@/components/ui/TextField';
import { toast } from '@/components/ui/Toast';
import { StateView } from '@/components/StateView';
import { SosButton } from '@/features/safety/SosButton';
import { directionsUrl } from '@/lib/maps';
import { haptics } from '@/lib/haptics';
import { checkInErrorKey, parseCheckInCode, useMeetup, useSeasonActions, type Meetup } from './api';
import { DeckView } from './DeckView';
import i18n, { t } from '@/i18n';
import { radius, spacing } from '@/theme/spacing';

const RATINGS = ['1', '2', '3', '4', '5'] as const;
type Rating = (typeof RATINGS)[number];

function CheckIn({ meetup }: { meetup: Meetup }) {
  const { checkIn } = useSeasonActions();
  const [code, setCode] = useState('');
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [permission, requestPermission] = useCameraPermissions();

  const submit = async (value: string) => {
    setError(undefined);
    let coords: { lat?: number; lng?: number } = {};
    // Location is only requested when the café has coordinates to compare against.
    if (meetup.cafe?.lat != null) {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (granted) {
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }).catch(() => null);
        if (pos) coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      }
    }
    checkIn.mutate(
      { id: meetup.id, code: parseCheckInCode(value), ...coords },
      { onSuccess: () => { haptics.success(); toast.success(t('season.checkedIn')); }, onError: (e) => setError(t(checkInErrorKey(e.message))) },
    );
  };

  const scan = async () => {
    const ok = permission?.granted || (await requestPermission()).granted;
    if (ok) setScanning(true);
    else setError(t('season.cameraDenied'));
  };

  return (
    <Card glow>
      <View style={{ gap: spacing.md }}>
        <Text variant="h3">{t('season.checkIn')}</Text>
        {error ? <Banner tone="error" message={error} /> : null}
        <Button title={t('season.scan')} leadingIcon="qr" onPress={() => void scan()} testID="btn-scan" />
        <TextField label={t('season.code')} placeholder={t('season.codePlaceholder')} icon="key" value={code} onChangeValue={setCode} autoCapitalize="characters" autoCorrect={false} testID="checkin-code" />
        <Button leadingIcon="map" title={t('season.checkIn')} variant="secondary" onPress={() => void submit(code)} loading={checkIn.isPending} disabled={!code.trim()} testID="btn-check-in" />
      </View>
      <BottomSheet visible={scanning} onClose={() => setScanning(false)} title={t('season.scan')}>
        <View style={styles.scanner}>
          {scanning ? (
            <CameraView style={StyleSheet.absoluteFill} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={({ data }) => { setScanning(false); void submit(data); }} />
          ) : null}
        </View>
      </BottomSheet>
    </Card>
  );
}

function Reflection({ id }: { id: string }) {
  const { reflect } = useSeasonActions();
  const [mood, setMood] = useState<Rating>('4');
  const [safety, setSafety] = useState<Rating>('5');
  const [note, setNote] = useState('');
  const segments = RATINGS.map((v) => ({ value: v, label: v }));
  return (
    <Card>
      <View style={{ gap: spacing.md }}>
        <Text variant="h3">{t('season.reflect')}</Text>
        <Text variant="label" color="textSecondary">{t('season.mood')}</Text>
        <SegmentedControl segments={segments} value={mood} onChange={setMood} testID="seg-mood" />
        <Text variant="label" color="textSecondary">{t('season.safety')}</Text>
        <SegmentedControl segments={segments} value={safety} onChange={setSafety} testID="seg-safety" />
        <TextArea label={t('season.note')} placeholder={t('season.notePlaceholder')} value={note} onChangeValue={setNote} maxLength={500} minLines={2} />
        <Button leadingIcon="send" title={t('season.sendReflection')} loading={reflect.isPending} testID="btn-reflect"
          onPress={() => reflect.mutate({ id, mood: Number(mood), safety: Number(safety), note: note.trim() }, { onSuccess: () => toast.success(t('season.thanks')), onError: () => toast.error(t('common.genericError')) })} />
      </View>
    </Card>
  );
}

export function MeetupScreen({ id }: { id: string }) {
  const router = useRouter();
  const q = useMeetup(id);
  const { voteSlot, rsvp } = useSeasonActions();
  const m = q.data;
  const fail = () => toast.error(t('common.genericError'));
  const started = !!m?.scheduled_at && (m.check_in_open || m.status === 'completed');

  return (
    <AuthLayout title={m ? t('season.week', { n: m.week, theme: m.theme }) : t('season.title')} onBack={() => router.back()} testID="screen-meetup">
      <StateView loading={q.isLoading} error={q.error} onRetry={() => void q.refetch()}>
        {m?.status === 'voting' ? (
          <>
            <SectionHeader title={t('season.pickSlot')} subtitle={t('season.pickSlotSub')} />
            <Card>
              {m.options.map((o) => (
                <ListItem key={o.id} icon={m.my_vote === o.id ? 'success' : 'calendar'} title={new Date(o.at).toLocaleString(i18n.language)}
                  subtitle={[o.cafe_name, t('season.voteCount', { n: o.votes })].filter(Boolean).join(' · ')}
                  onPress={() => voteSlot.mutate({ id, option: o.id }, { onError: fail })} testID={`option-${o.id}`} />
              ))}
            </Card>
          </>
        ) : null}

        {m && m.cafe && m.status !== 'voting' ? (
          <>
            <Card>
              <ListItem icon="cafe" title={m.cafe.name} subtitle={[m.cafe.address, m.cafe.offer].filter(Boolean).join(' · ')} />
              <ListItem icon="calendar" title={new Date(m.scheduled_at!).toLocaleString(i18n.language)} subtitle={t('season.going', { n: m.going })} />
              <ListItem icon="directions" title={t('season.directions')} chevron onPress={() => void Linking.openURL(directionsUrl(m.cafe!))} />
            </Card>
            {m.status === 'confirmed' ? (
              <SegmentedControl
                segments={[{ value: 'going', label: t('season.rsvp.going') }, { value: 'maybe', label: t('season.rsvp.maybe') }, { value: 'no', label: t('season.rsvp.no') }]}
                value={m.my_rsvp ?? 'maybe'} onChange={(v) => rsvp.mutate({ id, response: v }, { onError: fail })} testID="seg-rsvp"
              />
            ) : null}
            {m.checked_in ? <Banner tone="success" message={t('season.checkedIn')} /> : m.check_in_open ? <CheckIn meetup={m} /> : m.status === 'confirmed' ? <Banner tone="info" message={t('season.checkInLater')} /> : null}
            {m.deck ? <DeckView cards={m.deck.cards} /> : null}
            {started && !m.reflected ? <Reflection id={id} /> : null}
            <SosButton meetupId={id} />
          </>
        ) : null}
      </StateView>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({ scanner: { height: 320, borderRadius: radius.card, overflow: 'hidden', marginBottom: spacing.xl } });
