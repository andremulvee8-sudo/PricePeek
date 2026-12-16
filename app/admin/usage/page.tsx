"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "../../components/AuthProvider";
import Navbar from "../../components/Navbar";

type UsageData = {
  products: { total: number; active: number; dueNow: number; inFailureBackoff: number };
  provider: { creditsUsed: number | null; creditsRemaining: number | null; resetAt: string | null } | null;
  recentRuns: Array<{
    status: string;
    startedAt: string;
    completedAt: string | null;
    checked: number;
    updated: number;
    lookupFailures: number;
    pushFailures: number;
  }>;
};

function displayTime(value: string | null) {
  if (!value) return "Not available";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export default function AdminUsagePage() {
  const { accessToken, isLoading } = useAuth();
  const [data, setData] = useState<UsageData | null>(null);
  const [message, setMessage] = useState("Loading usage information…");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!accessToken) return;
    try {
      const result = await fetch("/api/admin/usage", {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
      });
      const payload = await result.json();
      if (!result.ok) throw new Error(payload.error || "Could not load usage information.");
      setData(payload as UsageData);
      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load usage information.");
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <Navbar />
      <section className="mx-auto max-w-5xl px-4 pb-16 pt-8 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wider text-green-400">Private admin</p>
            <h1 className="mt-2 text-3xl font-bold">Usage overview</h1>
            <p className="mt-2 text-slate-400">Aggregate service metrics only. No product names or customer details.</p>
          </div>
          <button onClick={() => { setLoading(true); void load(); }} disabled={loading || isLoading} className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-semibold hover:border-green-400 disabled:opacity-50">
            {loading ? "Refreshing…" : "Refresh"}
          </button>
        </div>

        {isLoading ? <p className="mt-8 text-slate-300">Checking sign-in…</p> : !accessToken ? (
          <p className="mt-8 rounded-xl border border-amber-400/40 bg-amber-400/10 p-4 text-amber-100">Sign in with the admin account to view this page.</p>
        ) : message ? (
          <p role="status" className="mt-8 rounded-xl border border-amber-400/40 bg-amber-400/10 p-4 text-amber-100">{message}</p>
        ) : data ? (
          <>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[["Tracked products", data.products.total], ["Active tracking", data.products.active], ["Due for checks", data.products.dueNow], ["In retry backoff", data.products.inFailureBackoff]].map(([label, value]) => (
                <article key={label} className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
                  <p className="text-sm text-slate-400">{label}</p><p className="mt-2 text-3xl font-bold">{value}</p>
                </article>
              ))}
            </div>

            <section className="mt-6 rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-6">
              <h2 className="text-xl font-semibold">Rainforest credits</h2>
              {data.provider ? <dl className="mt-4 grid gap-4 sm:grid-cols-3">
                <div><dt className="text-sm text-slate-400">Remaining</dt><dd className="mt-1 text-lg font-semibold">{data.provider.creditsRemaining ?? "Unknown"}</dd></div>
                <div><dt className="text-sm text-slate-400">Used</dt><dd className="mt-1 text-lg font-semibold">{data.provider.creditsUsed ?? "Unknown"}</dd></div>
                <div><dt className="text-sm text-slate-400">Next reset</dt><dd className="mt-1 text-lg font-semibold">{displayTime(data.provider.resetAt)}</dd></div>
              </dl> : <p className="mt-3 text-slate-300">Credit balance is unavailable. Check the provider dashboard.</p>}
            </section>

            <section className="mt-6 rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-6">
              <h2 className="text-xl font-semibold">Recent scheduled checks</h2>
              {data.recentRuns.length ? <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm">
                <thead className="text-slate-400"><tr><th className="py-2 pr-4">Started</th><th className="py-2 pr-4">Status</th><th className="py-2 pr-4">Checked</th><th className="py-2 pr-4">Updated</th><th className="py-2 pr-4">Lookup failures</th><th className="py-2">Push failures</th></tr></thead>
                <tbody>{data.recentRuns.map((run, index) => <tr key={`${run.startedAt}-${index}`} className="border-t border-slate-800"><td className="py-3 pr-4">{displayTime(run.startedAt)}</td><td className="py-3 pr-4">{run.status}</td><td className="py-3 pr-4">{run.checked}</td><td className="py-3 pr-4">{run.updated}</td><td className="py-3 pr-4">{run.lookupFailures}</td><td className="py-3">{run.pushFailures}</td></tr>)}</tbody>
              </table></div> : <p className="mt-3 text-slate-400">No scheduled check runs yet.</p>}
            </section>
          </>
        ) : null}
        <Link href="/" className="mt-8 inline-flex text-sm text-green-300 hover:text-green-200">← Back to PricePeek</Link>
      </section>
    </main>
  );
}
