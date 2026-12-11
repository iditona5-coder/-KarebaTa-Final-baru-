import { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback, Fragment, Suspense, lazy } from "react";
import {
  Heart,
  MessageCircle,
  MessageSquare,
  Share2,
  Send,
  MapPin,
  Camera as CameraIcon,
  Image as ImageIcon,
  CheckCircle2,
  XCircle,
  Check,
  Bookmark,
  X,
  Trash2,
  Search,
  Flag,
  ChevronRight,
  ChevronUp,
  PenLine,
  Video,
  Play,
  ArrowLeft,
  LogIn,
  LogOut,
  User as UserIcon,
  Newspaper,
  SlidersHorizontal,
  HelpCircle,
  Megaphone,
  AlertTriangle,
  ShieldCheck,
  MoreHorizontal,
  Link2,
  Clock,
  Plus,
  Edit3,
  Gift,
  Mail,
  RefreshCw,
  Copy,
  ClipboardPaste,
} from "lucide-react";
import { PostDetailModal } from "./components/PostDetailModal";
import { RewardGiftModal } from "./components/RewardGiftModal";
import { WalletSettingsModal } from "./components/WalletSettingsModal";
import { FeedMedia } from "./components/FeedMedia";
import { FeedItem, PostItem, CommentItem, ReportItem, HelpSettings, DEFAULT_HELP_SETTINGS, SponsorAd, AdSettings, DEFAULT_AD_SETTINGS, ReactionType, AdminAppConfig, DEFAULT_ADMIN_APP_CONFIG } from "./types";
import { KarebaTaLogo, KarebaPinIcon } from "./components/KarebaTaLogo";
import { SearchModal, SearchFilterCategory } from "./components/SearchModal";
import { CommentActions } from "./components/CommentActions";
import { ShareBar } from "./components/ShareBar";
import { HelpContactModal } from "./components/HelpContactModal";
import { SponsorAdCard } from "./components/SponsorAdCard";
import { SponsorPopupModal } from "./components/SponsorPopupModal";
import { ReactionButton } from "./components/ReactionButton";
import { ReactionBadge } from "./components/ReactionBadge";
import { ProfileReactionStatsButton } from "./components/ProfileReactionStatsButton";
import { ExpandablePostText } from "./components/ExpandablePostText";
import { KAREBATA_APP_URL, SHOW_POST_SHARE_BUTTON, buildPostShareUrl, extractSharedPostIdFromUrl, copyTextToClipboard, readTextFromClipboard } from "./utils/clipboard";
import { isScrollInteractionBlocked } from "./utils/scrollGuard";
import {
  extractVideoThumbnail,
  getVideoDuration,
  formatDuration,
  MAX_VIDEO_DURATION_SECONDS,
  MAX_VIDEO_FILE_SIZE_MB,
  MAX_VIDEO_FILE_SIZE_BYTES,
} from "./utils/thumbnail";
import { compressImageFile } from "./utils/compressor";
import { uploadToImageKit, deleteFromImageKit } from "./services/imagekit";
import { checkContentModeration } from "./utils/contentModeration";
import {
  savePostToFirestore,
  listenToFirestorePosts,
  fetchLatestFirestorePosts,
  fetchPostByIdFromFirestore,
  deletePostFromFirestore,
  updatePostInFirestore,
  updatePostTextInFirestore,
  togglePostLikeInFirestore,
  incrementPostViewInFirestore,
  incrementPostShareInFirestore,
  togglePostSaveInFirestore,
  addCommentToFirestore,
  updatePostCommentsInFirestore,
  toggleCommentLikeInFirestore,
  deleteCommentFromFirestore,
  approvePostInFirestore,
  addBulletinToFirestore,
  listenToFirestoreBulletins,
  submitReportToFirestore,
  subscribeToAuth,
  loginWithGoogle,
  logoutUser,
  saveUserProfile,
  getUserProfile,
  checkRegisteredUser,
  saveRegisteredUserProfile,
  listenToHelpSettings,
  listenToAdminAppConfig,
  listenToBannedUsers,
  checkIfUserBanned,
  BannedUser,
  listenToAdSettings,
  saveUserWalletToFirestore,
  getUserWalletFromFirestore,
  auth,
  getSavedCachedAuthUser,
  saveCachedAuthUser,
  clearCachedAuthUser,
  User,
  isUserAdmin,
  PRIMARY_ADMIN_EMAIL
} from "./services/firebase";
import { RunningTextBar, BulletinItem } from "./components/RunningTextBar";
import { CardCarousel } from "./components/CardCarousel";
import type { AdminMenuKey } from "./components/AdminDashboard";
const AdminDashboard = lazy(() =>
  import("./components/AdminDashboard").then((m) => ({ default: m.AdminDashboard }))
);
import { preloadFeedMedia } from "./utils/mediaPreloader";
import { LoginModal, LoginActionContext } from "./components/LoginModal";
const LoginPage = lazy(() =>
  import("./components/LoginPage").then((m) => ({ default: m.LoginPage }))
);
const SetupUsernamePage = lazy(() =>
  import("./components/SetupUsernamePage").then((m) => ({ default: m.SetupUsernamePage }))
);
import { SplashScreen } from "./components/SplashScreen";
import { PWAInstallBanner } from "./components/PWAInstallBanner";

export default function KarebaFeedFinal() {
  const [showSplash, setShowSplash] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    try {
      return auth.currentUser || getSavedCachedAuthUser();
    } catch {
      return null;
    }
  });
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isMediaChoiceModalOpen, setIsMediaChoiceModalOpen] = useState(false);
  const [pendingUploadAction, setPendingUploadAction] = useState<LoginActionContext>(null);
  const [loginRedirectMessage, setLoginRedirectMessage] = useState<string | null>(null);
  const isHandlingLoginRef = useRef(false);

  const [userName, setUserName] = useState<string>(() => {
    try {
      if (typeof window !== "undefined") {
        const activeEmail = (localStorage.getItem("karebata_active_email") || "").toLowerCase();
        const activeUid = localStorage.getItem("karebata_active_uid");
        if (activeEmail) {
          const cached = localStorage.getItem(`karebata_registered_${activeEmail}`);
          if (cached && cached.trim() && cached !== "warga_kareba") return cached.trim().slice(0, 13);
        }
        if (activeUid) {
          const cached =
            localStorage.getItem(`karebata_custom_username_${activeUid}`) ||
            localStorage.getItem(`karebata_registered_user_${activeUid}`);
          if (cached && cached.trim() && cached !== "warga_kareba") return cached.trim().slice(0, 13);
        }
        if (localStorage.getItem("karebata_is_logged_in") === "true") {
          const fallback =
            localStorage.getItem("karebata_username") ||
            localStorage.getItem("karebata_last_registered_username");
          if (fallback && fallback.trim() && fallback !== "warga_kareba") {
            return fallback.trim().slice(0, 13);
          }
        }
      }
    } catch {}
    return "";
  });
  const cachedActiveEmail =
    typeof window !== "undefined" ? localStorage.getItem("karebata_active_email") || "" : "";
  const userEmail = currentUser?.email || cachedActiveEmail || "";
  const isCurrentUserAdmin = isUserAdmin(userEmail);
  // Nama pengguna selalu bersumber dari ketikan user (maks 13 huruf), BUKAN alamat email
  const userDisplayName = userName;
  const initial = (userName.replace(/^@/, "").trim()[0] || currentUser?.displayName?.replace(/^@/, "").trim()[0] || "W").toUpperCase();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const photoGalleryInputRef = useRef<HTMLInputElement | null>(null);
  const addMorePhotosInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const thumbnailInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const currentUserRef = useRef<User | null>(currentUser);
  currentUserRef.current = currentUser;
  const userNameRef = useRef<string>(userName);
  userNameRef.current = userName;

  const MAX_PHOTOS_PER_POST = 5;
  const [selectedImages, setSelectedImages] = useState<string[]>([]);
  const selectedImage = selectedImages[0] || null;
  const setSelectedImage = (val: string | null) => setSelectedImages(val ? [val] : []);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedThumbnail, setSelectedThumbnail] = useState<string | null>(null);
  const [isExtractingThumbnail, setIsExtractingThumbnail] = useState(false);
  const [selectedMediaType, setSelectedMediaType] = useState<"image" | "video">("image");
  const [selectedVideoDuration, setSelectedVideoDuration] = useState<number | null>(null);
  const [videoDurationAlert, setVideoDurationAlert] = useState<{
    isOpen: boolean;
    reason: "duration" | "size";
    duration?: number;
    fileSizeBytes?: number;
  } | null>(null);
  const [description, setDescription] = useState("");

  // State Pengaturan Aplikasi dari Admin (Konfigurasi Hadiah Pa'bere & Syarat Like)
  const [appConfig, setAppConfig] = useState<AdminAppConfig>(() => {
    try {
      const cached = localStorage.getItem("karebata_admin_app_config");
      if (cached) return { ...DEFAULT_ADMIN_APP_CONFIG, ...JSON.parse(cached) };
    } catch {}
    return DEFAULT_ADMIN_APP_CONFIG;
  });
  const giftMinLikes = typeof appConfig.giftMinLikes === "number" ? appConfig.giftMinLikes : 500;

  // State untuk Fitur Hadiah Apresiasi (DANA) saat postingan memenuhi syarat Suka
  const [activeGiftPost, setActiveGiftPost] = useState<FeedItem | null>(null);
  const [isWalletSettingsOpen, setIsWalletSettingsOpen] = useState(false);
  const [myPayoutMethod, setMyPayoutMethod] = useState<"bank" | "dana" | "qris">(() => {
    try {
      return (localStorage.getItem("karebata_my_payout_method") as any) || "bank";
    } catch {
      return "bank";
    }
  });
  const [myBankName, setMyBankName] = useState<string>(() => {
    try {
      return localStorage.getItem("karebata_my_bank_name") || "Bank BRI (Bank Rakyat Indonesia)";
    } catch {
      return "Bank BRI (Bank Rakyat Indonesia)";
    }
  });
  const [myBankAccountNumber, setMyBankAccountNumber] = useState<string>(() => {
    try {
      return localStorage.getItem("karebata_my_bank_account_number") || "";
    } catch {
      return "";
    }
  });
  const [myBankAccountName, setMyBankAccountName] = useState<string>(() => {
    try {
      return localStorage.getItem("karebata_my_bank_account_name") || "";
    } catch {
      return "";
    }
  });
  const [myDanaNumber, setMyDanaNumber] = useState<string>(() => {
    try {
      return localStorage.getItem("karebata_my_dana_number") || "";
    } catch {
      return "";
    }
  });
  const [myDanaName, setMyDanaName] = useState<string>(() => {
    try {
      return localStorage.getItem("karebata_my_dana_name") || "";
    } catch {
      return "";
    }
  });
  const [myQrisUrl, setMyQrisUrl] = useState<string>(() => {
    try {
      return localStorage.getItem("karebata_my_qris_url") || "";
    } catch {
      return "";
    }
  });
  const [selectedLocation, setSelectedLocation] = useState("");
  const [uploadingCount, setUploadingCount] = useState(0);

  // State untuk Papan Unggah Teks Kabar Warga (maks. 3000 huruf)
  const [isTextPostModalOpen, setIsTextPostModalOpen] = useState(false);
  const [textPostContent, setTextPostContent] = useState("");
  const [textPostLocation, setTextPostLocation] = useState("");
  const [isPublishingTextPost, setIsPublishingTextPost] = useState(false);

  // Status suka (Like) tersimpan di perangkat agar tidak berkedip / hilang saat Firestore menyinkronkan
  const [likedPostIds, setLikedPostIds] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem("karebata_liked_posts");
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  // Postingan yang disembunyikan oleh pengguna (misal konten yang baru saja dilaporkan karena vulgar)
  const [hiddenPostIds, setHiddenPostIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem("karebata_hidden_posts");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const likedPostIdsRef = useRef(likedPostIds);
  useEffect(() => {
    likedPostIdsRef.current = likedPostIds;
    try {
      localStorage.setItem("karebata_liked_posts", JSON.stringify(likedPostIds));
    } catch (e) {
      console.warn("Gagal menyimpan liked posts:", e);
    }
  }, [likedPostIds]);

  // Reaksi emoji warga (❤️, 😆, 🥲, 😱, 😡) tersimpan di perangkat lokal
  const [userReactions, setUserReactions] = useState<Record<string, ReactionType>>(() => {
    try {
      const stored = localStorage.getItem("karebata_user_reactions");
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  });

  const userReactionsRef = useRef(userReactions);
  useEffect(() => {
    userReactionsRef.current = userReactions;
    try {
      localStorage.setItem("karebata_user_reactions", JSON.stringify(userReactions));
    } catch (e) {
      console.warn("Gagal menyimpan user reactions:", e);
    }
  }, [userReactions]);

  // Reaksi emoji warga pada komentar (❤️, 😆, 🥲, 😱, 😡) tersimpan di perangkat lokal
  const [commentUserReactions, setCommentUserReactions] = useState<Record<string, ReactionType>>(() => {
    try {
      const stored = localStorage.getItem("karebata_comment_user_reactions");
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("karebata_comment_user_reactions", JSON.stringify(commentUserReactions));
    } catch (e) {
      console.warn("Gagal menyimpan comment user reactions:", e);
    }
  }, [commentUserReactions]);

  // Papan Teks Berjalan (Kabar Kilat & Warta Terkini + Info Iklan)
  const [bulletins, setBulletins] = useState<BulletinItem[]>([
    {
      id: "b-promo-1",
      category: "PASANG IKLAN",
      text: "Promosikan Usaha & UMKM Anda di Kareba'Ta! Tarif mulai Rp 25.000 (3 hari) & Rp 50.000 / minggu tayang terus-menerus tanpa batas. Klik untuk chat WhatsApp Admin!",
      location: "Layanan Iklan",
      time: "Aktif",
    },
    {
      id: "b-promo-2",
      category: "IKLAN VIDEO",
      text: "Tersedia slot Iklan Video & Pop-up tampil di layar utama warga langsung terhubung ke WhatsApp jualan Anda! Hubungi WA Admin: 085351037179.",
      location: "Slot Terbatas",
      time: "Aktif",
    },
    {
      id: "b-1",
      category: "LALU LINTAS",
      text: "Arus lalu lintas pesisir dan jalur protokol terpantau lancar dan nyaman dilalui sore ini.",
      location: "Kawasan Pesisir",
      time: "Terkini",
    },
    {
      id: "b-promo-3",
      category: "PROMO UMKM",
      text: "Mau produk atau jasa Anda laris dilihat ribuan warga sekitar setiap hari? Pasang iklan sekarang juga di Kareba'Ta!",
      location: "Kemitraan Usaha",
      time: "Terkini",
    },
    {
      id: "b-3",
      category: "PRAKIRAAN CUACA",
      text: "BMKG Wilayah: Suhu 26°C - 31°C, hembusan angin sepoi-sepoi dan potensi gerimis ringan di lereng perbukitan.",
      location: "Kawasan Sekitar",
      time: "30 mnt lalu",
    },
  ]);

  // Modals state
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [helpSettings, setHelpSettings] = useState<HelpSettings>(DEFAULT_HELP_SETTINGS);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchCategory, setSearchCategory] = useState<SearchFilterCategory>("all");
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [activeDetailPost, setActiveDetailPost] = useState<PostItem | null>(null);
  const [isSharedDetailOpen, setIsSharedDetailOpen] = useState(false);
  const [pendingSharedPostId, setPendingSharedPostId] = useState<string | null>(() =>
    extractSharedPostIdFromUrl()
  );
  const attemptedSharedFetchRef = useRef<Set<string>>(new Set());
  const [highlightedPostId, setHighlightedPostId] = useState<string | null>(null);
  const [highlightSource, setHighlightSource] = useState<"card" | "search" | "new_upload" | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const uploadSuccessTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const helpTapRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const [uploadStatus, setUploadStatus] = useState<"idle" | "uploading" | "success">("idle");
  const [uploadingItem, setUploadingItem] = useState<{
    title: string;
    thumbnail?: string;
    mediaType?: "image" | "video";
  } | null>(null);
  const [lastUploadedPost, setLastUploadedPost] = useState<{
    id: string;
    title: string;
    img?: string;
    thumbnail?: string;
    mediaType?: "image" | "video";
    approvalStatus?: "approved" | "pending" | "rejected";
  } | null>(null);
  const [postToDelete, setPostToDelete] = useState<{ id: string; title?: string; img?: string } | null>(null);
  const [commentToDelete, setCommentToDelete] = useState<{
    id: string;
    text?: string;
    user?: string;
    isOtherUser?: boolean;
  } | null>(null);
  const [editingPost, setEditingPost] = useState<{
    id: string;
    text: string;
    location: string;
    img?: string;
    thumbnail?: string;
    mediaType?: "image" | "video";
    fileId?: string;
    thumbFileId?: string;
  } | null>(null);
  const [editingPostText, setEditingPostText] = useState("");
  const [editingPostLocation, setEditingPostLocation] = useState("");
  const [editingPostMediaUrl, setEditingPostMediaUrl] = useState<string | null>(null);
  const [editingPostMediaFile, setEditingPostMediaFile] = useState<File | null>(null);
  const [editingPostMediaType, setEditingPostMediaType] = useState<"image" | "video">("image");
  const [editingPostThumbnail, setEditingPostThumbnail] = useState<string | null>(null);
  const [editingPostMediaChanged, setEditingPostMediaChanged] = useState(false);
  const [isProcessingEditMedia, setIsProcessingEditMedia] = useState(false);
  const editMediaInputRef = useRef<HTMLInputElement | null>(null);
  const [isSavingPostEdit, setIsSavingPostEdit] = useState(false);
  const [reportPostData, setReportPostData] = useState<{ id: string; user: string; text?: string } | null>(null);
  const [reportReason, setReportReason] = useState<string>("");
  const [reportDetails, setReportDetails] = useState<string>("");
  const [reportSuccessInfo, setReportSuccessInfo] = useState<{ targetUser: string; postId: string } | null>(null);
  const [activeMenuPostId, setActiveMenuPostId] = useState<string | null>(null);
  // Deteksi rute Dashboard Admin terpisah (/admin atau #/admin atau #admin)
  const isDedicatedAdminRoute = () => {
    if (typeof window === "undefined") return false;
    const path = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    return path === "/admin" || path.startsWith("/admin/") || hash === "#admin" || hash === "#/admin";
  };

  const [viewMode, setViewMode] = useState<"login" | "set_name" | "feed" | "admin">(() => {
    if (isDedicatedAdminRoute()) return "admin";
    if (typeof window !== "undefined" && window.location.hash === "#login") {
      const hasSavedSession = Boolean(auth.currentUser || getSavedCachedAuthUser());
      if (!hasSavedSession) return "login";
    }
    return "feed";
  });

  // Pantau perpindahan rute URL (/admin, #/admin, #feed, #login)
  useEffect(() => {
    const handleRouteChange = () => {
      if (isDedicatedAdminRoute()) {
        setViewMode("admin");
        return;
      }
      try {
        sessionStorage.removeItem("karebata_admin_pin_verified");
        sessionStorage.removeItem("karebata_admin_passcode_verified");
      } catch {}
      if (window.location.hash === "#feed") {
        const isLoggedIn = typeof window !== "undefined" && localStorage.getItem("karebata_is_logged_in") === "true";
        const activeEmail = typeof window !== "undefined" ? (localStorage.getItem("karebata_active_email") || "").toLowerCase() : "";
        const activeUid = typeof window !== "undefined" ? localStorage.getItem("karebata_active_uid") : null;
        const existingName =
          (activeEmail ? localStorage.getItem(`karebata_registered_${activeEmail}`) : null) ||
          (activeUid ? localStorage.getItem(`karebata_custom_username_${activeUid}`) : null) ||
          (activeUid ? localStorage.getItem(`karebata_registered_user_${activeUid}`) : null) ||
          (isLoggedIn ? localStorage.getItem("karebata_username") : null) ||
          (currentUser ? userName : null);

        if ((currentUser || isLoggedIn) && !existingName) {
          setViewMode("set_name");
        } else {
          if (!userName && existingName && existingName !== "warga_kareba") {
            setUserName(existingName.slice(0, 13));
          }
          setViewMode("feed");
        }
      } else if (window.location.hash === "#login") {
        const hasSession = Boolean(currentUserRef.current || auth.currentUser || getSavedCachedAuthUser());
        if (hasSession && (userNameRef.current || localStorage.getItem("karebata_username"))) {
          setViewMode("feed");
        } else {
          setViewMode("login");
        }
      } else {
        const nextSharedId = extractSharedPostIdFromUrl();
        if (nextSharedId) {
          setPendingSharedPostId(nextSharedId);
          setViewMode("feed");
        }
      }
    };
    window.addEventListener("hashchange", handleRouteChange);
    window.addEventListener("popstate", handleRouteChange);
    return () => {
      window.removeEventListener("hashchange", handleRouteChange);
      window.removeEventListener("popstate", handleRouteChange);
    };
  }, [currentUser, userName]);

  // Berlangganan pengumuman kilat secara real-time dari Firestore
  useEffect(() => {
    const unsubBulletins = listenToFirestoreBulletins((remoteBulletins) => {
      if (remoteBulletins && remoteBulletins.length > 0) {
        setBulletins(remoteBulletins);
      }
    });
    return () => unsubBulletins();
  }, []);

  // Berlangganan status autentikasi Google Firebase
  useEffect(() => {
    const unsubAuth = subscribeToAuth(async (user) => {
      if (isHandlingLoginRef.current) {
        return;
      }
      if (user) {
        const prevActiveUid = typeof window !== "undefined" ? localStorage.getItem("karebata_active_uid") : null;
        const prevActiveEmail = typeof window !== "undefined" ? (localStorage.getItem("karebata_active_email") || "").trim().toLowerCase() : "";
        const cleanEmail = (user.email || "").trim().toLowerCase();
        const isSameStoredUser =
          (prevActiveUid && prevActiveUid === user.uid) ||
          (prevActiveEmail && cleanEmail && prevActiveEmail === cleanEmail);

        setCurrentUser(user);
        currentUserRef.current = user;
        saveCachedAuthUser(user);

        try {
          // Cari nama pengguna dari Firestore & cache lokal yang terisolasi khusus akun Google ini
          const res = await checkRegisteredUser(user.email, user.uid);
          if (isHandlingLoginRef.current) return;

          // Hanya cari cache yang terikat khusus ke akun Google ini (email atau UID unik)
          const accountSpecificCache =
            (cleanEmail ? localStorage.getItem(`karebata_registered_${cleanEmail}`) : null) ||
            localStorage.getItem(`karebata_custom_username_${user.uid}`) ||
            localStorage.getItem(`karebata_registered_user_${user.uid}`) ||
            (isSameStoredUser
              ? localStorage.getItem("karebata_username") || localStorage.getItem("karebata_last_registered_username")
              : null);

          let resolvedUsername = "";
          let isKnownAccount = false;

          if (res.isRegistered && res.username && res.username.trim() && res.username.trim() !== "warga_kareba") {
            resolvedUsername = res.username.trim().slice(0, 13);
            isKnownAccount = true;
          } else if (accountSpecificCache && accountSpecificCache.trim() && accountSpecificCache !== "warga_kareba") {
            resolvedUsername = accountSpecificCache.trim().slice(0, 13);
            isKnownAccount = true;
          }

          if (isKnownAccount && resolvedUsername) {
            // 1. AKUN SUDAH PERNAH LOGIN / TERDAFTAR SEBELUMNYA:
            // Cukup login saja, tidak perlu ketik nama lagi! Langsung muat profil dan masuk ke beranda.
            setUserName(resolvedUsername);
            userNameRef.current = resolvedUsername;
            try {
              localStorage.setItem("karebata_username", resolvedUsername);
              localStorage.setItem("karebata_last_registered_username", resolvedUsername);
              localStorage.setItem(`karebata_custom_username_${user.uid}`, resolvedUsername);
              localStorage.setItem(`karebata_registered_user_${user.uid}`, resolvedUsername);
              if (cleanEmail) localStorage.setItem(`karebata_registered_${cleanEmail}`, resolvedUsername);
              sessionStorage.setItem("karebata_session_active", "true");
              sessionStorage.setItem("karebata_active_session", "true");
            } catch {}

            if (!res.isRegistered && user.uid) {
              saveRegisteredUserProfile(user.uid, resolvedUsername, user.email).catch(() => {});
            }

            // Reset data dompet/rekening agar bersih dari akun sebelumnya saat beralih akun
            setMyPayoutMethod("bank");
            setMyBankName("Bank BRI (Bank Rakyat Indonesia)");
            setMyBankAccountNumber("");
            setMyBankAccountName("");
            setMyDanaNumber("");
            setMyDanaName("");
            setMyQrisUrl("");

            // Muat data dompet / rekening yang terikat khusus ke UID akun ini
            const userMethod = (localStorage.getItem(`karebata_payout_method_${user.uid}`) as any) || "bank";
            const userBank = localStorage.getItem(`karebata_bank_name_${user.uid}`) || "Bank BRI (Bank Rakyat Indonesia)";
            const userBankNum = localStorage.getItem(`karebata_bank_account_number_${user.uid}`) || "";
            const userBankName = localStorage.getItem(`karebata_bank_account_name_${user.uid}`) || "";
            const userDanaNum = localStorage.getItem(`karebata_dana_number_${user.uid}`) || "";
            const userDanaName = localStorage.getItem(`karebata_dana_name_${user.uid}`) || "";
            const userQris = localStorage.getItem(`karebata_qris_url_${user.uid}`) || "";

            if (userMethod) setMyPayoutMethod(userMethod);
            if (userBank) setMyBankName(userBank);
            if (userBankNum) setMyBankAccountNumber(userBankNum);
            if (userBankName) setMyBankAccountName(userBankName);
            if (userDanaNum) setMyDanaNumber(userDanaNum);
            if (userDanaName) setMyDanaName(userDanaName);
            if (userQris) setMyQrisUrl(userQris);

            // Ambil data rekening & dompet warga dari Firestore jika ada
            getUserWalletFromFirestore(user.uid).then((wallet) => {
              if (wallet) {
                if (wallet.payoutMethod) setMyPayoutMethod(wallet.payoutMethod);
                if (wallet.bankName) setMyBankName(wallet.bankName);
                if (wallet.bankAccountNumber) setMyBankAccountNumber(wallet.bankAccountNumber);
                if (wallet.bankAccountName) setMyBankAccountName(wallet.bankAccountName);
                setMyDanaNumber(wallet.danaNumber || "");
                setMyDanaName(wallet.danaName || "");
                setMyQrisUrl(wallet.qrisUrl || "");

                if (wallet.payoutMethod) localStorage.setItem(`karebata_payout_method_${user.uid}`, wallet.payoutMethod);
                if (wallet.bankName) localStorage.setItem(`karebata_bank_name_${user.uid}`, wallet.bankName);
                if (wallet.bankAccountNumber) localStorage.setItem(`karebata_bank_account_number_${user.uid}`, wallet.bankAccountNumber);
                if (wallet.bankAccountName) localStorage.setItem(`karebata_bank_account_name_${user.uid}`, wallet.bankAccountName);
                if (wallet.danaNumber) localStorage.setItem(`karebata_dana_number_${user.uid}`, wallet.danaNumber);
                if (wallet.danaName) localStorage.setItem(`karebata_dana_name_${user.uid}`, wallet.danaName);
                if (wallet.qrisUrl) localStorage.setItem(`karebata_qris_url_${user.uid}`, wallet.qrisUrl);
              }
            }).catch(() => {});

            // Muat daftar postingan tersimpan (bookmark) khusus untuk akun ini
            try {
              const userSaved = localStorage.getItem(`karebata_saved_posts_${user.uid}`);
              setSavedPostIds(userSaved ? JSON.parse(userSaved) : []);
            } catch {
              setSavedPostIds([]);
            }

            if (typeof window !== "undefined" && window.location.hash === "#login") {
              try {
                window.history.replaceState(null, "", window.location.pathname + window.location.search);
              } catch {}
            }
            setViewMode((prev) => (prev === "admin" ? "admin" : "feed"));
          } else {
            // 2. AKUN BARU ATAU BELUM PERNAH DAFTARKAN NAMA:
            // Wajib masuk ke halaman pengetikan nama terlebih dahulu! Tidak boleh otomatis masuk ke feed.
            setUserName("");
            userNameRef.current = "";
            try {
              localStorage.removeItem("karebata_username");
            } catch {}

            setMyPayoutMethod("bank");
            setMyBankName("Bank BRI (Bank Rakyat Indonesia)");
            setMyBankAccountNumber("");
            setMyBankAccountName("");
            setMyDanaNumber("");
            setMyDanaName("");
            setMyQrisUrl("");
            setSavedPostIds([]);

            setViewMode("set_name");
          }
        } catch {
          // Fallback saat koneksi offline: hanya gunakan cache yang terikat ke akun Google ini
          const accountFallback =
            (cleanEmail ? localStorage.getItem(`karebata_registered_${cleanEmail}`) : null) ||
            localStorage.getItem(`karebata_custom_username_${user.uid}`) ||
            localStorage.getItem(`karebata_registered_user_${user.uid}`) ||
            (isSameStoredUser
              ? localStorage.getItem("karebata_username") || localStorage.getItem("karebata_last_registered_username")
              : null);
          if (accountFallback && accountFallback.trim() && accountFallback !== "warga_kareba") {
            const clean = accountFallback.trim().slice(0, 13);
            setUserName(clean);
            userNameRef.current = clean;
            setViewMode((prev) => (prev === "admin" ? "admin" : "feed"));
          } else {
            setUserName("");
            userNameRef.current = "";
            setViewMode("set_name");
          }
        }
      } else {
        // Pengunjung tamu bebas membaca beranda; status tetap di feed kecuali sedang di halaman admin
        const wasLoggedIn = typeof window !== "undefined" && localStorage.getItem("karebata_is_logged_in") === "true";
        const savedUser = getSavedCachedAuthUser();
        if (wasLoggedIn && savedUser) {
          setCurrentUser(savedUser);
          currentUserRef.current = savedUser;
        } else {
          setCurrentUser(null);
          currentUserRef.current = null;
          setUserName("");
          userNameRef.current = "";
          setSavedPostIds([]);
          setViewMode((prev) => (prev === "admin" ? "admin" : "feed"));
        }
      }
    });
    return () => unsubAuth();
  }, []);

  // Berlangganan data Akun Warga yang Ditangguhkan / Diblokir secara real-time
  const [bannedUsers, setBannedUsers] = useState<BannedUser[]>([]);
  useEffect(() => {
    const unsubBanned = listenToBannedUsers((items) => {
      setBannedUsers(items);
    });
    return () => unsubBanned();
  }, []);

  // Berlangganan data Pengaturan Iklan Bersponsor secara real-time
  const [adSettings, setAdSettings] = useState<AdSettings>(DEFAULT_AD_SETTINGS);
  const [activePopupAd, setActivePopupAd] = useState<SponsorAd | null>(null);

  useEffect(() => {
    const unsubAds = listenToAdSettings((settings) => {
      setAdSettings(settings);
    });
    return () => unsubAds();
  }, []);

  // Penanganan Iklan Pop-up Otomatis saat Pengguna Membuka Beranda
  useEffect(() => {
    if (!adSettings.isEnabled) return;
    if (adSettings.popupEnabled === false) return;
    const now = Date.now();
    const activeAds = adSettings.ads.filter(
      (a) => a.isActive && (!a.expiresAt || a.expiresAt > now)
    );
    if (activeAds.length === 0) return;

    // Filter iklan yang memiliki format popup atau both, atau default jika belum disetel spesifik
    const popupAds = activeAds.filter(
      (a) => a.displayFormat === "popup" || a.displayFormat === "both" || !a.displayFormat
    );
    if (popupAds.length === 0) return;

    // Cek apakah iklan pop-up sudah pernah ditampilkan di sesi saat ini
    const isShown = typeof window !== "undefined" && sessionStorage.getItem("karebata_popup_ad_shown");
    if (!isShown && !showSplash && viewMode === "feed" && !activePopupAd) {
      const delay = Math.max(1, adSettings.popupDelaySeconds || 2) * 1000;
      const timer = setTimeout(() => {
        const randomAd = popupAds[Math.floor(Math.random() * popupAds.length)];
        setActivePopupAd(randomAd);
        try {
          sessionStorage.setItem("karebata_popup_ad_shown", "true");
        } catch {}
      }, delay);
      return () => clearTimeout(timer);
    }
  }, [adSettings, showSplash, viewMode, activePopupAd]);

  // Window helper untuk memicu atau menguji tampilan pop-up ad secara instan (misal dari Admin Dashboard)
  useEffect(() => {
    if (typeof window !== "undefined") {
      (window as any).__KAREBATA_TRIGGER_POPUP_AD__ = (targetAd?: SponsorAd) => {
        if (targetAd) {
          setActivePopupAd(targetAd);
        } else {
          const activeAds = adSettings.ads.filter((a) => a.isActive);
          const popupAds = activeAds.filter(
            (a) => a.displayFormat === "popup" || a.displayFormat === "both" || !a.displayFormat
          );
          if (popupAds.length > 0) {
            setActivePopupAd(popupAds[0]);
          } else if (activeAds.length > 0) {
            setActivePopupAd(activeAds[0]);
          } else {
            showToast("Belum ada iklan aktif yang dapat ditampilkan sebagai pop-up.");
          }
        }
      };
    }
    return () => {
      if (typeof window !== "undefined") {
        delete (window as any).__KAREBATA_TRIGGER_POPUP_AD__;
      }
    };
  }, [adSettings]);

  // Periksa status penangguhan akun pengguna saat ini
  const currentBanStatus = useMemo(() => {
    return checkIfUserBanned(bannedUsers, {
      email: currentUser?.email,
      userName,
      uid: currentUser?.uid,
    });
  }, [bannedUsers, currentUser, userName]);

  // Helper wajib login sebelum aksi interaktif (posting, reaksi/like, komentar, simpan, lapor)
  const requireLogin = (context: LoginActionContext, message: string): boolean => {
    if (currentUserRef.current || currentUser || auth.currentUser) {
      return true;
    }
    setPendingUploadAction(context);
    setLoginRedirectMessage(message);
    setIsLoginModalOpen(true);
    return false;
  };

  // Handler klik kamera di header (harus login terlebih dahulu)
  const handleCameraClick = () => {
    if (currentBanStatus.isBanned) {
      showToast("Tabe' akun Anda telah ditangguhkan karena melanggar aturan komunitas.");
      return;
    }
    if (!currentUser) {
      setLoginRedirectMessage("Masuk dengan Akun Google untuk mengambil foto & membagikan kabar warga.");
      setPendingUploadAction("camera");
      setIsLoginModalOpen(true);
      return;
    }
    openCamera();
  };

  // Handler klik kartu Ebbu kareba (Buat reel / kabar warga)
  const handleEbbuKarebaClick = () => {
    if (currentBanStatus.isBanned) {
      showToast("Tabe' akun Anda telah ditangguhkan karena melanggar aturan komunitas.");
      return;
    }
    if (!currentUser) {
      setLoginRedirectMessage("Masuk dengan Akun Google untuk membuat kabar atau video reel warga.");
      setPendingUploadAction("gallery");
      setIsLoginModalOpen(true);
      return;
    }
    // Buka menu pilihan kustom bersih (hanya Kamera & Galeri, hilangkan pilihan jelajah file yang membingungkan)
    setIsMediaChoiceModalOpen(true);
  };

  const handleGalleryClick = () => {
    if (currentBanStatus.isBanned) {
      showToast("Tabe' akun Anda telah ditangguhkan karena melanggar aturan komunitas.");
      return;
    }
    if (!currentUser) {
      setLoginRedirectMessage("Masuk dengan Akun Google untuk memilih foto atau video dari galeri.");
      setPendingUploadAction("gallery");
      setIsLoginModalOpen(true);
      return;
    }
    openCustomGallery();
  };

  // Callback saat user berhasil login Google:
  // - Pengguna lama (email/akun sudah pernah terdaftar): tidak perlu ngetik nama lagi, langsung masuk beranda!
  // - Pengguna baru (email/akun belum pernah terdaftar): WAJIB masuk halaman ngetik nama terlebih dahulu, baru muncul aplikasi!
  const handleLoginSuccess = async (loggedInUser?: User | null) => {
    isHandlingLoginRef.current = true;
    try {
      if (typeof window !== "undefined") {
        localStorage.setItem("karebata_is_logged_in", "true");
        sessionStorage.setItem("karebata_active_session", "true");
        sessionStorage.setItem("karebata_session_active", "true");
        localStorage.removeItem("kareba_guest_mode");
        sessionStorage.removeItem("kareba_guest_mode");
      }
      setIsLoginModalOpen(false);
      setLoginRedirectMessage(null);

      // Dapatkan instance user yang baru saja login (BUKAN closure currentUser akun sebelumnya)
      const activeUser = loggedInUser || auth.currentUser || getSavedCachedAuthUser();
      if (activeUser) {
        setCurrentUser(activeUser);
        currentUserRef.current = activeUser;
        saveCachedAuthUser(activeUser);
      }

      if (!activeUser) {
        return;
      }

      const email = (activeUser.email || "").trim().toLowerCase();
      const uid = activeUser.uid || "";

      // Bersihkan data profil & rekening akun sebelumnya agar tidak tertukar
      setUserName("");
      userNameRef.current = "";
      setPosts([]);
      setMyPayoutMethod("bank");
      setMyBankName("Bank BRI (Bank Rakyat Indonesia)");
      setMyBankAccountNumber("");
      setMyBankAccountName("");
      setMyDanaNumber("");
      setMyDanaName("");
      setMyQrisUrl("");
      setSavedPostIds([]);

      try {
        // Periksa status pendaftaran akun Google ini di database
        const checkRes = await checkRegisteredUser(email, uid);
        const localFallback =
          (email ? localStorage.getItem(`karebata_registered_${email}`) : null) ||
          localStorage.getItem(`karebata_custom_username_${uid}`) ||
          localStorage.getItem(`karebata_registered_user_${uid}`);

        const resolvedUsername =
          checkRes.isRegistered && checkRes.username && checkRes.username.trim() && checkRes.username.trim() !== "warga_kareba"
            ? checkRes.username.trim().slice(0, 13)
            : localFallback && localFallback.trim() && localFallback !== "warga_kareba"
            ? localFallback.trim().slice(0, 13)
            : "";

        if (resolvedUsername) {
          // 1. AKUN SUDAH TERDAFTAR SEBELUMNYA: CUKUP LOGIN SAJA, LANGSUNG KE FEED!
          setUserName(resolvedUsername);
          userNameRef.current = resolvedUsername;
          try {
            localStorage.setItem("karebata_username", resolvedUsername);
            localStorage.setItem("karebata_last_registered_username", resolvedUsername);
            localStorage.setItem("karebata_active_uid", uid);
            if (email) {
              localStorage.setItem("karebata_active_email", email);
              localStorage.setItem(`karebata_registered_${email}`, resolvedUsername);
            }
            localStorage.setItem(`karebata_custom_username_${uid}`, resolvedUsername);
            localStorage.setItem(`karebata_registered_user_${uid}`, resolvedUsername);
          } catch {}

          if (!checkRes.isRegistered && uid) {
            saveRegisteredUserProfile(uid, resolvedUsername, activeUser.email).catch(() => {});
          }

          // Muat data dompet / rekening khusus akun ini
          getUserWalletFromFirestore(uid).then((wallet) => {
            if (wallet) {
              if (wallet.payoutMethod) setMyPayoutMethod(wallet.payoutMethod);
              if (wallet.bankName) setMyBankName(wallet.bankName);
              if (wallet.bankAccountNumber) setMyBankAccountNumber(wallet.bankAccountNumber);
              if (wallet.bankAccountName) setMyBankAccountName(wallet.bankAccountName);
              setMyDanaNumber(wallet.danaNumber || "");
              setMyDanaName(wallet.danaName || "");
              setMyQrisUrl(wallet.qrisUrl || "");
            }
          }).catch(() => {});

          try {
            const userSaved = localStorage.getItem(`karebata_saved_posts_${uid}`);
            setSavedPostIds(userSaved ? JSON.parse(userSaved) : []);
          } catch {}

          if (typeof window !== "undefined" && window.location.hash === "#login") {
            try {
              window.history.replaceState(null, "", window.location.pathname + window.location.search);
            } catch {}
          }
          setViewMode("feed");
          showToast(`Selamat datang kembali, @${resolvedUsername}!`);
          const pendingAct = pendingUploadAction;
          setPendingUploadAction(null);
          if (pendingAct === "camera") {
            setTimeout(() => openCamera(), 350);
          } else if (pendingAct === "gallery") {
            setTimeout(() => openCustomGallery(), 350);
          } else if (pendingAct === "text_post") {
            setTimeout(() => setIsTextPostModalOpen(true), 350);
          }
        } else {
          // 2. AKUN BARU ATAU BELUM PERNAH ISI NAMA PENGGUNA: WAJIB MASUK HALAMAN PENGETIKAN NAMA
          setUserName("");
          userNameRef.current = "";
          try {
            localStorage.removeItem("karebata_username");
          } catch {}
          setViewMode("set_name");
        }
      } catch {
        const fallbackCached =
          (email ? localStorage.getItem(`karebata_registered_${email}`) : null) ||
          localStorage.getItem(`karebata_custom_username_${uid}`) ||
          localStorage.getItem(`karebata_registered_user_${uid}`);
        if (fallbackCached && fallbackCached.trim() && fallbackCached !== "warga_kareba") {
          const clean = fallbackCached.trim().slice(0, 13);
          setUserName(clean);
          userNameRef.current = clean;
          try {
            localStorage.setItem("karebata_username", clean);
            localStorage.setItem("karebata_last_registered_username", clean);
            localStorage.setItem("karebata_active_uid", uid);
            if (email) localStorage.setItem("karebata_active_email", email);
          } catch {}
          if (typeof window !== "undefined" && window.location.hash === "#login") {
            try {
              window.history.replaceState(null, "", window.location.pathname + window.location.search);
            } catch {}
          }
          setViewMode("feed");
          showToast(`Selamat datang kembali, @${clean}!`);
        } else {
          setUserName("");
          userNameRef.current = "";
          try {
            localStorage.removeItem("karebata_username");
          } catch {}
          setViewMode("set_name");
        }
      }
    } finally {
      isHandlingLoginRef.current = false;
    }
  };

  // Callback simpan nama pengguna baru dari halaman pengetikan nama
  const handleSaveUsername = (typedUsername: string) => {
    const cleanName = typedUsername.trim().replace(/^@/, "").slice(0, 13);
    if (!cleanName) return;

    const activeUser = currentUserRef.current || currentUser || auth.currentUser || getSavedCachedAuthUser();
    const activeUid = activeUser?.uid || (typeof window !== "undefined" ? localStorage.getItem("karebata_active_uid") || "" : "");
    const activeEmail = (activeUser?.email || (typeof window !== "undefined" ? localStorage.getItem("karebata_active_email") || "" : "")).trim().toLowerCase();

    if (typeof window !== "undefined") {
      sessionStorage.setItem("karebata_active_session", "true");
      sessionStorage.setItem("karebata_session_active", "true");
      if (window.location.hash === "#login") {
        try {
          window.history.replaceState(null, "", window.location.pathname + window.location.search);
        } catch {}
      }
    }

    if (activeUser) {
      saveCachedAuthUser(activeUser);
    }

    setUserName(cleanName);
    userNameRef.current = cleanName;
    try {
      localStorage.setItem("karebata_username", cleanName);
      localStorage.setItem("karebata_last_registered_username", cleanName);
      localStorage.setItem("karebata_is_logged_in", "true");
      if (activeUid) {
        localStorage.setItem("karebata_active_uid", activeUid);
        localStorage.setItem(`karebata_custom_username_${activeUid}`, cleanName);
        localStorage.setItem(`karebata_registered_user_${activeUid}`, cleanName);
      }
      if (activeEmail) {
        localStorage.setItem("karebata_active_email", activeEmail);
        localStorage.setItem(`karebata_registered_${activeEmail}`, cleanName);
      }
    } catch {}

    if (activeUid || activeEmail) {
      saveRegisteredUserProfile(activeUid, cleanName, activeEmail || undefined).catch(() => {});
    }

    // Perbarui postingan lokal agar langsung memakai nama yang diketik
    const cleanInitial = (cleanName[0] || "W").toUpperCase();
    setFeed((prev) =>
      prev.map((item) =>
        isMyPost(item)
          ? { ...item, user: cleanName, name: cleanName, init: cleanInitial, avatar: undefined }
          : item
      )
    );
    setPosts((prev) =>
      prev.map((p) =>
        isMyPost(p)
          ? { ...p, user: cleanName, name: cleanName, init: cleanInitial }
          : p
      )
    );

    // SETELAH SIMPAN NAMA -> BARU MUNCUL HALAMAN APLIKASI (BERANDA)!
    setViewMode("feed");
    showToast(`Nama pengguna berhasil disetel: @${cleanName}`);

    const action = pendingUploadAction;
    setPendingUploadAction(null);
    if (action === "camera") {
      setTimeout(() => {
        openCamera();
      }, 400);
    } else if (action === "gallery") {
      setTimeout(() => {
        openCustomGallery();
      }, 400);
    } else if (action === "text_post") {
      setTimeout(() => {
        setIsTextPostModalOpen(true);
      }, 400);
    }
  };


  // Handler logout pengguna
  const handleLogout = async () => {
    try {
      await logoutUser();
    } catch {}
    clearCachedAuthUser();
    setCurrentUser(null);
    currentUserRef.current = null;
    setUserName("");
    userNameRef.current = "";
    setPosts([]);
    setLikedPostIds([]);
    setUserReactions({});
    setMyPayoutMethod("bank");
    setMyBankName("Bank BRI (Bank Rakyat Indonesia)");
    setMyBankAccountNumber("");
    setMyBankAccountName("");
    setMyDanaNumber("");
    setMyDanaName("");
    setMyQrisUrl("");
    setSavedPostIds([]);
    try {
      sessionStorage.clear();
      localStorage.removeItem("kareba_guest_mode");
      localStorage.removeItem("karebata_is_logged_in");
      localStorage.removeItem("karebata_username");
      localStorage.removeItem("karebata_last_registered_username");
      localStorage.removeItem("karebata_active_uid");
      localStorage.removeItem("karebata_active_email");
      localStorage.removeItem("karebata_liked_posts");
      localStorage.removeItem("karebata_user_reactions");
      localStorage.removeItem("karebata_my_payout_method");
      localStorage.removeItem("karebata_my_bank_name");
      localStorage.removeItem("karebata_my_bank_account_number");
      localStorage.removeItem("karebata_my_bank_account_name");
      localStorage.removeItem("karebata_my_dana_number");
      localStorage.removeItem("karebata_my_dana_name");
      localStorage.removeItem("karebata_my_qris_url");
      localStorage.removeItem("karebata_user_posts");
      localStorage.removeItem("karebata_saved_posts");
    } catch {}
    setViewMode("feed");
    showToast("Berhasil keluar dari akun. Anda tetap dapat membaca kabar warga.");
  };

  // Fungsi Segarkan Feed dari Server Firestore (dipakai oleh Pull-to-Refresh & klik Logo Kareba'Ta)
  const refreshFeedFromServer = async (customToast?: string) => {
    if (isRefreshingFeedRef.current) return;
    isRefreshingFeedRef.current = true;
    try {
      // 1. Tarik postingan paling mutakhir langsung dari server Firestore
      const freshRemote = await fetchLatestFirestorePosts();
      const deletedIds = new Set<string>();
      try {
        const stored = JSON.parse(localStorage.getItem("karebata_deleted_posts") || "[]");
        if (Array.isArray(stored)) stored.forEach((id: string) => deletedIds.add(id));
      } catch {}

      if (freshRemote && freshRemote.length > 0) {
        const cleanRemote = freshRemote.filter((p) => !isDummyMedia(p) && !deletedIds.has(p.id));
        cleanRemote.forEach((p) => {
          if (!p.isHidden && p.approvalStatus !== "pending" && p.approvalStatus !== "rejected") {
            acknowledgedPostIdsRef.current.add(p.id);
          }
        });
        setNewIncomingPostIds([]);

        const remoteIds = new Set(cleanRemote.map((p) => p.id));
        const now = Date.now();
        setFeed((prevFeed) => {
          const updated = cleanRemote.map((r) => {
            const userIdentifier = (currentUser?.email || currentUser?.uid || userName || "").toLowerCase();
            const userIdentifierAlt = (currentUser?.uid || "").toLowerCase();
            const safeKey1 = userIdentifier.replace(/\./g, '_').replace(/[@#$\[\]]/g, '_');
            const safeKey2 = userIdentifierAlt.replace(/\./g, '_').replace(/[@#$\[\]]/g, '_');

            const serverLiked = Boolean(
              (userIdentifier && r.likedBy && r.likedBy.some((u: string) => u.toLowerCase() === userIdentifier)) ||
              (userIdentifierAlt && r.likedBy && r.likedBy.some((u: string) => u.toLowerCase() === userIdentifierAlt))
            );

            const localLiked = likedPostIdsRef.current.includes(r.id);
            const isLiked = serverLiked || localLiked;

            const serverReaction =
              (r.userReactions && (r.userReactions[safeKey1] || r.userReactions[safeKey2])) ||
              undefined;

            const userReaction =
              userReactionsRef.current[r.id] ||
              serverReaction ||
              (isLiked ? "❤️" : undefined);

            return {
              ...r,
              isLiked: Boolean(isLiked),
              userReaction: userReaction,
            };
          });
          const localOnly = prevFeed.filter((p) => {
            if (remoteIds.has(p.id) || isDummyMedia(p) || deletedIds.has(p.id)) return false;
            const ts = Number(p.createdAtTimestamp) || 0;
            return ts > 0 && now - ts < 60000;
          });
          const combined = [...updated, ...localOnly];
          combined.sort((a: any, b: any) => (Number(b.createdAtTimestamp) || 0) - (Number(a.createdAtTimestamp) || 0));
          return combined;
        });
      } else {
        setNewIncomingPostIds([]);
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 500));
    } finally {
      isRefreshingFeedRef.current = false;
    }

    // 2. Sinkronisasi status feed yang ada tanpa menambahkan akun atau teks palsu
    setFeed((prev) => {
      prev.forEach((f) => {
        if (!f.isHidden && f.approvalStatus !== "pending" && f.approvalStatus !== "rejected") {
          acknowledgedPostIdsRef.current.add(f.id);
        }
      });
      return prev.filter((f) => !isDummyMedia(f));
    });
    setNewIncomingPostIds([]);
    showToast(customToast || "Kabar terkini berhasil diperbarui!");
  };

  // Helper untuk mengecek apakah suatu postingan adalah milik akun sendiri:
  // - Pada postingan sendiri: HANYA kita yang melihat opsi Hapus, dan TIDAK melihat opsi Laporkan.
  // - Pada postingan akun lain: HANYA melihat opsi Laporkan, dan TIDAK PERNAH bisa menghapus postingan akun lain.
  const isMyPost = (item: { isMyPost?: boolean; user?: string; email?: string; authorUid?: string } | null | undefined) => {
    if (!item) return false;
    const user = currentUserRef.current || currentUser || auth.currentUser;
    if (!user) return false;
    const myUid = (user.uid || "").trim();
    const myEmail = (user.email || "").trim().toLowerCase();

    const postUid = (item.authorUid || "").trim();
    const postEmail = (item.email || "").trim().toLowerCase();

    // 1. Cek kecocokan UID unik akun Google (paling presisi antar akun)
    if (postUid) {
      return Boolean(myUid && postUid === myUid);
    }

    // 2. Cek kecocokan alamat email akun Google
    if (postEmail) {
      return Boolean(myEmail && postEmail === myEmail);
    }

    // 3. Fallback hanya untuk data lama tanpa authorUid maupun email:
    // Wajib mencocokkan nama dan DILARANG mencocokkan jika masih berupa nama generik 'warga' / 'warga_kareba'
    const myName = (userNameRef.current || userName || "").trim().toLowerCase();
    const postUser = (item.user || "").trim().toLowerCase();
    if (
      myName &&
      postUser &&
      myName !== "warga" &&
      myName !== "warga_kareba" &&
      postUser !== "warga" &&
      postUser !== "warga_kareba"
    ) {
      return myName === postUser;
    }

    return false;
  };

  // In-app interactive states to avoid window.prompt / alert in iframe
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [newUserNameInput, setNewUserNameInput] = useState("");
  const [activeCommentItem, setActiveCommentItem] = useState<FeedItem | null>(null);
  const [commentInputText, setCommentInputText] = useState("");
  const [replyingTo, setReplyingTo] = useState<{
    commentId: string;
    rootId: string;
    user: string;
  } | null>(null);
  const commentTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setReplyingTo(null);
  }, [activeCommentItem?.id]);

  useEffect(() => {
    const el = commentTextareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const maxHeight = 82; // Maksimal 3 baris kalimat (3 * 22px + 16px padding), selebihnya terscroll
    const nextHeight = Math.min(el.scrollHeight, maxHeight);
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? "auto" : "hidden";
  }, [commentInputText, activeCommentItem]);

  const [activeSharePostId, setActiveSharePostId] = useState<string | null>(null);

  // Tutup otomatis bar Bagikan (Kirim, FB, WA, Salin) jika pengguna men-scroll layar
  useEffect(() => {
    if (!activeSharePostId) return;

    const initialScrollY = window.pageYOffset || document.documentElement.scrollTop || 0;

    const handleScrollCloseShare = () => {
      const currentScrollY = window.pageYOffset || document.documentElement.scrollTop || 0;
      if (Math.abs(currentScrollY - initialScrollY) > 10) {
        setActiveSharePostId(null);
      }
    };

    window.addEventListener("scroll", handleScrollCloseShare, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScrollCloseShare);
    };
  }, [activeSharePostId]);

  // Tutup otomatis menu titik 3 pada kartu postingan saat pengguna men-scroll layar
  useEffect(() => {
    if (!activeMenuPostId) return;

    const initialScrollY = window.pageYOffset || document.documentElement.scrollTop || 0;
    let touchStartY: number | null = null;

    const handleScrollCloseMenu = () => {
      const currentScrollY = window.pageYOffset || document.documentElement.scrollTop || 0;
      if (Math.abs(currentScrollY - initialScrollY) > 6) {
        setActiveMenuPostId(null);
      }
    };

    const handleWheelCloseMenu = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) > 2) {
        setActiveMenuPostId(null);
      }
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches && e.touches.length > 0) {
        touchStartY = e.touches[0].clientY;
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (touchStartY !== null && e.touches && e.touches.length > 0) {
        if (Math.abs(e.touches[0].clientY - touchStartY) > 10) {
          setActiveMenuPostId(null);
        }
      }
    };

    window.addEventListener("scroll", handleScrollCloseMenu, { passive: true });
    window.addEventListener("wheel", handleWheelCloseMenu, { passive: true });
    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchmove", handleTouchMove, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScrollCloseMenu);
      window.removeEventListener("wheel", handleWheelCloseMenu);
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchmove", handleTouchMove);
    };
  }, [activeMenuPostId]);

  const [isInboxOpen, setIsInboxOpen] = useState(false);
  const [readNotifIds, setReadNotifIds] = useState<string[]>([]);
  const seenRealtimeNotifIdsRef = useRef<Set<string>>(new Set());
  const isNotifToastReadyRef = useRef(false);
  const [adminInitialMenu, setAdminInitialMenu] = useState<AdminMenuKey | undefined>(undefined);
  const [adminInitialPostFilter, setAdminInitialPostFilter] = useState<
    "all" | "pending" | "image" | "video" | "hidden" | undefined
  >(undefined);
  const [processingApprovalPostId, setProcessingApprovalPostId] = useState<string | null>(null);
  const seenPendingApprovalIdsRef = useRef<Set<string>>(new Set());
  const isPendingApprovalToastReadyRef = useRef(false);

  const handleProfileAvatarClick = () => {
    setNewUserNameInput(userName);
    setIsEditProfileOpen(true);
  };

  // Quick stats state: like, komentar, dan bagikan bernilai nol sebelum ada interaksi
  const [stats, setStats] = useState({
    likes: 0,
    komentar: 0,
    bagikan: 0,
  });

  // FUNGSI GALERI FOTO (MAKS. 5 FOTO SEKALIGUS) & VIDEO KHUSUS
  const openCustomGallery = () => {
    photoGalleryInputRef.current?.click();
  };

  const openVideoPicker = () => {
    videoInputRef.current?.click();
  };

  const processSelectedVideoFile = async (file: File) => {
    if (file.size > MAX_VIDEO_FILE_SIZE_BYTES) {
      setVideoDurationAlert({ isOpen: true, reason: "size", fileSizeBytes: file.size });
      if (fileInputRef.current) fileInputRef.current.value = "";
      if (videoInputRef.current) videoInputRef.current.value = "";
      return;
    }
    setIsExtractingThumbnail(true);
    try {
      // Validasi durasi video: batas maksimal 30 detik agar cepat & hemat kuota ImageKit
      const dur = await getVideoDuration(file);
      if (dur > MAX_VIDEO_DURATION_SECONDS) {
        setIsExtractingThumbnail(false);
        setVideoDurationAlert({ isOpen: true, reason: "duration", duration: dur });
        if (fileInputRef.current) fileInputRef.current.value = "";
        if (videoInputRef.current) videoInputRef.current.value = "";
        return;
      }

      setSelectedFile(file);
      setSelectedVideoDuration(dur);
      const url = URL.createObjectURL(file);
      setSelectedImages([url]);
      setSelectedMediaType("video");
      const thumb = await extractVideoThumbnail(file);
      setSelectedThumbnail(thumb);
    } catch {
      setSelectedThumbnail(null);
    } finally {
      setIsExtractingThumbnail(false);
    }
  };

  const handleVideoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await processSelectedVideoFile(file);
    }
    if (videoInputRef.current) {
      videoInputRef.current.value = "";
    }
  };

  const handleMultiPhotoSelect = async (
    e: React.ChangeEvent<HTMLInputElement>,
    append = false
  ) => {
    const rawFiles = Array.from(e.target.files || []);
    if (rawFiles.length === 0) return;

    const imageFiles = rawFiles.filter(
      (f) => f.type.startsWith("image/") || /\.(jpg|jpeg|png|webp|heic|heif|gif)$/i.test(f.name)
    );
    if (imageFiles.length === 0) {
      showToast("Pilih berkas foto untuk galeri (gunakan tombol Video untuk video).");
      e.target.value = "";
      return;
    }

    const existingCount = append && selectedMediaType === "image" ? selectedImages.length : 0;
    const remainingSlots = Math.max(0, MAX_PHOTOS_PER_POST - existingCount);
    if (remainingSlots <= 0) {
      showToast(`Maksimal ${MAX_PHOTOS_PER_POST} foto per kabar.`);
      e.target.value = "";
      return;
    }

    const filesToProcess = imageFiles.slice(0, remainingSlots);
    if (imageFiles.length > remainingSlots) {
      showToast(`Maksimal ${MAX_PHOTOS_PER_POST} foto per kabar. ${remainingSlots} foto terpilih.`);
    }

    const compressedList = await Promise.all(filesToProcess.map((f) => compressImageFile(f)));
    setSelectedFile(null);
    setSelectedVideoDuration(null);
    setSelectedMediaType("image");
    setSelectedThumbnail(null);
    setSelectedImages((prev) =>
      append && selectedMediaType === "image"
        ? [...prev, ...compressedList].slice(0, MAX_PHOTOS_PER_POST)
        : compressedList
    );
    e.target.value = "";
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const file = files[0];
    if (!file) return;
    const isVid = file.type.startsWith("video/") || /\.(mp4|mov|webm|mkv|3gp|avi)$/i.test(file.name);

    if (isVid) {
      await processSelectedVideoFile(file);
    } else {
      await handleMultiPhotoSelect(e, false);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleThumbnailSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const compressedThumb = await compressImageFile(file, { maxWidth: 800, maxHeight: 800, quality: 0.8 });
      setSelectedThumbnail(compressedThumb);
    }
  };

  // FUNGSI KAMERA BAWAAN HP LANGSUNG
  const openCamera = () => {
    // Membuka kamera bawaan HP langsung (native camera)
    cameraInputRef.current?.click();
  };

  const handleNativeCameraCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      setSelectedVideoDuration(null);
      setSelectedMediaType("image");
      setSelectedThumbnail(null);
      // Kompres otomatis hasil jepretan kamera: hemat kuota, super cepat, hemat ImageKit
      const compressedUrl = await compressImageFile(file);
      setSelectedImages([compressedUrl]);
      showToast("Foto berhasil diambil dan dioptimalkan!");
    }
    if (cameraInputRef.current) {
      cameraInputRef.current.value = "";
    }
  };

  const showToast = (msg: string) => {
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
    }
    setToastMessage(msg);
    toastTimeoutRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 4500);
  };

  // State postingan disimpan (Bookmark)
  const [savedPostIds, setSavedPostIds] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem("karebata_saved_posts");
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  // Helper pemeriksa apakah suatu postingan adalah media dummy bawaan lama
  const isDummyMedia = (item: any) => {
    if (!item) return true;
    const id = String(item.id || "");
    const img = String(item.img || item.imageUrl || item.thumbnail || "");
    const text = String(item.text || item.title || item.caption || "");
    const user = String(item.user || item.name || "");

    // Cek ID dummy bawaan lama
    const legacyDummyIds = new Set([
      "post-1", "post-2", "post-3", "post-4", "post-5",
      "post-video-1", "post-video-2",
      "feed-1", "feed-2", "feed-3", "feed-4", "feed-5",
      "feed-sample-1", "feed-sample-2",
      "ad-kopi-1", "ad-rental-1"
    ]);
    if (
      legacyDummyIds.has(id) ||
      id.startsWith("feed-sample-") ||
      id.startsWith("ad-kopi-") ||
      id.startsWith("ad-rental-")
    ) {
      return true;
    }
    // Cek URL gambar dummy placeholder bawaan lama
    if (img.includes("unsplash.com") || img.includes("commondatastorage.googleapis.com")) {
      return true;
    }
    // Cek teks placeholder lama & bersihkan semua unsur 'Dumai'
    if (
      text.includes("Pesona Pesisir Bahari") ||
      text.includes("Jembatan Utama Kota") ||
      text.includes("Kuliner Tradisional") ||
      text.includes("Pantai Indah") ||
      text.includes("Pemandangan pegunungan hijau") ||
      text.includes("Selamat datang di Kareba'Ta! Wadah digital") ||
      text.includes("Senja hari ini, tenang banget") ||
      text.toLowerCase().includes("dumai") ||
      user.toLowerCase().includes("dumai")
    ) {
      return true;
    }
    return false;
  };

  // State untuk "Postingan Kamu" (Carousel Kabar Kamu - tersimpan permanen di memori lokal, bersih tanpa dummy)
  const [posts, setPosts] = useState<PostItem[]>(() => {
    try {
      const storedDeleted: string[] = JSON.parse(localStorage.getItem("karebata_deleted_posts") || "[]");
      const deletedSet = new Set(storedDeleted);
      const stored = localStorage.getItem("karebata_user_posts");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) return parsed.filter((p) => !isDummyMedia(p) && !deletedSet.has(p.id));
      }
    } catch {}
    return [];
  });

  // State untuk Feed Vertikal (tersimpan permanen di memori lokal & Firestore, bersih tanpa postingan dummy)
  const [feed, setFeed] = useState<FeedItem[]>(() => {
    try {
      const storedDeleted: string[] = JSON.parse(localStorage.getItem("karebata_deleted_posts") || "[]");
      const deletedSet = new Set(storedDeleted);
      const stored = localStorage.getItem("karebata_local_feed");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) return parsed.filter((f) => !isDummyMedia(f) && !deletedSet.has(f.id));
      }
    } catch {}
    return [];
  });

  const activeCommentId = activeCommentItem?.id || null;
  useEffect(() => {
    if (!activeCommentId) return;
    const latest = feed.find((f) => f.id === activeCommentId);
    if (latest) {
      setActiveCommentItem((prev) => {
        if (!prev || prev.id !== latest.id) return prev;
        if ((prev.comments?.length || 0) === (latest.comments?.length || 0) && prev.comments === latest.comments) {
          return prev;
        }
        return { ...prev, comments: latest.comments };
      });
    }
  }, [feed, activeCommentId]);

  const [isInitialFeedLoading, setIsInitialFeedLoading] = useState<boolean>(() => feed.length === 0);
  const [newIncomingPostIds, setNewIncomingPostIds] = useState<string[]>([]);
  const acknowledgedPostIdsRef = useRef<Set<string>>(new Set());
  const hasReceivedInitialSnapshotRef = useRef<boolean>(false);
  const isRefreshingFeedRef = useRef<boolean>(false);
  const [hasAppUpdate, setHasAppUpdate] = useState<boolean>(false);
  const [isAppUpdateBannerDismissed, setIsAppUpdateBannerDismissed] = useState<boolean>(false);
  const isReloadingForUpdateRef = useRef<boolean>(false);
  const lastVersionCheckAtRef = useRef<number>(0);

  // Simpan secara otomatis setiap perubahan feed & posts ke localStorage agar tidak pernah hilang saat aplikasi dimuat ulang
  useEffect(() => {
    try {
      localStorage.setItem("karebata_user_posts", JSON.stringify(posts));
    } catch {}
  }, [posts]);

  useEffect(() => {
    try {
      localStorage.setItem("karebata_local_feed", JSON.stringify(feed));
    } catch {}
  }, [feed]);

  // Sinkronkan postingan milik pengguna dari feed ke dalam daftar 'Kabar Kamu' agar tidak pernah hilang
  useEffect(() => {
    let deletedIds = new Set<string>();
    try {
      const stored = JSON.parse(localStorage.getItem("karebata_deleted_posts") || "[]");
      if (Array.isArray(stored)) stored.forEach((id: string) => deletedIds.add(id));
    } catch {}

    if (currentUser && feed.length > 0) {
      const myFeedPosts: PostItem[] = feed
        .filter((f) => isMyPost(f) && !isDummyMedia(f) && !deletedIds.has(f.id))
        .map((f) => ({
          id: f.id,
          title: f.text || "Kabar Kamu",
          loc: f.location || "Wilayah Sekitar",
          img: f.img || "",
          images: f.images,
          fileId: f.fileId,
          fileIds: f.fileIds,
          thumbnail: f.thumbnail,
          mediaType: f.mediaType || "image",
          caption: f.text || "",
          createdAt: f.time || "Baru saja",
          name: f.name || f.user || "Warga",
          email: f.email || "",
          user: f.user || "warga",
          init: f.init || initial,
          isMyPost: true,
        }));
      setPosts(myFeedPosts);
    } else {
      setPosts([]);
    }
  }, [feed, currentUser, userName, userEmail]);

  // Otomatis gulir ke form unggah saat media dipilih agar tombol posting terlihat penuh dan tidak terpotong
  useEffect(() => {
    if (selectedImage) {
      const timer = setTimeout(() => {
        const composer = document.getElementById("media-post-composer-card");
        if (composer) {
          composer.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      }, 120);
      return () => clearTimeout(timer);
    }
  }, [selectedImage]);

  // Total suka/love yang didapatkan oleh postingan kabar milik pengguna sendiri
  // (Jika pengguna menyukai kabar orang lain, angka love di profil sendiri TIDAK akan bertambah)
  const myTotalLikes = useMemo(() => {
    return feed
      .filter((item) => isMyPost(item))
      .reduce((sum, item) => sum + (item.like || 0), 0);
  }, [feed, userName, userEmail, currentUser]);

  // Akumulasi rincian reaksi emoji (❤️, 😆, 🥲, 😱, 😡) dari seluruh postingan milik pengguna sendiri
  const myTotalReactions = useMemo(() => {
    const acc: Record<string, number> = {};
    let totalExplicit = 0;
    const myPosts = feed.filter((item) => isMyPost(item));

    myPosts.forEach((post) => {
      const rec = post.reactions || {};
      Object.entries(rec).forEach(([em, count]) => {
        if (count > 0) {
          acc[em] = (acc[em] || 0) + count;
          totalExplicit += count;
        }
      });
    });

    if (myTotalLikes > totalExplicit) {
      acc["❤️"] = (acc["❤️"] || 0) + (myTotalLikes - totalExplicit);
    }

    return acc;
  }, [feed, myTotalLikes, userName, userEmail, currentUser]);

  const [showMyReactionsBreakdown, setShowMyReactionsBreakdown] = useState(false);

  // Total berapa kali postingan kabar milik pengguna sendiri dibagikan
  // (Jika pengguna membagikan kabar orang lain, angka bagikan di profil sendiri TIDAK akan bertambah)
  const myTotalShares = useMemo(() => {
    return feed
      .filter((item) => isMyPost(item))
      .reduce((sum, item) => sum + (item.shares || 0), 0);
  }, [feed, userName, userEmail, currentUser]);

  // Total berapa kali postingan kabar milik pengguna sendiri disimpan (bookmark)
  // (Jika pengguna menyimpan kabar orang lain, angka simpan di profil sendiri TIDAK akan bertambah)
  const myTotalSaves = useMemo(() => {
    return feed
      .filter((item) => isMyPost(item))
      .reduce((sum, item) => sum + (item.saves || 0), 0);
  }, [feed, userName, userEmail, currentUser]);

  // Handler saat sebuah kabar dibagikan (menambahkan hitungan share pada postingan tersebut)
  // Angka bagikan di profil atas HANYA bertambah jika postingan yang dibagikan adalah milik Anda sendiri
  const handlePostShared = (postId: string) => {
    setFeed((prev) =>
      prev.map((item) =>
        item.id === postId
          ? { ...item, shares: (item.shares || 0) + 1 }
          : item
      )
    );
    setPosts((prev) =>
      prev.map((item) =>
        item.id === postId
          ? { ...item, shares: (item.shares || 0) + 1 }
          : item
      )
    );
    // Simpan ke Firestore
    incrementPostShareInFirestore(postId);
  };

  // Handler untuk menyimpan / membatalkan simpan sebuah kabar (Bookmark)
  // - Menambahkan / menghapus dari daftar tersimpan milik pengguna (savedPostIds)
  // - Menambahkan / mengurangi jumlah saves pada postingan tersebut
  // - Angka Simpan di profil atas HANYA bertambah jika kabar yang disimpan adalah milik Anda sendiri!
  const handleToggleSave = (postId: string) => {
    if (!requireLogin("save", "Masuk dengan Akun Google untuk menyimpan kabar ke koleksi akun Anda.")) {
      return;
    }
    const isCurrentlySaved = savedPostIds.includes(postId);
    const willBeSaved = !isCurrentlySaved;

    setSavedPostIds((prev) => {
      const next = prev.includes(postId) ? prev.filter((id) => id !== postId) : [...prev, postId];
      try {
        if (currentUser?.uid) {
          localStorage.setItem(`karebata_saved_posts_${currentUser.uid}`, JSON.stringify(next));
        }
        localStorage.setItem("karebata_saved_posts", JSON.stringify(next));
      } catch {
        // Abaikan jika penyimpanan terbatas
      }
      return next;
    });

    showToast(isCurrentlySaved ? "Dihapus dari kabar tersimpan" : "Kabar berhasil disimpan!");

    // Update saves count di feed
    setFeed((prev) =>
      prev.map((item) => {
        if (item.id === postId) {
          const cur = item.saves || 0;
          return {
            ...item,
            saves: willBeSaved ? cur + 1 : Math.max(0, cur - 1),
          };
        }
        return item;
      })
    );

    // Update saves count di posts jika ada
    setPosts((prev) =>
      prev.map((item) => {
        if (item.id === postId) {
          const cur = item.saves || 0;
          return {
            ...item,
            saves: willBeSaved ? cur + 1 : Math.max(0, cur - 1),
          };
        }
        return item;
      })
    );

    // Simpan ke Firestore
    togglePostSaveInFirestore(postId, willBeSaved ? 1 : -1);
  };

  const newIncomingPostIdSet = useMemo(() => new Set(newIncomingPostIds), [newIncomingPostIds]);

  // Beranda selalu menampilkan seluruh kabar warga asli (kabar baru masuk ditahan di penanda angka logo hingga diklik/disegarkan)
  const displayFeed = useMemo(() => {
    let deletedIds = new Set<string>();
    try {
      const stored = JSON.parse(localStorage.getItem("karebata_deleted_posts") || "[]");
      if (Array.isArray(stored)) stored.forEach((id: string) => deletedIds.add(id));
    } catch {}

    const activePosts = feed.filter(
      (item) =>
        !item.isHidden &&
        item.approvalStatus !== "pending" &&
        item.approvalStatus !== "rejected" &&
        !hiddenPostIds.includes(item.id) &&
        !deletedIds.has(item.id) &&
        (!newIncomingPostIdSet.has(item.id) || highlightedPostId === item.id)
    );
    return activePosts;
  }, [feed, hiddenPostIds, newIncomingPostIdSet, highlightedPostId]);

  const isAdminApprovalActive = isCurrentUserAdmin && Boolean(appConfig.requirePostApproval);

  // Daftar kabar warga yang menunggu persetujuan admin (hanya untuk Admin saat fitur Persetujuan Admin aktif di Dasbor)
  const pendingApprovalPosts = useMemo(() => {
    if (!isAdminApprovalActive) return [];
    let deletedIds = new Set<string>();
    try {
      const stored = JSON.parse(localStorage.getItem("karebata_deleted_posts") || "[]");
      if (Array.isArray(stored)) stored.forEach((id: string) => deletedIds.add(id));
    } catch {}

    return feed.filter(
      (item) =>
        item.approvalStatus === "pending" &&
        !item.isHidden &&
        !deletedIds.has(item.id)
    );
  }, [feed, isAdminApprovalActive]);

  useEffect(() => {
    seenPendingApprovalIdsRef.current = new Set();
    isPendingApprovalToastReadyRef.current = false;
    if (!isAdminApprovalActive) return;
    const timer = window.setTimeout(() => {
      isPendingApprovalToastReadyRef.current = true;
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [isAdminApprovalActive, currentUser?.uid]);

  useEffect(() => {
    if (!isAdminApprovalActive) return;
    if (!isPendingApprovalToastReadyRef.current) {
      pendingApprovalPosts.forEach((p) => seenPendingApprovalIdsRef.current.add(p.id));
      return;
    }
    const newlyPending = pendingApprovalPosts.filter(
      (p) => !seenPendingApprovalIdsRef.current.has(p.id)
    );
    pendingApprovalPosts.forEach((p) => seenPendingApprovalIdsRef.current.add(p.id));
    if (newlyPending.length > 0) {
      const latest = newlyPending[0];
      showToast(
        `Kabar baru dari @${(latest.user || latest.name || "warga").replace(/^@/, "")} menunggu persetujuan admin`
      );
    }
  }, [pendingApprovalPosts, isAdminApprovalActive]);

  const handleQuickApprovePost = async (post: FeedItem) => {
    if (!isCurrentUserAdmin || processingApprovalPostId) return;
    setProcessingApprovalPostId(post.id);
    try {
      acknowledgedPostIdsRef.current.add(post.id);
      setNewIncomingPostIds((prev) => prev.filter((id) => id !== post.id));
      setFeed((prev) =>
        prev.map((p) =>
          p.id === post.id ? { ...p, approvalStatus: "approved", isHidden: false } : p
        )
      );
      await approvePostInFirestore(post.id, "approved");
      await addBulletinToFirestore({
        id: `b-approved-${post.id}-${Date.now()}`,
        category: "KABAR WARGA",
        text: `@${post.user || post.name || "warga"}: ${(post.text || "Kabar Warga").slice(0, 95)}`,
        location: post.location || "Kawasan Sekitar",
        time: "Baru saja",
      });
      showToast(`Kabar @${(post.user || post.name || "warga").replace(/^@/, "")} diloloskan & langsung tayang!`);
    } catch {
      showToast("Gagal meloloskan kabar, silakan coba lagi.");
    } finally {
      setProcessingApprovalPostId(null);
    }
  };

  const handleQuickRejectPost = async (post: FeedItem) => {
    if (!isCurrentUserAdmin || processingApprovalPostId) return;
    setProcessingApprovalPostId(post.id);
    try {
      setFeed((prev) =>
        prev.map((p) =>
          p.id === post.id ? { ...p, approvalStatus: "rejected", isHidden: true } : p
        )
      );
      await approvePostInFirestore(post.id, "rejected");
      showToast(`Kabar @${(post.user || post.name || "warga").replace(/^@/, "")} ditolak dan tidak ditayangkan.`);
    } catch {
      showToast("Gagal menolak kabar, silakan coba lagi.");
    } finally {
      setProcessingApprovalPostId(null);
    }
  };

  // Muat daftar ID komentar masuk yang sudah dibaca per akun
  useEffect(() => {
    seenRealtimeNotifIdsRef.current = new Set();
    isNotifToastReadyRef.current = false;
    if (!currentUser?.uid) {
      setReadNotifIds([]);
      return;
    }
    try {
      const saved = JSON.parse(
        localStorage.getItem(`karebata_read_comment_notifs_${currentUser.uid}`) || "[]"
      );
      setReadNotifIds(Array.isArray(saved) ? saved : []);
    } catch {
      setReadNotifIds([]);
    }
    const timer = window.setTimeout(() => {
      isNotifToastReadyRef.current = true;
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [currentUser?.uid]);

  // Daftar notifikasi komentar & balasan @nama masuk secara real-time
  const incomingCommentNotifications = useMemo(() => {
    if (!currentUser) return [];
    const myNameLower = (userName || "").trim().toLowerCase();
    const list: Array<{
      id: string;
      postId: string;
      feedItem: FeedItem;
      commentId: string;
      commentUser: string;
      commentText: string;
      commentTime: string;
      postPreview: string;
      postImg?: string;
      postThumbnail?: string;
      postMediaType?: "image" | "video";
      type: "post_comment" | "mention_reply";
      timestampNum: number;
    }> = [];

    for (const f of feed) {
      if (f.approvalStatus === "rejected" || f.isHidden) continue;
      const owned = isMyPost(f);
      const comments = f.comments || [];
      for (const c of comments) {
        const cUserLower = (c.user || "").trim().toLowerCase();
        if (myNameLower && cUserLower === myNameLower) continue;
        const replyTargetLower = (c.replyToUser || "").trim().replace(/^@+/, "").toLowerCase();
        const isMention =
          Boolean(myNameLower) &&
          myNameLower !== "warga" &&
          myNameLower !== "warga_kareba" &&
          (replyTargetLower === myNameLower || (c.text || "").toLowerCase().includes(`@${myNameLower}`));

        if (owned || isMention) {
          const tsNum = Number(String(c.id || "").replace(/^c-/, "")) || 0;
          list.push({
            id: `${f.id}::${c.id}`,
            postId: f.id,
            feedItem: f,
            commentId: c.id,
            commentUser: c.user || "warga",
            commentText: c.text || "",
            commentTime: c.time || "Baru saja",
            postPreview: f.text || "Kabar Warga",
            postImg: f.img,
            postThumbnail: f.thumbnail,
            postMediaType: f.mediaType,
            type: owned ? "post_comment" : "mention_reply",
            timestampNum: tsNum,
          });
        }
      }
    }

    list.sort((a, b) => b.timestampNum - a.timestampNum);
    return list.slice(0, 50);
  }, [feed, currentUser, userName]);

  const readNotifIdSet = useMemo(() => new Set(readNotifIds), [readNotifIds]);

  const unreadCommentNotifCount = useMemo(
    () => incomingCommentNotifications.filter((n) => !readNotifIdSet.has(n.id)).length,
    [incomingCommentNotifications, readNotifIdSet]
  );

  const markNotifsAsRead = useCallback(
    (ids: string[]) => {
      if (!currentUser?.uid || ids.length === 0) return;
      setReadNotifIds((prev) => {
        const merged = Array.from(new Set([...prev, ...ids])).slice(-300);
        try {
          localStorage.setItem(
            `karebata_read_comment_notifs_${currentUser.uid}`,
            JSON.stringify(merged)
          );
        } catch {}
        return merged;
      });
    },
    [currentUser?.uid]
  );

  // Otomatis tandai dibaca ketika pengguna membuka halaman komentar postingan terkait
  useEffect(() => {
    if (!activeCommentItem || !currentUser?.uid) return;
    const idsForPost = incomingCommentNotifications
      .filter((n) => n.postId === activeCommentItem.id && !readNotifIdSet.has(n.id))
      .map((n) => n.id);
    if (idsForPost.length > 0) {
      markNotifsAsRead(idsForPost);
    }
  }, [activeCommentItem?.id, currentUser?.uid, incomingCommentNotifications, readNotifIdSet, markNotifsAsRead]);

  // Tampilkan pesan kilat singkat jika ada komentar baru masuk saat aplikasi sedang dibuka
  useEffect(() => {
    if (!currentUser) return;
    if (!isNotifToastReadyRef.current) {
      incomingCommentNotifications.forEach((n) => seenRealtimeNotifIdsRef.current.add(n.id));
      return;
    }
    const newlyArrived = incomingCommentNotifications.filter(
      (n) => !seenRealtimeNotifIdsRef.current.has(n.id) && !readNotifIdSet.has(n.id)
    );
    incomingCommentNotifications.forEach((n) => seenRealtimeNotifIdsRef.current.add(n.id));
    if (newlyArrived.length > 0) {
      const latest = newlyArrived[0];
      const snippet =
        latest.commentText.length > 42
          ? `${latest.commentText.slice(0, 42)}...`
          : latest.commentText;
      showToast(`Pesan baru dari @${latest.commentUser}: "${snippet}"`);
    }
  }, [incomingCommentNotifications, currentUser, readNotifIdSet]);

  // Helper untuk menggulirkan layar langsung tertuju ke media postingan di feed
  const scrollToFeedMedia = (postId: string) => {
    // Cari elemen media langsung dari postingan di feed
    const mediaEl =
      document.getElementById(`feed-post-media-${postId}`) ||
      document.getElementById(`feed-post-${postId}`) ||
      document.getElementById("feed-vertical-container");

    if (mediaEl) {
      const headerEl = document.getElementById("karebata-feed-header");
      const headerH = headerEl ? headerEl.offsetHeight + 10 : 65;
      const rect = mediaEl.getBoundingClientRect();
      const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
      const targetTop = rect.top + scrollTop - headerH;

      window.scrollTo({
        top: Math.max(0, targetTop),
        behavior: "smooth",
      });
    }
  };

  // Deteksi jarak scroll untuk memunculkan tombol kembali ke atas ketika terscroll jauh (> 350px)
  useEffect(() => {
    const handleScroll = () => {
      const scrollY = window.pageYOffset || document.documentElement.scrollTop;
      setShowScrollTop(scrollY > 350);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Matikan 100% semua menu dan gestur bawaan browser (Context Menu, Long-press Popup, Drag Ghosting)
  useEffect(() => {
    const handleContextMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return; // Izinkan hanya pada input formulir untuk keperluan paste/ketik
      }
      e.preventDefault();
    };

    const handleDragStart = (e: DragEvent) => {
      e.preventDefault();
    };

    window.addEventListener("contextmenu", handleContextMenu);
    window.addEventListener("dragstart", handleDragStart);

    return () => {
      window.removeEventListener("contextmenu", handleContextMenu);
      window.removeEventListener("dragstart", handleDragStart);
    };
  }, []);

  // Sinkronisasi postingan real-time dari Firestore proyek pribadi
  useEffect(() => {
    const fallbackTimer = setTimeout(() => {
      setIsInitialFeedLoading(false);
    }, 3500);

    const unsubscribe = listenToFirestorePosts((remotePosts) => {
      clearTimeout(fallbackTimer);
      setIsInitialFeedLoading(false);
      const deletedIds = new Set<string>();
      try {
        const stored = JSON.parse(localStorage.getItem("karebata_deleted_posts") || "[]");
        if (Array.isArray(stored)) stored.forEach((id: string) => deletedIds.add(id));
      } catch {}

      const remoteList = (remotePosts || []).filter((p) => !isDummyMedia(p) && !deletedIds.has(p.id));
      const visibleRemotePosts = remoteList.filter(
        (p) => !p.isHidden && p.approvalStatus !== "pending" && p.approvalStatus !== "rejected"
      );
      const visibleRemoteIds = new Set(visibleRemotePosts.map((p) => p.id));

      if (!hasReceivedInitialSnapshotRef.current) {
        visibleRemotePosts.forEach((p) => acknowledgedPostIdsRef.current.add(p.id));
        hasReceivedInitialSnapshotRef.current = true;
      } else {
        const newlyDetectedIds: string[] = [];
        visibleRemotePosts.forEach((p) => {
          if (!acknowledgedPostIdsRef.current.has(p.id)) {
            if (isMyPost(p)) {
              acknowledgedPostIdsRef.current.add(p.id);
            } else {
              newlyDetectedIds.push(p.id);
            }
          }
        });

        setNewIncomingPostIds((prev) => {
          const kept = prev.filter((id) => visibleRemoteIds.has(id) && !acknowledgedPostIdsRef.current.has(id));
          const merged = Array.from(new Set([...kept, ...newlyDetectedIds]));
          if (merged.length === prev.length && merged.every((id, idx) => id === prev[idx])) {
            return prev;
          }
          return merged;
        });
      }

      setFeed((prevFeed) => {

        const updatedRemote = remoteList.map((r) => {
          const userIdentifier = (currentUserRef.current?.email || currentUserRef.current?.uid || userNameRef.current || "").toLowerCase();
          const userIdentifierAlt = (currentUserRef.current?.uid || "").toLowerCase();
          const safeKey1 = userIdentifier.replace(/\./g, '_').replace(/[@#$\[\]]/g, '_');
          const safeKey2 = userIdentifierAlt.replace(/\./g, '_').replace(/[@#$\[\]]/g, '_');

          const serverLiked = Boolean(
            (userIdentifier && r.likedBy && r.likedBy.some((u: string) => u.toLowerCase() === userIdentifier)) ||
            (userIdentifierAlt && r.likedBy && r.likedBy.some((u: string) => u.toLowerCase() === userIdentifierAlt))
          );

          const localLiked = likedPostIdsRef.current.includes(r.id);
          const isLiked = serverLiked || localLiked;

          const serverReaction =
            (r.userReactions && (r.userReactions[safeKey1] || r.userReactions[safeKey2])) ||
            undefined;

          const userReaction =
            userReactionsRef.current[r.id] ||
            serverReaction ||
            (isLiked ? "❤️" : undefined);

          return {
            ...r,
            isLiked: Boolean(isLiked),
            userReaction: userReaction,
          };
        });

        // Sinkronisasi otoritatif dari Firestore cloud: postingan yang dihapus oleh admin langsung hilang seketika di semua perangkat
        return updatedRemote;
      });

      // Sinkronkan juga daftar "Kabar Kamu" (carousel atas)
      setPosts(() => {
        const remoteUserPosts: PostItem[] = remoteList
          .filter((p) => isMyPost(p) && !deletedIds.has(p.id))
          .map((p) => ({
            id: p.id,
            title: p.text || "Kabar Kamu",
            loc: p.location || "Wilayah Sekitar",
            img: p.img,
            images: p.images,
            fileId: p.fileId,
            fileIds: p.fileIds,
            thumbnail: p.thumbnail,
            mediaType: p.mediaType || "image",
            caption: p.text || "",
            createdAt: p.time || "Baru saja",
            name: p.name || p.user || "Warga",
            email: p.email || "",
            user: p.user || "warga",
            init: (p.user.replace(/^@/, "").trim()[0] || p.init || "W").toUpperCase(),
            isMyPost: true,
            createdAtTimestamp: Number(p.createdAtTimestamp) || Date.now(),
            approvalStatus: p.approvalStatus || "approved",
          }));

        return remoteUserPosts;
      });
    });

    return () => {
      clearTimeout(fallbackTimer);
      if (typeof unsubscribe === "function") unsubscribe();
    };
  }, []);

  // Berlangganan data Pengaturan WhatsApp Admin & Bantuan Warga secara real-time
  useEffect(() => {
    const unsubHelp = listenToHelpSettings((settings) => {
      setHelpSettings(settings);
    });

    const unsubConfig = listenToAdminAppConfig((cfg) => {
      setAppConfig(cfg);
      setHelpSettings((prev) => ({
        ...prev,
        whatsappNumber: cfg.adminWhatsapp || prev.whatsappNumber,
        workingHours: cfg.adminWorkingHours || prev.workingHours,
      }));
    });

    return () => {
      unsubHelp();
      unsubConfig();
    };
  }, []);

  // Preload cerdas media beranda (gambar & video poster) ke memori GPU browser
  // sehingga saat pengguna menggulir (scroll), media sudah 100% matang tanpa kedipan tirai atau muncul setengah
  useEffect(() => {
    const mediaUrls: (string | undefined)[] = [];
    feed.forEach((f) => {
      if (f.img) mediaUrls.push(f.img);
      if (Array.isArray(f.images)) {
        f.images.forEach((imgUrl) => {
          if (imgUrl) mediaUrls.push(imgUrl);
        });
      }
      if (f.thumbnail) mediaUrls.push(f.thumbnail);
    });
    if (adSettings?.ads) {
      adSettings.ads.forEach((ad) => {
        if (ad.imageUrl) mediaUrls.push(ad.imageUrl);
      });
    }
    if (mediaUrls.length > 0) {
      preloadFeedMedia(mediaUrls);
    }
  }, [feed, adSettings]);

  // Fungsi untuk naik kembali ke media di atas dengan animasi halus
  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  // Cek apakah ada versi/fitur baru aplikasi yang baru dipublikasikan di server
  const checkForAppUpdate = useCallback(async (force = false) => {
    const currentBuildId =
      typeof __KAREBATA_BUILD_ID__ !== "undefined" ? __KAREBATA_BUILD_ID__ : "dev";
    if (!currentBuildId || currentBuildId === "dev") return false;

    const now = Date.now();
    if (!force && now - lastVersionCheckAtRef.current < 30000) return false;
    lastVersionCheckAtRef.current = now;

    try {
      const res = await fetch(`/version.json?t=${now}`, {
        cache: "no-store",
        headers: { "Cache-Control": "no-cache" },
      });
      if (!res.ok) return false;
      const contentType = res.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) return false;
      const data = await res.json();
      if (data && typeof data.buildId === "string" && data.buildId && data.buildId !== currentBuildId) {
        setHasAppUpdate(true);
        return true;
      }
    } catch {}
    return false;
  }, []);

  const applyAppUpdate = useCallback(async () => {
    if (isReloadingForUpdateRef.current) return;
    isReloadingForUpdateRef.current = true;
    showToast("Memuat versi terbaru Kareba'Ta...");
    try {
      if ("serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.update().catch(() => {});
        }
      }
    } catch {}
    window.location.reload();
  }, []);

  useEffect(() => {
    const initialTimer = window.setTimeout(() => {
      void checkForAppUpdate(true);
    }, 8000);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void checkForAppUpdate(false);
      }
    }, 180000);

    const handleResumeCheck = () => {
      if (document.visibilityState === "visible") {
        void checkForAppUpdate(false);
      }
    };

    window.addEventListener("focus", handleResumeCheck);
    document.addEventListener("visibilitychange", handleResumeCheck);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleResumeCheck);
      document.removeEventListener("visibilitychange", handleResumeCheck);
    };
  }, [checkForAppUpdate]);

  // Klik logo Kareba'Ta: muat ulang versi aplikasi baru (jika tersedia), tampilkan kabar baru, naik ke atas, dan segarkan beranda
  const handleLogoRefreshClick = async () => {
    if (hasAppUpdate) {
      await applyAppUpdate();
      return;
    }

    const pendingCount = newIncomingPostIds.length;
    if (pendingCount > 0) {
      newIncomingPostIds.forEach((id) => acknowledgedPostIdsRef.current.add(id));
      setNewIncomingPostIds([]);
      scrollToTop();
      const foundUpdate = await checkForAppUpdate(true);
      if (foundUpdate) {
        await applyAppUpdate();
        return;
      }
      await refreshFeedFromServer(
        pendingCount === 1
          ? "1 kabar baru berhasil ditampilkan!"
          : `${pendingCount} kabar baru berhasil ditampilkan!`
      );
      return;
    }

    scrollToTop();
    const foundUpdate = await checkForAppUpdate(true);
    if (foundUpdate) {
      await applyAppUpdate();
      return;
    }
    await refreshFeedFromServer();
  };

  // Kunci scroll layar latar belakang saat modal/pencarian/pop-up aktif agar beranda belakang tidak ikut tergulir
  useEffect(() => {
    const isAnyModalOpen = Boolean(
      isSearchOpen ||
      isHelpOpen ||
      isEditProfileOpen ||
      reportPostData ||
      postToDelete ||
      commentToDelete ||
      editingPost ||
      activeCommentItem ||
      activeDetailPost ||
      activePopupAd ||
      isLoginModalOpen ||
      videoDurationAlert?.isOpen ||
      Boolean(activeGiftPost) ||
      isWalletSettingsOpen ||
      isInboxOpen
    );

    if (isAnyModalOpen) {
      document.body.style.overflow = "hidden";
      document.documentElement.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
      document.documentElement.style.overflow = "";
    }

    return () => {
      document.body.style.overflow = "";
      document.documentElement.style.overflow = "";
    };
  }, [
    isSearchOpen,
    isHelpOpen,
    isEditProfileOpen,
    reportPostData,
    postToDelete,
    commentToDelete,
    editingPost,
    activeCommentItem,
    activeDetailPost,
    activePopupAd,
    isLoginModalOpen,
    videoDurationAlert,
    activeGiftPost,
    isWalletSettingsOpen,
    isInboxOpen,
  ]);

  // Efek penandaan postingan ketika kata pencarian cocok
  useEffect(() => {
    if (!isSearchOpen || !searchQuery.trim()) {
      setHighlightedPostId(null);
      setHighlightSource(null);
      return;
    }

    if (displayFeed.length > 0) {
      setHighlightedPostId(displayFeed[0].id);
      setHighlightSource("search");
    } else {
      setHighlightedPostId(null);
    }
  }, [searchQuery, isSearchOpen, displayFeed]);

  // Lacak postingan yang sudah dihitung tayangannya (view) dalam sesi ini agar tidak dihitung berulang-ulang
  const viewedPostIdsRef = useRef<Set<string>>(new Set());

  const handleRegisterView = useCallback((postId: string) => {
    if (!postId || viewedPostIdsRef.current.has(postId)) return;
    viewedPostIdsRef.current.add(postId);

    // Update optimis di state lokal feed agar angka di layar pengguna langsung bertambah seketika
    setFeed((prevFeed) =>
      prevFeed.map((item) =>
        item.id === postId
          ? { ...item, views: (item.views || 0) + 1 }
          : item
      )
    );

    // Simpan penambahan tayangan ke basis data Firestore
    incrementPostViewInFirestore(postId);
  }, []);

  // Saat pengunjung membuka tautan yang dibagikan (?post=... atau #post-...), langsung buka berita penuh + komentarnya
  useEffect(() => {
    if (typeof window === "undefined" || viewMode !== "feed" || !pendingSharedPostId) return;
    let isCancelled = false;

    const openSharedFeedItem = (targetItem: FeedItem) => {
      setActiveDetailPost({
        id: targetItem.id,
        title: targetItem.text,
        loc: targetItem.location || "Kawasan Sekitar",
        img: targetItem.img || "",
        images: targetItem.images,
        thumbnail: targetItem.thumbnail,
        mediaType: targetItem.mediaType,
        caption: targetItem.text,
        createdAt: targetItem.time,
        name: targetItem.name,
        email: targetItem.email,
        user: targetItem.user,
        init: targetItem.init,
        avatar: targetItem.avatar,
        authorUid: targetItem.authorUid,
        views: targetItem.views,
        shares: targetItem.shares,
        isEdited: targetItem.isEdited,
        isMyPost: isMyPost(targetItem),
      });
      setIsSharedDetailOpen(true);
      handleRegisterView(targetItem.id);
      setPendingSharedPostId(null);
      try {
        window.history.replaceState(null, "", window.location.pathname);
      } catch {}
    };

    const existingInFeed = feed.find((item) => item.id === pendingSharedPostId && !item.isHidden);
    if (existingInFeed) {
      openSharedFeedItem(existingInFeed);
      return;
    }

    if (isInitialFeedLoading || attemptedSharedFetchRef.current.has(pendingSharedPostId)) {
      return;
    }
    attemptedSharedFetchRef.current.add(pendingSharedPostId);

    fetchPostByIdFromFirestore(pendingSharedPostId).then((fetched) => {
      if (isCancelled) return;
      if (fetched && !fetched.isHidden && fetched.approvalStatus !== "rejected") {
        setFeed((prev) => (prev.some((p) => p.id === fetched.id) ? prev : [fetched, ...prev]));
        openSharedFeedItem(fetched);
      } else {
        setPendingSharedPostId(null);
        showToast("Kabar yang dibagikan tidak ditemukan atau telah dihapus.");
        try {
          window.history.replaceState(null, "", window.location.pathname);
        } catch {}
      }
    });

    return () => {
      isCancelled = true;
    };
  }, [viewMode, pendingSharedPostId, feed, isInitialFeedLoading, handleRegisterView]);

  // Daftarkan pengamat scroll (IntersectionObserver) untuk menghitung tayangan secara otomatis saat kabar terlihat di layar
  useEffect(() => {
    if (typeof window === "undefined" || !("IntersectionObserver" in window)) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const postId = entry.target.getAttribute("data-post-id");
            if (postId) {
              handleRegisterView(postId);
            }
          }
        });
      },
      {
        threshold: 0.35, // Terhitung tayang saat minimal 35% postingan masuk ke layar HP
      }
    );

    const postElements = document.querySelectorAll("[data-post-id]");
    postElements.forEach((el) => observer.observe(el));

    return () => {
      observer.disconnect();
    };
  }, [displayFeed, handleRegisterView]);

  // Fungsi ketika klik salah satu kartu kabar kamu atau kartu tersimpan: memunculkan tampilan layar penuh (full screen)
  const handleOpenCardInFeed = (p: PostItem) => {
    if (p.id) {
      handleRegisterView(p.id);
    }
    // Cari postingan yang sesuai di dalam daftar feed
    let target = feed.find((f) => f.id === p.id || (p.img && f.img === p.img));
    const isOwner = isMyPost(p) || (target ? isMyPost(target) : false);

    if (!target) {
      // Jika belum ada di feed warga, sisipkan langsung agar bisa dilihat
      target = {
        id: p.id,
        user: p.user || "warga",
        init: p.init || (p.user ? p.user[0].toUpperCase() : "W"),
        name: p.name || p.user || "Warga",
        email: p.email,
        avatar: p.avatar,
        time: p.createdAt || "Baru saja",
        text: p.caption || p.title || "Kabar Warga",
        img: p.img,
        thumbnail: p.thumbnail,
        mediaType: p.mediaType || "image",
        like: 0,
        isLiked: false,
        location: p.loc,
        comments: [],
        isMyPost: isOwner,
        approvalStatus: p.approvalStatus || "approved",
      };
      setFeed((prev) => [target!, ...prev]);
    }

    // Buka tampilan LAYAR PENUH (FULL SCREEN) persis seperti di feed
    const fullText = p.caption || target.text || p.title || "Kabar Warga";
    setActiveDetailPost({
      id: target.id,
      title: fullText,
      caption: fullText,
      loc: p.loc || target.location || "Sulawesi Tengah",
      img: p.img || target.img,
      thumbnail: p.thumbnail || target.thumbnail,
      mediaType: p.mediaType || target.mediaType || "image",
      createdAt: p.createdAt || target.time || "Baru saja",
      name: target.name || p.name || target.user || p.user || "Warga",
      email: target.email || p.email,
      authorUid: target.authorUid || p.authorUid,
      user: target.user || p.user || "warga",
      init: ((target.user || p.user || "W").trim().replace(/^@/, "")[0] || "W").toUpperCase(),
      avatar: target.avatar || p.avatar,
      isMyPost: isOwner,
    });
  };

  // State untuk melipat / membuka deskripsi panjang yang dipotong
  const [expandedPosts, setExpandedPosts] = useState<Record<string, boolean>>({});
  const pendingCollapseScrollRef = useRef<Array<{ postId: string; prevHeight: number }>>([]);

  const toggleExpandPost = (id: string) => {
    const isCurrentlyExpanded = !!expandedPosts[id];

    setExpandedPosts((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));

    // Jika sedang melipat kembali ke deskripsi terpotong:
    // Pastikan posisi layar tetap pas di postingan ini agar tidak melompat ke postingan lain
    if (isCurrentlyExpanded) {
      setTimeout(() => {
        const targetPost =
          document.getElementById(`feed-post-${id}`) ||
          document.getElementById(`post-card-${id}`);
        if (!targetPost) return;

        const header = document.getElementById("karebata-feed-header");
        const headerH = header ? header.offsetHeight : 54;
        const rect = targetPost.getBoundingClientRect();

        // Jika bagian atas postingan terdorong ke atas melebihi header saat teks mengkerut,
        // kembalikan pandangan layar tepat pas di postingan tersebut di bawah header
        if (rect.top < headerH) {
          const targetY = window.scrollY + rect.top - headerH;
          window.scrollTo({
            top: Math.max(0, targetY),
            behavior: "smooth",
          });
        }
      }, 40);
    }
  };

  const expandedPostIdsKey = useMemo(
    () => Object.keys(expandedPosts).filter((id) => expandedPosts[id]).join(","),
    [expandedPosts]
  );

  // Kompensasi posisi scroll tepat sebelum browser menggambar frame ketika postingan di atas layar dilipat otomatis
  useLayoutEffect(() => {
    if (pendingCollapseScrollRef.current.length === 0) return;
    const pending = pendingCollapseScrollRef.current;
    pendingCollapseScrollRef.current = [];
    let totalDelta = 0;
    for (const item of pending) {
      const el = document.getElementById(`feed-post-${item.postId}`);
      if (!el) continue;
      const newHeight = el.getBoundingClientRect().height;
      const delta = item.prevHeight - newHeight;
      if (delta > 0) {
        totalDelta += delta;
      }
    }
    if (totalDelta > 0) {
      window.scrollBy(0, -totalDelta);
    }
  }, [expandedPosts]);

  // Otomatis tutup kembali deskripsi panjang menjadi pendek saat pengguna scroll ke media/postingan lain
  useEffect(() => {
    const expandedIds = expandedPostIdsKey ? expandedPostIdsKey.split(",") : [];
    if (expandedIds.length === 0) return;
    if (activeDetailPost || activeCommentItem || isSearchOpen) return;

    const header = document.getElementById("karebata-feed-header");
    const headerH = header ? header.offsetHeight : 54;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) {
            const el = entry.target as HTMLElement;
            const postId = el.dataset.postId;
            if (!postId) return;

            const prevHeight = el.getBoundingClientRect().height;
            const exitedTop = entry.boundingClientRect.bottom <= headerH + 4;
            if (exitedTop && prevHeight > 0) {
              pendingCollapseScrollRef.current.push({ postId, prevHeight });
            }

            setExpandedPosts((prev) => {
              if (!prev[postId]) return prev;
              const next = { ...prev };
              delete next[postId];
              return next;
            });
          }
        });
      },
      {
        root: null,
        rootMargin: `-${headerH}px 0px 0px 0px`,
        threshold: 0,
      }
    );

    expandedIds.forEach((id) => {
      const el = document.getElementById(`feed-post-${id}`);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [expandedPostIdsKey, activeDetailPost, activeCommentItem, isSearchOpen]);

  // Menangani Reaksi Emoji Warga (❤️, 😆, 🥲, 😱, 😡) — Wajib Login Google
  const handlePostReaction = (id: string, reaction: ReactionType | null) => {
    if (!requireLogin("reaction", "Masuk dengan Akun Google terlebih dahulu untuk memberi reaksi atau menyukai kabar warga.")) {
      return;
    }
    const targetItem = feed.find((item) => item.id === id);
    if (!targetItem) return;

    const previousReaction = userReactions[id] || (targetItem.isLiked ? "❤️" : null);
    const newLiked = Boolean(reaction);

    // Update map reaksi lokal perangkat pengguna
    const nextUserReactions = { ...userReactions };
    if (reaction) {
      nextUserReactions[id] = reaction;
    } else {
      delete nextUserReactions[id];
    }
    setUserReactions(nextUserReactions);
    try {
      localStorage.setItem("karebata_user_reactions", JSON.stringify(nextUserReactions));
    } catch {}

    // Perbarui daftar ID postingan yang disukai (sinkron dengan likedPostIds)
    setLikedPostIds((prev) => {
      if (newLiked) {
        return prev.includes(id) ? prev : [...prev, id];
      } else {
        return prev.filter((item) => item !== id);
      }
    });

    // Hitung perubahan counter per emoji reaksi
    const currentReactions: Record<string, number> = { ...(targetItem.reactions || {}) };

    if (previousReaction && currentReactions[previousReaction]) {
      currentReactions[previousReaction] = Math.max(0, currentReactions[previousReaction] - 1);
      if (currentReactions[previousReaction] === 0) delete currentReactions[previousReaction];
    }

    if (reaction) {
      currentReactions[reaction] = (currentReactions[reaction] || 0) + 1;
    }

    // Hitung total suka / reaksi
    let newLikeCount = targetItem.like;
    if (!previousReaction && reaction) {
      newLikeCount = targetItem.like + 1;
    } else if (previousReaction && !reaction) {
      newLikeCount = Math.max(0, targetItem.like - 1);
    }

    setFeed((prevFeed) =>
      prevFeed.map((item) => {
        if (item.id === id) {
          return {
            ...item,
            isLiked: newLiked,
            userReaction: reaction || undefined,
            like: newLikeCount,
            reactions: currentReactions,
          };
        }
        return item;
      })
    );

    // Sinkronkan ke database Firestore proyek pribadi
    const userIdentifier = currentUser?.email || currentUser?.uid || userName || "warga_kareba";
    togglePostLikeInFirestore(id, newLikeCount, userIdentifier, newLiked, reaction, currentReactions);
  };

  // Toggle Like standar pada feed (default ❤️ Suka untuk tap biasa)
  const handleToggleLike = (id: string) => {
    const targetItem = feed.find((item) => item.id === id);
    if (!targetItem) return;
    const isCurrentlyLiked = targetItem.isLiked || Boolean(userReactions[id]);
    handlePostReaction(id, isCurrentlyLiked ? null : "❤️");
  };

  // State untuk menampilkan baris kartu kecil postingan tersimpan saat icon tersimpan diklik
  const [showSavedSection, setShowSavedSection] = useState(false);

  // Kompilasi kartu tersimpan dari koleksi postingan horizontal dan feed (otomatis hilang jika postingan dihapus oleh admin)
  const savedItems: PostItem[] = useMemo(() => {
    let deletedIds = new Set<string>();
    try {
      const stored = JSON.parse(localStorage.getItem("karebata_deleted_posts") || "[]");
      if (Array.isArray(stored)) stored.forEach((id: string) => deletedIds.add(id));
    } catch {}

    return savedPostIds
      .filter((id) => !deletedIds.has(id))
      .map((id) => {
        const foundFeed = feed.find((f) => f.id === id && !deletedIds.has(f.id));
        if (foundFeed) {
          return {
            id: foundFeed.id,
            title: foundFeed.text,
            loc: foundFeed.location || "Kawasan Sekitar",
            img: foundFeed.img || "",
            thumbnail: foundFeed.thumbnail,
            mediaType: foundFeed.mediaType,
            caption: foundFeed.text,
            createdAt: foundFeed.time,
            name: foundFeed.name,
            user: foundFeed.user,
            email: foundFeed.email,
            init: foundFeed.init,
            avatar: foundFeed.avatar,
            isMyPost: isMyPost(foundFeed),
          };
        }
        const foundPost = posts.find((p) => p.id === id && !deletedIds.has(p.id));
        if (foundPost) return foundPost;
        return null;
      })
      .filter((item): item is PostItem => item !== null);
  }, [savedPostIds, feed, posts]);

  // Mengambil reaksi emoji aktif milik pengguna saat ini pada sebuah komentar
  const getResolvedCommentReaction = useCallback(
    (postId: string, comment: CommentItem): ReactionType | undefined => {
      const reactionKey = `${postId}::${comment.id}`;
      const localReaction = commentUserReactions[reactionKey];
      if (localReaction) return localReaction;
      if (comment.userReaction) return comment.userReaction;

      const userId1 = (currentUser?.email || "").trim().toLowerCase().replace(/\./g, "_").replace(/[@#$\[\]]/g, "_");
      const userId2 = (currentUser?.uid || "").trim().toLowerCase().replace(/\./g, "_").replace(/[@#$\[\]]/g, "_");
      const userId1Raw = (currentUser?.email || "").trim().replace(/\./g, "_").replace(/[@#$\[\]]/g, "_");
      const userId2Raw = (currentUser?.uid || "").trim().replace(/\./g, "_").replace(/[@#$\[\]]/g, "_");

      const map = comment.userReactions;
      if (map && typeof map === "object") {
        const serverReaction =
          (userId1Raw && map[userId1Raw]) ||
          (userId2Raw && map[userId2Raw]) ||
          (userId1 && map[userId1]) ||
          (userId2 && map[userId2]);
        if (serverReaction) return serverReaction as ReactionType;
        if (Object.keys(map).length > 0) return undefined;
      }

      return comment.isLiked ? "❤️" : undefined;
    },
    [commentUserReactions, currentUser?.email, currentUser?.uid]
  );

  // Handler Reaksi Emoji & Like pada Komentar (❤️, 😆, 🥲, 😱, 😡) — Wajib Login Google
  const handleCommentReaction = (commentId: string, reaction: ReactionType | null) => {
    if (!activeCommentItem) return;
    if (!requireLogin("comment", "Masuk dengan Akun Google terlebih dahulu untuk memberi reaksi pada komentar warga.")) {
      return;
    }
    const target = (activeCommentItem.comments || []).find((comm) => comm.id === commentId);
    if (!target) return;

    const previousReaction = getResolvedCommentReaction(activeCommentItem.id, target) || null;
    const isNowLiked = Boolean(reaction);
    const reactionKey = `${activeCommentItem.id}::${commentId}`;

    setCommentUserReactions((prev) => {
      const next = { ...prev };
      if (reaction) {
        next[reactionKey] = reaction;
      } else {
        delete next[reactionKey];
      }
      return next;
    });

    const userIdentifier = currentUser?.email || currentUser?.uid || userName || "warga_kareba";
    const safeKey = userIdentifier.trim().replace(/\./g, "_").replace(/[@#$\[\]]/g, "_");

    const applyCommentReactionUpdate = (comm: CommentItem): CommentItem => {
      if (comm.id !== commentId) return comm;
      const curLikes = comm.likes ?? 0;
      const updatedReactions: Record<string, number> = { ...(comm.reactions || {}) };
      const explicitTotal = Object.values(updatedReactions).reduce((a, b) => a + b, 0);
      if (curLikes > explicitTotal) {
        updatedReactions["❤️"] = (updatedReactions["❤️"] || 0) + (curLikes - explicitTotal);
      }

      if (previousReaction && updatedReactions[previousReaction]) {
        updatedReactions[previousReaction] = Math.max(0, updatedReactions[previousReaction] - 1);
        if (updatedReactions[previousReaction] === 0) {
          delete updatedReactions[previousReaction];
        }
      }

      if (reaction) {
        updatedReactions[reaction] = (updatedReactions[reaction] || 0) + 1;
      }

      const updatedUserReactions: Record<string, string> = { ...(comm.userReactions || {}) };
      if (safeKey) {
        if (reaction) {
          updatedUserReactions[safeKey] = reaction;
        } else {
          delete updatedUserReactions[safeKey];
        }
      }

      let newLikes = curLikes;
      if (!previousReaction && reaction) {
        newLikes = curLikes + 1;
      } else if (previousReaction && !reaction) {
        newLikes = Math.max(0, curLikes - 1);
      }

      return {
        ...comm,
        isLiked: isNowLiked,
        likes: newLikes,
        reactions: updatedReactions,
        userReactions: updatedUserReactions,
        userReaction: reaction || undefined,
      };
    };

    const updatedComments = (activeCommentItem.comments || []).map(applyCommentReactionUpdate);

    setFeed((prevFeed) =>
      prevFeed.map((item) => {
        if (item.id === activeCommentItem.id) {
          return {
            ...item,
            comments: (item.comments || []).map(applyCommentReactionUpdate),
          };
        }
        return item;
      })
    );

    setActiveCommentItem((prev) =>
      prev
        ? {
            ...prev,
            comments: updatedComments,
          }
        : null
    );

    toggleCommentLikeInFirestore(activeCommentItem.id, commentId, isNowLiked, userIdentifier, reaction);
  };

  // Handler Balas Komentar (Wajib Login Google)
  const handleReplyComment = (targetComment: CommentItem, resolvedRootId?: string) => {
    if (!requireLogin("comment", "Masuk dengan Akun Google terlebih dahulu untuk membalas komentar warga.")) {
      return;
    }
    const cleanTarget = (targetComment.user || "").trim().replace(/^@+/, "");
    const rootId = resolvedRootId || targetComment.parentId || targetComment.id;
    setReplyingTo({
      commentId: targetComment.id,
      rootId,
      user: cleanTarget || targetComment.user,
    });
    setCommentInputText(cleanTarget ? `@${cleanTarget} ` : "");
    setTimeout(() => {
      const inputEl = document.getElementById("comment-input-field");
      if (inputEl) {
        inputEl.focus();
      }
    }, 20);
  };

  // Mengelompokkan komentar utama beserta balasan-balasannya (2 level agar rapi di layar HP)
  const groupCommentsIntoThreads = useCallback((comments: CommentItem[]) => {
    const list = Array.isArray(comments) ? comments : [];
    const byId = new Map<string, CommentItem>();
    for (const c of list) {
      if (c && c.id) byId.set(c.id, c);
    }

    // Tahap 1: Tentukan root untuk komentar yang memiliki parentId eksplisit
    const resolvedRootById = new Map<string, string>();
    const resolveExplicitRoot = (c: CommentItem): string | null => {
      if (!c.parentId || !byId.has(c.parentId)) return null;
      let curr: CommentItem | undefined = byId.get(c.parentId);
      const visited = new Set<string>([c.id]);
      let rootId = c.parentId;
      while (curr) {
        if (visited.has(curr.id)) break;
        visited.add(curr.id);
        rootId = curr.id;
        if (curr.parentId && byId.has(curr.parentId)) {
          curr = byId.get(curr.parentId);
        } else {
          break;
        }
      }
      return rootId;
    };

    for (const c of list) {
      const explicitRoot = resolveExplicitRoot(c);
      if (explicitRoot) {
        resolvedRootById.set(c.id, explicitRoot);
      }
    }

    // Tahap 2: Fallback untuk komentar lama tanpa parentId yang diawali @username
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (resolvedRootById.has(c.id)) continue;
      if (c.parentId) continue; // Parent aslinya sudah terhapus -> jadi komentar utama (yatim terpromosi)
      const mentionMatch = (c.text || "").trim().match(/^@([A-Za-z0-9_.-]+)/);
      if (!mentionMatch) continue;
      const targetLower = mentionMatch[1].toLowerCase();
      for (let j = i - 1; j >= 0; j--) {
        const prev = list[j];
        const prevUserLower = (prev.user || "").trim().replace(/^@+/, "").toLowerCase();
        if (prevUserLower && prevUserLower === targetLower) {
          const parentRoot = resolvedRootById.get(prev.id) || prev.id;
          resolvedRootById.set(c.id, parentRoot);
          break;
        }
      }
    }

    const threads: Array<{ comment: CommentItem; replies: CommentItem[] }> = [];
    const threadMap = new Map<string, { comment: CommentItem; replies: CommentItem[] }>();

    for (const c of list) {
      if (!resolvedRootById.has(c.id)) {
        const entry = { comment: c, replies: [] as CommentItem[] };
        threads.push(entry);
        threadMap.set(c.id, entry);
      }
    }

    for (const c of list) {
      const rootId = resolvedRootById.get(c.id);
      if (rootId) {
        const targetThread = threadMap.get(rootId);
        if (targetThread) {
          targetThread.replies.push(c);
        } else {
          threads.push({ comment: c, replies: [] });
        }
      }
    }

    return threads;
  }, []);

  const activeCommentThreads = useMemo(() => {
    return groupCommentsIntoThreads(activeCommentItem?.comments || []);
  }, [activeCommentItem?.comments, groupCommentsIntoThreads]);

  const renderCommentWithMentions = (rawText: string) => {
    const text = rawText || "";
    const mentionRegex = /(^|\s)(@[A-Za-z0-9_.-]+)/g;
    const parts: React.ReactNode[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = mentionRegex.exec(text)) !== null) {
      const fullIndex = match.index;
      const leadingSpace = match[1] || "";
      const mention = match[2];
      const mentionStart = fullIndex + leadingSpace.length;

      if (mentionStart > lastIndex) {
        parts.push(text.slice(lastIndex, mentionStart));
      }
      parts.push(
        <span key={`mention-${mentionStart}`} className="font-extrabold text-emerald-400">
          {mention}
        </span>
      );
      lastIndex = mentionStart + mention.length;
    }

    if (lastIndex < text.length) {
      parts.push(text.slice(lastIndex));
    }

    return parts.length > 0 ? parts : text;
  };

  // Handler Hapus Komentar (pemilik komentar atau pemilik postingan)
  const handleDeleteComment = (commentId: string) => {
    if (!activeCommentItem || !currentUser) return;
    const targetComment = (activeCommentItem.comments || []).find((comm) => comm.id === commentId);
    if (!targetComment) return;
    const canDelete = targetComment.user === userName || isMyPost(activeCommentItem);
    if (!canDelete) {
      showToast("Anda hanya dapat menghapus komentar sendiri atau komentar di postingan Anda.");
      return;
    }
    const remainingComments = (activeCommentItem.comments || []).filter((comm) => comm.id !== commentId);

    setFeed((prevFeed) =>
      prevFeed.map((item) => {
        if (item.id === activeCommentItem.id) {
          return {
            ...item,
            comments: remainingComments,
          };
        }
        return item;
      })
    );
    setActiveCommentItem((prev) =>
      prev
        ? {
            ...prev,
            comments: remainingComments,
          }
        : null
    );
    setStats((prev) => ({
      ...prev,
      komentar: Math.max(0, prev.komentar - 1),
    }));
    showToast("Komentar berhasil dihapus");

    // Simpan perubahan ke Firestore secara transaksional agar komentar lain tidak tertimpa
    deleteCommentFromFirestore(activeCommentItem.id, commentId);
  };

  // Handler Kirim Komentar Baru (Wajib Login Google)
  const handleSubmitComment = () => {
    if (currentBanStatus.isBanned) {
      showToast("Tabe' akun Anda telah ditangguhkan karena melanggar aturan komunitas.");
      return;
    }
    if (!requireLogin("comment", "Masuk dengan Akun Google terlebih dahulu untuk mengirim komentar.")) {
      return;
    }
    if (!commentInputText.trim() || !activeCommentItem) return;
    const text = commentInputText.trim();

    // Filter Kata Jorok / Asusila / Makian pada komentar (100% Gratis)
    const commentCheck = checkContentModeration(text);
    if (!commentCheck.isClean) {
      showToast(`Komentar ditolak: Mengandung kata tidak pantas ("${commentCheck.flaggedWord}"). Mohon gunakan bahasa yang santun.`);
      return;
    }

    const newComment: CommentItem = {
      id: `c-${Date.now()}`,
      user: userName,
      text: text,
      time: "Baru saja",
      likes: 0,
      isLiked: false,
      ...(replyingTo
        ? {
            parentId: replyingTo.rootId,
            replyToUser: replyingTo.user,
          }
        : {}),
    };

    setFeed((prev) =>
      prev.map((item) =>
        item.id === activeCommentItem.id
          ? {
              ...item,
              comments: [...(item.comments || []), newComment],
            }
          : item
      )
    );
    setActiveCommentItem((prev) =>
      prev
        ? {
            ...prev,
            comments: [...(prev.comments || []), newComment],
          }
        : null
    );
    setCommentInputText("");
    setReplyingTo(null);
    setStats((prev) => ({ ...prev, komentar: prev.komentar + 1 }));
    showToast(replyingTo ? "Balasan komentar terkirim!" : "Komentar terkirim!");

    // Simpan komentar ke Firestore database
    addCommentToFirestore(activeCommentItem.id, newComment);
  };

  // Deteksi kata jorok / asusila / kasar secara real-time pada form postingan (100% Gratis)
  const moderationWarning = useMemo(() => {
    if (!description.trim() && !selectedLocation.trim()) return null;
    const descCheck = checkContentModeration(description);
    if (!descCheck.isClean) {
      return descCheck;
    }
    const locCheck = checkContentModeration(selectedLocation);
    if (!locCheck.isClean) {
      return locCheck;
    }
    return null;
  }, [description, selectedLocation]);

  // Cek apakah ketiga syarat (media, deskripsi minimal 99 huruf, lokasi) sudah terisi lengkap dan bersih dari kata terlarang
  const isPublishReady =
    Boolean(selectedImage) &&
    description.trim().length >= 99 &&
    selectedLocation.trim().length > 0 &&
    !moderationWarning;

  // Fungsi Posting Baru ke Feed & Postingan Kamu
  const handleCreatePost = () => {
    if (currentBanStatus.isBanned) {
      showToast("Tabe' akun Anda telah ditangguhkan karena melanggar aturan komunitas.");
      return;
    }
    if (!currentUser) {
      setLoginRedirectMessage("Silakan masuk dengan Akun Google terlebih dahulu untuk menerbitkan kabar.");
      setIsLoginModalOpen(true);
      return;
    }
    if (!selectedImage) {
      showToast("Pilih foto atau video terlebih dahulu!");
      return;
    }
    if (description.trim().length < 99) {
      showToast(`Deskripsi kabar minimal 99 huruf baru bisa dibagikan! (Saat ini: ${description.trim().length} huruf)`);
      return;
    }
    if (!selectedLocation.trim()) {
      showToast("Isi lokasi kabar terlebih dahulu!");
      return;
    }

    // Pos pemeriksaan moderasi kata jorok, porno, dan kasar (100% Gratis)
    if (moderationWarning && !moderationWarning.isClean) {
      showToast(`Ditolak: ${moderationWarning.reason} Terdeteksi: "${moderationWarning.flaggedWord}".`);
      return;
    }
    const checkDesc = checkContentModeration(description);
    if (!checkDesc.isClean) {
      showToast(`Ditolak: ${checkDesc.reason} Dilarang menggunakan kata "${checkDesc.flaggedWord}".`);
      return;
    }
    const checkLoc = checkContentModeration(selectedLocation);
    if (!checkLoc.isClean) {
      showToast(`Ditolak: Lokasi mengandung kata tidak pantas ("${checkLoc.flaggedWord}").`);
      return;
    }

    // Ambil snapshot data form saat tombol diklik (gunakan hasil kompresi jika bertipe foto)
    const snapshotImages = [...selectedImages];
    const mediaToUpload =
      selectedMediaType === "image" &&
      typeof selectedImage === "string" &&
      selectedImage.startsWith("data:")
        ? selectedImage
        : selectedFile || selectedImage;
    const initialMediaUrl = snapshotImages[0] || selectedImage;
    const initialThumbnailUrl = selectedThumbnail || (selectedMediaType === "image" ? initialMediaUrl : undefined);
    const currentMediaType = selectedMediaType;
    const finalDesc = description.trim().slice(0, 3000);
    const finalLoc = selectedLocation.trim().slice(0, 30);
    const postTitle = finalDesc.split("\n")[0].slice(0, 24) || "Momen Spesial";
    const feedId = `kareba-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const postId = feedId;

    // LANGSUNG KOSONGKAN FORM (Media, Deskripsi, dan Lokasi HILANG SEKETIKA agar bisa langsung posting lagi)
    setSelectedImages([]);
    setSelectedFile(null);
    setSelectedThumbnail(null);
    setSelectedVideoDuration(null);
    setDescription("");
    setSelectedLocation("");
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (photoGalleryInputRef.current) photoGalleryInputRef.current.value = "";
    if (addMorePhotosInputRef.current) addMorePhotosInputRef.current.value = "";
    if (videoInputRef.current) videoInputRef.current.value = "";
    if (thumbnailInputRef.current) thumbnailInputRef.current.value = "";

    setUploadingItem({
      title: postTitle,
      thumbnail: initialThumbnailUrl || (typeof initialMediaUrl === "string" ? initialMediaUrl : undefined),
      mediaType: currentMediaType,
    });
    setUploadStatus("uploading");

    // PROSES UPLOAD DI LATAR BELAKANG (Indikator di bawah papan tombol)
    setUploadingCount((prev) => prev + 1);

    (async () => {
      let finalMediaUrl = initialMediaUrl;
      let finalImages: string[] = currentMediaType === "image" ? [...snapshotImages] : [];
      let finalThumbnailUrl = initialThumbnailUrl;
      let uploadedFileId: string | undefined;
      let uploadedFileIds: string[] = [];
      let uploadedThumbFileId: string | undefined;

      try {
        if (currentMediaType === "image" && snapshotImages.length > 0) {
          const uploadResults = await Promise.all(
            snapshotImages.map((imgSrc, idx) =>
              uploadToImageKit(imgSrc, `kareba_${Date.now()}_${idx + 1}.jpg`)
            )
          );
          finalImages = uploadResults.map((res, idx) => (res && res.url ? res.url : snapshotImages[idx]));
          uploadedFileIds = uploadResults
            .map((res) => res?.fileId)
            .filter((id): id is string => Boolean(id));
          finalMediaUrl = finalImages[0] || initialMediaUrl;
          uploadedFileId = uploadedFileIds[0];
          finalThumbnailUrl = finalMediaUrl;
        } else {
          // Unggah video utama ke ImageKit CDN
          const uploadRes = await uploadToImageKit(
            mediaToUpload,
            `kareba_${Date.now()}.mp4`
          );
          if (uploadRes && uploadRes.url) {
            finalMediaUrl = uploadRes.url;
            uploadedFileId = uploadRes.fileId;
            if (!finalThumbnailUrl && uploadRes.thumbnailUrl) {
              finalThumbnailUrl = uploadRes.thumbnailUrl;
            }
          }

          // Jika video memiliki cover thumbnail terpisah
          if (initialThumbnailUrl && initialThumbnailUrl.startsWith("data:")) {
            const thumbRes = await uploadToImageKit(
              initialThumbnailUrl,
              `thumb_${Date.now()}.jpg`
            );
            if (thumbRes && thumbRes.url) {
              finalThumbnailUrl = thumbRes.url;
              uploadedThumbFileId = thumbRes.fileId;
            }
          }
        }
      } catch (err) {
        console.warn("Gagal unggah ke ImageKit, menggunakan cache lokal:", err);
      }

      const activeAuthorUid = currentUser?.uid || auth.currentUser?.uid || (typeof window !== "undefined" ? localStorage.getItem("karebata_active_uid") : "") || "";
      const activeAuthorEmail = (currentUser?.email || auth.currentUser?.email || (typeof window !== "undefined" ? localStorage.getItem("karebata_active_email") : "") || "").toLowerCase();
      const needsApproval = Boolean(appConfig.requirePostApproval) && !isUserAdmin(activeAuthorEmail || currentUser?.email);
      const initialApprovalStatus: "approved" | "pending" = needsApproval ? "pending" : "approved";

      // KABAR BARU MUNCUL DI FEED & KABAR KAMU SETELAH PROSES UNGGAH 100% SELESAI
      const newFeedItem: FeedItem = {
        id: feedId,
        user: userName,
        init: initial,
        name: userName,
        authorUid: activeAuthorUid,
        email: activeAuthorEmail,
        avatar: undefined,
        time: "Baru saja",
        text: finalDesc || "Momen spesial hari ini",
        img: finalMediaUrl,
        images: currentMediaType === "image" && finalImages.length > 0 ? finalImages : undefined,
        thumbnail: finalThumbnailUrl,
        fileId: uploadedFileId,
        fileIds: currentMediaType === "image" && uploadedFileIds.length > 0 ? uploadedFileIds : undefined,
        thumbFileId: uploadedThumbFileId,
        mediaType: currentMediaType,
        like: 0,
        isLiked: false,
        location: finalLoc || undefined,
        comments: [],
        isMyPost: true,
        payoutMethod: myPayoutMethod || "bank",
        bankName: myBankName || undefined,
        bankAccountNumber: myBankAccountNumber || undefined,
        bankAccountName: myBankAccountName || undefined,
        danaNumber: myDanaNumber || undefined,
        danaName: myDanaName || undefined,
        qrisUrl: myQrisUrl || undefined,
        isAdminPost: isUserAdmin(currentUser?.email),
        approvalStatus: initialApprovalStatus,
      };

      const newPostItem: PostItem = {
        id: postId,
        title: postTitle,
        loc: finalLoc || "Sulawesi Tengah",
        img: finalMediaUrl,
        images: currentMediaType === "image" && finalImages.length > 0 ? finalImages : undefined,
        thumbnail: finalThumbnailUrl,
        fileId: uploadedFileId,
        fileIds: currentMediaType === "image" && uploadedFileIds.length > 0 ? uploadedFileIds : undefined,
        thumbFileId: uploadedThumbFileId,
        mediaType: currentMediaType,
        caption: finalDesc,
        createdAt: "Baru saja",
        name: userName,
        authorUid: activeAuthorUid,
        email: activeAuthorEmail,
        user: userName,
        init: initial,
        isMyPost: true,
        createdAtTimestamp: Date.now(),
        payoutMethod: myPayoutMethod || "bank",
        bankName: myBankName || undefined,
        bankAccountNumber: myBankAccountNumber || undefined,
        bankAccountName: myBankAccountName || undefined,
        danaNumber: myDanaNumber || undefined,
        danaName: myDanaName || undefined,
        qrisUrl: myQrisUrl || undefined,
        isAdminPost: isUserAdmin(currentUser?.email),
        approvalStatus: initialApprovalStatus,
      };

      setFeed((prev) => [newFeedItem, ...prev]);
      setPosts((prev) => [newPostItem, ...prev]);

      // Tambahkan ke papan teks berjalan hanya jika langsung tayang (tidak menunggu persetujuan admin)
      if (!needsApproval) {
        const newBulletin: BulletinItem = {
          id: `b-${Date.now()}`,
          category: "KABAR BARU",
          text: `@${userName}: ${postTitle} — ${finalDesc.slice(0, 90)}`,
          location: finalLoc || "Kawasan Sekitar",
          time: "Baru saja",
        };
        setBulletins((prev) => [newBulletin, ...prev]);
      }

      // Auto-scroll carousel Kabar Kamu ke paling depan agar kartu langsung kelihatan
      setTimeout(() => {
        carouselRef.current?.scrollTo({ left: 0, behavior: "smooth" });
      }, 100);

      // Simpan ke Firestore proyek pribadi di cloud agar langsung tersinkron ke semua HP
      await savePostToFirestore(newFeedItem, newPostItem);

      // Hentikan status loading di bawah tombol
      setUploadingCount((prev) => Math.max(0, prev - 1));
      setUploadStatus("idle");
      setUploadingItem(null);

      // Set kartu notifikasi kabar berhasil diunggah (otomatis hilang setelah 3.5 detik)
      if (uploadSuccessTimeoutRef.current) {
        clearTimeout(uploadSuccessTimeoutRef.current);
      }
      setLastUploadedPost({
        id: feedId,
        title: postTitle,
        img: finalMediaUrl,
        thumbnail: finalThumbnailUrl,
        mediaType: currentMediaType,
        approvalStatus: initialApprovalStatus,
      });

      if (needsApproval) {
        showToast("Kabar berhasil dikirim & menunggu persetujuan admin sebelum tayang.");
      }

      uploadSuccessTimeoutRef.current = setTimeout(() => {
        setLastUploadedPost(null);
      }, 4500);

      if (!needsApproval) {
        // Beri efek highlight pada kabar baru di feed
        setHighlightedPostId(feedId);
        setHighlightSource("new_upload");

        // Scroll halus layar ke postingan yang baru saja berhasil diunggah
        setTimeout(() => {
          const newPostElement = document.getElementById(`feed-post-${feedId}`);
          if (newPostElement) {
            newPostElement.scrollIntoView({ behavior: "smooth", block: "center" });
          }
        }, 300);
      }

      // Hilangkan status highlight setelah 8 detik
      setTimeout(() => {
        setHighlightedPostId((cur) => (cur === feedId ? null : cur));
      }, 8000);
    })();
  };

  const handlePasteIntoComposer = async (target: "text" | "media") => {
    const pasted = await readTextFromClipboard();
    if (pasted === null) {
      showToast("Tekan lama di kotak teks lalu pilih Tempel.");
      const targetId = target === "text" ? "text-post-textarea" : "post-description-input";
      document.getElementById(targetId)?.focus();
      return;
    }
    const clean = pasted.trim();
    if (!clean) {
      showToast("Papan klip kosong, belum ada teks yang disalin.");
      return;
    }
    if (target === "text") {
      setTextPostContent((prev) => {
        const prefix = prev.trim() ? `${prev.trimEnd()}\n` : "";
        return `${prefix}${clean}`.slice(0, 3000);
      });
    } else {
      setDescription((prev) => {
        const prefix = prev.trim() ? `${prev.trimEnd()}\n` : "";
        return `${prefix}${clean}`.slice(0, 3000);
      });
    }
    showToast("Teks berhasil ditempel!");
  };

  // Handler Publikasi Papan Teks Kabar Warga (maks. 3000 huruf)
  const handleCreateTextPost = async () => {
    if (currentBanStatus.isBanned) {
      showToast("Tabe' akun Anda telah ditangguhkan karena melanggar aturan komunitas.");
      return;
    }
    if (!currentUser) {
      setLoginRedirectMessage("Silakan masuk dengan Akun Google terlebih dahulu untuk menerbitkan kabar.");
      setIsLoginModalOpen(true);
      return;
    }

    const trimmedText = textPostContent.trim().slice(0, 3000);
    const trimmedLoc = textPostLocation.trim().slice(0, 30);
    if (!trimmedText) {
      showToast("Tulis kabar Anda terlebih dahulu!");
      return;
    }
    if (trimmedText.length < 99) {
      showToast(`Teks kabar minimal 99 huruf baru bisa dibagikan! (Saat ini: ${trimmedText.length} huruf, kurang ${99 - trimmedText.length})`);
      return;
    }
    if (!trimmedLoc) {
      showToast("Isi lokasi kabar Anda terlebih dahulu!");
      return;
    }

    // Periksa moderasi bahasa santun
    const checkText = checkContentModeration(trimmedText);
    if (!checkText.isClean) {
      showToast(`Ditolak: ${checkText.reason} Dilarang menggunakan kata "${checkText.flaggedWord}".`);
      return;
    }
    const checkLoc = checkContentModeration(textPostLocation);
    if (!checkLoc.isClean) {
      showToast(`Ditolak: Lokasi mengandung kata tidak pantas ("${checkLoc.flaggedWord}").`);
      return;
    }

    setIsPublishingTextPost(true);

    const finalLoc = textPostLocation.trim().slice(0, 30);
    const postTitle = trimmedText.split("\n")[0].slice(0, 24) || "Kabar Warga";
    const feedId = `kareba-text-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const postId = feedId;

    // Bersihkan formulir teks dan tutup modal
    setTextPostContent("");
    setTextPostLocation("");
    setIsTextPostModalOpen(false);

    const activeAuthorUid = currentUser?.uid || auth.currentUser?.uid || (typeof window !== "undefined" ? localStorage.getItem("karebata_active_uid") : "") || "";
    const activeAuthorEmail = (currentUser?.email || auth.currentUser?.email || (typeof window !== "undefined" ? localStorage.getItem("karebata_active_email") : "") || "").toLowerCase();
    const needsApproval = Boolean(appConfig.requirePostApproval) && !isUserAdmin(activeAuthorEmail || currentUser?.email);
    const initialApprovalStatus: "approved" | "pending" = needsApproval ? "pending" : "approved";

    const newFeedItem: FeedItem = {
      id: feedId,
      user: userName,
      init: initial,
      name: userName,
      authorUid: activeAuthorUid,
      email: activeAuthorEmail,
      avatar: undefined,
      time: "Baru saja",
      text: trimmedText,
      img: "",
      mediaType: "image",
      like: 0,
      isLiked: false,
      location: finalLoc || undefined,
      comments: [],
      isMyPost: true,
      createdAtTimestamp: Date.now(),
      payoutMethod: myPayoutMethod || "bank",
      bankName: myBankName || undefined,
      bankAccountNumber: myBankAccountNumber || undefined,
      bankAccountName: myBankAccountName || undefined,
      danaNumber: myDanaNumber || undefined,
      danaName: myDanaName || undefined,
      qrisUrl: myQrisUrl || undefined,
      isAdminPost: isUserAdmin(currentUser?.email),
      approvalStatus: initialApprovalStatus,
    };

    const newPostItem: PostItem = {
      id: postId,
      title: postTitle,
      loc: finalLoc || "Sulawesi Tengah",
      img: "",
      caption: trimmedText,
      createdAt: "Baru saja",
      name: userName,
      authorUid: activeAuthorUid,
      email: activeAuthorEmail,
      user: userName,
      init: initial,
      isMyPost: true,
      createdAtTimestamp: Date.now(),
      payoutMethod: myPayoutMethod || "bank",
      bankName: myBankName || undefined,
      bankAccountNumber: myBankAccountNumber || undefined,
      bankAccountName: myBankAccountName || undefined,
      danaNumber: myDanaNumber || undefined,
      danaName: myDanaName || undefined,
      qrisUrl: myQrisUrl || undefined,
      isAdminPost: isUserAdmin(currentUser?.email),
      approvalStatus: initialApprovalStatus,
    };

    setFeed((prev) => [newFeedItem, ...prev]);
    setPosts((prev) => [newPostItem, ...prev]);

    // Tambahkan ke running text hanya jika langsung tayang (tidak menunggu persetujuan admin)
    if (!needsApproval) {
      const newBulletin: BulletinItem = {
        id: `b-${Date.now()}`,
        category: "KABAR WARGA",
        text: `@${userName}: ${postTitle} — ${trimmedText.slice(0, 90)}`,
        location: finalLoc || "Kawasan Sekitar",
        time: "Baru saja",
      };
      setBulletins((prev) => [newBulletin, ...prev]);
    }

    // Auto-scroll carousel Kabar Kamu ke paling depan
    setTimeout(() => {
      carouselRef.current?.scrollTo({ left: 0, behavior: "smooth" });
    }, 100);

    try {
      await savePostToFirestore(newFeedItem, newPostItem);
      showToast(
        needsApproval
          ? "Kabar teks berhasil dikirim & menunggu persetujuan admin sebelum tayang."
          : "Kabar teks berhasil dibagikan!"
      );
    } catch {
      showToast("Kabar teks tersimpan lokal.");
    } finally {
      setIsPublishingTextPost(false);
    }

    if (!needsApproval) {
      // Scroll ke postingan baru di feed
      setTimeout(() => {
        const newEl = document.getElementById(`feed-post-${feedId}`);
        if (newEl) {
          newEl.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }, 300);
    }
  };

  // Bagikan post
  const handleShare = (text: string, postId?: string) => {
    const shareUrl = postId ? buildPostShareUrl(postId) : window.location.href;
    if (navigator.share) {
      navigator
        .share({
          title: "Kareba'Ta",
          text: text,
          url: shareUrl,
        })
        .catch(() => {});
    } else {
      navigator.clipboard.writeText(`${text} - ${shareUrl}`);
      showToast("Tautan kabar berhasil disalin!");
    }
    if (postId) {
      handlePostShared(postId);
    }
  };

  // Laporkan postingan - Wajib Login Google
  const handleReportPost = (postId: string, user: string, text?: string) => {
    if (!requireLogin("report", "Masuk dengan Akun Google terlebih dahulu untuk melaporkan kabar ini.")) {
      return;
    }
    setReportPostData({ id: postId, user, text });
    setReportReason("");
    setReportDetails("");
    setReportSuccessInfo(null);
  };

  const handleUnhidePost = (postId: string) => {
    setHiddenPostIds((prev) => {
      const updated = prev.filter((id) => id !== postId);
      try {
        localStorage.setItem("karebata_hidden_posts", JSON.stringify(updated));
      } catch (e) {
        console.warn("Gagal simpan hidden posts:", e);
      }
      return updated;
    });
    showToast("Postingan kembali ditampilkan di linimasa Anda");
  };

  const handleConfirmReport = () => {
    if (!reportPostData) return;
    if (!reportReason) {
      showToast("Pilih salah satu alasan pelaporan terlebih dahulu.");
      return;
    }
    const targetUser = reportPostData.user;
    const reportedPostId = reportPostData.id;
    const reportItem: ReportItem = {
      id: `rep-${Date.now()}`,
      postId: reportedPostId,
      targetUser: reportPostData.user,
      postText: reportPostData.text || "",
      reason: reportReason,
      details: reportDetails,
      reporterName: userName || "Warga",
      status: "pending",
      createdAt: Date.now(),
      timeString: "Baru saja",
    };
    submitReportToFirestore(reportItem);

    // Langsung sembunyikan postingan dari layar pelapor seketika (seperti di Instagram / Facebook)
    setHiddenPostIds((prev) => {
      const updated = Array.from(new Set([...prev, reportedPostId]));
      try {
        localStorage.setItem("karebata_hidden_posts", JSON.stringify(updated));
      } catch (e) {
        console.warn("Gagal simpan hidden posts:", e);
      }
      return updated;
    });

    // Pindah ke tampilan konfirmasi sukses pelaporan
    setReportSuccessInfo({ targetUser, postId: reportedPostId });
  };

  // FUNGSI PENGHAPUSAN SINKRON: Menghapus berita dari Feed DAN Kartu Kabar Kamu sekaligus
  const handleExecuteDeletePost = (
    targetId: string,
    mediaUrl?: string,
    fileId?: string,
    thumbFileId?: string
  ) => {
    // 1. Temukan postingan target untuk menyinkronkan ID dan URL medianya
    const feedMatch = feed.find((f) => f.id === targetId || (mediaUrl && f.img === mediaUrl));
    const postMatch = posts.find((p) => p.id === targetId || (mediaUrl && p.img === mediaUrl));
    const targetMedia = mediaUrl || feedMatch?.img || postMatch?.img;
    const allMatchingIds = new Set<string>([targetId]);
    if (feedMatch) allMatchingIds.add(feedMatch.id);
    if (postMatch) allMatchingIds.add(postMatch.id);

    // Validasi Keamanan: HANYA pemilik sah postingan (atau admin di dashboard admin) yang boleh menghapus!
    const targetPost = feedMatch || postMatch;
    const isOwner = targetPost ? isMyPost(targetPost) : false;
    const isAdminDashboard = viewMode === "admin" && isUserAdmin(currentUser?.email);

    if (!isOwner && !isAdminDashboard) {
      showToast("Anda tidak memiliki izin untuk menghapus postingan akun lain.");
      setPostToDelete(null);
      return;
    }

    // Tandai permanen di daftar deleted posts agar tidak pernah muncul lagi dari sinkronisasi apapun
    try {
      const storedDeleted: string[] = JSON.parse(localStorage.getItem("karebata_deleted_posts") || "[]");
      allMatchingIds.forEach((id) => {
        if (!storedDeleted.includes(id)) storedDeleted.push(id);
      });
      localStorage.setItem("karebata_deleted_posts", JSON.stringify(storedDeleted));
    } catch {}

    // 2. Hapus seketika dari daftar Feed Beranda & sync langsung ke memori lokal
    setFeed((prev) => {
      const updated = prev.filter((item) => !allMatchingIds.has(item.id) && (!targetMedia || item.img !== targetMedia));
      try {
        localStorage.setItem("karebata_local_feed", JSON.stringify(updated));
      } catch {}
      return updated;
    });

    // 3. Hapus seketika dari deretan Kartu Kabar Kamu & sync langsung ke memori lokal
    setPosts((prev) => {
      const updated = prev.filter((item) => !allMatchingIds.has(item.id) && (!targetMedia || item.img !== targetMedia));
      try {
        localStorage.setItem("karebata_user_posts", JSON.stringify(updated));
      } catch {}
      return updated;
    });

    // 4. Hapus seketika dari daftar postingan tersimpan (Bookmarks) & sync langsung ke memori lokal
    setSavedPostIds((prev) => {
      const updated = prev.filter((id) => !allMatchingIds.has(id));
      try {
        localStorage.setItem("karebata_saved_posts", JSON.stringify(updated));
      } catch {}
      return updated;
    });

    // 5. Tutup modal detail layar penuh jika postingan yang dihapus sedang terbuka
    if (
      activeDetailPost &&
      (allMatchingIds.has(activeDetailPost.id) || (targetMedia && activeDetailPost.img === targetMedia))
    ) {
      setActiveDetailPost(null);
    }

    // 6. Hapus dari Firestore permanen
    allMatchingIds.forEach((id) => {
      deletePostFromFirestore(id);
    });

    // 7. Hapus semua file gambar/video dari penyimpanan ImageKit CDN
    const fileIdsToDelete = new Set<string>();
    const targetFileId = fileId || feedMatch?.fileId || postMatch?.fileId;
    if (targetFileId) fileIdsToDelete.add(targetFileId);
    (feedMatch?.fileIds || []).forEach((id) => { if (id) fileIdsToDelete.add(id); });
    (postMatch?.fileIds || []).forEach((id) => { if (id) fileIdsToDelete.add(id); });
    const targetThumbFileId = thumbFileId || feedMatch?.thumbFileId || postMatch?.thumbFileId;
    if (targetThumbFileId) fileIdsToDelete.add(targetThumbFileId);
    fileIdsToDelete.forEach((fid) => {
      deleteFromImageKit(fid);
    });

    setPostToDelete(null);
    showToast("Kabar berhasil di hapus");
  };

  // FUNGSI EDIT KABAR WARGA (TEKS, FOTO/VIDEO, DAN LOKASI)
  const closeEditPostModal = () => {
    if (editingPostMediaChanged && editingPostMediaUrl && editingPostMediaUrl.startsWith("blob:")) {
      try {
        URL.revokeObjectURL(editingPostMediaUrl);
      } catch {}
    }
    setEditingPost(null);
    setEditingPostText("");
    setEditingPostLocation("");
    setEditingPostMediaUrl(null);
    setEditingPostMediaFile(null);
    setEditingPostMediaType("image");
    setEditingPostThumbnail(null);
    setEditingPostMediaChanged(false);
    setIsProcessingEditMedia(false);
    if (editMediaInputRef.current) {
      editMediaInputRef.current.value = "";
    }
  };

  const handleStartEditPost = (post: FeedItem | PostItem | (Record<string, any> & { id: string })) => {
    // Validasi Keamanan: HANYA pemilik sah postingan yang boleh mengedit
    if (!isMyPost(post as any)) {
      showToast("Anda hanya dapat mengedit kabar milik akun Anda sendiri");
      return;
    }
    const feedMatch = feed.find((f) => f.id === post.id);
    const currentText = (post as any).text || (post as any).caption || (post as any).desc || (post as any).title || "";
    const currentLoc = (post as any).location || (post as any).loc || feedMatch?.location || "";
    const currentImg = (post as any).img || feedMatch?.img || undefined;
    const currentThumb = (post as any).thumbnail || feedMatch?.thumbnail || undefined;
    const currentFileId = (post as any).fileId || feedMatch?.fileId || undefined;
    const currentThumbFileId = (post as any).thumbFileId || feedMatch?.thumbFileId || undefined;
    const isVid =
      (post as any).mediaType === "video" ||
      feedMatch?.mediaType === "video" ||
      Boolean(currentImg && (currentImg.startsWith("data:video") || currentImg.includes(".mp4")));
    const resolvedType: "image" | "video" = isVid ? "video" : "image";

    setEditingPost({
      id: post.id,
      text: currentText,
      location: currentLoc,
      img: currentImg,
      thumbnail: currentThumb,
      mediaType: currentImg ? resolvedType : undefined,
      fileId: currentFileId,
      thumbFileId: currentThumbFileId,
    });
    setEditingPostText(currentText);
    setEditingPostLocation(currentLoc);
    setEditingPostMediaUrl(currentImg || null);
    setEditingPostMediaFile(null);
    setEditingPostMediaType(resolvedType);
    setEditingPostThumbnail(currentThumb || null);
    setEditingPostMediaChanged(false);
    setActiveMenuPostId(null);
  };

  const handleEditMediaSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isVid = file.type.startsWith("video/") || /\.(mp4|mov|webm|mkv|3gp|avi)$/i.test(file.name);

    if (isVid) {
      if (file.size > MAX_VIDEO_FILE_SIZE_BYTES) {
        setVideoDurationAlert({ isOpen: true, reason: "size", fileSizeBytes: file.size });
        if (editMediaInputRef.current) editMediaInputRef.current.value = "";
        return;
      }
      setIsProcessingEditMedia(true);
      try {
        const dur = await getVideoDuration(file);
        if (dur > MAX_VIDEO_DURATION_SECONDS) {
          setIsProcessingEditMedia(false);
          setVideoDurationAlert({ isOpen: true, reason: "duration", duration: dur });
          if (editMediaInputRef.current) editMediaInputRef.current.value = "";
          return;
        }
        if (editingPostMediaChanged && editingPostMediaUrl && editingPostMediaUrl.startsWith("blob:")) {
          try {
            URL.revokeObjectURL(editingPostMediaUrl);
          } catch {}
        }
        const blobUrl = URL.createObjectURL(file);
        setEditingPostMediaFile(file);
        setEditingPostMediaUrl(blobUrl);
        setEditingPostMediaType("video");
        setEditingPostMediaChanged(true);
        const thumb = await extractVideoThumbnail(file);
        setEditingPostThumbnail(thumb);
      } catch {
        setEditingPostThumbnail(null);
      } finally {
        setIsProcessingEditMedia(false);
      }
    } else {
      setIsProcessingEditMedia(true);
      try {
        if (editingPostMediaChanged && editingPostMediaUrl && editingPostMediaUrl.startsWith("blob:")) {
          try {
            URL.revokeObjectURL(editingPostMediaUrl);
          } catch {}
        }
        const compressedUrl = await compressImageFile(file);
        setEditingPostMediaFile(null);
        setEditingPostMediaUrl(compressedUrl);
        setEditingPostMediaType("image");
        setEditingPostThumbnail(compressedUrl);
        setEditingPostMediaChanged(true);
      } catch {
        showToast("Gagal memproses foto yang dipilih");
      } finally {
        setIsProcessingEditMedia(false);
      }
    }
  };

  const handleRevertEditMedia = () => {
    if (!editingPost) return;
    if (editingPostMediaChanged && editingPostMediaUrl && editingPostMediaUrl.startsWith("blob:")) {
      try {
        URL.revokeObjectURL(editingPostMediaUrl);
      } catch {}
    }
    setEditingPostMediaUrl(editingPost.img || null);
    setEditingPostMediaFile(null);
    setEditingPostMediaType(editingPost.mediaType || "image");
    setEditingPostThumbnail(editingPost.thumbnail || null);
    setEditingPostMediaChanged(false);
    if (editMediaInputRef.current) {
      editMediaInputRef.current.value = "";
    }
  };

  const handleSavePostEdit = async () => {
    if (!editingPost) return;
    const trimmed = editingPostText.trim().slice(0, 3000);
    const trimmedLoc = editingPostLocation.trim().slice(0, 30);
    if (!trimmed) {
      showToast("Teks kabar tidak boleh kosong");
      return;
    }

    const checkText = checkContentModeration(trimmed);
    if (!checkText.isClean) {
      showToast(`Ditolak: ${checkText.reason} Dilarang menggunakan kata "${checkText.flaggedWord}".`);
      return;
    }
    if (trimmedLoc) {
      const checkLoc = checkContentModeration(trimmedLoc);
      if (!checkLoc.isClean) {
        showToast(`Ditolak: Lokasi mengandung kata tidak pantas ("${checkLoc.flaggedWord}").`);
        return;
      }
    }

    setIsSavingPostEdit(true);
    try {
      let finalImg = editingPost.img;
      let finalThumbnail = editingPost.thumbnail;
      let finalMediaType = editingPost.mediaType;
      let finalFileId = editingPost.fileId;
      let finalThumbFileId = editingPost.thumbFileId;

      if (editingPostMediaChanged && editingPostMediaUrl) {
        const mediaSource =
          editingPostMediaType === "image"
            ? editingPostMediaUrl
            : editingPostMediaFile || editingPostMediaUrl;

        const uploadRes = await uploadToImageKit(
          mediaSource,
          `kareba_edit_${Date.now()}.${editingPostMediaType === "video" ? "mp4" : "jpg"}`
        );

        if (!uploadRes || !uploadRes.url) {
          showToast("Gagal mengunggah foto/video baru. Periksa koneksi internet dan coba lagi.");
          setIsSavingPostEdit(false);
          return;
        }

        finalImg = uploadRes.url;
        finalFileId = uploadRes.fileId;
        finalMediaType = editingPostMediaType;
        finalThumbnail =
          editingPostMediaType === "image"
            ? uploadRes.url
            : uploadRes.thumbnailUrl || uploadRes.url;
        finalThumbFileId = undefined;

        if (editingPostMediaType === "video" && editingPostThumbnail && editingPostThumbnail.startsWith("data:")) {
          const thumbRes = await uploadToImageKit(
            editingPostThumbnail,
            `thumb_edit_${Date.now()}.jpg`
          );
          if (thumbRes && thumbRes.url) {
            finalThumbnail = thumbRes.url;
            finalThumbFileId = thumbRes.fileId;
          }
        }

        // Bersihkan media lama di ImageKit setelah media baru sukses terunggah
        if (editingPost.fileId && editingPost.fileId !== finalFileId) {
          deleteFromImageKit(editingPost.fileId);
        }
        if (editingPost.thumbFileId && editingPost.thumbFileId !== finalThumbFileId) {
          deleteFromImageKit(editingPost.thumbFileId);
        }
      }

      await updatePostInFirestore(editingPost.id, {
        text: trimmed,
        location: trimmedLoc,
        ...(editingPostMediaChanged
          ? {
              img: finalImg || "",
              thumbnail: finalThumbnail || "",
              mediaType: finalMediaType || "image",
              fileId: finalFileId || "",
              thumbFileId: finalThumbFileId || "",
            }
          : {}),
      });

      // 1. Update state feed utama
      setFeed((prev) => {
        const updated = prev.map((item) =>
          item.id === editingPost.id
            ? {
                ...item,
                text: trimmed,
                location: trimmedLoc || undefined,
                ...(editingPostMediaChanged
                  ? {
                      img: finalImg,
                      thumbnail: finalThumbnail,
                      mediaType: finalMediaType,
                      fileId: finalFileId,
                      thumbFileId: finalThumbFileId,
                    }
                  : {}),
                isEdited: true,
              }
            : item
        );
        try {
          localStorage.setItem("karebata_local_feed", JSON.stringify(updated));
        } catch {}
        return updated;
      });

      // 2. Update state koleksi kabar pengguna (posts)
      setPosts((prev) => {
        const updated = prev.map((item) =>
          item.id === editingPost.id
            ? {
                ...item,
                title: trimmed,
                caption: trimmed,
                desc: trimmed,
                loc: trimmedLoc || item.loc,
                ...(editingPostMediaChanged
                  ? {
                      img: finalImg || "",
                      thumbnail: finalThumbnail,
                      mediaType: finalMediaType,
                      fileId: finalFileId,
                      thumbFileId: finalThumbFileId,
                    }
                  : {}),
                isEdited: true,
              }
            : item
        );
        try {
          localStorage.setItem("karebata_user_posts", JSON.stringify(updated));
        } catch {}
        return updated;
      });

      // 3. Update activeDetailPost jika sedang terbuka
      setActiveDetailPost((prev) => {
        if (!prev || prev.id !== editingPost.id) return prev;
        return {
          ...prev,
          title: trimmed,
          caption: trimmed,
          desc: trimmed,
          loc: trimmedLoc || prev.loc,
          ...(editingPostMediaChanged
            ? {
                img: finalImg || "",
                thumbnail: finalThumbnail,
                mediaType: finalMediaType,
                fileId: finalFileId,
                thumbFileId: finalThumbFileId,
              }
            : {}),
          isEdited: true,
        };
      });

      showToast("Kabar berhasil diperbarui");
      closeEditPostModal();
    } catch (err) {
      console.error("Gagal mengedit postingan:", err);
      showToast("Gagal memperbarui kabar, silakan coba lagi");
    } finally {
      setIsSavingPostEdit(false);
    }
  };

  // JIKA SEDANG MEMBUKA HALAMAN DASBOR ADMIN TERPISAH
  if (viewMode === "admin") {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-black flex items-center justify-center">
            <div className="w-7 h-7 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          </div>
        }
      >
        <AdminDashboard
          feedPosts={feed}
          initialMenu={adminInitialMenu}
          initialPostFilter={adminInitialPostFilter}
          onBackToFeed={() => {
            setAdminInitialMenu(undefined);
            setAdminInitialPostFilter(undefined);
            if (typeof window !== "undefined") {
              try {
                sessionStorage.removeItem("karebata_admin_pin_verified");
                sessionStorage.removeItem("karebata_admin_passcode_verified");
                window.history.pushState(null, "", "/");
              } catch {}
              window.location.hash = "";
            }
            setViewMode("feed");
          }}
          onPostDeleted={(postId, mediaUrl, fileId, thumbFileId) => {
            handleExecuteDeletePost(postId, mediaUrl, fileId, thumbFileId);
          }}
          onPreviewPost={(post) => {
            setActiveDetailPost({
              id: post.id,
              title: post.location || "Kabar Warga",
              loc: post.location || "Wilayah Sekitar",
              img: post.img,
              thumbnail: post.thumbnail,
              mediaType: post.mediaType,
              caption: post.text,
              createdAt: post.time,
              name: post.name,
              email: post.email,
              authorUid: post.authorUid,
              user: post.user,
              init: post.init,
              views: post.views,
              isMyPost: isMyPost(post),
            });
          }}
        />
        {activeDetailPost && (
          <PostDetailModal
            post={activeDetailPost}
            feedItem={feed.find((f) => f.id === activeDetailPost.id)}
            views={feed.find((f) => f.id === activeDetailPost.id)?.views || activeDetailPost.views || 0}
            onClose={() => {
              setActiveDetailPost(null);
              setIsSharedDetailOpen(false);
            }}
            onShowToast={showToast}
            isOwner={activeDetailPost ? isMyPost(activeDetailPost) : false}
            isSaved={Boolean(activeDetailPost && savedPostIds.includes(activeDetailPost.id))}
            isLoggedIn={Boolean(currentUser)}
            isSharedLanding={isSharedDetailOpen}
            onToggleSave={handleToggleSave}
            onShare={handlePostShared}
            isLiked={Boolean(
              feed.find((f) => f.id === activeDetailPost.id)?.isLiked ||
              likedPostIds.includes(activeDetailPost.id)
            )}
            likeCount={
              feed.find((f) => f.id === activeDetailPost.id)?.like || 0
            }
            userReaction={
              userReactions[activeDetailPost.id] ||
              feed.find((f) => f.id === activeDetailPost.id)?.userReaction
            }
            reactions={
              feed.find((f) => f.id === activeDetailPost.id)?.reactions
            }
            onReact={handlePostReaction}
            onToggleLike={(id) => handleToggleLike(id)}
            onReport={(id, user) => {
              handleReportPost(id, user, activeDetailPost?.title || activeDetailPost?.caption);
              setActiveDetailPost(null);
            }}
            onEdit={(item) => handleStartEditPost(item)}
            onDelete={(item) => setPostToDelete({ id: item.id, title: (item as any).title || (item as any).text, img: item.img })}
            onOpenGift={(item) => {
              const targetFeedItem = feed.find((f) => f.id === item.id) || (item as FeedItem);
              setActiveGiftPost(targetFeedItem);
            }}
            minLikes={giftMinLikes}
          />
        )}
        {toastMessage && (
          <div
            id="status-toast-admin"
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-32px)] max-w-[468px] mx-auto box-border bg-neutral-900/95 backdrop-blur-md text-white text-xs font-medium px-4 py-3 rounded-xl shadow-2xl flex items-start gap-2.5 border border-neutral-700/80 animate-fade-in pointer-events-none select-none leading-relaxed"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span className="flex-1 text-left">{toastMessage}</span>
          </div>
        )}
      </Suspense>
    );
  }

  // LAYAR PEMBUKA AWAL SEBAGAI OVERLAY DI ATAS HALAMAN UTAMA (MENCEGAH LAYAR PUTIH KOSONG SAAT TRANSISI)
  const splashOverlay = showSplash ? (
    <SplashScreen
      durationMs={1200}
      onFinish={() => {
        try {
          sessionStorage.setItem("karebata_splash_shown", "true");
        } catch {}
        setShowSplash(false);
      }}
    />
  ) : null;

  // Halaman Login terpisah hanya dibuka jika rute secara eksplisit mengarah ke #login
  if (viewMode === "login") {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-black flex items-center justify-center">
            <div className="w-7 h-7 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          </div>
        }
      >
        <LoginPage
          onLoginSuccess={handleLoginSuccess}
          initialMessage={loginRedirectMessage}
        />
        {toastMessage && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-32px)] max-w-[468px] mx-auto box-border bg-neutral-900 text-white px-4 py-3 rounded-xl shadow-2xl flex items-start gap-2.5 text-xs font-medium border border-neutral-700 animate-slide-up leading-relaxed">
            <span className="w-2 h-2 rounded-full bg-[#E5A000] shrink-0 mt-1.5" />
            <span className="flex-1 text-left">{toastMessage}</span>
          </div>
        )}
        {splashOverlay}
      </Suspense>
    );
  }

  // JIKA SETELAH LOGIN GOOGLE: HANYA MASUK KE HALAMAN NGETIK NAMA JIKA AKUN BARU DAN BELUM MEMILIKI NAMA
  if (viewMode === "set_name") {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-black flex items-center justify-center">
            <div className="w-7 h-7 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          </div>
        }
      >
        <SetupUsernamePage
          currentUser={currentUser}
          initialValue=""
          onSaveUsername={handleSaveUsername}
          onLogout={handleLogout}
        />
        {toastMessage && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-32px)] max-w-[468px] mx-auto box-border bg-neutral-900 text-white px-4 py-3 rounded-xl shadow-2xl flex items-start gap-2.5 text-xs font-medium border border-neutral-700 animate-slide-up leading-relaxed">
            <span className="w-2 h-2 rounded-full bg-[#E5A000] shrink-0 mt-1.5" />
            <span className="flex-1 text-left">{toastMessage}</span>
          </div>
        )}
        {splashOverlay}
      </Suspense>
    );
  }

  return (
    <>
    <div className="w-full box-border bg-black text-neutral-100 flex justify-center selection:bg-[#00632B] selection:text-white min-h-screen">
      <div id="karebata-feed-app" className={`w-full max-w-[500px] mx-auto box-border bg-black relative font-sans flex flex-col min-h-screen ${selectedImage ? "pb-36" : displayFeed.length === 0 ? "pb-28" : "pb-16"}`}>
        {/* INPUT TERSEMBUNYI - INI KUNCINYA, TIDAK KELIHATAN */}
        <input
          id="custom-file-input"
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*"
          multiple
          className="hidden"
          onChange={handleFileSelect}
        />
        <input
          id="multi-photo-file-input"
          ref={photoGalleryInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => handleMultiPhotoSelect(e, false)}
        />
        <input
          id="add-more-photos-input"
          ref={addMorePhotosInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => handleMultiPhotoSelect(e, true)}
        />
        <input
          id="video-file-input"
          ref={videoInputRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={handleVideoSelect}
        />
        <input
          id="custom-thumbnail-input"
          ref={thumbnailInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleThumbnailSelect}
        />
        <input
          id="native-camera-input"
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={handleNativeCameraCapture}
        />

        {/* NOTIFIKASI TOAST MELAYANG UNTUK PESAN CEPAT - SEGI EMPAT HORIZONTAL PROPORSIONAL */}
        {toastMessage && (
          <div
            id="status-toast"
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-32px)] max-w-[468px] mx-auto box-border bg-neutral-900/95 backdrop-blur-md text-white text-xs font-medium px-4 py-3 rounded-xl shadow-2xl flex items-start gap-2.5 border border-neutral-700/80 animate-fade-in pointer-events-none select-none leading-relaxed"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span className="flex-1 text-left">{toastMessage}</span>
          </div>
        )}

        {/* APP HEADER & PAPAN TEKS BERJALAN DI BAWAH BAR - Menempel Kokoh di Atas (Fixed Top) */}
        <div
          id="sticky-header-container"
          className="fixed top-0 left-0 right-0 z-40 bg-black w-full max-w-[500px] mx-auto box-border border-b border-neutral-800 overflow-hidden"
          style={{
            paddingTop: "env(safe-area-inset-top, 0px)",
          }}
        >
          <header
            id="karebata-feed-header"
            dir="ltr"
            className="bg-black border-b border-neutral-800 px-3 sm:px-4 py-2 sm:py-2.5 flex items-center flex-wrap justify-between gap-1.5 transition-all duration-150 min-h-[52px] w-full box-border"
          >
            {isSearchOpen ? (
              /* SAAT PENCARIAN AKTIF: LOGO, ICON KAMERA, DAN ICON MEDIA HILANG, TAMPIL BAR PENCARIAN BERSIH */
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const input = e.currentTarget.querySelector("input");
                  input?.blur();
                }}
                className="w-full flex items-center flex-wrap gap-2 py-0.5 animate-fade-in min-w-0"
              >
                <div className="flex-1 min-w-[150px] flex items-center gap-2 bg-neutral-900 rounded-full px-3 sm:px-3.5 py-1.5 border border-neutral-700 focus-within:border-emerald-500 focus-within:bg-neutral-950 transition">
                  <Search className="w-4 h-4 text-neutral-400 shrink-0" />
                  <input
                    id="header-search-input"
                    type="search"
                    enterKeyHint="search"
                    inputMode="search"
                    autoFocus
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari berita, lokasi, atau nama akun..."
                    className="w-full min-w-0 bg-transparent text-sm text-neutral-100 placeholder-neutral-500 outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setHighlightedPostId(null);
                      }}
                      className="p-1 text-neutral-400 hover:text-neutral-200 rounded-full hover:bg-neutral-800 transition cursor-pointer"
                      aria-label="Hapus ketikan"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <button
                  id="search-header-cancel-btn"
                  type="button"
                  onClick={() => {
                    setIsSearchOpen(false);
                    setSearchCategory("all");
                    setSearchQuery("");
                    setHighlightedPostId(null);
                  }}
                  className="text-xs font-semibold text-neutral-300 hover:text-white px-2 py-1.5 rounded-lg hover:bg-neutral-800 transition cursor-pointer shrink-0"
                >
                  Batal
                </button>
              </form>
            ) : (
              /* SAAT PENCARIAN TIDAK AKTIF: LOGO DI KIRI, ICON PENCARIAN DI KANAN DENGAN RUANG LEGA */
              <>
                <button
                  id="header-logo-refresh-btn"
                  type="button"
                  onClick={handleLogoRefreshClick}
                  className="relative flex items-center text-left hover:opacity-85 active:scale-95 transition cursor-pointer shrink-0 pr-2"
                  aria-label={
                    hasAppUpdate
                      ? "Pembaruan aplikasi tersedia, ketuk untuk muat ulang"
                      : newIncomingPostIds.length > 0
                      ? `Segarkan beranda (${newIncomingPostIds.length} kabar baru)`
                      : "Kembali ke media paling atas"
                  }
                >
                  <KarebaTaLogo compact={true} />
                  {newIncomingPostIds.length > 0 ? (
                    <span
                      id="logo-new-posts-badge"
                      className="absolute -top-1 right-0 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold flex items-center justify-center border-2 border-black leading-none shadow-md pointer-events-none animate-fade-in"
                    >
                      {newIncomingPostIds.length > 99 ? "99+" : newIncomingPostIds.length}
                    </span>
                  ) : hasAppUpdate ? (
                    <span
                      id="logo-app-update-badge"
                      title="Pembaruan fitur aplikasi tersedia"
                      className="absolute -top-1 right-0 w-[18px] h-[18px] rounded-full bg-emerald-500 text-black flex items-center justify-center border-2 border-black shadow-md pointer-events-none animate-fade-in"
                    >
                      <RefreshCw className="w-2.5 h-2.5 stroke-[2.75]" />
                    </span>
                  ) : null}
                </button>
                <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 ml-auto">
                  <button
                    id="header-search-trigger"
                    type="button"
                    onClick={() => {
                      setIsSearchOpen(true);
                    }}
                    className="w-[clamp(36px,9.5vw,40px)] h-[clamp(36px,9.5vw,40px)] text-neutral-200 hover:text-emerald-400 hover:bg-neutral-800 rounded-full transition-all duration-150 active:scale-90 flex items-center justify-center cursor-pointer"
                    aria-label="Cari"
                  >
                    <Search className="w-[clamp(20px,5.5vw,23px)] h-[clamp(20px,5.5vw,23px)]" strokeWidth={2.2} />
                  </button>

                  <button
                    id="header-inbox-trigger"
                    type="button"
                    onClick={() => setIsInboxOpen(true)}
                    className={`relative w-[clamp(36px,9.5vw,40px)] h-[clamp(36px,9.5vw,40px)] rounded-full transition-all duration-150 active:scale-90 flex items-center justify-center cursor-pointer ${
                      isAdminApprovalActive && pendingApprovalPosts.length > 0
                        ? "text-amber-300 bg-amber-500/15 ring-1 ring-amber-400/60 hover:bg-amber-500/25"
                        : "text-neutral-200 hover:text-emerald-400 hover:bg-neutral-800"
                    }`}
                    aria-label={
                      isAdminApprovalActive && pendingApprovalPosts.length > 0
                        ? `Notifikasi (${pendingApprovalPosts.length} kabar menunggu persetujuan admin)`
                        : "Komentar Masuk"
                    }
                  >
                    {isAdminApprovalActive && pendingApprovalPosts.length > 0 && (
                      <span
                        id="admin-pending-notif-badge"
                        title={`${pendingApprovalPosts.length} kabar menunggu persetujuan admin`}
                        className="absolute -top-1.5 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-1 px-1.5 h-[15px] rounded-full bg-amber-400 text-black text-[9px] font-extrabold tracking-tight border border-black shadow-sm leading-none whitespace-nowrap pointer-events-none"
                      >
                        <span className="relative flex h-1.5 w-1.5 shrink-0">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-black opacity-60" />
                          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-black" />
                        </span>
                        <span>ACC {pendingApprovalPosts.length > 9 ? "9+" : pendingApprovalPosts.length}</span>
                      </span>
                    )}
                    <Mail
                      className={`w-[clamp(20px,5.5vw,23px)] h-[clamp(20px,5.5vw,23px)] ${
                        isAdminApprovalActive && pendingApprovalPosts.length > 0 ? "mt-1" : ""
                      }`}
                      strokeWidth={2.2}
                    />
                    {unreadCommentNotifCount > 0 && (
                      <span
                        className={`absolute ${
                          isAdminApprovalActive && pendingApprovalPosts.length > 0
                            ? "bottom-0 right-0"
                            : "top-0.5 right-0.5"
                        } min-w-[17px] h-[17px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center border-2 border-black leading-none shadow-2xs`}
                      >
                        {unreadCommentNotifCount > 9 ? "9+" : unreadCommentNotifCount}
                      </span>
                    )}
                  </button>
                </div>
              </>
            )}
          </header>

          {/* Papan Teks Berjalan di Bawah Bar (Non-interaktif / tidak bisa diklik) */}
          {!isSearchOpen && (
            <RunningTextBar announcements={bulletins} />
          )}

          {/* PAPAN HORIZONTAL STATUS UNGGAH MEDIA (ALA FACEBOOK) - DI BAWAH PAPAN TEKS BERJALAN */}
          {uploadStatus === "uploading" && (
            <div
              id="fb-style-upload-bar"
              className="w-full box-border bg-neutral-950 border-t border-neutral-800 px-3 sm:px-3.5 py-2 flex items-center flex-wrap gap-2.5 sm:gap-3 shadow-2xs animate-fade-in select-none"
            >
              {/* Thumbnail Media yang Sedang Diunggah */}
              <div className="relative w-10 h-10 rounded-lg overflow-hidden shrink-0 border border-neutral-800 bg-neutral-900 flex items-center justify-center">
                {uploadingItem?.mediaType === "video" ? (
                  <div className="w-full h-full flex items-center justify-center bg-neutral-900 text-white">
                    <Video className="w-4 h-4 text-emerald-400" />
                  </div>
                ) : uploadingItem?.thumbnail ? (
                  <img
                    src={uploadingItem.thumbnail}
                    alt={uploadingItem.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <ImageIcon className="w-5 h-5 text-neutral-400" />
                )}
                {/* Mini Spinner di overlay thumbnail */}
                <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                </div>
              </div>

              {/* Progress Bar & Keterangan Horizontal Ala FB */}
              <div className="flex-1 min-w-[140px] flex flex-col justify-center">
                <div className="flex items-center flex-wrap justify-between gap-1.5">
                  <span className="text-xs font-bold text-neutral-100 truncate">
                    {uploadingItem?.title || "Mengunggah kiriman..."}
                  </span>
                  <span className="text-[11px] font-semibold text-emerald-400 shrink-0 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                    Mengunggah...
                  </span>
                </div>

                {/* Garis Progres Berjalan Horizontal Ala FB */}
                <div className="w-full h-1.5 bg-neutral-800 rounded-full overflow-hidden mt-1.5 border border-neutral-700 relative">
                  <div className="h-full bg-gradient-to-r from-[#00632B] via-emerald-400 to-[#00632B] rounded-full w-full animate-pulse" />
                </div>
              </div>
            </div>
          )}

          {/* PAPAN KABAR BERHASIL DIUNGGAH ALA FACEBOOK - DI BAWAH PAPAN TEKS BERJALAN */}
          {lastUploadedPost && (
            <div
              id="fb-style-upload-success-bar"
              className={`w-full box-border border-t px-3 sm:px-3.5 py-2 flex items-center flex-wrap gap-2.5 sm:gap-3 shadow-2xs animate-fade-in select-none ${
                lastUploadedPost.approvalStatus === "pending"
                  ? "bg-amber-950/60 border-amber-700/60"
                  : "bg-emerald-950/60 border-emerald-700/60"
              }`}
            >
              {/* Thumbnail Media Berhasil Diunggah */}
              <div
                className={`relative w-10 h-10 rounded-lg overflow-hidden shrink-0 border bg-neutral-900 flex items-center justify-center shadow-2xs ${
                  lastUploadedPost.approvalStatus === "pending" ? "border-amber-600/60" : "border-emerald-600/60"
                }`}
              >
                {lastUploadedPost.mediaType === "video" ? (
                  <div className="w-full h-full flex items-center justify-center bg-neutral-900 text-white">
                    <Video className="w-4 h-4 text-emerald-400" />
                  </div>
                ) : lastUploadedPost.img ? (
                  <img
                    src={lastUploadedPost.thumbnail || lastUploadedPost.img}
                    alt={lastUploadedPost.title}
                    className="w-full h-full object-cover"
                  />
                ) : lastUploadedPost.approvalStatus === "pending" ? (
                  <Clock className="w-5 h-5 text-amber-400" />
                ) : (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                )}
                <div
                  className={`absolute -bottom-0.5 -right-0.5 rounded-full p-0.5 shadow-2xs ${
                    lastUploadedPost.approvalStatus === "pending" ? "bg-amber-500" : "bg-[#00632B]"
                  }`}
                >
                  {lastUploadedPost.approvalStatus === "pending" ? (
                    <Clock className="w-3 h-3 text-white" />
                  ) : (
                    <CheckCircle2 className="w-3 h-3 text-white" />
                  )}
                </div>
              </div>

              {/* Teks Berhasil / Menunggu Persetujuan */}
              <div className="flex-1 min-w-[140px]">
                <div
                  className={`flex items-center gap-1 text-xs font-bold ${
                    lastUploadedPost.approvalStatus === "pending" ? "text-amber-300" : "text-emerald-300"
                  }`}
                >
                  <span>
                    {lastUploadedPost.approvalStatus === "pending"
                      ? "Menunggu persetujuan admin untuk tayang"
                      : "Berita berhasil diunggah"}
                  </span>
                </div>
                <p className="text-[11px] font-medium text-neutral-200 truncate mt-0.5">
                  {lastUploadedPost.title}
                </p>
              </div>

              {/* Tombol Aksi */}
              <div className="flex items-center flex-wrap gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (uploadSuccessTimeoutRef.current) {
                      clearTimeout(uploadSuccessTimeoutRef.current);
                    }
                    const target = feed.find((f) => f.id === lastUploadedPost.id) || posts.find((p) => p.id === lastUploadedPost.id);
                    if (target) {
                      handleOpenCardInFeed(target as any);
                    }
                    setLastUploadedPost(null);
                  }}
                  className="px-2.5 py-1 bg-[#00632B] hover:bg-[#004f22] text-white text-[11px] font-bold rounded-lg transition active:scale-95 shadow-2xs cursor-pointer"
                >
                  Lihat
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (uploadSuccessTimeoutRef.current) {
                      clearTimeout(uploadSuccessTimeoutRef.current);
                    }
                    setLastUploadedPost(null);
                  }}
                  className="p-1 text-neutral-400 hover:text-neutral-200 rounded-md transition cursor-pointer"
                  aria-label="Tutup notifikasi"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* KAPSUL MELAYANG PEMBARUAN APLIKASI (MUNCUL SAAT ADA VERSI/FITUR BARU TERSEDIA DI SERVER) */}
        {hasAppUpdate && !isAppUpdateBannerDismissed && !isSearchOpen && (
          <div
            id="app-update-banner"
            className="fixed left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 pl-3 pr-1.5 py-1.5 rounded-full bg-neutral-900/95 backdrop-blur-md border border-emerald-500/60 shadow-lg text-white animate-fade-in max-w-[calc(100vw-24px)]"
            style={{
              top: "calc(84px + env(safe-area-inset-top, 0px))",
            }}
          >
            <button
              type="button"
              onClick={applyAppUpdate}
              className="flex items-center gap-1.5 text-xs font-bold text-emerald-300 hover:text-emerald-200 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>Versi baru tersedia · Perbarui</span>
            </button>
            <button
              type="button"
              onClick={() => setIsAppUpdateBannerDismissed(true)}
              className="p-1 rounded-full text-neutral-400 hover:text-white hover:bg-neutral-800 transition cursor-pointer shrink-0"
              aria-label="Tutup info pembaruan"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Spacer Pengganti Ruang Header Fixed agar feed tidak tertutup bar */}
        <div
          className={`${
            isSearchOpen
              ? uploadStatus === "uploading" || lastUploadedPost
                ? "h-[108px]"
                : "h-[54px]"
              : uploadStatus === "uploading" || lastUploadedPost
              ? "h-[134px] sm:h-[140px]"
              : "h-[78px] sm:h-[84px]"
          } shrink-0 transition-all duration-200`}
          style={{
            marginTop: "env(safe-area-inset-top, 0px)",
          }}
          aria-hidden="true"
        />

        {/* PROFIL WARGA - Pengunjung bisa membaca bebas dan masuk Google saat ingin berinteraksi */}
          <section id="profile-section" className="w-full box-border pt-6 pb-4 px-3 sm:px-4 flex items-center flex-wrap justify-between gap-2.5 bg-black border-b border-neutral-800">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {/* Ikon Profil: Huruf Pertama Nama Pengguna (atau P untuk Pengunjung) */}
            <div className="shrink-0">
              <div className="w-[clamp(46px,13vw,56px)] h-[clamp(46px,13vw,56px)] rounded-full bg-gradient-to-tr from-[#00632B] via-[#007A35] to-[#0A8742] ring-2 ring-emerald-500/35 ring-offset-2 ring-offset-black flex items-center justify-center text-[clamp(19px,5.5vw,24px)] font-bold shadow-xs text-white select-none tracking-tight">
                {currentUser ? initial : "P"}
              </div>
            </div>
            <div className="min-w-0 flex-1">
              {currentUser ? (
                <>
                  <h2 className="font-bold text-[clamp(15.5px,4.5vw,18.5px)] text-neutral-100 tracking-[-0.015em] truncate">
                    {userName ? (userName.startsWith("@") ? userName.replace(/^@/, "") : userName) : "Warga Kareba'Ta"}
                  </h2>
                  <p
                    className="text-[clamp(12px,3.4vw,13.5px)] text-neutral-400 font-normal mt-0.5 truncate"
                    title={userEmail || `@${userName.replace(/^@/, "").toLowerCase()}`}
                  >
                    {userEmail || `@${userName.replace(/^@/, "").toLowerCase()}`}
                  </p>
                </>
              ) : (
                <>
                  <h2 className="font-bold text-[clamp(15.5px,4.5vw,18.5px)] text-neutral-100 tracking-[-0.015em] truncate">
                    Pengunjung
                  </h2>
                  <p className="text-[clamp(11.5px,3.2vw,13px)] text-neutral-400 font-normal mt-0.5 truncate">
                    Masuk Google untuk posting, reaksi &amp; komentar
                  </p>
                </>
              )}
            </div>
          </div>
          <div className="flex items-center flex-wrap gap-1.5 sm:gap-2 shrink-0">

            {/* Tombol Dasbor Admin HANYA Muncul di Akun Admin Berizin */}
            {currentUser && isCurrentUserAdmin && (
              <button
                id="profile-admin-dashboard-btn"
                type="button"
                onClick={() => {
                  if (typeof window !== "undefined") {
                    window.location.hash = "#admin";
                  }
                  setViewMode("admin");
                }}
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold rounded-xl text-emerald-300 bg-emerald-950/70 hover:bg-emerald-900/70 border border-emerald-700/60 transition active:scale-95 cursor-pointer shadow-2xs"
                title="Buka Dasbor Admin"
                aria-label="Dasbor Admin"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>Admin</span>
              </button>
            )}
            {currentUser ? (
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-300 bg-rose-950/60 hover:bg-rose-900/60 rounded-xl border border-rose-800/60 transition active:scale-95 cursor-pointer shadow-2xs"
                aria-label="Keluar akun Google"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar</span>
              </button>
            ) : (
              <button
                id="guest-header-login-btn"
                type="button"
                onClick={() => {
                  setPendingUploadAction("general");
                  setLoginRedirectMessage(null);
                  setIsLoginModalOpen(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-[#00632B] hover:bg-[#004f22] rounded-xl transition active:scale-95 cursor-pointer shadow-xs"
                aria-label="Masuk dengan Akun Google"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Masuk</span>
              </button>
            )}
          </div>
        </section>

        {/* PERINGATAN RESMI JIKA AKUN DITANGGUHKAN OLEH ADMIN */}
        {currentBanStatus.isBanned && (
          <div id="banned-account-alert" className="mx-3 sm:mx-4 my-3 p-3.5 sm:p-4 box-border bg-gradient-to-r from-rose-950/80 via-red-950/70 to-neutral-950 border-2 border-rose-700/70 rounded-2xl shadow-sm text-rose-100 animate-fade-in">
            <div className="flex items-start flex-wrap gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-[180px]">
                <h3 className="font-extrabold text-sm sm:text-base text-rose-100 leading-snug">
                  Tabe' akun Anda telah ditangguhkan karena melanggar aturan komunitas.
                </h3>
                <p className="text-xs text-rose-300 mt-1 leading-relaxed">
                  Fitur untuk membuat postingan kabar baru dan mengirim komentar telah dinonaktifkan sementara oleh Pengelola.
                </p>
                {currentBanStatus.banRecord?.reason && (
                  <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 bg-neutral-900 border border-rose-800/70 rounded-lg text-xs font-semibold text-rose-200">
                    <span>Alasan:</span>
                    <span className="font-normal">{currentBanStatus.banRecord.reason}</span>
                  </div>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsHelpOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#25D366] hover:bg-[#20ba59] active:scale-95 text-white text-xs font-bold rounded-lg shadow-xs transition cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Hubungi Admin via WhatsApp</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* PAPAN UNGGAH TEKS KABAR WARGA (MINIMALIS & PRAKTIS ALA SOSIAL MEDIA) */}
        <section id="quick-text-composer-trigger" className="w-full box-border bg-black px-3 sm:px-3.5 py-3 border-b border-neutral-800">
          <div
            onClick={(e) => {
              if (isScrollInteractionBlocked()) {
                e.preventDefault();
                return;
              }
              if (currentBanStatus.isBanned) {
                showToast("Tabe' akun Anda telah ditangguhkan karena melanggar aturan komunitas.");
                return;
              }
              if (!requireLogin("text_post", "Masuk dengan Akun Google terlebih dahulu untuk menulis kabar warga.")) {
                return;
              }
              setIsTextPostModalOpen(true);
            }}
            className="flex items-center flex-wrap gap-2.5 p-2 bg-neutral-900 hover:bg-neutral-800 rounded-xl border border-neutral-800 cursor-pointer transition active:scale-[0.99] group shadow-2xs"
          >
            {/* Ikon Pensil Bulat di Sebelah Kiri Persis Seperti Gambar */}
            <div className="w-8 h-8 rounded-full bg-emerald-950/70 text-emerald-400 border border-emerald-700/60 group-hover:bg-[#00632B] group-hover:text-white flex items-center justify-center shrink-0 transition shadow-2xs">
              <PenLine className="w-4 h-4 text-emerald-400 group-hover:text-white transition" />
            </div>

            {/* Input Trigger / Placeholder Teks */}
            <div className="flex-1 min-w-[140px]">
              <span className="text-xs sm:text-sm text-neutral-400 font-medium block leading-snug">
                Tulis kabar warga hari ini...
              </span>
            </div>
          </div>
        </section>

        {/* BANNER SARAN INSTALASI PWA KAREBA'TA KE LAYAR BERANDA HP */}
        <PWAInstallBanner />

        {/* HORIZONTAL: KABAR KAMU & KABAR TERSIMPAN (SELALU MUNCUL, TIDAK PERNAH HILANG) */}
        <section id="my-posts-carousel" className="w-full box-border py-3.5 border-b border-neutral-800 bg-black">
          <div className="flex items-center flex-wrap justify-between gap-2 mb-3 px-3 sm:px-4">
            {/* SISI KIRI: KABAR KAMU */}
            <div className="flex items-center gap-2">
              {showSavedSection ? (
                <div className="flex items-center gap-2">
                  <h3 className="font-extrabold text-sm text-neutral-100">
                    Kabar Tersimpan
                  </h3>
                  <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-950/80 text-emerald-300 border border-emerald-800/50">
                    {savedItems.length}
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowSavedSection(false)}
                  className="flex items-center gap-2 text-left cursor-pointer group"
                  aria-label="Lihat Kabar Saya"
                >
                  <h3 className="font-extrabold text-sm text-neutral-100">
                    Kabar Saya
                  </h3>
                  <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-950/80 text-emerald-300 border border-emerald-800/50">
                    {posts.length}
                  </span>
                </button>
              )}
            </div>

            {/* SUDUT KANAN: TOMBOL BERALIH ANTARA SIMPAN ATAU KEMBALI */}
            {showSavedSection ? (
              <button
                id="back-to-my-posts-btn"
                type="button"
                onClick={() => setShowSavedSection(false)}
                className="text-xs font-bold flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-neutral-900 text-neutral-200 hover:bg-neutral-800 border border-neutral-800 transition active:scale-95 cursor-pointer"
                aria-label="Kembali ke Kabar Saya"
              >
                <span>&larr; Kabar Saya</span>
              </button>
            ) : (
              <button
                id="saved-posts-count-badge"
                type="button"
                onClick={() => setShowSavedSection(true)}
                className="text-xs font-bold flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition active:scale-95 cursor-pointer bg-emerald-950/60 text-emerald-400 border border-emerald-800/60 hover:bg-emerald-900/60"
                title="Kabar Tersimpan"
                aria-label="Simpan"
              >
                <Bookmark className="w-3.5 h-3.5 fill-emerald-400 text-emerald-400" />
                <span>Simpan</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded-full font-bold bg-emerald-900/70 text-emerald-300">
                  {savedItems.length}
                </span>
              </button>
            )}
          </div>

          {/* KONTEN KARTU: TERSIMPAN ATAU KABAR KAMU */}
          {showSavedSection ? (
            savedItems.length === 0 ? (
              <div className="px-3">
                <div className="p-4 rounded-xl bg-emerald-950/30 border border-dashed border-emerald-700/40 text-center animate-fade-in">
                  <Bookmark className="w-5 h-5 text-emerald-400 mx-auto mb-1.5" />
                  <p className="text-xs text-neutral-100 font-bold">Belum ada kabar yang tersimpan</p>
                  <p className="text-[11px] text-neutral-400 mt-0.5 mb-2.5">
                    Tandai kabar dengan ikon simpan di berita untuk melihatnya di sini.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowSavedSection(false)}
                    className="inline-flex items-center gap-1 text-xs text-emerald-400 font-bold hover:underline cursor-pointer"
                  >
                    <span>Kembali ke Kabar Saya</span>
                    <span>&rarr;</span>
                  </button>
                </div>
              </div>
            ) : (
              <CardCarousel id="saved-posts-carousel" className="animate-fade-in">
                {savedItems.map((p) => {
                  const isVid =
                    p.mediaType === "video" ||
                    p.img?.startsWith("data:video") ||
                    p.img?.includes(".mp4") ||
                    p.img?.includes("video");

                  return (
                    <div
                      key={`saved-${p.id}`}
                      id={`saved-card-${p.id}`}
                      data-card-item="true"
                      onClick={(e) => {
                        if ((window as any).__KAREBATA_IS_DRAGGING_CARD__ || isScrollInteractionBlocked()) {
                          e.preventDefault();
                          return;
                        }
                        handleOpenCardInFeed(p);
                      }}
                      onContextMenu={(e) => e.preventDefault()}
                      className="relative w-[clamp(92px,25vw,112px)] h-[162px] bg-neutral-900 hover:bg-neutral-800 rounded-none p-1.5 cursor-pointer transition-all duration-150 border border-emerald-800/60 shadow-2xs shrink-0 select-none active:scale-[0.98] flex flex-col justify-between box-border"
                      style={{ WebkitTouchCallout: "none", touchAction: "pan-x pan-y" }}
                    >
                      <div className="relative overflow-hidden rounded-none bg-neutral-950 h-[116px] w-full flex items-center justify-center select-none">
                        {isVid && (p.thumbnail || p.img) ? (
                          <div className="relative h-[116px] w-full bg-neutral-950 flex items-center justify-center overflow-hidden rounded-none">
                            <img
                              src={p.thumbnail || p.img}
                              alt={p.title}
                              draggable={false}
                              onContextMenu={(e) => e.preventDefault()}
                              className="h-[116px] w-full object-cover rounded-none pointer-events-none select-none"
                              style={{ WebkitTouchCallout: "none" }}
                            />
                            <div className="absolute inset-0 bg-black/35 flex items-center justify-center pointer-events-none">
                              <div className="w-6 h-6 rounded-full bg-black/60 backdrop-blur-xs flex items-center justify-center text-white shadow-xs border border-white/20">
                                <Play className="w-3 h-3 fill-white translate-x-0.5" />
                              </div>
                            </div>
                          </div>
                        ) : p.img ? (
                          <img
                            src={p.img}
                            alt={p.title}
                            draggable={false}
                            onContextMenu={(e) => e.preventDefault()}
                            className="h-[116px] w-full object-cover rounded-none pointer-events-none select-none"
                            style={{ WebkitTouchCallout: "none" }}
                            onError={(e) => {
                              e.currentTarget.style.display = "none";
                            }}
                          />
                        ) : (
                          <div className="w-full h-full p-2 bg-gradient-to-br from-emerald-950/60 to-neutral-900 flex flex-col items-center justify-center text-center rounded-none">
                            <PenLine className="w-5 h-5 text-emerald-400 mb-1" />
                            <span className="text-[10px] font-bold text-neutral-200 line-clamp-3 leading-tight">
                              {p.caption || p.title}
                            </span>
                          </div>
                        )}
                        <span className="absolute bottom-1 right-1 text-[8.5px] bg-black/75 px-1 py-0.2 rounded-none text-white backdrop-blur-xs flex items-center gap-0.5 z-10 font-medium">
                          {isVid ? (
                            <>
                              <Video className="w-2 h-2 text-emerald-400" />
                              <span>Video</span>
                            </>
                          ) : (
                            <>
                              <ImageIcon className="w-2 h-2 text-amber-400" />
                              <span>Foto</span>
                            </>
                          )}
                        </span>
                      </div>
                      <div className="w-full pt-1">
                        <p className="text-[11.5px] font-bold text-neutral-100 truncate leading-tight tracking-[-0.01em]">{p.title}</p>
                        <p className="text-[9.5px] text-neutral-400 truncate leading-tight mt-0.5">{p.loc}</p>
                      </div>
                    </div>
                  );
                })}
              </CardCarousel>
            )
          ) : (
            /* KARTU KABAR KAMU (TAMPIL KETIKA KARTU TERSIMPAN TIDAK AKTIF) */
            <CardCarousel id="user-posts-carousel" className="animate-fade-in">
              {/* KARTU BUAT REELS (EBBU KAREBA) - PERSIS MODEL STORY DI FB TAPI BUKAN STORY */}
              <div
                id="user-create-reel-card"
                data-card-item="true"
                onTouchStart={(e) => {
                  (e.currentTarget as any).__START_POS__ = {
                    x: e.touches[0].clientX,
                    y: e.touches[0].clientY,
                    scrollY: window.scrollY || window.pageYOffset || 0,
                  };
                  (e.currentTarget as any).__TOUCH_BLOCKED__ = isScrollInteractionBlocked();
                }}
                onTouchEnd={(e) => {
                  const start = (e.currentTarget as any).__START_POS__;
                  if (start && e.changedTouches[0]) {
                    const dx = Math.abs(e.changedTouches[0].clientX - start.x);
                    const dy = Math.abs(e.changedTouches[0].clientY - start.y);
                    const scrollDelta = Math.abs((window.scrollY || window.pageYOffset || 0) - start.scrollY);
                    if (dx > 6 || dy > 6 || scrollDelta > 2 || isScrollInteractionBlocked()) {
                      (e.currentTarget as any).__TOUCH_BLOCKED__ = true;
                      return;
                    }
                  }
                }}
                onClick={(e) => {
                  if (
                    (window as any).__KAREBATA_IS_DRAGGING_CARD__ ||
                    (e.currentTarget as any).__TOUCH_BLOCKED__ ||
                    isScrollInteractionBlocked()
                  ) {
                    (e.currentTarget as any).__TOUCH_BLOCKED__ = false;
                    e.preventDefault();
                    return;
                  }
                  handleEbbuKarebaClick();
                }}
                onContextMenu={(e) => e.preventDefault()}
                className="relative w-[clamp(92px,25vw,112px)] h-[162px] rounded-none p-2 cursor-pointer transition-all duration-150 shadow-2xs shrink-0 select-none group active:scale-[0.98] flex flex-col items-center justify-between border border-white/20 overflow-hidden box-border"
                style={{
                  WebkitTouchCallout: "none",
                  touchAction: "pan-x pan-y",
                  background:
                    "linear-gradient(180deg, #004d21 0%, #00632B 40%, #059669 75%, #10b981 100%)",
                }}
              >
                <div className="w-full flex justify-start">
                  <span className="w-2 h-2 rounded-full bg-white/40" />
                </div>

                {/* Lingkaran Putih Tengah dengan Ikon Media & Badge Play ▶️ */}
                <div className="relative w-11 h-11 rounded-full bg-white flex items-center justify-center shadow-md shrink-0 group-hover:scale-105 transition-transform duration-150 my-auto">
                  {/* Ikon Media (Galeri Foto & Video) */}
                  <svg className="w-5 h-5 drop-shadow-2xs" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <defs>
                      <linearGradient id="mediaGreenGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#00632B" />
                        <stop offset="100%" stopColor="#059669" />
                      </linearGradient>
                    </defs>
                    <rect x="2.5" y="3.5" width="19" height="17" rx="3.5" fill="url(#mediaGreenGrad)" />
                    <circle cx="8" cy="8.5" r="1.5" fill="white" />
                    <path d="M4.5 17.5L9.5 12L13 16L15.5 13.5L19.5 17.5H4.5Z" fill="white" />
                  </svg>

                  {/* Badge Ikon Play Menghadap Kanan ▶️ */}
                  <div className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#00632B] border-[1.5px] border-white flex items-center justify-center shadow-xs">
                    <svg className="w-2 h-2 fill-white ml-[1px]" viewBox="0 0 10 10">
                      <polygon points="2.5,2 8,5 2.5,8" fill="white" />
                    </svg>
                  </div>
                </div>

                {/* Teks: Ebbu kareba */}
                <div className="w-full text-center pb-1">
                  <span className="text-white font-bold text-[11px] leading-tight block drop-shadow-xs tracking-tight">
                    Ebbu kareba
                  </span>
                </div>
              </div>

              {posts.length === 0 ? (
                <div
                  data-card-item="true"
                  className="relative w-[clamp(100px,28vw,120px)] h-[162px] bg-neutral-950 rounded-none p-2 border border-dashed border-neutral-700 shadow-2xs shrink-0 select-none flex flex-col items-center justify-center text-center cursor-default pointer-events-none box-border"
                >
                  <p className="text-[11px] font-bold text-neutral-200 leading-tight">
                    Kabar Saya Masih Kosong
                  </p>
                  <p className="text-[9.5px] text-neutral-400 mt-1 leading-snug">
                    Klik Ebbu kareba untuk bagikan momen
                  </p>
                </div>
              ) : (
                posts.map((p) => {
                  const isVid =
                    p.mediaType === "video" ||
                    p.img?.startsWith("data:video") ||
                    p.img?.includes(".mp4") ||
                    p.img?.includes("video");

                  return (
                    <div
                      key={p.id}
                      id={`user-post-card-${p.id}`}
                      data-card-item="true"
                      onClick={(e) => {
                        if ((window as any).__KAREBATA_IS_DRAGGING_CARD__ || isScrollInteractionBlocked()) {
                          e.preventDefault();
                          return;
                        }
                        handleOpenCardInFeed(p);
                      }}
                      onContextMenu={(e) => e.preventDefault()}
                      className="relative w-[clamp(92px,25vw,112px)] h-[162px] bg-neutral-950 hover:bg-neutral-900 rounded-none p-1.5 cursor-pointer transition-all duration-150 border border-neutral-800 shadow-2xs shrink-0 select-none group active:scale-[0.98] flex flex-col justify-between box-border"
                      style={{ WebkitTouchCallout: "none", touchAction: "pan-x pan-y" }}
                    >
                      <div className="relative overflow-hidden rounded-none bg-neutral-900 h-[116px] w-full flex items-center justify-center select-none">
                        {isVid && (p.thumbnail || p.img) ? (
                          <div className="relative h-[116px] w-full bg-neutral-900 flex items-center justify-center overflow-hidden rounded-none">
                            <img
                              src={p.thumbnail || p.img}
                              alt={p.title}
                              loading="eager"
                              decoding="async"
                              draggable={false}
                              onContextMenu={(e) => e.preventDefault()}
                              className="h-[116px] w-full object-cover rounded-none pointer-events-none select-none"
                              style={{ WebkitTouchCallout: "none" }}
                            />
                            <div className="absolute inset-0 bg-black/35 flex items-center justify-center pointer-events-none">
                              <div className="w-6 h-6 rounded-full bg-black/60 backdrop-blur-xs flex items-center justify-center text-white shadow-xs border border-white/20">
                                <Play className="w-3 h-3 fill-white translate-x-0.5" />
                              </div>
                            </div>
                          </div>
                        ) : p.img ? (
                          <img
                            src={p.img}
                            alt={p.title}
                            loading="eager"
                            decoding="async"
                            draggable={false}
                            onContextMenu={(e) => e.preventDefault()}
                            className="h-[116px] w-full object-cover rounded-none pointer-events-none select-none"
                            style={{ WebkitTouchCallout: "none" }}
                            onError={(e) => {
                              e.currentTarget.style.display = "none";
                            }}
                          />
                        ) : (
                          <div className="w-full h-full p-2 bg-gradient-to-br from-amber-950/50 to-emerald-950/50 flex flex-col items-center justify-center text-center rounded-none">
                            <PenLine className="w-5 h-5 text-emerald-400 mb-1" />
                            <span className="text-[10px] font-bold text-neutral-200 line-clamp-3 leading-tight">
                              {p.caption || p.title}
                            </span>
                          </div>
                        )}
                        {p.approvalStatus === "pending" && (
                          <span className="absolute top-1 left-1 text-[8.5px] bg-amber-500 px-1.5 py-0.5 rounded-none text-white flex items-center gap-0.5 z-10 font-bold shadow-xs">
                            <Clock className="w-2.5 h-2.5" />
                            <span>Menunggu</span>
                          </span>
                        )}
                        {p.approvalStatus === "rejected" && (
                          <span className="absolute top-1 left-1 text-[8.5px] bg-rose-600 px-1.5 py-0.5 rounded-none text-white flex items-center gap-0.5 z-10 font-bold shadow-xs">
                            <span>Ditolak</span>
                          </span>
                        )}
                        <span className="absolute bottom-1 right-1 text-[8.5px] bg-black/75 px-1 py-0.2 rounded-none text-white backdrop-blur-xs flex items-center gap-0.5 z-10 font-medium">
                          {isVid ? (
                            <>
                              <Video className="w-2 h-2 text-emerald-400" />
                              <span>Video</span>
                            </>
                          ) : (
                            <>
                              <ImageIcon className="w-2 h-2 text-amber-400" />
                              <span>Foto</span>
                            </>
                          )}
                        </span>
                      </div>
                      <div className="w-full pt-1">
                        <p className="text-[11.5px] font-bold text-neutral-100 truncate leading-tight tracking-[-0.01em]">{p.title}</p>
                        <p className="text-[9.5px] text-neutral-400 truncate leading-tight mt-0.5">{p.loc}</p>
                      </div>
                    </div>
                  );
                })
              )}
            </CardCarousel>
          )}
        </section>

        {/* PEMBATAS SECTION RAPAT & GARIS PEMBATAS GELAP */}
        <div className="w-full h-[2px] bg-neutral-800" aria-hidden="true" />

        {/* FORM KABAR MEDIA - MUNCUL SAAT FOTO/VIDEO DIPILIH */}
        {selectedImage && (
          <>
            <section id="media-post-composer-card" className="w-full box-border bg-black p-3.5 sm:p-4 space-y-3">
              {/* Pratinjau Foto (1-5 Foto) / Video Bersih & Sederhana */}
              {selectedMediaType === "video" ? (
                <div id="composer-thumbnail-card" className="flex items-center flex-wrap gap-3 bg-neutral-950 p-2.5 rounded-xl border border-neutral-800">
                  <div className="relative w-20 h-20 rounded-lg bg-neutral-900 overflow-hidden shrink-0 border border-neutral-800 shadow-2xs select-none">
                    {selectedThumbnail ? (
                      <img
                        src={selectedThumbnail}
                        alt="Video terpilih"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Video className="w-6 h-6 text-neutral-400" />
                      </div>
                    )}
                    <span className="absolute bottom-1 right-1 bg-black/80 text-white text-[9px] px-1.5 py-0.5 rounded flex items-center gap-1 font-mono shadow-xs backdrop-blur-xs">
                      <Video className="w-2.5 h-2.5 text-emerald-400" />
                      <span>{selectedVideoDuration ? formatDuration(selectedVideoDuration) : "00:00"}</span>
                    </span>
                  </div>

                  <div className="flex-1 min-w-[140px] space-y-1">
                    <p className="text-xs font-semibold text-neutral-100 leading-snug">
                      {`Video siap dibagikan ${selectedVideoDuration ? `(${formatDuration(selectedVideoDuration)} / maks 00:30)` : "(Maks 30 dtk)"}`}
                    </p>
                    <div className="flex items-center flex-wrap gap-x-3 gap-y-1 pt-1">
                      <button
                        type="button"
                        onClick={openVideoPicker}
                        className="text-xs text-emerald-400 hover:text-emerald-300 font-semibold cursor-pointer"
                      >
                        Ganti Video
                      </button>
                      <span className="text-neutral-600">•</span>
                      <button
                        id="delete-selected-image-btn"
                        type="button"
                        onClick={() => {
                          setSelectedImages([]);
                          setSelectedFile(null);
                          setSelectedThumbnail(null);
                          setSelectedVideoDuration(null);
                          setDescription("");
                        }}
                        className="text-xs text-rose-400 hover:text-rose-300 font-semibold cursor-pointer"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div id="composer-thumbnail-card" className="bg-neutral-950 p-2.5 rounded-xl border border-neutral-800 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-neutral-100">
                      {selectedImages.length} / {MAX_PHOTOS_PER_POST} Foto siap dibagikan
                    </p>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleGalleryClick}
                        className="text-xs text-emerald-400 hover:text-emerald-300 font-semibold cursor-pointer"
                      >
                        Ganti Semua
                      </button>
                      <span className="text-neutral-600">•</span>
                      <button
                        id="delete-selected-image-btn"
                        type="button"
                        onClick={() => {
                          setSelectedImages([]);
                          setSelectedFile(null);
                          setSelectedThumbnail(null);
                          setSelectedVideoDuration(null);
                          setDescription("");
                        }}
                        className="text-xs text-rose-400 hover:text-rose-300 font-semibold cursor-pointer"
                      >
                        Hapus Semua
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                    {selectedImages.map((imgUrl, idx) => (
                      <div
                        key={`selected-photo-${idx}`}
                        className="relative w-20 h-20 rounded-lg bg-neutral-900 overflow-hidden shrink-0 border border-neutral-800 shadow-2xs select-none"
                      >
                        <img
                          src={imgUrl}
                          alt={`Foto terpilih ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedImages((prev) => prev.filter((_, i) => i !== idx));
                          }}
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 hover:bg-rose-600 text-white flex items-center justify-center transition cursor-pointer shadow-sm"
                          aria-label={`Hapus foto ${idx + 1}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}

                    {selectedImages.length < MAX_PHOTOS_PER_POST && (
                      <button
                        type="button"
                        onClick={() => addMorePhotosInputRef.current?.click()}
                        className="w-20 h-20 rounded-lg border border-dashed border-neutral-700 hover:border-emerald-500 bg-neutral-900/70 hover:bg-neutral-900 text-neutral-400 hover:text-emerald-400 flex flex-col items-center justify-center gap-1 shrink-0 transition cursor-pointer"
                        aria-label="Tambah foto lagi"
                      >
                        <Plus className="w-5 h-5" />
                        <span className="text-[10px] font-semibold">Tambah</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Peringatan Pedoman Komunitas Bebas Asusila & Santun (100% Gratis) */}
              <div className="bg-emerald-950/40 border border-emerald-800/50 rounded-xl p-2.5 text-xs text-emerald-200 flex items-start gap-2 select-none">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div className="text-[11px] leading-relaxed min-w-0 flex-1">
                  <span className="font-bold text-white">Pedoman Konten Santun Kareba&apos;Ta:</span> Dilarang keras mempublikasikan pornografi, busana seksi/terbuka berlebihan, goyangan erotis, pose julur lidah sensual, serta kata jorok atau makian.
                </div>
              </div>

              {/* KETIK DESKRIPSI KABAR (BATAS 3000 HURUF) */}
              <div className={`rounded-xl p-3 border transition space-y-1.5 ${
                moderationWarning
                  ? "border-red-500/70 bg-red-950/40"
                  : "bg-neutral-900 border-neutral-800 focus-within:border-emerald-500 focus-within:bg-neutral-950"
              }`}>
                <div className="flex items-center flex-wrap justify-between gap-1.5">
                  <label htmlFor="post-description-input" className="text-xs font-bold text-neutral-200 flex items-center gap-1.5">
                    <PenLine className="w-3.5 h-3.5 text-emerald-400" /> Deskripsi Kabar:
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handlePasteIntoComposer("media")}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-emerald-400 text-[10.5px] font-bold transition cursor-pointer active:scale-95"
                      title="Tempel teks yang sudah disalin"
                    >
                      <ClipboardPaste className="w-3 h-3" />
                      <span>Tempel</span>
                    </button>
                    <span className={`text-[11px] font-semibold ${description.trim().length >= 99 ? "text-emerald-400" : "text-amber-400"}`}>
                      {description.trim().length}/3000 {description.trim().length < 99 ? `(kurang ${99 - description.trim().length})` : "✓ Lolos (≥99 huruf)"}
                    </span>
                  </div>
                </div>
                <textarea
                  id="post-description-input"
                  value={description}
                  maxLength={3000}
                  rows={3}
                  onChange={(e) => setDescription(e.target.value.slice(0, 3000))}
                  placeholder="Ketik deskripsi kabar minimal 99 huruf (maks. 3000 huruf) agar dapat dibagikan..."
                  className="bg-transparent w-full min-w-0 outline-none text-base sm:text-sm text-neutral-100 placeholder-neutral-500 resize-none"
                  autoFocus
                />

                {/* Indikator Peringatan Kata Terlarang / Jorok */}
                {moderationWarning && (
                  <div className="mt-2 p-2.5 rounded-lg bg-red-950/80 border border-red-700/60 text-red-200 text-xs flex items-start gap-2 animate-fade-in">
                    <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    <div className="space-y-0.5 min-w-0 flex-1">
                      <p className="font-bold text-[11px]">Terdeteksi kata dilarang: &ldquo;{moderationWarning.flaggedWord}&rdquo;</p>
                      <p className="text-[10px] text-red-300 leading-tight">{moderationWarning.reason}</p>
                    </div>
                  </div>
                )}
              </div>

              {/* KETIK LOKASI MANUAL (BATAS 30 HURUF) */}
              <div className="bg-neutral-900 rounded-xl p-3 border border-neutral-800 focus-within:border-emerald-500 focus-within:bg-neutral-950 transition space-y-2">
                <div className="flex items-center flex-wrap justify-between gap-1.5">
                  <label htmlFor="post-location-input" className="text-xs font-bold text-neutral-200 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-yellow-500" /> Ketik Lokasi Manual:
                  </label>
                  <span className={`text-[11px] font-medium ${selectedLocation.length >= 30 ? "text-rose-400 font-bold" : "text-neutral-400"}`}>
                    {selectedLocation.length}/30
                  </span>
                </div>
                <input
                  id="post-location-input"
                  type="text"
                  maxLength={30}
                  value={selectedLocation}
                  onChange={(e) => setSelectedLocation(e.target.value.slice(0, 30))}
                  placeholder="Ketik lokasi (contoh: Danau Tempe, Sengkang)..."
                  className="bg-transparent w-full min-w-0 outline-none text-base sm:text-sm text-neutral-100 placeholder-neutral-500"
                />
              </div>

              {/* Tombol Publikasi Kabar - Bebas dari loading, orang bisa langsung posting lagi */}
              <div className="pt-1 pb-1">
                <button
                  id="publish-post-btn"
                  type="button"
                  onClick={handleCreatePost}
                  className="w-full py-3.5 px-4 text-xs sm:text-sm font-bold rounded-xl transition-all duration-200 flex flex-wrap items-center justify-center gap-2 text-center bg-[#00632B] hover:bg-[#004f22] text-white cursor-pointer shadow-md active:scale-[0.99]"
                >
                  <Send className="w-4 h-4 shrink-0" />
                  <span>Bagikan kabar sekarang</span>
                </button>
              </div>

              {/* Indikator Proses Loading Upload di Bawah Papan Tombol */}
              {uploadingCount > 0 && (
                <div className="w-full mt-2.5 p-3 rounded-xl bg-emerald-950/50 border border-emerald-800/60 flex items-center flex-wrap justify-between gap-2 text-xs text-emerald-200 shadow-xs animate-fade-in">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="w-4 h-4 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin shrink-0" />
                    <div className="flex flex-col min-w-0 leading-tight">
                      <span className="font-bold text-neutral-100 text-xs">
                        {uploadingCount > 1
                          ? `Sedang mengunggah ${uploadingCount} berita...`
                          : "Sedang mengunggah berita..."}
                      </span>
                      <span className="text-[11px] text-neutral-400 mt-0.5">
                        Formulir kosong & siap dipakai untuk posting lagi.
                      </span>
                    </div>
                  </div>
                  <span className="text-[10px] font-semibold text-emerald-300 bg-neutral-900 px-2 py-0.5 rounded-full border border-emerald-700/60 shadow-2xs shrink-0">
                    Latar Belakang
                  </span>
                </div>
              )}
            </section>
          </>
        )}

        {/* PEMBATAS SECTION RAPAT & GARIS PEMBATAS GELAP */}
        <div className="w-full h-[2px] bg-neutral-800" aria-hidden="true" />

        {/* FEED VERTIKAL WARGA - SEMUA KARTU RAPAT & DIBERI GARIS PEMBATAS ABU-ABU TERANG */}
        <section id="feed-vertical-container" className="w-full box-border bg-black">
          <div className="w-full px-3.5 sm:px-4 pt-3.5 pb-2.5 bg-black border-b border-neutral-800">
            <div className="flex items-center flex-wrap justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="font-bold text-sm tracking-tight text-neutral-100">
                  Kabar Warga
                </h2>
              </div>
                <button
                  id="help-kabar-warga-btn"
                  type="button"
                  onTouchStart={(e) => {
                    if (e.touches.length === 1) {
                      helpTapRef.current = {
                        x: e.touches[0].clientX,
                        y: e.touches[0].clientY,
                        time: Date.now(),
                      };
                    }
                  }}
                  onTouchEnd={(e) => {
                    if (!helpTapRef.current || e.changedTouches.length === 0) return;
                    const touch = e.changedTouches[0];
                    const dx = Math.abs(touch.clientX - helpTapRef.current.x);
                    const dy = Math.abs(touch.clientY - helpTapRef.current.y);
                    const duration = Date.now() - helpTapRef.current.time;
                    helpTapRef.current = null;

                    // HANYA buka jika sentuhan benar-benar ketukan diam di tempat (dx & dy < 5px) dan tidak sedang scrolling
                    if (dx < 5 && dy < 5 && duration >= 60 && duration <= 450 && !isScrollInteractionBlocked()) {
                      const lastScroll = (window as any).__KAREBATA_LAST_SCROLL_TIME__ || 0;
                      if (Date.now() - lastScroll > 350) {
                        setIsHelpOpen(true);
                      }
                    }
                  }}
                  onClick={() => {
                    // Hanya izinkan klik mouse di komputer desktop (bukan perangkat layar sentuh)
                    if (typeof window !== "undefined" && !("ontouchstart" in window) && !isScrollInteractionBlocked()) {
                      setIsHelpOpen(true);
                    }
                  }}
                  className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold text-amber-300 bg-amber-950/70 hover:bg-amber-900/70 active:bg-amber-900 rounded-lg border border-amber-700/60 shadow-2xs transition-all active:scale-95 cursor-pointer shrink-0"
                  aria-label="Layanan Pasang Iklan Sponsor & Promosi UMKM"
                >
                  <Megaphone className="w-3 h-3 text-amber-400" />
                  <span>Pasang Iklan</span>
                </button>
            </div>
          </div>

          <div className="w-full bg-black">
            {displayFeed.length === 0 ? (
              isInitialFeedLoading ? (
                <div className="divide-y-2 divide-neutral-800">
                  {[0, 1].map((idx) => (
                    <div key={idx} className="p-4 space-y-3 animate-pulse">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-full bg-neutral-800 shrink-0" />
                        <div className="flex-1 space-y-1.5">
                          <div className="h-3.5 w-32 bg-neutral-800 rounded" />
                          <div className="h-2.5 w-24 bg-neutral-900 rounded" />
                        </div>
                      </div>
                      <div className="w-full h-48 rounded-2xl bg-neutral-900" />
                      <div className="space-y-1.5">
                        <div className="h-4 w-5/6 bg-neutral-800 rounded" />
                        <div className="h-4 w-2/3 bg-neutral-900 rounded" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-5 sm:py-6 px-4 text-center flex flex-col items-center justify-center space-y-2.5 animate-fade-in">
                  <div className="w-14 h-14 rounded-full bg-neutral-900 border border-neutral-800 flex items-center justify-center text-neutral-400 shadow-2xs">
                    <Newspaper className="w-7 h-7 stroke-[1.75] text-neutral-400" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm sm:text-base font-bold text-neutral-100">Belum Ada Kabar Warga</h3>
                    <p className="text-xs text-neutral-400 max-w-xs leading-normal">
                      Aplikasi siap digunakan. Belum ada postingan warga yang diterbitkan. Jadilah yang pertama membagikan kabar!
                    </p>
                  </div>
                </div>
              )
            ) : (
              displayFeed.map((f, index) => (
              <Fragment key={f.id}>
                {index > 0 && (
                  <div
                    id={`post-divider-${index}`}
                    className="w-full h-[2px] bg-neutral-800"
                    aria-hidden="true"
                  />
                )}
                <article
                  id={`feed-post-${f.id}`}
                  data-post-id={f.id}
                  className={`w-full bg-black space-y-3 pt-3.5 pb-4 ${
                    highlightedPostId === f.id
                      ? "ring-2 ring-emerald-500 bg-emerald-950/20 shadow-md rounded-2xl"
                      : ""
                  }`}
                >
                  {/* Penanda bahwa postingan ini baru saja diunggah */}
                  {highlightedPostId === f.id && highlightSource === "new_upload" && (
                    <div className="mx-4 px-3.5 py-2 bg-gradient-to-r from-[#00632B] to-emerald-600 text-white text-[11px] font-bold rounded-lg flex items-center justify-between shadow-xs animate-pulse">
                      <div className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-200" />
                        <span>Kabar Anda berhasil diterbitkan & kini aktif!</span>
                      </div>
                      <span className="text-[10px] bg-white/20 px-1.5 py-0.5 rounded">Baru Saja</span>
                    </div>
                  )}

                  {/* Penanda bahwa postingan ini dibuka dari klik kartu */}
                  {highlightedPostId === f.id && highlightSource === "card" && (
                    <div className="mx-4 px-3 py-1.5 bg-[#00632B] text-white text-[11px] font-semibold rounded-lg flex items-center justify-between shadow-xs animate-pulse">
                      <div className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Kabar dari kartu yang Anda buka</span>
                      </div>
                      <span className="text-[10px] bg-white/20 px-1.5 py-0.5 rounded">Kabar Warga</span>
                    </div>
                  )}

                  {/* Penanda temuan pencarian langsung di media kabar */}
                  {highlightedPostId === f.id && highlightSource === "search" && (
                    <div className="mx-4 px-3 py-1.5 bg-[#00632B] text-white text-[11px] font-semibold rounded-lg flex items-center justify-between shadow-xs animate-pulse">
                      <div className="flex items-center gap-1.5">
                        <Search className="w-3.5 h-3.5" />
                        <span>Kabar berhasil ditemukan</span>
                      </div>
                      <span className="text-[10px] bg-white/20 px-1.5 py-0.5 rounded">Kabar Warga</span>
                    </div>
                  )}
                {/* Post Header: Responsif & rapih di semua ukuran layar */}
                <div className="px-3.5 sm:px-4 flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                    {/* Ikon Profil Penulis Kabar: Selalu Huruf Pertama Nama Pengguna */}
                    <div className="w-[clamp(42px,11.5vw,52px)] h-[clamp(42px,11.5vw,52px)] rounded-full bg-gradient-to-tr from-[#00632B] to-[#0A8742] ring-2 ring-emerald-500/35 ring-offset-1 ring-offset-black flex items-center justify-center text-[clamp(17px,4.8vw,22px)] font-bold text-white shadow-xs shrink-0 select-none">
                      {(f.user.replace(/^@/, "").trim()[0] || f.init || "W").toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-x-1.5 gap-y-0.5 min-w-0 flex-wrap">
                        <button
                          type="button"
                          onClick={() => {
                            const targetUser = f.user;
                            setSearchCategory("account");
                            setSearchQuery(`@${targetUser.replace(/^@/, "")}`);
                            setIsSearchOpen(true);
                          }}
                          className="text-[clamp(14.5px,4.2vw,17.5px)] font-bold text-neutral-100 tracking-[-0.01em] truncate max-w-full hover:text-emerald-400 transition-colors cursor-pointer text-left"
                          aria-label={`Lihat hanya postingan @${f.user}`}
                        >
                          {f.user.startsWith("@") ? f.user : `@${f.user}`}
                        </button>
                        <span className="text-neutral-600 text-[10px] shrink-0 select-none">·</span>
                        <span className="text-[clamp(11.5px,3vw,13px)] text-neutral-400 font-normal shrink-0 whitespace-nowrap">
                          {f.time}
                        </span>
                        {f.isEdited && (
                          <span className="text-[10px] text-neutral-400 italic shrink-0" title="Kabar ini telah diedit">
                            • (diedit)
                          </span>
                        )}
                      </div>
                      {f.location && (
                        <div className="flex items-center gap-1 text-[clamp(11.5px,3vw,13px)] text-neutral-400 mt-0.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => {
                              setSearchCategory("location");
                              setSearchQuery(f.location!);
                              setIsSearchOpen(true);
                            }}
                            className="flex items-center gap-1 text-neutral-400 hover:text-emerald-400 font-normal truncate max-w-full transition cursor-pointer text-left min-w-0"
                            aria-label={`Lihat semua postingan di ${f.location}`}
                          >
                            <MapPin className="w-[clamp(12px,3.2vw,13.5px)] h-[clamp(12px,3.2vw,13.5px)] text-yellow-500 shrink-0 inline" />
                            <span className="truncate">{f.location}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Icon Titik 3 di Atas Sudut Kanan Postingan */}
                  <div className="relative shrink-0">
                    <button
                      id={`post-menu-btn-${f.id}`}
                      type="button"
                      onClick={() => setActiveMenuPostId((prev) => (prev === f.id ? null : f.id))}
                      className="w-[clamp(36px,9.5vw,40px)] h-[clamp(36px,9.5vw,40px)] flex items-center justify-center text-neutral-400 hover:text-neutral-100 hover:bg-neutral-800 rounded-full transition cursor-pointer"
                      aria-label="Opsi postingan"
                    >
                      <MoreHorizontal className="w-[clamp(19px,5vw,22px)] h-[clamp(19px,5vw,22px)] text-neutral-400" />
                    </button>

                    {/* Menu Dropdown Opsi Postingan (Simpan, Laporkan, Hapus, Edit, Salin) */}
                    {activeMenuPostId === f.id && (
                      <>
                        {/* Backdrop untuk menutup menu saat klik di luar (tetap izinkan scroll vertikal) */}
                        <div
                          className="fixed inset-0 z-30"
                          style={{ touchAction: "pan-y" }}
                          onClick={() => setActiveMenuPostId(null)}
                        />

                        <div
                          className="absolute right-0 top-9 z-40 w-52 max-w-[calc(100vw-2rem)] bg-neutral-900 rounded-2xl shadow-xl border border-neutral-700 py-1.5 animate-in fade-in zoom-in-95 duration-100 overflow-hidden"
                        >
                          {/* 1. Opsi Simpan Kabar */}
                          <button
                            id={`menu-save-btn-${f.id}`}
                            type="button"
                            onClick={() => {
                              handleToggleSave(f.id);
                              setActiveMenuPostId(null);
                            }}
                            className="w-full px-3.5 py-2.5 text-left flex items-center gap-2.5 hover:bg-neutral-800 transition cursor-pointer group"
                          >
                            <Bookmark
                              className={`w-4 h-4 shrink-0 transition-transform group-hover:scale-110 ${
                                savedPostIds.includes(f.id)
                                  ? "fill-emerald-400 text-emerald-400"
                                  : "text-neutral-300"
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <p className={`text-xs font-bold leading-tight ${savedPostIds.includes(f.id) ? "text-emerald-400" : "text-neutral-100"}`}>
                                {savedPostIds.includes(f.id) ? "Batal Simpan" : "Simpan Kabar"}
                              </p>
                              <p className="text-[10px] text-neutral-400 leading-tight mt-0.5">
                                {savedPostIds.includes(f.id) ? "Keluarkan dari koleksi simpanan" : "Simpan untuk dibaca nanti"}
                              </p>
                            </div>
                          </button>

                          {/* 2. Opsi Edit & Hapus (Hanya pada postingan sendiri) ATAU Laporkan Kabar (Pada postingan akun lain) */}
                          {isMyPost(f) ? (
                            <>
                              <button
                                id={`menu-edit-btn-${f.id}`}
                                type="button"
                                onClick={() => {
                                  handleStartEditPost(f);
                                  setActiveMenuPostId(null);
                                }}
                                className="w-full px-3.5 py-2.5 text-left flex items-center gap-2.5 hover:bg-neutral-800 transition cursor-pointer group text-emerald-400"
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

                              <button
                                id={`menu-delete-btn-${f.id}`}
                                type="button"
                                onClick={() => {
                                  setPostToDelete({ id: f.id, title: f.text, img: f.img });
                                  setActiveMenuPostId(null);
                                }}
                                className="w-full px-3.5 py-2.5 text-left flex items-center gap-2.5 hover:bg-rose-950/50 transition cursor-pointer group text-rose-400"
                              >
                                <Trash2 className="w-4 h-4 shrink-0 transition-transform group-hover:scale-110 text-rose-400" />
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-bold leading-tight text-rose-400">
                                    Hapus Kabar
                                  </p>
                                  <p className="text-[10px] text-rose-300/80 leading-tight mt-0.5">
                                    Hapus postingan Anda
                                  </p>
                                </div>
                              </button>
                            </>
                          ) : (
                            <button
                              id={`menu-report-btn-${f.id}`}
                              type="button"
                              onClick={() => {
                                handleReportPost(f.id, f.user, f.text);
                                setActiveMenuPostId(null);
                              }}
                              className="w-full px-3.5 py-2.5 text-left flex items-center gap-2.5 hover:bg-rose-950/50 transition cursor-pointer group text-rose-400"
                            >
                              <Flag className="w-4 h-4 shrink-0 transition-transform group-hover:scale-110 text-rose-400" />
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-bold leading-tight text-rose-400">
                                  Laporkan Kabar
                                </p>
                                <p className="text-[10px] text-rose-300/80 leading-tight mt-0.5">
                                  Laporkan jika melanggar
                                </p>
                              </div>
                            </button>
                          )}

                          <div className="my-1 border-t border-neutral-800" />

                          {/* 3. Salin Teks Kabar */}
                          <button
                            id={`menu-copy-text-btn-${f.id}`}
                            type="button"
                            onClick={() => {
                              copyTextToClipboard(f.text);
                              showToast("Teks kabar berhasil disalin!");
                              setActiveMenuPostId(null);
                            }}
                            className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-neutral-800 transition cursor-pointer group"
                          >
                            <Copy className="w-4 h-4 shrink-0 text-neutral-300 transition-transform group-hover:scale-110" />
                            <span className="text-xs font-medium text-neutral-200">Salin Teks</span>
                          </button>

                          {/* 4. Salin Tautan */}
                          {SHOW_POST_SHARE_BUTTON && (
                            <button
                              id={`menu-copy-btn-${f.id}`}
                              type="button"
                              onClick={() => {
                                copyTextToClipboard(buildPostShareUrl(f.id));
                                handlePostShared(f.id);
                                showToast("Tautan kabar berhasil disalin");
                                setActiveMenuPostId(null);
                              }}
                              className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-neutral-800 transition cursor-pointer group"
                            >
                              <Link2 className="w-4 h-4 shrink-0 text-neutral-300 transition-transform group-hover:scale-110" />
                              <span className="text-xs font-medium text-neutral-200">Salin Tautan</span>
                            </button>
                          )}

                          {/* 4. Salin Link Aplikasi Kareba'Ta */}
                          <button
                            id={`menu-copy-app-link-btn-${f.id}`}
                            type="button"
                            onClick={() => {
                              copyTextToClipboard(KAREBATA_APP_URL);
                              showToast("Link Kareba'Ta berhasil disalin!");
                              setActiveMenuPostId(null);
                            }}
                            className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-neutral-800 transition cursor-pointer group"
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

                {/* Media Foto/Video ATAU Kartu Teks Elegan jika tanpa foto/video */}
                {f.img ? (
                  <div id={`feed-post-media-${f.id}`} className="w-full scroll-mt-20 feed-media-wrapper" style={{ touchAction: "pan-y" }}>
                    <FeedMedia
                      src={f.img}
                      images={f.images}
                      thumbnail={f.thumbnail}
                      alt={f.text}
                      description={f.text}
                      mediaType={f.mediaType}
                      author={{
                        name: f.name || f.user || "Warga Kareba",
                        username: f.user,
                        email: f.email || `${f.user}@karebata.id`,
                        location: f.location || "Kawasan Sekitar",
                        time: f.time,
                        initials: (f.user ? f.user.trim().replace(/^@/, "")[0] : f.init || "W").toUpperCase(),
                        avatar: f.avatar,
                        description: f.text,
                      }}
                      showGiftButton={(f.like || 0) >= giftMinLikes}
                      onOpenGift={() => setActiveGiftPost(f)}
                    />
                  </div>
                ) : (
                  <div className="w-full px-4 pt-1 pb-2">
                    <ExpandablePostText
                      text={f.text}
                      isExpanded={!!expandedPosts[f.id]}
                      onToggle={() => toggleExpandPost(f.id)}
                      maxLines={5}
                      variant="text-only"
                      containerId={`post-text-only-container-${f.id}`}
                    >
                      {(f.like || 0) >= giftMinLikes && (
                        <div className="mt-3 flex items-center justify-start">
                          <button
                            id={`gift-btn-${f.id}`}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveGiftPost(f);
                            }}
                            className="px-3 py-1.5 rounded-full bg-black/75 hover:bg-black/90 text-white transition cursor-pointer shadow-sm flex items-center gap-1.5 text-xs font-semibold active:scale-95"
                            aria-label="Pa'bere"
                          >
                            <Gift className="w-3.5 h-3.5 text-white shrink-0" />
                            <span>Pa'bere</span>
                          </button>
                        </div>
                      )}
                    </ExpandablePostText>
                  </div>
                )}

                {/* Post Content / Deskripsi di bawah media (Hanya jika memiliki foto/video) */}
                {f.img && (
                  <div className="px-4">
                    <ExpandablePostText
                      text={f.text}
                      isExpanded={!!expandedPosts[f.id]}
                      onToggle={() => toggleExpandPost(f.id)}
                      maxLines={3}
                      variant="media-caption"
                      containerId={`post-desc-container-${f.id}`}
                    />
                  </div>
                )}

                {/* Baris Ringkasan Reaksi (Kiri) & Jumlah Komentar (Kanan) */}
                {(f.like > 0 || (f.comments?.length || 0) > 0) && (
                  <div className="px-3.5 sm:px-4 pb-1.5 flex items-center flex-wrap justify-between gap-2 text-xs text-neutral-400">
                    <div className="min-w-0">
                      {f.like > 0 && (
                        <ReactionBadge
                          postId={f.id}
                          totalLikes={f.like}
                          reactions={f.reactions}
                        />
                      )}
                    </div>
                    {(f.comments?.length || 0) > 0 && (
                      <button
                        id={`comment-count-${f.id}`}
                        type="button"
                        onClick={() => {
                          if (!isScrollInteractionBlocked()) {
                            setActiveCommentItem(f);
                          }
                        }}
                        className="text-xs font-medium text-neutral-400 hover:text-emerald-400 hover:underline transition cursor-pointer ml-auto shrink-0 whitespace-nowrap"
                      >
                        {f.comments!.length.toLocaleString("id-ID")} Komentar
                      </button>
                    )}
                  </div>
                )}

                {/* Post Actions: Suka / Reaksi, Komentar, Bagikan (Kiri) & Jumlah Share (Kanan Sejajar Icon Share) */}
                <div className="px-3.5 sm:px-4 flex items-center flex-wrap justify-between gap-x-2 gap-y-1 text-[clamp(12.5px,3.4vw,14px)] font-bold text-neutral-300">
                  <div className="flex items-center flex-wrap gap-x-3.5 sm:gap-x-6 gap-y-1 min-w-0">
                    <ReactionButton
                      postId={f.id}
                      userReaction={userReactions[f.id] || f.userReaction}
                      isLiked={f.isLiked || likedPostIds.includes(f.id)}
                      onReact={handlePostReaction}
                      variant="feed"
                    />

                    <button
                      id={`comment-btn-${f.id}`}
                      type="button"
                      onClick={() => {
                        if (!isScrollInteractionBlocked()) {
                          setActiveCommentItem(f);
                        }
                      }}
                      className="flex items-center gap-1.5 py-1.5 min-h-[40px] cursor-pointer transition hover:text-emerald-400 text-neutral-400"
                      aria-label="Komentar"
                    >
                      <MessageSquare className="w-[clamp(18px,4.8vw,21px)] h-[clamp(18px,4.8vw,21px)] text-neutral-400" />
                      <span className="whitespace-nowrap font-bold">Komentar</span>
                    </button>

                    {SHOW_POST_SHARE_BUTTON && (
                      <button
                        id={`share-btn-${f.id}`}
                        type="button"
                        onClick={() => setActiveSharePostId((prev) => (prev === f.id ? null : f.id))}
                        className={`flex items-center gap-1.5 py-1.5 min-h-[40px] cursor-pointer transition ${
                          activeSharePostId === f.id ? "text-emerald-400 font-bold" : "hover:text-emerald-400 text-neutral-400"
                        }`}
                        aria-label="Bagikan"
                      >
                        <Share2 className="w-[clamp(18px,4.8vw,21px)] h-[clamp(18px,4.8vw,21px)] text-neutral-400" />
                        <span className="whitespace-nowrap font-bold">Bagikan</span>
                      </button>
                    )}
                  </div>

                  {SHOW_POST_SHARE_BUTTON && (f.shares || 0) > 0 && (
                    <button
                      id={`share-count-${f.id}`}
                      type="button"
                      onClick={() => setActiveSharePostId((prev) => (prev === f.id ? null : f.id))}
                      className="text-xs font-medium text-neutral-400 hover:text-emerald-400 hover:underline transition cursor-pointer ml-auto shrink-0 whitespace-nowrap"
                      aria-label={`Dibagikan ${f.shares!.toLocaleString("id-ID")} kali`}
                      title={`Dibagikan ${f.shares!.toLocaleString("id-ID")} kali`}
                    >
                      {f.shares!.toLocaleString("id-ID")}
                    </button>
                  )}
                </div>

                {/* Bar Bagikan Interaktif (FB, WA, Salin) */}
                {SHOW_POST_SHARE_BUTTON && activeSharePostId === f.id && (
                  <div className="mx-3.5 sm:mx-4 mt-2.5 px-3 py-0.5 bg-neutral-900 rounded-2xl border border-neutral-800 flex items-center flex-wrap justify-between gap-2 animate-fade-in">
                    <ShareBar
                      newsUrl={buildPostShareUrl(f.id)}
                      title={f.text}
                      onShared={() => {
                        handlePostShared(f.id);
                      }}
                      onShowToast={showToast}
                    />
                    <button
                      type="button"
                      onClick={() => setActiveSharePostId(null)}
                      className="p-1 rounded-full text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800 transition shrink-0"
                      aria-label="Tutup"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </article>

              {/* KARTU IKLAN BERSPONSOR DI SELA-SELA FEED BERITA WARGA */}
              {(() => {
                if (!adSettings.isEnabled) return null;
                const now = Date.now();
                const activeAds = adSettings.ads.filter(
                  (a) =>
                    a.isActive &&
                    (!a.expiresAt || a.expiresAt > now) &&
                    (a.displayFormat === "feed" || a.displayFormat === "both" || !a.displayFormat)
                );
                if (activeAds.length === 0) return null;

                const freq = Math.max(2, adSettings.frequency || 4);
                // Selipkan iklan secara otomatis setiap kelipatan `freq` berita
                const isAdSlot = (index + 1) % freq === 0;
                if (!isAdSlot) return null;

                const slotNum = Math.floor((index + 1) / freq) - 1;
                const adToShow = activeAds[slotNum % activeAds.length];

                return (
                  <div key={`ad-slot-${f.id}-${adToShow.id}`} className="w-full">
                    <div className="w-full h-[2px] bg-neutral-800" aria-hidden="true" />
                    <SponsorAdCard
                      ad={adToShow}
                      onOpenHelp={() => setIsHelpOpen(true)}
                      onShowToast={showToast}
                    />
                  </div>
                );
              })()}
            </Fragment>
          )))}
          </div>
        </section>

        {/* TOMBOL MELAYANG KEMBALI KE MEDIA DI ATAS (MUNCUL OTOMATIS SAAT TERSCROLL KE BAWAH) */}
        {showScrollTop && !isSearchOpen && (
          <button
            id="scroll-to-top-btn"
            type="button"
            onClick={scrollToTop}
            className="fixed z-40 bg-neutral-900/85 hover:bg-neutral-950 active:scale-90 text-white px-2.5 sm:px-3 py-1.5 rounded-full shadow-lg backdrop-blur-md border border-neutral-700/50 flex items-center gap-1.5 transition-all duration-200 cursor-pointer animate-fade-in group select-none"
            style={{
              bottom: "calc(1.25rem + env(safe-area-inset-bottom, 0px))",
              right: "max(0.875rem, calc((100vw - 500px) / 2 + 0.875rem))",
            }}
            aria-label="Kembali ke media paling atas"
          >
            <ChevronUp className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5] group-hover:-translate-y-0.5 transition-transform" />
            <span className="text-[11px] sm:text-xs font-semibold tracking-tight">Ke Atas</span>
          </button>
        )}



        {/* MODAL KONFIRMASI HAPUS POSTINGAN SENDIRI */}
        {postToDelete && (
          <div
            id="delete-post-modal-overlay"
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 w-full max-w-[500px] mx-auto box-border animate-fade-in touch-none overscroll-contain select-none"
            onClick={() => setPostToDelete(null)}
            onTouchMove={(e) => e.preventDefault()}
            onWheel={(e) => e.preventDefault()}
          >
            <div
              className="bg-neutral-950 border border-neutral-800 rounded-2xl w-full p-4 sm:p-5 space-y-4 shadow-2xl touch-auto select-auto box-border"
              onClick={(e) => e.stopPropagation()}
              onTouchMove={(e) => e.stopPropagation()}
              onWheel={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-base text-neutral-100">Hapus Kabar</h3>
                <button
                  type="button"
                  onClick={() => setPostToDelete(null)}
                  className="p-1 rounded-full text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800 transition cursor-pointer shrink-0"
                  aria-label="Tutup"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <p className="text-sm text-neutral-300 leading-relaxed">
                Apakah Anda yakin ingin menghapus kabar ini? Kabar akan dihapus dari Kareba&apos;Ta.
              </p>

              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  id="cancel-delete-post-btn"
                  type="button"
                  onClick={() => setPostToDelete(null)}
                  className="flex-1 min-w-[100px] py-2 text-xs font-semibold text-neutral-200 bg-neutral-800 hover:bg-neutral-700 rounded-xl transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  id="confirm-delete-post-btn"
                  type="button"
                  onClick={() => {
                    if (postToDelete) {
                      handleExecuteDeletePost(postToDelete.id, postToDelete.img);
                    }
                  }}
                  className="flex-1 min-w-[120px] py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl transition cursor-pointer shadow-xs"
                >
                  Hapus Kabar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL EDIT KABAR WARGA (TEKS, FOTO/VIDEO, DAN LOKASI) */}
        {editingPost && (
          <div
            id="edit-post-modal-overlay"
            className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 w-full max-w-[500px] mx-auto box-border animate-fade-in touch-none overscroll-contain select-none"
            onClick={() => {
              if (!isSavingPostEdit && !isProcessingEditMedia) {
                closeEditPostModal();
              }
            }}
            onTouchMove={(e) => e.preventDefault()}
            onWheel={(e) => e.preventDefault()}
          >
            <div
              className="bg-neutral-950 border border-neutral-800 rounded-3xl w-full p-4 sm:p-5 space-y-4 shadow-2xl touch-auto select-auto animate-in zoom-in-95 duration-150 box-border max-h-[90dvh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
              onTouchMove={(e) => e.stopPropagation()}
              onWheel={(e) => e.stopPropagation()}
            >
              {/* Input file tersembunyi untuk ganti foto/video */}
              <input
                ref={editMediaInputRef}
                type="file"
                accept="image/*,video/*"
                onChange={handleEditMediaSelect}
                className="hidden"
              />

              {/* Header Modal */}
              <div className="flex items-center justify-between gap-2 pb-1 border-b border-neutral-800">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-2xl bg-emerald-950/70 text-emerald-400 flex items-center justify-center border border-emerald-700/60 shadow-2xs shrink-0">
                    <Edit3 className="w-5 h-5 text-emerald-400" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-base text-neutral-100 leading-tight">Edit Kabar</h3>
                    <p className="text-xs text-neutral-400 mt-0.5">Ubah tulisan, foto/video, atau lokasi kabar</p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isSavingPostEdit || isProcessingEditMedia}
                  onClick={closeEditPostModal}
                  className="p-1.5 rounded-full text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800 transition cursor-pointer disabled:opacity-40 shrink-0"
                  aria-label="Tutup"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Area Ganti / Tambah Foto atau Video */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-neutral-300">Foto / Video</span>
                  <div className="flex items-center gap-1.5">
                    {editingPostMediaChanged && (
                      <button
                        type="button"
                        disabled={isSavingPostEdit || isProcessingEditMedia}
                        onClick={handleRevertEditMedia}
                        className="text-[11px] font-semibold text-neutral-300 hover:text-white px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 transition cursor-pointer disabled:opacity-50"
                      >
                        Batal Ganti
                      </button>
                    )}
                    <button
                      id="edit-change-media-btn"
                      type="button"
                      disabled={isSavingPostEdit || isProcessingEditMedia}
                      onClick={() => editMediaInputRef.current?.click()}
                      className="text-[11px] font-bold text-emerald-400 hover:text-white bg-emerald-950/60 hover:bg-[#00632B] border border-emerald-700/60 px-2.5 py-1 rounded-lg transition cursor-pointer disabled:opacity-50 flex items-center gap-1"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>{editingPostMediaUrl ? "Ganti Foto / Video" : "Tambah Foto / Video"}</span>
                    </button>
                  </div>
                </div>

                {isProcessingEditMedia ? (
                  <div className="w-full h-36 rounded-2xl bg-neutral-900 border border-neutral-800 flex flex-col items-center justify-center gap-2 text-xs text-neutral-400">
                    <div className="w-5 h-5 border-2 border-emerald-500/30 border-t-emerald-500 rounded-full animate-spin" />
                    <span>Memproses media...</span>
                  </div>
                ) : editingPostMediaUrl ? (
                  <div className="relative w-full rounded-2xl overflow-hidden bg-black border border-neutral-800 max-h-56 flex items-center justify-center">
                    {editingPostMediaType === "video" ? (
                      <video
                        src={editingPostMediaUrl}
                        poster={editingPostThumbnail || undefined}
                        controls
                        playsInline
                        className="w-full max-h-56 object-contain bg-black"
                      />
                    ) : (
                      <img
                        src={editingPostMediaUrl}
                        alt="Pratinjau edit media"
                        className="w-full max-h-56 object-contain bg-black"
                      />
                    )}
                    {editingPostMediaChanged && (
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-[#00632B] text-white text-[10px] font-bold shadow-xs">
                        Media Baru
                      </span>
                    )}
                  </div>
                ) : null}
              </div>

              {/* Area Input Teks */}
              <div className="space-y-1.5">
                <label htmlFor="edit-post-textarea" className="block text-xs font-semibold text-neutral-300">
                  Teks / Deskripsi Kabar
                </label>
                <div className="relative">
                  <textarea
                    id="edit-post-textarea"
                    rows={4}
                    value={editingPostText}
                    onChange={(e) => setEditingPostText(e.target.value)}
                    placeholder="Tuliskan perbaikan teks kabar Anda..."
                    disabled={isSavingPostEdit}
                    maxLength={3000}
                    className="w-full min-w-0 p-3.5 text-sm text-neutral-100 bg-neutral-900 rounded-2xl border border-neutral-800 focus:bg-neutral-950 focus:outline-hidden focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all placeholder:text-neutral-500 resize-none"
                    autoFocus
                  />
                  <div className="flex justify-end pr-1 text-[11px] text-neutral-400 font-medium">
                    <span>{editingPostText.length} / 3000 karakter</span>
                  </div>
                </div>
                {!checkContentModeration(editingPostText).isClean && (
                  <p className="text-[11px] text-rose-400 font-medium">
                    Peringatan: Teks terdeteksi mengandung kata tidak pantas ("{checkContentModeration(editingPostText).flaggedWord}").
                  </p>
                )}
              </div>

              {/* Area Input Lokasi */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="edit-post-location-input" className="flex items-center gap-1.5 text-xs font-semibold text-neutral-300">
                    <MapPin className="w-3.5 h-3.5 text-amber-500" />
                    <span>Lokasi Kabar</span>
                  </label>
                  <span className="text-[11px] text-neutral-400 font-medium">
                    {editingPostLocation.length}/30
                  </span>
                </div>
                <input
                  id="edit-post-location-input"
                  type="text"
                  value={editingPostLocation}
                  onChange={(e) => setEditingPostLocation(e.target.value.slice(0, 30))}
                  placeholder="Contoh: Makassar, Pantai Losari..."
                  disabled={isSavingPostEdit}
                  maxLength={30}
                  className="w-full min-w-0 px-3.5 py-2.5 text-sm text-neutral-100 bg-neutral-900 rounded-xl border border-neutral-800 focus:bg-neutral-950 focus:outline-hidden focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all placeholder:text-neutral-500"
                />
                {editingPostLocation.trim() && !checkContentModeration(editingPostLocation).isClean && (
                  <p className="text-[11px] text-rose-400 font-medium">
                    Peringatan: Lokasi mengandung kata tidak pantas ("{checkContentModeration(editingPostLocation).flaggedWord}").
                  </p>
                )}
              </div>

              {/* Tombol Aksi */}
              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  id="cancel-edit-post-btn"
                  type="button"
                  disabled={isSavingPostEdit || isProcessingEditMedia}
                  onClick={closeEditPostModal}
                  className="flex-1 min-w-[100px] py-2.5 text-xs font-semibold text-neutral-200 bg-neutral-800 hover:bg-neutral-700 rounded-xl transition cursor-pointer disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  id="save-edit-post-btn"
                  type="button"
                  disabled={isSavingPostEdit || isProcessingEditMedia || !editingPostText.trim()}
                  onClick={handleSavePostEdit}
                  className="flex-1 min-w-[140px] py-2.5 text-xs font-bold text-white bg-[#00632B] hover:bg-[#005224] rounded-xl transition cursor-pointer shadow-xs disabled:opacity-50 flex items-center justify-center gap-1.5"
                >
                  {isSavingPostEdit ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4 shrink-0" />
                      <span>Simpan Perubahan</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* HALAMAN / MODAL LAPORKAN KABAR - FULL SCREEN */}
        {reportPostData && (
          <div
            id="report-post-modal-overlay"
            className="fixed inset-0 z-50 bg-black flex flex-col w-full max-w-[500px] mx-auto box-border animate-fade-in touch-manipulation overscroll-none"
            style={{ touchAction: "manipulation", overscrollBehavior: "none", paddingTop: "env(safe-area-inset-top, 0px)" }}
          >
            {/* Header Full Screen */}
            <div className="sticky top-0 z-10 bg-black border-b border-neutral-800 px-4 py-3.5 flex items-center justify-between shadow-xs">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-red-950/80 border border-red-800/60 text-red-400 flex items-center justify-center shrink-0">
                  <Flag className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-neutral-100 leading-tight">Laporkan Kabar</h3>
                  <p className="text-xs text-neutral-400 mt-0.5">Kabar oleh @{reportPostData.user}</p>
                </div>
              </div>
              <button
                id="close-report-modal-btn"
                type="button"
                onClick={() => {
                  setReportPostData(null);
                  setReportSuccessInfo(null);
                }}
                className="p-2 rounded-full text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800 transition cursor-pointer"
                aria-label="Tutup Halaman Laporan"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {reportSuccessInfo ? (
              /* Tampilan Konfirmasi Sukses Pelaporan ala Instagram / Facebook */
              <div className="flex-1 overflow-y-auto p-6 flex flex-col items-center justify-center text-center animate-fade-in space-y-4">
                <div className="w-16 h-16 rounded-full bg-emerald-950/80 border border-emerald-700/60 text-emerald-400 flex items-center justify-center shadow-xs">
                  <ShieldCheck className="w-9 h-9" />
                </div>
                <div className="space-y-1.5 max-w-xs">
                  <h3 className="text-lg font-bold text-neutral-100">
                    Terima Kasih Atas Laporan Anda
                  </h3>
                  <p className="text-xs text-neutral-300 leading-relaxed">
                    Laporan Anda mengenai kabar dari <span className="font-semibold text-white">@{reportSuccessInfo.targetUser}</span> telah berhasil dikirimkan ke tim pengawas.
                  </p>
                </div>

                {/* Info Kotak Penjelasan */}
                <div className="w-full bg-neutral-950 border border-neutral-800 rounded-2xl p-4 text-left space-y-2.5 text-xs text-neutral-300">
                  <div className="flex items-start gap-2.5">
                    <div className="w-2 h-2 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
                    <p className="leading-snug">
                      <b>Postingan telah disembunyikan</b> dari linimasa beranda Anda agar Anda tidak melihatnya kembali.
                    </p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <div className="w-2 h-2 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
                    <p className="leading-snug">
                      <b>Identitas Anda aman & rahasia.</b> Pengguna yang dilaporkan tidak akan pernah mengetahui siapa yang melaporkan.
                    </p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <div className="w-2 h-2 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
                    <p className="leading-snug">
                      <b>Pengawas akan meninjau</b> konten ini dan mengambil tindakan tegas jika terbukti melanggar Pedoman Komunitas Kareba'Ta.
                    </p>
                  </div>
                </div>

                {/* Tombol Aksi */}
                <div className="w-full pt-2 space-y-2">
                  <button
                    id="finish-report-btn"
                    type="button"
                    onClick={() => {
                      setReportSuccessInfo(null);
                      setReportPostData(null);
                    }}
                    className="w-full py-3 px-4 bg-[#00632B] hover:bg-[#004f22] text-white font-bold text-sm rounded-xl transition cursor-pointer shadow-md"
                  >
                    Selesai
                  </button>
                  <button
                    id="undo-hide-post-btn"
                    type="button"
                    onClick={() => {
                      handleUnhidePost(reportSuccessInfo.postId);
                      setReportSuccessInfo(null);
                      setReportPostData(null);
                    }}
                    className="w-full py-2.5 px-4 text-neutral-400 hover:text-neutral-200 font-semibold text-xs transition cursor-pointer"
                  >
                    Batalkan Sembunyikan Postingan
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Konten Halaman Full Screen (Scrollable) */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                  {/* Kutipan konten yang dilaporkan */}
                  {reportPostData.text && (
                    <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 text-xs text-neutral-300 italic">
                      &ldquo;{reportPostData.text}&rdquo;
                    </div>
                  )}

                  {/* Pilihan alasan pelaporan dengan deskripsi tegas untuk asusila / sensual */}
                  <div>
                    <label className="text-xs font-bold text-neutral-200 block mb-2">
                      Pilih Alasan Pelaporan:
                    </label>
                    <div className="space-y-2">
                      {[
                        {
                          title: "Konten Asusila, Sensual & Pornografi",
                          desc: "Pakaian seksi/terbuka berlebihan, goyangan/tarian erotis, julur lidah sensual, atau gestur berbau pornografi.",
                        },
                        {
                          title: "Informasi Palsu / Hoaks",
                          desc: "Berita bohong, fitnah, atau kabar menyesatkan warga.",
                        },
                        {
                          title: "Ujaran Kebencian & Pelecehan",
                          desc: "SARA, perundungan, hinaan personal, atau pelecehan sesama warga.",
                        },
                        {
                          title: "Spam, Penipuan & Promosi Liar",
                          desc: "Iklan berulang, link berbahaya, penipuan uang, atau judi online.",
                        },
                        {
                          title: "Kekerasan & Bahaya Nyata",
                          desc: "Mendorong perkelahian, tawuran, senjata tajam, atau aksi kejahatan.",
                        },
                        {
                          title: "Pelanggaran Norma & Etika Lainnya",
                          desc: "Melanggar ketertiban dan pedoman etika komunitas Kareba'Ta.",
                        },
                      ].map((opt) => {
                        const isSelected = reportReason === opt.title;
                        return (
                          <label
                            key={opt.title}
                            onClick={() => setReportReason(opt.title)}
                            className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition select-none ${
                              isSelected
                                ? "border-red-500/80 bg-red-950/40 text-neutral-100 ring-1 ring-red-500/60 shadow-xs"
                                : "border-neutral-800 bg-neutral-950 hover:border-neutral-700 hover:bg-neutral-900 text-neutral-300"
                            }`}
                          >
                            {/* Cincin Lingkaran: Abu-abu netral secara default, berubah Merah saat dipilih */}
                            <div
                              className={`w-4 h-4 rounded-full mt-0.5 shrink-0 flex items-center justify-center transition-all ${
                                isSelected
                                  ? "border-2 border-red-500 bg-neutral-900 ring-2 ring-red-500/30"
                                  : "border-2 border-neutral-600 bg-neutral-900"
                              }`}
                            >
                              {isSelected && (
                                <div className="w-2 h-2 rounded-full bg-red-500 transition-transform scale-100" />
                              )}
                            </div>
                            <input
                              type="radio"
                              name="report_reason"
                              checked={isSelected}
                              onChange={() => setReportReason(opt.title)}
                              className="sr-only"
                            />
                            <div className="min-w-0">
                              <p className={`text-xs font-bold leading-tight ${isSelected ? "text-red-300" : "text-neutral-100"}`}>
                                {opt.title}
                              </p>
                              <p className="text-[11px] text-neutral-400 leading-normal mt-1">{opt.desc}</p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Catatan tambahan opsional */}
                  <div>
                    <label className="text-xs font-semibold text-neutral-300 block mb-1">
                      Keterangan Tambahan <span className="text-neutral-500 font-normal">(Opsional)</span>
                    </label>
                    <textarea
                      id="report-details-input"
                      value={reportDetails}
                      onChange={(e) => setReportDetails(e.target.value)}
                      placeholder="Jelaskan detail tindakan atau bagian yang melanggar..."
                      rows={3}
                      className="w-full bg-neutral-900 border border-neutral-700 rounded-xl p-3 text-base text-neutral-100 placeholder-neutral-500 outline-none focus:border-red-500 focus:bg-neutral-950 transition resize-none"
                    />
                  </div>

                  <div className="bg-amber-950/50 border border-amber-700/50 rounded-xl p-3 text-[11px] text-amber-200 leading-relaxed">
                    Laporan Anda bersifat rahasia. Tim moderator Kareba&apos;Ta akan segera meninjau dan menghapus konten jika terbukti melanggar norma komunitas.
                  </div>
                </div>

                {/* Footer Tombol Aksi Sticky di Bawah */}
                <div className="sticky bottom-0 bg-black border-t border-neutral-800 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] flex flex-wrap gap-2.5 shadow-lg">
                  <button
                    id="cancel-report-btn"
                    type="button"
                    onClick={() => setReportPostData(null)}
                    className="flex-1 min-w-[100px] py-3 text-xs font-semibold text-neutral-200 bg-neutral-800 hover:bg-neutral-700 rounded-xl transition cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    id="submit-report-btn"
                    type="button"
                    onClick={handleConfirmReport}
                    disabled={!reportReason}
                    className={`flex-1 min-w-[130px] py-3 text-xs font-bold text-white rounded-xl transition cursor-pointer shadow-md flex items-center justify-center gap-1.5 ${
                      reportReason
                        ? "bg-red-600 hover:bg-red-700 active:scale-[0.99]"
                        : "bg-neutral-800 text-neutral-500 cursor-not-allowed shadow-none"
                    }`}
                  >
                    <Flag className="w-4 h-4 shrink-0" />
                    <span>Kirim Laporan</span>
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* MODAL EDIT PROFIL WARGA (IN-APP) - LATAR GELAP */}
        {isEditProfileOpen && (
          <div
            id="edit-profile-modal-overlay"
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 w-full max-w-[500px] mx-auto box-border touch-none overscroll-contain select-none animate-fade-in"
            onClick={() => setIsEditProfileOpen(false)}
            onTouchMove={(e) => e.preventDefault()}
            onWheel={(e) => e.preventDefault()}
          >
            <div
              className="bg-neutral-950 border border-neutral-800 rounded-2xl w-full p-4 sm:p-5 space-y-4 shadow-2xl touch-auto select-auto box-border max-h-[90dvh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
              onTouchMove={(e) => e.stopPropagation()}
              onWheel={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-base text-neutral-100">Ubah Nama Pengguna</h3>
                  <p className="text-[11px] text-neutral-400">Maksimal 13 huruf</p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEditProfileOpen(false)}
                  className="text-neutral-400 hover:text-neutral-200 p-1 cursor-pointer rounded-lg hover:bg-neutral-800 transition"
                  aria-label="Tutup modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {/* Pratinjau Foto Profil dengan Huruf Pertama */}
              <div className="flex items-center gap-3 p-3 bg-neutral-900 rounded-xl border border-neutral-800">
                <div className="w-12 h-12 rounded-full bg-gradient-to-tr from-[#00632B] to-[#004f22] text-white font-extrabold text-xl flex items-center justify-center shrink-0 border-2 border-[#E5A000] select-none">
                  {(newUserNameInput.trim().replace(/^@/, "")[0] || (userName[0] || "W")).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-neutral-400 font-medium">Foto Profil (Huruf Pertama Nama Pengguna):</p>
                  <p className="text-sm font-bold text-neutral-100 truncate">
                    Huruf "{(newUserNameInput.trim().replace(/^@/, "")[0] || (userName[0] || "W")).toUpperCase()}"
                  </p>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="edit-username-input" className="text-xs text-neutral-300 font-medium">
                    Nama Pengguna
                  </label>
                  <span className={`text-[11px] font-semibold ${newUserNameInput.length >= 13 ? "text-amber-400" : "text-neutral-400"}`}>
                    {newUserNameInput.length}/13
                  </span>
                </div>
                <div className="relative flex items-center bg-neutral-900 rounded-xl border border-neutral-700 focus-within:border-emerald-500 focus-within:bg-neutral-950 transition-all">
                  <span className="pl-3.5 text-sm font-semibold select-none text-neutral-400">
                    @
                  </span>
                  <input
                    id="edit-username-input"
                    type="text"
                    maxLength={13}
                    value={newUserNameInput.replace(/^@/, "")}
                    onChange={(e) => {
                      const val = e.target.value.replace(/^@/, "").replace(/\s+/g, "_").slice(0, 13);
                      setNewUserNameInput(val);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && newUserNameInput.trim()) {
                        const trimmed = newUserNameInput.trim().replace(/^@/, "").slice(0, 13);
                        if (trimmed) {
                          setUserName(trimmed);
                          if (currentUser) {
                            localStorage.setItem(`karebata_custom_username_${currentUser.uid}`, trimmed);
                            localStorage.setItem(`karebata_registered_user_${currentUser.uid}`, trimmed);
                            if (currentUser.email) {
                              localStorage.setItem(`karebata_registered_${currentUser.email.toLowerCase()}`, trimmed);
                            }
                            saveUserProfile(currentUser.uid, trimmed, currentUser.email || undefined).catch(() => {});
                          }
                          localStorage.setItem("karebata_username", trimmed);
                          localStorage.setItem("karebata_last_registered_username", trimmed);
                          const cleanInit = (trimmed[0] || "W").toUpperCase();
                          setFeed((prev) =>
                            prev.map((item) =>
                              isMyPost(item)
                                ? { ...item, user: trimmed, name: trimmed, init: cleanInit, avatar: undefined }
                                : item
                            )
                          );
                          setPosts((prev) =>
                            prev.map((p) =>
                              isMyPost(p)
                                ? { ...p, user: trimmed, name: trimmed, init: cleanInit }
                                : p
                            )
                          );
                          setIsEditProfileOpen(false);
                          showToast(`Nama pengguna berhasil diperbarui: @${trimmed}`);
                        }
                      }
                    }}
                    placeholder="nama_kamu"
                    className="w-full py-2.5 pl-1 pr-3 bg-transparent text-sm font-bold text-neutral-100 placeholder:text-neutral-500 placeholder:font-normal outline-none"
                    autoFocus
                  />
                </div>
                <p className="text-[11px] text-neutral-400 mt-1.5">
                  Maksimal 13 karakter huruf/angka.
                </p>
              </div>
              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsEditProfileOpen(false)}
                  className="px-3 py-2 text-xs font-semibold text-neutral-300 hover:text-white transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  id="save-username-btn"
                  type="button"
                  disabled={!newUserNameInput.trim().replace(/^@/, "")}
                  onClick={() => {
                    const trimmed = newUserNameInput.trim().replace(/^@/, "").slice(0, 13);
                    if (trimmed) {
                      setUserName(trimmed);
                      if (currentUser) {
                        localStorage.setItem(`karebata_custom_username_${currentUser.uid}`, trimmed);
                        localStorage.setItem(`karebata_registered_user_${currentUser.uid}`, trimmed);
                        if (currentUser.email) {
                          localStorage.setItem(`karebata_registered_${currentUser.email.toLowerCase()}`, trimmed);
                        }
                        saveUserProfile(currentUser.uid, trimmed, currentUser.email || undefined).catch(() => {});
                      }
                      localStorage.setItem("karebata_username", trimmed);
                      localStorage.setItem("karebata_last_registered_username", trimmed);
                      const cleanInit = (trimmed[0] || "W").toUpperCase();
                      setFeed((prev) =>
                        prev.map((item) =>
                          isMyPost(item)
                            ? { ...item, user: trimmed, name: trimmed, init: cleanInit, avatar: undefined }
                            : item
                        )
                      );
                      setPosts((prev) =>
                        prev.map((p) =>
                          isMyPost(p)
                            ? { ...p, user: trimmed, name: trimmed, init: cleanInit }
                            : p
                        )
                      );
                      setIsEditProfileOpen(false);
                      showToast(`Nama pengguna berhasil diperbarui: @${trimmed}`);
                    }
                  }}
                  className={`px-4 py-2 text-xs font-semibold rounded-xl transition shadow-xs flex items-center gap-1.5 ${
                    newUserNameInput.trim().replace(/^@/, "")
                      ? "bg-[#00632B] hover:bg-[#004f22] text-white cursor-pointer active:scale-95"
                      : "bg-neutral-800 text-neutral-500 cursor-not-allowed shadow-none"
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Simpan</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* HALAMAN KOMENTAR LAYAR PENUH (FULL SCREEN) */}
        {activeCommentItem && (
          <div
            id="comments-fullscreen-page"
            className="fixed inset-0 z-[60] bg-black flex justify-center w-full h-[100dvh] overflow-hidden animate-fade-in"
          >
            <div
              className="w-full max-w-[500px] mx-auto box-border bg-black flex flex-col h-full overflow-hidden"
              style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
            >
            {/* Header Halaman Komentar Layar Penuh */}
            <header className="px-3.5 sm:px-4 py-3 sm:py-3.5 border-b border-neutral-800 bg-black flex items-center justify-between gap-2 sticky top-0 z-10 shrink-0">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => setActiveCommentItem(null)}
                  className="p-1.5 -ml-1.5 rounded-full text-neutral-200 hover:bg-neutral-800 transition active:scale-95 shrink-0"
                  aria-label="Kembali"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center flex-wrap gap-2">
                    <h2 className="font-bold text-base text-neutral-100 leading-tight">Komentar</h2>
                    <span className="px-2 py-0.5 text-xs font-semibold bg-neutral-800 text-neutral-300 rounded-full shrink-0">
                      {activeCommentItem.comments?.length || 0}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-400 truncate">Kabar oleh @{activeCommentItem.user}</p>
                </div>
              </div>
            </header>

            {/* Ringkasan Singkat Postingan yang Sedang Dikomentari */}
            <div className="px-3.5 sm:px-4 py-2.5 bg-neutral-950 border-b border-neutral-800 flex items-center gap-3 shrink-0">
              {activeCommentItem.img && activeCommentItem.img.trim() ? (
                <div className="w-10 h-10 rounded-lg overflow-hidden bg-neutral-900 shrink-0 border border-neutral-800">
                  {activeCommentItem.mediaType === "video" ? (
                    <video src={activeCommentItem.img} className="w-full h-full object-cover" />
                  ) : (
                    <img src={activeCommentItem.img} alt="Pratinjau" className="w-full h-full object-cover" />
                  )}
                </div>
              ) : (
                <div className="w-10 h-10 rounded-lg bg-emerald-950/70 flex items-center justify-center shrink-0 border border-emerald-700/60">
                  <PenLine className="w-4 h-4 text-emerald-400" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-neutral-100 truncate">
                  {activeCommentItem.name || `@${activeCommentItem.user}`}
                </p>
                <p className="text-xs text-neutral-400 truncate mt-0.5">
                  {activeCommentItem.text}
                </p>
              </div>
            </div>

            {/* List komentar Layar Penuh (berulir/bersarang di bawah komentar induk) */}
            <div className="p-3.5 sm:p-4 overflow-y-auto space-y-3.5 flex-1 bg-black">
              {activeCommentThreads.length > 0 ? (
                activeCommentThreads.map(({ comment: c, replies }) => {
                  const isCommentAuthor = Boolean(currentUser && c.user === userName);
                  const isPostOwner = Boolean(currentUser && isMyPost(activeCommentItem));
                  const canDeleteComment = isCommentAuthor || isPostOwner;
                  const resolvedCommentReaction = getResolvedCommentReaction(activeCommentItem.id, c);

                  return (
                    <div key={c.id} className="space-y-2">
                      {/* Komentar Induk */}
                      <div className="flex items-start gap-2.5 bg-neutral-950 p-3.5 rounded-xl border border-neutral-800 shadow-2xs">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#00632B] to-[#004f22] border-2 border-[#E5A000] text-white text-xs font-bold flex items-center justify-center shrink-0 shadow-2xs select-none">
                          {c.user?.[0] ? c.user[0].toUpperCase() : "W"}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center flex-wrap justify-between gap-1.5 min-w-0">
                            <span className="text-xs font-bold text-neutral-100 truncate max-w-full">
                              {c.user}
                            </span>
                            <span className="text-[10px] text-neutral-400 shrink-0 whitespace-nowrap">
                              {c.time}
                            </span>
                          </div>
                          <p className="text-xs text-neutral-200 mt-1 leading-relaxed whitespace-pre-wrap break-words">
                            {renderCommentWithMentions(c.text)}
                          </p>

                          <CommentActions
                            commentId={c.id}
                            likes={c.likes ?? 0}
                            isLiked={Boolean(resolvedCommentReaction)}
                            userReaction={resolvedCommentReaction}
                            reactions={c.reactions}
                            onReact={(reaction) => handleCommentReaction(c.id, reaction)}
                            onReply={() => handleReplyComment(c, c.id)}
                            onDelete={() =>
                              setCommentToDelete({
                                id: c.id,
                                text: c.text,
                                user: c.user,
                                isOtherUser: !isCommentAuthor && isPostOwner,
                              })
                            }
                            isOwner={canDeleteComment}
                          />
                        </div>
                      </div>

                      {/* Daftar Balasan Menjorok di Bawah Komentar Induk */}
                      {replies.length > 0 && (
                        <div className="ml-6 sm:ml-8 pl-3 border-l-2 border-emerald-700/45 space-y-2">
                          {replies.map((reply) => {
                            const isReplyAuthor = Boolean(currentUser && reply.user === userName);
                            const canDeleteReply = isReplyAuthor || isPostOwner;
                            const resolvedReplyReaction = getResolvedCommentReaction(activeCommentItem.id, reply);
                            return (
                              <div
                                key={reply.id}
                                className="flex items-start gap-2 bg-neutral-950/90 p-2.5 sm:p-3 rounded-xl border border-neutral-800/80 shadow-2xs"
                              >
                                <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-[#00632B] to-[#004f22] border border-[#E5A000] text-white text-[10px] font-bold flex items-center justify-center shrink-0 select-none mt-0.5">
                                  {reply.user?.[0] ? reply.user[0].toUpperCase() : "W"}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center flex-wrap justify-between gap-1.5 min-w-0">
                                    <span className="text-xs font-bold text-neutral-100 truncate max-w-full">
                                      {reply.user}
                                    </span>
                                    <span className="text-[10px] text-neutral-400 shrink-0 whitespace-nowrap">
                                      {reply.time}
                                    </span>
                                  </div>
                                  <p className="text-xs text-neutral-200 mt-1 leading-relaxed whitespace-pre-wrap break-words">
                                    {reply.replyToUser &&
                                      !(reply.text || "")
                                        .trim()
                                        .toLowerCase()
                                        .startsWith(`@${reply.replyToUser.trim().replace(/^@+/, "").toLowerCase()}`) && (
                                        <span className="font-extrabold text-emerald-400 mr-1">
                                          @{reply.replyToUser.trim().replace(/^@+/, "")}
                                        </span>
                                      )}
                                    {renderCommentWithMentions(reply.text)}
                                  </p>

                                  <CommentActions
                                    commentId={reply.id}
                                    likes={reply.likes ?? 0}
                                    isLiked={Boolean(resolvedReplyReaction)}
                                    userReaction={resolvedReplyReaction}
                                    reactions={reply.reactions}
                                    onReact={(reaction) => handleCommentReaction(reply.id, reaction)}
                                    onReply={() => handleReplyComment(reply, c.id)}
                                    onDelete={() =>
                                      setCommentToDelete({
                                        id: reply.id,
                                        text: reply.text,
                                        user: reply.user,
                                        isOtherUser: !isReplyAuthor && isPostOwner,
                                      })
                                    }
                                    isOwner={canDeleteReply}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                <div className="py-20 flex flex-col items-center justify-center text-center text-neutral-400">
                  <div className="w-12 h-12 rounded-full bg-neutral-900 border border-neutral-800 flex items-center justify-center text-neutral-400 mb-3">
                    <MessageSquare className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-medium text-neutral-300">Belum ada komentar</p>
                  <p className="text-xs text-neutral-500 mt-1">Jadilah yang pertama memberikan tanggapan!</p>
                </div>
              )}
            </div>

            {/* Input komentar baru di bagian bawah layar penuh */}
            {!currentUser ? (
              <div className="px-3 py-3 sm:p-4 border-t border-neutral-800 bg-black shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                <button
                  id="guest-comment-login-btn"
                  type="button"
                  onClick={() => {
                    setPendingUploadAction("comment");
                    setLoginRedirectMessage("Masuk dengan Akun Google terlebih dahulu untuk menulis dan membalas komentar.");
                    setIsLoginModalOpen(true);
                  }}
                  className="w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-left transition cursor-pointer"
                >
                  <span className="text-xs sm:text-sm text-neutral-400 font-medium truncate">
                    Masuk dengan Google untuk berkomentar...
                  </span>
                  <span className="px-3 py-1 bg-[#00632B] text-white text-xs font-bold rounded-full shrink-0 flex items-center gap-1.5">
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Masuk</span>
                  </span>
                </button>
              </div>
            ) : currentBanStatus.isBanned ? (
              <div className="p-3 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-rose-800/60 bg-rose-950/60 flex items-center flex-wrap justify-between gap-2.5 shrink-0 text-xs text-rose-200">
                <span className="font-semibold flex-1 min-w-[160px]">
                  Tabe' akun Anda telah ditangguhkan karena melanggar aturan komunitas.
                </span>
                <button
                  type="button"
                  onClick={() => setIsHelpOpen(true)}
                  className="px-2.5 py-1 bg-rose-700 hover:bg-rose-600 text-white font-bold rounded-lg transition shrink-0 cursor-pointer"
                >
                  Bantuan
                </button>
              </div>
            ) : (
              <div className="px-3 py-3 sm:p-4 border-t border-neutral-800 bg-black space-y-2 shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                {replyingTo && (
                  <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-emerald-950/50 border border-emerald-700/50 text-xs">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-neutral-400 shrink-0">Membalas</span>
                      <span className="font-extrabold text-emerald-400 truncate">@{replyingTo.user}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const prefix = `@${replyingTo.user}`;
                        if (commentInputText.trim().toLowerCase() === prefix.toLowerCase()) {
                          setCommentInputText("");
                        }
                        setReplyingTo(null);
                      }}
                      className="p-0.5 rounded-full text-neutral-400 hover:text-white hover:bg-neutral-800 transition shrink-0 cursor-pointer"
                      aria-label="Batal balas komentar"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                {!checkContentModeration(commentInputText).isClean && (
                  <div className="text-[11px] text-red-300 bg-red-950/70 border border-red-800/60 px-3 py-1.5 rounded-lg flex items-center gap-1.5 animate-fade-in">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-red-400" />
                    <span>Komentar mengandung kata tidak pantas/jorok. Mohon gunakan bahasa santun.</span>
                  </div>
                )}
                <div className="flex items-end flex-wrap gap-2 min-w-0 w-full box-border">
                  <div className="w-8 h-8 mb-1 rounded-full bg-gradient-to-tr from-[#00632B] to-[#004f22] border-2 border-[#E5A000] text-white text-xs font-bold flex items-center justify-center shrink-0 shadow-2xs select-none">
                    {(userName?.[0] || "W").toUpperCase()}
                  </div>
                  <textarea
                    ref={commentTextareaRef}
                    id="comment-input-field"
                    rows={1}
                    value={commentInputText}
                    onChange={(e) => setCommentInputText(e.target.value)}
                    placeholder={replyingTo ? `Balas komentar @${replyingTo.user}...` : "Tulis komentar santun"}
                    onKeyDown={(e) => {
                      const isTouch =
                        typeof window !== "undefined" &&
                        window.matchMedia("(pointer: coarse)").matches;
                      if (e.key === "Enter" && !e.shiftKey && !isTouch) {
                        e.preventDefault();
                        handleSubmitComment();
                      }
                    }}
                    style={{ maxHeight: "82px" }}
                    className={`flex-1 min-w-[120px] box-border border rounded-2xl px-3.5 py-2 text-sm leading-[22px] text-neutral-100 placeholder-neutral-500 outline-none transition resize-none break-words touch-pan-y ${
                      !checkContentModeration(commentInputText).isClean
                        ? "bg-red-950/50 border-red-700"
                        : "bg-neutral-900 border-neutral-700 focus:border-emerald-500 focus:bg-neutral-950"
                    }`}
                  />
                  <button
                    id="send-comment-btn"
                    type="button"
                    disabled={!commentInputText.trim() || !checkContentModeration(commentInputText).isClean}
                    onClick={handleSubmitComment}
                    className="w-10 h-10 bg-[#00632B] hover:bg-[#004f22] disabled:opacity-40 text-white rounded-full transition shadow-xs active:scale-95 flex items-center justify-center shrink-0 cursor-pointer disabled:cursor-not-allowed"
                    aria-label="Kirim Komentar"
                  >
                    <Send className="w-4 h-4 translate-x-0.5" />
                  </button>
                </div>
              </div>
            )}
            </div>
          </div>
        )}

        {/* MODAL KONFIRMASI HAPUS KOMENTAR SENDIRI */}
        {commentToDelete && (
          <div
            id="delete-comment-modal-overlay"
            className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 w-full max-w-[500px] mx-auto box-border animate-fade-in touch-none overscroll-contain select-none"
            onClick={() => setCommentToDelete(null)}
            onTouchMove={(e) => e.preventDefault()}
            onWheel={(e) => e.preventDefault()}
          >
            <div
              className="bg-neutral-950 border border-neutral-800 rounded-2xl w-full p-4 sm:p-5 space-y-4 shadow-2xl touch-auto select-auto box-border"
              onClick={(e) => e.stopPropagation()}
              onTouchMove={(e) => e.stopPropagation()}
              onWheel={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-base text-neutral-100">Hapus Komentar</h3>
                <button
                  type="button"
                  onClick={() => setCommentToDelete(null)}
                  className="p-1 rounded-full text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800 transition cursor-pointer shrink-0"
                  aria-label="Tutup"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-2">
                <p className="text-sm text-neutral-300 leading-relaxed">
                  {commentToDelete.isOtherUser && commentToDelete.user
                    ? `Apakah Anda yakin ingin menghapus komentar dari @${commentToDelete.user.replace(/^@/, "")} di postingan Anda?`
                    : "Apakah Anda yakin ingin menghapus komentar ini?"}
                </p>
                {commentToDelete.text && (
                  <p className="text-xs text-neutral-400 bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-2 line-clamp-2 italic">
                    &ldquo;{commentToDelete.text}&rdquo;
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  id="cancel-delete-comment-btn"
                  type="button"
                  onClick={() => setCommentToDelete(null)}
                  className="flex-1 min-w-[100px] py-2 text-xs font-semibold text-neutral-200 bg-neutral-800 hover:bg-neutral-700 rounded-xl transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  id="confirm-delete-comment-btn"
                  type="button"
                  onClick={() => {
                    if (commentToDelete) {
                      handleDeleteComment(commentToDelete.id);
                      setCommentToDelete(null);
                    }
                  }}
                  className="flex-1 min-w-[120px] py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl transition cursor-pointer shadow-xs"
                >
                  Hapus Komentar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* KOTAK SURAT KOMENTAR & BALASAN MASUK */}
        {isInboxOpen && (
          <div
            id="comment-inbox-modal"
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-2xs flex items-end sm:items-center justify-center sm:p-4 animate-fade-in"
            onClick={() => setIsInboxOpen(false)}
          >
            <div
              className="w-full max-w-[500px] mx-auto box-border bg-neutral-950 rounded-t-3xl sm:rounded-3xl shadow-2xl border border-neutral-800 flex flex-col max-h-[85vh] overflow-hidden animate-slide-up pb-[env(safe-area-inset-bottom,0px)]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header Kotak Surat */}
              <div className="px-3.5 sm:px-4 py-3.5 border-b border-neutral-800 flex items-center flex-wrap justify-between gap-2 bg-neutral-950 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="w-9 h-9 rounded-full bg-emerald-950/70 border border-emerald-700/60 text-emerald-400 flex items-center justify-center shrink-0">
                    <Mail className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center flex-wrap gap-2">
                      <h2 className="font-bold text-base text-neutral-100 leading-tight truncate">
                        Komentar Masuk
                      </h2>
                      {isAdminApprovalActive && pendingApprovalPosts.length > 0 && (
                        <span className="px-2 py-0.5 text-[11px] font-bold bg-amber-400 text-black rounded-full shrink-0">
                          {pendingApprovalPosts.length} Persetujuan
                        </span>
                      )}
                      {unreadCommentNotifCount > 0 && (
                        <span className="px-2 py-0.5 text-[11px] font-bold bg-rose-600 text-white rounded-full shrink-0">
                          {unreadCommentNotifCount} Baru
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-neutral-400 truncate">
                      {isAdminApprovalActive
                        ? "Antrean persetujuan admin, tanggapan warga & balasan nama"
                        : "Tanggapan warga pada kabarmu & balasan nama"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center flex-wrap gap-1 shrink-0">
                  {unreadCommentNotifCount > 0 && (
                    <button
                      id="mark-all-inbox-read-btn"
                      type="button"
                      onClick={() => markNotifsAsRead(incomingCommentNotifications.map((n) => n.id))}
                      className="text-[11px] font-bold text-emerald-400 hover:bg-emerald-950/60 px-2.5 py-1.5 rounded-lg transition cursor-pointer"
                    >
                      Tandai dibaca
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsInboxOpen(false)}
                    className="p-1.5 rounded-full text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800 transition cursor-pointer"
                    aria-label="Tutup"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Isi Daftar Persetujuan Admin & Komentar Masuk */}
              <div className="flex-1 overflow-y-auto divide-y divide-neutral-800 bg-black">
                {isAdminApprovalActive && Boolean(currentUser) && (
                  <div id="admin-approval-inbox-section" className="p-3.5 bg-neutral-950 border-b border-neutral-800">
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-300 flex items-center justify-center shrink-0">
                          <ShieldCheck className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                            <span>Persetujuan Kabar Warga</span>
                            {pendingApprovalPosts.length > 0 && (
                              <span className="px-1.5 py-0.5 text-[10px] font-extrabold bg-amber-400 text-black rounded-full leading-none">
                                {pendingApprovalPosts.length}
                              </span>
                            )}
                          </p>
                          <p className="text-[10px] text-neutral-400 truncate">
                            Mode persetujuan admin sedang aktif di Dasbor
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setIsInboxOpen(false);
                          setAdminInitialMenu("posts");
                          setAdminInitialPostFilter("pending");
                          if (typeof window !== "undefined") {
                            window.location.hash = "#/admin";
                          }
                          setViewMode("admin");
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-[11px] font-bold text-neutral-200 transition cursor-pointer shrink-0"
                      >
                        Buka Dasbor
                      </button>
                    </div>

                    {pendingApprovalPosts.length === 0 ? (
                      <div className="px-3 py-2 rounded-xl bg-neutral-900/70 border border-neutral-800 text-[11px] text-neutral-400 flex items-center gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>Tidak ada kabar berita yang menunggu persetujuan saat ini.</span>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {pendingApprovalPosts.map((post) => {
                          const authorHandle = (post.user || post.name || "warga").replace(/^@/, "");
                          const isBusy = processingApprovalPostId === post.id;
                          return (
                            <div
                              key={`pending-${post.id}`}
                              className="p-3 rounded-2xl bg-amber-950/20 border border-amber-500/35 space-y-2.5"
                            >
                              <div className="flex items-start gap-2.5">
                                <div className="w-8 h-8 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-xs font-bold flex items-center justify-center shrink-0">
                                  {(authorHandle[0] || "W").toUpperCase()}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center flex-wrap gap-1.5">
                                    <span className="text-xs font-bold text-neutral-100">@{authorHandle}</span>
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-300 text-[10px] font-bold border border-amber-500/30">
                                      <Clock className="w-2.5 h-2.5" />
                                      Menunggu ACC
                                    </span>
                                  </div>
                                  <p className="text-[10px] text-neutral-400 mt-0.5 truncate">
                                    {post.location || "Kawasan Sekitar"} • {post.time || "Baru saja"}
                                  </p>
                                  <p className="text-xs text-neutral-200 mt-1.5 line-clamp-3 leading-relaxed">
                                    {post.text || "Kabar warga baru"}
                                  </p>
                                </div>

                                {post.img && post.img.trim() && (
                                  <div className="w-12 h-12 rounded-xl overflow-hidden bg-neutral-900 border border-neutral-800 shrink-0">
                                    {post.mediaType === "video" ? (
                                      post.thumbnail ? (
                                        <img src={post.thumbnail} alt="" className="w-full h-full object-cover" />
                                      ) : (
                                        <div className="w-full h-full flex items-center justify-center text-emerald-400">
                                          <Video className="w-4 h-4" />
                                        </div>
                                      )
                                    ) : (
                                      <img src={post.img} alt="" className="w-full h-full object-cover" />
                                    )}
                                  </div>
                                )}
                              </div>

                              <div className="flex items-center justify-end gap-2 pt-1.5 border-t border-amber-500/20">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleQuickRejectPost(post)}
                                  className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/30 text-rose-300 text-xs font-bold transition cursor-pointer flex items-center gap-1 disabled:opacity-50"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  <span>Tolak</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleQuickApprovePost(post)}
                                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer flex items-center gap-1 shadow-xs disabled:opacity-50"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>{isBusy ? "Memproses..." : "Loloskan"}</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {!currentUser ? (
                  <div className="py-14 px-6 flex flex-col items-center justify-center text-center">
                    <div className="w-12 h-12 rounded-full bg-neutral-900 border border-neutral-800 flex items-center justify-center text-neutral-400 mb-3">
                      <Mail className="w-6 h-6" />
                    </div>
                    <p className="text-sm font-bold text-neutral-200">
                      Masuk untuk melihat pesan komentar
                    </p>
                    <p className="text-xs text-neutral-400 mt-1 max-w-[260px] leading-relaxed">
                      Notifikasi komentar baru pada kabar Anda dan balasan @nama akan tampil di sini.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setIsInboxOpen(false);
                        setLoginRedirectMessage("Masuk dengan Akun Google untuk melihat komentar & balasan masuk.");
                        setIsLoginModalOpen(true);
                      }}
                      className="mt-4 px-4 py-2 bg-[#00632B] hover:bg-[#004f22] text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer flex items-center gap-1.5"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>Masuk dengan Google</span>
                    </button>
                  </div>
                ) : incomingCommentNotifications.length === 0 ? (
                  isAdminApprovalActive && pendingApprovalPosts.length > 0 ? (
                    <div className="py-6 px-4 text-center text-xs text-neutral-500">
                      Belum ada komentar masuk lainnya.
                    </div>
                  ) : (
                    <div className="py-16 px-6 flex flex-col items-center justify-center text-center">
                      <div className="w-12 h-12 rounded-full bg-neutral-900 border border-neutral-800 flex items-center justify-center text-neutral-400 mb-3">
                        <Mail className="w-6 h-6" />
                      </div>
                      <p className="text-sm font-semibold text-neutral-300">
                        Belum ada komentar masuk
                      </p>
                      <p className="text-xs text-neutral-500 mt-1 max-w-[260px] leading-relaxed">
                        Jika ada warga mengomentari kabarmu atau membalas namamu, pesannya akan langsung muncul di sini.
                      </p>
                    </div>
                  )
                ) : (
                  incomingCommentNotifications.map((notif) => {
                    const isUnread = !readNotifIdSet.has(notif.id);
                    return (
                      <button
                        key={notif.id}
                        type="button"
                        onClick={() => {
                          markNotifsAsRead([notif.id]);
                          setIsInboxOpen(false);
                          setActiveCommentItem(notif.feedItem);
                        }}
                        className={`w-full px-4 py-3 text-left flex items-start gap-3 transition cursor-pointer ${
                          isUnread
                            ? "bg-emerald-950/40 hover:bg-emerald-950/60"
                            : "bg-neutral-950 hover:bg-neutral-900"
                        }`}
                      >
                        <div className="relative shrink-0 mt-0.5">
                          <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-[#00632B] to-[#004f22] border-2 border-[#E5A000] text-white text-xs font-bold flex items-center justify-center select-none">
                            {(notif.commentUser.replace(/^@/, "")[0] || "W").toUpperCase()}
                          </div>
                          {isUnread && (
                            <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-rose-600 border-2 border-neutral-950" />
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center flex-wrap justify-between gap-x-2 gap-y-0.5">
                            <p className="text-xs text-neutral-200 break-words">
                              <span className="font-bold text-neutral-100">@{notif.commentUser.replace(/^@/, "")}</span>{" "}
                              <span className="text-neutral-400">
                                {notif.type === "post_comment" ? "mengomentari kabarmu" : "membalas kamu"}
                              </span>
                            </p>
                            <span className="text-[10px] text-neutral-400 shrink-0">
                              {notif.commentTime}
                            </span>
                          </div>

                          <p className="text-xs font-medium text-neutral-200 mt-1 line-clamp-2 leading-relaxed">
                            "{renderCommentWithMentions(notif.commentText)}"
                          </p>
                          <p className="text-[11px] text-neutral-400 truncate mt-1">
                            Pada: {notif.postPreview}
                          </p>
                        </div>

                        {notif.postImg && notif.postImg.trim() && (
                          <div className="w-11 h-11 rounded-lg overflow-hidden bg-neutral-900 border border-neutral-800 shrink-0 self-center">
                            {notif.postMediaType === "video" ? (
                              notif.postThumbnail ? (
                                <img src={notif.postThumbnail} alt="" className="w-full h-full object-cover" />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center bg-neutral-900 text-white">
                                  <Video className="w-4 h-4 text-emerald-400" />
                                </div>
                              )
                            ) : (
                              <img src={notif.postImg} alt="" className="w-full h-full object-cover" />
                            )}
                          </div>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {/* HALAMAN PENCARIAN TERARAH: HASIL TAMPIL EKSKLUSIF DI SINI, BUKAN DI BERANDA */}
        <SearchModal
          isOpen={isSearchOpen}
          onClose={() => {
            setIsSearchOpen(false);
            setSearchQuery("");
            setSearchCategory("all");
          }}
          feed={feed}
          posts={posts}
          query={searchQuery}
          setQuery={setSearchQuery}
          activeCategory={searchCategory}
          onSelectCategory={(cat) => setSearchCategory(cat)}
          onOpenPostDetail={(post) => {
            const foundFeed = feed.find((f) => f.id === post.id);
            setActiveDetailPost((foundFeed || post) as PostItem);
          }}
          onDeletePost={(id, title, img) => {
            setPostToDelete({ id, title, img });
          }}
          isMyPost={(item) => isMyPost(item)}
        />

        {/* MODAL IKLAN POP-UP PROMOSI BERSPONSOR */}
        <SponsorPopupModal
          ad={activePopupAd}
          isOpen={Boolean(activePopupAd)}
          onClose={() => setActivePopupAd(null)}
          onShowToast={showToast}
        />

        {/* MODAL PUSAT BANTUAN & KONTAK WHATSAPP ADMIN DINAMIS */}
        <HelpContactModal
          isOpen={isHelpOpen}
          onClose={() => setIsHelpOpen(false)}
          settings={helpSettings}
          onShowToast={showToast}
        />

        {/* MODAL / HALAMAN LOGIN GOOGLE KAREBA'TA */}
        <LoginModal
          isOpen={isLoginModalOpen}
          onClose={() => {
            setIsLoginModalOpen(false);
            setPendingUploadAction(null);
            setLoginRedirectMessage(null);
          }}
          onSuccess={handleLoginSuccess}
          actionContext={pendingUploadAction}
          customMessage={loginRedirectMessage}
        />

        {/* MODAL / TAMPILAN DETAIL KABAR LAYAR PENUH (FULL SCREEN) UNTUK KARTU KABAR KAMU & KARTU TERSIMPAN */}
        {activeDetailPost && (
          <PostDetailModal
            post={activeDetailPost}
            feedItem={feed.find((f) => f.id === activeDetailPost.id)}
            views={feed.find((f) => f.id === activeDetailPost.id)?.views || activeDetailPost.views || 0}
            onClose={() => {
              setActiveDetailPost(null);
              setIsSharedDetailOpen(false);
            }}
            onShowToast={showToast}
            isOwner={activeDetailPost ? isMyPost(activeDetailPost) : false}
            isSaved={Boolean(activeDetailPost && savedPostIds.includes(activeDetailPost.id))}
            onToggleSave={handleToggleSave}
            onShare={handlePostShared}
            userName={userName}
            initial={(userName?.[0] || "W").toUpperCase()}
            isLoggedIn={Boolean(currentUser)}
            isSharedLanding={isSharedDetailOpen}
            isLiked={Boolean(
              feed.find((f) => f.id === activeDetailPost.id)?.isLiked ||
              likedPostIds.includes(activeDetailPost.id)
            )}
            likeCount={
              feed.find((f) => f.id === activeDetailPost.id)?.like || 0
            }
            userReaction={
              userReactions[activeDetailPost.id] ||
              feed.find((f) => f.id === activeDetailPost.id)?.userReaction
            }
            reactions={
              feed.find((f) => f.id === activeDetailPost.id)?.reactions
            }
            onReact={handlePostReaction}
            onToggleLike={(id) => handleToggleLike(id)}
            commentsCount={
              feed.find((f) => f.id === activeDetailPost.id)?.comments?.length || 0
            }
            onOpenComments={() => {
              const targetFeedItem = feed.find((f) => f.id === activeDetailPost.id);
              if (targetFeedItem) {
                setActiveCommentItem(targetFeedItem);
              } else {
                setActiveCommentItem({
                  id: activeDetailPost.id,
                  user: activeDetailPost.user || "warga",
                  name: activeDetailPost.name,
                  init: activeDetailPost.init || "W",
                  location: activeDetailPost.loc || "Kawasan Sekitar",
                  time: activeDetailPost.createdAt || "Baru saja",
                  img: activeDetailPost.img || "",
                  thumbnail: activeDetailPost.thumbnail,
                  mediaType: activeDetailPost.mediaType,
                  text: activeDetailPost.caption || activeDetailPost.title || "",
                  like: activeDetailPost.views || 0,
                  isLiked: false,
                  comments: [],
                });
              }
            }}
            onReport={(id, user) => {
              handleReportPost(id, user, activeDetailPost?.title || activeDetailPost?.caption);
              setActiveDetailPost(null);
            }}
            onEdit={(item) => handleStartEditPost(item)}
            onDelete={(item) => setPostToDelete({ id: item.id, title: (item as any).title || (item as any).text, img: item.img })}
            onOpenGift={(item) => {
              const targetFeedItem = feed.find((f) => f.id === item.id) || (item as FeedItem);
              setActiveGiftPost(targetFeedItem);
            }}
            minLikes={giftMinLikes}
          />
        )}

        {/* MODAL PERINGATAN BATAS DURASI (30 DETIK) ATAU UKURAN VIDEO (20 MB) */}
        {videoDurationAlert?.isOpen && (
          <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs animate-in fade-in duration-200">
            <div className="w-full max-w-[500px] mx-auto box-border bg-neutral-950 rounded-3xl p-4 sm:p-5 shadow-2xl border border-neutral-800 text-center space-y-4 max-h-[90dvh] overflow-y-auto">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-950/60 text-amber-400 flex items-center justify-center border border-amber-700/50 shadow-xs">
                <Clock className="w-7 h-7 text-amber-400" />
              </div>

              <div className="space-y-1.5">
                <h3 className="text-base font-extrabold text-neutral-100">
                  {videoDurationAlert.reason === "size"
                    ? "Ukuran Video Terlalu Besar"
                    : "Durasi Video Terlalu Panjang"}
                </h3>
                {videoDurationAlert.reason === "size" ? (
                  <p className="text-xs text-neutral-300 leading-relaxed">
                    Video yang Anda pilih berukuran{" "}
                    <span className="font-bold text-amber-400 font-mono">
                      {((videoDurationAlert.fileSizeBytes || 0) / (1024 * 1024)).toFixed(1)} MB
                    </span>
                    . Batas ukuran maksimal video di Kareba&apos;Ta adalah{" "}
                    <span className="font-bold text-emerald-400">{MAX_VIDEO_FILE_SIZE_MB} MB</span>.
                  </p>
                ) : (
                  <p className="text-xs text-neutral-300 leading-relaxed">
                    Video yang Anda pilih berdurasi{" "}
                    <span className="font-bold text-amber-400 font-mono">
                      {formatDuration(videoDurationAlert.duration || 0)}
                    </span>
                    . Batas durasi maksimal di Kareba&apos;Ta adalah{" "}
                    <span className="font-bold text-emerald-400">{MAX_VIDEO_DURATION_SECONDS} detik</span>.
                  </p>
                )}
              </div>

              <div className="bg-neutral-900 rounded-2xl p-3 border border-neutral-800 text-left space-y-1.5">
                <p className="text-[11px] font-bold text-neutral-100 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>
                    {videoDurationAlert.reason === "size"
                      ? `Kenapa dibatasi ${MAX_VIDEO_FILE_SIZE_MB} MB?`
                      : `Kenapa dibatasi ${MAX_VIDEO_DURATION_SECONDS} detik?`}
                  </span>
                </p>
                <p className="text-[11px] text-neutral-400 leading-normal">
                  Agar kabar warga tetap padat dan jelas, cepat diunggah di HP, serta hemat kuota dan tidak membuat warga lain buffering saat menonton di beranda.
                </p>
              </div>

              <div className="pt-1 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setVideoDurationAlert(null);
                    if (editingPost) {
                      editMediaInputRef.current?.click();
                    } else {
                      openVideoPicker();
                    }
                  }}
                  className="w-full py-2.5 px-4 bg-[#00632B] hover:bg-[#004f22] active:scale-98 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
                >
                  Pilih Video Lain (Maks. {MAX_VIDEO_DURATION_SECONDS} Detik / {MAX_VIDEO_FILE_SIZE_MB} MB)
                </button>
                <button
                  type="button"
                  onClick={() => setVideoDurationAlert(null)}
                  className="w-full py-2 px-4 text-neutral-400 hover:text-neutral-200 text-xs font-semibold rounded-xl hover:bg-neutral-800 transition cursor-pointer"
                >
                  Tutup &amp; Potong di Galeri HP
                </button>
              </div>
            </div>
          </div>
        )}

        {/* POP-UP PILIHAN MEDIA KUSTOM (HANYA KAMERA & GALERI, HILANGKAN PILIHAN JELAJAH FILE) */}
        {isMediaChoiceModalOpen && (
          <div
            id="media-choice-bottom-sheet"
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 w-full max-w-[500px] mx-auto box-border animate-fade-in select-none"
            onClick={() => setIsMediaChoiceModalOpen(false)}
          >
            <div
              className="w-full box-border bg-neutral-950 rounded-t-3xl sm:rounded-3xl p-4 sm:p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl border border-neutral-800 animate-slide-up space-y-4 max-h-[90dvh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Garis Handle Tarik */}
              <div className="w-10 h-1 bg-neutral-700 rounded-full mx-auto sm:hidden" />

              <div className="flex items-center justify-between gap-2 pb-2 border-b border-neutral-800">
                <div className="min-w-0 flex-1">
                  <h3 className="font-extrabold text-base text-neutral-100">
                    Bagikan Kabar Warga
                  </h3>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    Pilih kamera, foto galeri (maks. 5 foto), atau unggah video
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMediaChoiceModalOpen(false)}
                  className="p-1 rounded-full text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800 transition shrink-0"
                  aria-label="Tutup"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* 3 Pilihan Bersih & Jelas: Kamera, Galeri Foto (Maks. 5), atau Video */}
              <div className="flex flex-wrap gap-2.5 pt-1">
                {/* 1. Ambil dari Kamera Langsung */}
                <button
                  id="choice-camera-btn"
                  type="button"
                  onClick={() => {
                    setIsMediaChoiceModalOpen(false);
                    openCamera();
                  }}
                  className="flex-1 min-w-[84px] flex flex-col items-center justify-center p-3 bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 rounded-2xl gap-2 transition active:scale-95 cursor-pointer group"
                >
                  <div className="w-11 h-11 rounded-full bg-neutral-800 text-white border border-neutral-700 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                    <CameraIcon className="w-5 h-5" strokeWidth={2.2} />
                  </div>
                  <div className="text-center">
                    <p className="font-bold text-xs text-neutral-100">Kamera</p>
                    <p className="text-[9.5px] text-neutral-400 mt-0.5">Foto baru</p>
                  </div>
                </button>

                {/* 2. Pilih hingga 5 Foto dari Galeri HP */}
                <button
                  id="choice-gallery-btn"
                  type="button"
                  onClick={() => {
                    setIsMediaChoiceModalOpen(false);
                    openCustomGallery();
                  }}
                  className="flex-1 min-w-[84px] flex flex-col items-center justify-center p-3 bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 rounded-2xl gap-2 transition active:scale-95 cursor-pointer group"
                >
                  <div className="w-11 h-11 rounded-full bg-neutral-800 text-white border border-neutral-700 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                    <ImageIcon className="w-5 h-5" strokeWidth={2.2} />
                  </div>
                  <div className="text-center">
                    <p className="font-bold text-xs text-neutral-100">Galeri</p>
                    <p className="text-[9.5px] text-neutral-400 mt-0.5">Maks. 5 foto</p>
                  </div>
                </button>

                {/* 3. Pilih atau Rekam Video Pendek */}
                <button
                  id="choice-video-btn"
                  type="button"
                  onClick={() => {
                    setIsMediaChoiceModalOpen(false);
                    openVideoPicker();
                  }}
                  className="flex-1 min-w-[84px] flex flex-col items-center justify-center p-3 bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 rounded-2xl gap-2 transition active:scale-95 cursor-pointer group"
                >
                  <div className="w-11 h-11 rounded-full bg-neutral-800 text-white border border-neutral-700 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                    <Video className="w-5 h-5" strokeWidth={2.2} />
                  </div>
                  <div className="text-center">
                    <p className="font-bold text-xs text-neutral-100">Video</p>
                    <p className="text-[9.5px] text-neutral-400 mt-0.5">Maks. 30 detik</p>
                  </div>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsMediaChoiceModalOpen(false)}
                className="w-full py-2.5 text-center text-xs font-semibold text-neutral-400 hover:text-neutral-200 rounded-xl hover:bg-neutral-800 transition cursor-pointer"
              >
                Batal
              </button>
            </div>
          </div>
        )}

        {/* MODAL / PAPAN UNGGAH TEKS KABAR WARGA (BATAS 3000 HURUF) */}
        {isTextPostModalOpen && (
          <div
            id="text-post-modal"
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 w-full max-w-[500px] mx-auto box-border animate-fade-in"
            onClick={() => {
              if (!isPublishingTextPost) setIsTextPostModalOpen(false);
            }}
          >
            <div
              className="w-full box-border bg-neutral-950 rounded-t-3xl sm:rounded-3xl p-4 sm:p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl border border-neutral-800 animate-slide-up space-y-4 max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Garis Handle Tarik */}
              <div className="w-10 h-1 bg-neutral-700 rounded-full mx-auto sm:hidden" />

              {/* Header Papan Tulis Kabar */}
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-neutral-800 select-none">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="w-9 h-9 rounded-full bg-[#00632B] text-white flex items-center justify-center font-bold text-sm shadow-xs shrink-0">
                    {initial}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-extrabold text-sm text-neutral-100">
                      Tulis Kabar Warga
                    </h3>
                    <p className="text-[11px] text-neutral-400 truncate">
                      Sebagai <span className="font-bold text-emerald-400">@{userName}</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsTextPostModalOpen(false)}
                  className="p-1.5 rounded-full text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800 transition shrink-0"
                  aria-label="Tutup"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Pedoman Komunitas Santun Ringkas */}
              <div className="bg-emerald-950/40 border border-emerald-800/50 rounded-xl p-2.5 text-xs text-emerald-200 flex items-start gap-2 select-none">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div className="text-[11px] leading-relaxed min-w-0 flex-1">
                  <span className="font-bold text-white">Bahasa Santun:</span> Gunakan tutur kata yang santun, bebas dari ujaran kebencian, fitnah, kata jorok atau makian.
                </div>
              </div>

              {/* Kotak Textarea Papan Teks (Batas 3000 Huruf) */}
              <div className="bg-neutral-900 rounded-2xl p-3.5 border border-neutral-800 focus-within:border-emerald-500 focus-within:bg-neutral-950 transition space-y-2">
                <div className="flex items-center flex-wrap justify-between gap-1.5 text-xs">
                  <label htmlFor="text-post-textarea" className="font-bold text-neutral-200 flex items-center gap-1.5">
                    <PenLine className="w-3.5 h-3.5 text-emerald-400" /> Teks Kabar Warga:
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      id="paste-text-post-btn"
                      type="button"
                      onClick={() => handlePasteIntoComposer("text")}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-emerald-400 text-[11px] font-bold transition cursor-pointer active:scale-95"
                      title="Tempel teks yang sudah disalin"
                    >
                      <ClipboardPaste className="w-3.5 h-3.5" />
                      <span>Tempel</span>
                    </button>
                    <span className={`text-[11px] font-mono font-semibold ${
                      textPostContent.trim().length >= 99
                        ? "text-emerald-400 font-bold"
                        : "text-amber-400 font-semibold"
                    }`}>
                      {textPostContent.trim().length}/3000 {textPostContent.trim().length >= 99 ? "✓ (Minimal 99 tercapai)" : `(Kurang ${99 - textPostContent.trim().length} huruf)`}
                    </span>
                  </div>
                </div>
                <textarea
                  id="text-post-textarea"
                  value={textPostContent}
                  maxLength={3000}
                  rows={5}
                  onChange={(e) => setTextPostContent(e.target.value.slice(0, 3000))}
                  placeholder="Ketik kabar atau informasi warga sekitar hari ini (maks. 3000 huruf)..."
                  className="bg-transparent w-full min-w-0 outline-none text-base sm:text-sm text-neutral-100 placeholder-neutral-500 resize-none leading-relaxed"
                  autoFocus
                />
              </div>

              {/* Lokasi Kabar (Wajib Diisi / Maks 30 Huruf) */}
              <div className={`rounded-xl p-3 border transition space-y-1.5 ${
                textPostLocation.trim()
                  ? "bg-neutral-950 border-emerald-500/60"
                  : "bg-neutral-900 border-neutral-800 focus-within:border-emerald-500 focus-within:bg-neutral-950"
              }`}>
                <div className="flex items-center flex-wrap justify-between gap-1.5 text-xs">
                  <label htmlFor="text-post-loc-input" className="font-bold text-neutral-200 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-amber-500" /> Lokasi Kabar (Wajib):
                  </label>
                  <span className={`text-[10px] font-medium ${textPostLocation.length >= 30 ? "text-rose-400 font-bold" : textPostLocation.trim() ? "text-emerald-400 font-semibold" : "text-neutral-400"}`}>
                    {textPostLocation.length}/30 {textPostLocation.trim() ? "✓" : ""}
                  </span>
                </div>
                <input
                  id="text-post-loc-input"
                  type="text"
                  maxLength={30}
                  value={textPostLocation}
                  onChange={(e) => setTextPostLocation(e.target.value.slice(0, 30))}
                  placeholder="Contoh: Danau Tempe, Sengkang..."
                  className="bg-transparent w-full min-w-0 outline-none text-sm text-neutral-100 placeholder-neutral-500"
                />
              </div>

              {/* Tombol Bagikan Kabar Teks - Berubah Hijau Aktif HANYA JIKA Teks Minimal 99 Huruf & Lokasi Terisi */}
              <div className="pt-1 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsTextPostModalOpen(false)}
                  disabled={isPublishingTextPost}
                  className="flex-1 min-w-[88px] py-3 text-xs font-semibold text-neutral-200 hover:text-white bg-neutral-800 hover:bg-neutral-700 rounded-xl transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  id="submit-text-post-btn"
                  type="button"
                  disabled={textPostContent.trim().length < 99 || !textPostLocation.trim() || isPublishingTextPost}
                  onClick={handleCreateTextPost}
                  className={`flex-[2] min-w-[175px] py-3 px-4 text-xs sm:text-sm font-bold rounded-xl transition-all duration-200 flex flex-wrap items-center justify-center gap-2 text-center ${
                    textPostContent.trim().length >= 99 && textPostLocation.trim() && !isPublishingTextPost
                      ? "bg-[#00632B] hover:bg-[#004f22] text-white cursor-pointer shadow-md active:scale-[0.99]"
                      : "bg-neutral-800 text-neutral-500 cursor-not-allowed shadow-none"
                  }`}
                >
                  <Send className="w-4 h-4 shrink-0" />
                  <span>
                    {isPublishingTextPost ? "Menerbitkan..." : "Bagikan Kabar Teks"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL BERI HADIAH APRESIASI DANA (SAAT POSTINGAN MEMENUHI SYARAT LIKE) */}
        {activeGiftPost && (
          <RewardGiftModal
            post={activeGiftPost}
            isOpen={Boolean(activeGiftPost)}
            onClose={() => setActiveGiftPost(null)}
            onShowToast={showToast}
            nominalOptions={appConfig.giftNominals}
            minLikes={giftMinLikes}
          />
        )}

        {/* MODAL PENGATURAN REKENING BANK & DOMPET HADIAH WARGA */}
        <WalletSettingsModal
          isOpen={isWalletSettingsOpen}
          onClose={() => setIsWalletSettingsOpen(false)}
          currentPayoutMethod={myPayoutMethod}
          currentBankName={myBankName}
          currentBankAccountNumber={myBankAccountNumber}
          currentBankAccountName={myBankAccountName}
          currentDanaNumber={myDanaNumber}
          currentDanaName={myDanaName}
          currentQrisUrl={myQrisUrl}
          onSave={async (data) => {
            if (data.payoutMethod) setMyPayoutMethod(data.payoutMethod);
            if (data.bankName) setMyBankName(data.bankName);
            if (data.bankAccountNumber !== undefined) setMyBankAccountNumber(data.bankAccountNumber);
            if (data.bankAccountName !== undefined) setMyBankAccountName(data.bankAccountName);
            if (data.danaNumber !== undefined) setMyDanaNumber(data.danaNumber);
            if (data.danaName !== undefined) setMyDanaName(data.danaName);
            if (data.qrisUrl !== undefined) setMyQrisUrl(data.qrisUrl);

            try {
              if (currentUser?.uid) {
                if (data.payoutMethod) localStorage.setItem(`karebata_payout_method_${currentUser.uid}`, data.payoutMethod);
                if (data.bankName) localStorage.setItem(`karebata_bank_name_${currentUser.uid}`, data.bankName);
                if (data.bankAccountNumber) localStorage.setItem(`karebata_bank_account_number_${currentUser.uid}`, data.bankAccountNumber);
                if (data.bankAccountName) localStorage.setItem(`karebata_bank_account_name_${currentUser.uid}`, data.bankAccountName);
                if (data.danaNumber) localStorage.setItem(`karebata_dana_number_${currentUser.uid}`, data.danaNumber);
                if (data.danaName) localStorage.setItem(`karebata_dana_name_${currentUser.uid}`, data.danaName);
                if (data.qrisUrl) localStorage.setItem(`karebata_qris_url_${currentUser.uid}`, data.qrisUrl);
              }
              if (data.payoutMethod) localStorage.setItem("karebata_my_payout_method", data.payoutMethod);
              if (data.bankName) localStorage.setItem("karebata_my_bank_name", data.bankName);
              if (data.bankAccountNumber) localStorage.setItem("karebata_my_bank_account_number", data.bankAccountNumber);
              if (data.bankAccountName) localStorage.setItem("karebata_my_bank_account_name", data.bankAccountName);
              if (data.danaNumber) localStorage.setItem("karebata_my_dana_number", data.danaNumber);
              if (data.danaName) localStorage.setItem("karebata_my_dana_name", data.danaName);
              if (data.qrisUrl) localStorage.setItem("karebata_my_qris_url", data.qrisUrl);
            } catch {}

            if (currentUser?.uid) {
              await saveUserWalletToFirestore(currentUser.uid, data);
            }
          }}
          onShowToast={showToast}
        />
      </div>
    </div>
    {splashOverlay}
    </>
  );
}
