import { create } from 'zustand';
import { api } from '../api/http';

interface WalletState {
  coins: number | null;
  refresh: () => Promise<void>;
  set: (coins: number) => void;
}

export const useWallet = create<WalletState>((set) => ({
  coins: null,
  refresh: async () => set({ coins: (await api.collection()).coins }),
  set: (coins) => set({ coins }),
}));
