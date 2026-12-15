import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import SignUp from '../../../../app/(auth)/sign-up';

jest.mock('expo-router', () => ({ useRouter: () => ({ replace: jest.fn(), push: jest.fn(), back: jest.fn(), canGoBack: () => true }) }));
jest.mock('react-native-safe-area-context', () => ({ ...jest.requireActual('react-native-safe-area-context/jest/mock').default, }));
jest.mock('expo-linking', () => ({ createURL: (p: string) => `circlesync://${p}` }));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

const opts = { includeHiddenElements: true };

describe('Sign-up screen', () => {
  it('shows all required fields, the checklist and consent boxes', async () => {
    await render(<SignUp />);
    expect(screen.getByTestId('field-firstName', opts)).toBeTruthy();
    expect(screen.getByTestId('field-email', opts)).toBeTruthy();
    expect(screen.getByTestId('field-password', opts)).toBeTruthy();
    expect(screen.getByTestId('field-confirmPassword', opts)).toBeTruthy();
    expect(screen.getByTestId('password-strength', opts)).toBeTruthy();
    for (const k of ['terms', 'privacy', 'guidelines']) expect(screen.getByTestId(`check-${k}`, opts)).toBeTruthy();
  });

  it('validates on submit: errors for empty fields and unchecked consent', async () => {
    await render(<SignUp />);
    await fireEvent.press(screen.getByTestId('btn-submit', opts));
    await waitFor(() => expect(screen.getAllByText('This field is required.', opts).length).toBeGreaterThan(0));
    expect(screen.getAllByText('Please accept to continue.', opts).length).toBe(3);
  });

  it('flags a mismatched confirm password', async () => {
    await render(<SignUp />);
    await fireEvent.changeText(screen.getByTestId('field-password', opts), 'Sunrise2026');
    await fireEvent.changeText(screen.getByTestId('field-confirmPassword', opts), 'Sunrise2027');
    await fireEvent.press(screen.getByTestId('btn-submit', opts));
    await waitFor(() => expect(screen.getByText("Passwords don't match.", opts)).toBeTruthy());
  });
});
