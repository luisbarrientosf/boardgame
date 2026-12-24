import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { uiArt } from '../../shared/ui/art';
import { Panel } from '../../shared/ui/primitives';
import { Embers, Logo } from '../../shared/ui/Scene';
import { t } from '../../shared/i18n';
import { LanguageChoice } from '../../shared/ui/SettingsPanel';

/** Title screen: the key art stays visible on both sides, the form sits on the arena in the middle. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="relative isolate grid min-h-dvh place-items-center overflow-hidden px-4 py-8">
      <motion.img
        src={uiArt('bg-key')}
        alt=""
        initial={{ scale: 1.14, opacity: 0 }}
        animate={{ scale: 1.03, opacity: 1 }}
        transition={{ scale: { duration: 9, ease: [0.16, 1, 0.3, 1] }, opacity: { duration: 1.2 } }}
        className="absolute inset-0 -z-20 h-full w-full object-cover"
      />
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_42%_75%_at_50%_50%,rgb(7_9_18/0.72),rgb(7_9_18/0.1)_100%),linear-gradient(180deg,rgb(7_9_18/0.35),transparent_30%,transparent_60%,rgb(7_9_18/0.8))]" />
      <Embers count={26} />
      <div className="w-full max-w-md">
        <motion.div initial={{ opacity: 0, y: -26 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, delay: 0.25, ease: [0.16, 1, 0.3, 1] }} className="mb-7 flex flex-col items-center text-center">
          <Logo className="text-[clamp(2.3rem,7vw,3.7rem)]" />
          <p className="mt-3 font-book text-lg italic text-parchment [text-shadow:0_2px_8px_#000]">{t('Five realms. One Nexus left standing.')}</p>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.45, ease: [0.16, 1, 0.3, 1] }}>
          <Panel className="px-6 py-6">
            <h1 className="font-display text-2xl font-bold text-gold">{title}</h1>
            <p className="mb-5 mt-1 text-mist">{subtitle}</p>
            {children}
          </Panel>
          <div className="mx-auto mt-5 w-56">
            <LanguageChoice />
          </div>
        </motion.div>
      </div>
    </div>
  );
}
