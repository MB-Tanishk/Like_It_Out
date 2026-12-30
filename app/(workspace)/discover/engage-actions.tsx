"use client";

/*
 * Heart like button from Uiverse.io by waleedlh10 - https://uiverse.io/waleedlh10/modern-moth-61
 * MIT License, Copyright (c) catraco, catraco (Catraco), waleedlh10
 */

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ui } from "@/app/ui";
import { CoinIcon } from "@/app/coin-icon";
import likeStyles from "./like-button.module.css";

const WALLET_DELTA_EVENT = "likeitout:wallet-delta";
const DISCOVER_NOTICE_EVENT = "likeitout:discover-notice";

type NoticePayload = { ok: boolean; message: string };

export function DiscoverCoinPill({ initialBalance }: { initialBalance: number }) {
  const [balance, setBalance] = useState(initialBalance);
  const [bumpId, setBumpId] = useState(0);
  const [lastDelta, setLastDelta] = useState<number | null>(null);

  useEffect(() => {
    setBalance(initialBalance);
  }, [initialBalance]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    function onDelta(event: Event) {
      const delta = (event as CustomEvent<number>).detail;
      if (typeof delta === "number" && Number.isFinite(delta)) {
        setBalance((current) => current + delta);
        setLastDelta(delta);
        setBumpId((id) => id + 1);
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => setLastDelta(null), 900);
      }
    }
    window.addEventListener(WALLET_DELTA_EVENT, onDelta);
    return () => {
      window.removeEventListener(WALLET_DELTA_EVENT, onDelta);
      if (timer) clearTimeout(timer);
    };
  }, []);

  return (
    <Link
      key={bumpId}
      href="/wallet"
      className={`${ui.pill} relative no-underline py-1.5 px-3 text-[0.86rem] tabular-nums transition-colors ${
        lastDelta ? likeStyles.pillBump : ""
      }`}
    >
      <CoinIcon size={15} />
      {balance} coins
      {lastDelta !== null && (
        <span key={`float-${bumpId}`} className={likeStyles.pillFloat} aria-hidden="true">
          +{lastDelta}
        </span>
      )}
    </Link>
  );
}

export function DiscoverNoticeBanner() {
  const [notice, setNotice] = useState<NoticePayload | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    function onNotice(event: Event) {
      const detail = (event as CustomEvent<NoticePayload>).detail;
      if (!detail?.message) return;
      setNotice(detail);
      if (timer) clearTimeout(timer);
      if (detail.ok) {
        timer = setTimeout(() => setNotice(null), 4000);
      }
    }
    window.addEventListener(DISCOVER_NOTICE_EVENT, onNotice);
    return () => {
      window.removeEventListener(DISCOVER_NOTICE_EVENT, onNotice);
      if (timer) clearTimeout(timer);
    };
  }, []);

  if (!notice) return null;

  return (
    <div
      role={notice.ok ? "status" : "alert"}
      className={`mb-4 flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-[0.9rem] font-semibold ${
        notice.ok ? "bg-mint text-success" : "bg-error-wash text-error"
      }`}
    >
      <span>{notice.message}</span>
      <button
        type="button"
        onClick={() => setNotice(null)}
        className="cursor-pointer rounded-md px-2 py-0.5 text-xs font-bold opacity-75 hover:opacity-100"
      >
        Dismiss
      </button>
    </div>
  );
}

type EngageResult = {
  ok?: boolean;
  code?: string;
  actionStatus?: string;
  earned?: number;
  message?: string;
};

export function DiscoverEngageActions({
  campaignId,
  platform,
  providerMediaId,
  feedbackOnly,
  hasOAuth,
  initialLikes,
  initialShares,
  initialFeedbacks,
  initialLikeStatus,
  initialShareStatus,
  initialFeedbackStatus,
}: {
  campaignId: string;
  platform: string;
  providerMediaId: string | null;
  feedbackOnly: boolean;
  hasOAuth: boolean;
  initialLikes: number;
  initialShares: number;
  initialFeedbacks: number;
  initialLikeStatus: string | null;
  initialShareStatus: string | null;
  initialFeedbackStatus: string | null;
}) {
  const [likes, setLikes] = useState(initialLikes);
  const [shares, setShares] = useState(initialShares);
  const [feedbacks, setFeedbacks] = useState(initialFeedbacks);
  const [likeStatus, setLikeStatus] = useState(initialLikeStatus);
  const [shareStatus, setShareStatus] = useState(initialShareStatus);
  const [feedbackStatus, setFeedbackStatus] = useState(initialFeedbackStatus);
  const [feedbackText, setFeedbackText] = useState("");
  const [pendingAction, setPendingAction] = useState<"like" | "share" | "feedback" | null>(null);
  const [coinBurst, setCoinBurst] = useState<{ kind: "like" | "share" | "feedback"; id: number; label: string } | null>(null);

  async function submitAction(
    kind: "like" | "share" | "feedback",
    actionKind: "eligible_like" | "eligible_share" | "in_app_feedback",
  ) {
    if (!hasOAuth || pendingAction) return;
    setPendingAction(kind);

    try {
      const response = await fetch("/api/discover/engage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campaignId,
          actionKind,
          platform,
          providerMediaId: providerMediaId ?? "",
          feedbackText: kind === "feedback" ? feedbackText : "",
        }),
      });
      const result = (await response.json().catch(() => ({}))) as EngageResult;

      if (!response.ok || !result.ok) {
        window.dispatchEvent(
          new CustomEvent<NoticePayload>(DISCOVER_NOTICE_EVENT, {
            detail: { ok: false, message: result.message ?? "Could not record your action. Please try again." },
          }),
        );
        return;
      }

      const nextStatus = result.actionStatus ?? (kind === "feedback" ? "approved" : "pending");
      const isNew = result.code !== "already";
      if (kind === "like") {
        setLikeStatus(nextStatus);
        if (isNew) setLikes((n) => n + 1);
      } else if (kind === "share") {
        setShareStatus(nextStatus);
        if (isNew) setShares((n) => n + 1);
      } else {
        setFeedbackStatus(nextStatus);
        if (isNew) setFeedbacks((n) => n + 1);
        setFeedbackText("");
      }

      if (typeof result.earned === "number" && result.earned > 0) {
        window.dispatchEvent(new CustomEvent<number>(WALLET_DELTA_EVENT, { detail: result.earned }));
        setCoinBurst({ kind, id: Date.now(), label: `+${result.earned}` });
        setTimeout(() => setCoinBurst(null), 950);
      } else if (kind === "share" && isNew) {
        setCoinBurst({ kind, id: Date.now(), label: "Pending" });
        setTimeout(() => setCoinBurst(null), 950);
      }
    } catch {
      window.dispatchEvent(
        new CustomEvent<NoticePayload>(DISCOVER_NOTICE_EVENT, {
          detail: { ok: false, message: "Network error. Please try again." },
        }),
      );
    } finally {
      setPendingAction(null);
    }
  }

  function handleFeedbackSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitAction("feedback", "in_app_feedback");
  }

  if (feedbackOnly) {
    if (feedbackStatus) {
      return (
        <div className="rounded-xl bg-mint px-3 py-2 text-xs font-semibold text-success">
          Feedback rewarded (+2 coins) · {feedbacks} total
        </div>
      );
    }
    return (
      <form className="grid gap-2" onSubmit={handleFeedbackSubmit}>
        <input
          className={`${ui.input} min-h-[36px] text-xs`}
          name="feedback_text"
          value={feedbackText}
          onChange={(e) => setFeedbackText(e.target.value)}
          placeholder="Write genuine feedback (10+ chars)…"
          minLength={10}
          maxLength={500}
          required
          disabled={!hasOAuth || pendingAction === "feedback"}
        />
        <button
          type="submit"
          className={ui.btnPrimary}
          disabled={!hasOAuth || pendingAction === "feedback"}
        >
          {pendingAction === "feedback" ? "Submitting…" : `Post feedback +2 (${feedbacks})`}
        </button>
      </form>
    );
  }

  return (
    <div className="flex items-center gap-4">
      <div className="flex items-center gap-1">
        <div className={`${likeStyles.conLike} ${pendingAction === "like" ? likeStyles.pending : ""}`}>
          {coinBurst?.kind === "like" && (
            <span key={coinBurst.id} className={likeStyles.coinFloat} aria-hidden="true">
              {coinBurst.label}
            </span>
          )}
          <input
            className={likeStyles.like}
            type="checkbox"
            title={likeStatus ? "Liked" : "Like (+2 coins)"}
            aria-label={likeStatus ? `Liked (${likes})` : `Like post to earn 2 coins (${likes})`}
            checked={Boolean(likeStatus)}
            disabled={!hasOAuth || Boolean(likeStatus) || pendingAction === "like"}
            onChange={() => void submitAction("like", "eligible_like")}
          />
          <div className={likeStyles.checkmark} aria-hidden="true">
            <svg xmlns="http://www.w3.org/2000/svg" className={likeStyles.outline} viewBox="0 0 24 24">
              <path d="M17.5,1.917a6.4,6.4,0,0,0-5.5,3.3,6.4,6.4,0,0,0-5.5-3.3A6.8,6.8,0,0,0,0,8.967c0,4.547,4.786,9.513,8.8,12.88a4.974,4.974,0,0,0,6.4,0C19.214,18.48,24,13.514,24,8.967A6.8,6.8,0,0,0,17.5,1.917Zm-3.585,18.4a2.973,2.973,0,0,1-3.83,0C4.947,16.006,2,11.87,2,8.967a4.8,4.8,0,0,1,4.5-5.05A4.8,4.8,0,0,1,11,8.967a1,1,0,0,0,2,0,4.8,4.8,0,0,1,4.5-5.05A4.8,4.8,0,0,1,22,8.967C22,11.87,19.053,16.006,13.915,20.313Z" />
            </svg>
            <svg xmlns="http://www.w3.org/2000/svg" className={likeStyles.filled} viewBox="0 0 24 24">
              <path d="M17.5,1.917a6.4,6.4,0,0,0-5.5,3.3,6.4,6.4,0,0,0-5.5-3.3A6.8,6.8,0,0,0,0,8.967c0,4.547,4.786,9.513,8.8,12.88a4.974,4.974,0,0,0,6.4,0C19.214,18.48,24,13.514,24,8.967A6.8,6.8,0,0,0,17.5,1.917Z" />
            </svg>
            <svg xmlns="http://www.w3.org/2000/svg" height="100" width="100" className={likeStyles.celebrate}>
              <polygon className={likeStyles.poly} points="10,10 20,20" />
              <polygon className={likeStyles.poly} points="10,50 20,50" />
              <polygon className={likeStyles.poly} points="20,80 30,70" />
              <polygon className={likeStyles.poly} points="90,10 80,20" />
              <polygon className={likeStyles.poly} points="90,50 80,50" />
              <polygon className={likeStyles.poly} points="80,80 70,70" />
            </svg>
          </div>
        </div>
        <span className="text-sm font-semibold text-ink tabular-nums" title={`${likes} likes`}>
          {likes}
        </span>
      </div>

      <div className="flex items-center gap-1">
        <div className={`${likeStyles.conShare} ${pendingAction === "share" ? likeStyles.pending : ""}`}>
          {coinBurst?.kind === "share" && (
            <span key={coinBurst.id} className={likeStyles.coinFloat} aria-hidden="true">
              {coinBurst.label}
            </span>
          )}
          <input
            className={likeStyles.like}
            type="checkbox"
            title={
              shareStatus === "pending"
                ? "Share pending (+2 coins)"
                : shareStatus
                  ? "Shared"
                  : "Share (+2 coins)"
            }
            aria-label={
              shareStatus
                ? `Shared (${shares})`
                : `Share post to earn 2 coins (${shares})`
            }
            checked={Boolean(shareStatus)}
            disabled={!hasOAuth || Boolean(shareStatus) || pendingAction === "share"}
            onChange={() => void submitAction("share", "eligible_share")}
          />
          <div className={likeStyles.checkmark} aria-hidden="true">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className={likeStyles.outline}
              viewBox="0 0 24 24"
              fill="none"
              style={{ fill: "none" }}
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M22 2L11 13" />
              <path d="M22 2L15 22L11 13L2 9L22 2Z" />
            </svg>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className={likeStyles.filled}
              viewBox="0 0 24 24"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M22 2L11 13" />
              <path d="M22 2L15 22L11 13L2 9L22 2Z" />
            </svg>
            <svg xmlns="http://www.w3.org/2000/svg" height="100" width="100" className={likeStyles.celebrate}>
              <polygon className={likeStyles.poly} points="10,10 20,20" />
              <polygon className={likeStyles.poly} points="10,50 20,50" />
              <polygon className={likeStyles.poly} points="20,80 30,70" />
              <polygon className={likeStyles.poly} points="90,10 80,20" />
              <polygon className={likeStyles.poly} points="90,50 80,50" />
              <polygon className={likeStyles.poly} points="80,80 70,70" />
            </svg>
          </div>
        </div>
        <span className="text-sm font-semibold text-ink tabular-nums" title={`${shares} shares`}>
          {shares}
        </span>
      </div>
    </div>
  );
}
