import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface SettingsState {
  tableView: '2d' | '3d';
  toggleTableView: () => void;
  sound: boolean;
  toggleSound: () => void;
  /** 0..1 */
  volume: number;
  setVolume: (v: number) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      tableView: '2d',
      toggleTableView: () => set((s) => ({ tableView: s.tableView === '2d' ? '3d' : '2d' })),
      sound: true,
      toggleSound: () => set((s) => ({ sound: !s.sound })),
      volume: 0.6,
      setVolume: (volume) => set({ volume, sound: volume > 0 }),
    }),
    { name: 'arcane-settings' },
  ),
);
