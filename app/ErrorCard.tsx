'use client';

import { useEffect } from 'react';
import * as Sentry from '@sentry/nextjs';

/**
 * Shown when a page crashed. A full reload rather than `retry()`: the DOM
 * itself may be broken (browser translation, extensions).
 */
export default function ErrorCard({ error }: { error: unknown }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-4 rounded-card bg-base-100 px-4 py-6 text-center"
    >
      <p className="font-semibold">Da ist etwas schiefgelaufen.</p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="min-h-11 cursor-pointer rounded-control bg-primary px-5 font-bold text-primary-content"
      >
        Neu laden
      </button>
    </div>
  );
}
