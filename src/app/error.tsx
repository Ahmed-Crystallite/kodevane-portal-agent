"use client";

import Link from "next/link";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-[80vh] max-w-xl flex-col justify-center px-4">
      <div className="sheet perforated px-6 pt-10 pb-8 sm:px-10">
        <p className="label">Something went wrong</p>
        <h1 className="condensed mt-4 text-5xl">This page could not load.</h1>
        <p className="mt-4 text-muted">It is usually a short hiccup. Try again, or go back to the demo.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <button type="button" onClick={reset} className="inline-flex h-12 items-center bg-ink px-5 font-medium text-paper transition hover:bg-stamp">
            Try again
          </button>
          <Link href="/" className="inline-flex h-12 items-center border border-ink px-5 font-medium transition hover:bg-paper-2">
            Back to the demo
          </Link>
        </div>
      </div>
    </main>
  );
}
