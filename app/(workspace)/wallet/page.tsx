import { ui } from "@/app/ui";
import { listingPublishFee } from "@/lib/credits/listing-fee";
import { readBalance, readWalletHistory } from "@/lib/credits/wallet";
import { requireMember } from "@/lib/identity/require-member";

export const dynamic = "force-dynamic";
export const metadata = { title: "Wallet" };

const transactionLabels: Record<string, string> = {
  welcome_grant: "Welcome grant",
  campaign_publish_fee: "Listing publish fee",
  campaign_escrow_lock: "Campaign escrow locked",
  campaign_escrow_refund: "Unused escrow refunded",
  campaign_escrow_payout: "Engagement reward",
  eligible_like: "Like reward",
  eligible_share: "Share reward",
  in_app_feedback: "Feedback reward",
};

const dates = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

export default async function WalletPage() {
  const { client, memberId } = await requireMember();
  const [balance, history] = await Promise.all([
    readBalance(client, memberId),
    readWalletHistory(client, memberId),
  ]);

  return (
    <section>
      <div className={ui.pageHeading}>
        <div>
          <span className={`${ui.pill} mb-2 bg-sunburst`}>Immutable ledger</span>
          <h1 className={ui.pageTitle}>Wallet</h1>
          <p className={ui.pageSubtitle}>View your live coin balance and every verified ledger entry.</p>
        </div>
      </div>

      {balance.error ? (
        <p className="mb-4 rounded-[18px] border border-carbon bg-error-wash px-4 py-3 text-[0.92rem] font-bold text-error" role="alert">
          Could not load your balance. Refresh the page to try again.
        </p>
      ) : (
        <div className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="rounded-[24px] border border-carbon bg-lavender px-7 py-6">
            <p className="m-0 text-xs font-extrabold uppercase tracking-[0.04em] text-carbon">Available balance</p>
            <strong className="mt-2 block font-display text-[4.2rem] leading-[0.85] font-bold tabular-nums text-carbon">
              {balance.data.available}
              <span className="ml-2 text-[1.8rem] uppercase">coins</span>
            </strong>
          </div>
          <div className="flex flex-col justify-center gap-2 rounded-[24px] border border-carbon bg-sunburst px-7 py-6">
            <p className="m-0 text-xs font-extrabold uppercase tracking-[0.04em] text-carbon">Coin schedule</p>
            <p className="m-0 text-[0.92rem] font-bold text-carbon">Welcome bonus: +100 coins once</p>
            <p className="m-0 text-[0.92rem] font-bold text-carbon">Like / Share / Feedback: +2 coins</p>
            <p className="m-0 text-[0.92rem] font-bold text-carbon">Publish escrow: {listingPublishFee} coins (refundable)</p>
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
