import { create } from 'zustand';
import type { Difficulty, Direction, GameMode, SideId, SimSnapshot } from '@pet-bistro/shared';

export interface ProjectedBubble {
  id: string;
  screenX: number;
  screenY: number;
  dishId: string;
  label: string;
  ingredients: string[];
  patienceRatio: number;
  patienceRemaining: number;
  maxPatience: number;
  isVip: boolean;
}

export interface StationOverlay {
  id: string;
  screenX: number;
  screenY: number;
  progress: number;
  kind: 'chop' | 'cook' | 'burn' | 'wash' | 'fire' | 'extinguish' | 'dirty';
  label?: string;
}

export interface LocalRecord {
  bestDay: number;
  bestTip: number;
  bestCombo: number;
}

const AUDIO_PREF_KEY = 'pet_bistro_audio_muted';
const RECORD_KEY = 'pet_bistro_record_v1';
const SESSION_TOKEN_KEY = 'pet_bistro_session_token';
const INTRO_SEEN_KEY = 'pet_bistro_intro_seen_v1';

function loadIntroSeen(): boolean {
  try {
    return localStorage.getItem(INTRO_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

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
  introOpen: boolean;
  introSeen: boolean;
  debugOverlayOpen: boolean;
  muted: boolean;
  selectedOfferId: string | null;
  selectedTile: { x: number; y: number } | null;
  nightRotateDir: Direction;
  bubbles: ProjectedBubble[];
  stationOverlays: StationOverlay[];
  record: LocalRecord;

  setSnapshot: (snap: SimSnapshot | null) => void;
  setConnection: (status: GameStoreState['connectionStatus'], msg?: string) => void;
  setRoomInfo: (roomId: string, token: string | null, chefIndex: number, side: SideId) => void;
  setSelection: (mode: GameMode, difficulty: Difficulty) => void;
  setRecipeBookOpen: (open: boolean) => void;
  setPauseMenuOpen: (open: boolean) => void;
  setIntroOpen: (open: boolean) => void;
  markIntroSeen: () => void;
  toggleDebugOverlay: () => void;
  toggleMute: () => void;
  setSelectedOffer: (offerId: string | null) => void;
  setSelectedTile: (tile: { x: number; y: number } | null) => void;
  cycleNightDir: () => void;
  setBubbles: (bubbles: ProjectedBubble[]) => void;
  setStationOverlays: (overlays: StationOverlay[]) => void;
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
  introOpen: false,
  introSeen: loadIntroSeen(),
  debugOverlayOpen: false,
  muted: loadMuted(),
  selectedOfferId: null,
  selectedTile: null,
  nightRotateDir: 'E',
  bubbles: [],
  stationOverlays: [],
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
  setIntroOpen: (introOpen) => set({ introOpen }),
  markIntroSeen: () => {
    try {
      localStorage.setItem(INTRO_SEEN_KEY, '1');
    } catch {
      // ignore
    }
    set({ introSeen: true });
  },
  toggleDebugOverlay: () => set({ debugOverlayOpen: !get().debugOverlayOpen }),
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
  setStationOverlays: (stationOverlays) => set({ stationOverlays }),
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
      stationOverlays: [],
    }),
}));
