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
          <h1 className={ui.pageTitle}>Wallet</h1>
          <p className={ui.pageSubtitle}>View your coin balance and ledger activity.</p>
        </div>
      </div>

      {balance.error ? (
        <p className="mb-4 rounded-xl bg-error-wash px-4 py-3 text-[0.92rem] font-semibold text-error" role="alert">
          Could not load your balance. Refresh the page to try again.
        </p>
      ) : (
        <div className="mb-6 rounded-2xl border border-line bg-lavender px-6 py-5">
          <p className="m-0 font-bold text-ink">Available balance</p>
          <strong className="mt-1 block text-[2.4rem] leading-none tracking-tight tabular-nums text-ink">
            {balance.data.available} coins
          </strong>
          <p className="mt-2 mb-0 text-[0.86rem] font-medium text-muted">
            New accounts receive 100 coins once. Publishing a new listing costs {listingPublishFee} coins.
          </p>
        </div>
      )}

      <h2 className={`${ui.sectionTitle} mb-3`}>Transaction history</h2>

      {history.error ? (
        <p className="mb-4 rounded-xl bg-error-wash px-4 py-3 text-[0.92rem] font-semibold text-error" role="alert">
          Could not load your transaction history.
        </p>
      ) : history.data.length === 0 ? (
        <div className={ui.card}>
          <p className="m-0 text-muted">No transactions yet.</p>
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
                  <h3 className="m-0 text-[1.02rem]">{label}</h3>
                  <time className="mt-0.5 block text-[0.84rem] text-muted" dateTime={date}>
                    {dates.format(new Date(date))}
                  </time>
                </div>
                <span
                  className={`${ui.pill} text-[0.9rem] tabular-nums ${
                    credit ? "bg-mint text-success" : "bg-error-wash text-error"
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
