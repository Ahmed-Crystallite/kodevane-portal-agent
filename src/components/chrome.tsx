import Image from "next/image";
import { ArrowRight, ArrowUpRight } from "lucide-react";

const CONTACT = "https://kodevane.com/contact?service=browser-automation";

/** Black print strip across the top, like the header of a form. */
export function SiteHeader() {
  return (
    <header className="bg-ink text-paper">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-8">
        <a href="https://kodevane.com" aria-label="Kodevane home" className="shrink-0">
          <Image src="/logo-kodevane-light.png" alt="Kodevane" width={308} height={55} priority className="h-6 w-auto sm:h-7" />
        </a>
        <a
          href="https://kodevane.com/services/browser-automation"
          className="inline-flex items-center gap-1 font-mono text-[0.6875rem] tracking-[0.08em] text-paper/70 uppercase hover:text-paper"
        >
          <span className="hidden sm:inline">Browser automation</span>
          <span className="sm:hidden">Service</span>
          <ArrowUpRight className="size-3.5" aria-hidden />
        </a>
      </div>
    </header>
  );
}

/** The sales ask, printed in black ink. */
export function CtaBand({ compact = false }: { compact?: boolean }) {
  return (
    <section className="bg-ink text-paper">
      <div className={`mx-auto grid max-w-6xl gap-8 px-4 sm:px-8 ${compact ? "py-12" : "py-16 sm:py-20"} lg:grid-cols-12 lg:items-end`}>
        <div className="lg:col-span-7">
          <h2 className="condensed text-[clamp(2.25rem,6vw,4.25rem)] text-balance">Your team copies from a website every morning?</h2>
          <p className="mt-5 max-w-xl text-pretty text-paper/70">
            Supplier portals, carrier sites, insurance and government portals: if a person logs in and copies it out, an agent can do it. You keep
            the login, approve anything that changes data, and get a docket like this for every run.
          </p>
        </div>
        <div className="lg:col-span-5 lg:justify-self-end">
          <a
            href={CONTACT}
            className="inline-flex h-12 items-center gap-2 bg-stamp px-6 font-medium whitespace-nowrap text-paper transition hover:bg-paper hover:text-ink"
          >
            Tell us which one <ArrowRight className="size-4" aria-hidden />
          </a>
        </div>
      </div>
    </section>
  );
}

export function SiteFooter() {
  return (
    <footer className="bg-ink text-paper/50">
      <div className="mx-auto flex max-w-6xl flex-col gap-1 border-t border-paper/10 px-4 py-6 font-mono text-[0.6875rem] tracking-[0.06em] uppercase sm:flex-row sm:justify-between sm:px-8">
        <p>Halden Supply and its orders are fictional.</p>
        <p>A Kodevane demo</p>
      </div>
    </footer>
  );
}
