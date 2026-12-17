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

const KIND = { error: 'border-red-500/50 bg-red-950/90', info: 'border-sky-500/40 bg-slate-900/95', success: 'border-emerald-500/50 bg-emerald-950/90' };

export function Toaster() {
  const toasts = useToasts((s) => s.toasts);
  return (
    <div className="pointer-events-none fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8 }}
            className={`rounded-lg border px-4 py-2 text-sm shadow-xl ${KIND[t.kind]}`}
          >
            {t.message}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
