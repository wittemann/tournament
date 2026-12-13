'use client';

import ErrorCard from './ErrorCard';

export default function PageError({ error }: { error: unknown }) {
  return <ErrorCard error={error} />;
}
