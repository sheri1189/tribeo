import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { confirm } from '@/components/ui/Dialog';
import { DatePickerField } from '@/components/ui/DatePickerField';
import { IconButton } from '@/components/ui/IconButton';
import { ListItem } from '@/components/ui/ListItem';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { SelectField } from '@/components/ui/SelectField';
import { Text } from '@/components/ui/Text';
import { TextArea } from '@/components/ui/TextArea';
import { TextField } from '@/components/ui/TextField';
import { toast } from '@/components/ui/Toast';
import { AvailabilityGrid } from '@/features/onboarding/AvailabilityGrid';
import type { Availability } from '@/features/onboarding/model';
import {
  planStartsAt, splitStartsAt, REMINDER_OPTIONS,
  type Plan, type PlannerActivity, type PlannerHome,
} from '@/features/settings/model';
import { formatDateTime } from '@/lib/format';
import { call, refresh, useRpc } from '@/lib/rpc';
import { t } from '@/i18n';

type Draft = {
  id?: string; title: string; date: string; time: string;
  place: string; notes: string; reminder: string; visibility: 'private' | 'friends';
};

const emptyDraft = (): Draft => {
  const split = splitStartsAt(new Date(Date.now() + 86400000).toISOString());
  return { title: '', date: split.date, time: '18:00', place: '', notes: '', reminder: '60', visibility: 'private' };
};

export default function Planner() {
  const router = useRouter();
  const query = useRpc<PlannerHome>('planner_home');
  const data = query.data;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [editedAvailability, setAvailability] = useState<Availability | null>(null);
  const availability = editedAvailability ?? ((data?.availability ?? {}) as Availability);
  const [editedVisibility, setAvailVisibility] = useState<'private' | 'friends' | 'everyone' | null>(null);
  const availVisibility = editedVisibility ?? data?.availability_visibility ?? 'friends';

  const reload = () => refresh('planner_home');

  const savePlan = async () => {
    if (!draft) return;
    const startsAt = planStartsAt(draft.date, draft.time);
    if (!draft.title.trim()) return toast.error(t('planner.titleRequired'));
    if (!startsAt) return toast.error(t('planner.dateRequired'));
    setBusy(true);
    const r = await call('save_plan', {
      p: {
        id: draft.id, title: draft.title.trim(), starts_at: startsAt,
        place: draft.place, notes: draft.notes,
        reminder_minutes: Number(draft.reminder), visibility: draft.visibility,
      },
    });
    setBusy(false);
    if (!r.ok) return toast.error(r.message);
    setDraft(null);
    await reload();
    toast.success(t('planner.saved'));
  };

  const editPlan = (plan: Plan) => {
    const split = splitStartsAt(plan.starts_at);
    setDraft({
      id: plan.id, title: plan.title, date: split.date, time: split.time,
      place: plan.place ?? '', notes: plan.notes ?? '', reminder: '60', visibility: plan.visibility,
    });
  };

  const deletePlan = async (plan: Plan) => {
    if (!(await confirm({ title: t('planner.deleteTitle'), message: plan.title, destructive: true }))) return;
    const r = await call('delete_plan', { p_id: plan.id });
    if (!r.ok) return toast.error(r.message);
    await reload();
  };

  const toggleSaved = async (activity: PlannerActivity, saved: boolean) => {
    const r = await call(saved ? 'unsave_activity' : 'save_activity', { p_kind: activity.kind, p_id: activity.id });
    if (!r.ok) return toast.error(r.message);
    await reload();
    toast.success(t(saved ? 'planner.unsaved' : 'planner.savedActivity'));
  };

  const openActivity = (activity: PlannerActivity) => {
    if (activity.kind === 'event') router.push({ pathname: '/(main)/events/[id]', params: { id: activity.id } } as never);
    else router.push({ pathname: '/(main)/table-talk/[id]', params: { id: activity.id } } as never);
  };

  const activityRow = (activity: PlannerActivity, saved: boolean) => (
    <ListItem
      key={`${activity.kind}-${activity.id}`}
      icon={activity.kind === 'event' ? 'calendar' : 'cafe'}
      title={activity.title}
      subtitle={[
        formatDateTime(activity.starts_at),
        activity.venue,
        activity.friends_attending ? t('planner.friendsAttending', { count: activity.friends_attending }) : null,
      ].filter(Boolean).join(' · ')}
      chevron
      onPress={() => openActivity(activity)}
      trailing={(
        <IconButton
          icon="heart"
          label={t(saved ? 'planner.unsave' : 'planner.save')}
          testID={`${saved ? 'unsave' : 'save'}-${activity.id}`}
          onPress={() => void toggleSaved(activity, saved)}
        />
      )}
    />
  );

  const saveAvailability = async () => {
    setBusy(true);
    const r = await call('save_availability', { p: { availability, availability_visibility: availVisibility } });
    setBusy(false);
    if (!r.ok) return toast.error(r.message);
    await reload();
    toast.success(t('planner.availabilitySaved'));
  };

  return (
    <Screen title={t('planner.title')} testID="screen-planner">
      <StateView loading={query.isPending} error={query.error} onRetry={() => void query.refetch()}>
        {data ? (
          <View style={{ gap: 16 }}>
            {data.reminders.length ? (
              <Card>
                <Text variant="h3">{t('planner.reminders')}</Text>
                {data.reminders.map((reminder) => (
                  <ListItem
                    key={reminder.id}
                    icon="bellRing"
                    title={reminder.title ?? t('planner.title')}
                    subtitle={formatDateTime(reminder.remind_at)}
                    trailing={(
                      <IconButton icon="check" label={t('planner.dismiss')} testID={`dismiss-${reminder.id}`}
                        onPress={() => void call('dismiss_reminder', { p_id: reminder.id }).then(reload)} />
                    )}
                  />
                ))}
              </Card>
            ) : null}

            <Card>
              <Text variant="h3">{t('planner.myPlans')}</Text>
              {data.upcoming_plans.length ? data.upcoming_plans.map((plan) => (
                <ListItem
                  key={plan.id}
                  icon="calendar"
                  title={plan.title}
                  subtitle={[formatDateTime(plan.starts_at), plan.place, t(`planner.visibility.${plan.visibility}`)].filter(Boolean).join(' · ')}
                  onPress={() => editPlan(plan)}
                  trailing={<IconButton icon="trash" label={t('common.remove')} testID={`delete-plan-${plan.id}`} onPress={() => void deletePlan(plan)} />}
                />
              )) : <Text variant="caption">{t('planner.noPlans')}</Text>}
              {draft ? (
                <View style={{ gap: 12 }}>
                  <TextField testID="plan-title" icon="edit" label={t('planner.planTitle')} placeholder={t('planner.planTitlePlaceholder')}
                    value={draft.title} onChangeValue={(title) => setDraft({ ...draft, title })} maxLength={80} />
                  <DatePickerField testID="plan-date" label={t('planner.date')} value={draft.date}
                    onChangeValue={(date) => setDraft({ ...draft, date })} />
                  <TextField testID="plan-time" icon="time" label={t('planner.time')} placeholder="18:00"
                    value={draft.time} onChangeValue={(time) => setDraft({ ...draft, time })} maxLength={5} />
                  <TextField testID="plan-place" icon="city" label={t('common.optional', { label: t('planner.place') })}
                    value={draft.place} onChangeValue={(place) => setDraft({ ...draft, place })} maxLength={120} />
                  <TextArea testID="plan-notes" label={t('common.optional', { label: t('planner.notes') })}
                    value={draft.notes} onChangeValue={(notes) => setDraft({ ...draft, notes })} maxLength={500} />
                  <SelectField testID="plan-reminder" searchable={false} icon="bell" label={t('planner.reminder')}
                    options={REMINDER_OPTIONS.map((value) => ({ value: String(value), label: t(`planner.reminderOptions.${value}`) }))}
                    value={draft.reminder} onChangeValue={(reminder) => setDraft({ ...draft, reminder })} />
                  <SegmentedControl testID="plan-visibility" value={draft.visibility}
                    onChange={(visibility) => setDraft({ ...draft, visibility })}
                    segments={[
                      { value: 'private', label: t('planner.visibility.private'), icon: 'locked' },
                      { value: 'friends', label: t('planner.visibility.friends'), icon: 'users' },
                    ]} />
                  <Button title={t('common.save')} leadingIcon="check" loading={busy} onPress={() => void savePlan()} testID="btn-save-plan" />
                  <Button title={t('common.cancel')} variant="secondary" onPress={() => setDraft(null)} testID="btn-cancel-plan" />
                </View>
              ) : (
                <Button title={t('planner.addPlan')} leadingIcon="plus" onPress={() => setDraft(emptyDraft())} testID="btn-add-plan" />
              )}
            </Card>

            {data.confirmed.length ? (
              <Card>
                <Text variant="h3">{t('planner.confirmed')}</Text>
                {data.confirmed.map((activity) => activityRow(activity, false))}
              </Card>
            ) : null}

            {data.saved.length ? (
              <Card>
                <Text variant="h3">{t('planner.savedActivities')}</Text>
                {data.saved.map((activity) => activityRow(activity, true))}
              </Card>
            ) : null}

            {data.friends_plans.length ? (
              <Card>
                <Text variant="h3">{t('planner.friendsPlans')}</Text>
                {data.friends_plans.map((plan) => (
                  <ListItem key={plan.id} icon="users" title={plan.title}
                    subtitle={[plan.owner?.first_name, formatDateTime(plan.starts_at), plan.place].filter(Boolean).join(' · ')} />
                ))}
              </Card>
            ) : null}

            {data.suggestions.length ? (
              <Card>
                <Text variant="h3">{t('planner.suggestions')}</Text>
                <Text variant="caption">{t('planner.suggestionsHint')}</Text>
                {data.suggestions.map((activity) => activityRow(activity, false))}
              </Card>
            ) : null}

            <Card>
              <Text variant="h3">{t('planner.availability')}</Text>
              <AvailabilityGrid label={t('planner.availabilityHint')} value={availability} onChange={setAvailability} />
              <SelectField testID="availability-visibility" searchable={false} icon="eye" label={t('settings.fields.availability_visibility')}
                options={['private', 'friends', 'everyone'].map((value) => ({ value, label: t(`settings.options.${value}`) }))}
                value={availVisibility} onChangeValue={(value) => setAvailVisibility(value as typeof availVisibility)} />
              <Button title={t('common.save')} leadingIcon="check" loading={busy} onPress={() => void saveAvailability()} testID="btn-save-availability" />
            </Card>

            {data.history.length ? (
              <Card>
                <Text variant="h3">{t('planner.history')}</Text>
                {data.history.map((plan) => (
                  <ListItem key={plan.id} icon="time" title={plan.title} subtitle={formatDateTime(plan.starts_at)} />
                ))}
              </Card>
            ) : null}
          </View>
        ) : null}
      </StateView>
    </Screen>
  );
}
