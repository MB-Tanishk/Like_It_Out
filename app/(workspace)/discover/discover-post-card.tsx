"use client";

/*
 * Heart like button from Uiverse.io by waleedlh10 - https://uiverse.io/waleedlh10/modern-moth-61
 * MIT License, Copyright (c) catraco, catraco (Catraco), waleedlh10
 */

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { PlatformIcon } from "@/app/platform-icon";
import { Icon } from "@/app/ui-icon";
import { ui } from "@/app/ui";
import likeStyles from "./like-button.module.css";

const WALLET_DELTA_EVENT = "likeitout:wallet-delta";
const DISCOVER_NOTICE_EVENT = "likeitout:discover-notice";

type NoticePayload = { ok: boolean; message: string };

type EngageResult = {
  ok?: boolean;
  code?: string;
  actionStatus?: string;
  earned?: number;
  message?: string;
};

export type DiscoverCardPost = {
  id: string;
  title: string;
  canonical_url: string;
  platform: string;
  platformLabel: string;
  nicheLabel: string;
  languageLabel: string;
  creator_name: string | null;
  creator_avatar_url?: string | null;
  preview_url: string | null;
  provider_media_id: string | null;
  feedbackOnly: boolean;
  likes: number;
  shares: number;
  feedbacks: number;
  my_like_status: string | null;
  my_share_status: string | null;
  my_feedback_status: string | null;
  my_subscribe_status?: string | null;
  requested_services?: string[];
};

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "C";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function extractYouTubeVideoId(canonicalUrl: string, fallbackId?: string | null): string | null {
  if (fallbackId && /^[A-Za-z0-9_-]{11}$/.test(fallbackId)) return fallbackId;
  try {
    const parsed = new URL(canonicalUrl);
    if (parsed.hostname.includes("youtu.be")) {
      const id = parsed.pathname.replace(/^\//, "").slice(0, 11);
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    const v = parsed.searchParams.get("v");
    if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
    const shorts = /^\/shorts\/([A-Za-z0-9_-]{11})/.exec(parsed.pathname)?.[1];
    return shorts ?? null;
  } catch {
    return null;
  }
}

export function DiscoverPostCard({
  post,
  hasOAuth,
}: {
  post: DiscoverCardPost;
  hasOAuth: boolean;
}) {
  const [likes, setLikes] = useState(post.likes);
  const [shares, setShares] = useState(post.shares);
  const [feedbacks, setFeedbacks] = useState(post.feedbacks);
  const [likeStatus, setLikeStatus] = useState(post.my_like_status);
  const [shareStatus, setShareStatus] = useState(post.my_share_status);
  const [feedbackStatus, setFeedbackStatus] = useState(post.my_feedback_status);
  const [feedbackText, setFeedbackText] = useState("");
  const [pendingAction, setPendingAction] = useState<"like" | "share" | "feedback" | "subscribe" | "comment" | null>(null);
  const [coinBurst, setCoinBurst] = useState<{ kind: "like" | "share" | "subscribe" | "comment"; id: number; label: string } | null>(null);
  const [subBurstId, setSubBurstId] = useState<number | null>(null);
  const [commentBurstId, setCommentBurstId] = useState<number | null>(null);
  const [bigHeartId, setBigHeartId] = useState<number | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [ytPlayerOpen, setYtPlayerOpen] = useState(false);
  const [ytCommentOpen, setYtCommentOpen] = useState(false);
  const [ytSubscribed, setYtSubscribed] = useState(Boolean(post.my_subscribe_status));
  const [alreadySubPopup, setAlreadySubPopup] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const isYouTube = post.platform === "youtube";
  const youtubeVideoId = isYouTube ? extractYouTubeVideoId(post.canonical_url, post.provider_media_id) : null;
  const orderServices = (post.requested_services ?? []).map((s) => s.trim().toLowerCase()).filter(Boolean);
  const hasSpecificOrder = orderServices.length > 0;
  const showLike = !hasSpecificOrder || orderServices.includes("like");
  const showShare = !hasSpecificOrder || orderServices.includes("share");
  const showSubscribe = isYouTube && (!hasSpecificOrder || orderServices.includes("subscribe"));
  const showComment = isYouTube && (!hasSpecificOrder || orderServices.includes("comment"));
  const showNonYtComment = !isYouTube && hasSpecificOrder && orderServices.length === 1 && orderServices[0] === "comment";
  const showActionRow = !post.feedbackOnly && (showLike || showShare);
  const showYtRow = isYouTube && (showSubscribe || showComment);

  const creatorDisplay = post.creator_name || "Creator";
  const creatorHandle = creatorDisplay.toLowerCase().replace(/[^a-z0-9._]/g, "") || "creator";

  async function submitYouTubeAction(action: "like" | "comment" | "subscribe") {
    if (!hasOAuth || pendingAction) return;
    setPendingAction(action);
    try {
      const response = await fetch("/api/integrations/google/youtube/engage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campaignId: post.id,
          action,
          commentText: action === "comment" ? feedbackText : undefined,
        }),
      });
      const result = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        coinsAwarded?: number;
        subscribed?: boolean;
        alreadySubscribed?: boolean;
      };
      if (!response.ok || !result.ok) {
        window.dispatchEvent(
          new CustomEvent<NoticePayload>(DISCOVER_NOTICE_EVENT, {
            detail: { ok: false, message: result.error ?? "YouTube action failed. Please try again." },
          }),
        );
        return;
      }

      if (action === "like") {
        setLikeStatus("approved");
        setLikes((n) => n + 1);
        if (result.coinsAwarded && result.coinsAwarded > 0) {
          window.dispatchEvent(new CustomEvent<number>(WALLET_DELTA_EVENT, { detail: result.coinsAwarded }));
          setCoinBurst({ kind: "like", id: Date.now(), label: `+${result.coinsAwarded}` });
          setTimeout(() => setCoinBurst(null), 950);
        }
        window.dispatchEvent(
          new CustomEvent<NoticePayload>(DISCOVER_NOTICE_EVENT, {
            detail: { ok: true, message: result.coinsAwarded ? "Liked on YouTube! +2 coins added." : "Liked on YouTube!" },
          }),
        );
      } else if (action === "comment") {
        setFeedbackStatus("approved");
        setFeedbacks((n) => n + 1);
        setFeedbackText("");
        setYtCommentOpen(false);
        const now = Date.now();
        setCommentBurstId(now);
        setTimeout(() => setCommentBurstId(null), 850);
        if (result.coinsAwarded && result.coinsAwarded > 0) {
          window.dispatchEvent(new CustomEvent<number>(WALLET_DELTA_EVENT, { detail: result.coinsAwarded }));
          setCoinBurst({ kind: "comment", id: now, label: `+${result.coinsAwarded}` });
          setTimeout(() => setCoinBurst(null), 950);
        }
        window.dispatchEvent(
          new CustomEvent<NoticePayload>(DISCOVER_NOTICE_EVENT, {
            detail: { ok: true, message: result.coinsAwarded ? `Comment posted on YouTube! +${result.coinsAwarded} coins added.` : "Comment posted on YouTube!" },
          }),
        );
      } else if (action === "subscribe") {
        setYtSubscribed(true);
        const now = Date.now();
        setSubBurstId(now);
        setTimeout(() => setSubBurstId(null), 850);
        if (result.alreadySubscribed && (!result.coinsAwarded || result.coinsAwarded <= 0)) {
          setAlreadySubPopup(true);
        }
        if (result.coinsAwarded && result.coinsAwarded > 0) {
          window.dispatchEvent(new CustomEvent<number>(WALLET_DELTA_EVENT, { detail: result.coinsAwarded }));
          setCoinBurst({ kind: "subscribe", id: now, label: `+${result.coinsAwarded}` });
          setTimeout(() => setCoinBurst(null), 950);
        }
        window.dispatchEvent(
          new CustomEvent<NoticePayload>(DISCOVER_NOTICE_EVENT, {
            detail: {
              ok: true,
              message:
                result.coinsAwarded && result.coinsAwarded > 0
                  ? `Subscribed on YouTube! +${result.coinsAwarded} coins added.`
                  : result.alreadySubscribed
                    ? "Already subscribed to this channel."
                    : "Subscribed on YouTube!", 
            },
          }),
        );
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

  async function submitAction(
    kind: "like" | "share" | "feedback",
    actionKind: "eligible_like" | "eligible_share" | "in_app_feedback",
  ) {
    if (isYouTube && (kind === "like" || kind === "feedback")) {
      await submitYouTubeAction(kind === "like" ? "like" : "comment");
      return;
    }
    if (!hasOAuth || pendingAction) return;
    setPendingAction(kind);

    try {
      const response = await fetch("/api/discover/engage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campaignId: post.id,
          actionKind,
          platform: post.platform,
          providerMediaId: post.provider_media_id ?? "",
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
        if (kind !== "feedback") {
          setCoinBurst({ kind, id: Date.now(), label: `+${result.earned}` });
          setTimeout(() => setCoinBurst(null), 950);
        }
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

  function handleDoubleTap() {
    if (post.feedbackOnly || !showLike) return;
    if (!hasOAuth) {
      window.dispatchEvent(
        new CustomEvent<NoticePayload>(DISCOVER_NOTICE_EVENT, {
          detail: {
            ok: false,
            message: "Connect your Instagram account on your Profile first to like posts and earn +2 coins.",
          },
        }),
      );
      return;
    }
    setBigHeartId(Date.now());
    setTimeout(() => setBigHeartId(null), 850);
    if (!likeStatus && pendingAction !== "like") {
      void submitAction("like", "eligible_like");
    }
  }

  function handleFeedbackSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitAction("feedback", "in_app_feedback");
  }

  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-2xl border border-line/85 bg-paper p-3 shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-field-line hover:shadow-[0_12px_28px_rgba(15,23,42,0.08)]">
      {/* Header: Avatar + Creator + Platform link + Menu */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          {post.creator_avatar_url && !avatarFailed ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={post.creator_avatar_url}
              alt={creatorDisplay}
              onError={() => setAvatarFailed(true)}
              referrerPolicy="no-referrer"
              loading="lazy"
              className="size-8 shrink-0 rounded-full object-cover ring-1 ring-line/80"
            />
          ) : (
            <div
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-100 via-sky to-violet-100 text-[0.68rem] font-bold tracking-tight text-ink ring-1 ring-line/80"
            >
              {initialsOf(creatorDisplay)}
            </div>
          )}
          <div className="min-w-0">
            <p className="m-0 truncate text-[0.84rem] font-bold leading-tight text-ink">
              {creatorDisplay}
            </p>
            <a
              href={post.canonical_url}
              target="_blank"
              rel="noopener noreferrer"
              title={`Open original post on ${post.platformLabel}`}
              className="mt-0.5 inline-flex max-w-full items-center gap-1 text-[0.7rem] font-medium text-muted no-underline transition-colors hover:text-accent"
            >
              <PlatformIcon platform={post.platform} size={11} />
              <span className="truncate">{post.platformLabel}</span>
            </a>
          </div>
        </div>

        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label="Post options"
            aria-expanded={menuOpen}
            className="flex size-7 cursor-pointer items-center justify-center rounded-full text-muted transition-colors hover:bg-page hover:text-ink"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <circle cx="5" cy="12" r="1.8" />
              <circle cx="12" cy="12" r="1.8" />
              <circle cx="19" cy="12" r="1.8" />
            </svg>
          </button>

          {menuOpen && (
            <>
              <button
                type="button"
                aria-label="Close menu"
                className="fixed inset-0 z-20 cursor-default"
                onClick={() => setMenuOpen(false)}
              />
              <div className="absolute right-0 top-9 z-30 min-w-[168px] overflow-hidden rounded-xl border border-line bg-paper py-1 shadow-lg">
                <a
                  href={post.canonical_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2 px-3 py-2 text-[0.82rem] font-medium text-ink no-underline hover:bg-sky"
                >
                  <Icon name="external" size={14} />
                  Open on {post.platformLabel}
                </a>
                <Link
                  href={`/report?listing=${post.id}`}
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2 px-3 py-2 text-[0.82rem] font-medium text-error no-underline hover:bg-error-wash"
                >
                  <Icon name="flag" size={14} />
                  Report post
                </Link>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Media container with YouTube Embed Player OR double-tap to like */}
      <div
        onDoubleClick={ytPlayerOpen ? undefined : handleDoubleTap}
        className="group relative select-none overflow-hidden rounded-xl border border-line/60 bg-page"
      >
        {isYouTube && youtubeVideoId && ytPlayerOpen ? (
          <iframe
            src={`https://www.youtube.com/embed/${encodeURIComponent(youtubeVideoId)}?autoplay=1&rel=0`}
            title={post.title}
            className="aspect-video w-full border-0 bg-black"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        ) : post.preview_url ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={post.preview_url}
              alt={post.title}
              onClick={isYouTube && youtubeVideoId ? () => setYtPlayerOpen(true) : undefined}
              className={`${isYouTube ? "aspect-video cursor-pointer" : "aspect-square"} w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]`}
              loading="lazy"
              draggable={false}
            />
            {isYouTube && youtubeVideoId && (
              <button
                type="button"
                onClick={() => setYtPlayerOpen(true)}
                aria-label={`Play ${post.title}`}
                className="absolute top-1/2 left-1/2 grid size-11 -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-black/65 text-white ring-1 ring-white/25 backdrop-blur-xs shadow-lg transition-all duration-150 hover:scale-105 hover:bg-[#FF0000]"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" className="ml-0.5 size-4.5 fill-current">
                  <path d="m6 4 14 8-14 8V4Z" />
                </svg>
              </button>
            )}
          </>
        ) : (
          <a
            href={post.canonical_url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex aspect-square w-full flex-col items-center justify-center gap-1.5 px-3 text-center no-underline"
          >
            <PlatformIcon platform={post.platform} size={26} />
            <span className="text-[0.74rem] font-semibold text-ink">{post.platformLabel}</span>
            <span className="text-[0.68rem] text-muted">Open original</span>
          </a>
        )}

        {!isYouTube && !post.feedbackOnly && showLike && hasOAuth && !likeStatus && (
          <span className="pointer-events-none absolute bottom-1.5 left-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[0.62rem] font-medium text-white backdrop-blur-xs">
            Double-tap to like
          </span>
        )}

        {bigHeartId && (
          <svg
            key={bigHeartId}
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            className={likeStyles.doubleTapHeart}
            aria-hidden="true"
          >
            <path d="M17.5,1.917a6.4,6.4,0,0,0-5.5,3.3,6.4,6.4,0,0,0-5.5-3.3A6.8,6.8,0,0,0,0,8.967c0,4.547,4.786,9.513,8.8,12.88a4.974,4.974,0,0,0,6.4,0C19.214,18.48,24,13.514,24,8.967A6.8,6.8,0,0,0,17.5,1.917Z" />
          </svg>
        )}
      </div>

      {/* Action bar */}
      {post.feedbackOnly || showNonYtComment ? (
        feedbackStatus ? (
          <div className="rounded-xl bg-mint px-3 py-2 text-xs font-semibold text-success">
            Feedback rewarded (+2 coins) · {feedbacks} total
          </div>
        ) : (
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
        )
      ) : showActionRow ? (
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-2">
            {/* Heart Like */}
            {showLike && (
            <div className={`flex items-center gap-0.5 ${!hasOAuth ? "opacity-45" : ""}`}>
              <div className={`${likeStyles.conLike} ${pendingAction === "like" ? likeStyles.pending : ""}`}>
                {coinBurst?.kind === "like" && (
                  <span key={coinBurst.id} className={likeStyles.coinFloat} aria-hidden="true">
                    {coinBurst.label}
                  </span>
                )}
                <input
                  className={likeStyles.like}
                  type="checkbox"
                  title={!hasOAuth ? "Connect Instagram to like" : likeStatus ? "Liked" : "Like (+2 coins)"}
                  aria-label={
                    !hasOAuth
                      ? `Connect account to like (${likes})`
                      : likeStatus
                        ? `Liked (${likes})`
                        : `Like post to earn 2 coins (${likes})`
                  }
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
              <span className="text-[0.76rem] font-semibold text-ink tabular-nums" title={`${likes} likes`}>
                {likes}
              </span>
            </div>
            )}

            {/* Share */}
            {showShare && (
            <div className={`flex items-center gap-0.5 ${!hasOAuth ? "opacity-45" : ""}`}>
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
                    !hasOAuth
                      ? "Connect account to share"
                      : shareStatus === "pending"
                        ? "Share pending (+2 coins)"
                        : shareStatus
                          ? "Shared"
                          : "Share (+2 coins)"
                  }
                  aria-label={shareStatus ? `Shared (${shares})` : `Share post to earn 2 coins (${shares})`}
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
              <span className="text-[0.76rem] font-semibold text-ink tabular-nums" title={`${shares} shares`}>
                {shares}
              </span>
            </div>
            )}

            <span className="rounded-full bg-mint px-1.5 py-0.5 text-[0.65rem] font-semibold text-success">
              +2
            </span>
          </div>

          <div className="flex items-center">
            <Link
              href={`/report?listing=${post.id}`}
              title="Report post"
              aria-label={`Report ${post.title}`}
              className="inline-flex size-6 items-center justify-center rounded-md text-muted no-underline transition-colors hover:bg-error-wash hover:text-error"
            >
              <Icon name="flag" size={13} />
            </Link>
          </div>
        </div>
      ) : null}

      {/* YouTube extra actions: Comment toggle + Subscribe */}
      {isYouTube && showYtRow && (
        <div className="grid gap-2">
          <div className="flex items-center gap-1.5">
            {showSubscribe && (
              <button
                type="button"
                disabled={!hasOAuth || ytSubscribed || pendingAction === "subscribe"}
                onClick={() => void submitYouTubeAction("subscribe")}
                className={`inline-flex h-8 flex-1 cursor-pointer items-center justify-center rounded-lg px-2.5 text-[0.74rem] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                  ytSubscribed
                    ? "border border-line bg-page text-success"
                    : "bg-[#FF0000] text-white hover:bg-[#d90000]"
                }`}
              >
                {ytSubscribed ? "Subscribed" : pendingAction === "subscribe" ? "Subscribing…" : "Subscribe"}
              </button>
            )}
            {showComment && (
              <button
                type="button"
                disabled={!hasOAuth}
                onClick={() => setYtCommentOpen((prev) => !prev)}
                className="inline-flex h-8 cursor-pointer items-center justify-center rounded-lg border border-line bg-paper px-2.5 text-[0.74rem] font-semibold text-ink transition-colors hover:bg-page disabled:opacity-60"
              >
                Comment
              </button>
            )}
          </div>
          {showComment && ytCommentOpen && (
            <form
              className="grid gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                void submitYouTubeAction("comment");
              }}
            >
              <input
                className={`${ui.input} min-h-[34px] text-xs`}
                value={feedbackText}
                onChange={(e) => setFeedbackText(e.target.value)}
                placeholder="Write a comment (10+ chars)…"
                minLength={10}
                maxLength={500}
                required
                disabled={pendingAction === "comment" || pendingAction === "feedback"}
              />
              <button
                type="submit"
                disabled={pendingAction === "comment" || feedbackText.trim().length < 10}
                className={`${ui.btnPrimary} h-8 w-full justify-center text-xs`}
              >
                {pendingAction === "comment" ? "Posting…" : "Post comment (+2)"}
              </button>
            </form>
          )}
        </div>
      )}

      {/* Caption */}
      <p className="m-0 line-clamp-2 text-[0.8rem] leading-snug text-ink/90">
        <span className="mr-1 font-semibold text-ink">{creatorHandle}</span>
        {post.title}
      </p>

      {alreadySubPopup && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Already subscribed"
          onClick={() => setAlreadySubPopup(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4 backdrop-blur-[2px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[340px] rounded-2xl bg-paper p-5 text-center shadow-[0_24px_60px_rgba(23,34,53,0.2)]"
          >
            <div className="mx-auto mb-3 flex size-11 items-center justify-center rounded-full bg-mint text-success">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="size-5"
              >
                <path d="M20 6 9 17l-5-5" />
              </svg>
            </div>
            <h3 className="m-0 text-base font-bold text-ink">Already subscribed</h3>
            <p className="m-0 mt-1 text-sm text-muted">
              You are already subscribed to this YouTube channel.
            </p>
            <button
              type="button"
              onClick={() => setAlreadySubPopup(false)}
              className={`${ui.btnPrimary} mt-4 w-full justify-center`}
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {/* YouTube extra actions: Comment toggle + Subscribe */}
      {showYtRow && (
        <div className="mt-auto grid gap-2 pt-0.5">
          <div className="flex items-center gap-2">
            {showSubscribe && (
              <div className={likeStyles.actionWrap}>
                {coinBurst?.kind === "subscribe" && (
                  <span key={`sub-coin-${coinBurst.id}`} className={likeStyles.coinFloat} aria-hidden="true">
                    {coinBurst.label}
                  </span>
                )}
                {subBurstId && (
                  <span key={`sub-ring-${subBurstId}`} className={likeStyles.burstRing} aria-hidden="true" />
                )}
                <button
                  type="button"
                  disabled={!hasOAuth || ytSubscribed || pendingAction === "subscribe"}
                  onClick={() => void submitYouTubeAction("subscribe")}
                  className={`inline-flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 text-[0.78rem] font-bold transition-colors disabled:cursor-not-allowed ${
                    ytSubscribed
                      ? `border border-success/35 bg-mint text-success ${subBurstId ? likeStyles.btnCelebrate : ""}`
                      : "bg-[#FF0000] text-white shadow-xs hover:bg-[#e00000] disabled:opacity-60"
                  }`}
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={`size-3.5 shrink-0 ${subBurstId ? likeStyles.bellRing : ""}`}
                  >
                    {ytSubscribed ? (
                      <path d="M20 6 9 17l-5-5" />
                    ) : (
                      <>
                        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                      </>
                    )}
                  </svg>
                  <span>
                    {ytSubscribed
                      ? "Subscribed (+5)"
                      : pendingAction === "subscribe"
                        ? "Subscribing…"
                        : "Subscribe (+5)"}
                  </span>
                </button>
              </div>
            )}
            {showComment && (
              <div className={!showSubscribe ? likeStyles.actionWrap : "relative shrink-0"}>
                {coinBurst?.kind === "comment" && (
                  <span key={`comment-coin-${coinBurst.id}`} className={likeStyles.coinFloat} aria-hidden="true">
                    {coinBurst.label}
                  </span>
                )}
                {commentBurstId && (
                  <span key={`comment-ring-${commentBurstId}`} className={likeStyles.burstRing} aria-hidden="true" />
                )}
                <button
                  type="button"
                  disabled={!hasOAuth}
                  onClick={() => setYtCommentOpen((prev) => !prev)}
                  className={`inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 text-[0.78rem] font-semibold transition-colors disabled:opacity-60 ${
                    feedbackStatus
                      ? `border-success/35 bg-mint text-success ${commentBurstId ? likeStyles.btnCelebrate : ""}`
                      : "border-line bg-paper text-ink hover:bg-page"
                  } ${!showSubscribe ? "w-full" : ""}`}
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-3.5 shrink-0">
                    {feedbackStatus ? (
                      <path d="M20 6 9 17l-5-5" />
                    ) : (
                      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z" />
                    )}
                  </svg>
                  <span>{feedbackStatus ? "Commented (+2)" : "Comment (+2)"}</span>
                </button>
              </div>
            )}
          </div>
          {showComment && ytCommentOpen && (
            <form
              className="grid gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                void submitYouTubeAction("comment");
              }}
            >
              <input
                className={`${ui.input} min-h-[36px] rounded-xl text-xs`}
                value={feedbackText}
                onChange={(e) => setFeedbackText(e.target.value)}
                placeholder="Write a comment (10+ chars)…"
                minLength={10}
                maxLength={500}
                required
                disabled={pendingAction === "comment" || pendingAction === "feedback"}
              />
              <button
                type="submit"
                disabled={pendingAction === "comment" || feedbackText.trim().length < 10}
                className={`${ui.btnPrimary} h-8 w-full justify-center rounded-xl text-xs`}
              >
                {pendingAction === "comment" ? "Posting…" : "Post comment (+2)"}
              </button>
            </form>
          )}
        </div>
      )}
    </li>
  );
}
