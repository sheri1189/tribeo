import React from 'react';
import { Loader } from '@/components/ui/Loader';

/** The AuthGate in the root layout redirects from here to the right place. */
export default function Index() {
  return <Loader full size={88} />;
}
