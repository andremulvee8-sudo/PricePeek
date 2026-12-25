import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../lib/supabaseAdmin";

export const dynamic = "force-dynamic";

function response(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store, max-age=0" },
  });
}

export async function GET(request: Request) {
  const allowedEmail = process.env.PRICEPEEK_ADMIN_EMAIL?.trim().toLowerCase();
  const authorization = request.headers.get("authorization");
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];

  if (!allowedEmail || !token) {
    return response({ error: "Not authorized." }, 401);
  }

  const { data: authData, error: authError } = await supabaseAdmin.auth.getUser(token);
  if (authError || authData.user?.email?.trim().toLowerCase() !== allowedEmail) {
    return response({ error: "Not authorized." }, 403);
  }

  try {
    const [total, active, due, failedProducts, runs] = await Promise.all([
      supabaseAdmin.from("tracked_products").select("id", { count: "exact", head: true }),
      supabaseAdmin.from("tracked_products").select("id", { count: "exact", head: true }).eq("is_active", true),
      supabaseAdmin.from("tracked_products").select("id", { count: "exact", head: true }).eq("is_active", true).lte("next_check_at", new Date().toISOString()),
      supabaseAdmin.from("tracked_products").select("id", { count: "exact", head: true }).gt("consecutive_failures", 0),
      supabaseAdmin
        .from("price_check_runs")
        .select("status, started_at, completed_at, checked_count, updated_count, lookup_failure_count, push_failure_count")
        .order("started_at", { ascending: false })
        .limit(7),
    ]);

    if (total.error || active.error || due.error || failedProducts.error || runs.error) {
      console.error("Could not load admin usage metrics.");
      return response({ error: "Usage information is temporarily unavailable." }, 503);
    }

    let provider: { creditsUsed: number | null; creditsRemaining: number | null; resetAt: string | null } | null = null;
    const rainforestApiKey = process.env.RAINFOREST_API_KEY;
    if (rainforestApiKey) {
      try {
        const providerResponse = await fetch(
          `https://api.rainforestapi.com/account?api_key=${encodeURIComponent(rainforestApiKey)}`,
          { cache: "no-store", signal: AbortSignal.timeout(10_000) }
        );
        const payload: unknown = await providerResponse.json();
        const account = typeof payload === "object" && payload !== null && "account_info" in payload
          ? (payload as { account_info?: Record<string, unknown> }).account_info
          : undefined;
        if (providerResponse.ok && account) {
          provider = {
            creditsUsed: typeof account.credits_used === "number" ? account.credits_used : null,
            creditsRemaining: typeof account.credits_remaining === "number" ? account.credits_remaining : null,
            resetAt: typeof account.credits_reset_at === "string" ? account.credits_reset_at : null,
          };
        }
      } catch {
        provider = null;
      }
    }

    return response({
      products: {
        total: total.count ?? 0,
        active: active.count ?? 0,
        dueNow: due.count ?? 0,
        inFailureBackoff: failedProducts.count ?? 0,
      },
      provider,
      recentRuns: (runs.data ?? []).map((run) => ({
        status: run.status,
        startedAt: run.started_at,
        completedAt: run.completed_at,
        checked: run.checked_count,
        updated: run.updated_count,
        lookupFailures: run.lookup_failure_count,
        pushFailures: run.push_failure_count,
      })),
    });
  } catch {
    console.error("Could not load admin usage metrics.");
    return response({ error: "Usage information is temporarily unavailable." }, 503);
  }
}
