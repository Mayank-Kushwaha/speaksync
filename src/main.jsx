import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

// Two pages: the landing page at "/" and the app at "/app". The app (with the
// Supabase client) is a separate chunk, so the landing page stays light.
const isApp = window.location.pathname.replace(/\/+$/, '') === '/app';
const Page = isApp ? lazy(() => import('./App.jsx')) : lazy(() => import('./Landing.jsx'));

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Suspense fallback={null}>
      <Page />
    </Suspense>
  </StrictMode>
);

// Production only: in dev a cached shell would hide hot-reload changes.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* the app still works without offline support */
    });
  });
}
