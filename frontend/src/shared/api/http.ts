import { translateError } from '../i18n/errors';
import { useAuth } from '../store/auth';
import { API_URL } from './baseUrl';
import type { AuthResponse, Card, Cosmetics, Deck, DeckEntry, MatchSummary, Pack, PackType, Room, User } from './types';

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = useAuth.getState().token;
  const response = await fetch(`${API_URL}/api${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  if (response.status === 401 && token) useAuth.getState().logout();
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const message = Array.isArray(body.message) ? body.message[0] : body.message;
    throw new ApiError(response.status, translateError(message ?? 'Something went wrong'));
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

const post = <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body: JSON.stringify(body ?? {}) });

export const api = {
  register: (email: string, username: string, password: string) => post<AuthResponse>('/auth/register', { email, username, password }),
  login: (email: string, password: string) => post<AuthResponse>('/auth/login', { email, password }),
  forgotPassword: (email: string) => post<{ message: string }>('/auth/forgot-password', { email }),
  resetPassword: (token: string, password: string) => post<{ message: string }>('/auth/reset-password', { token, password }),
  me: () => request<User>('/auth/me'),

  profile: () => request<Cosmetics>('/profile'),
  updateProfile: (change: Partial<Cosmetics>) => request<Cosmetics>('/profile', { method: 'PATCH', body: JSON.stringify(change) }),

  cards: () => request<Card[]>('/cards'),
  collection: () => request<{ coins: number; cards: DeckEntry[] }>('/collection'),

  packTypes: () => request<PackType[]>('/store/pack-types'),
  buyPack: (packTypeId: string, quantity = 1) => post<{ coins: number; packs: Pack[] }>(`/store/pack-types/${packTypeId}/buy`, { quantity }),
  myPacks: () => request<Pack[]>('/store/packs'),
  openPack: (packId: string) => post<{ cards: Card[]; newCards?: boolean[] }>(`/store/packs/${packId}/open`),

  decks: () => request<Deck[]>('/decks'),
  deck: (id: string) => request<Deck>(`/decks/${id}`),
  createDeck: (name: string, cards: DeckEntry[]) => post<Deck>('/decks', { name, cards }),
  updateDeck: (id: string, name: string, cards: DeckEntry[]) => request<Deck>(`/decks/${id}`, { method: 'PUT', body: JSON.stringify({ name, cards }) }),
  deleteDeck: (id: string) => request<void>(`/decks/${id}`, { method: 'DELETE' }),

  openRooms: () => request<Room[]>('/rooms'),
  myRooms: () => request<Room[]>('/rooms/mine'),
  createRoom: (deckId: string, boardSize: number) => post<Room>('/rooms', { deckId, boardSize }),
  createBotRoom: (deckId: string, boardSize: number) => post<Room>('/rooms/bot', { deckId, boardSize }),
  joinRoom: (code: string, deckId: string) => post<Room>(`/rooms/${code}/join`, { deckId }),
  closeRoom: (code: string) => request<void>(`/rooms/${code}`, { method: 'DELETE' }),
  matches: () => request<MatchSummary[]>('/matches'),

  addCoins: (amount: number) => post<{ coins: number }>('/admin/coins', { amount }),
};
