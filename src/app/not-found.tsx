import Link from "next/link";
import { SiteHeader } from "@/components/chrome";

export const metadata = { title: "Not found", robots: { index: false } };

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex min-h-[75vh] max-w-xl flex-col justify-center px-4">
        <div className="sheet perforated px-6 pt-10 pb-8 sm:px-10">
          <p className="label">Docket not found · 404</p>
          <h1 className="condensed mt-4 text-5xl">Nothing filed under this number.</h1>
          <p className="mt-4 text-muted">Runs are cleared after 30 days, so an old link may have expired.</p>
          <Link href="/" className="mt-8 inline-flex h-12 items-center bg-ink px-5 font-medium text-paper transition hover:bg-stamp">
            Back to the demo
          </Link>
        </div>
      </main>
    </>
  );
}
