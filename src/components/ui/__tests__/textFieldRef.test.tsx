import React from 'react';
import { render, fireEvent, screen } from '@testing-library/react-native';
import { TextField } from '../TextField';

// Typing re-renders the form. The input's ref must survive that, or React Native blurs the field being typed in.
it('does not detach the input when the parent re-renders with a new inputRef', async () => {
  const calls: unknown[] = [];
  function Form() {
    const [value, setValue] = React.useState('');
    return <TextField label="Name" testID="name" value={value} onChangeValue={setValue} inputRef={(r) => void calls.push(r)} />;
  }
  await render(<Form />);
  await fireEvent.changeText(screen.getByTestId('name'), 'A');
  await fireEvent.changeText(screen.getByTestId('name'), 'Ay');
  expect(calls).toHaveLength(1);
});
