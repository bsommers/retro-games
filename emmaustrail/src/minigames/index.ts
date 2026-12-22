import type { MinigameFactory, MinigameId } from '../core/types.ts';
import { captcha } from './captcha.ts';
import { tokenrain } from './tokenrain.ts';

export const MINIGAMES: Record<MinigameId, MinigameFactory> = { captcha, tokenrain };
