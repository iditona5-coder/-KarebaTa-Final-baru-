export const KAREBATA_APP_URL = "https://kareba-ta-ugi99.web.app";

// Sembunyikan sementara tombol Bagikan & tautan per postingan hingga hosting prabayar / server aktif siap
export const SHOW_POST_SHARE_BUTTON = false;

export function buildPostShareUrl(postId: string): string {
  const origin = typeof window !== "undefined" ? window.location.origin : KAREBATA_APP_URL;
  return `${origin}/?post=${encodeURIComponent(postId)}`;
}

export function extractSharedPostIdFromUrl(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const qPost = params.get("post");
    if (qPost && qPost.trim()) return qPost.trim();
  } catch {}
  const hash = window.location.hash || "";
  if (hash.startsWith("#post-")) {
    const hPost = hash.slice("#post-".length).trim();
    if (hPost) return hPost;
  }
  return null;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}

  if (typeof document === "undefined") return false;
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export async function readTextFromClipboard(): Promise<string | null> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.readText) {
      const text = await navigator.clipboard.readText();
      return text;
    }
  } catch {}
  return null;
}
