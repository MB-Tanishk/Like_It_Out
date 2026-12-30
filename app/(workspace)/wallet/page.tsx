import { ui } from "@/app/ui";
import { CoinIcon } from "@/app/coin-icon";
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
          <h1 className={ui.pageTitle}>Wallet</h1>
          <p className={ui.pageSubtitle}>Live coin balance, activity overview, and immutable ledger history.</p>
        </div>
      </div>

      {balance.error ? (
        <p className="mb-4 rounded-lg border border-error/20 bg-error-wash px-4 py-3 text-[0.88rem] font-medium text-error" role="alert">
          Could not load your balance. Refresh the page to try again.
        </p>
      ) : (
        <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          <div className={`${ui.card} xl:col-span-2`}>
            <p className="m-0 text-xs font-semibold text-muted">Available balance</p>
            <strong className="mt-2 inline-flex items-center gap-2.5 text-[2.4rem] leading-none font-bold tracking-tight tabular-nums text-ink">
              <CoinIcon size={30} />
              {balance.data.available}
              <span className="text-base font-medium text-muted">coins</span>
            </strong>
          </div>
          <div className={ui.card}>
            <p className="m-0 text-xs font-semibold text-muted">Total earned (recent)</p>
            <strong className="mt-2 block text-[1.9rem] leading-none font-bold tabular-nums text-success">
              +{totalEarned}
            </strong>
            <span className="mt-1.5 block text-xs text-muted">{rewardCount} rewards</span>
          </div>
          <div className={ui.card}>
            <p className="m-0 text-xs font-semibold text-muted">Coin schedule</p>
            <ul className="m-0 mt-2 grid list-none gap-1 p-0 text-xs font-medium text-ink">
              <li>Publish post: 25 coins (one-time)</li>
              <li>Like / Share / Feedback: +2 coins</li>
              <li>Likes per post: Unlimited</li>
            </ul>
          </div>
        </div>
      )}

      {chartData.length > 0 && (
        <div className={`${ui.card} mb-6`}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className={ui.sectionTitle}>Coin flow</h2>
              <p className="m-0 mt-0.5 text-xs text-muted">Daily earned vs spent from your recent ledger entries</p>
            </div>
            <div className="flex items-center gap-4 text-xs font-medium text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block size-2.5 rounded-full bg-emerald-500" /> Earned (+{totalEarned})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block size-2.5 rounded-full bg-rose-500" /> Spent (-{totalSpent})
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 items-end gap-3 pt-1 sm:grid-cols-4 lg:grid-cols-7">
            {chartData.map((bucket) => {
              const earnedPct = bucket.earned > 0 ? Math.max(10, Math.round((bucket.earned / maxBar) * 100)) : 0;
              const spentPct = bucket.spent > 0 ? Math.max(10, Math.round((bucket.spent / maxBar) * 100)) : 0;
              return (
                <div key={bucket.label} className="flex flex-col items-center gap-2">
                  <div className="flex h-32 w-full items-end justify-center gap-1.5 rounded-lg bg-sky px-2 pb-2 pt-3">
                    <div
                      className="w-4 rounded-t-md bg-emerald-500"
                      style={{ height: `${earnedPct}%`, display: bucket.earned > 0 ? "block" : "none" }}
                      title={`Earned: +${bucket.earned} coins`}
                    />
                    <div
                      className="w-4 rounded-t-md bg-rose-500"
                      style={{ height: `${spentPct}%`, display: bucket.spent > 0 ? "block" : "none" }}
                      title={`Spent: -${bucket.spent} coins`}
                    />
                  </div>
                  <div className="text-center">
                    <p className="m-0 text-xs font-semibold text-ink">{bucket.label}</p>
                    <p className="m-0 text-[0.72rem] tabular-nums text-muted">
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
          <span className="text-xs font-medium text-muted tabular-nums">{history.data.length} entries</span>
        )}
      </div>

      {history.error ? (
        <p className="mb-4 rounded-lg border border-error/20 bg-error-wash px-4 py-3 text-[0.88rem] font-medium text-error" role="alert">
          Could not load your transaction history.
        </p>
      ) : history.data.length === 0 ? (
        <div className={ui.card}>
          <p className="m-0 text-muted">No transactions yet.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-paper shadow-xs">
          <ul className="m-0 list-none divide-y divide-line p-0">
            {history.data.map((entry) => {
              const date = entry.created_at;
              const amount = entry.wallet_postings[0].amount;
              const label = transactionLabels[entry.kind] ?? "Wallet transaction";
              const credit = amount > 0;
              return (
                <li key={entry.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-sky/40">
                  <div>
                    <p className="m-0 text-sm font-semibold text-ink">{label}</p>
                    <time className="mt-0.5 block text-xs text-muted" dateTime={date}>
                      {dates.format(new Date(date))}
                    </time>
                  </div>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                      credit ? "bg-mint text-success" : "bg-error-wash text-error"
                    }`}
                  >
                    {credit ? "+" : ""}{amount} coins
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
