import type { Difficulty, Direction, GameMode, SideId, SimSnapshot } from './types.js';

export type ClientMsg =
  | { type: 'join_room'; roomId: string; sessionToken?: string; name?: string; mode?: GameMode; difficulty?: Difficulty; noFailMode?: boolean; lightSabotage?: boolean; tutorialCoop?: boolean }
  | { type: 'set_mode'; mode: GameMode; difficulty: Difficulty; noFailMode?: boolean; lightSabotage?: boolean; tutorialCoop?: boolean }
  | { type: 'set_options'; noFailMode?: boolean; lightSabotage?: boolean }
  | { type: 'set_skin'; skin: string }
  | { type: 'start_day' }
  | { type: 'finish_early' }
  | { type: 'tutorial_skip_step' }
  | { type: 'tutorial_reset_step' }
  | { type: 'tutorial_skip_all'; nextMode?: GameMode; nextDifficulty?: Difficulty }
  | { type: 'input'; mx: number; my: number; interactPressed?: boolean; interactHeld?: boolean; throwPressed?: boolean; dashPressed?: boolean }
  | { type: 'swap_solo' }
  | { type: 'proceed_summary' }
  | { type: 'pick_card'; cardId: string }
  | { type: 'continue_endless' }
  | { type: 'night_reroll'; side: SideId }
  | { type: 'night_buy'; side: SideId; offerId: string; x: number; y: number; dir: Direction }
  | { type: 'night_move'; side: SideId; fromX: number; fromY: number; toX: number; toY: number }
  | { type: 'night_rotate'; side: SideId; x: number; y: number }
  | { type: 'night_sell'; side: SideId; x: number; y: number }
  | { type: 'night_ready'; side: SideId }
  | { type: 'rematch' }
  | { type: 'ping' };

export type ServerMsg =
  | {
      type: 'joined';
      roomId: string;
      sessionToken: string;
      chefIndex: number;
      side: SideId;
      snapshot: SimSnapshot;
    }
  | { type: 'snapshot'; snapshot: SimSnapshot }
  | { type: 'error'; message: string }
  | { type: 'pong'; ts: number };
