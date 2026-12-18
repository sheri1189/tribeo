import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { z } from 'zod';
import { Button, Checkbox, FormField, OTPInput, PasswordInput, PasswordStrength, TextArea, TextField } from '@/components/ui';
import { counterColor } from '@/components/ui/TextArea';
import { useAppForm } from '@/lib/form/useAppForm';
import { evaluatePassword } from '@/lib/password';
import '@/i18n';

describe('PasswordInput', () => {
  it('hides by default, shows Eye icon + "Show password" label, toggles to EyeOff + "Hide password"', async () => {
    await render(<PasswordInput value="secret123" onChangeValue={() => undefined} mode="new" testID="pw" />);
    const input = screen.getByTestId('pw');
    expect(input.props.secureTextEntry).toBe(true);
    const toggle = screen.getByTestId('password-toggle');
    expect(toggle.props.accessibilityLabel).toBe('Show password');
    expect(screen.getByTestId('icon-eye', { includeHiddenElements: true })).toBeTruthy();

    await fireEvent.press(toggle);
    expect(screen.getByTestId('pw').props.secureTextEntry).toBe(false);
    expect(screen.getByTestId('password-toggle').props.accessibilityLabel).toBe('Hide password');
    expect(screen.getByTestId('icon-eyeOff', { includeHiddenElements: true })).toBeTruthy();
  });

  it('sets the autofill / autocomplete props for new vs login passwords', async () => {
    const { rerender } = await render(<PasswordInput value="" onChangeValue={() => undefined} mode="new" testID="pw" />);
    expect(screen.getByTestId('pw').props.textContentType).toBe('newPassword');
    expect(screen.getByTestId('pw').props.autoComplete).toBe('new-password');
    await rerender(<PasswordInput value="" onChangeValue={() => undefined} mode="login" testID="pw" />);
    expect(screen.getByTestId('pw').props.textContentType).toBe('password');
    expect(screen.getByTestId('pw').props.autoComplete).toBe('current-password');
    expect(screen.getByTestId('pw').props.autoCapitalize).toBe('none');
    expect(screen.getByTestId('pw').props.autoCorrect).toBe(false);
  });
});

describe('PasswordStrength', () => {
  it('evaluates rules from Section 8.8', async () => {
    expect(evaluatePassword('abc').valid).toBe(false);
    expect(evaluatePassword('abcdefgh').valid).toBe(false); // no number
    expect(evaluatePassword('12345678').valid).toBe(false); // no letter
    expect(evaluatePassword('hunter2 ok!').valid).toBe(true); // spaces + symbols allowed
    expect(evaluatePassword('a1'.repeat(40)).valid).toBe(false); // > 72
    expect(evaluatePassword('Str0ng!Passw0rd').label).toBe('strong');
  });
  it('turns checklist rows green as requirements are met', async () => {
    const { rerender } = await render(<PasswordStrength password="" />);
    expect(screen.getAllByTestId('req-unmet')).toHaveLength(3);
    await rerender(<PasswordStrength password="abcdefg1" />);
    expect(screen.getAllByTestId('req-met')).toHaveLength(3);
  });
});

describe('FormField + zod', () => {
  const schema = z.object({ email: z.string().email('Enter a valid email address.') });
  function Demo({ onValid }: { onValid: (v: { email: string }) => void }) {
    const form = useAppForm<{ email: string }>(schema, { defaultValues: { email: '' } });
    return (
      <>
        <FormField control={form.control} name="email" label="Email address" icon="email" placeholder="name@example.com" testID="email" />
        <Button title="Go" onPress={form.handleSubmit(onValid)} />
      </>
    );
  }
  it('shows the zod error under the field on submit, keeps typed value, and does not call onValid', async () => {
    const onValid = jest.fn();
    await render(<Demo onValid={onValid} />);
    await fireEvent.changeText(screen.getByTestId('email'), 'nope');
    await fireEvent.press(screen.getByText('Go'));
    await waitFor(() => expect(screen.getByText('Enter a valid email address.')).toBeTruthy());
    expect(screen.getByTestId('email').props.value).toBe('nope');
    expect(onValid).not.toHaveBeenCalled();
  });
  it('submits when valid', async () => {
    const onValid = jest.fn();
    await render(<Demo onValid={onValid} />);
    await fireEvent.changeText(screen.getByTestId('email'), 'a@b.co');
    await fireEvent.press(screen.getByText('Go'));
    await waitFor(() => expect(onValid).toHaveBeenCalled());
  });
  it('renders label above, placeholder separate from label', async () => {
    await render(<TextField label="First name" placeholder="e.g. Emily" value="" onChangeValue={() => undefined} testID="fn" />);
    expect(screen.getByText('First name')).toBeTruthy();
    expect(screen.getByTestId('fn').props.placeholder).toBe('e.g. Emily');
  });
});

describe('OTPInput', () => {
  function Harness({ onComplete }: { onComplete: (c: string) => void }) {
    const [v, setV] = React.useState('');
    return <OTPInput value={v} onChangeValue={setV} onComplete={onComplete} onResend={() => undefined} />;
  }
  it('accepts a pasted 6-digit code in the first box and auto-submits', async () => {
    const onComplete = jest.fn();
    await render(<Harness onComplete={onComplete} />);
    await fireEvent.changeText(screen.getByTestId('otp-0'), '123456');
    expect(onComplete).toHaveBeenCalledWith('123456');
    expect(screen.getByTestId('otp-5').props.value).toBe('6');
  });
  it('auto-advances digit by digit', async () => {
    const onComplete = jest.fn();
    await render(<Harness onComplete={onComplete} />);
    for (const [i, d] of ['1', '2', '3', '4', '5', '6'].entries()) await fireEvent.changeText(screen.getByTestId(`otp-${i}`), d);
    expect(onComplete).toHaveBeenCalledWith('123456');
  });
  it('backspace removes the previous digit when the current box is empty', async () => {
    const onComplete = jest.fn();
    await render(<Harness onComplete={onComplete} />);
    await fireEvent.changeText(screen.getByTestId('otp-0'), '12');
    await fireEvent(screen.getByTestId('otp-2'), 'keyPress', { nativeEvent: { key: 'Backspace' } });
    expect(screen.getByTestId('otp-1').props.value).toBe('');
    expect(screen.getByTestId('otp-0').props.value).toBe('1');
  });
  it('shows oneTimeCode autofill props and the resend countdown', async () => {
    await render(<Harness onComplete={() => undefined} />);
    expect(screen.getByTestId('otp-0').props.textContentType).toBe('oneTimeCode');
    expect(screen.getByTestId('otp-0').props.autoComplete).toBe('one-time-code');
    expect(screen.getByTestId('otp-countdown')).toBeTruthy();
  });
  it('shows the error message when wrong', async () => {
    await render(<OTPInput value="111111" onChangeValue={() => undefined} error="That code didn't match." />);
    expect(screen.getByText("That code didn't match.")).toBeTruthy();
  });
});

describe('Button states', () => {
  it('fires onPress when enabled', async () => {
    const onPress = jest.fn();
    await render(<Button title="Save" onPress={onPress} />);
    await fireEvent.press(screen.getByText('Save'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
  it('does not fire while loading (prevents double-submit) and shows a spinner', async () => {
    const onPress = jest.fn();
    await render(<Button title="Save" onPress={onPress} loading />);
    await fireEvent.press(screen.getByText('Save'));
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByTestId('button-spinner')).toBeTruthy();
  });
  it('does not fire when disabled', async () => {
    const onPress = jest.fn();
    await render(<Button title="Save" onPress={onPress} disabled />);
    await fireEvent.press(screen.getByText('Save'));
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('TextArea counter + Checkbox', () => {
  it('warns at 90% and errors at limit', async () => {
    expect(counterColor(10, 100)).toBe('textMuted');
    expect(counterColor(90, 100)).toBe('warning');
    expect(counterColor(100, 100)).toBe('danger');
  });
  it('renders "42 / 280"', async () => {
    await render(<TextArea value={'x'.repeat(42)} onChangeValue={() => undefined} maxLength={280} />);
    expect(screen.getByTestId('char-counter').props.children).toBe('42 / 280');
  });
  it('checkbox toggles', async () => {
    const onChange = jest.fn();
    await render(<Checkbox checked={false} onChange={onChange} label="Terms" />);
    await fireEvent.press(screen.getByTestId('checkbox'));
    expect(onChange).toHaveBeenCalledWith(true);
  });
});
