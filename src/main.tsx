import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ui/ErrorBoundary.tsx';
import './index.css';
import { registerServiceWorker } from './utils/usePWA';

// Apply saved theme & language before first paint (CSP-safe, no inline script in index.html)
try {
  const savedTheme = localStorage.getItem('rollcall_theme');
  if (savedTheme === 'dark') {
    document.documentElement.classList.add('dark');
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute('content', '#171B26');
  }
  const savedLang = localStorage.getItem('rollcall_lang');
  if (savedLang === 'en' || savedLang === 'km') {
    document.documentElement.setAttribute('lang', savedLang);
  }
} catch {
  // Ignore storage restrictions
}

registerServiceWorker();

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);
