import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Lang = 'en' | 'es';
/** Squares per side the host can choose (mirror of BOARD_SIZES in the backend) */
export const BOARD_SIZES = [5, 7, 9, 11] as const;
export type BoardSize = (typeof BOARD_SIZES)[number];

interface SettingsState {
  tableView: '2d' | '3d';
  toggleTableView: () => void;
  setTableView: (v: '2d' | '3d') => void;
  sound: boolean;
  toggleSound: () => void;
  /** 0..1 */
  volume: number;
  setVolume: (v: number) => void;
  /** Pass priority by itself when there is nothing to respond with */
  autoPass: boolean;
  setAutoPass: (on: boolean) => void;
  lang: Lang;
  setLang: (lang: Lang) => void;
  /** Board of the matches you create (spec 010) */
  boardSize: BoardSize;
  setBoardSize: (size: BoardSize) => void;
}

const browserLang = (): Lang => (typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('es') ? 'es' : 'en');

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      tableView: '2d',
      toggleTableView: () => set((s) => ({ tableView: s.tableView === '2d' ? '3d' : '2d' })),
      setTableView: (tableView) => set({ tableView }),
      sound: true,
      toggleSound: () => set((s) => ({ sound: !s.sound })),
      volume: 0.6,
      setVolume: (volume) => set({ volume, sound: volume > 0 }),
      autoPass: true,
      setAutoPass: (autoPass) => set({ autoPass }),
      lang: browserLang(),
      setLang: (lang) => set({ lang }),
      boardSize: 7,
      setBoardSize: (boardSize) => set({ boardSize }),
    }),
    { name: 'arcane-settings' },
  ),
);
