import React, { useState } from 'react';
import { Screen } from '@/components/Screen';
import { SchemaForm, type SchemaFormProps } from './SchemaForm';

/** A whole screen that is one form. */
export function FormScreen({ title, intro, ...form }: SchemaFormProps & { title: string; intro?: React.ReactNode }) {
  const [errorSignal, setErrorSignal] = useState(0);
  return (
    <Screen title={title} errorSignal={errorSignal} testID="screen-form">
      {intro}
      <SchemaForm {...form} onInvalid={() => setErrorSignal((n) => n + 1)} />
    </Screen>
  );
}
