import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { FieldFrame } from '@/components/ui/FieldShell';

// Android re-parents (and so blurs) the input if the frame's native view changes kind between states.
it.each([{}, { focused: true }, { error: true }, { focused: true, error: true }, { disabled: true }])('keeps a stable native frame: %o', async (state) => {
  await render(<FieldFrame {...state}><Text>x</Text></FieldFrame>);
  let node = screen.getByText('x').parent;
  while (node && node.props.collapsable !== false) node = node.parent;
  expect(node).toBeTruthy();
  expect(StyleSheet.flatten(node!.props.style).elevation).toBeUndefined();
});
