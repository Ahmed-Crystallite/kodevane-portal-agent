"use client";

import { useActionState, useEffect } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { decide, resetStock, runNow, setLayout, type ActionState } from "@/app/actions";
import type { Layout } from "@/lib/db";

function Spinner() {
  return <LoaderCircle className="size-4 animate-spin" aria-hidden />;
}

function Feedback({ state }: { state: ActionState }) {
  if (state?.error) return <p role="alert" className="text-sm text-bad">{state.error}</p>;
  if (state?.ok) return <p role="status" className="text-sm text-ok">{state.ok}</p>;
  return null;
}

/** The main call to action on the job ticket: starts a run and opens its docket. */
export function RunButton() {
  const [state, action, pending] = useActionState<ActionState>(runNow, undefined);
  return (
    <form action={action} className="flex flex-col gap-2">
      <button
        type="submit"
        disabled={pending}
        className="group flex h-14 w-full items-center justify-between bg-ink px-5 text-paper transition hover:bg-stamp disabled:bg-ink-2"
      >
        <span className="condensed text-2xl tracking-normal">{pending ? "Starting the agent…" : "Run it now"}</span>
        {pending ? <Spinner /> : <span className="font-mono text-lg transition group-hover:translate-x-1" aria-hidden>→</span>}
      </button>
      <Feedback state={state} />
    </form>
  );
}

function DecideButtons() {
  const { pending, data } = useFormStatus();
  const which = data?.get("approve");
  return (
    <div className="flex flex-wrap items-center gap-4">
      <button
        type="submit"
        name="approve"
        value="yes"
        disabled={pending}
        className="stamp rotate-[-2deg] bg-paper px-4 py-2 text-base text-ok transition hover:rotate-0 hover:bg-ok hover:text-paper hover:shadow-none disabled:opacity-60"
      >
        {pending && which === "yes" && <Spinner />}
        Approve
      </button>
      <button
        type="submit"
        name="approve"
        value="no"
        disabled={pending}
        className="stamp rotate-[1.5deg] bg-paper px-4 py-2 text-base text-bad transition hover:rotate-0 hover:bg-bad hover:text-paper hover:shadow-none disabled:opacity-60"
      >
        {pending && which === "no" && <Spinner />}
        Reject
      </button>
    </div>
  );
}

export function DecideForm({ id }: { id: string }) {
  const [state, action] = useActionState<ActionState, FormData>(decide, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="id" value={id} />
      <DecideButtons />
      <Feedback state={state} />
    </form>
  );
}

/** Tiny drawings of the two portal layouts, so the choice is visible, not just named. */
function ClassicThumb() {
  return (
    <div className="flex aspect-[16/10] flex-col bg-[#d4d0c8] p-1.5" aria-hidden>
      <div className="h-[16%] bg-gradient-to-b from-[#1c4e9c] to-[#0a2a64]" />
      <div className="flex flex-1 border border-[#808080] bg-white">
        <div className="w-[24%] space-y-1 border-r border-[#a8b4c8] bg-[#eef2f8] p-1">
          {[60, 80, 70].map((w) => (
            <div key={w} className="h-1 bg-[#0033cc]/50" style={{ width: `${w}%` }} />
          ))}
        </div>
        <div className="flex-1 space-y-[3px] p-1.5">
          <div className="h-1.5 bg-[#e3e8f0]" />
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className={`h-1 ${i % 2 ? "bg-[#f4f6fa]" : "bg-[#dfe4ec]"}`} />
          ))}
        </div>
      </div>
    </div>
  );
}

function RedesignThumb() {
  return (
    <div className="flex aspect-[16/10] flex-col bg-[#f3f5f7]" aria-hidden>
      <div className="flex h-[16%] items-center gap-1.5 border-b border-[#dde3ea] bg-white px-1.5">
        <div className="h-1.5 w-5 bg-[#18a37a]" />
        <div className="h-1.5 w-4 rounded-sm bg-[#e6f6f0]" />
        <div className="h-1 w-4 bg-[#4a5869]/30" />
        <div className="h-1 w-4 bg-[#4a5869]/30" />
      </div>
      <div className="flex-1 p-2">
        <div className="mb-1.5 h-1.5 w-1/3 bg-[#1d2733]/60" />
        <div className="space-y-[4px] rounded-sm border border-[#dde3ea] bg-white p-1.5">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="h-1 bg-[#eef1f4]" />
          ))}
        </div>
      </div>
    </div>
  );
}

function LayoutOption({ value, current, title, year, note }: { value: Layout; current: Layout; title: string; year: string; note: string }) {
  const { pending, data } = useFormStatus();
  const switching = pending && data?.get("layout") === value;
  const on = current === value;
  return (
    <button
      type="submit"
      name="layout"
      value={value}
      aria-pressed={on}
      disabled={pending}
      className={`group relative flex flex-col gap-3 border bg-paper p-3 text-left transition ${on ? "border-ink shadow-[4px_4px_0_var(--color-ink)]" : "border-rule-2 hover:border-ink"}`}
    >
      <div className="overflow-hidden border border-rule">{value === "classic" ? <ClassicThumb /> : <RedesignThumb />}</div>
      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium">
            {title} <span className="font-mono text-xs text-muted">{year}</span>
          </p>
          <p className="mt-0.5 text-sm text-muted">{note}</p>
        </div>
        {switching ? <Spinner /> : on && <span className="stamp shrink-0 rotate-[-4deg] px-1.5 py-0.5 text-[0.625rem] text-stamp">In use</span>}
      </div>
    </button>
  );
}

/** Switches the demo portal between the layout the agent was written for and its redesign. */
export function LayoutToggle({ current }: { current: Layout }) {
  const [state, action] = useActionState<ActionState, FormData>(setLayout, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <div className="grid gap-4 sm:grid-cols-2" role="group" aria-label="Portal layout">
        <LayoutOption value="classic" current={current} title="Classic" year="2008" note="What the agent was written for." />
        <LayoutOption value="redesign" current={current} title="Redesign" year="2016" note="New names, new order, new login." />
      </div>
      <Feedback state={state} />
    </form>
  );
}

/** "Reset the demo stock" with a confirmation of what happened. */
export function ResetStock({ children, className }: { children: React.ReactNode; className?: string }) {
  const [state, action] = useActionState<ActionState>(resetStock, undefined);
  return (
    <form action={action} className="flex flex-col gap-1">
      <SubmitButton className={className}>{children}</SubmitButton>
      <Feedback state={state} />
    </form>
  );
}

/** Refreshes server data every few seconds while a run is in progress. */
export function AutoRefresh({ active, every = 3000 }: { active: boolean; every?: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => router.refresh(), every);
    return () => clearInterval(t);
  }, [active, every, router]);
  return null;
}

/** Submit button with a spinner for small server-action forms. */
export function SubmitButton({ children, className }: { children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={className}>
      {pending && <Spinner />}
      {children}
    </button>
  );
}
