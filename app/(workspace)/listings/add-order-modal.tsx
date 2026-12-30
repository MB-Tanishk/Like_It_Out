"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { CoinIcon } from "@/app/coin-icon";
import { PlatformIcon } from "@/app/platform-icon";
import { SERVICES_BY_PLATFORM, type ServicePlatform } from "@/lib/campaigns/services";
import { ui } from "@/app/ui";

function ServiceIcon({ id, active }: { id: string; active: boolean }) {
  const cls = `size-4 shrink-0 transition-colors ${active ? "text-accent" : "text-muted"}`;
  switch (id) {
    case "like":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <path d="M12 20.5s-7.5-4.7-9.6-9.1C.8 8 2.6 4.5 6.4 4.5c2.1 0 3.7 1.1 4.6 2.5.3.4.9.4 1.2 0 .9-1.4 2.5-2.5 4.6-2.5 3.8 0 5.6 3.5 4 6.9-2.1 4.4-9.6 9.1-9.6 9.1Z" />
        </svg>
      );
    case "view":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" />
          <circle cx="12" cy="12" r="2.6" />
        </svg>
      );
    case "share":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <path d="M22 2 11 13" />
          <path d="M22 2 15 22l-4-9-9-4Z" />
        </svg>
      );
    case "comment":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z" />
        </svg>
      );
    case "repost":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <path d="m17 2 4 4-4 4" />
          <path d="M3 11V9a4 4 0 0 1 4-4h14" />
          <path d="m7 22-4-4 4-4" />
          <path d="M21 13v2a4 4 0 0 1-4 4H3" />
        </svg>
      );
    case "save":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z" />
        </svg>
      );
    case "story":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <circle cx="12" cy="12" r="9" strokeDasharray="4 2.5" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      );
    case "follow":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <circle cx="9.5" cy="8" r="3.5" />
          <path d="M3 20a6.5 6.5 0 0 1 13 0" />
          <path d="M19 8v6M16 11h6" />
        </svg>
      );
    case "subscribe":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      );
    default:
      return null;
  }
}

type AddOrderModalProps = {
  platform: ServicePlatform;
  title: string;
  url: string;
  previewUrl: string | null;
  providerMediaId: string;
  mediaLabel: string;
  defaultNiche: string;
  defaultLanguage: string;
  availableCoins: number;
  publishFee: number;
  action: (formData: FormData) => Promise<void>;
};

function ConfirmSubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      name="publish"
      value="active"
      disabled={pending}
      className={`${ui.btnPrimary} w-full justify-center py-2.5 text-sm`}
    >
      {pending ? "Publishing…" : "Confirm order"}
    </button>
  );
}

function SaveDraftButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      name="publish"
      value="draft"
      disabled={pending}
      className="inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold text-muted transition-colors hover:bg-page hover:text-ink disabled:opacity-50"
    >
      {pending ? "Saving…" : "Save draft"}
    </button>
  );
}

export function AddOrderModal({
  platform,
  title,
  url,
  previewUrl,
  providerMediaId,
  mediaLabel,
  defaultNiche,
  defaultLanguage,
  availableCoins,
  publishFee,
  action,
}: AddOrderModalProps) {
  const [open, setOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>(["like"]);
  const [quantity, setQuantity] = useState(1);

  const services = SERVICES_BY_PLATFORM[platform];

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (confirmOpen) setConfirmOpen(false);
        else setOpen(false);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, confirmOpen]);

  function toggleService(serviceId: string) {
    setSelectedIds((prev) =>
      prev.includes(serviceId) ? prev.filter((id) => id !== serviceId) : [...prev, serviceId],
    );
  }

  function closeAll() {
    setConfirmOpen(false);
    setOpen(false);
  }

  const selectedServices = services.filter((s) => selectedIds.includes(s.id));
  const perActionTotal = selectedServices.reduce((sum, s) => sum + s.coins, 0);
  const estimatedOrderCoins = perActionTotal * quantity;
  const cannotAffordPublish = selectedIds.length > 0 && availableCoins < estimatedOrderCoins;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setConfirmOpen(false);
          setOpen(true);
        }}
        className={`${ui.btnPrimary} mt-auto w-full justify-center`}
      >
        + Add order
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Add order for ${title}`}
          onClick={closeAll}
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4 backdrop-blur-[2px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88dvh] w-full max-w-[460px] overflow-y-auto rounded-2xl bg-paper p-5 shadow-[0_24px_60px_rgba(23,34,53,0.18)] [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
          >
            {/* Header */}
            <div className="mb-4 flex items-center justify-between gap-3">
              <h3 className="m-0 text-[1.15rem] font-bold tracking-tight text-ink">
                {confirmOpen ? "Confirm order" : "Add order"}
              </h3>
              <button
                type="button"
                onClick={closeAll}
                aria-label="Close"
                className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-muted transition-colors hover:bg-page hover:text-ink"
              >
                <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M5 5l10 10M15 5L5 15" />
                </svg>
              </button>
            </div>

            {/* Post Summary */}
            <div className="mb-5 flex items-center gap-3 rounded-xl bg-page p-2.5">
              {previewUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={previewUrl}
                  alt={title}
                  className="size-11 shrink-0 rounded-lg object-cover"
                />
              ) : (
                <div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-sky/50">
                  <PlatformIcon platform={platform} size={20} />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="m-0 truncate text-sm font-semibold text-ink">{title}</p>
                <p className="m-0 mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                  <PlatformIcon platform={platform} size={12} />
                  <span>
                    {platform === "instagram"
                      ? "Instagram"
                      : platform === "youtube"
                        ? "YouTube"
                        : "Facebook"}{" "}
                    · {mediaLabel}
                  </span>
                </p>
              </div>
            </div>

            <form action={action} className="grid gap-5">
              <input type="hidden" name="title" value={title} />
              <input type="hidden" name="url" value={url} />
              <input type="hidden" name="preview_url" value={previewUrl ?? ""} />
              <input type="hidden" name="provider_media_id" value={providerMediaId} />
              <input type="hidden" name="niche" value={defaultNiche} />
              <input type="hidden" name="language" value={defaultLanguage} />
              <input type="hidden" name="selected_services" value={selectedIds.join(",")} />
              <input type="hidden" name="order_quantity" value={String(quantity)} />
              <input type="hidden" name="order_estimated_coins" value={String(estimatedOrderCoins)} />

              {!confirmOpen ? (
                <>
                  {/* Clean Minimal Services Grid */}
                  <div>
                    <div className="mb-2.5 flex items-center justify-between">
                      <span className="text-xs font-semibold text-muted">Services</span>
                      <span className="text-xs font-semibold text-accent tabular-nums">
                        {selectedIds.length} selected
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {services.map((service) => {
                        const checked = selectedIds.includes(service.id);
                        return (
                          <button
                            key={service.id}
                            type="button"
                            aria-pressed={checked}
                            onClick={() => toggleService(service.id)}
                            className={`flex h-11 cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 text-left transition-colors ${
                              checked
                                ? "border-accent/60 bg-lavender/55 text-ink"
                                : "border-line/80 bg-paper text-ink hover:bg-page"
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <ServiceIcon id={service.id} active={checked} />
                              <span className="truncate text-[0.86rem] font-semibold">{service.label}</span>
                            </span>
                            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-ink/80 tabular-nums">
                              <CoinIcon size={13} />
                              {service.coins}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Unified Qty + Total Bar */}
                  <div className="flex items-center justify-between gap-4 rounded-xl bg-page px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <span className="text-xs font-semibold text-muted">Qty</span>
                      <div className="inline-flex items-center rounded-lg border border-line bg-paper p-0.5">
                        <button
                          type="button"
                          onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                          className="grid size-7 cursor-pointer place-items-center rounded-md text-sm font-semibold text-ink transition-colors hover:bg-page"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={quantity}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (Number.isFinite(val)) setQuantity(Math.min(100, Math.max(1, Math.round(val))));
                          }}
                          className="h-7 w-10 bg-transparent text-center text-sm font-bold text-ink tabular-nums focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setQuantity((q) => Math.min(100, q + 1))}
                          className="grid size-7 cursor-pointer place-items-center rounded-md text-sm font-semibold text-ink transition-colors hover:bg-page"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="inline-flex items-center gap-1.5 text-[1.05rem] font-extrabold text-ink tabular-nums">
                        <CoinIcon size={17} />
                        <span>{estimatedOrderCoins}</span>
                      </div>
                      <p className="m-0 text-[11px] font-medium text-muted tabular-nums">
                        {availableCoins} available
                      </p>
                    </div>
                  </div>

                  {selectedIds.length === 0 && (
                    <p className="m-0 -mt-2 text-xs font-medium text-error">Select at least one service.</p>
                  )}
                  {cannotAffordPublish && (
                    <p className="m-0 -mt-2 text-xs font-medium text-error">
                      Insufficient balance ({availableCoins} coins available).
                    </p>
                  )}

                  {/* Footer Actions */}
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <SaveDraftButton />
                    <button
                      type="button"
                      disabled={selectedIds.length === 0 || cannotAffordPublish}
                      onClick={() => setConfirmOpen(true)}
                      className={`${ui.btnPrimary} min-w-[160px] justify-center py-2.5 text-sm`}
                    >
                      Publish order
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {/* Clean Confirmation List */}
                  <div className="divide-y divide-line rounded-xl bg-page px-4 py-1">
                    {selectedServices.map((s) => (
                      <div key={s.id} className="flex items-center justify-between py-2.5 text-sm">
                        <span className="inline-flex items-center gap-2 font-medium text-ink">
                          <ServiceIcon id={s.id} active />
                          <span>
                            {s.label} <span className="text-xs text-muted">× {quantity}</span>
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold text-ink tabular-nums">
                          <CoinIcon size={13} />
                          {s.coins * quantity}
                        </span>
                      </div>
                    ))}
                    <div className="flex items-center justify-between py-3 text-sm">
                      <span className="font-bold text-ink">Total</span>
                      <span className="inline-flex items-center gap-1.5 text-base font-extrabold text-ink tabular-nums">
                        <CoinIcon size={17} />
                        {estimatedOrderCoins}
                      </span>
                    </div>
                  </div>

                  <p className="m-0 -mt-2 text-right text-xs text-muted tabular-nums">
                    Balance: <strong className="text-ink">{availableCoins} coins</strong>
                  </p>

                  <div className="flex items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setConfirmOpen(false)}
                      className={`${ui.btnSecondary} flex-1 justify-center py-2.5 text-sm`}
                    >
                      Back
                    </button>
                    <div className="flex-1">
                      <ConfirmSubmitButton />
                    </div>
                  </div>
                </>
              )}
            </form>
          </div>
        </div>
      )}
    </>
  );
}
