import { Volume2, VolumeX } from 'lucide-react';
import { playSfx } from '../audio/sfx';
import { useSettings } from '../store/settings';
import { t } from '../i18n';

/** Mute button with a volume slider that opens on hover or focus. */
export function SoundButton() {
  const { sound, toggleSound, volume, setVolume } = useSettings();
  const Icon = sound ? Volume2 : VolumeX;
  return (
    <div className="group relative">
      <button
        type="button"
        onClick={() => {
          toggleSound();
          playSfx('myTurn');
        }}
        title={sound ? t('Mute') : t('Turn sound on')}
        aria-label={sound ? t('Mute') : t('Turn sound on')}
        className="grid h-10 w-10 place-items-center rounded-md text-mist transition hover:bg-white/10 hover:text-gold"
      >
        <Icon className="h-5 w-5" />
      </button>
      <div className="invisible absolute right-0 top-full z-50 pt-1 opacity-0 transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={sound ? volume : 0}
          onChange={(e) => setVolume(Number(e.target.value))}
          onPointerUp={() => playSfx('coins')}
          aria-label={t('Volume')}
          className="block w-36 rounded-md bg-[#0b0f1d] p-3 accent-[#ecc877] shadow-[0_0_0_1px_#05070e,0_0_0_2px_rgb(156_116_51/0.7)]"
        />
      </div>
    </div>
  );
}
