import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface SettingsState {
  tableView: '2d' | '3d';
  toggleTableView: () => void;
}

export const useSettings = create<SettingsState>()(
  persist((set) => ({ tableView: '2d', toggleTableView: () => set((s) => ({ tableView: s.tableView === '2d' ? '3d' : '2d' })) }), { name: 'arcane-settings' }),
);
