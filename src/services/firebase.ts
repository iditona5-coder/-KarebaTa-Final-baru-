/**
 * Firebase Client Configuration & Service
 * Terkoneksi langsung ke proyek Firebase pribadi: kareba-ta-728d0
 */

import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  memoryLocalCache,
  setLogLevel,
  collection,
  doc,
  setDoc,
  getDoc,
  deleteDoc,
  updateDoc,
  onSnapshot,
  query,
  orderBy,
  limit,
  where,
  getDocs,
  serverTimestamp,
  arrayUnion,
  arrayRemove,
  increment,
  runTransaction,
  Transaction,
  Firestore
} from 'firebase/firestore';
import { 
  initializeAuth,
  getAuth, 
  Auth, 
  GoogleAuthProvider, 
  signInWithPopup, 
  signInWithEmailAndPassword,
  updatePassword,
  createUserWithEmailAndPassword,
  signOut, 
  onAuthStateChanged, 
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserPopupRedirectResolver,
  User 
} from 'firebase/auth';
export type { User };
import type { FeedItem, PostItem, CommentItem, ReportItem, HelpSettings, SponsorAd, AdSettings, AdminAuditLog, AdminAppConfig, UserProfile, UserWalletSettings, ReactionType } from '../types';
import { DEFAULT_HELP_SETTINGS, DEFAULT_AD_SETTINGS, DEFAULT_ADMIN_APP_CONFIG } from '../types';
import type { BulletinItem } from '../components/RunningTextBar';

// Konfigurasi Firebase resmi dari pengguna
export const firebaseConfig = {
  apiKey: import.meta.env?.VITE_FIREBASE_API_KEY || "AIzaSyCIYga4scuibu7DvScxjy2LAyDZaC66zJM",
  authDomain: import.meta.env?.VITE_FIREBASE_AUTH_DOMAIN || "kareba-ta-728d0.firebaseapp.com",
  projectId: import.meta.env?.VITE_FIREBASE_PROJECT_ID || "kareba-ta-728d0",
  storageBucket: import.meta.env?.VITE_FIREBASE_STORAGE_BUCKET || "kareba-ta-728d0.firebasestorage.app",
  messagingSenderId: import.meta.env?.VITE_FIREBASE_MESSAGING_SENDER_ID || "88744359192",
  appId: import.meta.env?.VITE_FIREBASE_APP_ID || "1:88744359192:web:3961c5cac1fa073cb35a6d",
  measurementId: import.meta.env?.VITE_FIREBASE_MEASUREMENT_ID || "G-Z0BDDY9HCM"
};

// Inisialisasi Firebase App
export const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// Redam log peringatan offline berkala & set level silent
try {
  setLogLevel('silent');
} catch {}

// Inisialisasi Firestore dengan experimentalForceLongPolling agar selalu stabil menembus proxy/container browser preview tanpa batas timeout 10 detik
export const db: Firestore = (() => {
  try {
    return initializeFirestore(app, {
      experimentalForceLongPolling: true,
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
      ignoreUndefinedProperties: true,
    });
  } catch (e1) {
    try {
      return initializeFirestore(app, {
        experimentalForceLongPolling: true,
        localCache: memoryLocalCache(),
        ignoreUndefinedProperties: true,
      });
    } catch {
      return getFirestore(app);
    }
  }
})();

export const auth: Auth = (() => {
  if (typeof window !== 'undefined') {
    try {
      return initializeAuth(app, {
        persistence: [indexedDBLocalPersistence, browserLocalPersistence],
        popupRedirectResolver: browserPopupRedirectResolver,
      });
    } catch {
      return getAuth(app);
    }
  }
  return getAuth(app);
})();

/**
 * Menyimpan postingan baru ke koleksi 'posts' di Firestore
 */
export async function savePostToFirestore(feedItem: FeedItem, postItem: PostItem): Promise<boolean> {
  if (!db) {
    console.warn('[Firebase] Database belum siap.');
    return false;
  }
  try {
    const postRef = doc(db, 'posts', feedItem.id);
    const cleanDoc: Record<string, any> = {
      id: feedItem.id,
      user: feedItem.user || postItem.user || 'Warga Kareba',
      init: feedItem.init || postItem.init || (feedItem.user ? feedItem.user[0].toUpperCase() : 'W'),
      name: feedItem.name || postItem.name || feedItem.user || 'Warga',
      authorUid: feedItem.authorUid || postItem.authorUid || '',
      email: feedItem.email || postItem.email || '',
      time: feedItem.time || postItem.createdAt || 'Baru saja',
      text: feedItem.text || postItem.title || postItem.caption || 'Momen spesial hari ini',
      img: feedItem.img || postItem.img || '',
      images:
        Array.isArray(feedItem.images) && feedItem.images.length > 0
          ? feedItem.images
          : Array.isArray(postItem.images) && postItem.images.length > 0
          ? postItem.images
          : undefined,
      thumbnail: feedItem.thumbnail || postItem.thumbnail || '',
      fileId: feedItem.fileId || postItem.fileId || '',
      fileIds:
        Array.isArray(feedItem.fileIds) && feedItem.fileIds.length > 0
          ? feedItem.fileIds
          : Array.isArray(postItem.fileIds) && postItem.fileIds.length > 0
          ? postItem.fileIds
          : undefined,
      thumbFileId: feedItem.thumbFileId || postItem.thumbFileId || '',
      mediaType: feedItem.mediaType || postItem.mediaType || 'image',
      like: Number(feedItem.like) || 0,
      views: Number(feedItem.views) || 0,
      shares: Number(feedItem.shares) || 0,
      saves: Number(feedItem.saves) || 0,
      likedBy: Array.isArray(feedItem.likedBy) ? feedItem.likedBy : [],
      comments: Array.isArray(feedItem.comments) ? feedItem.comments : [],
      location: feedItem.location || postItem.loc || 'Kawasan Sekitar',
      loc: postItem.loc || feedItem.location || 'Kawasan Sekitar',
      title: postItem.title || feedItem.text || '',
      isMyPost: false,
      isHidden: false,
      approvalStatus: feedItem.approvalStatus || postItem.approvalStatus || 'approved',
      createdAtServer: serverTimestamp(),
      createdAtTimestamp: feedItem.createdAtTimestamp || Date.now(),
      danaNumber: feedItem.danaNumber || postItem.danaNumber || '',
      danaName: feedItem.danaName || postItem.danaName || '',
      qrisUrl: feedItem.qrisUrl || postItem.qrisUrl || '',
      isAdminPost: Boolean(feedItem.isAdminPost || postItem.isAdminPost || isUserAdmin(feedItem.email || postItem.email)),
    };

    if (feedItem.avatar) {
      cleanDoc.avatar = feedItem.avatar;
    }

    // Pastikan tidak ada field bertipe undefined yang dapat menyebabkan penolakan Firestore
    Object.keys(cleanDoc).forEach((key) => {
      if (cleanDoc[key] === undefined) {
        delete cleanDoc[key];
      }
    });

    await setDoc(postRef, cleanDoc, { merge: true });
    console.log(`[Firebase] Postingan ${feedItem.id} BERHASIL disimpan ke Firestore server!`);
    return true;
  } catch (error) {
    console.error('[Firebase] Gagal menyimpan postingan ke Firestore:', error);
    return false;
  }
}

export const parsePostDoc = (docSnap: any): FeedItem => {
  const data = docSnap.data();
  return {
    id: docSnap.id,
    user: data.user || 'Warga Kareba',
    init: data.init || (data.user ? data.user[0].toUpperCase() : 'W'),
    name: data.name || data.user || 'Warga',
    email: data.email || '',
    avatar: data.avatar,
    time: data.time || 'Baru saja',
    text: data.text || '',
    img: data.img || '',
    images: Array.isArray(data.images) && data.images.length > 0 ? data.images : undefined,
    thumbnail: data.thumbnail,
    fileId: data.fileId,
    fileIds: Array.isArray(data.fileIds) && data.fileIds.length > 0 ? data.fileIds : undefined,
    thumbFileId: data.thumbFileId,
    mediaType: data.mediaType || 'image',
    like: Number(data.like) || 0,
    views: Number(data.views) || 0,
    shares: Number(data.shares) || 0,
    saves: Number(data.saves) || 0,
    reactions: data.reactions && typeof data.reactions === 'object' ? data.reactions : {},
    userReactions: data.userReactions && typeof data.userReactions === 'object' ? data.userReactions : {},
    likedBy: Array.isArray(data.likedBy) ? data.likedBy : [],
    isLiked: false, // Ditentukan oleh client lokal
    comments: Array.isArray(data.comments) ? data.comments : [],
    location: data.location || data.loc || 'Wilayah Sekitar',
    authorUid: data.authorUid || data.uid || data.userId || '',
    isHidden: Boolean(data.isHidden),
    category: data.category || undefined,
    isMyPost: false,
    createdAtTimestamp: Number(data.createdAtTimestamp) || (data.createdAtServer?.toMillis ? data.createdAtServer.toMillis() : 0),
    danaNumber: data.danaNumber || '',
    danaName: data.danaName || '',
    qrisUrl: data.qrisUrl || '',
    isAdminPost: Boolean(data.isAdminPost || (data.email && isUserAdmin(data.email))),
    isEdited: Boolean(data.isEdited),
    approvalStatus: (data.approvalStatus as "approved" | "pending" | "rejected") || 'approved',
  } as any;
};

/**
 * Berlangganan (Real-time listener) ke koleksi 'posts' di Firestore
 */
export function listenToFirestorePosts(
  onUpdate: (remotePosts: FeedItem[]) => void,
  onError?: (err: any) => void
): () => void {
  if (!db) {
    return () => {};
  }

  try {
    // Berlangganan langsung ke koleksi 'posts' secara realtime tanpa bergantung index query
    const unsubscribe = onSnapshot(
      collection(db, 'posts'),
      (snapshot) => {
        if (!snapshot.empty) {
          const remotePosts: FeedItem[] = snapshot.docs.map(parsePostDoc);
          remotePosts.sort((a: any, b: any) => (Number(b.createdAtTimestamp) || 0) - (Number(a.createdAtTimestamp) || 0));
          onUpdate(remotePosts);
        } else {
          onUpdate([]);
        }
      },
      (error) => {
        console.warn('[Firebase] Listener error pada koleksi posts:', error);
        if (onError) onError(error);
      }
    );

    return () => {
      unsubscribe();
    };
  } catch (err) {
    console.warn('[Firebase] Gagal menginisialisasi listener Firestore:', err);
    return () => {};
  }
}

export async function fetchPostByIdFromFirestore(postId: string): Promise<FeedItem | null> {
  if (!db || !postId) return null;
  try {
    const snap = await getDoc(doc(db, 'posts', postId));
    if (!snap.exists()) return null;
    return parsePostDoc(snap);
  } catch (err) {
    console.warn('[Firebase] Gagal mengambil detail postingan berdasarkan ID:', err);
    return null;
  }
}

/**
 * Mengambil (fetch on-demand) daftar postingan terbaru langsung dari server Firestore
 * Digunakan saat pengguna menarik layar ke bawah (penyegaran / pull-to-refresh)
 */
export async function fetchLatestFirestorePosts(): Promise<FeedItem[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, 'posts'));
    if (!snap.empty) {
      const list = snap.docs.map(parsePostDoc);
      list.sort((a: any, b: any) => (Number(b.createdAtTimestamp) || 0) - (Number(a.createdAtTimestamp) || 0));
      return list;
    }
    return [];
  } catch (err) {
    console.warn('[Firebase] Gagal fetchLatestFirestorePosts:', err);
    return [];
  }
}

/**
 * Memperbarui status Like & Reaksi Emoji di Firestore beserta daftar pengguna yang bereaksi
 */
export async function togglePostLikeInFirestore(
  postId: string,
  _fallbackCount: number,
  userIdentifier?: string,
  isLiking: boolean = true,
  reaction?: string | null,
  _reactionsMap?: Record<string, number>
): Promise<boolean> {
  if (!db) return false;
  try {
    const postRef = doc(db, 'posts', postId);
    const safeUser = (userIdentifier || '').trim();
    const safeKey = safeUser.replace(/\./g, '_').replace(/[@#$\[\]]/g, '_');

    await runTransaction(db, async (transaction: Transaction) => {
      const sfDoc = await transaction.get(postRef);
      if (!sfDoc.exists()) return;

      const data = sfDoc.data();
      const currentLikedBy: string[] = Array.isArray(data.likedBy) ? [...data.likedBy] : [];
      const currentReactions: Record<string, number> =
        data.reactions && typeof data.reactions === 'object' ? { ...data.reactions } : {};
      const currentUserReactions: Record<string, string> =
        data.userReactions && typeof data.userReactions === 'object' ? { ...data.userReactions } : {};

      const previousUserReaction = safeKey ? currentUserReactions[safeKey] : null;
      const alreadyInLikedBy = safeUser ? currentLikedBy.some((u) => u.toLowerCase() === safeUser.toLowerCase()) : false;

      // 1. Perbarui daftar likedBy
      if (isLiking && safeUser && !alreadyInLikedBy) {
        currentLikedBy.push(safeUser);
      } else if (!isLiking && safeUser && alreadyInLikedBy) {
        const idx = currentLikedBy.findIndex((u) => u.toLowerCase() === safeUser.toLowerCase());
        if (idx !== -1) currentLikedBy.splice(idx, 1);
      }

      // 2. Perbarui userReactions
      if (safeKey) {
        if (reaction) {
          currentUserReactions[safeKey] = reaction;
        } else {
          delete currentUserReactions[safeKey];
        }
      }

      // 3. Perbarui counter reactions per emoji
      if (previousUserReaction && currentReactions[previousUserReaction]) {
        currentReactions[previousUserReaction] = Math.max(0, currentReactions[previousUserReaction] - 1);
        if (currentReactions[previousUserReaction] === 0) {
          delete currentReactions[previousUserReaction];
        }
      }
      if (reaction) {
        currentReactions[reaction] = (currentReactions[reaction] || 0) + 1;
      }

      // 4. Hitung total like secara tepat dari jumlah orang yang menyukai
      const finalLikeCount = Math.max(currentLikedBy.length, Object.values(currentReactions).reduce((a, b) => a + b, 0));

      transaction.update(postRef, {
        like: finalLikeCount,
        likedBy: currentLikedBy,
        reactions: currentReactions,
        userReactions: currentUserReactions,
      });
    });

    return true;
  } catch (error) {
    console.warn('[Firebase] Gagal memperbarui like/reaksi di Firestore:', error);
    return false;
  }
}

/**
 * Menambahkan jumlah tayangan / pembaca (view count) ke postingan di Firestore
 */
export async function incrementPostViewInFirestore(postId: string): Promise<boolean> {
  if (!db || !postId) return false;
  try {
    const postRef = doc(db, 'posts', postId);
    await updateDoc(postRef, {
      views: increment(1),
    });
    return true;
  } catch (error) {
    console.warn('[Firebase] Catatan views Firestore:', error);
    return false;
  }
}

/**
 * Menambahkan komentar ke postingan di Firestore
 */
export async function addCommentToFirestore(postId: string, comment: CommentItem): Promise<boolean> {
  if (!db) return false;
  try {
    const postRef = doc(db, 'posts', postId);
    await updateDoc(postRef, {
      comments: arrayUnion(comment),
    });
    return true;
  } catch (error) {
    console.warn('[Firebase] Gagal menambahkan komentar ke Firestore:', error);
    return false;
  }
}

/**
 * Memperbarui seluruh daftar komentar postingan di Firestore (misalnya saat komentar dihapus atau disukai)
 */
export async function updatePostCommentsInFirestore(postId: string, comments: CommentItem[]): Promise<boolean> {
  if (!db || !postId) return false;
  try {
    const postRef = doc(db, 'posts', postId);
    await updateDoc(postRef, {
      comments: comments,
    });
    return true;
  } catch (error) {
    console.warn('[Firebase] Gagal memperbarui komentar di Firestore:', error);
    return false;
  }
}

export async function toggleCommentLikeInFirestore(
  postId: string,
  commentId: string,
  isNowLiked: boolean,
  userIdentifier?: string,
  reaction?: ReactionType | null
): Promise<boolean> {
  if (!db || !postId || !commentId) return false;
  try {
    const postRef = doc(db, 'posts', postId);
    const safeUser = (userIdentifier || '').trim();
    const safeKey = safeUser.replace(/\./g, '_').replace(/[@#$\[\]]/g, '_');

    await runTransaction(db, async (tx: Transaction) => {
      const snap = await tx.get(postRef);
      if (!snap.exists()) return;
      const data = snap.data();
      const existingComments: CommentItem[] = Array.isArray(data.comments) ? data.comments : [];
      const updated = existingComments.map((c) => {
        if (c.id !== commentId) return c;

        const curLikes = c.likes ?? 0;
        const currentReactions: Record<string, number> =
          c.reactions && typeof c.reactions === 'object' ? { ...c.reactions } : {};
        const currentUserReactions: Record<string, string> =
          c.userReactions && typeof c.userReactions === 'object' ? { ...c.userReactions } : {};

        // Pertahankan hitungan like lama yang belum punya rincian emoji agar tidak hilang
        const explicitTotal = Object.values(currentReactions).reduce((a, b) => a + b, 0);
        if (curLikes > explicitTotal) {
          currentReactions['❤️'] = (currentReactions['❤️'] || 0) + (curLikes - explicitTotal);
        }

        const effectiveReaction: ReactionType | null =
          reaction !== undefined ? reaction : isNowLiked ? '❤️' : null;
        const prevUserReaction = safeKey ? currentUserReactions[safeKey] || null : null;

        if (prevUserReaction && currentReactions[prevUserReaction]) {
          currentReactions[prevUserReaction] = Math.max(0, currentReactions[prevUserReaction] - 1);
          if (currentReactions[prevUserReaction] === 0) {
            delete currentReactions[prevUserReaction];
          }
        } else if (!prevUserReaction && !effectiveReaction && curLikes > 0 && currentReactions['❤️']) {
          // Fallback jika komentar memakai format like lama tanpa userReactions
          currentReactions['❤️'] = Math.max(0, currentReactions['❤️'] - 1);
          if (currentReactions['❤️'] === 0) {
            delete currentReactions['❤️'];
          }
        }

        if (safeKey) {
          if (effectiveReaction) {
            currentUserReactions[safeKey] = effectiveReaction;
          } else {
            delete currentUserReactions[safeKey];
          }
        }

        if (effectiveReaction) {
          currentReactions[effectiveReaction] = (currentReactions[effectiveReaction] || 0) + 1;
        }

        const reactionSum = Object.values(currentReactions).reduce((a, b) => a + b, 0);
        let newLikes = curLikes;
        if (!prevUserReaction && effectiveReaction) {
          newLikes = Math.max(curLikes + 1, reactionSum);
        } else if (prevUserReaction && !effectiveReaction) {
          newLikes = Math.max(0, Math.min(curLikes - 1, reactionSum));
        } else if (!prevUserReaction && !effectiveReaction && curLikes > 0) {
          newLikes = Math.max(0, curLikes - 1);
        } else {
          newLikes = Math.max(curLikes, reactionSum);
        }

        return {
          ...c,
          isLiked: Boolean(effectiveReaction),
          likes: newLikes,
          reactions: currentReactions,
          userReactions: currentUserReactions,
        };
      });
      tx.update(postRef, { comments: updated });
    });
    return true;
  } catch (error) {
    console.warn('[Firebase] Gagal memperbarui suka komentar:', error);
    return false;
  }
}

export async function deleteCommentFromFirestore(postId: string, commentId: string): Promise<boolean> {
  if (!db || !postId || !commentId) return false;
  try {
    const postRef = doc(db, 'posts', postId);
    await runTransaction(db, async (tx: Transaction) => {
      const snap = await tx.get(postRef);
      if (!snap.exists()) return;
      const data = snap.data();
      const existingComments: CommentItem[] = Array.isArray(data.comments) ? data.comments : [];
      const remaining = existingComments.filter((c) => c.id !== commentId);
      tx.update(postRef, { comments: remaining });
    });
    return true;
  } catch (error) {
    console.warn('[Firebase] Gagal menghapus komentar di Firestore:', error);
    return false;
  }
}

/**
 * Menambahkan jumlah share (bagikan) ke postingan di Firestore
 */
export async function incrementPostShareInFirestore(postId: string): Promise<boolean> {
  if (!db || !postId) return false;
  try {
    const postRef = doc(db, 'posts', postId);
    await updateDoc(postRef, {
      shares: increment(1),
    });
    return true;
  } catch (error) {
    console.warn('[Firebase] Gagal menyimpan share di Firestore:', error);
    return false;
  }
}

/**
 * Memperbarui jumlah simpanan (saves/bookmark) di postingan di Firestore
 */
export async function togglePostSaveInFirestore(postId: string, delta: number): Promise<boolean> {
  if (!db || !postId) return false;
  try {
    const postRef = doc(db, 'posts', postId);
    await updateDoc(postRef, {
      saves: increment(delta),
    });
    return true;
  } catch (error) {
    console.warn('[Firebase] Gagal memperbarui bookmark di Firestore:', error);
    return false;
  }
}

/**
 * Menghapus postingan dari Firestore
 */
export async function deletePostFromFirestore(postId: string): Promise<boolean> {
  if (!db) return false;
  try {
    const postRef = doc(db, 'posts', postId);
    await deleteDoc(postRef);
    console.log(`[Firebase] Postingan ${postId} berhasil dihapus dari Firestore`);
    return true;
  } catch (error) {
    console.warn('[Firebase] Gagal menghapus postingan dari Firestore:', error);
    return false;
  }
}

// ==========================================
// AUTENTIKASI ADMIN FIREBASE (GOOGLE AUTH)
// ==========================================

export const PRIMARY_ADMIN_EMAIL = "iditona5@gmail.com";

const SAVED_AUTH_USER_KEY = "karebata_saved_auth_user";

function buildRestoredUser(data: {
  uid: string;
  email?: string | null;
  displayName?: string | null;
  photoURL?: string | null;
}): User {
  return {
    uid: data.uid,
    email: data.email || null,
    displayName: data.displayName || null,
    photoURL: data.photoURL || null,
    emailVerified: true,
    isAnonymous: false,
    metadata: {} as any,
    providerData: [],
    refreshToken: "",
    tenantId: null,
    delete: async () => {},
    getIdToken: async () => "",
    getIdTokenResult: async () => ({} as any),
    reload: async () => {},
    toJSON: () => ({}),
    phoneNumber: null,
    providerId: "google.com",
  } as unknown as User;
}

export function saveCachedAuthUser(user: User | null): void {
  if (typeof window === "undefined" || !user?.uid) return;
  try {
    localStorage.setItem(
      SAVED_AUTH_USER_KEY,
      JSON.stringify({
        uid: user.uid,
        email: user.email || "",
        displayName: user.displayName || "",
        photoURL: user.photoURL || null,
      })
    );
    localStorage.setItem("karebata_is_logged_in", "true");
    localStorage.setItem("karebata_active_uid", user.uid);
    if (user.email) {
      localStorage.setItem("karebata_active_email", user.email.toLowerCase());
    }
  } catch {}
}

export function clearCachedAuthUser(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(SAVED_AUTH_USER_KEY);
  } catch {}
}

export function getSavedCachedAuthUser(): User | null {
  if (typeof window === "undefined") return null;
  try {
    if (localStorage.getItem("karebata_is_logged_in") !== "true") return null;
    const raw = localStorage.getItem(SAVED_AUTH_USER_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.uid === "string" && parsed.uid.trim()) {
        return buildRestoredUser(parsed);
      }
    }
    const fallbackUid = localStorage.getItem("karebata_active_uid");
    const fallbackEmail = localStorage.getItem("karebata_active_email");
    if (fallbackUid && fallbackUid.trim()) {
      return buildRestoredUser({
        uid: fallbackUid.trim(),
        email: fallbackEmail || null,
        displayName: localStorage.getItem("karebata_username") || null,
      });
    }
  } catch {}
  return null;
}

// Penyimpanan sesi simulasi untuk mode pratinjau (tetap tersimpan sampai pengguna klik Keluar)
let currentSimulatedUser: User | null = null;
const authSubscribers: Array<(user: User | null) => void> = [];

try {
  const savedSimulated =
    typeof window !== "undefined"
      ? localStorage.getItem("karebata_simulated_user") || sessionStorage.getItem("karebata_simulated_user")
      : null;
  if (savedSimulated) {
    currentSimulatedUser = JSON.parse(savedSimulated);
  }
} catch {}

function notifyAuthSubscribers(user: User | null) {
  authSubscribers.forEach((cb) => {
    try {
      cb(user);
    } catch (e) {
      console.error("[Auth] Error notifying subscriber:", e);
    }
  });
}

/**
 * Login Simulasi (Mode Pratinjau / Pengujian)
 * Digunakan jika domain pratinjau belum dimasukkan ke Authorized Domains Firebase Console
 */
export function loginAsSimulatedUser(email: string = PRIMARY_ADMIN_EMAIL, displayName?: string): User {
  const isAdm = isUserAdmin(email);
  const name = displayName || (isAdm ? "Admin Kareba'Ta" : "Warga Kareba");
  const cleanEmailKey = email.trim().toLowerCase().replace(/[^a-z0-9]/g, "_");
  const simUser = {
    uid: isAdm ? "user-sim-admin" : `user-sim-${cleanEmailKey}`,
    email: email.trim(),
    displayName: name,
    photoURL: null,
    emailVerified: true,
    isAnonymous: false,
    metadata: {} as any,
    providerData: [],
    refreshToken: "",
    tenantId: null,
    delete: async () => {},
    getIdToken: async () => "simulated-token",
    getIdTokenResult: async () => ({} as any),
    reload: async () => {},
    toJSON: () => ({}),
    phoneNumber: null,
    providerId: "google.com",
  } as unknown as User;

  currentSimulatedUser = simUser;
  try {
    const serialized = JSON.stringify(simUser);
    sessionStorage.setItem("karebata_simulated_user", serialized);
    localStorage.setItem("karebata_simulated_user", serialized);
    saveCachedAuthUser(simUser);
  } catch {}
  notifyAuthSubscribers(simUser);
  return simUser;
}

// Status lock untuk mencegah pemanggilan ganda popup Google yang menyebabkan ASSERTION FAILED
let isLoginInProgress = false;

/**
 * Login dengan Akun Google
 */
export async function loginWithGoogle(): Promise<{ user: User | null; error?: string }> {
  if (isLoginInProgress) {
    return { user: null, error: "Jendela login sedang terbuka. Harap selesaikan atau tunggu sejenak." };
  }

  isLoginInProgress = true;
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    
    // Panggil signInWithPopup secara langsung dari gesture user untuk mencegah popup blocking
    const result = await signInWithPopup(auth, provider);

    currentSimulatedUser = null;
    try {
      sessionStorage.removeItem("karebata_simulated_user");
      localStorage.removeItem("karebata_simulated_user");
      saveCachedAuthUser(result.user);
    } catch {}
    notifyAuthSubscribers(result.user);
    return { user: result.user };
  } catch (err: any) {
    const errorCode = err?.code || "";
    const errorMessage = err?.message || "";

    // Tangani jika pengguna menutup popup atau klik ganda (popup-closed-by-user / cancelled-popup-request / pending promise)
    if (
      errorCode === "auth/popup-closed-by-user" ||
      errorMessage.includes("popup-closed-by-user") ||
      errorCode === "auth/cancelled-popup-request" ||
      errorMessage.includes("cancelled-popup-request") ||
      errorMessage.includes("Pending promise was never set") ||
      errorMessage.includes("INTERNAL ASSERTION FAILED")
    ) {
      console.info('[Firebase Auth] Login popup ditutup oleh pengguna atau dibatalkan.');
      return { user: null, error: "Jendela login ditutup. Silakan coba lagi jika ingin masuk." };
    }

    console.warn('[Firebase Auth] Gagal login Google:', err);
    return { user: null, error: errorMessage || 'Gagal login dengan akun Google' };
  } finally {
    // Beri jeda sedikit sebelum mengizinkan pemanggilan baru untuk mencegah race condition browser
    setTimeout(() => {
      isLoginInProgress = false;
    }, 500);
  }
}

/**
 * Logout dari Firebase
 */
export async function logoutUser(): Promise<boolean> {
  try {
    currentSimulatedUser = null;
    try {
      sessionStorage.removeItem("karebata_simulated_user");
      localStorage.removeItem("karebata_simulated_user");
      localStorage.removeItem("karebata_username");
      localStorage.removeItem("karebata_last_registered_username");
      localStorage.removeItem("karebata_active_uid");
      localStorage.removeItem("karebata_active_email");
      localStorage.removeItem("karebata_is_logged_in");
      clearCachedAuthUser();
    } catch {}
    notifyAuthSubscribers(null);
    await signOut(auth);
    return true;
  } catch (err) {
    console.error('[Firebase Auth] Gagal logout:', err);
    return false;
  }
}

/**
 * Listener status login pengguna
 */
export function subscribeToAuth(callback: (user: User | null) => void): () => void {
  authSubscribers.push(callback);
  // Segera kirimkan user simulasi atau sesi tersimpan jika sudah ada
  if (currentSimulatedUser) {
    callback(currentSimulatedUser);
  } else if (auth.currentUser) {
    saveCachedAuthUser(auth.currentUser);
    callback(auth.currentUser);
  } else {
    const cachedUser = getSavedCachedAuthUser();
    if (cachedUser) {
      callback(cachedUser);
    }
  }

  const unsubscribeFirebase = onAuthStateChanged(auth, (firebaseUser) => {
    if (firebaseUser) {
      currentSimulatedUser = null;
      try {
        localStorage.removeItem("karebata_simulated_user");
        saveCachedAuthUser(firebaseUser);
      } catch {}
      callback(firebaseUser);
    } else if (!currentSimulatedUser) {
      const cachedUser = getSavedCachedAuthUser();
      if (cachedUser) {
        callback(cachedUser);
      } else {
        callback(null);
      }
    }
  });

  return () => {
    const idx = authSubscribers.indexOf(callback);
    if (idx > -1) authSubscribers.splice(idx, 1);
    unsubscribeFirebase();
  };
}

/**
 * Dapatkan daftar semua email yang memiliki hak akses Admin
 */
export function getAuthorizedAdminEmails(): string[] {
  const base = [PRIMARY_ADMIN_EMAIL.toLowerCase()];
  try {
    const local = localStorage.getItem("karebata_authorized_admin_emails");
    if (local) {
      const parsed = JSON.parse(local);
      if (Array.isArray(parsed)) {
        parsed.forEach((e: string) => {
          if (typeof e === "string" && e.trim()) {
            const clean = e.trim().toLowerCase();
            if (!base.includes(clean)) base.push(clean);
          }
        });
      }
    }
    const cachedConfig = localStorage.getItem("karebata_admin_app_config");
    if (cachedConfig) {
      const cfg = JSON.parse(cachedConfig);
      if (Array.isArray(cfg.adminEmails)) {
        cfg.adminEmails.forEach((e: string) => {
          if (typeof e === "string" && e.trim()) {
            const clean = e.trim().toLowerCase();
            if (!base.includes(clean)) base.push(clean);
          }
        });
      }
    }
  } catch {}
  return base;
}

/**
 * Tambahkan email ke daftar admin berizin
 */
export function addAuthorizedAdminEmail(email: string): string[] {
  const clean = (email || "").trim().toLowerCase();
  if (!clean) return getAuthorizedAdminEmails();
  const current = getAuthorizedAdminEmails();
  if (!current.includes(clean)) {
    current.push(clean);
  }
  try {
    localStorage.setItem("karebata_authorized_admin_emails", JSON.stringify(current));
    const cachedConfig = localStorage.getItem("karebata_admin_app_config");
    const cfg = cachedConfig ? JSON.parse(cachedConfig) : { ...DEFAULT_ADMIN_APP_CONFIG };
    cfg.adminEmails = current;
    localStorage.setItem("karebata_admin_app_config", JSON.stringify(cfg));
    if (db) {
      setDoc(doc(db, "system_settings", "app_config"), { adminEmails: current }, { merge: true }).catch(() => {});
    }
  } catch {}
  return current;
}

/**
 * Hapus email dari daftar admin berizin (kecuali PRIMARY_ADMIN_EMAIL)
 */
export function removeAuthorizedAdminEmail(email: string): string[] {
  const clean = (email || "").trim().toLowerCase();
  if (!clean || clean === PRIMARY_ADMIN_EMAIL.toLowerCase()) return getAuthorizedAdminEmails();
  let current = getAuthorizedAdminEmails().filter((e) => e !== clean);
  if (!current.includes(PRIMARY_ADMIN_EMAIL.toLowerCase())) {
    current.unshift(PRIMARY_ADMIN_EMAIL.toLowerCase());
  }
  try {
    localStorage.setItem("karebata_authorized_admin_emails", JSON.stringify(current));
    const cachedConfig = localStorage.getItem("karebata_admin_app_config");
    const cfg = cachedConfig ? JSON.parse(cachedConfig) : { ...DEFAULT_ADMIN_APP_CONFIG };
    cfg.adminEmails = current;
    localStorage.setItem("karebata_admin_app_config", JSON.stringify(cfg));
    if (db) {
      setDoc(doc(db, "system_settings", "app_config"), { adminEmails: current }, { merge: true }).catch(() => {});
    }
  } catch {}
  return current;
}

/**
 * Cek apakah user adalah admin berizin (mendukung semua akun admin yang terdaftar)
 */
export function isUserAdmin(email?: string | null): boolean {
  if (!email) return false;
  const clean = email.trim().toLowerCase();
  if (clean === PRIMARY_ADMIN_EMAIL.toLowerCase()) return true;
  const admins = getAuthorizedAdminEmails();
  return admins.includes(clean);
}

// ==========================================
// MANAJEMEN TEKS BERJALAN (BULLETINS) FIRESTORE
// ==========================================

/**
 * Berlangganan teks berjalan (kabar kilat) dari Firestore
 */
export function listenToFirestoreBulletins(
  onUpdate: (bulletins: BulletinItem[]) => void,
  onError?: (err: any) => void
): () => void {
  if (!db) return () => {};

  try {
    const bQuery = query(
      collection(db, 'bulletins'),
      orderBy('createdAtTimestamp', 'desc'),
      limit(20)
    );

    const unsubscribe = onSnapshot(
      bQuery,
      (snapshot) => {
        if (!snapshot.empty) {
          const list: BulletinItem[] = snapshot.docs.map((docSnap) => {
            const data = docSnap.data();
            return {
              id: docSnap.id,
              category: data.category || 'INFO',
              text: data.text || '',
              location: data.location || 'Wilayah Sekitar',
              time: data.time || 'Terkini',
            };
          });
          onUpdate(list);
        } else {
          onUpdate([]);
        }
      },
      (error) => {
        console.warn('[Firebase] Listener bulletins:', error);
        if (onError) onError(error);
      }
    );

    return unsubscribe;
  } catch (err) {
    console.warn('[Firebase] Gagal listener bulletins:', err);
    return () => {};
  }
}

/**
 * Tambah pengumuman kilat baru ke Firestore
 */
export async function addBulletinToFirestore(bulletin: BulletinItem): Promise<boolean> {
  if (!db) return false;
  try {
    const ref = doc(db, 'bulletins', bulletin.id);
    await setDoc(ref, {
      ...bulletin,
      createdAtTimestamp: Date.now(),
      createdAtServer: serverTimestamp(),
    });
    return true;
  } catch (err) {
    console.error('[Firebase] Gagal tambah bulletin:', err);
    return false;
  }
}

/**
 * Hapus pengumuman kilat dari Firestore
 */
export async function deleteBulletinFromFirestore(bulletinId: string): Promise<boolean> {
  if (!db) return false;
  try {
    await deleteDoc(doc(db, 'bulletins', bulletinId));
    return true;
  } catch (err) {
    console.error('[Firebase] Gagal hapus bulletin:', err);
    return false;
  }
}

// ==========================================
// PUSAT LAPORAN WARGA (REPORTS) FIRESTORE
// ==========================================

/**
 * Kirim laporan warga ke Firestore
 */
export async function submitReportToFirestore(report: ReportItem): Promise<boolean> {
  if (!db) return false;
  try {
    const ref = doc(db, 'reports', report.id);
    await setDoc(ref, {
      ...report,
      createdAtServer: serverTimestamp(),
    });
    return true;
  } catch (err) {
    console.error('[Firebase] Gagal kirim laporan:', err);
    return false;
  }
}

/**
 * Berlangganan daftar laporan pelanggaran untuk Admin
 */
export function listenToFirestoreReports(
  onUpdate: (reports: ReportItem[]) => void,
  onError?: (err: any) => void
): () => void {
  if (!db) return () => {};

  try {
    const repQuery = query(
      collection(db, 'reports'),
      orderBy('createdAt', 'desc'),
      limit(50)
    );

    const unsubscribe = onSnapshot(
      repQuery,
      (snapshot) => {
        const list: ReportItem[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
            postId: data.postId || '',
            targetUser: data.targetUser || 'Pengguna',
            postText: data.postText || '',
            reason: data.reason || 'Lainnya',
            details: data.details || '',
            reporterName: data.reporterName || 'Warga',
            status: data.status || 'pending',
            createdAt: data.createdAt || Date.now(),
            timeString: data.timeString || 'Baru saja',
          };
        });
        onUpdate(list);
      },
      (error) => {
        console.warn('[Firebase] Listener reports:', error);
        if (onError) onError(error);
      }
    );

    return unsubscribe;
  } catch (err) {
    console.warn('[Firebase] Gagal listener reports:', err);
    return () => {};
  }
}

/**
 * Update status laporan (resolved / dismissed)
 */
export async function updateReportStatusInFirestore(
  reportId: string,
  status: 'resolved' | 'dismissed'
): Promise<boolean> {
  if (!db) return false;
  try {
    const ref = doc(db, 'reports', reportId);
    await updateDoc(ref, { status });
    return true;
  } catch (err) {
    console.error('[Firebase] Gagal update status laporan:', err);
    return false;
  }
}

/**
 * Hapus data laporan dari Firestore
 */
export async function deleteReportFromFirestore(reportId: string): Promise<boolean> {
  if (!db) return false;
  try {
    await deleteDoc(doc(db, 'reports', reportId));
    return true;
  } catch (err) {
    console.error('[Firebase] Gagal hapus laporan:', err);
    return false;
  }
}

/**
 * Periksa apakah akun Google (berdasarkan Email atau UID) sudah pernah terdaftar di Kareba'Ta
 */
export async function checkRegisteredUser(
  email?: string | null,
  uid?: string | null
): Promise<{ isRegistered: boolean; username: string | null }> {
  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanUid = (uid || '').trim();

  // 1. Cek cache lokal terisolasi khusus akun ini terlebih dahulu (0ms)
  if (cleanEmail) {
    const localCached = localStorage.getItem(`karebata_registered_${cleanEmail}`);
    if (localCached && localCached.trim() && localCached !== 'warga_kareba') {
      const clean = localCached.trim().slice(0, 13);
      return { isRegistered: true, username: clean };
    }
  }
  if (cleanUid) {
    const localCachedUid = localStorage.getItem(`karebata_custom_username_${cleanUid}`) || localStorage.getItem(`karebata_registered_user_${cleanUid}`);
    if (localCachedUid && localCachedUid.trim() && localCachedUid !== 'warga_kareba') {
      const clean = localCachedUid.trim().slice(0, 13);
      return { isRegistered: true, username: clean };
    }
  }

  if (!db) {
    return { isRegistered: false, username: null };
  }

  try {
    // 2. Cek dokumen di Firestore users collection berdasarkan UID
    if (cleanUid) {
      const uidSnap = await getDoc(doc(db, 'users', cleanUid));
      if (uidSnap.exists()) {
        const d = uidSnap.data();
        const uname = d?.username || d?.userName || d?.displayName;
        if (uname && typeof uname === 'string' && uname.trim() && uname.trim() !== 'warga_kareba') {
          const cleanUname = uname.trim().slice(0, 13);
          if (cleanEmail) localStorage.setItem(`karebata_registered_${cleanEmail}`, cleanUname);
          localStorage.setItem(`karebata_custom_username_${cleanUid}`, cleanUname);
          return { isRegistered: true, username: cleanUname };
        }
      }
    }

    // 3. Cek dokumen di Firestore users collection berdasarkan email key
    if (cleanEmail) {
      const emailDocId = 'email_' + cleanEmail.replace(/[^a-zA-Z0-9]/g, '_');
      const emailSnap = await getDoc(doc(db, 'users', emailDocId));
      if (emailSnap.exists()) {
        const d = emailSnap.data();
        const uname = d?.username || d?.userName || d?.displayName;
        if (uname && typeof uname === 'string' && uname.trim() && uname.trim() !== 'warga_kareba') {
          const cleanUname = uname.trim().slice(0, 13);
          localStorage.setItem(`karebata_registered_${cleanEmail}`, cleanUname);
          if (cleanUid) localStorage.setItem(`karebata_custom_username_${cleanUid}`, cleanUname);
          return { isRegistered: true, username: cleanUname };
        }
      }
    }

    // 4. Query koleksi users berdasarkan email atau uid
    if (cleanEmail) {
      const q = query(collection(db, 'users'), where('email', '==', cleanEmail), limit(1));
      const qSnap = await getDocs(q);
      if (!qSnap.empty) {
        const d = qSnap.docs[0].data();
        const uname = d?.username || d?.userName || d?.displayName;
        if (uname && typeof uname === 'string' && uname.trim() && uname.trim() !== 'warga_kareba') {
          const cleanUname = uname.trim().slice(0, 13);
          localStorage.setItem(`karebata_registered_${cleanEmail}`, cleanUname);
          if (cleanUid) localStorage.setItem(`karebata_custom_username_${cleanUid}`, cleanUname);
          return { isRegistered: true, username: cleanUname };
        }
      }
    }

    if (cleanUid) {
      const qUid = query(collection(db, 'users'), where('uid', '==', cleanUid), limit(1));
      const qUidSnap = await getDocs(qUid);
      if (!qUidSnap.empty) {
        const d = qUidSnap.docs[0].data();
        const uname = d?.username || d?.userName || d?.displayName;
        if (uname && typeof uname === 'string' && uname.trim() && uname.trim() !== 'warga_kareba') {
          const cleanUname = uname.trim().slice(0, 13);
          if (cleanEmail) localStorage.setItem(`karebata_registered_${cleanEmail}`, cleanUname);
          localStorage.setItem(`karebata_custom_username_${cleanUid}`, cleanUname);
          return { isRegistered: true, username: cleanUname };
        }
      }
    }

    // 5. Cadangan: Cek postingan sebelumnya milik user ini di Firestore jika pernah posting
    if (cleanUid || cleanEmail) {
      try {
        const postConstraints = cleanUid 
          ? [where('authorUid', '==', cleanUid), limit(1)]
          : [where('email', '==', cleanEmail), limit(1)];
        const postQ = query(collection(db, 'posts'), ...(postConstraints as any));
        const postSnap = await getDocs(postQ);
        if (!postSnap.empty) {
          const pd = postSnap.docs[0].data();
          const pUser = (pd?.user || pd?.author || pd?.name)?.toString().trim().replace(/^@/, '');
          if (pUser && pUser !== 'warga_kareba') {
            const cleanUname = pUser.slice(0, 13);
            if (cleanEmail) localStorage.setItem(`karebata_registered_${cleanEmail}`, cleanUname);
            if (cleanUid) localStorage.setItem(`karebata_custom_username_${cleanUid}`, cleanUname);
            return { isRegistered: true, username: cleanUname };
          }
        }
      } catch {}
    }

    return { isRegistered: false, username: null };
  } catch (err) {
    console.warn('[Firebase] Gagal cek status pendaftaran akun:', err);
    // HANYA periksa cache lokal yang terisolasi ke akun ini secara ketat (tanpa mengambil akun lain!)
    if (cleanEmail) {
      const localCached = localStorage.getItem(`karebata_registered_${cleanEmail}`);
      if (localCached && localCached.trim() && localCached !== 'warga_kareba') {
        return { isRegistered: true, username: localCached.trim().slice(0, 13) };
      }
    }
    if (cleanUid) {
      const localCachedUid = localStorage.getItem(`karebata_custom_username_${cleanUid}`) || localStorage.getItem(`karebata_registered_user_${cleanUid}`);
      if (localCachedUid && localCachedUid.trim() && localCachedUid !== 'warga_kareba') {
        return { isRegistered: true, username: localCachedUid.trim().slice(0, 13) };
      }
    }
    return { isRegistered: false, username: null };
  }
}

/**
 * Daftarkan dan simpan profil pengguna baru ke Firestore
 */
export async function saveRegisteredUserProfile(
  uid: string,
  username: string,
  email?: string | null
): Promise<boolean> {
  const cleanUsername = username.trim().replace(/^@/, '').slice(0, 13);
  const cleanEmail = (email || '').trim().toLowerCase();

  // Simpan ke cache lokal permanen (agar tidak pernah hilang saat login ulang)
  if (cleanEmail) {
    localStorage.setItem(`karebata_registered_${cleanEmail}`, cleanUsername);
  }
  if (uid) {
    localStorage.setItem(`karebata_custom_username_${uid}`, cleanUsername);
    localStorage.setItem(`karebata_registered_user_${uid}`, cleanUsername);
  }
  localStorage.setItem('karebata_username', cleanUsername);
  localStorage.setItem('karebata_last_registered_username', cleanUsername);

  if (!db) return true;

  try {
    const payload = {
      uid,
      email: cleanEmail,
      username: cleanUsername,
      userName: cleanUsername,
      displayName: cleanUsername,
      updatedAt: serverTimestamp(),
      createdAtServer: serverTimestamp()
    };

    // 1. Simpan di doc(db, 'users', uid)
    if (uid) {
      await setDoc(doc(db, 'users', uid), payload, { merge: true });
    }

    // 2. Simpan juga index berdasarkan email di doc(db, 'users', emailDocId)
    // agar jika user login di HP/browser lain dengan email yang sama, langsung terdeteksi terdaftar!
    if (cleanEmail) {
      const emailDocId = 'email_' + cleanEmail.replace(/[^a-zA-Z0-9]/g, '_');
      await setDoc(doc(db, 'users', emailDocId), payload, { merge: true });
    }

    return true;
  } catch (err) {
    console.error('[Firebase] Gagal simpan pendaftaran pengguna:', err);
    return false;
  }
}

/**
 * Simpan nama profil pengguna warga ke Firestore (kompatibilitas)
 */
export async function saveUserProfile(uid: string, username: string, email?: string): Promise<boolean> {
  return saveRegisteredUserProfile(uid, username, email);
}

/**
 * Ambil nama profil pengguna warga dari Firestore (kompatibilitas)
 */
export async function getUserProfile(uid: string, email?: string): Promise<string | null> {
  const res = await checkRegisteredUser(email, uid);
  return res.username;
}

/**
 * Berlangganan pengaturan bantuan & kontak WhatsApp admin secara real-time
 */
export function listenToHelpSettings(
  onUpdate: (settings: HelpSettings) => void
): () => void {
  // Ambil cache lokal terlebih dahulu agar UI instan tanpa jeda
  try {
    const cached = localStorage.getItem('karebata_help_settings');
    if (cached) {
      const parsed = JSON.parse(cached);
      onUpdate({ ...DEFAULT_HELP_SETTINGS, ...parsed });
    } else {
      onUpdate(DEFAULT_HELP_SETTINGS);
    }
  } catch {
    onUpdate(DEFAULT_HELP_SETTINGS);
  }

  if (!db) {
    return () => {};
  }

  try {
    const settingRef = doc(db, 'system_settings', 'help_contact');
    const unsubscribe = onSnapshot(
      settingRef,
      (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          let currentWa = data.whatsappNumber || DEFAULT_HELP_SETTINGS.whatsappNumber;
          if (currentWa === "082299887766") currentWa = "085351037179";
          const merged: HelpSettings = {
            whatsappNumber: currentWa,
            whatsappGreeting: data.whatsappGreeting || DEFAULT_HELP_SETTINGS.whatsappGreeting,
            adminName: data.adminName || DEFAULT_HELP_SETTINGS.adminName,
            workingHours: data.workingHours || DEFAULT_HELP_SETTINGS.workingHours,
            helpEmail: data.helpEmail || DEFAULT_HELP_SETTINGS.helpEmail,
            helpInfo: data.helpInfo || DEFAULT_HELP_SETTINGS.helpInfo,
            updatedAt: data.updatedAtServer?.toMillis?.() || data.updatedAt || Date.now(),
          };
          try {
            localStorage.setItem('karebata_help_settings', JSON.stringify(merged));
          } catch {}
          onUpdate(merged);
        } else {
          // Jika dokumen belum dibuat di Firestore, inisialisasi dengan data default
          setDoc(settingRef, {
            ...DEFAULT_HELP_SETTINGS,
            createdAtServer: serverTimestamp(),
            updatedAtServer: serverTimestamp(),
          }, { merge: true }).catch(() => {});
        }
      },
      (error) => {
        console.warn('[Firebase] Catatan: Pengaturan bantuan menggunakan cache lokal:', error);
      }
    );

    return unsubscribe;
  } catch (err) {
    console.warn('[Firebase] Error listener help settings:', err);
    return () => {};
  }
}

/**
 * Menyimpan pengaturan bantuan & kontak WhatsApp admin terbaru ke Firestore
 */
export async function saveHelpSettingsToFirestore(
  settings: Partial<HelpSettings>
): Promise<boolean> {
  const merged: HelpSettings = {
    ...DEFAULT_HELP_SETTINGS,
    ...settings,
    updatedAt: Date.now(),
  };

  // Simpan ke cache lokal langsung
  try {
    localStorage.setItem('karebata_help_settings', JSON.stringify(merged));
  } catch {}

  if (!db) {
    return true; // Sukses di cache lokal
  }

  try {
    const settingRef = doc(db, 'system_settings', 'help_contact');
    await setDoc(settingRef, {
      ...merged,
      updatedAtServer: serverTimestamp(),
    }, { merge: true });
    console.log('[Firebase] Pengaturan bantuan & WhatsApp berhasil disimpan ke Firestore!');
    return true;
  } catch (error) {
    console.warn('[Firebase] Catatan: Gagal sync ke Firestore (tetap tersimpan di lokal):', error);
    return true;
  }
}

/**
 * STRUKTUR DATA AKUN WARGA YANG DITANGGUHKAN / DIBLOKIR
 */
export interface BannedUser {
  id: string; // Identifier unik dokumen (misal hash/slug email atau username)
  identifier: string; // Target pembanding (username atau email tanpa awalan @)
  userName?: string;
  email?: string;
  reason: string;
  bannedAt: string; // Tanggal pemblokiran format ramah
  timestamp: number;
  bannedBy?: string;
}

/**
 * Normalisasi identifier untuk perbandingan case-insensitive tanpa simbol @
 */
export function normalizeIdentifier(val?: string | null): string {
  if (!val) return '';
  return val.trim().toLowerCase().replace(/^@+/, '');
}

/**
 * Periksa apakah seorang pengguna sedang berstatus ditangguhkan (banned)
 */
export function checkIfUserBanned(
  bannedList: BannedUser[],
  user: { email?: string | null; userName?: string | null; uid?: string | null }
): { isBanned: boolean; banRecord?: BannedUser } {
  if (!bannedList || bannedList.length === 0) {
    return { isBanned: false };
  }

  const normalizedEmail = normalizeIdentifier(user.email);
  const normalizedName = normalizeIdentifier(user.userName);
  const uid = user.uid ? user.uid.trim() : '';

  for (const b of bannedList) {
    const bIdent = normalizeIdentifier(b.identifier);
    const bEmail = normalizeIdentifier(b.email);
    const bName = normalizeIdentifier(b.userName);

    if (
      (normalizedEmail && (bIdent === normalizedEmail || bEmail === normalizedEmail)) ||
      (normalizedName && (bIdent === normalizedName || bName === normalizedName)) ||
      (uid && bIdent === uid)
    ) {
      return { isBanned: true, banRecord: b };
    }
  }

  return { isBanned: false };
}

/**
 * Berlangganan daftar akun yang ditangguhkan secara real-time dari Firestore
 */
export function listenToBannedUsers(
  onUpdate: (bannedUsers: BannedUser[]) => void
): () => void {
  // Ambil cache lokal terlebih dahulu
  try {
    const cached = localStorage.getItem('karebata_banned_users');
    if (cached) {
      const parsed: BannedUser[] = JSON.parse(cached);
      if (Array.isArray(parsed)) {
        onUpdate(parsed);
      }
    }
  } catch {}

  if (!db) {
    return () => {};
  }

  try {
    const settingRef = doc(db, 'system_settings', 'banned_users');
    const unsubscribe = onSnapshot(
      settingRef,
      (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          const items: BannedUser[] = Array.isArray(data?.items) ? data.items : [];
          try {
            localStorage.setItem('karebata_banned_users', JSON.stringify(items));
          } catch {}
          onUpdate(items);
        } else {
          // Buat dokumen kosong jika belum ada
          setDoc(settingRef, {
            items: [],
            updatedAtServer: serverTimestamp(),
          }, { merge: true }).catch(() => {});
        }
      },
      (error) => {
        console.warn('[Firebase] Catatan: Menggunakan cache lokal untuk akun diblokir:', error);
      }
    );

    return unsubscribe;
  } catch (err) {
    console.warn('[Firebase] Error listener banned users:', err);
    return () => {};
  }
}

/**
 * Tangguhkan / Blokir akun warga baru dan sinkronkan ke Firestore
 */
export async function banUserInFirestore(params: {
  identifier: string;
  userName?: string;
  email?: string;
  reason?: string;
  bannedBy?: string;
}): Promise<boolean> {
  const cleanIdent = normalizeIdentifier(params.identifier || params.userName || params.email);
  if (!cleanIdent) return false;

  const now = new Date();
  const dateStr = now.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const newBanItem: BannedUser = {
    id: `ban_${cleanIdent.replace(/[^a-zA-Z0-9_]/g, '_')}_${Date.now()}`,
    identifier: cleanIdent,
    userName: params.userName ? params.userName.trim().replace(/^@+/, '') : cleanIdent,
    email: params.email ? params.email.trim() : undefined,
    reason: params.reason?.trim() || 'Melanggar aturan komunitas KarebaTa',
    bannedAt: dateStr,
    timestamp: Date.now(),
    bannedBy: params.bannedBy || 'Admin KarebaTa',
  };

  // Update cache lokal
  let currentList: BannedUser[] = [];
  try {
    const cached = localStorage.getItem('karebata_banned_users');
    if (cached) currentList = JSON.parse(cached);
  } catch {}

  // Hindari duplikasi
  const filtered = currentList.filter(
    (b) => normalizeIdentifier(b.identifier) !== cleanIdent &&
           normalizeIdentifier(b.userName) !== cleanIdent &&
           normalizeIdentifier(b.email) !== cleanIdent
  );
  const updatedList = [newBanItem, ...filtered];

  try {
    localStorage.setItem('karebata_banned_users', JSON.stringify(updatedList));
  } catch {}

  if (!db) {
    return true;
  }

  try {
    const settingRef = doc(db, 'system_settings', 'banned_users');
    await setDoc(settingRef, {
      items: updatedList,
      updatedAtServer: serverTimestamp(),
    }, { merge: true });
    return true;
  } catch (error) {
    console.warn('[Firebase] Gagal simpan pemblokiran ke Firestore (tersimpan lokal):', error);
    return true;
  }
}

/**
 * Buka blokir / pulihkan akun warga
 */
export async function unbanUserInFirestore(identifierOrId: string): Promise<boolean> {
  const target = normalizeIdentifier(identifierOrId);
  if (!target) return false;

  let currentList: BannedUser[] = [];
  try {
    const cached = localStorage.getItem('karebata_banned_users');
    if (cached) currentList = JSON.parse(cached);
  } catch {}

  const updatedList = currentList.filter(
    (b) => b.id !== identifierOrId &&
           normalizeIdentifier(b.identifier) !== target &&
           normalizeIdentifier(b.userName) !== target &&
           normalizeIdentifier(b.email) !== target
  );

  try {
    localStorage.setItem('karebata_banned_users', JSON.stringify(updatedList));
  } catch {}

  if (!db) {
    return true;
  }

  try {
    const settingRef = doc(db, 'system_settings', 'banned_users');
    await setDoc(settingRef, {
      items: updatedList,
      updatedAtServer: serverTimestamp(),
    }, { merge: true });
    return true;
  } catch (error) {
    console.warn('[Firebase] Gagal pulihkan blokir di Firestore (tersimpan lokal):', error);
    return true;
  }
}

/**
 * =========================================================
 * FITUR IKLAN BERSPONSOR (MONETISASI FEED WARGA)
 * =========================================================
 */

/**
 * Berlangganan pengaturan iklan bersponsor secara real-time dari Firestore
 */
export function listenToAdSettings(
  onUpdate: (settings: AdSettings) => void
): () => void {
  // Ambil cache lokal terlebih dahulu
  try {
    const cached = localStorage.getItem('karebata_ad_settings');
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed && typeof parsed.isEnabled === 'boolean') {
        onUpdate({ ...DEFAULT_AD_SETTINGS, ...parsed });
      } else {
        onUpdate(DEFAULT_AD_SETTINGS);
      }
    } else {
      onUpdate(DEFAULT_AD_SETTINGS);
    }
  } catch {
    onUpdate(DEFAULT_AD_SETTINGS);
  }

  if (!db) {
    return () => {};
  }

  try {
    const adDocRef = doc(db, 'system_settings', 'sponsor_ads');
    const unsubscribe = onSnapshot(
      adDocRef,
      (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          const merged: AdSettings = {
            isEnabled: typeof data.isEnabled === 'boolean' ? data.isEnabled : DEFAULT_AD_SETTINGS.isEnabled,
            popupEnabled: typeof data.popupEnabled === 'boolean' ? data.popupEnabled : DEFAULT_AD_SETTINGS.popupEnabled,
            popupDelaySeconds: typeof data.popupDelaySeconds === 'number' ? data.popupDelaySeconds : (DEFAULT_AD_SETTINGS.popupDelaySeconds || 2),
            frequency: typeof data.frequency === 'number' ? data.frequency : DEFAULT_AD_SETTINGS.frequency,
            ads: Array.isArray(data.ads) ? data.ads : DEFAULT_AD_SETTINGS.ads,
            updatedAt: data.updatedAtServer?.toMillis?.() || data.updatedAt || Date.now(),
          };
          try {
            localStorage.setItem('karebata_ad_settings', JSON.stringify(merged));
          } catch {}
          onUpdate(merged);
        } else {
          // Buat dokumen default jika belum ada di Firestore
          setDoc(adDocRef, {
            ...DEFAULT_AD_SETTINGS,
            createdAtServer: serverTimestamp(),
            updatedAtServer: serverTimestamp(),
          }, { merge: true }).catch(() => {});
        }
      },
      (error) => {
        console.warn('[Firebase] Catatan: Pengaturan iklan menggunakan cache lokal:', error);
      }
    );

    return unsubscribe;
  } catch (err) {
    console.warn('[Firebase] Error listener ad settings:', err);
    return () => {};
  }
}

/**
 * Simpan seluruh pengaturan iklan ke Firestore dan LocalStorage
 */
export async function saveAdSettingsToFirestore(
  settings: Partial<AdSettings>
): Promise<boolean> {
  // Ambil current state lokal
  let current: AdSettings = DEFAULT_AD_SETTINGS;
  try {
    const cached = localStorage.getItem('karebata_ad_settings');
    if (cached) current = { ...DEFAULT_AD_SETTINGS, ...JSON.parse(cached) };
  } catch {}

  const merged: AdSettings = {
    ...current,
    ...settings,
    updatedAt: Date.now(),
  };

  try {
    localStorage.setItem('karebata_ad_settings', JSON.stringify(merged));
  } catch {}

  if (!db) {
    return true;
  }

  try {
    const adDocRef = doc(db, 'system_settings', 'sponsor_ads');
    await setDoc(adDocRef, {
      ...merged,
      updatedAtServer: serverTimestamp(),
    }, { merge: true });
    return true;
  } catch (err) {
    console.warn('[Firebase] Gagal sync iklan ke Firestore (tersimpan lokal):', err);
    return true;
  }
}

/**
 * Tambah atau Perbarui Iklan Sponsor Tunggal
 */
export async function upsertSponsorAd(ad: SponsorAd): Promise<boolean> {
  let current: AdSettings = DEFAULT_AD_SETTINGS;
  try {
    const cached = localStorage.getItem('karebata_ad_settings');
    if (cached) current = { ...DEFAULT_AD_SETTINGS, ...JSON.parse(cached) };
  } catch {}

  const existingIndex = current.ads.findIndex((a) => a.id === ad.id);
  let updatedAds: SponsorAd[];
  if (existingIndex >= 0) {
    updatedAds = [...current.ads];
    updatedAds[existingIndex] = ad;
  } else {
    updatedAds = [ad, ...current.ads];
  }

  return saveAdSettingsToFirestore({ ads: updatedAds });
}

/**
 * Hapus Iklan Sponsor
 */
export async function deleteSponsorAd(adId: string): Promise<boolean> {
  let current: AdSettings = DEFAULT_AD_SETTINGS;
  try {
    const cached = localStorage.getItem('karebata_ad_settings');
    if (cached) current = { ...DEFAULT_AD_SETTINGS, ...JSON.parse(cached) };
  } catch {}

  const updatedAds = current.ads.filter((a) => a.id !== adId);
  return saveAdSettingsToFirestore({ ads: updatedAds });
}

/**
 * Ubah Status Aktif / Nonaktif Iklan Sponsor
 */
export async function toggleAdActiveStatus(adId: string, isActive: boolean): Promise<boolean> {
  let current: AdSettings = DEFAULT_AD_SETTINGS;
  try {
    const cached = localStorage.getItem('karebata_ad_settings');
    if (cached) current = { ...DEFAULT_AD_SETTINGS, ...JSON.parse(cached) };
  } catch {}

  const updatedAds = current.ads.map((a) => (a.id === adId ? { ...a, isActive } : a));
  return saveAdSettingsToFirestore({ ads: updatedAds });
}

/**
 * =========================================================
 * LAYANAN DASHBOARD ADMIN KHUSUS & KEAMANAN
 * =========================================================
 */

/**
 * Login Admin menggunakan Email dan Password
 */
export async function loginAdminWithEmailPassword(
  email: string,
  pass: string
): Promise<{ success: boolean; user?: User; error?: string }> {
  if (!auth) {
    return { success: false, error: "Firebase Authentication belum diinisialisasi" };
  }

  // Validasi email harus admin utama
  const cleanEmail = email.trim().toLowerCase();
  if (cleanEmail !== PRIMARY_ADMIN_EMAIL.toLowerCase()) {
    return {
      success: false,
      error: "Akses Ditolak: Hanya email Admin Utama yang memiliki izin masuk ke Dashboard.",
    };
  }

  try {
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, pass);
    await logAdminActivity("LOGIN", `Admin login dengan email ${cleanEmail}`, cleanEmail);
    return { success: true, user: cred.user };
  } catch (err: any) {
    console.warn("[Firebase] Email/pass login error:", err);
    // Jika user belum dibuat dengan password di Firebase Auth, coba create akun pertama kali
    if (err.code === "auth/user-not-found" || err.code === "auth/invalid-credential") {
      try {
        const createRes = await createUserWithEmailAndPassword(auth, cleanEmail, pass);
        await logAdminActivity("LOGIN", `Akun password admin pertama kali dibuat untuk ${cleanEmail}`, cleanEmail);
        return { success: true, user: createRes.user };
      } catch (createErr: any) {
        return {
          success: false,
          error: err.code === "auth/wrong-password" || err.code === "auth/invalid-credential"
            ? "Password admin salah. Silakan periksa kembali."
            : `Gagal login: ${err.message || "Email atau password tidak cocok"}`,
        };
      }
    }
    return {
      success: false,
      error: err.code === "auth/wrong-password"
        ? "Password admin salah. Silakan periksa kembali."
        : `Gagal login: ${err.message || "Kredensial tidak valid"}`,
    };
  }
}

/**
 * Ganti Password Akun Admin
 */
export async function changeAdminPassword(
  newPassword: string
): Promise<{ success: boolean; error?: string }> {
  if (!auth || !auth.currentUser) {
    return { success: false, error: "Sesi Admin tidak aktif. Silakan login kembali." };
  }

  try {
    await updatePassword(auth.currentUser, newPassword);
    await logAdminActivity("SETTINGS_CHANGE", "Password akun Admin utama berhasil diubah", auth.currentUser.email || PRIMARY_ADMIN_EMAIL);
    return { success: true };
  } catch (err: any) {
    console.error("[Firebase] Gagal update password:", err);
    return {
      success: false,
      error: err.code === "auth/requires-recent-login"
        ? "Demi keamanan, silakan logout dan login ulang sebelum mengganti password."
        : err.message || "Gagal mengganti password.",
    };
  }
}

/**
 * Berlangganan Pengaturan Umum Aplikasi & Admin Passcode secara Real-time
 */
export function listenToAdminAppConfig(
  onUpdate: (config: AdminAppConfig) => void
): () => void {
  // Ambil cache lokal
  try {
    const cached = localStorage.getItem("karebata_admin_app_config");
    if (cached) {
      onUpdate({ ...DEFAULT_ADMIN_APP_CONFIG, ...JSON.parse(cached) });
    } else {
      onUpdate(DEFAULT_ADMIN_APP_CONFIG);
    }
  } catch {
    onUpdate(DEFAULT_ADMIN_APP_CONFIG);
  }

  if (!db) return () => {};

  try {
    const docRef = doc(db, "system_settings", "app_config");
    return onSnapshot(
      docRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          let currentWa = data.adminWhatsapp || DEFAULT_ADMIN_APP_CONFIG.adminWhatsapp;
          if (currentWa === "082299887766") currentWa = "085351037179";
          const merged: AdminAppConfig = {
            appName: data.appName || DEFAULT_ADMIN_APP_CONFIG.appName,
            appLogoUrl: data.appLogoUrl || DEFAULT_ADMIN_APP_CONFIG.appLogoUrl,
            adminEmail: data.adminEmail || DEFAULT_ADMIN_APP_CONFIG.adminEmail,
            adminWhatsapp: currentWa,
            adminWorkingHours: data.adminWorkingHours || DEFAULT_ADMIN_APP_CONFIG.adminWorkingHours || "Setiap Hari: 08.00 - 21.00 WITA",
            privacyPolicyText: data.privacyPolicyText || DEFAULT_ADMIN_APP_CONFIG.privacyPolicyText,
            termsOfServiceText: data.termsOfServiceText || DEFAULT_ADMIN_APP_CONFIG.termsOfServiceText,
            adminPasscode: data.adminPasscode || DEFAULT_ADMIN_APP_CONFIG.adminPasscode,
            updatedAt: data.updatedAtServer?.toMillis?.() || Date.now(),
            giftNominals: Array.isArray(data.giftNominals) && data.giftNominals.length > 0 ? data.giftNominals : DEFAULT_ADMIN_APP_CONFIG.giftNominals,
            giftMinLikes: typeof data.giftMinLikes === "number" ? data.giftMinLikes : DEFAULT_ADMIN_APP_CONFIG.giftMinLikes,
            adminEmails: Array.isArray(data.adminEmails) ? data.adminEmails : DEFAULT_ADMIN_APP_CONFIG.adminEmails,
            requirePostApproval: Boolean(data.requirePostApproval),
          };
          try {
            localStorage.setItem("karebata_admin_app_config", JSON.stringify(merged));
          } catch {}
          onUpdate(merged);
        } else {
          // Tulis nilai awal jika belum ada
          setDoc(docRef, {
            ...DEFAULT_ADMIN_APP_CONFIG,
            createdAtServer: serverTimestamp(),
            updatedAtServer: serverTimestamp(),
          }, { merge: true }).catch(() => {});
        }
      },
      (error) => {
        console.warn("[Firebase] Catatan: Pengaturan sistem aplikasi menggunakan cache lokal:", error);
      }
    );
  } catch (err) {
    console.warn("[Firebase] Error listen app config:", err);
    return () => {};
  }
}

/**
 * Simpan Pengaturan Umum Aplikasi & Admin Passcode ke Firestore
 */
export async function saveAdminAppConfig(
  updates: Partial<AdminAppConfig>
): Promise<boolean> {
  let current = DEFAULT_ADMIN_APP_CONFIG;
  try {
    const cached = localStorage.getItem("karebata_admin_app_config");
    if (cached) current = { ...DEFAULT_ADMIN_APP_CONFIG, ...JSON.parse(cached) };
  } catch {}

  const merged: AdminAppConfig = {
    ...current,
    ...updates,
    updatedAt: Date.now(),
  };

  try {
    localStorage.setItem("karebata_admin_app_config", JSON.stringify(merged));
  } catch {}

  if (!db) return true;

  try {
    const docRef = doc(db, "system_settings", "app_config");
    await setDoc(docRef, {
      ...merged,
      updatedAtServer: serverTimestamp(),
    }, { merge: true });

    // Sinkronkan nomor WhatsApp dan jam kerja ke help_contact agar konsisten
    if (updates.adminWhatsapp || updates.adminWorkingHours) {
      const helpDoc = doc(db, "system_settings", "help_contact");
      const helpPayload: any = { updatedAtServer: serverTimestamp() };
      if (updates.adminWhatsapp) helpPayload.whatsappNumber = updates.adminWhatsapp;
      if (updates.adminWorkingHours) helpPayload.workingHours = updates.adminWorkingHours;
      await setDoc(helpDoc, helpPayload, { merge: true }).catch(() => {});
    }

    await logAdminActivity("SETTINGS_CHANGE", "Pengaturan aplikasi dan konfigurasi admin diperbarui", current.adminEmail);
    return true;
  } catch (err) {
    console.warn("[Firebase] Gagal simpan app config:", err);
    return true;
  }
}

/**
 * Catat Log Aktivitas Audit Admin
 */
export async function logAdminActivity(
  type: AdminAuditLog["type"],
  description: string,
  adminEmail: string = PRIMARY_ADMIN_EMAIL,
  metadata?: Record<string, any>
): Promise<void> {
  const newLog: AdminAuditLog = {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    description,
    adminEmail,
    timestamp: Date.now(),
    timeString: new Date().toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }),
  };

  // Simpan lokal
  try {
    const cachedLogs = JSON.parse(localStorage.getItem("karebata_audit_logs") || "[]");
    localStorage.setItem("karebata_audit_logs", JSON.stringify([newLog, ...cachedLogs].slice(0, 100)));
  } catch {}

  if (!db) return;

  try {
    const logDoc = doc(db, "admin_audit_logs", newLog.id);
    await setDoc(logDoc, {
      ...newLog,
      metadata: metadata || {},
      createdAtServer: serverTimestamp(),
    });
  } catch (err) {
    console.warn("[Firebase] Simpan log error:", err);
  }
}

/**
 * Berlangganan Log Aktivitas Audit Admin
 */
export function listenToAdminAuditLogs(
  onUpdate: (logs: AdminAuditLog[]) => void
): () => void {
  // Ambil dari cache lokal terlebih dahulu
  try {
    const cachedLogs = JSON.parse(localStorage.getItem("karebata_audit_logs") || "[]");
    if (Array.isArray(cachedLogs) && cachedLogs.length > 0) {
      onUpdate(cachedLogs);
    }
  } catch {}

  if (!db) return () => {};

  try {
    const logsCol = collection(db, "admin_audit_logs");
    const q = query(logsCol, orderBy("createdAtServer", "desc"), limit(60));
    return onSnapshot(
      q,
      (snapshot) => {
        const list: AdminAuditLog[] = [];
        snapshot.forEach((d) => {
          const data = d.data();
          list.push({
            id: d.id,
            type: data.type || "EDIT_DATA",
            description: data.description || "",
            adminEmail: data.adminEmail || PRIMARY_ADMIN_EMAIL,
            timestamp: data.createdAtServer?.toMillis?.() || data.timestamp || Date.now(),
            timeString: data.timeString || "Baru saja",
          });
        });
        if (list.length > 0) {
          try {
            localStorage.setItem("karebata_audit_logs", JSON.stringify(list));
          } catch {}
          onUpdate(list);
        }
      },
      () => {
        // Fallback ke cache jika permissions error
      }
    );
  } catch {
    return () => {};
  }
}

/**
 * Berlangganan Daftar Pengguna (Users)
 */
export function listenToAllUsers(
  onUpdate: (users: UserProfile[]) => void
): () => void {
  // Cache lokal
  try {
    const cached = JSON.parse(localStorage.getItem("karebata_all_users") || "[]");
    if (Array.isArray(cached) && cached.length > 0) {
      onUpdate(cached);
    }
  } catch {}

  if (!db) return () => {};

  try {
    const usersCol = collection(db, "users");
    return onSnapshot(usersCol, (snap) => {
      const list: UserProfile[] = [];
      snap.forEach((d) => {
        const data = d.data();
        const userName = data.userName || data.name || data.displayName || "warga";
        list.push({
          uid: d.id,
          userName: userName.replace(/^@/, ""),
          email: data.email || `${userName.toLowerCase()}@warga.karebata`,
          displayName: data.displayName || data.name || userName,
          createdAt: data.createdAtServer?.toMillis?.() || data.createdAt || Date.now(),
          status: data.status || "active",
          suspendReason: data.suspendReason,
          suspendedUntil: data.suspendedUntil,
          postCount: data.postCount || 0,
          initial: (userName[0] || "W").toUpperCase(),
        });
      });

      if (list.length > 0) {
        try {
          localStorage.setItem("karebata_all_users", JSON.stringify(list));
        } catch {}
        onUpdate(list);
      }
    }, (error) => {
      console.warn("[Firebase] Catatan: Pengguna menggunakan cache lokal:", error);
    });
  } catch {
    return () => {};
  }
}

/**
 * Perbarui Data Pengguna oleh Admin
 */
export async function updateUserByAdmin(
  uid: string,
  updates: Partial<UserProfile>
): Promise<boolean> {
  if (!db) return true;
  try {
    const userDoc = doc(db, "users", uid);
    await setDoc(userDoc, {
      ...updates,
      updatedAtServer: serverTimestamp(),
    }, { merge: true });

    await logAdminActivity(
      updates.status === "banned" ? "BAN_USER" : "EDIT_DATA",
      `Admin memperbarui akun pengguna ${updates.userName ? `@${updates.userName}` : uid}`,
      PRIMARY_ADMIN_EMAIL
    );
    return true;
  } catch (err) {
    console.warn("[Firebase] Gagal update user:", err);
    return false;
  }
}

/**
 * Hapus Akun Pengguna oleh Admin
 */
export async function deleteUserByAdmin(uid: string, userName?: string): Promise<boolean> {
  if (!db) return true;
  try {
    const userDoc = doc(db, "users", uid);
    await deleteDoc(userDoc);
    await logAdminActivity("DELETE_DATA", `Admin menghapus permanen akun warga @${userName || uid}`, PRIMARY_ADMIN_EMAIL);
    return true;
  } catch (err) {
    console.warn("[Firebase] Gagal hapus user:", err);
    return false;
  }
}

/**
 * Edit Postingan oleh Admin
 */
export async function updatePostByAdmin(
  postId: string,
  updates: { text?: string; location?: string; category?: string; isHidden?: boolean }
): Promise<boolean> {
  if (!db) return true;
  try {
    const postDoc = doc(db, "posts", postId);
    await updateDoc(postDoc, {
      ...updates,
      updatedAtServer: serverTimestamp(),
    });
    await logAdminActivity("EDIT_DATA", `Admin mengedit isi postingan #${postId}`, PRIMARY_ADMIN_EMAIL);
    return true;
  } catch (err) {
    console.warn("[Firebase] Gagal update post:", err);
    return false;
  }
}

/**
 * Edit Teks, Lokasi, dan Media (Foto/Video) Postingan oleh Pemilik (atau Admin)
 */
export async function updatePostInFirestore(
  postId: string,
  updates: {
    text: string;
    location?: string;
    img?: string;
    images?: string[];
    thumbnail?: string;
    mediaType?: "image" | "video";
    fileId?: string;
    fileIds?: string[];
    thumbFileId?: string;
  }
): Promise<boolean> {
  if (!db) return true;
  try {
    const postDoc = doc(db, "posts", postId);
    const payload: Record<string, any> = {
      text: updates.text,
      title: updates.text,
      caption: updates.text,
      isEdited: true,
      updatedAtServer: serverTimestamp(),
      updatedAtTimestamp: Date.now(),
    };

    if (updates.location !== undefined) {
      payload.location = updates.location;
      payload.loc = updates.location;
    }

    if (updates.img !== undefined) {
      payload.img = updates.img;
      payload.images = updates.images ?? (updates.img ? [updates.img] : []);
      payload.mediaType = updates.mediaType || "image";
      payload.thumbnail = updates.thumbnail ?? "";
      payload.fileId = updates.fileId ?? "";
      payload.fileIds = updates.fileIds ?? (updates.fileId ? [updates.fileId] : []);
      payload.thumbFileId = updates.thumbFileId ?? "";
    }

    await updateDoc(postDoc, payload);
    return true;
  } catch (err) {
    console.warn("[Firebase] Gagal update postingan:", err);
    return false;
  }
}

/**
 * Edit Teks / Deskripsi Postingan oleh Pemilik (atau Admin) saat ada salah ketik
 */
export async function updatePostTextInFirestore(
  postId: string,
  newText: string
): Promise<boolean> {
  return updatePostInFirestore(postId, { text: newText });
}

/**
 * Sembunyikan / Pulihkan Postingan di Feed Warga
 */
export async function toggleHidePostInFirestore(
  postId: string,
  isHidden: boolean
): Promise<boolean> {
  if (!db) return true;
  try {
    const postDoc = doc(db, "posts", postId);
    await updateDoc(postDoc, {
      isHidden,
      updatedAtServer: serverTimestamp(),
    });
    await logAdminActivity(
      "EDIT_DATA",
      isHidden ? `Admin menyembunyikan postingan #${postId} dari feed warga` : `Admin memulihkan postingan #${postId} ke feed warga`,
      PRIMARY_ADMIN_EMAIL
    );
    return true;
  } catch (err) {
    console.warn("[Firebase] Gagal toggle hide post:", err);
    return false;
  }
}

/**
 * Loloskan / Tolak Postingan Warga yang Menunggu Persetujuan Admin
 */
export async function approvePostInFirestore(
  postId: string,
  approvalStatus: "approved" | "rejected" | "pending"
): Promise<boolean> {
  if (!db) return true;
  try {
    const postDoc = doc(db, "posts", postId);
    await updateDoc(postDoc, {
      approvalStatus,
      isHidden: approvalStatus === "rejected",
      updatedAtServer: serverTimestamp(),
    });
    await logAdminActivity(
      "EDIT_DATA",
      approvalStatus === "approved"
        ? `Admin meloloskan & menerbitkan postingan #${postId} ke beranda warga`
        : approvalStatus === "rejected"
        ? `Admin menolak postingan #${postId}`
        : `Admin mengembalikan postingan #${postId} ke antrean persetujuan`,
      PRIMARY_ADMIN_EMAIL
    );
    return true;
  } catch (err) {
    console.warn("[Firebase] Gagal memperbarui status persetujuan post:", err);
    return false;
  }
}

/**
 * Update Papan Pengumuman Berjalan oleh Admin
 */
export async function updateBulletinInFirestore(
  bulletinId: string,
  updates: Partial<BulletinItem>
): Promise<boolean> {
  if (!db) return true;
  try {
    const bDoc = doc(db, "bulletins", bulletinId);
    await updateDoc(bDoc, {
      ...updates,
      updatedAtServer: serverTimestamp(),
    });
    await logAdminActivity("EDIT_DATA", `Admin memperbarui pengumuman berjalan #${bulletinId}`, PRIMARY_ADMIN_EMAIL);
    return true;
  } catch (err) {
    console.warn("[Firebase] Gagal update bulletin:", err);
    return false;
  }
}

/**
 * Menyimpan / Memperbarui Data Rekening Bank & Dompet Hadiah Warga ke Firestore
 */
export async function saveUserWalletToFirestore(
  uid: string,
  walletData: UserWalletSettings
): Promise<boolean> {
  if (!db || !uid) return false;
  try {
    const walletDoc = doc(db, "wallets", uid);
    await setDoc(walletDoc, {
      ...walletData,
      updatedAt: Date.now(),
      updatedAtServer: serverTimestamp(),
    }, { merge: true });
    return true;
  } catch (err) {
    console.warn("[Firebase] Gagal menyimpan data dompet hadiah:", err);
    return false;
  }
}

/**
 * Mengambil Data Rekening Bank & Dompet Hadiah Warga dari Firestore
 */
export async function getUserWalletFromFirestore(
  uid: string
): Promise<UserWalletSettings | null> {
  if (!db || !uid) return null;
  try {
    const walletDoc = doc(db, "wallets", uid);
    const snap = await getDoc(walletDoc);
    if (snap.exists()) {
      return snap.data() as UserWalletSettings;
    }
    return null;
  } catch (err) {
    console.warn("[Firebase] Gagal mengambil data dompet hadiah:", err);
    return null;
  }
}




