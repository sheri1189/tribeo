import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Avatar, Badge, Banner, BottomSheet, Button, Card, Checkbox, Chip, ChipGroup, DatePickerField, Divider, EmptyState, IconButton, ListItem,
  Loader, OTPInput, PasswordInput, PasswordStrength, PhotoPicker, ProgressBar, SearchField, SegmentedControl, SelectField, SectionHeader,
  Skeleton, Slider, StatTile, Switch, Text, TextArea, TextField, TimelineItem, VoiceRecorder, confirm, toast,
} from '@/components/ui';
import { AuthLayout } from '@/features/auth/AuthLayout';
import type { PickedImage } from '@/lib/media';
import { t } from '@/i18n';

/** Visual QA reference for every component and state. Development builds only; labels are intentionally English. */
export default function UiKit() {
  const router = useRouter();
  const [text, setText] = useState('');
  const [pw, setPw] = useState('');
  const [bio, setBio] = useState('');
  const [dob, setDob] = useState('');
  const [sel, setSel] = useState('');
  const [chips, setChips] = useState<string[]>(['coffee']);
  const [on, setOn] = useState(true);
  const [seg, setSeg] = useState<'a' | 'b'>('a');
  const [range, setRange] = useState([21, 40]);
  const [otp, setOtp] = useState('');
  const [photo, setPhoto] = useState<PickedImage | null>(null);
  const [sheet, setSheet] = useState(false);

  return (
    <AuthLayout title={t('uikit.title')} subtitle={t('uikit.subtitle')} onBack={() => router.back()} testID="screen-ui-kit">
      <SectionHeader title="Buttons" />
      <Button title="Primary" leadingIcon="check" onPress={() => toast.success('Success toast')} />
      <Button title="Secondary" variant="secondary" onPress={() => toast.info('Info toast')} />
      <Button title="Ghost" variant="ghost" onPress={() => toast.error('Error toast')} />
      <Button title="Danger" variant="danger" onPress={() => void confirm({ title: 'Delete this?', message: 'This cannot be undone.', destructive: true })} />
      <Button title="Loading" loading />
      <Button title="Disabled" disabled />
      <IconButton icon="heart" label="Heart" filled />

      <SectionHeader title="Fields" />
      <TextField label="Default" value={text} onChangeValue={setText} placeholder="name@example.com" icon="email" helper="Helper text" clearable />
      <TextField label="Error" value="abc" onChangeValue={() => undefined} error="Enter a valid email address." icon="email" />
      <TextField label="Success" value="name@example.com" onChangeValue={() => undefined} success icon="email" />
      <TextField label="Disabled" value="Read only" onChangeValue={() => undefined} disabled icon="name" />
      <PasswordInput value={pw} onChangeValue={setPw} />
      <PasswordStrength password={pw} />
      <TextArea label="About you" value={bio} onChangeValue={setBio} maxLength={280} />
      <DatePickerField value={dob} onChangeValue={setDob} />
      <SelectField label="Gender" value={sel} onChangeValue={setSel} options={[{ value: 'w', label: 'Woman' }, { value: 'm', label: 'Man' }]} placeholder="Select gender" />
      <SearchField placeholder="Search interests" onSearch={() => undefined} />
      <OTPInput value={otp} onChangeValue={setOtp} onResend={() => undefined} />

      <SectionHeader title="Selection" />
      <ChipGroup label="Interests" value={chips} onChangeValue={setChips} max={3} options={['coffee', 'hiking', 'music', 'cricket'].map((v) => ({ value: v, label: v }))} />
      <Chip label="Soft chip" tone="soft" />
      <Checkbox checked={on} onChange={setOn} label="Checkbox" />
      <Switch value={on} onChange={setOn} label="Switch" description="With a description" />
      <SegmentedControl segments={[{ value: 'a', label: 'Indoor' }, { value: 'b', label: 'Outdoor' }]} value={seg} onChange={setSeg} />
      <Slider label="Age range" min={18} max={65} value={range} onChange={setRange} />

      <SectionHeader title="Display" />
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Avatar name="Emily Carter" />
        <Avatar name="Sam" verified />
        <Avatar />
        <Badge label="Primary" />
        <Badge label="Verified" tone="accent" icon="verified" />
        <Badge label="Full" tone="danger" />
      </View>
      <Card>
        <ListItem icon="settings" title="List item" subtitle="Subtitle" chevron onPress={() => setSheet(true)} />
        <ListItem icon="trash" title="Destructive" destructive onPress={() => undefined} />
      </Card>
      <StatTile icon="users" value="12" label="Friends" />
      <TimelineItem icon="check" title="Timeline item" subtitle="Done" state="done" />
      <ProgressBar progress={0.4} label="Progress" />
      <Divider label={t('common.or')} />
      <PhotoPicker value={photo} onChange={setPhoto} />
      <VoiceRecorder onSubmit={() => toast.success('Recorded')} />
      <Banner message="Info banner" />
      <Banner tone="success" message="Success banner" />
      <Banner tone="warning" message="Warning banner" />
      <Banner tone="error" message="Error banner" />
      <Banner tone="offline" message="Offline banner" />
      <EmptyState icon="inbox" title="Nothing here yet" message="Empty state with an action." actionLabel={t('common.retry')} onAction={() => undefined} />
      <Skeleton height={72} />
      <Loader />
      <BottomSheet visible={sheet} onClose={() => setSheet(false)} title="Bottom sheet">
        <Text variant="body">Sheet content</Text>
      </BottomSheet>
    </AuthLayout>
  );
}
