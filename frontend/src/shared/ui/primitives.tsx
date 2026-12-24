import { playSfx } from '../audio/sfx';
import { useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import { t } from '../i18n';

type Variant = 'primary' | 'ghost' | 'danger' | 'success';
const VARIANTS: Record<Variant, string> = { primary: 'btn-gold', ghost: 'btn-ghost', danger: 'btn-danger', success: 'btn-success' };
const BTN_SIZE = { sm: 'px-3 py-1.5 text-[0.8rem]', md: 'px-5 py-2.5 text-[0.92rem]', lg: 'px-9 py-4 text-lg' };

/** Metal button. `size="lg"` is for the one main action of a screen. */
export function Button({ variant = 'primary', size = 'md', className = '', onClick, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: keyof typeof BTN_SIZE }) {
  return (
    <button
      {...props}
      onClick={(e) => {
        playSfx('click');
        onClick?.(e);
      }}
      className={`btn inline-flex items-center justify-center gap-2 rounded-[7px] font-display font-bold leading-none tracking-wide disabled:opacity-45 disabled:saturate-50 ${VARIANTS[variant]} ${BTN_SIZE[size]} ${className}`}
    />
  );
}

const INPUT = 'panel-inset w-full rounded-md px-3.5 py-2.5 text-parchment outline-none transition placeholder:text-mist/50 focus:shadow-[inset_0_0_0_1px_rgb(236_200_119/0.85),0_0_18px_-4px_rgb(236_200_119/0.6)]';
export const inputClass = INPUT;

export function Field({ label, error, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-bold text-mist">{label}</span>
      <input
        {...props}
        className={INPUT}
      />
      {error && <span className="text-xs text-red-400">{error}</span>}
    </label>
  );
}

/** Password input with a show/hide toggle. */
export function PasswordField({ label, error, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: string; error?: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-bold text-mist">{label}</span>
      <span className="relative block">
        <input
          {...props}
          type={visible ? 'text' : 'password'}
          className={`${INPUT} pr-11`}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? t('Hide password') : t('Show password')}
          title={visible ? t('Hide password') : t('Show password')}
          className="absolute inset-y-0 right-0 grid w-10 place-items-center text-mist transition hover:text-gold"
        >
          {visible ? <EyeOffIcon /> : <EyeIcon />}
        </button>
      </span>
      {error && <span className="text-xs text-red-400">{error}</span>}
    </label>
  );
}

const EyeIcon = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);
const EyeOffIcon = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M3 3l18 18" />
    <path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
  </svg>
);

/** Framed panel for the main blocks of a screen. */
export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`panel-ornate px-3 py-2.5 ${className}`}>{children}</div>;
}

export function PageTitle({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-7">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <h1 className="text-metal font-display text-[clamp(1.9rem,8.4vw,2.6rem)] font-extrabold leading-tight">{title}</h1>
          {subtitle && <p className="mt-0.5 max-w-[60ch] text-mist">{subtitle}</p>}
        </div>
        {actions}
      </div>
      <div className="rule-gold rule-left mt-3" />
    </div>
  );
}

export function SectionTitle({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <h2 className="font-display text-xl font-bold text-gold">{children}</h2>
      <div className="rule-gold rule-left" />
    </div>
  );
}

/** Loading mark: the five realm colors circling a crystal. */
export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-4 text-mist" role="status">
      <span className="relative h-9 w-9">
        <span className="absolute inset-0 animate-spin rounded-full" style={{ background: 'conic-gradient(#ffdf8a, #5cc4ff, #b087ff, #ff7a3d, #7ee06d, #ffdf8a)', mask: 'radial-gradient(circle, transparent 56%, #000 59%)' }} />
        <span className="absolute inset-[30%] rotate-45 bg-gold shadow-[0_0_12px_rgb(236_200_119/0.9)]" />
      </span>
      {label}
    </div>
  );
}

/** The game's currency: a struck gold coin. */
export function CoinIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <defs>
        <linearGradient id="coin" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff0b8" />
          <stop offset="0.5" stopColor="#e2ac45" />
          <stop offset="1" stopColor="#8a5a16" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="11" fill="#4a2f0a" />
      <circle cx="12" cy="12" r="10" fill="url(#coin)" />
      <circle cx="12" cy="12" r="7.6" fill="none" stroke="#7a4e12" strokeWidth="1" />
      <path d="M12 6.4l1.7 3.9 3.9 1.7-3.9 1.7L12 17.6l-1.7-3.9L6.4 12l3.9-1.7z" fill="#7a4e12" />
    </svg>
  );
}

export function Coins({ amount }: { amount: number | null }) {
  return (
    <span className="panel-inset inline-flex items-center gap-2 rounded-full py-1 pl-1.5 pr-3.5 font-display font-bold tabular-nums text-gold" title={t('Coins')}>
      <CoinIcon />
      {amount ?? '—'}
    </span>
  );
}
