import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { db, getLayout, type ApprovalRow, type RunRow } from "@/lib/db";
import { AutoRefresh, DecideForm, LayoutToggle, ResetStock, RunButton, SubmitButton } from "@/components/controls";
import { CtaBand, SiteFooter, SiteHeader } from "@/components/chrome";
import { StatusMark, TRIGGER, ago, docketNo, duration, isLive } from "@/components/ui";
import { visit } from "./portal/actions";

export const dynamic = "force-dynamic";

const ROUTINE = [
  { what: "Sign in to the portal", how: "Password comes from a vault. The AI never sees it." },
  { what: "Copy every page of orders", how: "Follows the pager until the count on the page is reached." },
  { what: "Re-add every total", how: "One wrong row and the run stops instead of filing bad data." },
  { what: "File new rows in Google Sheets", how: "Order numbers already in the sheet are skipped." },
  { what: "Check stock levels", how: "Finds every item below its reorder level." },
  { what: "Ask a person before restocking", how: "Nothing changes in the portal until someone approves." },
];

const TEXT_LINK = "inline-flex items-center gap-1.5 text-sm font-medium underline decoration-rule-2 underline-offset-4 transition hover:decoration-stamp disabled:opacity-60";

export default async function Dashboard({ searchParams }: PageProps<"/">) {
  const { e } = await searchParams;
  const [layout, runsRes, approvalsRes] = await Promise.all([
    getLayout(),
    db().from("pa_runs").select("*").order("created_at", { ascending: false }).limit(12),
    db().from("pa_approvals").select("*").eq("status", "pending").order("created_at", { ascending: false }).limit(1),
  ]);
  const runs = (runsRes.data ?? []) as RunRow[];
  const approval = ((approvalsRes.data ?? []) as ApprovalRow[])[0];
  const live = runs.some(isLive);
  const last = runs[0];
  const lastSync = runs.find((r) => r.trigger !== "approval" && r.orders_count != null);
  const sheet = process.env.NEXT_PUBLIC_SHEET_URL;

  return (
    <>
      <AutoRefresh active={live} every={4000} />
      <SiteHeader />

      <main>
        {/* Hero: the job, and the ticket that starts it */}
        <section className="mx-auto grid max-w-6xl gap-12 px-4 pt-12 pb-16 sm:px-8 sm:pt-16 lg:grid-cols-12 lg:gap-10 lg:pb-24">
          <div className="lg:col-span-7">
            <p className="inline-block border border-rule-2 bg-paper px-2 py-1 font-mono text-[0.6875rem] tracking-[0.08em] text-muted uppercase">
              Case file · Halden Supply<span className="hidden sm:inline"> (fictional wholesaler)</span>
            </p>
            <h1 className="condensed mt-6 text-[clamp(3rem,8vw,5.75rem)] text-balance">
              The 7 a.m. copy&#8209;paste job, <span className="text-stamp">done by an agent.</span>
            </h1>
            <p className="mt-7 max-w-xl text-lg text-pretty text-ink-2">
              Halden&apos;s trade portal has no API and no export button. Every morning someone copied its orders into a spreadsheet by hand. Now an
              agent signs in, copies every page, checks the sums and files them, and asks a person before it touches stock.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <form action={visit}>
                <SubmitButton className={TEXT_LINK}>Look inside the portal</SubmitButton>
              </form>
              {sheet && (
                <a href={sheet} target="_blank" rel="noopener noreferrer" className={TEXT_LINK}>
                  Open the Google Sheet <ArrowUpRight className="size-3.5" aria-hidden />
                </a>
              )}
            </div>
            {e === "busy" && <p role="alert" className="mt-3 text-sm text-bad">Too many visits from here. Try again in a few minutes.</p>}
          </div>

          {/* Job ticket */}
          <div className="lg:col-span-5 lg:pt-4">
            <div className="sheet perforated rotate-[0.6deg] px-6 pt-8 pb-6 sm:px-7">
              <div className="flex items-center justify-between">
                <span className="label">Job ticket</span>
                <span className="font-mono text-xs text-muted">{last ? `No. ${docketNo(last.id)}` : "No runs yet"}</span>
              </div>
              <p className="condensed mt-4 text-4xl">Copy today&apos;s orders</p>
              <dl className="mt-5 space-y-2 font-mono text-[0.8125rem]">
                <div className="leader">
                  <dt className="text-muted">From</dt>
                  <dd>Halden portal, no API</dd>
                </div>
                <div className="leader">
                  <dt className="text-muted">To</dt>
                  <dd>Google Sheet</dd>
                </div>
                <div className="leader">
                  <dt className="text-muted">Runs</dt>
                  <dd>Daily, 06:15 UTC</dd>
                </div>
                {lastSync && (
                  <div className="leader">
                    <dt className="text-muted">Last sync</dt>
                    <dd>
                      {lastSync.orders_count} orders{duration(lastSync) ? ` in ${duration(lastSync)}` : ""}
                    </dd>
                  </div>
                )}
                {last && (
                  <div className="leader">
                    <dt className="text-muted">Latest run</dt>
                    <dd className="flex items-center gap-2">
                      <StatusMark run={last} /> <span>{ago(last.created_at)}</span>
                    </dd>
                  </div>
                )}
              </dl>
              <div className="mt-6">
                <RunButton />
              </div>
              <p className="mt-3 text-sm text-muted">One to two minutes. Each step is recorded with a screenshot.</p>
            </div>
          </div>
        </section>

        {/* Requisition waiting for a person */}
        {approval && (
          <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-8">
            <div className="sheet border-t-4 border-stamp">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule px-5 py-3 sm:px-8">
                <span className="label !text-stamp">Purchase requisition · waiting for you</span>
                <span className="font-mono text-xs text-muted">Raised {ago(approval.created_at)}</span>
              </div>
              <div className="grid gap-8 px-5 py-6 sm:px-8 sm:py-8 lg:grid-cols-12">
                <div className="lg:col-span-4">
                  <h2 className="condensed text-4xl text-balance">
                    Receive stock for {approval.payload.length} {approval.payload.length === 1 ? "item" : "items"}?
                  </h2>
                  <p className="mt-3 text-sm text-pretty text-muted">
                    The agent found these below their reorder level. It posts the receipts in the portal only after you approve, then checks every new
                    total.
                  </p>
                </div>
                <div className="min-w-0 lg:col-span-8">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b-2 border-ink text-left">
                        <th className="label py-2 pr-3 font-normal">Item</th>
                        <th className="label py-2 pr-3 text-right font-normal whitespace-nowrap">On hand</th>
                        <th className="label hidden py-2 pr-3 text-right font-normal whitespace-nowrap sm:table-cell">Reorder at</th>
                        <th className="label py-2 text-right font-normal">Receive</th>
                      </tr>
                    </thead>
                    <tbody>
                      {approval.payload.map((l) => (
                        <tr key={l.sku} className="border-b border-rule">
                          <td className="py-2.5 pr-3">
                            <span className="font-mono text-xs text-muted">{l.sku}</span> <span className="ml-1">{l.name}</span>
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{l.qty}</td>
                          <td className="hidden py-2.5 pr-3 text-right font-mono text-muted tabular-nums sm:table-cell">{l.reorder_level}</td>
                          <td className="py-2.5 text-right font-mono font-semibold text-ok tabular-nums">+{l.add}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="mt-7 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
                    <div className="w-full max-w-60">
                      <div className="h-8 border-b border-ink" />
                      <p className="label mt-1.5">Signed off by</p>
                    </div>
                    <DecideForm id={approval.id} />
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Break the portal */}
        <section className="border-y border-rule-2 bg-paper-2">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-8 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <h2 className="condensed text-5xl text-balance">Break the portal on purpose.</h2>
              <p className="mt-4 text-pretty text-ink-2">
                Scripts break when a site is redesigned. Switch Halden&apos;s portal to its redesign, where the login, menu, buttons and columns all
                have new names, then run the agent again.
              </p>
              <p className="mt-3 text-sm text-pretty text-muted">
                Steps that had to adapt are marked <span className="font-medium text-stamp">fixed by AI</span> on the run&apos;s docket, with what it
                found.
              </p>
            </div>
            <div className="lg:col-span-8">
              <LayoutToggle current={layout} />
            </div>
          </div>
        </section>

        {/* The routine + run ledger */}
        <section className="mx-auto grid max-w-6xl gap-12 px-4 py-16 sm:px-8 sm:py-20 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h2 className="condensed text-5xl">Every morning, in order.</h2>
            <ol className="mt-6">
              {ROUTINE.map((r, i) => (
                <li key={r.what} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-2 border-t border-rule py-3">
                  <span className="font-mono text-sm text-stamp">{String(i + 1).padStart(2, "0")}</span>
                  <div>
                    <p className="font-medium">{r.what}</p>
                    <p className="mt-0.5 text-sm text-pretty text-muted">{r.how}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="min-w-0 lg:col-span-8">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 className="condensed text-5xl">Run ledger</h2>
              <ResetStock className={`${TEXT_LINK} text-muted`}>Reset the demo stock</ResetStock>
            </div>
            {runs.length === 0 ? (
              <p className="sheet mt-6 p-8 text-center text-muted">No runs yet. Use “Run it now” on the job ticket.</p>
            ) : (
              <div className="sheet mt-6">
                <div className="hidden grid-cols-[6.5rem_minmax(0,1fr)_5rem_4.5rem_5.5rem] gap-3 border-b-2 border-ink px-5 py-2.5 sm:grid">
                  <span className="label">Result</span>
                  <span className="label">Run</span>
                  <span className="label text-right">Orders</span>
                  <span className="label text-right">AI fixes</span>
                  <span className="label text-right">When</span>
                </div>
                <ul>
                  {runs.map((r) => (
                    <li key={r.id} className="border-b border-rule last:border-b-0">
                      <Link
                        href={`/runs/${r.id}`}
                        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-5 py-3 transition hover:bg-paper-2 sm:grid-cols-[6.5rem_minmax(0,1fr)_5rem_4.5rem_5.5rem]"
                      >
                        <span>
                          <StatusMark run={r} />
                        </span>
                        <span className="order-last col-span-2 truncate text-sm sm:order-none sm:col-span-1">
                          <span className="font-mono text-xs text-muted">{docketNo(r.id)}</span> {TRIGGER[r.trigger]}
                          {r.layout && <span className="text-muted"> · {r.layout}</span>}
                        </span>
                        <span className="hidden text-right font-mono text-sm tabular-nums sm:block">{r.orders_count ?? "—"}</span>
                        <span className={`hidden text-right font-mono text-sm tabular-nums sm:block ${r.healed_count ? "text-stamp" : "text-faint"}`}>
                          {r.healed_count || "—"}
                        </span>
                        <span className="text-right font-mono text-xs text-muted tabular-nums">{ago(r.created_at)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      </main>

      <CtaBand />
      <SiteFooter />
    </>
  );
}
