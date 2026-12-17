import React, { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize2,
  X,
  Loader2,
  Video,
  MapPin,
  Clock,
  RefreshCw,
  WifiOff,
  Gift,
  ChevronLeft,
  ChevronRight,
  Images,
} from "lucide-react";
import { extractVideoThumbnail } from "../utils/thumbnail";
import { isMediaCached, markMediaCached, preloadImage } from "../utils/mediaPreloader";
import { normalizeMediaUrl } from "../services/imagekit";
import { getLocalVideoBlob } from "../utils/localMediaCache";
import { isScrollInteractionBlocked } from "../utils/scrollGuard";

export interface MediaAuthorInfo {
  avatar?: string;
  initials?: string;
  name?: string;
  username?: string;
  email?: string;
  location?: string;
  time?: string;
  description?: string;
}

interface FeedMediaProps {
  src: string;
  images?: string[];
  thumbnail?: string;
  alt?: string;
  description?: string;
  mediaType?: "image" | "video";
  className?: string;
  author?: MediaAuthorInfo;
  showGiftButton?: boolean;
  onOpenGift?: () => void;
}

export const FeedMedia: React.FC<FeedMediaProps> = ({
  src,
  images,
  thumbnail,
  alt = "Konten media",
  description,
  mediaType,
  className = "",
  author,
  showGiftButton = false,
  onOpenGift,
}) => {
  const galleryImages = React.useMemo(() => {
    const raw = images && images.length > 0 ? images : [src];
    return raw.filter((u): u is string => typeof u === "string" && u.trim().length > 0);
  }, [images, src]);

  const primarySrc = galleryImages[0] || src;

  // Jika src kosong atau tidak valid, jangan render elemen img/video sama sekali
  if (!primarySrc || !primarySrc.trim()) {
    return null;
  }

  // Tentukan apakah tipe media adalah video
  const isVideo =
    mediaType === "video" ||
    src.endsWith(".mp4") ||
    src.endsWith(".webm") ||
    src.endsWith(".mov") ||
    src.startsWith("data:video/") ||
    src.includes("video") ||
    src.includes(".mp4");

  // Orientasi & rasio aspek asli media
  const [orientation, setOrientation] = useState<"vertical" | "horizontal">("vertical");
  const [mediaAspectRatio, setMediaAspectRatio] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [isBuffering, setIsBuffering] = useState(false);
  const [hasVideoError, setHasVideoError] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const fsTouchStartRef = useRef<{ x: number; y: number } | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Sumber URL video aktif (dinormalisasi dengan ?tr=orig-true jika ImageKit agar tidak 403)
  const [activeVideoSrc, setActiveVideoSrc] = useState(() => normalizeMediaUrl(src, isVideo));

  useEffect(() => {
    const normalized = normalizeMediaUrl(src, isVideo);
    setActiveVideoSrc(normalized);
    setHasVideoError(false);

    // Jika URL blob lokal yang mungkin telah kedaluwarsa setelah reload, cari di IndexedDB lokal
    if (isVideo && src && src.startsWith("blob:")) {
      const keysToTry = [src, alt || "", description || "", author?.username || ""].filter(Boolean);
      (async () => {
        for (const k of keysToTry) {
          const cachedBlob = await getLocalVideoBlob(k);
          if (cachedBlob) {
            const freshUrl = URL.createObjectURL(cachedBlob);
            setActiveVideoSrc(freshUrl);
            setHasVideoError(false);
            break;
          }
        }
      })();
    }
  }, [src, isVideo, alt, description, author?.username]);

  // Fullscreen video state
  const fullscreenVideoRef = useRef<HTMLVideoElement | null>(null);
  const [fsCurrentTime, setFsCurrentTime] = useState(0);
  const [fsDuration, setFsDuration] = useState(0);
  const [fsIsPlaying, setFsIsPlaying] = useState(true);
  const [fsIsMuted, setFsIsMuted] = useState(false);

  // Status kesiapan gambar di memori GPU (mencegah tirai terbuka setengah atau loncatan layout)
  const [isImageReady, setIsImageReady] = useState(() => isMediaCached(src));

  useEffect(() => {
    if (!isVideo && galleryImages.length > 0) {
      if (isMediaCached(primarySrc)) {
        setIsImageReady(true);
      } else {
        preloadImage(primarySrc).then(() => {
          setIsImageReady(true);
        });
      }
      galleryImages.slice(1).forEach((imgUrl) => {
        if (!isMediaCached(imgUrl)) {
          void preloadImage(imgUrl);
        }
      });
    }
  }, [isVideo, primarySrc, galleryImages]);

  // Poster / Thumbnail khusus video agar tidak blank di HP / browser
  const [posterUrl, setPosterUrl] = useState<string | undefined>(thumbnail);

  useEffect(() => {
    if (thumbnail) {
      setPosterUrl(thumbnail);
      return;
    }
    if (isVideo && src) {
      let isCancelled = false;
      extractVideoThumbnail(src).then((extracted) => {
        if (!isCancelled && extracted) {
          setPosterUrl(extracted);
        }
      });
      return () => {
        isCancelled = true;
      };
    }
  }, [thumbnail, isVideo, src]);

  // Deteksi status koneksi internet pengguna secara real-time
  const [isOffline, setIsOffline] = useState(() => (typeof navigator !== "undefined" ? !navigator.onLine : false));

  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      if (videoRef.current) {
        setHasVideoError(false);
        videoRef.current.load();
      }
    };
    const handleOffline = () => {
      setIsOffline(true);
      if (videoRef.current && !videoRef.current.paused) {
        safePause(videoRef.current);
        setIsPlaying(false);
      }
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const handleRetryVideo = (e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
    }
    const freshSrc = normalizeMediaUrl(src, isVideo);
    setActiveVideoSrc(freshSrc);
    setHasVideoError(false);
    setIsBuffering(true);
    if (videoRef.current) {
      videoRef.current.load();
      safePlay(videoRef.current);
    }
  };

  // Helper aman untuk memutar (play) dan menjeda (pause) video tanpa error Promise browser
  const safePlay = (video: HTMLVideoElement | null) => {
    if (!video) return;
    const playPromise = video.play();
    if (playPromise !== undefined) {
      playPromise.catch((err) => {
        if (err.name === "AbortError" || err.name === "NotAllowedError") {
          return;
        }
        console.warn("Video playback safely handled:", err);
      });
    }
  };

  const safePause = (video: HTMLVideoElement | null) => {
    if (!video) return;
    try {
      if (!video.paused) {
        video.pause();
      }
    } catch {
      // Abaikan jika sudah dalam kondisi pause
    }
  };

  // Efek: Otomatis berputar (autoplay) saat video masuk ke layar (seperti di FB) dan otomatis berhenti (pause) saat di-scroll lewat
  useEffect(() => {
    if (!isVideo) return;

    const currentVideo = videoRef.current;
    if (!currentVideo) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          // Ketika video terlihat dominan di layar (>= 50%), otomatis putar (autoplay) tanpa suara khas Facebook
          if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
            if (currentVideo.paused) {
              safePlay(currentVideo);
              setIsPlaying(true);
            }
          } else if (!entry.isIntersecting || entry.intersectionRatio < 0.25) {
            // Ketika video di-scroll keluar pandangan, otomatis jeda (pause)
            if (!currentVideo.paused) {
              safePause(currentVideo);
              setIsPlaying(false);
            }
          }
        });
      },
      { threshold: [0.2, 0.5, 0.8] }
    );

    observer.observe(currentVideo);

    return () => {
      observer.disconnect();
    };
  }, [isVideo, activeVideoSrc]);

  const handleVideoMetadata = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    const { videoWidth, videoHeight, duration } = e.currentTarget;
    if (duration) {
      setFsDuration(duration);
    }
    if (videoWidth && videoHeight) {
      setMediaAspectRatio(videoWidth / videoHeight);
      if (videoHeight >= videoWidth) {
        setOrientation("vertical");
      } else {
        setOrientation("horizontal");
      }
    }
  };

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    markMediaCached(src);
    setIsImageReady(true);
    const { naturalWidth, naturalHeight } = e.currentTarget;
    if (naturalWidth && naturalHeight) {
      setMediaAspectRatio(naturalWidth / naturalHeight);
      if (naturalHeight >= naturalWidth) {
        setOrientation("vertical");
      } else {
        setOrientation("horizontal");
      }
    }
  };

  // Proteksi anti-play/anti-click saat scrolling pada perangkat sentuh (touchscreen) & mouse
  const pointerStartPosRef = useRef<{ x: number; y: number; scrollY: number; time: number } | null>(null);
  const isDraggingMediaRef = useRef(false);
  const blockClickUntilRef = useRef(0);

  const handleMediaPointerDown = (e: React.PointerEvent) => {
    const currentScrollY =
      typeof window !== "undefined" ? window.scrollY || window.pageYOffset || 0 : 0;
    pointerStartPosRef.current = {
      x: e.clientX,
      y: e.clientY,
      scrollY: currentScrollY,
      time: Date.now(),
    };
    isDraggingMediaRef.current = isScrollInteractionBlocked();
  };

  const handleMediaPointerMove = (e: React.PointerEvent) => {
    if (pointerStartPosRef.current) {
      const dx = Math.abs(e.clientX - pointerStartPosRef.current.x);
      const dy = Math.abs(e.clientY - pointerStartPosRef.current.y);
      const currentScrollY =
        typeof window !== "undefined" ? window.scrollY || window.pageYOffset || 0 : 0;
      const scrollDelta = Math.abs(currentScrollY - pointerStartPosRef.current.scrollY);
      if (dx > 6 || dy > 6 || scrollDelta > 2) {
        isDraggingMediaRef.current = true;
      }
    }
  };

  const handleMediaPointerUp = (e: React.PointerEvent) => {
    if (pointerStartPosRef.current) {
      const dx = Math.abs(e.clientX - pointerStartPosRef.current.x);
      const dy = Math.abs(e.clientY - pointerStartPosRef.current.y);
      const currentScrollY =
        typeof window !== "undefined" ? window.scrollY || window.pageYOffset || 0 : 0;
      const scrollDelta = Math.abs(currentScrollY - pointerStartPosRef.current.scrollY);
      const duration = Date.now() - pointerStartPosRef.current.time;
      pointerStartPosRef.current = null;
      if (dx > 6 || dy > 6 || scrollDelta > 2 || duration > 350 || isScrollInteractionBlocked()) {
        isDraggingMediaRef.current = true;
        blockClickUntilRef.current = Date.now() + 450;
        setTimeout(() => {
          isDraggingMediaRef.current = false;
        }, 450);
        return;
      }
    }
    if (isScrollInteractionBlocked()) {
      isDraggingMediaRef.current = true;
      blockClickUntilRef.current = Date.now() + 450;
      return;
    }
    isDraggingMediaRef.current = false;
  };

  const handleMediaPointerCancel = () => {
    pointerStartPosRef.current = null;
    isDraggingMediaRef.current = true;
    blockClickUntilRef.current = Date.now() + 450;
    setTimeout(() => {
      isDraggingMediaRef.current = false;
    }, 450);
  };

  const toggleVideoPlay = () => {
    if (isDraggingMediaRef.current || Date.now() < blockClickUntilRef.current || isScrollInteractionBlocked()) {
      return;
    }
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      safePlay(videoRef.current);
    } else {
      safePause(videoRef.current);
    }
  };

  const toggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isDraggingMediaRef.current || Date.now() < blockClickUntilRef.current || isScrollInteractionBlocked()) {
      return;
    }
    if (!videoRef.current) return;
    videoRef.current.muted = !videoRef.current.muted;
    setIsMuted(videoRef.current.muted);
  };

  // =========================================================================
  // SISTEM BUKA FULL SCREEN DENGAN DETEKSI TAP KETAT
  // Mencegah 100% fullscreen terbuka tidak sengaja saat pengguna sedang scrolling
  // =========================================================================
  const openFullscreen = (startIndex = 0) => {
    if (isDraggingMediaRef.current || Date.now() < blockClickUntilRef.current || isScrollInteractionBlocked()) {
      return;
    }
    if (videoRef.current) {
      if (!videoRef.current.paused) {
        safePause(videoRef.current);
      }
      setFsCurrentTime(videoRef.current.currentTime || 0);
      if (videoRef.current.duration) {
        setFsDuration(videoRef.current.duration);
      }
    }
    const safeIdx = Math.max(0, Math.min(startIndex, Math.max(0, galleryImages.length - 1)));
    setActivePhotoIndex(safeIdx);
    setFsIsMuted(false);
    setFsIsPlaying(true);
    setIsFullscreen(true);
  };

  const handleImageClick = (e: React.MouseEvent) => {
    // Jika terdeteksi geseran jari atau scroll, jangan buka fullscreen
    if (isDraggingMediaRef.current || Date.now() < blockClickUntilRef.current || isScrollInteractionBlocked()) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
  };

  const closeFullscreen = () => {
    if (fullscreenVideoRef.current && videoRef.current) {
      videoRef.current.currentTime = fullscreenVideoRef.current.currentTime;
      safePause(fullscreenVideoRef.current);
    }
    setIsFullscreen(false);
  };

  // Lock body scroll saat fullscreen aktif
  useEffect(() => {
    if (!isFullscreen) {
      document.body.style.overflow = "";
      document.documentElement.style.overflow = "";
      return;
    }
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeFullscreen();
      } else if (!isVideo && galleryImages.length > 1) {
        if (e.key === "ArrowRight") {
          setActivePhotoIndex((prev) => (prev + 1) % galleryImages.length);
        } else if (e.key === "ArrowLeft") {
          setActivePhotoIndex((prev) => (prev - 1 + galleryImages.length) % galleryImages.length);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = "";
      document.documentElement.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isFullscreen, isVideo, galleryImages.length]);

  // Sinkronkan video saat fullscreen terbuka
  useEffect(() => {
    if (isFullscreen && isVideo && fullscreenVideoRef.current && videoRef.current) {
      fullscreenVideoRef.current.currentTime = videoRef.current.currentTime || 0;
      if (fsIsPlaying) {
        safePlay(fullscreenVideoRef.current);
      }
    }
  }, [isFullscreen, isVideo]);

  // Tombol Full Screen: Membuka layar penuh saat ditekan (hanya jika bukan gestur scroll)
  const handleFsBtnClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isDraggingMediaRef.current || Date.now() < blockClickUntilRef.current || isScrollInteractionBlocked()) {
      e.preventDefault();
      return;
    }
    openFullscreen();
  };

  // Format Waktu mm:ss untuk durasi video
  const formatTime = (seconds: number) => {
    if (isNaN(seconds) || seconds < 0) return "00:00";
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  // Render Modal Layar Penuh (Custom Fullscreen Viewer)
  const renderFullscreenModal = () => {
    if (!isFullscreen || typeof document === "undefined") return null;

    const authorDisplayName = author?.name || (author?.username ? `@${author.username.replace(/^@/, '')}` : "Warga Kareba");

    return createPortal(
      <div
        id="karebata-fullscreen-modal"
        className="fixed inset-0 z-[9999] bg-black text-white flex flex-col justify-between overflow-hidden select-none animate-fade-in overscroll-none"
        style={{
          overscrollBehavior: "none",
          WebkitOverflowScrolling: "auto",
          touchAction: "none",
        }}
      >
        {/* Header Layar Penuh: Info Penulis, Lokasi & Waktu Bersih */}
        <header className="w-full max-w-[500px] mx-auto box-border px-3.5 sm:px-4 py-3.5 pt-[max(0.875rem,env(safe-area-inset-top))] bg-gradient-to-b from-black/85 via-black/50 to-transparent flex items-center flex-wrap justify-between gap-2 z-20 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-1 pr-2">
            {/* Ikon Profil Penulis: Selalu Huruf Pertama Nama Pengguna */}
            <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-[#00632B] to-[#0A8742] flex items-center justify-center text-xs font-bold text-white shrink-0 border border-white/20 shadow-xs select-none">
              {(authorDisplayName.replace(/^@/, "").trim()[0] || author?.initials || "K").toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              {/* Baris Atas: Nama Pengguna & Waktu di Sebelah Kanannya */}
              <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5">
                <p className="font-bold text-sm text-white truncate leading-tight">{authorDisplayName}</p>
                {author?.time && (
                  <>
                    <span className="text-white/40 text-xs shrink-0">•</span>
                    <span className="flex items-center gap-1 text-[11px] text-neutral-300 font-normal shrink-0">
                      <Clock className="w-3 h-3 text-neutral-400 shrink-0" />
                      <span>{author.time}</span>
                    </span>
                  </>
                )}
              </div>

              {/* Baris Bawah: Lokasi */}
              {(author?.location || "Kareba'Ta") && (
                <div className="flex items-center gap-1 text-[11px] text-yellow-300 font-medium mt-0.5 truncate">
                  <MapPin className="w-3 h-3 text-yellow-400 shrink-0" />
                  <span className="truncate">{author?.location || "Kareba'Ta"}</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isVideo && galleryImages.length > 1 && (
              <span className="px-2.5 py-1 rounded-full bg-white/15 text-xs font-bold text-white tabular-nums">
                {activePhotoIndex + 1} / {galleryImages.length}
              </span>
            )}
            <button
              type="button"
              onClick={closeFullscreen}
              className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/30 text-white flex items-center justify-center transition active:scale-90 cursor-pointer shrink-0"
              aria-label="Tutup Layar Penuh"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Media Tengah: Gambar atau Video */}
        <div
          className="flex-1 w-full min-h-0 relative flex items-center justify-center overflow-hidden p-2 cursor-pointer"
          onClick={closeFullscreen}
          onTouchStart={(e) => {
            if (!isVideo && galleryImages.length > 1 && e.touches.length === 1) {
              fsTouchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
            }
          }}
          onTouchEnd={(e) => {
            if (!isVideo && galleryImages.length > 1 && fsTouchStartRef.current && e.changedTouches.length > 0) {
              const dx = e.changedTouches[0].clientX - fsTouchStartRef.current.x;
              const dy = e.changedTouches[0].clientY - fsTouchStartRef.current.y;
              fsTouchStartRef.current = null;
              if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
                e.stopPropagation();
                if (dx < 0) {
                  setActivePhotoIndex((prev) => (prev + 1) % galleryImages.length);
                } else {
                  setActivePhotoIndex((prev) => (prev - 1 + galleryImages.length) % galleryImages.length);
                }
              }
            }
          }}
        >
          {isVideo ? (
            <video
              ref={fullscreenVideoRef}
              src={activeVideoSrc || src}
              poster={posterUrl || thumbnail}
              playsInline
              loop
              muted={fsIsMuted}
              className="max-w-full max-h-full object-contain pointer-events-auto fullscreen-video-element"
              onClick={(e) => {
                e.stopPropagation();
                if (!fullscreenVideoRef.current) return;
                if (fullscreenVideoRef.current.paused) {
                  safePlay(fullscreenVideoRef.current);
                  setFsIsPlaying(true);
                } else {
                  safePause(fullscreenVideoRef.current);
                  setFsIsPlaying(false);
                }
              }}
              onTimeUpdate={() => {
                if (fullscreenVideoRef.current) {
                  setFsCurrentTime(fullscreenVideoRef.current.currentTime);
                }
              }}
              onLoadedMetadata={(e) => {
                if (e.currentTarget.duration) {
                  setFsDuration(e.currentTarget.duration);
                }
              }}
            />
          ) : (
            <>
              <img
                src={galleryImages[activePhotoIndex] || primarySrc}
                alt={`${alt} (${activePhotoIndex + 1}/${galleryImages.length})`}
                draggable={false}
                className="max-w-full max-h-full object-contain drop-shadow-md select-none pointer-events-auto"
                onClick={(e) => e.stopPropagation()}
              />

              {galleryImages.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActivePhotoIndex((prev) => (prev - 1 + galleryImages.length) % galleryImages.length);
                    }}
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 hover:bg-black/85 border border-white/15 text-white flex items-center justify-center transition active:scale-90 cursor-pointer z-20"
                    aria-label="Foto sebelumnya"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActivePhotoIndex((prev) => (prev + 1) % galleryImages.length);
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 hover:bg-black/85 border border-white/15 text-white flex items-center justify-center transition active:scale-90 cursor-pointer z-20"
                    aria-label="Foto berikutnya"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </>
          )}
        </div>

        {/* Strip Navigasi Foto Bawah (Khusus Multi-Foto > 1) */}
        {!isVideo && galleryImages.length > 1 && (
          <footer
            className="w-full max-w-[500px] mx-auto box-border px-3.5 py-3 pb-[max(1rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-black/90 via-black/60 to-transparent z-20 shrink-0 flex flex-col items-center gap-2.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-center gap-2 overflow-x-auto max-w-full py-0.5">
              {galleryImages.map((imgUrl, idx) => (
                <button
                  key={`${imgUrl}-${idx}`}
                  type="button"
                  onClick={() => setActivePhotoIndex(idx)}
                  className={`w-11 h-11 rounded-lg overflow-hidden shrink-0 border-2 transition cursor-pointer ${
                    idx === activePhotoIndex
                      ? "border-emerald-400 scale-105 shadow-md"
                      : "border-white/20 opacity-55 hover:opacity-90"
                  }`}
                  aria-label={`Lihat foto ${idx + 1}`}
                >
                  <img
                    src={imgUrl}
                    alt={`Miniatur ${idx + 1}`}
                    draggable={false}
                    className="w-full h-full object-cover pointer-events-none"
                  />
                </button>
              ))}
            </div>
          </footer>
        )}

        {/* Kontrol Bawah Video (Hanya tampil jika video) */}
        {isVideo && (
          <footer className="w-full max-w-[500px] mx-auto box-border p-3.5 sm:p-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-black/90 via-black/60 to-transparent z-20 shrink-0">
            <div className="flex items-center flex-wrap gap-2 sm:gap-3 bg-black/60 backdrop-blur-md px-3 sm:px-4 py-2.5 rounded-2xl border border-white/10">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (!fullscreenVideoRef.current) return;
                  if (fullscreenVideoRef.current.paused) {
                    safePlay(fullscreenVideoRef.current);
                    setFsIsPlaying(true);
                  } else {
                    safePause(fullscreenVideoRef.current);
                    setFsIsPlaying(false);
                  }
                }}
                className="text-white hover:text-emerald-400 transition cursor-pointer p-1 shrink-0"
                aria-label={fsIsPlaying ? "Jeda" : "Putar"}
              >
                {fsIsPlaying ? <Pause className="w-5 h-5 fill-white" /> : <Play className="w-5 h-5 fill-white" />}
              </button>

              <div className="flex-1 min-w-[120px] flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={fsDuration || 100}
                  value={fsCurrentTime}
                  step={0.1}
                  onChange={(e) => {
                    const newTime = parseFloat(e.target.value);
                    setFsCurrentTime(newTime);
                    if (fullscreenVideoRef.current) {
                      fullscreenVideoRef.current.currentTime = newTime;
                    }
                  }}
                  className="flex-1 min-w-0 accent-emerald-500 h-1 bg-white/30 rounded-lg appearance-none cursor-pointer"
                />
                <span className="text-[10px] text-neutral-300 font-mono shrink-0">
                  {formatTime(fsCurrentTime)} / {formatTime(fsDuration)}
                </span>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (!fullscreenVideoRef.current) return;
                  const newMute = !fullscreenVideoRef.current.muted;
                  fullscreenVideoRef.current.muted = newMute;
                  setFsIsMuted(newMute);
                }}
                className="text-white hover:text-emerald-400 transition cursor-pointer p-1 shrink-0"
                aria-label={fsIsMuted ? "Aktifkan Suara" : "Bisukan"}
              >
                {fsIsMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
              </button>
            </div>
          </footer>
        )}
      </div>,
      document.body
    );
  };

  // =========================================================================
  // 1. KONTEN VIDEO INLINE (Langsung Tampil Instan Seperti Alur FB)
  // =========================================================================
  if (isVideo) {
    return (
      <>
        <div
          className={`w-full relative overflow-hidden bg-neutral-100 flex items-center justify-center select-none feed-media-wrapper ${className}`}
          style={{
            width: "100%",
            minWidth: "100%",
            aspectRatio: orientation === "vertical" ? "4/5" : (mediaAspectRatio ? `${mediaAspectRatio}` : "16/9"),
            touchAction: "pan-y",
          }}
          onClick={toggleVideoPlay}
          onPointerDown={handleMediaPointerDown}
          onPointerMove={handleMediaPointerMove}
          onPointerUp={handleMediaPointerUp}
          onPointerCancel={handleMediaPointerCancel}
        >
          <video
            ref={videoRef}
            src={activeVideoSrc || src}
            poster={posterUrl || thumbnail}
            preload="auto"
            className="w-full h-full object-cover object-center cursor-pointer block pointer-events-none"
            style={{ width: "100%", height: "100%", touchAction: "pan-y" }}
            playsInline
            loop
            muted={isMuted}
            onLoadedMetadata={handleVideoMetadata}
            onLoadedData={() => {
              setIsBuffering(false);
            }}
            onError={() => {
              setIsBuffering(false);
              setHasVideoError(true);
            }}
            onWaiting={() => setIsBuffering(true)}
            onPlaying={() => {
              setIsBuffering(false);
              setHasVideoError(false);
              setIsPlaying(true);
            }}
            onCanPlay={() => {
              setIsBuffering(false);
              setHasVideoError(false);
            }}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
          />

          {/* Tampilan pesan bila koneksi terputus atau video gagal dimuat (Bukan layar hitam mati & Tanpa icon bawaan browser) */}
          {(hasVideoError || isOffline) && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center z-20 overflow-hidden">
              {/* Gambar sampul/poster tetap tampil di latar belakang dengan efek redup elegan */}
              {(posterUrl || thumbnail) ? (
                <img
                  src={posterUrl || thumbnail}
                  alt="Sampul video"
                  className="absolute inset-0 w-full h-full object-cover blur-[2px] opacity-35 scale-105 pointer-events-none select-none"
                />
              ) : (
                <div className="absolute inset-0 bg-neutral-950 pointer-events-none" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/70 to-black/85 pointer-events-none" />

              {/* Kartu Pesan Elegan Khas Aplikasi Besar */}
              <div className="relative z-10 flex flex-col items-center max-w-[300px] px-3 animate-fade-in pointer-events-auto">
                <div className="w-[clamp(44px,11vw,52px)] h-[clamp(44px,11vw,52px)] rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center mb-2.5 border border-white/15 shadow-lg text-amber-400">
                  <WifiOff className="w-[clamp(22px,5.5vw,26px)] h-[clamp(22px,5.5vw,26px)] text-amber-400" />
                </div>
                <p className="text-[clamp(14px,3.8vw,16px)] font-bold text-white tracking-wide">
                  {isOffline ? "Jaringan Internet Terputus" : "Video Belum Dapat Dimuat"}
                </p>
                <p className="text-[clamp(12px,3.3vw,13.5px)] text-neutral-300 mt-1 leading-relaxed">
                  {isOffline
                    ? "Periksa koneksi seluler atau Wi-Fi Anda untuk memutar kabar ini."
                    : "Koneksi sedang lambat atau berkas video sedang disiapkan."}
                </p>

                {/* Tombol Coba Lagi / Refresh yang berfungsi nyata */}
                <button
                  type="button"
                  onClick={handleRetryVideo}
                  className="mt-3.5 px-5 py-2.5 min-h-[44px] bg-emerald-700 hover:bg-emerald-600 active:scale-95 text-white text-[clamp(13px,3.5vw,14.5px)] font-bold rounded-xl flex items-center gap-2 border border-emerald-500/40 shadow-md transition cursor-pointer"
                >
                  <RefreshCw className="w-[clamp(15px,4vw,17px)] h-[clamp(15px,4vw,17px)]" />
                  <span>Coba Putar Lagi</span>
                </button>
              </div>
            </div>
          )}

          {/* Indikator Loading Tajeng cina HANYA jika pengguna sedang memutar dan jaringan lambat (buffering) */}
          {isBuffering && isPlaying && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/40 backdrop-blur-2xs z-20 pointer-events-none">
              <div className="flex flex-col items-center gap-2 bg-black/60 px-4 py-2.5 rounded-2xl border border-white/15 shadow-lg">
                <Loader2 className="w-6 h-6 text-amber-400 animate-spin" />
                <span className="text-white text-xs font-semibold tracking-wide flex items-center gap-1">
                  Tajeng cina...
                </span>
              </div>
            </div>
          )}

          {/* Kontrol Play/Pause Overlay di tengah */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            {!isPlaying && !isBuffering && (
              <div className="w-14 h-14 rounded-full bg-black/60 backdrop-blur-2xs flex items-center justify-center text-white shadow-xl pointer-events-auto cursor-pointer transition transform hover:scale-110 active:scale-95 border border-white/20">
                <Play className="w-7 h-7 fill-white translate-x-0.5" />
              </div>
            )}
          </div>

          {/* Tombol Audio Mute / Unmute Inline di Bawah Kanan */}
          <button
            type="button"
            onClick={toggleMute}
            className="absolute bottom-3 right-3 p-2 rounded-full bg-black/60 hover:bg-black/80 text-white backdrop-blur-xs transition z-10 cursor-pointer shadow-md pointer-events-auto"
            aria-label={isMuted ? "Aktifkan suara" : "Bisukan"}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          {/* Tombol Pa'bere di Bawah Sudut Kiri Media */}
          {showGiftButton && onOpenGift && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenGift();
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
              className="absolute bottom-3 left-3 px-3 py-1.5 rounded-full bg-black/60 hover:bg-black/80 text-white backdrop-blur-xs transition z-10 cursor-pointer shadow-md pointer-events-auto flex items-center gap-1.5 text-xs font-semibold active:scale-95"
              aria-label="Pa'bere"
            >
              <Gift className="w-3.5 h-3.5 text-white shrink-0" />
              <span>Pa'bere</span>
            </button>
          )}

          {/* Tombol Icon Layar Penuh di Atas Kiri */}
          <button
            id="open-video-fullscreen-btn"
            type="button"
            onClick={handleFsBtnClick}
            className="absolute top-3 left-3 p-2 rounded-full bg-black/60 hover:bg-black/80 text-white backdrop-blur-xs transition shadow-md z-10 active:scale-95 flex items-center justify-center cursor-pointer pointer-events-auto"
            aria-label="Layar Penuh"
          >
            <Maximize2 className="w-4 h-4 text-white" />
          </button>
        </div>

        {/* Modal Fullscreen */}
        {renderFullscreenModal()}
      </>
    );
  }

  // =========================================================================
  // 2. KONTEN MULTI-FOTO ALA FACEBOOK (2 - 5 FOTO KOLASE RAPI)
  // =========================================================================
  if (galleryImages.length > 1) {
    const count = galleryImages.length;
    const renderTile = (imgUrl: string, idx: number, extraClass = "", extraOverlay?: React.ReactNode) => (
      <div
        key={`${imgUrl}-${idx}`}
        role="button"
        tabIndex={0}
        onPointerDown={handleMediaPointerDown}
        onPointerMove={handleMediaPointerMove}
        onPointerUp={handleMediaPointerUp}
        onPointerCancel={handleMediaPointerCancel}
        onClick={(e) => {
          if (
            isDraggingMediaRef.current ||
            Date.now() < blockClickUntilRef.current ||
            isScrollInteractionBlocked()
          ) {
            e.preventDefault();
            e.stopPropagation();
            return;
          }
          openFullscreen(idx);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openFullscreen(idx);
          }
        }}
        className={`relative overflow-hidden bg-neutral-100 cursor-pointer select-none group ${extraClass}`}
        style={{ touchAction: "pan-y" }}
      >
        <img
          src={imgUrl}
          alt={`${alt} (${idx + 1}/${count})`}
          loading="eager"
          decoding="async"
          draggable={false}
          onContextMenu={(e) => e.preventDefault()}
          onLoad={() => markMediaCached(imgUrl)}
          className="w-full h-full object-cover object-center block select-none pointer-events-none transition-transform duration-200 group-hover:scale-[1.02]"
          style={{ WebkitTouchCallout: "none", touchAction: "pan-y" }}
        />
        {extraOverlay}
      </div>
    );

    return (
      <>
        <div
          className={`w-full relative overflow-hidden bg-white select-none feed-media-wrapper ${className}`}
          style={{ width: "100%", minWidth: "100%", touchAction: "pan-y" }}
        >
          {count === 2 && (
            <div className="grid grid-cols-2 gap-[2px] w-full h-[260px] sm:h-[300px] bg-white">
              {galleryImages.slice(0, 2).map((imgUrl, idx) => renderTile(imgUrl, idx))}
            </div>
          )}

          {count === 3 && (
            <div className="grid grid-cols-2 grid-rows-2 gap-[2px] w-full h-[300px] sm:h-[340px] bg-white">
              {renderTile(galleryImages[0], 0, "row-span-2")}
              {renderTile(galleryImages[1], 1)}
              {renderTile(galleryImages[2], 2)}
            </div>
          )}

          {count === 4 && (
            <div className="grid grid-cols-2 grid-rows-2 gap-[2px] w-full h-[320px] sm:h-[360px] bg-white">
              {galleryImages.slice(0, 4).map((imgUrl, idx) => renderTile(imgUrl, idx))}
            </div>
          )}

          {count >= 5 && (
            <div className="flex flex-col gap-[2px] w-full h-[320px] sm:h-[360px] bg-white">
              <div className="grid grid-cols-2 gap-[2px] flex-1 min-h-0">
                {renderTile(galleryImages[0], 0)}
                {renderTile(galleryImages[1], 1)}
              </div>
              <div className="grid grid-cols-3 gap-[2px] flex-1 min-h-0">
                {renderTile(galleryImages[2], 2)}
                {renderTile(galleryImages[3], 3)}
                {renderTile(
                  galleryImages[4],
                  4,
                  "",
                  count > 5 ? (
                    <div className="absolute inset-0 bg-black/60 flex items-center justify-center text-white font-extrabold text-xl">
                      +{count - 5}
                    </div>
                  ) : undefined
                )}
              </div>
            </div>
          )}

          {/* Badge Jumlah Foto di Sudut Kanan Atas */}
          <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-xs text-white text-[11px] font-bold flex items-center gap-1 shadow-md z-10 pointer-events-none">
            <Images className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>{count} Foto</span>
          </div>

          {/* Tombol Pa'bere di Bawah Sudut Kiri Media */}
          {showGiftButton && onOpenGift && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenGift();
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
              className="absolute bottom-3 left-3 px-3 py-1.5 rounded-full bg-black/60 hover:bg-black/80 text-white backdrop-blur-xs transition z-10 cursor-pointer shadow-md pointer-events-auto flex items-center gap-1.5 text-xs font-semibold active:scale-95"
              aria-label="Pa'bere"
            >
              <Gift className="w-3.5 h-3.5 text-white shrink-0" />
              <span>Pa'bere</span>
            </button>
          )}
        </div>

        {/* Modal Fullscreen Swipeable */}
        {renderFullscreenModal()}
      </>
    );
  }

  // =========================================================================
  // 3. KONTEN FOTO TUNGGAL INLINE (Langsung Tampil Instan Seperti Alur FB)
  // =========================================================================
  return (
    <>
      <div
        className={`w-full relative overflow-hidden bg-neutral-100 flex items-center justify-center select-none feed-media-wrapper ${className}`}
        style={{
          width: "100%",
          minWidth: "100%",
          aspectRatio: orientation === "vertical" ? "4/5" : (mediaAspectRatio ? `${mediaAspectRatio}` : "16/9"),
          touchAction: "pan-y",
        }}
        onPointerDown={handleMediaPointerDown}
        onPointerMove={handleMediaPointerMove}
        onPointerUp={handleMediaPointerUp}
        onPointerCancel={handleMediaPointerCancel}
        onClick={(e) => {
          if (
            isDraggingMediaRef.current ||
            Date.now() < blockClickUntilRef.current ||
            isScrollInteractionBlocked()
          ) {
            e.preventDefault();
            e.stopPropagation();
            return;
          }
          openFullscreen(0);
        }}
      >
        <img
          src={primarySrc}
          alt={alt}
          loading="eager"
          decoding="async"
          fetchPriority="high"
          draggable={false}
          onContextMenu={(e) => e.preventDefault()}
          onLoad={handleImageLoad}
          className="w-full h-full object-cover object-center block select-none pointer-events-none"
          style={{ width: "100%", height: "100%", WebkitTouchCallout: "none", touchAction: "pan-y" }}
        />

        {/* Tombol Pa'bere di Bawah Sudut Kiri Media */}
        {showGiftButton && onOpenGift && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenGift();
            }}
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            className="absolute bottom-3 left-3 px-3 py-1.5 rounded-full bg-black/60 hover:bg-black/80 text-white backdrop-blur-xs transition z-10 cursor-pointer shadow-md pointer-events-auto flex items-center gap-1.5 text-xs font-semibold active:scale-95"
            aria-label="Pa'bere"
          >
            <Gift className="w-3.5 h-3.5 text-white shrink-0" />
            <span>Pa'bere</span>
          </button>
        )}

        {/* Tombol Icon Layar Penuh di Atas Kiri */}
        <button
          id="open-photo-fullscreen-btn"
          type="button"
          onClick={handleFsBtnClick}
          className="absolute top-3 left-3 p-2 rounded-full bg-black/60 hover:bg-black/80 text-white backdrop-blur-xs transition shadow-md z-10 active:scale-95 flex items-center justify-center cursor-pointer pointer-events-auto"
          aria-label="Layar Penuh"
        >
          <Maximize2 className="w-4 h-4 text-white" />
        </button>
      </div>

      {/* Modal Fullscreen */}
      {renderFullscreenModal()}
    </>
  );
};
