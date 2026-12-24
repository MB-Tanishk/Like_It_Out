import { ui } from "@/app/ui";
import { readBalance, readWalletHistory } from "@/lib/credits/wallet";
import { requireMember } from "@/lib/identity/require-member";

export const dynamic = "force-dynamic";
export const metadata = { title: "Wallet" };

const transactionLabels: Record<string, string> = {
  welcome_grant: "Welcome grant",
  campaign_publish_fee: "Listing publish fee",
  campaign_escrow_lock: "Campaign escrow locked",
  campaign_escrow_refund: "Escrow refunded",
  campaign_escrow_payout: "Engagement reward",
  eligible_like: "Like reward",
  eligible_share: "Share reward",
  in_app_feedback: "Feedback reward",
};

const dates = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });
const shortDates = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

export default async function WalletPage() {
  const { client, memberId } = await requireMember();
  const [balance, history] = await Promise.all([
    readBalance(client, memberId),
    readWalletHistory(client, memberId),
  ]);

  const rows = history.data ?? [];
  const totalEarned = rows.reduce((sum, r) => {
    const amt = r.wallet_postings[0]?.amount ?? 0;
    return amt > 0 ? sum + amt : sum;
  }, 0);
  const totalSpent = rows.reduce((sum, r) => {
    const amt = r.wallet_postings[0]?.amount ?? 0;
    return amt < 0 ? sum + Math.abs(amt) : sum;
  }, 0);
  const rewardCount = rows.filter((r) =>
    ["eligible_like", "eligible_share", "in_app_feedback", "campaign_escrow_payout"].includes(r.kind),
  ).length;

  // Build crisp 7-bucket daily bar chart from real ledger rows (oldest -> newest).
  const chartBuckets = new Map<string, { label: string; earned: number; spent: number }>();
  for (const r of [...rows].reverse()) {
    const d = new Date(r.created_at);
    const key = d.toISOString().slice(0, 10);
    const label = shortDates.format(d);
    const bucket = chartBuckets.get(key) ?? { label, earned: 0, spent: 0 };
    const amt = r.wallet_postings[0]?.amount ?? 0;
    if (amt > 0) bucket.earned += amt;
    if (amt < 0) bucket.spent += Math.abs(amt);
    chartBuckets.set(key, bucket);
  }
  const chartData = Array.from(chartBuckets.values()).slice(-7);
  const maxBar = Math.max(10, ...chartData.map((b) => Math.max(b.earned, b.spent)));

  return (
    <section>
      <div className={ui.pageHeading}>
        <div>
          <span className={`${ui.pill} mb-2 bg-sunburst`}>Immutable ledger</span>
          <h1 className={ui.pageTitle}>Wallet</h1>
          <p className={ui.pageSubtitle}>Live balance, coin activity graph, and every verified ledger entry.</p>
        </div>
      </div>

      {balance.error ? (
        <p className="mb-4 rounded-[18px] border border-carbon bg-error-wash px-4 py-3 text-[0.92rem] font-bold text-error" role="alert">
          Could not load your balance. Refresh the page to try again.
        </p>
      ) : (
        <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-[24px] border border-carbon bg-lavender px-6 py-5 xl:col-span-2">
            <p className="m-0 text-xs font-extrabold uppercase tracking-[0.04em] text-carbon">Available balance</p>
            <strong className="mt-2 block font-display text-[4rem] leading-[0.85] font-bold tabular-nums text-carbon">
              {balance.data.available}
              <span className="ml-2 text-[1.6rem] uppercase">coins</span>
            </strong>
          </div>
          <div className="flex flex-col justify-between rounded-[24px] border border-carbon bg-mint px-6 py-5">
            <p className="m-0 text-xs font-extrabold uppercase tracking-[0.04em] text-carbon">Earned (recent)</p>
            <strong className="mt-2 block font-display text-[2.8rem] leading-[0.9] font-bold tabular-nums text-carbon">
              +{totalEarned}
            </strong>
            <span className="text-xs font-bold text-carbon/80">{rewardCount} rewards</span>
          </div>
          <div className="flex flex-col justify-between rounded-[24px] border border-carbon bg-sunburst px-6 py-5">
            <p className="m-0 text-xs font-extrabold uppercase tracking-[0.04em] text-carbon">Economy rules</p>
            <p className="m-0 mt-2 text-sm font-bold text-carbon">Publish post: 25 coins (one-time)</p>
            <p className="m-0 text-sm font-bold text-carbon">Like / Share / Feedback: +2 coins</p>
            <p className="m-0 text-sm font-bold text-carbon">Likes per post: Unlimited</p>
          </div>
        </div>
      )}

      {/* Earned vs Spent Bar Chart */}
      {chartData.length > 0 && (
        <div className={`${ui.card} mb-8 bg-paper`}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className={ui.sectionTitle}>Coin flow graph</h2>
              <p className="m-0 mt-0.5 text-sm font-medium text-muted">
                Earned vs spent coins from your recent ledger entries
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs font-bold uppercase tracking-[0.03em]">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block size-3 rounded-full border border-carbon bg-mint" /> Earned (+{totalEarned})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block size-3 rounded-full border border-carbon bg-ember" /> Spent (-{totalSpent})
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 items-end gap-4 pt-2 sm:grid-cols-4 lg:grid-cols-7">
            {chartData.map((bucket) => {
              const earnedPct = bucket.earned > 0 ? Math.max(12, Math.round((bucket.earned / maxBar) * 100)) : 0;
              const spentPct = bucket.spent > 0 ? Math.max(12, Math.round((bucket.spent / maxBar) * 100)) : 0;
              return (
                <div key={bucket.label} className="flex flex-col items-center gap-2">
                  <div className="flex h-36 w-full items-end justify-center gap-1.5 rounded-[16px] border border-carbon bg-sky/30 px-2 pb-2 pt-3">
                    <div
                      className="w-5 rounded-full border border-carbon bg-mint transition-all"
                      style={{ height: `${earnedPct}%`, display: bucket.earned > 0 ? "block" : "none" }}
                      title={`Earned: +${bucket.earned} coins`}
                    />
                    <div
                      className="w-5 rounded-full border border-carbon bg-ember transition-all"
                      style={{ height: `${spentPct}%`, display: bucket.spent > 0 ? "block" : "none" }}
                      title={`Spent: -${bucket.spent} coins`}
                    />
                  </div>
                  <div className="text-center">
                    <p className="m-0 text-xs font-extrabold text-carbon">{bucket.label}</p>
                    <p className="m-0 text-[0.72rem] font-bold tabular-nums text-muted">
                      +{bucket.earned}{bucket.spent > 0 ? ` / -${bucket.spent}` : ""}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className={ui.sectionTitle}>Transaction history</h2>
        {!history.error && history.data && (
          <span className={`${ui.pill} bg-paper tabular-nums`}>{history.data.length} entries</span>
        )}
      </div>

      {history.error ? (
        <p className="mb-4 rounded-[18px] border border-carbon bg-error-wash px-4 py-3 text-[0.92rem] font-bold text-error" role="alert">
          Could not load your transaction history.
        </p>
      ) : history.data.length === 0 ? (
        <div className={ui.card}>
          <p className="m-0 font-medium text-muted">No transactions yet.</p>
        </div>
      ) : (
        <ul className="m-0 grid list-none gap-3 p-0">
          {history.data.map((entry) => {
            const date = entry.created_at;
            const amount = entry.wallet_postings[0].amount;
            const label = transactionLabels[entry.kind] ?? "Wallet transaction";
            const credit = amount > 0;
            return (
              <li key={entry.id} className={`${ui.listCard} flex flex-wrap items-center justify-between gap-3`}>
                <div>
                  <h3 className="m-0 text-[1rem] font-extrabold text-carbon">{label}</h3>
                  <time className="mt-0.5 block text-[0.82rem] font-medium text-muted" dateTime={date}>
                    {dates.format(new Date(date))}
                  </time>
                </div>
                <span
                  className={`${ui.pill} text-[0.84rem] tabular-nums ${
                    credit ? "bg-mint text-carbon" : "bg-error-wash text-error"
                  }`}
                >
                  {credit ? "+" : ""}{amount} coins
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
