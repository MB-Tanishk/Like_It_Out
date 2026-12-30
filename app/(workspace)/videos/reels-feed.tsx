"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Icon } from "@/app/ui-icon";

export type ReelItem = {
  id: string;
  title: string;
  canonicalUrl: string;
  embedUrl: string;
  videoUrl: string | null;
  previewUrl: string | null;
  providerMediaId: string | null;
  creatorName: string | null;
  nicheLabel: string;
  languageLabel: string;
  likes: number;
  shares: number;
  comments: number;
  myLikeStatus: string | null;
  myShareStatus: string | null;
  myCommentStatus: string | null;
};

type ReelsFeedProps = {
  reels: ReelItem[];
  hasOAuth: boolean;
  onEngage: (formData: FormData) => Promise<void>;
};

const PARTICLES: Array<{ tx: string; ty: string; color: string; size: number }> = [
  { tx: "-22px", ty: "-20px", color: "#e11d48", size: 6 },
  { tx: "22px", ty: "-22px", color: "#e11d48", size: 5 },
  { tx: "-26px", ty: "6px", color: "#5c4ade", size: 5 },
  { tx: "26px", ty: "6px", color: "#fbbf24", size: 6 },
  { tx: "-10px", ty: "-28px", color: "#fbbf24", size: 5 },
  { tx: "12px", ty: "-26px", color: "#5c4ade", size: 5 },
];

function ReelCard({
  reel,
  hasOAuth,
  onEngage,
}: {
  reel: ReelItem;
  hasOAuth: boolean;
  onEngage: (formData: FormData) => Promise<void>;
}) {
  const [commentOpen, setCommentOpen] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [copied, setCopied] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  const [optimisticLiked, setOptimisticLiked] = useState(false);
  const [isPending, startTransition] = useTransition();

  const videoRef = useRef<HTMLVideoElement>(null);
  const cardRef = useRef<HTMLElement>(null);
  const mutedRef = useRef(false);
  const userPausedRef = useRef(false);
  const videoSrc = `/api/videos/stream?id=${encodeURIComponent(reel.id)}`;
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [videoError, setVideoError] = useState(false);

  // Sync video mute helper without re-creating IntersectionObserver.
  function applyMuted(nextMuted: boolean) {
    mutedRef.current = nextMuted;
    setIsMuted(nextMuted);
    if (videoRef.current) {
      videoRef.current.muted = nextMuted;
    }
  }

  useEffect(() => {
    const video = videoRef.current;
    const card = cardRef.current;
    if (!video || !card || videoError) return;

    const tryAutoplay = () => {
      if (userPausedRef.current) return;
      video.muted = mutedRef.current;
      const attempt = video.play();
      if (attempt && typeof attempt.then === "function") {
        attempt.then(
          () => setIsPlaying(true),
          () => {
            // Browser blocked autoplay with sound — fall back smoothly to muted autoplay.
            video.muted = true;
            mutedRef.current = true;
            setIsMuted(true);
            video.play().then(
              () => setIsPlaying(true),
              () => setIsPlaying(false),
            );
          },
        );
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting && entry.intersectionRatio >= 0.55) {
          userPausedRef.current = false;
          tryAutoplay();
        } else {
          video.pause();
          setIsPlaying(false);
        }
      },
      { threshold: [0.55] },
    );

    observer.observe(card);
    return () => observer.disconnect();
  }, [videoSrc, videoError]);

  function togglePlay() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      userPausedRef.current = false;
      // On explicit user click, unmute and play with sound!
      applyMuted(false);
      video.play().then(
        () => setIsPlaying(true),
        () => {
          applyMuted(true);
          video.play().then(
            () => setIsPlaying(true),
            () => setIsPlaying(false),
          );
        },
      );
    } else {
      userPausedRef.current = true;
      video.pause();
      setIsPlaying(false);
    }
  }

  function toggleMute(event: React.MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    event.preventDefault();
    const video = videoRef.current;
    const nextMuted = !mutedRef.current;
    applyMuted(nextMuted);
    if (video && !nextMuted && video.paused) {
      userPausedRef.current = false;
      video.play().then(
        () => setIsPlaying(true),
        () => {},
      );
    }
  }

  const isLiked = Boolean(reel.myLikeStatus) || optimisticLiked;
  const displayLikes = reel.myLikeStatus ? reel.likes : optimisticLiked ? reel.likes + 1 : reel.likes;
  const isShared = Boolean(reel.myShareStatus);
  const isCommented = Boolean(reel.myCommentStatus);

  function handleLike() {
    if (!hasOAuth || isLiked || isPending) return;
    setOptimisticLiked(true);
    setBurstKey((prev) => prev + 1);
    setTimeout(() => setBurstKey(0), 820);

    const formData = new FormData();
    formData.set("campaign_id", reel.id);
    formData.set("action_kind", "eligible_like");
    formData.set("platform", "instagram");
    formData.set("provider_media_id", reel.providerMediaId ?? "");
    startTransition(async () => {
      await onEngage(formData);
    });
  }

  function handleShare() {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(reel.canonicalUrl).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);

    if (hasOAuth && !isShared && !isPending) {
      const formData = new FormData();
      formData.set("campaign_id", reel.id);
      formData.set("action_kind", "eligible_share");
      formData.set("platform", "instagram");
      startTransition(async () => {
        await onEngage(formData);
      });
    }
  }

  function handleCommentSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = commentText.trim();
    if (!hasOAuth || isCommented || trimmed.length < 10 || isPending) return;

    const formData = new FormData();
    formData.set("campaign_id", reel.id);
    formData.set("action_kind", "in_app_feedback");
    formData.set("platform", "instagram");
    formData.set("feedback_text", trimmed);
    setCommentText("");
    setCommentOpen(false);
    startTransition(async () => {
      await onEngage(formData);
    });
  }

  return (
    <article ref={cardRef} className="mx-auto flex w-full max-w-[460px] snap-start items-end justify-center gap-3 py-2">
      {/* 9:16 Pure Native Video Player */}
      <div className="relative aspect-[9/16] max-h-[calc(100dvh-210px)] w-full max-w-[380px] overflow-hidden rounded-2xl border border-line bg-black shadow-md">
        {!videoError ? (
          <>
            <video
              ref={videoRef}
              src={videoSrc}
              poster={reel.previewUrl ?? undefined}
              loop
              playsInline
              preload="auto"
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onError={() => setVideoError(true)}
              onClick={togglePlay}
              className="h-full w-full cursor-pointer object-cover"
            />

            {/* Mute / Unmute Button (top-right) */}
            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? "Unmute video" : "Mute video"}
              className="absolute top-3 right-3 z-20 grid size-9 cursor-pointer place-items-center rounded-full bg-black/60 text-white backdrop-blur-xs transition-colors hover:bg-black/80"
            >
              {isMuted ? (
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M11 5 6 9H2v6h4l5 4V5Z" />
                  <path d="m22 9-6 6" />
                  <path d="m16 9 6 6" />
                </svg>
              ) : (
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M11 5 6 9H2v6h4l5 4V5Z" />
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                </svg>
              )}
            </button>

            {/* Centered Play indicator when paused */}
            {!isPlaying && (
              <button
                type="button"
                onClick={togglePlay}
                aria-label="Play video"
                className="absolute top-1/2 left-1/2 z-10 grid size-16 -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-black/55 text-white backdrop-blur-xs transition-transform hover:scale-105"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" className="ml-0.5 size-7 fill-current">
                  <path d="m6 4 14 8-14 8V4Z" />
                </svg>
              </button>
            )}
          </>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 px-6 text-center text-white">
            <p className="m-0 text-sm font-semibold text-white/90">
              Video preview unavailable right now.
            </p>
            <a
              href={reel.canonicalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-black no-underline hover:bg-white/90"
            >
              Open on Instagram <Icon name="external" size={13} />
            </a>
          </div>
        )}

        {/* Slide-up Comment Composer Drawer */}
        {commentOpen && (
          <div className="absolute inset-x-0 bottom-0 z-20 rounded-t-2xl border-t border-line bg-paper p-3.5 shadow-xl">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="m-0 text-xs font-extrabold text-ink">
                Add comment <span className="font-semibold text-success">(+2 coins)</span>
              </p>
              <button
                type="button"
                onClick={() => setCommentOpen(false)}
                className="cursor-pointer rounded-full px-2 py-0.5 text-xs font-bold text-muted hover:bg-page hover:text-ink"
              >
                Close
              </button>
            </div>
            {isCommented ? (
              <p className="m-0 rounded-xl bg-mint px-3 py-2 text-xs font-semibold text-success">
                Comment rewarded (+2 coins).
              </p>
            ) : !hasOAuth ? (
              <p className="m-0 text-xs text-muted">
                <Link href="/profile" className="font-bold text-accent underline">
                  Connect Instagram
                </Link>{" "}
                on your Profile to comment and earn +2 coins.
              </p>
            ) : (
              <form onSubmit={handleCommentSubmit} className="grid gap-2">
                <textarea
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Write genuine feedback (10+ characters)…"
                  minLength={10}
                  maxLength={500}
                  required
                  rows={2}
                  className="w-full resize-none rounded-xl border border-field-line bg-paper px-3 py-2 text-xs font-medium text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none"
                />
                <div className="flex items-center justify-between text-[11px] font-medium">
                  <span className={commentText.trim().length < 10 ? "text-error" : "text-success"}>
                    {commentText.trim().length < 10
                      ? `Write at least 10 characters (${commentText.trim().length}/10)`
                      : "Ready to post"}
                  </span>
                  <span className="text-muted tabular-nums">{commentText.length}/500</span>
                </div>
                <button
                  type="submit"
                  disabled={isPending || commentText.trim().length < 10}
                  className="inline-flex h-9 w-full cursor-pointer items-center justify-center rounded-xl bg-ink text-xs font-bold text-paper transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Post comment (+2 coins)
                </button>
              </form>
            )}
          </div>
        )}

        {/* Clean minimal caption overlay */}
        {!commentOpen && !videoError && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-3.5 pt-10 pb-3.5 text-white">
            <p className="m-0 line-clamp-1 text-xs font-bold">
              {reel.creatorName ? `@${reel.creatorName}` : "Creator"}
              <span className="ml-1.5 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-semibold">
                {reel.nicheLabel} · {reel.languageLabel}
              </span>
            </p>
            <p className="m-0 mt-1 line-clamp-2 text-[12px] leading-snug text-white/95">{reel.title}</p>
          </div>
        )}
      </div>

      {/* Right-side Instagram-style Action Rail */}
      <div className="flex shrink-0 flex-col items-center gap-3.5 pb-2">
        {/* Like Button with Burst Effect */}
        <div className="relative flex flex-col items-center gap-1">
          {burstKey > 0 && (
            <span key={burstKey} aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 overflow-visible">
              <span
                className="absolute top-0 left-1/2 rounded-full bg-[#e11d48] px-2 py-0.5 text-[10px] font-extrabold text-white"
                style={{ animation: "like-float-up 780ms cubic-bezier(0.22,1,0.36,1) forwards" }}
              >
                +2
              </span>
              {PARTICLES.map((p, i) => (
                <span
                  key={i}
                  className="absolute top-[22px] left-1/2 rounded-full"
                  style={
                    {
                      width: p.size,
                      height: p.size,
                      backgroundColor: p.color,
                      "--tx": p.tx,
                      "--ty": p.ty,
                      animation: "like-particle 620ms cubic-bezier(0.22,1,0.36,1) forwards",
                    } as React.CSSProperties
                  }
                />
              ))}
            </span>
          )}
          <button
            type="button"
            onClick={handleLike}
            disabled={!hasOAuth || isLiked}
            aria-label={isLiked ? "Liked" : "Like reel"}
            className={`grid size-11 cursor-pointer place-items-center rounded-full border shadow-xs transition-all active:scale-90 disabled:cursor-not-allowed ${
              isLiked
                ? "border-[#f3b6c6] bg-[#fff1f4] text-[#e11d48]"
                : "border-line bg-paper text-ink hover:border-[#f3b6c6] hover:text-[#e11d48] disabled:opacity-60"
            }`}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className={`size-5 ${isLiked ? "fill-[#e11d48]" : "fill-none stroke-current"}`}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              style={burstKey > 0 ? { animation: "like-heart-pop 460ms cubic-bezier(0.22,1,0.36,1)" } : undefined}
            >
              <path d="M12 20.5s-7.5-4.7-9.6-9.1C.8 8 2.6 4.5 6.4 4.5c2.1 0 3.7 1.1 4.6 2.5.3.4.9.4 1.2 0 .9-1.4 2.5-2.5 4.6-2.5 3.8 0 5.6 3.5 4 6.9-2.1 4.4-9.6 9.1-9.6 9.1Z" />
            </svg>
          </button>
          <span className="text-[11px] font-bold text-ink tabular-nums">{displayLikes}</span>
        </div>

        {/* Comment Button */}
        <div className="flex flex-col items-center gap-1">
          <button
            type="button"
            onClick={() => setCommentOpen((prev) => !prev)}
            aria-label="Comment on reel"
            className={`grid size-11 cursor-pointer place-items-center rounded-full border shadow-xs transition-all active:scale-90 ${
              commentOpen || isCommented
                ? "border-accent bg-lavender text-accent"
                : "border-line bg-paper text-ink hover:border-accent hover:text-accent"
            }`}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="size-5"
            >
              <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z" />
            </svg>
          </button>
          <span className="text-[11px] font-bold text-ink tabular-nums">{reel.comments}</span>
        </div>

        {/* Share Button */}
        <div className="flex flex-col items-center gap-1">
          <button
            type="button"
            onClick={handleShare}
            aria-label="Share reel"
            className={`grid size-11 cursor-pointer place-items-center rounded-full border shadow-xs transition-all active:scale-90 ${
              copied || isShared
                ? "border-[#b5e4cd] bg-mint text-success"
                : "border-line bg-paper text-ink hover:border-field-line"
            }`}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="size-5"
            >
              <path d="M22 2 11 13" />
              <path d="M22 2 15 22l-4-9-9-4Z" />
            </svg>
          </button>
          <span className="text-[11px] font-bold text-ink tabular-nums">
            {copied ? "Copied" : reel.shares}
          </span>
        </div>

        {/* Open on Instagram */}
        <a
          href={reel.canonicalUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Open on Instagram"
          title="Open on Instagram"
          className="grid size-10 place-items-center rounded-full border border-line bg-paper text-muted shadow-xs transition-colors hover:border-accent hover:text-accent"
        >
          <Icon name="external" size={16} />
        </a>
      </div>
    </article>
  );
}

export function ReelsFeed({ reels, hasOAuth, onEngage }: ReelsFeedProps) {
  return (
    <div className="flex max-h-[calc(100dvh-195px)] snap-y snap-mandatory flex-col gap-6 overflow-y-auto pr-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
      {reels.map((reel) => (
        <ReelCard key={reel.id} reel={reel} hasOAuth={hasOAuth} onEngage={onEngage} />
      ))}
    </div>
  );
}
