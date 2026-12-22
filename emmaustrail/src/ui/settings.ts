// Player preferences and the sheet that edits them.
import type { KV } from '../core/types.ts';
import { button, el } from './dom.ts';

export interface Settings {
  sound: boolean;
  text: 'slow' | 'fast' | 'instant';
  travel: 1 | 2 | 4;
}

const KEY = 'emmaus.ui';

export function loadSettings(storage: KV): Settings {
  const out: Settings = { sound: true, text: 'fast', travel: 1 };
  try {
    const raw = JSON.parse(storage.get(KEY) ?? '{}') as Partial<Settings> | null;
    if (typeof raw?.sound === 'boolean') out.sound = raw.sound;
    if (raw?.text === 'slow' || raw?.text === 'fast' || raw?.text === 'instant') out.text = raw.text;
    if (raw?.travel === 1 || raw?.travel === 2 || raw?.travel === 4) out.travel = raw.travel;
  } catch {
    // Corrupt or unavailable storage: keep the defaults.
  }
  return out;
}

export function saveSettings(storage: KV, settings: Settings): void {
  try {
    storage.set(KEY, JSON.stringify(settings));
  } catch {
    // Private browsing and full quotas only cost the preference.
  }
}

export interface Sheet {
  root: HTMLElement;
  readonly open: boolean;
  show(): void;
  hide(): void;
}

export function createSheet(settings: Settings, changed: () => void, closed: () => void): Sheet {
  const root = el('div', 'sheet-back');
  root.hidden = true;
  const sheet = el('div', 'sheet box');
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  sheet.setAttribute('aria-label', 'Settings');
  sheet.append(el('h2', '', 'Settings'));

  const row = <T>(label: string, options: [string, T][], get: () => T, set: (v: T) => void): void => {
    const line = el('div', 'sheet-row');
    line.setAttribute('role', 'group');
    line.setAttribute('aria-label', label);
    line.append(el('span', '', label));
    const group = el('span', 'seg');
    const paint = (): void => {
      options.forEach(([, v], i) => group.children[i]?.setAttribute('aria-pressed', String(v === get())));
    };
    for (const [name, value] of options) {
      const b = button('btn', name);
      b.addEventListener('click', () => {
        set(value);
        paint();
        changed();
      });
      group.append(b);
    }
    paint();
    line.append(group);
    sheet.append(line);
  };
  row<boolean>('Sound', [['On', true], ['Off', false]], () => settings.sound, (v) => (settings.sound = v));
  row<Settings['text']>('Text', [['Slow', 'slow'], ['Fast', 'fast'], ['Instant', 'instant']], () => settings.text, (v) => (settings.text = v));
  row<Settings['travel']>('Travel', [['1x', 1], ['2x', 2], ['4x', 4]], () => settings.travel, (v) => (settings.travel = v));

  const close = button('btn close', 'Close');
  sheet.append(close);
  root.append(sheet);

  const api: Sheet = {
    root,
    get open() {
      return !root.hidden;
    },
    show() {
      root.hidden = false;
      close.focus();
    },
    hide() {
      if (root.hidden) return;
      root.hidden = true;
      closed();
    },
  };
  close.addEventListener('click', () => api.hide());
  root.addEventListener('click', (e) => {
    if (e.target === root) api.hide();
  });
  return api;
}
