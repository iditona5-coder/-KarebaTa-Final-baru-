import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  MapPin,
  Share2,
  Flag,
  Bookmark,
  MoreHorizontal,
  Link2,
  Edit3,
  Trash2,
  MessageSquare,
  Gift,
  Copy,
  Send,
} from "lucide-react";
import { PostItem, FeedItem, ReactionType } from "../types";
import { FeedMedia } from "./FeedMedia";
import { ShareBar } from "./ShareBar";
import { ReactionButton } from "./ReactionButton";
import { ReactionBadge } from "./ReactionBadge";
import { ExpandablePostText } from "./ExpandablePostText";
import { KarebaPinIcon } from "./KarebaTaLogo";
import { KAREBATA_APP_URL, SHOW_POST_SHARE_BUTTON, buildPostShareUrl, copyTextToClipboard } from "../utils/clipboard";

interface PostDetailModalProps {
  post: PostItem | null;
  feedItem?: FeedItem | null;
  onClose: () => void;
  onShowToast?: (msg: string) => void;
  isOwner?: boolean;
  onReport?: (id: string, user: string) => void;
  onEdit?: (post: PostItem | FeedItem) => void;
  onDelete?: (post: PostItem | FeedItem) => void;
  onShare?: (postId: string) => void;
  isSaved?: boolean;
  onToggleSave?: (postId: string) => void;
  isLiked?: boolean;
  likeCount?: number;
  userReaction?: ReactionType | null;
  reactions?: Record<string, number>;
  onReact?: (postId: string, reaction: ReactionType | null) => void;
  onToggleLike?: (id: string) => void;
  views?: number;
  userName?: string;
  initial?: string;
  commentsCount?: number;
  onOpenComments?: () => void;
  onOpenGift?: (item: FeedItem | PostItem) => void;
  minLikes?: number;
  isSharedLanding?: boolean;
  isLoggedIn?: boolean;
}

export const PostDetailModal: React.FC<PostDetailModalProps> = ({
  post,
  feedItem,
  onClose,
  onShowToast,
  isOwner,
  onReport,
  onEdit,
  onDelete,
  onShare,
  isSaved = false,
  onToggleSave,
  isLiked = false,
  likeCount = 0,
  userReaction,
  reactions,
  onReact,
  onToggleLike,
  views,
  userName = "Kamu",
  initial = "K",
  commentsCount = 0,
  onOpenComments,
  onOpenGift,
  minLikes = 500,
  isSharedLanding = false,
  isLoggedIn = false,
}) => {
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(Boolean(isSharedLanding));
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const shareOpenScrollTopRef = useRef<number>(0);
  const menuOpenScrollTopRef = useRef<number>(0);

  useEffect(() => {
    setIsExpanded(Boolean(isSharedLanding));
    setIsShareOpen(false);
    setIsMenuOpen(false);
  }, [post?.id, isSharedLanding]);

  if (!post) return null;

  const postComments = feedItem?.comments || [];
  const previewComments = postComments.slice(-3);
  const sharePostUrl = buildPostShareUrl(post.id);

  const renderPreviewCommentText = (rawText: string) => {
    const text = rawText || "";
    const mentionRegex = /(^|\s)(@[A-Za-z0-9_.-]+)/g;
    const parts: React.ReactNode[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = mentionRegex.exec(text)) !== null) {
      const leadingSpace = match[1] || "";
      const mention = match[2];
      const mentionStart = match.index + leadingSpace.length;
      if (mentionStart > lastIndex) parts.push(text.slice(lastIndex, mentionStart));
      parts.push(
        <span key={`pm-${mentionStart}`} className="font-extrabold text-emerald-400">
          {mention}
        </span>
      );
      lastIndex = mentionStart + mention.length;
    }
    if (lastIndex < text.length) parts.push(text.slice(lastIndex));
    return parts.length > 0 ? parts : text;
  };

  const postViews = views ?? feedItem?.views ?? post.views ?? 0;
  const postShares = feedItem?.shares ?? post.shares ?? 0;

  const isVid =
    post.mediaType === "video" ||
    post.img?.startsWith("data:video") ||
    post.img?.includes(".mp4");

  const authorInit = isOwner
    ? initial
    : (post.user ? post.user.trim().replace(/^@/, "")[0] : post.init || "W").toUpperCase();

  const authorName = isOwner ? userName : (post.user || "warga");
  const postText = post.caption || post.title || "Kabar Warga";
  const postLocation = post.loc || feedItem?.location;
  const postTime = post.createdAt || feedItem?.time || "Baru saja";
  const isPostEdited = Boolean(post.isEdited || feedItem?.isEdited);

  return (
    <div
      className="fixed inset-0 z-50 bg-black flex justify-center overflow-hidden overscroll-none select-none animate-fade-in"
      style={{ overscrollBehavior: "none" }}
    >
      <div
        id="post-fullscreen-modal"
        className="w-full h-full max-w-[500px] mx-auto box-border bg-black flex flex-col relative overflow-hidden"
        style={{ paddingTop: "env(safe-area-inset-top, 0px)", paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        {/* Sticky Header Navigasi (Bersih tanpa icon X) */}
        <header className="sticky top-0 z-40 bg-black border-b border-neutral-800 px-3.5 sm:px-4 py-3 flex items-center justify-between gap-2 shadow-2xs shrink-0">
          <button
            id="close-post-fullscreen-btn"
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 text-neutral-100 hover:text-emerald-400 transition active:scale-95 cursor-pointer font-bold text-sm"
            aria-label="Kembali ke beranda"
          >
            <ArrowLeft className="w-5 h-5 text-neutral-100" />
            <span>{isSharedLanding ? "Semua Kabar" : "Kabar Warga"}</span>
          </button>
          {isSharedLanding && (
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1 rounded-full bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-[11px] font-bold text-emerald-400 transition cursor-pointer shrink-0"
            >
              Lihat Beranda
            </button>
          )}
        </header>

        {/* Konten Postingan: TAMPILAN PERSIS SAMA SEPERTI DI FEED */}
        <div
          ref={scrollContainerRef}
          onScroll={(e) => {
            if (
              isShareOpen &&
              Math.abs(e.currentTarget.scrollTop - shareOpenScrollTopRef.current) > 10
            ) {
              setIsShareOpen(false);
            }
            if (
              isMenuOpen &&
              Math.abs(e.currentTarget.scrollTop - menuOpenScrollTopRef.current) > 6
            ) {
              setIsMenuOpen(false);
            }
          }}
          className="flex-1 bg-black overflow-y-auto overscroll-contain"
          style={{ overscrollBehavior: "contain", WebkitOverflowScrolling: "touch", touchAction: "pan-y" }}
        >
          <article
            id={`feed-post-${post.id}`}
            className="w-full bg-black space-y-3 pt-3.5 pb-6"
          >
          {/* Post Header: Responsif & rapih di semua ukuran layar */}
          <div className="px-3.5 sm:px-4 flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              {/* Ikon Profil: Selalu Huruf Pertama Nama Pengguna */}
              <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-[#00632B] to-[#0A8742] ring-2 ring-emerald-500/30 ring-offset-1 ring-offset-black flex items-center justify-center text-xs font-bold text-white shadow-xs shrink-0 select-none">
                {isOwner
                  ? initial
                  : ((post.user || "").replace(/^@/, "").trim()[0] || authorInit || "K").toUpperCase()}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-x-1.5 gap-y-0.5 min-w-0 flex-wrap">
                  <span className="text-[14px] font-bold text-neutral-100 tracking-[-0.01em] truncate max-w-full">
                    {authorName.startsWith("@") ? authorName : `@${authorName}`}
                  </span>
                  <span className="text-[11px] text-neutral-600 shrink-0 select-none">·</span>
                  <span className="text-[12px] text-neutral-400 font-medium shrink-0 whitespace-nowrap">
                    {postTime}
                  </span>
                  {isPostEdited && (
                    <span className="text-[10px] text-neutral-400 italic shrink-0" title="Kabar ini telah diedit">
                      • (diedit)
                    </span>
                  )}
                </div>
                {postLocation && (
                  <div className="flex items-center gap-1 text-[11px] text-neutral-400 mt-0.5 min-w-0">
                    <MapPin className="w-3 h-3 text-yellow-500 shrink-0 inline" />
                    <span className="truncate">{postLocation}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Icon Titik 3 di Atas Sudut Kanan Postingan */}
            <div className="relative shrink-0">
              <button
                id={`detail-menu-btn-${post.id}`}
                type="button"
                onClick={() => {
                  if (!isMenuOpen) {
                    menuOpenScrollTopRef.current = scrollContainerRef.current?.scrollTop ?? 0;
                  }
                  setIsMenuOpen((prev) => !prev);
                }}
                className="p-1.5 text-neutral-400 hover:text-neutral-100 hover:bg-neutral-800 rounded-full transition cursor-pointer"
                aria-label="Opsi postingan"
              >
                <MoreHorizontal className="w-5 h-5 text-neutral-400" />
              </button>

              {/* Dropdown Menu Titik 3 */}
              {isMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    style={{ touchAction: "pan-y" }}
                    onWheel={() => setIsMenuOpen(false)}
                    onTouchMove={() => setIsMenuOpen(false)}
                    onClick={() => setIsMenuOpen(false)}
                  />
                  <div
                    className="absolute right-0 top-9 z-40 w-52 max-w-[calc(100vw-2rem)] bg-neutral-900 rounded-2xl shadow-xl border border-neutral-700 py-1.5 animate-in fade-in zoom-in-95 duration-100 overflow-hidden"
                  >
                    {/* 1. Opsi Simpan Kabar */}
                    {onToggleSave && (
                      <button
                        id={`menu-detail-save-btn-${post.id}`}
                        type="button"
                        onClick={() => {
                          onToggleSave(post.id);
                          setIsMenuOpen(false);
                        }}
                        className="w-full px-3.5 py-2.5 text-left flex items-center gap-2.5 hover:bg-neutral-800 transition cursor-pointer group"
                      >
                        <Bookmark
                          className={`w-4 h-4 shrink-0 transition-transform group-hover:scale-110 ${
                            isSaved
                              ? "fill-emerald-400 text-emerald-400"
                              : "text-neutral-400"
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <p className={`text-xs font-bold leading-tight ${isSaved ? "text-emerald-400" : "text-neutral-100"}`}>
                            {isSaved ? "Batal Simpan" : "Simpan Kabar"}
                          </p>
                          <p className="text-[10px] text-neutral-400 leading-tight mt-0.5">
                            {isSaved ? "Keluarkan dari koleksi simpanan" : "Simpan untuk dibaca nanti"}
                          </p>
                        </div>
                      </button>
                    )}

                    {/* 2. Opsi Pemilik: Edit Teks Kabar & Hapus Kabar */}
                    {isOwner ? (
                      <>
                        {onEdit && (
                          <button
                            id={`menu-detail-edit-btn-${post.id}`}
                            type="button"
                            onClick={() => {
                              onEdit(post);
                              setIsMenuOpen(false);
                            }}
                            className="w-full px-3.5 py-2.5 text-left flex items-center gap-2.5 hover:bg-emerald-950/60 transition cursor-pointer group text-emerald-400"
                          >
                            <Edit3 className="w-4 h-4 shrink-0 transition-transform group-hover:scale-110 text-emerald-400" />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold leading-tight text-emerald-400">
                                Edit Kabar
                              </p>
                              <p className="text-[10px] text-neutral-400 leading-tight mt-0.5">
                                Ubah teks, foto/video, atau lokasi
                              </p>
                            </div>
                          </button>
                        )}
                        {onDelete && (
                          <button
                            id={`menu-detail-delete-btn-${post.id}`}
                            type="button"
                            onClick={() => {
                              onDelete(post);
                              setIsMenuOpen(false);
                            }}
                            className="w-full px-3.5 py-2.5 text-left flex items-center gap-2.5 hover:bg-rose-950/60 transition cursor-pointer group text-rose-400"
                          >
                            <Trash2 className="w-4 h-4 shrink-0 transition-transform group-hover:scale-110 text-rose-400" />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold leading-tight text-rose-400">
                                Hapus Kabar
                              </p>
                              <p className="text-[10px] text-rose-400/80 leading-tight mt-0.5">
                                Hapus postingan Anda
                              </p>
                            </div>
                          </button>
                        )}
                      </>
                    ) : (
                      /* Opsi Orang Lain: Laporkan Kabar */
                      onReport && (
                        <button
                          id={`menu-detail-report-btn-${post.id}`}
                          type="button"
                          onClick={() => {
                            onReport(post.id, post.user || "kabar_warga");
                            setIsMenuOpen(false);
                          }}
                          className="w-full px-3.5 py-2.5 text-left flex items-center gap-2.5 hover:bg-rose-950/60 transition cursor-pointer group text-rose-400"
                        >
                          <Flag className="w-4 h-4 shrink-0 transition-transform group-hover:scale-110 text-rose-400" />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold leading-tight text-rose-400">
                              Laporkan Kabar
                            </p>
                            <p className="text-[10px] text-rose-400/80 leading-tight mt-0.5">
                              Laporkan jika melanggar
                            </p>
                          </div>
                        </button>
                      )
                    )}

                    <div className="my-1 border-t border-neutral-800" />

                    {/* 3. Salin Teks Postingan */}
                    <button
                      id={`menu-detail-copy-text-btn-${post.id}`}
                      type="button"
                      onClick={() => {
                        copyTextToClipboard(postText);
                        if (onShowToast) onShowToast("Teks kabar berhasil disalin!");
                        setIsMenuOpen(false);
                      }}
                      className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-neutral-800 transition cursor-pointer group"
                    >
                      <Copy className="w-4 h-4 shrink-0 text-neutral-300 transition-transform group-hover:scale-110" />
                      <span className="text-xs font-medium text-neutral-200">Salin Teks</span>
                    </button>

                    {/* 4. Salin Tautan */}
                    {SHOW_POST_SHARE_BUTTON && (
                      <button
                        id={`menu-detail-copy-btn-${post.id}`}
                        type="button"
                        onClick={() => {
                          copyTextToClipboard(sharePostUrl);
                          if (onShare) onShare(post.id);
                          if (onShowToast) onShowToast("Tautan kabar berhasil disalin");
                          setIsMenuOpen(false);
                        }}
                        className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-neutral-800 transition cursor-pointer group"
                      >
                        <Link2 className="w-4 h-4 shrink-0 text-neutral-400 transition-transform group-hover:scale-110" />
                        <span className="text-xs font-medium text-neutral-200">Salin Tautan</span>
                      </button>
                    )}

                    {/* 4. Salin Link Aplikasi Kareba'Ta */}
                    <button
                      id={`menu-detail-copy-app-link-btn-${post.id}`}
                      type="button"
                      onClick={() => {
                        copyTextToClipboard(KAREBATA_APP_URL);
                        if (onShowToast) onShowToast("Link Kareba'Ta berhasil disalin!");
                        setIsMenuOpen(false);
                      }}
                      className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-emerald-950/60 transition cursor-pointer group"
                    >
                      <KarebaPinIcon size={16} className="shrink-0 transition-transform group-hover:scale-110" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold leading-tight text-emerald-400">
                          Link Kareba&apos;Ta
                        </p>
                        <p className="text-[10px] text-neutral-400 leading-tight mt-0.5">
                          Klik untuk salin link aplikasi
                        </p>
                      </div>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Media Foto/Video ATAU Kartu Teks jika kabar teks saja */}
          {post.img ? (
            <div id={`detail-post-media-${post.id}`} className="w-full">
              <FeedMedia
                src={post.img}
                images={post.images && post.images.length > 0 ? post.images : feedItem?.images}
                thumbnail={post.thumbnail}
                alt={postText}
                description={postText}
                mediaType={isVid ? "video" : "image"}
                author={{
                  name: isOwner ? userName : (post.name || post.user || "Kawan Warga Kareba"),
                  username: isOwner ? userName : (post.user || "kamu"),
                  email: post.email || "iditona5@gmail.com",
                  location: postLocation || "Kawasan Sekitar",
                  time: postTime,
                  initials: authorInit,
                  avatar: post.avatar,
                  description: postText,
                }}
                showGiftButton={Boolean(onOpenGift) && likeCount >= minLikes}
                onOpenGift={onOpenGift ? () => onOpenGift(feedItem || post) : undefined}
              />
            </div>
          ) : (
            <div className="w-full px-4 pt-1 pb-2">
              <div className="w-full p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-neutral-900 via-neutral-900 to-emerald-950/30 border border-neutral-800 shadow-2xs">
                <p className="text-base sm:text-lg font-bold text-neutral-100 leading-relaxed tracking-tight whitespace-pre-wrap break-words select-text">
                  {postText}
                </p>
                {onOpenGift && likeCount >= minLikes && (
                  <div className="mt-3 flex items-center justify-start">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenGift(feedItem || post);
                      }}
                      className="px-3 py-1.5 rounded-full bg-neutral-800 hover:bg-neutral-700 text-white border border-neutral-700 transition cursor-pointer shadow-sm flex items-center gap-1.5 text-xs font-semibold active:scale-95"
                      aria-label="Pa'bere"
                    >
                      <Gift className="w-3.5 h-3.5 text-white shrink-0" />
                      <span>Pa'bere</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Post Content / Deskripsi di bawah media (Hanya jika memiliki foto/video) */}
          {post.img && (
            <div className="px-4">
              <ExpandablePostText
                text={postText}
                isExpanded={isExpanded}
                onToggle={() => setIsExpanded((prev) => !prev)}
                maxLines={3}
                variant="detail-caption"
                containerId={`detail-post-desc-container-${post.id}`}
              />
            </div>
          )}

          {/* Baris Ringkasan Reaksi (Kiri) & Jumlah Komentar (Kanan) */}
          {(likeCount > 0 || commentsCount > 0) && (
            <div className="px-3.5 sm:px-4 pb-1.5 flex items-center flex-wrap justify-between gap-2 text-xs text-neutral-400">
              <div className="min-w-0">
                {likeCount > 0 && (
                  <ReactionBadge
                    postId={post.id}
                    totalLikes={likeCount}
                    reactions={reactions}
                  />
                )}
              </div>
              {commentsCount > 0 && (
                <button
                  id={`comment-detail-count-${post.id}`}
                  type="button"
                  onClick={() => onOpenComments?.()}
                  className="text-xs font-medium text-neutral-400 hover:text-emerald-400 hover:underline transition cursor-pointer ml-auto shrink-0 whitespace-nowrap"
                >
                  {commentsCount.toLocaleString("id-ID")} Komentar
                </button>
              )}
            </div>
          )}

          {/* Post Actions: Suka / Reaksi, Komentar, Bagikan (Kiri) & Jumlah Share (Kanan Sejajar Icon Share) */}
          <div className="px-3.5 sm:px-4 flex items-center flex-wrap justify-between gap-x-2 gap-y-1 text-xs font-semibold text-neutral-400">
            <div className="flex items-center flex-wrap gap-x-4 sm:gap-x-6 gap-y-1 min-w-0">
              {onReact ? (
                <ReactionButton
                  postId={post.id}
                  userReaction={userReaction}
                  isLiked={isLiked}
                  onReact={onReact}
                  variant="detail"
                />
              ) : onToggleLike ? (
                <ReactionButton
                  postId={post.id}
                  userReaction={userReaction}
                  isLiked={isLiked}
                  onReact={(pid) => onToggleLike(pid)}
                  variant="detail"
                />
              ) : null}

              {onOpenComments && (
                <button
                  id={`comment-detail-btn-${post.id}`}
                  type="button"
                  onClick={onOpenComments}
                  className="flex items-center gap-1.5 py-1 transition cursor-pointer hover:text-emerald-400 text-neutral-400"
                  aria-label="Komentar"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Komentar</span>
                </button>
              )}

              {SHOW_POST_SHARE_BUTTON && (
                <button
                  id={`share-detail-btn-${post.id}`}
                  type="button"
                  onClick={() => {
                    shareOpenScrollTopRef.current = scrollContainerRef.current?.scrollTop ?? 0;
                    setIsShareOpen((prev) => !prev);
                  }}
                  className={`flex items-center gap-1.5 py-1 transition cursor-pointer ${
                    isShareOpen ? "text-emerald-400 font-bold" : "hover:text-emerald-400 text-neutral-400"
                  }`}
                  aria-label="Bagikan"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Bagikan</span>
                </button>
              )}
            </div>

            {SHOW_POST_SHARE_BUTTON && postShares > 0 && (
              <button
                id={`share-detail-count-${post.id}`}
                type="button"
                onClick={() => {
                  shareOpenScrollTopRef.current = scrollContainerRef.current?.scrollTop ?? 0;
                  setIsShareOpen((prev) => !prev);
                }}
                className="text-xs font-medium text-neutral-400 hover:text-emerald-400 hover:underline transition cursor-pointer ml-auto shrink-0 whitespace-nowrap"
                aria-label={`Dibagikan ${postShares.toLocaleString("id-ID")} kali`}
                title={`Dibagikan ${postShares.toLocaleString("id-ID")} kali`}
              >
                {postShares.toLocaleString("id-ID")}
              </button>
            )}
          </div>

          {/* Bar Bagikan Interaktif (FB, WA, Salin) - Persis seperti di Feed */}
          {SHOW_POST_SHARE_BUTTON && isShareOpen && (
            <div className="mx-3.5 sm:mx-4 mt-2.5 px-3 py-1 bg-neutral-900 rounded-2xl border border-neutral-800 flex items-center flex-wrap justify-between gap-2 animate-fade-in">
              <ShareBar
                newsUrl={sharePostUrl}
                title={postText}
                onShared={() => {
                  if (onShare) onShare(post.id);
                }}
                onShowToast={onShowToast}
              />
            </div>
          )}

          {/* Bagian Komentar Warga Langsung di Halaman Detail (khususnya saat pengunjung membuka tautan dari WA/FB) */}
          {onOpenComments && (
            <section className="mx-3.5 sm:mx-4 mt-4 pt-3.5 border-t border-neutral-800/90 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wide text-neutral-200">
                    Komentar Warga
                  </h3>
                  <span className="px-2 py-0.5 text-[11px] font-bold bg-neutral-800 text-neutral-300 rounded-full">
                    {(commentsCount || postComments.length).toLocaleString("id-ID")}
                  </span>
                </div>
                {(commentsCount > 0 || postComments.length > 0) && (
                  <button
                    type="button"
                    onClick={onOpenComments}
                    className="text-xs font-bold text-emerald-400 hover:underline cursor-pointer"
                  >
                    Lihat semua
                  </button>
                )}
              </div>

              {previewComments.length > 0 ? (
                <div className="space-y-2">
                  {previewComments.map((c) => (
                    <div
                      key={c.id}
                      onClick={onOpenComments}
                      className="flex items-start gap-2.5 bg-neutral-950 hover:bg-neutral-900/90 p-3 rounded-xl border border-neutral-800/90 cursor-pointer transition"
                    >
                      <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-[#00632B] to-[#004f22] border border-[#E5A000] text-white text-[11px] font-bold flex items-center justify-center shrink-0 select-none">
                        {c.user?.[0] ? c.user[0].toUpperCase() : "W"}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-neutral-100 truncate">
                            {c.user}
                          </span>
                          <span className="text-[10px] text-neutral-500 shrink-0">
                            {c.time}
                          </span>
                        </div>
                        <p className="text-xs text-neutral-300 mt-0.5 leading-relaxed line-clamp-3 break-words">
                          {renderPreviewCommentText(c.text)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-neutral-400 bg-neutral-950 border border-neutral-800/80 rounded-xl px-3.5 py-3">
                  Belum ada komentar. Jadilah warga pertama yang memberikan tanggapan!
                </p>
              )}

              {/* Kotak Pemicu Komentar Cepat */}
              <button
                id={`detail-quick-comment-cta-${post.id}`}
                type="button"
                onClick={onOpenComments}
                className="w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700/80 text-left transition cursor-pointer active:scale-[0.99]"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="w-7 h-7 rounded-full bg-[#00632B] text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {isLoggedIn ? (initial || "W") : <MessageSquare className="w-3.5 h-3.5" />}
                  </div>
                  <span className="text-xs text-neutral-300 truncate">
                    {isLoggedIn
                      ? "Tulis komentar atau balas warga..."
                      : "Ikut komentar? Ketuk untuk menulis & masuk Google"}
                  </span>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-[#00632B] text-white text-[11px] font-bold flex items-center gap-1 shrink-0">
                  <Send className="w-3 h-3" />
                  <span>Komentar</span>
                </span>
              </button>

              {isSharedLanding && (
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full py-2.5 px-4 rounded-2xl bg-neutral-950 hover:bg-neutral-900 border border-neutral-800 text-xs font-bold text-neutral-200 transition cursor-pointer"
                >
                  Jelajahi Kabar Warga Lainnya →
                </button>
              )}
            </section>
          )}
        </article>
      </div>
    </div>
  </div>
);
};
