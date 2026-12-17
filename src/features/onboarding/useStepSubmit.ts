import { useEffect, useRef, useState } from 'react';

/**
 * Lets a step's sticky footer button trigger the form inside the scroll area, and asks the screen to
 * scroll to the first error when the form says it is invalid.
 */
export function useStepSubmit() {
  const [busy, setBusy] = useState(false);
  const [errorSignal, setErrorSignal] = useState(0);
  const handler = useRef<() => void>(() => undefined);
  const [api] = useState(() => ({
    setBusy,
    invalid: () => setErrorSignal((n) => n + 1),
    register: (fn: () => void) => {
      handler.current = fn;
    },
  }));
  const [submit] = useState(() => () => handler.current());
  return { busy, errorSignal, api, submit };
}

export type StepApi = ReturnType<typeof useStepSubmit>['api'];

/** Called by the form: keeps the footer button pointing at the latest `submit`. */
export function useRegisterSubmit(api: StepApi, submit: () => void) {
  useEffect(() => api.register(submit));
}
