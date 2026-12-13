'use client';

import ErrorCard from './ErrorCard';
import './globals.css';

export default function GlobalError({ error }: { error: unknown }) {
  return (
    <html lang="de" translate="no">
      <body className="min-h-screen bg-base-200 p-4 text-base-content">
        <ErrorCard error={error} />
      </body>
    </html>
  );
}
