import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs/promises';
import { fileURLToPath } from 'url';
import crypto from 'crypto';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Body parsers with large limit for compressed photos and video thumbnails
app.use(express.json({ limit: '60mb' }));
app.use(express.urlencoded({ extended: true, limit: '60mb' }));

// Explicitly serve manifest.json with standard PWA MIME type and no-cache
app.get('/manifest.json', (_req, res) => {
  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.sendFile(path.resolve(__dirname, 'public', 'manifest.json'));
});

// Explicitly serve public static assets (favicons, manifests, icons)
app.use(express.static(path.resolve(__dirname, 'public')));

// ImageKit credentials (configured securely on backend)
const IMAGEKIT_URL_ENDPOINT = process.env.IMAGEKIT_URL_ENDPOINT || 'https://ik.imagekit.io/rdyi1j1sg';
const IMAGEKIT_PUBLIC_KEY = process.env.IMAGEKIT_PUBLIC_KEY || 'public_WEwv7Q9gV4tFyZzV0obqGnKfT94=';
const IMAGEKIT_PRIVATE_KEY = process.env.IMAGEKIT_PRIVATE_KEY || 'private_Hfxv7O6OPu7fA8wOA03WgNaxMKY=';

// Endpoint to upload base64 or media directly to ImageKit
app.post('/api/upload', async (req, res) => {
  try {
    const { file, fileName, folder = '/karebata', tags = ['karebata'] } = req.body;
    if (!file) {
      return res.status(400).json({ error: 'No file data provided' });
    }

    const authHeader = 'Basic ' + Buffer.from(IMAGEKIT_PRIVATE_KEY + ':').toString('base64');

    const formData = new FormData();
    formData.append('file', file);
    formData.append('fileName', fileName || `karebata_${Date.now()}.jpg`);
    formData.append('folder', folder);
    formData.append('useUniqueFileName', 'true');
    if (tags && Array.isArray(tags)) {
      formData.append('tags', tags.join(','));
    }

    const ikResponse = await fetch('https://upload.imagekit.io/api/v1/files/upload', {
      method: 'POST',
      headers: {
        Authorization: authHeader,
      },
      body: formData,
    });

    const ikData = await ikResponse.json();

    if (!ikResponse.ok) {
      console.error('ImageKit API error:', ikData);
      return res.status(ikResponse.status).json({
        error: ikData.message || 'ImageKit upload failed',
        details: ikData,
      });
    }

    const isVid =
      /\.(mp4|mov|webm|mkv|3gp|avi)$/i.test(ikData.name || fileName || '') ||
      ikData.fileType === 'non-image';
    const finalUrl =
      isVid && ikData.url
        ? ikData.url.includes('tr=orig-true')
          ? ikData.url
          : `${ikData.url}?tr=orig-true`
        : ikData.url;

    return res.json({
      success: true,
      url: finalUrl,
      thumbnailUrl: ikData.thumbnailUrl || (isVid ? '' : finalUrl),
      fileId: ikData.fileId,
      name: ikData.name,
      filePath: ikData.filePath,
      fileType: ikData.fileType,
      size: ikData.size,
    });
  } catch (error: any) {
    console.error('Server upload error:', error);
    return res.status(500).json({ error: error.message || 'Internal upload error' });
  }
});

// Endpoint to delete media from ImageKit CDN
app.delete('/api/media/:fileId', async (req, res) => {
  try {
    const { fileId } = req.params;
    if (!fileId) {
      return res.status(400).json({ error: 'fileId required' });
    }

    const authHeader = 'Basic ' + Buffer.from(IMAGEKIT_PRIVATE_KEY + ':').toString('base64');
    const ikResponse = await fetch(`https://api.imagekit.io/v1/files/${fileId}`, {
      method: 'DELETE',
      headers: {
        Authorization: authHeader,
      },
    });

    return res.status(ikResponse.status).json({ success: ikResponse.ok });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Internal delete error' });
  }
});

// ImageKit client authentication token endpoint
app.get('/api/imagekit/auth', (_req, res) => {
  try {
    const token = crypto.randomUUID();
    const expire = Math.floor(Date.now() / 1000) + 2400; // 40 minutes validity
    const signature = crypto
      .createHmac('sha1', IMAGEKIT_PRIVATE_KEY)
      .update(token + expire)
      .digest('hex');

    res.json({
      token,
      expire,
      signature,
      publicKey: IMAGEKIT_PUBLIC_KEY,
      urlEndpoint: IMAGEKIT_URL_ENDPOINT,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Health check endpoint
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'KarebaTa API',
    imagekitEndpoint: IMAGEKIT_URL_ENDPOINT,
    configured: true,
  });
});

const FIREBASE_PROJECT_ID = process.env.VITE_FIREBASE_PROJECT_ID || 'kareba-ta-728d0';

function escapeHtmlAttr(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function fetchPublicPostMeta(postId: string): Promise<{
  title: string;
  description: string;
  image: string;
} | null> {
  if (!postId || !/^[A-Za-z0-9_-]{3,120}$/.test(postId)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1600);
  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      FIREBASE_PROJECT_ID
    )}/databases/(default)/documents/posts/${encodeURIComponent(postId)}`;
    const res = await fetch(endpoint, { signal: controller.signal });
    if (!res.ok) return null;
    const docData: any = await res.json();
    const fields = docData?.fields;
    if (!fields || fields.isHidden?.booleanValue) return null;

    const approvalStatus = fields.approvalStatus?.stringValue;
    if (approvalStatus === 'rejected') return null;

    const text = (fields.text?.stringValue || '').trim();
    const user = (fields.user?.stringValue || fields.name?.stringValue || 'Warga').trim();
    const location = (fields.location?.stringValue || fields.loc?.stringValue || '').trim();
    const img = (fields.img?.stringValue || '').trim();
    const thumbnail = (fields.thumbnail?.stringValue || '').trim();
    const mediaType = (fields.mediaType?.stringValue || 'image').trim();
    const imagesArr = Array.isArray(fields.images?.arrayValue?.values)
      ? fields.images.arrayValue.values
          .map((v: any) => v?.stringValue)
          .filter((s: unknown): s is string => typeof s === 'string' && s.startsWith('http'))
      : [];

    let previewImage = '';
    if (mediaType === 'video' && thumbnail.startsWith('http')) {
      previewImage = thumbnail;
    } else if (imagesArr.length > 0) {
      previewImage = imagesArr[0];
    } else if (img.startsWith('http') && !/\.(mp4|mov|webm|mkv)(\?|$)/i.test(img)) {
      previewImage = img;
    } else if (thumbnail.startsWith('http')) {
      previewImage = thumbnail;
    }

    const titlePrefix = location ? `${user} di ${location}` : `${user} • Kareba'Ta`;
    const firstLine = text.split(/\r?\n/)[0] || "Kabar Warga Kareba'Ta";
    const ogTitle = `${titlePrefix}: ${firstLine.slice(0, 75)}${firstLine.length > 75 ? '…' : ''}`;
    const ogDesc = text
      ? `${text.slice(0, 180)}${text.length > 180 ? '…' : ''}`
      : "Baca kabar lengkap warga dan ikut berkomentar di Kareba'Ta.";

    return {
      title: ogTitle,
      description: ogDesc,
      image: previewImage,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function injectPostOgTags(html: string, postId: string, origin: string, meta: { title: string; description: string; image: string }): string {
  const safeTitle = escapeHtmlAttr(meta.title);
  const safeDesc = escapeHtmlAttr(meta.description);
  const safeUrl = escapeHtmlAttr(`${origin}/?post=${encodeURIComponent(postId)}`);
  const fallbackImage = `${origin}/pwa-512x512.png?v=6`;
  const safeImage = escapeHtmlAttr(meta.image || fallbackImage);

  return html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, `<meta name="description" content="${safeDesc}" />`)
    .replace(/<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${safeTitle}" />`)
    .replace(/<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${safeDesc}" />`)
    .replace(/<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:url" content="${safeUrl}" />`)
    .replace(/<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:image" content="${safeImage}" />`)
    .replace(/<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${safeTitle}" />`)
    .replace(/<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:description" content="${safeDesc}" />`)
    .replace(/<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:image" content="${safeImage}" />`);
}

// Mount Vite in development or serve static build in production
async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    app.get('/', async (req, res, next) => {
      const postId = typeof req.query.post === 'string' ? req.query.post.trim() : '';
      if (!postId) return next();
      try {
        const meta = await fetchPublicPostMeta(postId);
        if (!meta) return next();
        const htmlPath = path.resolve(__dirname, 'dist', 'index.html');
        const rawHtml = await fs.readFile(htmlPath, 'utf-8');
        const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
        const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || 'kareba-ta-ugi99.web.app';
        const finalHtml = injectPostOgTags(rawHtml, postId, `${proto}://${host}`, meta);
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(finalHtml);
      } catch {
        next();
      }
    });

    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get(['/admin', '/admin/*'], (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'admin.html'));
    });
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });

    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Server listening on http://0.0.0.0:${PORT}`);
    });
  } else {
    // In dev mode, route /admin and /admin/* to /admin.html
    app.use((req, _res, next) => {
      const urlPath = req.url.split('?')[0];
      if (urlPath === '/admin' || urlPath.startsWith('/admin/')) {
        const query = req.url.includes('?') ? '?' + req.url.split('?')[1] : '';
        req.url = '/admin.html' + query;
      }
      next();
    });

    const { createServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createServer({
      server: {
        middlewareMode: true,
        ...(disableHmr ? { hmr: false, watch: null } : {}),
      },
      appType: 'spa',
    });

    app.get('/', async (req, res, next) => {
      const postId = typeof req.query.post === 'string' ? req.query.post.trim() : '';
      if (!postId) return next();
      try {
        const meta = await fetchPublicPostMeta(postId);
        if (!meta) return next();
        const htmlPath = path.resolve(__dirname, 'index.html');
        const rawHtml = await fs.readFile(htmlPath, 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
        const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || `localhost:${PORT}`;
        const finalHtml = injectPostOgTags(transformed, postId, `${proto}://${host}`, meta);
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(finalHtml);
      } catch {
        next();
      }
    });

    app.use(vite.middlewares);

    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Server listening on http://0.0.0.0:${PORT}`);
    });
  }
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
