import { MotionConfig } from 'motion/react';
import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { router } from './app/router';
import './index.css';
import { useSettings } from './shared/store/settings';
import { CardPreview } from './shared/ui/CardPreview';
import { Toaster } from './shared/ui/toast';

/** Rebuilt from scratch when the language changes, so every text is read again in the new one. */
function App() {
  const lang = useSettings((s) => s.lang);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return (
    <MotionConfig key={lang} reducedMotion="user">
      <RouterProvider router={router} />
      <CardPreview />
      <Toaster />
    </MotionConfig>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* MotionConfig respects the OS "reduce motion" setting for every animation. */}
    <App />
  </StrictMode>,
);
