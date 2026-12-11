import React, { useState, useRef, useEffect } from "react";
import { Heart, MessageSquare, Trash2 } from "lucide-react";
import { ReactionType, EMOJI_REACTIONS } from "../types";
import { isScrollInteractionBlocked } from "../utils/scrollGuard";

export interface CommentActionsProps {
  commentId?: string;
  likes?: number;
  isLiked?: boolean;
  userReaction?: ReactionType | null;
  reactions?: Record<string, number>;
  onReact?: (reaction: ReactionType | null) => void;
  onLike?: () => void;
  onReply?: () => void;
  onDelete?: () => void;
  isOwner?: boolean;
}

export function CommentActions({
  commentId,
  likes = 0,
  isLiked = false,
  userReaction,
  reactions,
  onReact,
  onLike,
  onReply,
  onDelete,
  isOwner,
}: CommentActionsProps) {
  const [showPicker, setShowPicker] = useState(false);
  const [openBelow, setOpenBelow] = useState(false);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeHoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isLongPressRef = useRef(false);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const pointerMovedRef = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const openEmojiPicker = () => {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setOpenBelow(rect.top < 150);
    }
    setShowPicker(true);
  };

  useEffect(() => {
    if (!showPicker) return;
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowPicker(false);
      }
    };
    const handleScrollClose = () => {
      setShowPicker(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside, { passive: true });
    window.addEventListener("scroll", handleScrollClose, { passive: true, capture: true });
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
      window.removeEventListener("scroll", handleScrollClose, true);
    };
  }, [showPicker]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
      if (closeHoverTimerRef.current) clearTimeout(closeHoverTimerRef.current);
    };
  }, []);

  const triggerReaction = (next: ReactionType | null) => {
    if (onReact) {
      onReact(next);
    } else if (onLike) {
      onLike();
    }
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    isLongPressRef.current = false;
    pointerMovedRef.current = isScrollInteractionBlocked();
    pointerStartRef.current = { x: e.clientX, y: e.clientY };

    if (pointerMovedRef.current) return;

    timerRef.current = setTimeout(() => {
      if (pointerMovedRef.current || isScrollInteractionBlocked()) return;
      isLongPressRef.current = true;
      openEmojiPicker();
      if (navigator.vibrate) {
        try {
          navigator.vibrate(25);
        } catch {}
      }
    }, 280);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!pointerStartRef.current) return;
    const dx = Math.abs(e.clientX - pointerStartRef.current.x);
    const dy = Math.abs(e.clientY - pointerStartRef.current.y);
    if (dx > 6 || dy > 6) {
      pointerMovedRef.current = true;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    let moved = pointerMovedRef.current;
    if (pointerStartRef.current) {
      const dx = Math.abs(e.clientX - pointerStartRef.current.x);
      const dy = Math.abs(e.clientY - pointerStartRef.current.y);
      if (dx > 6 || dy > 6) {
        moved = true;
      }
    }
    pointerStartRef.current = null;
    pointerMovedRef.current = false;

    if (moved || isScrollInteractionBlocked()) return;

    if (!isLongPressRef.current && !showPicker) {
      if (userReaction || isLiked) {
        triggerReaction(null);
      } else {
        triggerReaction("❤️");
      }
    }
  };

  const handlePointerCancel = () => {
    pointerStartRef.current = null;
    pointerMovedRef.current = true;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const handleMouseEnter = () => {
    if (typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches) return;
    if (closeHoverTimerRef.current) {
      clearTimeout(closeHoverTimerRef.current);
      closeHoverTimerRef.current = null;
    }
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = setTimeout(() => {
      openEmojiPicker();
    }, 260);
  };

  const handleMouseLeave = () => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    if (showPicker) {
      closeHoverTimerRef.current = setTimeout(() => {
        setShowPicker(false);
      }, 220);
    }
  };

  const handleSelectReaction = (reaction: ReactionType, e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (isScrollInteractionBlocked()) return;
    setShowPicker(false);
    if (userReaction === reaction) {
      triggerReaction(null);
    } else {
      triggerReaction(reaction);
    }
  };

  const activeReactionInfo = userReaction
    ? EMOJI_REACTIONS.find((r) => r.type === userReaction)
    : isLiked
    ? EMOJI_REACTIONS.find((r) => r.type === "❤️")
    : null;

  // Hitung tumpukan emoji teratas pada komentar
  const reactionMap: Record<string, number> = { ...(reactions || {}) };
  const explicitCount = Object.values(reactionMap).reduce((a, b) => a + b, 0);
  if (likes > explicitCount) {
    reactionMap["❤️"] = (reactionMap["❤️"] || 0) + (likes - explicitCount);
  }
  const topEmojis = Object.entries(reactionMap)
    .filter(([, cnt]) => cnt > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([em]) => em);

  return (
    <div className="w-full box-border flex flex-row flex-wrap items-center gap-x-3.5 gap-y-1.5 mt-1.5 select-none text-xs">
      {/* Reaksi Emoji / Like Komentar */}
      <div
        ref={containerRef}
        className="relative inline-flex items-center"
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        {showPicker && (
          <div
            className={`absolute left-0 z-50 w-max max-w-[calc(100vw-32px)] flex flex-row items-center flex-nowrap gap-0.5 sm:gap-1 px-1.5 py-1 bg-neutral-900/95 backdrop-blur-md rounded-full border border-neutral-700/90 shadow-[0_8px_24px_-4px_rgba(0,0,0,0.7),0_2px_6px_-1px_rgba(0,0,0,0.35)] select-none ${
              openBelow ? "top-full mt-1.5" : "bottom-full mb-1.5"
            }`}
            role="toolbar"
            aria-label="Pilih Reaksi Emoji Komentar"
            onClick={(e) => e.stopPropagation()}
          >
            {EMOJI_REACTIONS.map((item) => {
              const isSelected = userReaction === item.type;
              return (
                <button
                  key={item.type}
                  type="button"
                  onClick={(e) => handleSelectReaction(item.type, e)}
                  className={`shrink-0 w-[clamp(28px,7.5vw,34px)] h-[clamp(28px,7.5vw,34px)] rounded-full flex items-center justify-center cursor-pointer touch-manipulation transition-transform duration-150 hover:scale-[1.18] active:scale-110 focus:outline-none ${
                    isSelected
                      ? `${item.activeBg} ring-1 ring-neutral-600`
                      : "hover:bg-neutral-800"
                  }`}
                  aria-label={item.label}
                >
                  <span className="text-[clamp(16px,4.4vw,20px)] leading-none select-none">
                    {item.type}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <button
          id={commentId ? `comment-reaction-btn-${commentId}` : undefined}
          type="button"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onContextMenu={(e) => {
            e.preventDefault();
            if (!isScrollInteractionBlocked()) {
              openEmojiPicker();
            }
          }}
          className={`flex flex-row items-center gap-1 transition-colors cursor-pointer active:scale-95 py-0.5 ${
            activeReactionInfo
              ? `${activeReactionInfo.color} font-bold`
              : "text-neutral-400 hover:text-neutral-200"
          }`}
          aria-label={activeReactionInfo ? activeReactionInfo.label : "Suka komentar (tahan untuk emoji)"}
          title="Ketuk untuk suka, tahan untuk pilih emoji"
        >
          {activeReactionInfo ? (
            activeReactionInfo.type === "❤️" ? (
              <Heart className="w-3.5 h-3.5 fill-red-500 text-red-500" />
            ) : (
              <span className="text-sm leading-none select-none">{activeReactionInfo.type}</span>
            )
          ) : (
            <Heart className="w-3.5 h-3.5 text-neutral-400" />
          )}
          <span className="text-[12px]">
            {activeReactionInfo ? activeReactionInfo.label : "Suka"}
          </span>
        </button>
      </div>

      {/* Balas Komentar */}
      <button
        type="button"
        onClick={onReply}
        className="flex flex-row items-center gap-1 text-neutral-400 hover:text-neutral-200 transition-colors cursor-pointer active:scale-95 py-0.5"
        aria-label="Balas komentar"
      >
        <MessageSquare className="w-3.5 h-3.5 text-neutral-400" />
        <span className="text-[12px]">Balas</span>
      </button>

      {/* Hapus Komentar - hanya muncul jika pemilik komentar */}
      {isOwner && (
        <button
          type="button"
          onClick={onDelete}
          className="flex flex-row items-center gap-1 text-red-500 hover:text-red-600 transition-colors cursor-pointer active:scale-95 py-0.5"
          aria-label="Hapus komentar"
        >
          <Trash2 className="w-3.5 h-3.5 text-red-500" />
          <span className="text-[12px]">Hapus</span>
        </button>
      )}

      {/* Ringkasan Emoji & Jumlah Reaksi Komentar */}
      {likes > 0 && (
        <div
          className="ml-auto inline-flex items-center gap-1 text-neutral-400"
          aria-label={`${likes} reaksi komentar`}
        >
          <div className="flex items-center -space-x-1 shrink-0">
            {(topEmojis.length > 0 ? topEmojis : ["❤️"]).map((em) => (
              <span
                key={em}
                className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-neutral-900 border border-neutral-700 text-[9.5px] leading-none select-none"
              >
                {em}
              </span>
            ))}
          </div>
          <span className="text-[11px] font-semibold text-neutral-300 tabular-nums">
            {likes}
          </span>
        </div>
      )}
    </div>
  );
}
