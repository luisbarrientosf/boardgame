import { MotionConfig } from 'motion/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { router } from './app/router';
import './index.css';
import { CardPreview } from './shared/ui/CardPreview';
import { Toaster } from './shared/ui/toast';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* Respect the OS "reduce motion" setting for every animation. */}
    <MotionConfig reducedMotion="user">
      <RouterProvider router={router} />
      <CardPreview />
      <Toaster />
    </MotionConfig>
  </StrictMode>,
);
