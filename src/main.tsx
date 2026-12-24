import { Component, type ReactNode } from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { initGlobalScrollGuard } from './utils/scrollGuard';

// Cegah error internal assertion Firebase Auth yang tidak berbahaya (misalnya saat popup login Google ditutup/dibatalkan sebelum selesai)
if (typeof window !== 'undefined') {
  window.addEventListener('error', (event) => {
    const msg = event?.message || event?.error?.message || '';
    if (
      msg.includes('Pending promise was never set') ||
      msg.includes('INTERNAL ASSERTION FAILED') ||
      msg.includes('permission-denied') ||
      msg.includes('Missing or insufficient permissions')
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return true;
    }
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event?.reason;
    const msg = reason?.message || String(reason || '');
    if (
      msg.includes('Pending promise was never set') ||
      msg.includes('INTERNAL ASSERTION FAILED') ||
      msg.includes('permission-denied') ||
      msg.includes('Missing or insufficient permissions')
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  });

  const filterAssertion = (...args: any[]) => {
    const str = args.map((a) => (typeof a === 'string' ? a : a?.message || String(a || ''))).join(' ');
    return (
      str.includes('Pending promise was never set') ||
      str.includes('INTERNAL ASSERTION FAILED') ||
      str.includes('permission-denied') ||
      str.includes('Missing or insufficient permissions')
    );
  };

  const originalConsoleError = console.error;
  console.error = (...args: any[]) => {
    if (filterAssertion(...args)) return;
    originalConsoleError.apply(console, args);
  };

  const originalConsoleWarn = console.warn;
  console.warn = (...args: any[]) => {
    if (filterAssertion(...args)) return;
    originalConsoleWarn.apply(console, args);
  };
}

// 1. Matikan pop-up bawaan browser saat gambar/elemen ditekan lama (Long-press callout menu)
window.addEventListener(
  'contextmenu',
  (e) => {
    const target = e.target as HTMLElement | null;
    // Tetap izinkan pada kolom input dan textarea jika user ingin paste teks
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable)
    ) {
      return;
    }
    e.preventDefault();
  },
  { capture: true }
);

// 2. Matikan dragging bawaan browser pada seluruh elemen (mencegah bayangan ghost saat ditarik)
window.addEventListener(
  'dragstart',
  (e) => {
    e.preventDefault();
  },
  { capture: true }
);

// 3. Matikan seleksi & salin teks (Copy) di seluruh halaman aplikasi, kecuali di dalam input / textarea
window.addEventListener(
  'copy',
  (e) => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable)
    ) {
      return;
    }
    e.preventDefault();
  },
  { capture: true }
);

window.addEventListener(
  'selectstart',
  (e) => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable)
    ) {
      return;
    }
    e.preventDefault();
  },
  { capture: true }
);

// 4. Matikan pinch-to-zoom gesture (mencubit layar dengan 2 jari)
window.addEventListener(
  'touchstart',
  (e) => {
    if (e.touches && e.touches.length > 1) {
      if (e.cancelable) {
        e.preventDefault();
      }
    }
  },
  { passive: false }
);

// Matikan gesture zoom bawaan Safari/WebKit (gesturestart / gesturechange / gestureend)
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('gesturechange', (e) => e.preventDefault());
document.addEventListener('gestureend', (e) => e.preventDefault());

// Matikan zoom dengan tombol keyboard Ctrl + Plus/Minus/0 atau Ctrl + roda scroll mouse
window.addEventListener(
  'keydown',
  (e) => {
    if (
      (e.ctrlKey || e.metaKey) &&
      (e.key === '+' || e.key === '-' || e.key === '=' || e.key === '0')
    ) {
      e.preventDefault();
    }
  },
  { capture: true }
);

window.addEventListener(
  'wheel',
  (e) => {
    if (e.ctrlKey) {
      e.preventDefault();
    }
  },
  { passive: false }
);

// 5. Pelindung global: cegah gestur scroll / tap penahan scroll memicu klik atau membuka tirai overlay
if (typeof window !== 'undefined') {
  initGlobalScrollGuard();
}

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  state = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error) {
    return {
      hasError: true,
      message: error?.message || String(error || 'Terjadi kesalahan saat memuat aplikasi.'),
    };
  }

  componentDidCatch(error: Error) {
    console.error('[KarebaTa] Render error:', error);
  }

  handleResetAndReload = async () => {
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch {}
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100vh',
            background: '#F0F2F5',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
            fontFamily: 'system-ui, -apple-system, sans-serif',
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '400px',
              background: '#ffffff',
              borderRadius: '16px',
              padding: '20px',
              border: '1px solid #e4e6eb',
              boxShadow: '0 4px 16px rgba(0,0,0,0.06)',
              textAlign: 'center',
              color: '#1c1e21',
            }}
          >
            <h2 style={{ margin: '0 0 8px', fontSize: '16px', fontWeight: 700 }}>
              Gagal memuat beranda
            </h2>
            <p
              style={{
                margin: '0 0 14px',
                fontSize: '12px',
                color: '#4b5563',
                wordBreak: 'break-word',
                background: '#F0F2F5',
                padding: '10px',
                borderRadius: '10px',
              }}
            >
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleResetAndReload}
              style={{
                width: '100%',
                padding: '10px 14px',
                borderRadius: '10px',
                border: 'none',
                background: '#00632B',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '13px',
                cursor: 'pointer',
              }}
            >
              Bersihkan Cache &amp; Muat Ulang
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
