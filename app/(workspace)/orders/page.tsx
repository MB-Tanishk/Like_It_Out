import Link from "next/link";
import { CoinIcon } from "@/app/coin-icon";
import { PlatformIcon } from "@/app/platform-icon";
import { ui } from "@/app/ui";
import { Icon } from "@/app/ui-icon";
import { platforms, readChoice } from "@/lib/campaigns/listings";
import { SERVICES_BY_PLATFORM, type ServicePlatform } from "@/lib/campaigns/services";
import { readBalance } from "@/lib/credits/wallet";
import { requireMember } from "@/lib/identity/require-member";
import { OrdersTabs, type OrderTab } from "./orders-tabs";

export const dynamic = "force-dynamic";
export const metadata = { title: "Orders" };

const SERVICE_TO_ACTION: Record<string, string> = {
  like: "eligible_like",
  share: "eligible_share",
  comment: "in_app_feedback",
  subscribe: "eligible_subscribe",
  follow: "eligible_follow",
  view: "eligible_view",
  save: "eligible_save",
  repost: "eligible_repost",
  story: "eligible_story",
};

const SERVICE_LABELS: Record<string, string> = {
  like: "Like",
  share: "Share",
  comment: "Comment",
  subscribe: "Subscribe",
  follow: "Follow",
  view: "View",
  save: "Save",
  repost: "Repost",
  story: "Story",
};

function computeOrderCoins(platform: string, requestedServices: string[], quantity: number): number {
  const catalog =
    platform in SERVICES_BY_PLATFORM ? SERVICES_BY_PLATFORM[platform as ServicePlatform] : null;
  if (!catalog || requestedServices.length === 0) return 25;
  const priceMap = new Map(catalog.map((s) => [s.id, s.coins]));
  const unique = [...new Set(requestedServices)];
  const unitTotal = unique.reduce((sum, id) => sum + (priceMap.get(id) ?? 0), 0);
  return unitTotal > 0 ? unitTotal * Math.max(1, quantity) : 25;
}

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { client, memberId } = await requireMember();
  const { tab } = await searchParams;
  const activeTab: OrderTab =
    tab === "active" ? "active" : tab === "completed" ? "completed" : "all";

  const [campaignsRes, balance] = await Promise.all([
    client
      .from("campaigns")
      .select(
        "id, title, platform, canonical_url, preview_url, state, created_at, requested_services, order_quantity",
      )
      .eq("owner_id", memberId)
      .neq("state", "removed")
      .order("created_at", { ascending: false }),
    readBalance(client, memberId),
  ]);

  let rows = campaignsRes.data;
  if (campaignsRes.error?.code === "42703") {
    const fallback = await client
      .from("campaigns")
      .select("id, title, platform, canonical_url, preview_url, state, created_at")
      .eq("owner_id", memberId)
      .neq("state", "removed")
      .order("created_at", { ascending: false });
    rows = fallback.data
      ? fallback.data.map((r) => ({ ...r, requested_services: [] as string[], order_quantity: 1 }))
      : null;
  }

  const campaignIds = (rows ?? []).map((r) => r.id);
  const engagementsRes = campaignIds.length
    ? await client
        .from("campaign_engagements")
        .select("campaign_id, action_kind, status")
        .in("campaign_id", campaignIds)
        .in("status", ["approved", "auto_settled"])
    : { data: [] as Array<{ campaign_id: string; action_kind: string; status: string }> };

  const progressByCampaign = new Map<string, Map<string, number>>();
  for (const row of engagementsRes.data ?? []) {
    const actionMap = progressByCampaign.get(row.campaign_id) ?? new Map<string, number>();
    actionMap.set(row.action_kind, (actionMap.get(row.action_kind) ?? 0) + 1);
    progressByCampaign.set(row.campaign_id, actionMap);
  }

  const orders = (rows ?? []).map((row) => {
    const services = [...new Set((row.requested_services ?? []).map((s) => s.trim().toLowerCase()).filter(Boolean))];
    const quantity = Math.max(1, row.order_quantity ?? 1);
    const actionMap = progressByCampaign.get(row.id) ?? new Map<string, number>();

    let completedCount = 0;
    let targetCount = 0;

    if (services.length > 0) {
      for (const serviceId of services) {
        const actionKind = SERVICE_TO_ACTION[serviceId];
        const done = actionKind ? (actionMap.get(actionKind) ?? 0) : 0;
        completedCount += Math.min(done, quantity);
        targetCount += quantity;
      }
    } else {
      for (const count of actionMap.values()) {
        completedCount += count;
      }
    }

    const isCompleted = targetCount > 0 && completedCount >= targetCount;
    const isActive = !isCompleted && row.state === "active";
    const coinsSpent = computeOrderCoins(row.platform, services, quantity);
    const pct = targetCount > 0 ? Math.min(100, Math.round((completedCount / targetCount) * 100)) : 0;

    return {
      ...row,
      services,
      quantity,
      completedCount,
      targetCount,
      isCompleted,
      isActive,
      coinsSpent,
      pct,
    };
  });

  const activeOrders = orders.filter((o) => o.isActive);
  const completedOrders = orders.filter((o) => o.isCompleted);
  const visibleOrders =
    activeTab === "active"
      ? activeOrders
      : activeTab === "completed"
        ? completedOrders
        : orders;

  return (
    <section>
      <div className={ui.pageHeading}>
        <div>
          <h1 className={ui.pageTitle}>Orders</h1>
          <p className={ui.pageSubtitle}>
            Track all your active and completed promotion orders in one place.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {balance.data && (
            <Link href="/wallet" className={`${ui.pill} px-3 py-1.5 text-[0.86rem] tabular-nums no-underline`}>
              <CoinIcon size={15} />
              {balance.data.available} coins
            </Link>
          )}
          <Link className={ui.btnPrimary} href="/listings?tab=youtube">
            <Icon name="add" size={18} /> New order
          </Link>
        </div>
      </div>

      <OrdersTabs
        activeTab={activeTab}
        counts={{
          all: orders.length,
          active: activeOrders.length,
          completed: completedOrders.length,
        }}
      >
        {visibleOrders.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-16 text-center">
            <div className="mb-3.5 flex size-12 items-center justify-center rounded-2xl border border-line bg-paper text-muted shadow-xs">
              <Icon name="orders" size={20} />
            </div>
            <h2 className="m-0 text-base font-bold text-ink">
              {activeTab === "active"
                ? "No active orders"
                : activeTab === "completed"
                  ? "No completed orders yet"
                  : "No orders yet"}
            </h2>
            <p className="m-0 mt-1 max-w-sm text-sm text-muted">
              {activeTab === "completed"
                ? "Orders will move here once all requested actions are completed."
                : "Create an order from your connected Instagram or YouTube posts."}
            </p>
            {activeTab !== "completed" && (
              <Link className={`${ui.btnPrimary} mt-4`} href="/listings">
                <Icon name="add" size={17} /> Add an order
              </Link>
            )}
          </div>
        ) : (
          <ul className="m-0 grid list-none gap-3 p-0">
            {visibleOrders.map((order) => {
              const platformLabel = platforms[readChoice(platforms, order.platform) ?? "youtube"];
              const statusLabel = order.isCompleted
                ? "Completed"
                : order.state === "active"
                  ? "Active"
                  : order.state === "paused"
                    ? "Paused"
                    : "Draft";
              const statusClass = order.isCompleted
                ? "bg-mint text-success"
                : order.state === "active"
                  ? "bg-lavender text-accent"
                  : "border border-line bg-page text-muted";
              const createdDate = new Date(order.created_at).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
                year: "numeric",
              });

              return (
                <li
                  key={order.id}
                  className="flex flex-col gap-3 rounded-2xl border border-line bg-paper p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-shadow hover:shadow-[0_8px_22px_rgba(15,23,42,0.06)] sm:flex-row sm:items-center sm:gap-4"
                >
                  <a
                    href={order.canonical_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block size-14 shrink-0 overflow-hidden rounded-xl border border-line bg-page"
                  >
                    {order.preview_url ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={order.preview_url}
                        alt={order.title}
                        className="size-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex size-full items-center justify-center">
                        <PlatformIcon platform={order.platform} size={22} />
                      </div>
                    )}
                  </a>

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="m-0 truncate text-[0.92rem] font-bold text-ink">{order.title}</p>
                      <span className={`${ui.pill} ${statusClass}`}>{statusLabel}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-muted">
                      <span className="inline-flex items-center gap-1 font-medium">
                        <PlatformIcon platform={order.platform} size={12} />
                        {platformLabel}
                      </span>
                      <span>·</span>
                      <span>{createdDate}</span>
                      {order.services.length > 0 && (
                        <>
                          <span>·</span>
                          <div className="flex flex-wrap items-center gap-1">
                            {order.services.map((serviceId) => (
                              <span
                                key={serviceId}
                                className="rounded-full border border-line bg-page px-2 py-0.5 text-[11px] font-semibold text-ink"
                              >
                                {SERVICE_LABELS[serviceId] ?? serviceId} × {order.quantity}
                              </span>
                            ))}
                          </div>
                        </>
                      )}
                    </div>

                    {order.targetCount > 0 ? (
                      <div className="flex max-w-[320px] items-center gap-2.5 pt-0.5">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-page">
                          <div
                            className={`h-full rounded-full transition-all ${
                              order.isCompleted ? "bg-success" : "bg-accent"
                            }`}
                            style={{ width: `${order.pct}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-semibold text-muted tabular-nums">
                          {order.completedCount}/{order.targetCount}
                        </span>
                      </div>
                    ) : (
                      <p className="m-0 text-[11px] font-medium text-muted tabular-nums">
                        {order.completedCount} completed actions
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center justify-between gap-3 border-t border-line pt-3 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-ink tabular-nums">
                      <CoinIcon size={15} />
                      {order.coinsSpent} coins
                    </span>
                    <a
                      href={order.canonical_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-accent no-underline hover:underline"
                    >
                      Open <Icon name="external" size={12} />
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </OrdersTabs>
    </section>
  );
}
