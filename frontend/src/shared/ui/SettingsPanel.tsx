import { Settings, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { playSfx } from '../audio/sfx';
import { LANGS, t } from '../i18n';
import { BOARD_SIZES, useSettings } from '../store/settings';

/** A row of options where exactly one is chosen. */
function Choice<T extends string | number>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="panel-inset flex flex-wrap gap-1 rounded-lg p-1">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={o.id === value}
          onClick={() => {
            playSfx('click');
            onChange(o.id);
          }}
          className={`min-w-14 flex-1 rounded-md px-3 py-1.5 text-[0.9rem] font-extrabold transition ${o.id === value ? 'bg-gradient-to-b from-[#fdeebd] to-[#c98f3a] text-[#2a1a05]' : 'text-mist hover:bg-white/10 hover:text-parchment'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const Item = ({ title, note, children }: { title: string; note?: string; children: ReactNode }) => (
  <section className="space-y-1.5">
    <h3 className="font-bold text-parchment">{title}</h3>
    {children}
    {note && <p className="text-[0.84rem] leading-snug text-mist">{note}</p>}
  </section>
);

/** English / Spanish switch. */
export function LanguageChoice() {
  const { lang, setLang } = useSettings();
  return <Choice label={t('Language')} value={lang} options={LANGS} onChange={setLang} />;
}

/** Gear button that opens the settings: language, board size, table view, sound and automatic passes. */
export function SettingsButton() {
  // Changing the language rebuilds the whole app: remember that the panel was open
  const [open, setOpen] = useState(reopen);
  const s = useSettings();
  useEffect(() => {
    reopen = false;
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} title={t('Settings')} aria-label={t('Settings')} className="grid h-10 w-10 place-items-center rounded-md text-mist transition hover:bg-white/10 hover:text-gold max-md:w-8">
        <Settings className="h-5 w-5" aria-hidden />
      </button>
      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} className="fixed inset-0 z-[95] grid place-items-center bg-[rgb(3_4_10/0.78)] p-4 backdrop-blur-sm">
              <motion.div
                role="dialog"
                aria-label={t('Settings')}
                initial={{ scale: 0.92, y: 14 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.95, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                onClick={(e) => e.stopPropagation()}
                className="panel-ornate max-h-[90vh] w-[min(29rem,94vw)] space-y-5 overflow-y-auto px-6 py-5"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-metal font-display text-2xl font-extrabold">{t('Settings')}</h2>
                  <button type="button" onClick={() => setOpen(false)} aria-label={t('Close')} title={t('Close')} className="grid h-9 w-9 place-items-center rounded-md text-mist transition hover:bg-white/10 hover:text-gold">
                    <X className="h-5 w-5" aria-hidden />
                  </button>
                </div>
                <Item title={t('Language')}>
                  <Choice label={t('Language')} value={s.lang} options={LANGS} onChange={(l) => ((reopen = l !== s.lang), s.setLang(l))} />
                </Item>
                <Item title={t('Board size')} note={t('Used by the matches you create from now on. The size of a match that has started does not change.')}>
                  <Choice label={t('Board size')} value={s.boardSize} options={BOARD_SIZES.map((n) => ({ id: n, label: `${n}×${n}` }))} onChange={s.setBoardSize} />
                </Item>
                <Item title={t('Table view')}>
                  <Choice label={t('Table view')} value={s.tableView} options={[{ id: '2d', label: '2D' }, { id: '3d', label: '3D' }]} onChange={s.setTableView} />
                </Item>
                <Item title={t('Pass automatically')} note={t('In combat, when you have no spell or ability to respond with.')}>
                  <Choice label={t('Pass automatically')} value={s.autoPass ? 'on' : 'off'} options={[{ id: 'on', label: t('Yes') }, { id: 'off', label: t('No') }]} onChange={(v) => s.setAutoPass(v === 'on')} />
                </Item>
                <Item title={t('Sound')}>
                  <input type="range" min={0} max={1} step={0.05} value={s.sound ? s.volume : 0} onChange={(e) => s.setVolume(Number(e.target.value))} onPointerUp={() => playSfx('coins')} aria-label={t('Volume')} className="block w-full accent-[#ecc877]" />
                </Item>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}
let reopen = false;
