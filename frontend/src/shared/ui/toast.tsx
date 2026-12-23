import { AnimatePresence, motion } from 'motion/react';
import { create } from 'zustand';

interface Toast {
  id: number;
  message: string;
  kind: 'error' | 'info' | 'success';
}
interface ToastState {
  toasts: Toast[];
  push: (message: string, kind?: Toast['kind']) => void;
}

let nextId = 1;
export const useToasts = create<ToastState>((set) => ({
  toasts: [],
  push: (message, kind = 'info') => {
    const id = nextId++;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, message, kind }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 3500);
  },
}));
export const toast = (message: string, kind?: Toast['kind']) => useToasts.getState().push(message, kind);

const KIND = { error: 'var(--color-foe)', info: 'var(--color-gold)', success: '#7ee06d' };

export function Toaster() {
  const toasts = useToasts((s) => s.toasts);
  return (
    <div className="pointer-events-none fixed bottom-6 left-1/2 z-[80] flex -translate-x-1/2 flex-col items-center gap-2">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8 }}
            role={t.kind === 'error' ? 'alert' : 'status'}
            className="flex items-center gap-3 rounded-md bg-[linear-gradient(180deg,#1b2138,#0a0d19)] py-2.5 pl-4 pr-6 font-medium text-parchment shadow-[0_0_0_1px_#05070e,0_0_0_2px_rgb(156_116_51/0.75),0_16px_40px_-10px_#000]"
          >
            <span className="h-2 w-2 shrink-0 rotate-45" style={{ background: KIND[t.kind], boxShadow: `0 0 10px ${KIND[t.kind]}` }} aria-hidden />
            {t.message}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
