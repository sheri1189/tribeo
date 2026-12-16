import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { z } from 'zod';
import {
  AnswerCard, Avatar, AVATAR_KEYS, Badge, Banner, BottomSheet, Button, Card, Checkbox, Chip, ChipGroup, CircleRing, confirm,
  DatePickerField, Divider, EmptyState, FormField, IconButton, ListItem, LockedAnswerCard, MemberSeat, OTPInput, PasswordInput,
  PasswordStrength, PhoneInput, PhotoPicker, ProgressArc, ProgressBar, PromptCard, ScreenContainer, SearchField, SectionHeader,
  SegmentedControl, SelectField, Skeleton, SkeletonList, Slider, Switch, Text, TextArea, TextField, TimelineItem, toast,
  VoiceRecorder, initialPhone, type PhoneValue,
} from '@/components/ui';
import { LANGUAGES } from '@/lib/constants';
import { useAppForm } from '@/lib/form/useAppForm';
import { useFormChain } from '@/lib/form/useFormChain';
import type { PickedImage } from '@/lib/media';
import { t, useLanguage } from '@/i18n';

const schema = z.object({
  firstName: z.string().min(2, t('forms.nameInvalid')).max(30),
  email: z.string().email(t('forms.email.invalid')),
  password: z.string().min(8, t('password.tooShort')),
});
type DemoForm = z.infer<typeof schema>;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 12 }} testID={`kit-${title}`}>
      <SectionHeader title={title} />
      {children}
    </View>
  );
}

const MEMBERS = ['Emily', 'Michael', 'Sarah', 'Daniel', 'Maya', 'Ryan'].map((name, i) => ({ id: `m${i}`, name, avatarKey: `a${i * 2 + 1}`, answered: i % 2 === 0, isYou: i === 0 }));
const INTERESTS = ['Hiking', 'Specialty coffee', 'Photography', 'Board games', 'Poetry', 'Cricket', 'Baking', 'Film'].map((l) => ({ value: l.toLowerCase(), label: l }));
const CITIES = ['New York', 'Los Angeles', 'Chicago', 'Austin', 'Seattle', 'Boston'].map((c) => ({ value: c.toLowerCase(), label: c }));

export default function UiKit() {
  const lang = useLanguage();
  const [load, setLoad] = useState(false);
  const form = useAppForm<DemoForm>(schema, { defaultValues: { firstName: '', email: '', password: '' } });
  const chain = useFormChain(['firstName', 'email', 'password'] as const);
  const pw = form.watch('password');

  const [phone, setPhone] = useState<PhoneValue>(initialPhone());
  const [otp, setOtp] = useState('');
  const [otpErr, setOtpErr] = useState<string | undefined>();
  const [dob, setDob] = useState('');
  const [city, setCity] = useState('');
  const [interests, setInterests] = useState<string[]>(['hiking', 'film']);
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<PickedImage | null>(null);
  const [check, setCheck] = useState(true);
  const [sw, setSw] = useState(true);
  const [age, setAge] = useState([24, 34]);
  const [seg, setSeg] = useState<'a' | 'b' | 'c'>('a');
  const [sheet, setSheet] = useState(false);

  return (
    <ScreenContainer>
      <View style={{ gap: 4 }}>
        <IconButton icon="chevronLeft" label={t('a11y.back')} onPress={() => router.back()} />
        <Text variant="display">{t('uikit.title')}</Text>
        <Text color="textSecondary">{t('uikit.subtitle')}</Text>
      </View>

      <Section title="Language">
        <SegmentedControl segments={LANGUAGES.map((l) => ({ value: l.code, label: l.native }))} value={lang.language} onChange={(v) => void lang.setLanguage(v)} />
      </Section>

      <Section title="Buttons">
        <Button title="Primary" />
        <Button title="Primary + icon" leadingIcon="sparkles" trailingIcon="chevronRight" />
        <Button title="Secondary" variant="secondary" />
        <Button title="Ghost" variant="ghost" />
        <Button title="Danger" variant="danger" leadingIcon="trash" />
        <Button title="Loading" loading={load} onPress={() => { setLoad(true); setTimeout(() => setLoad(false), 1500); }} />
        <Button title="Disabled" disabled />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button title="Medium" size="md" fullWidth={false} />
          <Button title="Small" size="sm" fullWidth={false} variant="secondary" />
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <IconButton icon="more" label="More options" filled />
          <IconButton icon="share" label="Share" filled color="primary" />
          <IconButton icon="trash" label="Delete" filled color="danger" />
          <IconButton icon="close" label="Disabled close" filled disabled />
        </View>
      </Section>

      <Section title="Text fields">
        <FormField control={form.control} name="firstName" icon="name" label={t('forms.firstName.label')} placeholder={t('forms.firstName.placeholder')} helper={t('forms.firstName.helper')} autoCapitalize="words" textContentType="givenName" showSuccess {...chain.props('firstName')} />
        <FormField control={form.control} name="email" icon="email" label={t('forms.email.label')} placeholder={t('forms.email.placeholder')} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" normalize={(v) => v.trim().toLowerCase()} showSuccess clearable {...chain.props('email')} />
        <FormField control={form.control} name="password" component={PasswordInput} mode="new" {...chain.props('password')} />
        <PasswordStrength password={pw} />
        <Button title="Validate demo form" variant="secondary" onPress={form.handleSubmit(() => toast.success('Form is valid'), chain.onInvalid)} />
        <TextField label="Filled" icon="name" value="Emily" onChangeValue={() => undefined} />
        <TextField label="Error" icon="email" value="not-an-email" onChangeValue={() => undefined} error={t('forms.email.invalid')} />
        <TextField label="Success" icon="email" value="name@example.com" onChangeValue={() => undefined} success />
        <TextField label="Disabled" icon="name" value="Locked" onChangeValue={() => undefined} disabled />
        <TextField label="Read-only" icon="city" value="New York" onChangeValue={() => undefined} readOnly />
        <TextField label="Loading" icon="search" value="Checking…" onChangeValue={() => undefined} loading />
        <PasswordInput label={t('forms.confirmPassword.label')} placeholder={t('forms.confirmPassword.placeholder')} value="" onChangeValue={() => undefined} mode="new" error={t('forms.confirmPassword.mismatch')} />
        <SearchField placeholder={t('forms.interestSearch.placeholder')} onSearch={() => undefined} />
        <TextArea label={t('forms.answer.label')} placeholder={t('forms.answer.placeholder')} value={text} onChangeValue={setText} maxLength={280} icon="quote" />
      </Section>

      <Section title="Phone, OTP, date, select">
        <PhoneInput value={phone} onChangeValue={setPhone} />
        <OTPInput value={otp} onChangeValue={(v) => { setOtp(v); setOtpErr(undefined); }} onComplete={(c) => c !== '123456' && setOtpErr(t('otp.wrong'))} error={otpErr} onResend={() => toast.info('Code sent')} onChangeNumber={() => toast.info('Change number')} />
        <OTPInput value="123456" onChangeValue={() => undefined} success testID="otp-success" />
        <DatePickerField value={dob} onChangeValue={setDob} label={t('forms.dob.label')} />
        <SelectField label={t('forms.city.label')} placeholder={t('forms.city.placeholder')} helper={t('forms.city.helper')} options={CITIES} value={city} onChangeValue={setCity} />
      </Section>

      <Section title="Chips, toggles, slider">
        <ChipGroup label="Interests" options={INTERESTS} value={interests} onChangeValue={setInterests} max={12} searchable allowCustom />
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Chip label="Default" onPress={() => undefined} />
          <Chip label="Selected" selected onPress={() => undefined} />
          <Chip label="Disabled" disabled onPress={() => undefined} />
          <Chip label="Soft" tone="soft" />
        </View>
        <Checkbox checked={check} onChange={setCheck} label="I accept the Terms of Service" />
        <Checkbox checked={false} onChange={() => undefined} label="Required consent" error="You need to accept this to continue." />
        <Switch value={sw} onChange={setSw} label="Daily prompt reminder" description="Delivered at your chosen time" />
        <Switch value={false} onChange={() => undefined} label="Disabled switch" disabled />
        <Slider label="Age range" min={18} max={60} value={age} onChange={setAge} format={(v) => `${v[0]}–${v[1]}`} />
        <SegmentedControl segments={[{ value: 'a', label: 'Easy' }, { value: 'b', label: 'Medium' }, { value: 'c', label: 'Deep' }]} value={seg} onChange={setSeg} />
      </Section>

      <Section title="Avatars & circle">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {AVATAR_KEYS.map((k, i) => (
            <Avatar key={k} avatarKey={k} size={52} memberIndex={i} />
          ))}
          <Avatar avatarKey="a3" size={52} photoLocked />
        </View>
        <View style={{ alignItems: 'center' }}>
          <CircleRing members={MEMBERS} size={300}>
            <Text variant="h1" tabular>Day 7</Text>
            <Text variant="caption" color="textMuted">of 30</Text>
          </CircleRing>
        </View>
        <MemberSeat name="Michael" avatarKey="a3" index={1} sharedInterests={['Hiking', 'Coffee', 'Film']} whyFit="You both light up about early-morning trails." />
        <MemberSeat name="Waiting…" index={2} revealed={false} />
      </Section>

      <Section title="Prompt & answers">
        <PromptCard text="What's a tiny thing that made you smile this week?" day={7} hostName="Maya" theme="Light & Lovely" cta="Answer to unlock" onPress={() => toast.info('Open composer')} />
        <LockedAnswerCard name="Michael" avatarKey="a3" index={1} answered />
        <LockedAnswerCard name="Sarah" avatarKey="a5" index={2} answered={false} />
        <AnswerCard name="Maya" avatarKey="a9" index={4} kind="text" body="The smell of rain on the way to work." reveal onAppreciate={() => toast.success('Note sent')} />
        <AnswerCard name="Ryan" avatarKey="a11" index={5} kind="text" body="Found my old baseball glove in the attic." isLate />
      </Section>

      <Section title="Media">
        <VoiceRecorder onSubmit={() => toast.success('Voice note ready')} />
        <PhotoPicker value={photo} onChange={setPhoto} />
      </Section>

      <Section title="Progress & timeline">
        <ProgressBar progress={0.6} label="Onboarding" />
        <View style={{ alignItems: 'center' }}>
          <ProgressArc progress={7 / 30} size={140} label="Day 7 of 30">
            <Text variant="h1" tabular>7</Text>
            <Text variant="caption" color="textMuted">days in</Text>
          </ProgressArc>
        </View>
        <TimelineItem title="Circle formed" subtitle="You met your five" icon="users" state="done" />
        <TimelineItem title="Daily ritual" subtitle="Day 7 of 30" icon="sparkles" state="current" badge="Now" />
        <TimelineItem title="Group video" subtitle="Unlocks on Day 30" icon="video" state="locked" last />
      </Section>

      <Section title="Cards, lists, badges">
        <Card>
          <Text variant="h3">Plain card</Text>
          <Text variant="bodySmall" color="textSecondary">Layered surface with a 1px border and a soft sheen.</Text>
        </Card>
        <Card raised glow>
          <Text variant="h3">Glow card</Text>
          <Text variant="bodySmall" color="textSecondary">Glow is reserved for primary/celebration moments.</Text>
        </Card>
        <Card>
          <ListItem icon="bell" title="Notifications" subtitle="Prompt drops and nudges" chevron onPress={() => undefined} />
          <Divider />
          <ListItem icon="safety" title="Safety Center" chevron onPress={() => undefined} />
          <Divider />
          <ListItem icon="trash" title="Delete account" destructive onPress={() => undefined} />
        </Card>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Badge label="Primary" /> <Badge label="Verified" tone="success" icon="verified" /> <Badge label="Gentle nudge" tone="warning" />
          <Badge label="Danger" tone="danger" /> <Badge label="Plus" tone="gold" icon="crown" /> <Badge label="Muted" tone="muted" />
        </View>
        <Divider label={t('common.or')} />
      </Section>

      <Section title="Feedback">
        <Banner tone="info" message="Your Circle is forming — usually within 7 days." />
        <Banner tone="success" message="Verified. Welcome aboard." />
        <Banner tone="warning" message="Quiet hours are on until 8:00." />
        <Banner tone="error" message="We couldn't send that. Try again." />
        <Banner tone="offline" message={t('common.offline')} />
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Button title="Success toast" size="sm" fullWidth={false} variant="secondary" onPress={() => toast.success('Saved')} />
          <Button title="Error toast" size="sm" fullWidth={false} variant="secondary" onPress={() => toast.error('Incorrect email or password.')} />
          <Button title="Info toast" size="sm" fullWidth={false} variant="secondary" onPress={() => toast.info('Host today: Maya')} />
          <Button title="Dialog" size="sm" fullWidth={false} variant="secondary" onPress={async () => toast.info((await confirm({ title: 'Leave this Circle?', message: 'You can rejoin the pool afterwards.', destructive: true, confirmLabel: 'Leave', icon: 'leave' })) ? 'Confirmed' : 'Cancelled')} />
          <Button title="Type-to-confirm" size="sm" fullWidth={false} variant="secondary" onPress={async () => toast.info((await confirm({ title: 'Delete account?', message: 'This cannot be undone.', destructive: true, typeToConfirm: 'DELETE', confirmLabel: 'Delete' })) ? 'Deleted' : 'Cancelled')} />
          <Button title="Bottom sheet" size="sm" fullWidth={false} variant="secondary" onPress={() => setSheet(true)} />
        </View>
        <BottomSheet visible={sheet} onClose={() => setSheet(false)} title="Bottom sheet">
          <Text color="textSecondary">Drag down or tap the scrim to dismiss.</Text>
          <View style={{ height: 12 }} />
          <Button title="Got it" onPress={() => setSheet(false)} />
        </BottomSheet>
      </Section>

      <Section title="Loading, empty, error">
        <Skeleton height={20} width="60%" />
        <SkeletonList count={2} />
        <EmptyState icon="appreciation" title="No notes yet" message="Appreciation notes from your Circle will appear here." actionLabel="Go to Today" onAction={() => undefined} />
        <EmptyState icon="error" tone="error" title={t('common.errorTitle')} message={t('common.genericError')} actionLabel={t('common.retry')} onAction={() => undefined} />
        <EmptyState icon="offline" tone="offline" title={t('state.offlineTitle')} message={t('state.offlineBody')} actionLabel={t('common.retry')} onAction={() => undefined} />
      </Section>
    </ScreenContainer>
  );
}
