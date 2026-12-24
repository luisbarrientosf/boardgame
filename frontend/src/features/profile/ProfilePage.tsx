import { Check, Dices, Mail, ShieldCheck } from 'lucide-react';
import { motion } from 'motion/react';
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { api } from '../../shared/api/http';
import type { CardBackId, DiceSkinId, MatchSummary } from '../../shared/api/types';
import { playSfx } from '../../shared/audio/sfx';
import { DICE_SKINS } from '../../shared/dice/skins';
import { lang, t } from '../../shared/i18n';
import { useAuth } from '../../shared/store/auth';
import { useCatalog } from '../../shared/store/catalog';
import { useProfile } from '../../shared/store/profile';
import { useWallet } from '../../shared/store/wallet';
import { backArt } from '../../shared/ui/art';
import { CardBack } from '../../shared/ui/CardView';
import { Button, CoinIcon, PageTitle, Panel, SectionTitle } from '../../shared/ui/primitives';
import { TiltGlare } from '../../shared/ui/TiltGlare';
import { toast } from '../../shared/ui/toast';

const DicePreview = lazy(() => import('./DicePreview'));

const DICE: DiceSkinId[] = ['nexus', 'obsidian', 'ivory', 'jade', 'lava', 'frost', 'sakura', 'cosmos'];
const BACKS: { id: CardBackId; name: string }[] = [
  { id: 'classic', name: 'Arcane star' },
  { id: 'dragon', name: 'Crimson dragon' },
  { id: 'moon', name: 'Violet moon' },
  { id: 'tide', name: 'Deep tide' },
  { id: 'forest', name: 'World tree' },
  { id: 'sun', name: 'Ivory sun' },
  { id: 'sakura', name: 'Sakura night' },
  { id: 'clockwork', name: 'Clockwork' },
];

/** One design to pick: its picture, its name and a mark on the one in use. */
function Option({ name, on, onPick, children }: { name: string; on: boolean; onPick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onPick}
      className={`group relative flex flex-col items-center gap-2 rounded-xl px-2 pb-2.5 pt-3 transition ${
        on ? 'bg-[linear-gradient(180deg,rgb(236_200_119/0.2),rgb(236_200_119/0.05))] shadow-[0_0_0_2px_#ecc877,0_0_24px_-6px_#ecc877]' : 'panel-inset hover:bg-white/6'
      }`}
    >
      <span className="grid w-full flex-1 place-items-center transition-transform duration-200 group-hover:scale-[1.04]">{children}</span>
      <span className={`text-center font-display text-[0.85rem] font-bold leading-tight ${on ? 'text-gold' : 'text-parchment'}`}>{name}</span>
      {on && (
        <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }} className="btn-gold absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full">
          <Check className="h-4 w-4" strokeWidth={3.2} aria-hidden />
        </motion.span>
      )}
    </button>
  );
}

function DiceThumb({ skin }: { skin: DiceSkinId }) {
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    let live = true;
    void import('../../shared/dice/thumbs').then((m) => m.diceThumb(skin)).then((url) => live && setSrc(url));
    return () => {
      live = false;
    };
  }, [skin]);
  return <span className="block aspect-[3/2] w-full max-w-[11rem]">{src && <img src={src} alt="" draggable={false} className="h-full w-full object-contain drop-shadow-[0_8px_8px_rgb(0_0_0/0.65)]" />}</span>;
}

const Stat = ({ label, children }: { label: string; children: ReactNode }) => (
  <div>
    <dt className="text-sm text-mist">{label}</dt>
    <dd className="flex items-center gap-1.5 font-display text-2xl font-extrabold tabular-nums text-parchment">{children}</dd>
  </div>
);

/** Account, results and link to the admin panel for administrators. */
function Identity() {
  const user = useAuth((s) => s.user)!;
  const coins = useWallet((s) => s.coins);
  const list = useCatalog((s) => s.list);
  // Basic lands are free: they do not count, as in the collection
  const total = list.filter((c) => c.type !== 'land').length;
  const [owned, setOwned] = useState<number | null>(null);
  const [matches, setMatches] = useState<MatchSummary[] | null>(null);
  useEffect(() => {
    api.collection().then((c) => setOwned(c.cards.length)).catch(() => undefined);
    api.matches().then(setMatches).catch(() => undefined);
  }, []);
  const wins = matches?.filter((m) => m.winnerId === user.id).length;
  return (
    <Panel className="mb-10 px-5 py-5">
      <div className="flex flex-wrap items-center gap-x-8 gap-y-5">
        <span className="grid h-[4.6rem] w-[4.6rem] shrink-0 rotate-45 place-items-center rounded-xl bg-[linear-gradient(135deg,#f3d99a,#9c7433_55%,#ecc877)] shadow-[0_0_0_1px_#05070e,0_6px_16px_rgb(0_0_0/0.7)]" aria-hidden>
          <span className="grid h-[4rem] w-[4rem] place-items-center rounded-[9px] bg-[radial-gradient(circle_at_50%_30%,#25406e,#0b0f1d)]">
            <span className="text-metal -rotate-45 font-display text-3xl font-black uppercase">{user.username[0]}</span>
          </span>
        </span>
        <div className="mr-auto min-w-0">
          <h2 className="truncate font-display text-2xl font-extrabold text-parchment">{user.username}</h2>
          <p className="flex items-center gap-1.5 break-all text-mist">
            <Mail className="h-4 w-4 shrink-0" aria-hidden /> {user.email}
          </p>
          {user.isAdmin && (
            <p className="mt-1 flex items-center gap-1.5 font-bold text-gold">
              <ShieldCheck className="h-4 w-4" aria-hidden /> {t('Administrator')}
            </p>
          )}
        </div>
        <dl className="flex flex-wrap gap-x-8 gap-y-3">
          <Stat label={t('Coins')}>
            <CoinIcon /> {coins?.toLocaleString(lang()) ?? '…'}
          </Stat>
          <Stat label={t('Cards discovered')}>
            {owned ?? '…'}
            <span className="text-base text-mist">/ {total}</span>
          </Stat>
          <Stat label={t('Recent wins')}>
            {wins ?? '…'}
            {matches && <span className="text-base text-mist">/ {matches.length}</span>}
          </Stat>
        </dl>
        {user.isAdmin && (
          <Link to="/admin" className="btn btn-gold inline-flex items-center gap-2 rounded-[7px] px-5 py-3 font-display text-[0.92rem] font-bold leading-none">
            <ShieldCheck className="h-4 w-4" aria-hidden /> {t('Open the admin panel')}
          </Link>
        )}
      </div>
    </Panel>
  );
}

const GRID = 'grid grid-cols-2 gap-3 sm:grid-cols-4';

/** Player profile (spec 011): account, dice and card back. Every choice is saved at once. */
export function ProfilePage() {
  const { cosmetics, choose } = useProfile();
  const [throws, setThrows] = useState(0);
  useEffect(
    () => () => {
      void import('../../shared/dice/thumbs').then((m) => m.closeThumbStudio());
    },
    [],
  );
  const pick = (change: Parameters<typeof choose>[0]) => {
    playSfx(change.diceSkin ? 'dice' : 'flip');
    choose(change).catch((error: Error) => toast(error.message, 'error'));
  };
  const roll = () => {
    playSfx('dice');
    setThrows((n) => n + 1);
  };
  return (
    <>
      <PageTitle title={t('Profile')} subtitle={t('Choose the dice you roll and the back of your cards. Your rival sees them too.')} />
      <Identity />

      <section className="mb-12">
        <SectionTitle className="mb-5">{t('Your dice')}</SectionTitle>
        <div className="grid items-stretch gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <div className="panel-inset relative flex min-h-[17rem] flex-col overflow-hidden rounded-xl">
            <span className="absolute inset-0 transition-colors duration-500" style={{ background: `radial-gradient(ellipse 60% 55% at 50% 45%, ${DICE_SKINS[cosmetics.diceSkin].glow}30, transparent)` }} />
            <div className="relative min-h-[12rem] flex-1">
              <Suspense fallback={null}>
                <DicePreview look={cosmetics.diceSkin} throws={throws} />
              </Suspense>
            </div>
            <div className="relative flex items-center justify-between gap-4 px-5 pb-4">
              <p className="font-display text-xl font-bold text-gold">{DICE_SKINS[cosmetics.diceSkin].name}</p>
              <Button onClick={roll}>
                <Dices className="h-5 w-5" aria-hidden /> {t('Roll them')}
              </Button>
            </div>
          </div>
          <div role="radiogroup" aria-label={t('Your dice')} className={GRID}>
            {DICE.map((id) => (
              <Option
                key={id}
                name={DICE_SKINS[id].name}
                on={cosmetics.diceSkin === id}
                onPick={() => {
                  pick({ diceSkin: id });
                  setThrows((n) => n + 1);
                }}
              >
                <DiceThumb skin={id} />
              </Option>
            ))}
          </div>
        </div>
      </section>

      <section>
        <SectionTitle className="mb-5">{t('The back of your cards')}</SectionTitle>
        <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <div className="grid place-items-center py-4">
            <TiltGlare>
              <motion.div key={cosmetics.cardBack} initial={{ rotateY: 90, opacity: 0.4 }} animate={{ rotateY: 0, opacity: 1 }} transition={{ duration: 0.45, ease: 'easeOut' }}>
                <CardBack size="xl" design={cosmetics.cardBack} className="!h-[min(27rem,62vh)]" />
              </motion.div>
            </TiltGlare>
          </div>
          <div role="radiogroup" aria-label={t('The back of your cards')} className={GRID}>
            {BACKS.map(({ id, name }) => (
              <Option key={id} name={t(name)} on={cosmetics.cardBack === id} onPick={() => pick({ cardBack: id })}>
                <img src={backArt(id)} alt="" loading="lazy" draggable={false} className="aspect-[5/7] w-[min(100%,7.2rem)] rounded-[4.6%/3.3%] border-[3px] border-black object-cover shadow-[0_8px_16px_-4px_rgb(0_0_0/0.9)]" />
              </Option>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
