"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { ui } from "@/app/ui";

type LikeButtonProps = {
  label: string;
  count: number;
  liked: boolean;
  disabled?: boolean;
};

const PARTICLES: Array<{ tx: string; ty: string; color: string; size: number }> = [
  { tx: "-26px", ty: "-22px", color: "#e11d48", size: 6 },
  { tx: "26px", ty: "-24px", color: "#e11d48", size: 5 },
  { tx: "-32px", ty: "6px", color: "#5c4ade", size: 5 },
  { tx: "32px", ty: "8px", color: "#fbbf24", size: 6 },
  { tx: "-12px", ty: "-34px", color: "#fbbf24", size: 5 },
  { tx: "14px", ty: "-32px", color: "#5c4ade", size: 5 },
];

export function LikeButton({ label, count, liked, disabled = false }: LikeButtonProps) {
  const { pending } = useFormStatus();
  const [burstKey, setBurstKey] = useState(0);
  const [optimisticLiked, setOptimisticLiked] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (liked) setOptimisticLiked(false);
  }, [liked]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  function triggerBurst() {
    if (disabled || liked || optimisticLiked || pending) return;
    setOptimisticLiked(true);
    setBurstKey((prev) => prev + 1);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setBurstKey(0);
    }, 850);
  }

  const isVisuallyLiked = liked || optimisticLiked || pending;
  const displayLabel = isVisuallyLiked && !liked ? `Liked (${count + 1})` : label;

  return (
    <div className="relative inline-flex w-full">
      {burstKey > 0 && (
        <span
          key={burstKey}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 overflow-visible"
        >
          {/* Expanding pulse ring */}
          <span
            className="absolute inset-0 rounded-full border-2 border-[#e11d48]"
            style={{ animation: "like-ring 520ms cubic-bezier(0.22,1,0.36,1) forwards" }}
          />
          {/* Floating +2 badge */}
          <span
            className="absolute top-0 left-1/2 rounded-full bg-[#e11d48] px-2 py-0.5 text-[11px] font-extrabold text-white shadow-sm"
            style={{ animation: "like-float-up 780ms cubic-bezier(0.22,1,0.36,1) forwards" }}
          >
            +2
          </span>
          {/* Radial spark particles */}
          {PARTICLES.map((p, i) => (
            <span
              key={i}
              className="absolute top-1/2 left-1/2 rounded-full"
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
        type="submit"
        disabled={disabled || pending}
        aria-pressed={isVisuallyLiked}
        onClick={triggerBurst}
        className={`${
          isVisuallyLiked ? ui.btnSecondary : ui.btnPrimary
        } relative w-full justify-center gap-1.5 overflow-hidden transition-all duration-200 active:scale-95 ${
          isVisuallyLiked && !liked ? "border-[#f3b6c6]! bg-[#fff1f4]! text-[#be123c]!" : ""
        }`}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className={`size-4 shrink-0 transition-transform duration-200 ${
            isVisuallyLiked ? "fill-[#e11d48] text-[#e11d48]" : "fill-none stroke-current"
          }`}
          strokeWidth={isVisuallyLiked ? 1.8 : 2.1}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={
            burstKey > 0
              ? { animation: "like-heart-pop 460ms cubic-bezier(0.22,1,0.36,1)" }
              : undefined
          }
        >
          <path d="M12 20.5s-7.5-4.7-9.6-9.1C.8 8 2.6 4.5 6.4 4.5c2.1 0 3.7 1.1 4.6 2.5.3.4.9.4 1.2 0 .9-1.4 2.5-2.5 4.6-2.5 3.8 0 5.6 3.5 4 6.9-2.1 4.4-9.6 9.1-9.6 9.1Z" />
        </svg>
        <span className="tabular-nums">{displayLabel}</span>
      </button>
    </div>
  );
}
