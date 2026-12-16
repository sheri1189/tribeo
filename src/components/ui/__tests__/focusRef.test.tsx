import { renderHook } from '@testing-library/react-native';
import { useFormChain } from '@/lib/form/useFormChain';

// A ref callback that changes between renders makes React Native blur the field being typed in.
it('gives each field the same ref callback on every render', async () => {
  const { result, rerender } = await renderHook(() => useFormChain(['email', 'password']));
  const first = result.current.props('email').inputRef;
  await rerender(undefined);
  expect(result.current.props('email').inputRef).toBe(first);
  expect(result.current.props('password').inputRef).not.toBe(first);
});
