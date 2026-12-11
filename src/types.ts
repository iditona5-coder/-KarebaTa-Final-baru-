export type ReactionType = "❤️" | "😆" | "🥲" | "😱" | "😡";

export interface EmojiReactionOption {
  type: ReactionType;
  label: string;
  color: string;
  activeBg: string;
}

export const EMOJI_REACTIONS: EmojiReactionOption[] = [
  { type: "❤️", label: "Suka", color: "text-red-500", activeBg: "bg-red-50" },
  { type: "😆", label: "Lucu", color: "text-amber-500", activeBg: "bg-amber-50" },
  { type: "🥲", label: "Sedih", color: "text-blue-500", activeBg: "bg-blue-50" },
  { type: "😱", label: "Kaget", color: "text-orange-500", activeBg: "bg-orange-50" },
  { type: "😡", label: "Geram", color: "text-rose-600", activeBg: "bg-rose-50" },
];

export interface PostItem {
  id: string;
  title: string;
  loc: string;
  img: string;
  images?: string[];
  thumbnail?: string;
  fileId?: string;
  fileIds?: string[];
  thumbFileId?: string;
  mediaType?: "image" | "video";
  caption?: string;
  createdAt?: string;
  name?: string;
  email?: string;
  user?: string;
  init?: string;
  avatar?: string;
  authorUid?: string;
  isMyPost?: boolean;
  shares?: number;
  saves?: number;
  views?: number;
  like?: number;
  isLiked?: boolean;
  userReaction?: ReactionType;
  reactions?: Record<string, number>;
  createdAtTimestamp?: number;
  payoutMethod?: "bank" | "dana" | "qris";
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
  danaNumber?: string;
  danaName?: string;
  qrisUrl?: string;
  isAdminPost?: boolean;
  isEdited?: boolean;
  approvalStatus?: "approved" | "pending" | "rejected";
}

export interface CommentItem {
  id: string;
  user: string;
  text: string;
  time: string;
  likes?: number;
  isLiked?: boolean;
  reactions?: Record<string, number>;
  userReactions?: Record<string, string>;
  userReaction?: ReactionType;
  parentId?: string;
  replyToUser?: string;
}

export interface FeedItem {
  id: string;
  user: string;
  init: string;
  name?: string;
  email?: string;
  avatar?: string;
  time: string;
  text: string;
  img: string;
  images?: string[];
  thumbnail?: string;
  fileId?: string;
  fileIds?: string[];
  thumbFileId?: string;
  mediaType?: "image" | "video";
  like: number;
  likedBy?: string[];
  isLiked?: boolean;
  userReaction?: ReactionType;
  reactions?: Record<string, number>;
  userReactions?: Record<string, string>;
  comments?: CommentItem[];
  location?: string;
  authorUid?: string;
  isMyPost?: boolean;
  shares?: number;
  saves?: number;
  views?: number;
  isHidden?: boolean;
  category?: string;
  createdAtTimestamp?: number;
  payoutMethod?: "bank" | "dana" | "qris";
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
  danaNumber?: string;
  danaName?: string;
  qrisUrl?: string;
  isAdminPost?: boolean;
  isEdited?: boolean;
  approvalStatus?: "approved" | "pending" | "rejected";
}

export interface UserWalletSettings {
  payoutMethod?: "bank" | "dana" | "qris";
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
  danaNumber?: string;
  danaName?: string;
  qrisUrl?: string;
  updatedAt?: number;
}

export interface ReportItem {
  id: string;
  postId: string;
  targetUser: string;
  postText?: string;
  reason: string;
  details?: string;
  reporterName?: string;
  status: "pending" | "resolved" | "dismissed";
  createdAt: number;
  timeString: string;
}

export interface HelpSettings {
  whatsappNumber: string;
  whatsappGreeting: string;
  adminName?: string;
  workingHours?: string;
  helpEmail?: string;
  helpInfo?: string;
  updatedAt?: number;
}

export const DEFAULT_HELP_SETTINGS: HelpSettings = {
  whatsappNumber: "085351037179",
  whatsappGreeting: "Halo Admin Kareba, saya ingin bertanya dan butuh informasi bantuan...",
  adminName: "Admin Layanan Kareba",
  workingHours: "Setiap Hari: 08.00 - 21.00 WITA",
  helpEmail: "iditona5@gmail.com",
  helpInfo: "Layanan resmi bantuan warga Kareba: pengaduan warga, konfirmasi kabar darurat, bantuan teknis, dan pemasangan iklan sponsor.",
};

export interface BannedUser {
  id: string;
  identifier: string;
  userName?: string;
  email?: string;
  reason: string;
  bannedAt: string;
  timestamp: number;
  bannedBy?: string;
}

export interface SponsorAd {
  id: string;
  title: string;
  advertiserName: string;
  badgeText?: string;
  description: string;
  mediaType?: "image" | "video";
  imageUrl: string;
  videoUrl?: string;
  thumbnailUrl?: string;
  actionType: "whatsapp" | "link" | "none";
  actionTarget?: string; // Nomor WhatsApp atau URL website (opsional)
  actionButtonText: string;
  isActive: boolean;
  createdAt: number;
  expiryDate?: string;
  expiresAt?: number; // Timestamp milidetik saat iklan otomatis berakhir (0 / undefined = selamanya)
  durationDays?: number; // Pilihan durasi: 0 (selamanya), 3, 7, 14, 30 hari
  location?: string;
  // Format tampilan: "feed" (di sela postingan), "popup" (modal pop-up melayang), atau "both" (keduanya)
  displayFormat?: "feed" | "popup" | "both";
}

export interface AdSettings {
  isEnabled: boolean;
  frequency: number; // Muncul setiap N postingan di feed
  popupEnabled?: boolean; // Apakah iklan pop-up diaktifkan
  popupDelaySeconds?: number; // Jeda detik sebelum pop-up muncul saat buka beranda (default: 2)
  ads: SponsorAd[];
  updatedAt?: number;
}

export const DEFAULT_AD_SETTINGS: AdSettings = {
  isEnabled: false,
  frequency: 4,
  popupEnabled: true,
  popupDelaySeconds: 2,
  ads: [],
};

export interface UserProfile {
  uid: string;
  userName: string;
  email: string;
  displayName?: string;
  createdAt: number;
  status: "active" | "suspended" | "banned";
  suspendReason?: string;
  suspendedUntil?: string;
  postCount?: number;
  initial: string;
}

export interface AdminAuditLog {
  id: string;
  type: "LOGIN" | "LOGOUT" | "EDIT_DATA" | "DELETE_DATA" | "SETTINGS_CHANGE" | "BAN_USER" | "UNBAN_USER";
  description: string;
  adminEmail: string;
  timestamp: number;
  timeString: string;
}

export interface GiftNominalOption {
  value: number;
  label: string;
  desc: string;
}

export const DEFAULT_GIFT_NOMINALS: GiftNominalOption[] = [
  { value: 2000, label: "Rp 2.000", desc: "Traktir Kopi" },
  { value: 5000, label: "Rp 5.000", desc: "Traktir Es Teh" },
  { value: 10000, label: "Rp 10.000", desc: "Traktir Makan" },
  { value: 25000, label: "Rp 25.000", desc: "Pa'bere Hebat" },
];

export interface AdminAppConfig {
  appName: string;
  appLogoUrl: string;
  adminEmail: string;
  adminWhatsapp: string;
  adminWorkingHours?: string;
  privacyPolicyText: string;
  termsOfServiceText: string;
  adminPasscode: string; // Kunci rahasia tambahan
  updatedAt?: number;
  giftNominals?: GiftNominalOption[];
  giftMinLikes?: number;
  adminEmails?: string[];
  requirePostApproval?: boolean;
}

export const DEFAULT_ADMIN_APP_CONFIG: AdminAppConfig = {
  appName: "Kareba'Ta",
  appLogoUrl: "",
  adminEmail: "iditona5@gmail.com",
  adminWhatsapp: "085351037179",
  adminWorkingHours: "Setiap Hari: 08.00 - 21.00 WITA",
  privacyPolicyText: "Kareba'Ta menghormati privasi seluruh warga masyarakat pengguna. Seluruh data pengguna disimpan secara aman di Google Firebase dan hanya digunakan untuk kepentingan verifikasi akun serta ketertiban interaksi komunitas warga.",
  termsOfServiceText: "1. Pengguna wajib menyajikan informasi yang jujur, tidak mengandung unsur hoaks, fitnah, ujaran kebencian, atau pornografi.\n2. Admin berhak menghapus konten yang melanggar aturan dan menangguhkan/memblokir akun pelanggar.\n3. Hak cipta foto dan video tetap milik pengguna yang mengunggah.",
  adminPasscode: "123456", // Default passcode cadangan, dapat diubah oleh admin kapan saja
  giftNominals: DEFAULT_GIFT_NOMINALS,
  giftMinLikes: 500,
  adminEmails: ["iditona5@gmail.com"],
  requirePostApproval: false,
};


