import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { db, shotUrl, type ApprovalRow, type RunRow, type StepRow } from "@/lib/db";
import { money } from "@/lib/orders";
import { AutoRefresh, DecideForm } from "@/components/controls";
import { CtaBand, SiteFooter, SiteHeader } from "@/components/chrome";
import { StatusMark, TRIGGER, docketNo, duration, isLive, stamp } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Run docket", robots: { index: false } };

const STEP: Record<StepRow["status"], { label: string; cls: string }> = {
  ok: { label: "Done", cls: "text-ok" },
  healed: { label: "Fixed by AI", cls: "text-stamp" },
  retried: { label: "Done on 2nd try", cls: "text-warn" },
  failed: { label: "Failed", cls: "text-bad" },
  skipped: { label: "Skipped", cls: "text-faint" },
};

export default async function RunPage({ params }: PageProps<"/runs/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [runRes, stepsRes, apprRes] = await Promise.all([
    db().from("pa_runs").select("*").eq("id", id).maybeSingle(),
    db().from("pa_steps").select("*").eq("run_id", id).order("idx"),
    db().from("pa_approvals").select("*").eq("run_id", id).maybeSingle(),
  ]);
  const run = runRes.data as RunRow | null;
  if (!run) notFound();
  const steps = (stepsRes.data ?? []) as StepRow[];
  const approval = apprRes.data as ApprovalRow | null;
  const live = isLive(run);
  const stopped = !live && (run.status === "queued" || run.status === "running");
  const sheet = process.env.NEXT_PUBLIC_SHEET_URL;
  const orders = run.output?.orders ?? [];
  const restocked = run.output?.restocked ?? [];
  const isSync = run.trigger !== "approval";

  const lines: { label: string; value: React.ReactNode }[] = isSync
    ? [
        { label: "Orders copied", value: run.orders_count ?? "—" },
        {
          label: "New rows in the sheet",
          value: run.sheet_rows == null ? "—" : run.sheet_rows === 0 && run.orders_count ? "0, all already there" : run.sheet_rows,
        },
        { label: "Steps fixed by AI", value: run.healed_count },
        { label: "Time", value: duration(run) ?? (live ? "running…" : "—") },
      ]
    : [
        { label: "Receipts posted", value: restocked.length || "—" },
        { label: "Steps fixed by AI", value: run.healed_count },
        { label: "Time", value: duration(run) ?? (live ? "running…" : "—") },
      ];

  return (
    <>
      <AutoRefresh active={live} every={2500} />
      <SiteHeader />

      <main className="mx-auto max-w-3xl px-4 pt-8 pb-20 sm:px-8">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden /> Back to the demo
        </Link>

        <article className="sheet perforated mt-6 px-5 pt-10 pb-8 sm:px-10">
          {/* Docket head */}
          <header className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="label">Run docket · No. {docketNo(run.id)}</p>
              <h1 className="condensed mt-3 text-[clamp(2.5rem,8vw,4rem)] text-balance">{isSync ? "Daily order sync" : "Posting the approved restock"}</h1>
              <p className="mt-3 font-mono text-xs text-muted">
                {stamp(run.created_at)} · {TRIGGER[run.trigger]}
                {run.layout && <> · {run.layout} layout</>}
              </p>
            </div>
            <div className="shrink-0 pt-6">
              <StatusMark run={run} big />
            </div>
          </header>

          <dl className="mt-8 space-y-2.5 border-t-2 border-ink pt-5 font-mono text-sm">
            {lines.map((l) => (
              <div key={l.label} className="leader">
                <dt className="text-muted">{l.label}</dt>
                <dd className="tabular-nums">{l.value}</dd>
              </div>
            ))}
          </dl>

          {live && run.status === "queued" && (
            <p role="status" className="mt-6 border-l-2 border-info bg-paper-2 px-4 py-3 text-sm">
              Starting a fresh browser in the cloud. The first step usually appears within a minute, and this docket fills in by itself.
            </p>
          )}
          {stopped && (
            <p className="mt-6 border-l-2 border-bad bg-paper-2 px-4 py-3 text-sm text-bad">
              This run stopped without reporting back.{" "}
              <Link href="/" className="underline">
                Start a new one
              </Link>
              .
            </p>
          )}
          {run.error && <p className="mt-6 border-l-2 border-bad bg-paper-2 px-4 py-3 text-sm text-bad">{run.error}</p>}

          {approval?.status === "pending" && (
            <section className="mt-8 border-2 border-dashed border-stamp/60 p-5">
              <p className="label !text-stamp">Waiting for a person</p>
              <p className="mt-2 font-medium">Receive stock for {approval.payload.length} items?</p>
              <ul className="mt-3 space-y-1.5 font-mono text-[0.8125rem]">
                {approval.payload.map((l) => (
                  <li key={l.sku} className="leader">
                    <span>
                      {l.sku} <span className="text-muted">({l.qty} on hand)</span>
                    </span>
                    <span className="font-semibold text-ok">+{l.add}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-5">
                <DecideForm id={approval.id} />
              </div>
            </section>
          )}
          {approval && approval.status !== "pending" && (
            <p className="mt-6 text-sm text-muted">
              Restock request: <span className="font-medium text-ink">{approval.status}</span>
              {approval.executed_run_id && approval.executed_run_id !== run.id && (
                <>
                  {" "}
                  ·{" "}
                  <Link className="text-stamp underline underline-offset-4" href={`/runs/${approval.executed_run_id}`}>
                    see the run that posted it
                  </Link>
                </>
              )}
            </p>
          )}

          {/* Steps */}
          <section className="mt-10">
            <h2 className="label">Step by step</h2>
            {steps.length === 0 ? (
              <p className="mt-4 text-muted">{live ? "Waiting for the first step…" : "No steps were recorded."}</p>
            ) : (
              <ol className="mt-3">
                {steps.map((s) => {
                  const st = STEP[s.status];
                  const img = shotUrl(s.screenshot);
                  return (
                    <li key={s.id} className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-2 border-t border-rule py-5">
                      <span className="pt-0.5 font-mono text-sm text-faint">{String(s.idx).padStart(2, "0")}</span>
                      <div className="grid min-w-0 gap-x-5 gap-y-3 sm:grid-cols-[minmax(0,1fr)_9.5rem]">
                        <div className="min-w-0">
                          <p className="font-medium">{s.name}</p>
                          <p className={`mt-0.5 font-mono text-[0.6875rem] tracking-[0.06em] uppercase ${st.cls}`}>
                            {st.label}
                            {s.ms != null && <span className="text-faint"> · {(s.ms / 1000).toFixed(1)}s</span>}
                          </p>
                        {s.detail && (
                          <p
                            className={`mt-2 text-sm text-pretty break-words ${s.status === "healed" ? "border-l-2 border-stamp bg-stamp-soft px-3 py-2 text-ink-2" : s.status === "failed" ? "text-bad" : "text-muted"}`}
                          >
                            {s.detail}
                          </p>
                        )}
                        </div>
                        {img && (
                          <a
                            href={img}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Open the full screenshot"
                            className="block w-full max-w-[15rem] self-start border border-rule bg-paper-2 p-1 shadow-[2px_2px_0_var(--color-rule)] transition hover:border-ink sm:max-w-none"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element -- screenshots are plain JPEGs from storage */}
                            <img src={img} alt={`Screenshot after: ${s.name}`} loading="lazy" className="aspect-[16/10] w-full object-cover object-top" />
                          </a>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          {restocked.length > 0 && (
            <section className="mt-6 border-t-2 border-ink pt-5">
              <h2 className="label">Posted in the portal</h2>
              <ul className="mt-3 space-y-1.5 font-mono text-sm">
                {restocked.map((l) => (
                  <li key={l.sku} className="leader">
                    <span>
                      {l.sku} <span className="text-muted">{l.name}</span>
                    </span>
                    <span className="font-semibold text-ok">+{l.add}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {orders.length > 0 && (
            <section className="mt-6 border-t-2 border-ink pt-5">
              <h2 className="label">What it copied · {orders.length} orders</h2>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[560px] font-mono text-[0.8125rem]">
                  <thead>
                    <tr className="border-b border-ink text-left">
                      {["PO", "Customer", "SKU", "Qty", "Total", "Status"].map((h) => (
                        <th key={h} className={`label py-2 pr-3 font-normal ${h === "Qty" || h === "Total" ? "text-right" : ""}`}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {orders.slice(0, 12).map((o) => (
                      <tr key={o.po} className="border-b border-rule">
                        <td className="py-2 pr-3 whitespace-nowrap">{o.po}</td>
                        <td className="py-2 pr-3 font-sans">{o.customer}</td>
                        <td className="py-2 pr-3 text-muted">{o.sku}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{o.qty}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">${money(o.total)}</td>
                        <td className="py-2 text-muted">{o.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {orders.length > 12 && (
                <p className="mt-3 text-sm text-muted">
                  and {orders.length - 12} more
                  {run.sheet_rows != null && sheet && (
                    <>
                      {" "}in the{" "}
                      <a href={sheet} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-ink underline underline-offset-4 hover:text-stamp">
                        Google Sheet <ArrowUpRight className="size-3" aria-hidden />
                      </a>
                    </>
                  )}
                  .
                </p>
              )}
            </section>
          )}

          <p className="mt-10 border-t border-dashed border-rule-2 pt-4 text-center font-mono text-[0.6875rem] tracking-[0.08em] text-faint uppercase">
            End of docket · {docketNo(run.id)}
          </p>
        </article>
      </main>

      {!live && <CtaBand compact />}
      <SiteFooter />
    </>
  );
}
