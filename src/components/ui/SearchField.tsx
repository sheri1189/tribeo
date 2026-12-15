import React, { useEffect, useRef, useState } from 'react';
import { t } from '@/i18n';
import { TextField } from './TextField';

export type SearchFieldProps = {
  placeholder?: string;
  label?: string;
  onSearch: (q: string) => void;
  debounceMs?: number;
  initial?: string;
  testID?: string;
};

/** Search icon leading, X clear trailing, debounced 300ms (Section 8.6-J). */
export function SearchField({ placeholder, label, onSearch, debounceMs = 300, initial = '', testID = 'search-field' }: SearchFieldProps) {
  const [value, setValue] = useState(initial);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const id = setTimeout(() => onSearch(value.trim()), debounceMs);
    return () => clearTimeout(id);
  }, [value, debounceMs, onSearch]);
  return (
    <TextField
      testID={testID}
      label={label}
      icon="search"
      value={value}
      onChangeValue={setValue}
      placeholder={placeholder ?? t('common.search')}
      clearable
      returnKeyType="search"
      autoCorrect={false}
      autoCapitalize="none"
    />
  );
}
