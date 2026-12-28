import { create } from 'zustand';
import type { Difficulty, Direction, GameMode, SideId, SimSnapshot } from '@pet-bistro/shared';

export interface ProjectedBubble {
  id: string;
  screenX: number;
  screenY: number;
  dishId: string;
  label: string;
  patienceRatio: number;
  isVip: boolean;
}

export interface LocalRecord {
  bestDay: number;
  bestTip: number;
  bestCombo: number;
}

const AUDIO_PREF_KEY = 'pet_bistro_audio_muted';
const RECORD_KEY = 'pet_bistro_record_v1';
const SESSION_TOKEN_KEY = 'pet_bistro_session_token';

function loadMuted(): boolean {
  try {
    return localStorage.getItem(AUDIO_PREF_KEY) === '1';
  } catch {
    return false;
  }
}

function loadRecord(): LocalRecord {
  try {
    const raw = localStorage.getItem(RECORD_KEY);
    if (!raw) return { bestDay: 0, bestTip: 0, bestCombo: 0 };
    return JSON.parse(raw) as LocalRecord;
  } catch {
    return { bestDay: 0, bestTip: 0, bestCombo: 0 };
  }
}

export interface GameStoreState {
  snapshot: SimSnapshot | null;
  connectionStatus: 'idle' | 'local' | 'waking' | 'connecting' | 'connected' | 'error';
  connectionMessage: string;
  roomId: string;
  sessionToken: string | null;
  chefIndex: number;
  mySide: SideId;
  selectedMode: GameMode;
  selectedDifficulty: Difficulty;
  recipeBookOpen: boolean;
  pauseMenuOpen: boolean;
  muted: boolean;
  selectedOfferId: string | null;
  selectedTile: { x: number; y: number } | null;
  nightRotateDir: Direction;
  bubbles: ProjectedBubble[];
  record: LocalRecord;

  setSnapshot: (snap: SimSnapshot | null) => void;
  setConnection: (status: GameStoreState['connectionStatus'], msg?: string) => void;
  setRoomInfo: (roomId: string, token: string | null, chefIndex: number, side: SideId) => void;
  setSelection: (mode: GameMode, difficulty: Difficulty) => void;
  setRecipeBookOpen: (open: boolean) => void;
  setPauseMenuOpen: (open: boolean) => void;
  toggleMute: () => void;
  setSelectedOffer: (offerId: string | null) => void;
  setSelectedTile: (tile: { x: number; y: number } | null) => void;
  cycleNightDir: () => void;
  setBubbles: (bubbles: ProjectedBubble[]) => void;
  saveRecordIfBetter: (day: number, tip: number, combo: number) => void;
  resetMatchState: () => void;
}

const DIRS: Direction[] = ['N', 'E', 'S', 'W'];

export const useGameStore = create<GameStoreState>((set, get) => ({
  snapshot: null,
  connectionStatus: 'idle',
  connectionMessage: '',
  roomId: 'BISTRO1',
  sessionToken: (() => {
    try {
      return sessionStorage.getItem(SESSION_TOKEN_KEY);
    } catch {
      return null;
    }
  })(),
  chefIndex: 0,
  mySide: 0,
  selectedMode: 'solo',
  selectedDifficulty: 'normal',
  recipeBookOpen: false,
  pauseMenuOpen: false,
  muted: loadMuted(),
  selectedOfferId: null,
  selectedTile: null,
  nightRotateDir: 'E',
  bubbles: [],
  record: loadRecord(),

  setSnapshot: (snapshot) => set({ snapshot }),
  setConnection: (connectionStatus, connectionMessage = '') =>
    set({ connectionStatus, connectionMessage }),
  setRoomInfo: (roomId, sessionToken, chefIndex, mySide) => {
    try {
      if (sessionToken) sessionStorage.setItem(SESSION_TOKEN_KEY, sessionToken);
    } catch {
      // ignore storage errors
    }
    set({ roomId, sessionToken, chefIndex, mySide });
  },
  setSelection: (selectedMode, selectedDifficulty) => set({ selectedMode, selectedDifficulty }),
  setRecipeBookOpen: (recipeBookOpen) => set({ recipeBookOpen }),
  setPauseMenuOpen: (pauseMenuOpen) => set({ pauseMenuOpen }),
  toggleMute: () => {
    const next = !get().muted;
    try {
      localStorage.setItem(AUDIO_PREF_KEY, next ? '1' : '0');
    } catch {
      // ignore
    }
    set({ muted: next });
  },
  setSelectedOffer: (selectedOfferId) => set({ selectedOfferId }),
  setSelectedTile: (selectedTile) => set({ selectedTile }),
  cycleNightDir: () => {
    const idx = DIRS.indexOf(get().nightRotateDir);
    set({ nightRotateDir: DIRS[(idx + 1) % 4] });
  },
  setBubbles: (bubbles) => set({ bubbles }),
  saveRecordIfBetter: (day, tip, combo) => {
    const cur = get().record;
    const next: LocalRecord = {
      bestDay: Math.max(cur.bestDay, day),
      bestTip: Math.max(cur.bestTip, tip),
      bestCombo: Math.max(cur.bestCombo, combo),
    };
    if (next.bestDay !== cur.bestDay || next.bestTip !== cur.bestTip || next.bestCombo !== cur.bestCombo) {
      try {
        localStorage.setItem(RECORD_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      set({ record: next });
    }
  },
  resetMatchState: () =>
    set({
      selectedOfferId: null,
      selectedTile: null,
      recipeBookOpen: false,
      pauseMenuOpen: false,
      bubbles: [],
    }),
}));
