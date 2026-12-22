// Entry point: builds the browser services, wires them to the engine and interface, and starts the game.
import { createAudio } from './audio/audio.ts';
import { CONTENT } from './content/index.ts';
import type { KV } from './core/types.ts';
import { createSceneRenderer } from './gfx/scene.ts';
import { SPRITES } from './gfx/sprites.ts';
import { MINIGAMES } from './minigames/index.ts';
import { createEngine } from './sim/engine.ts';
import { createApp } from './ui/app.ts';

/** localStorage that never throws. What it cannot store lives in memory until the page closes. */
function createStorage(): KV {
  // Keys localStorage would not take; `null` marks a removed one.
  const memory = new Map<string, string | null>();
  return {
    get(key) {
      const held = memory.get(key);
      if (held !== undefined) return held;
      try {
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    set(key, value) {
      try {
        window.localStorage.setItem(key, value);
        memory.delete(key);
      } catch {
        memory.set(key, value);
      }
    },
    remove(key) {
      try {
        window.localStorage.removeItem(key);
        memory.delete(key);
      } catch {
        memory.set(key, null);
      }
    },
  };
}

/** Offline support. Every failure is ignored: the game runs without it. */
function registerWorker(query: URLSearchParams): void {
  if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  if (local && query.get('nosw') === '1') return;
  window.addEventListener('load', () => {
    try {
      navigator.serviceWorker?.register('./sw.js').catch(() => {});
    } catch {
      // Service workers are blocked here.
    }
  });
}

function start(): void {
  const query = new URLSearchParams(location.search);
  registerWorker(query);
  if (query.get('auto') === '1') window.__emmausAuto = true;

  const raw = query.get('seed');
  const seed = raw !== null && raw.trim() !== '' && Number.isFinite(Number(raw)) ? Number(raw) : undefined;

  const storage = createStorage();
  createApp(document.getElementById('app')!, {
    engine: createEngine(CONTENT, storage, seed),
    createScene: (canvas) => createSceneRenderer(canvas, SPRITES),
    audio: createAudio(),
    minigames: MINIGAMES,
    sprites: SPRITES,
    storage,
  }).start();
}

try {
  start();
} catch (error) {
  console.error(error);
  const root = document.getElementById('app');
  if (root) {
    const note = document.createElement('p');
    note.setAttribute('role', 'alert');
    note.style.cssText = 'margin:2rem;font:1rem/1.5 monospace;color:#f4f1e6';
    note.textContent = 'The pilgrimage could not start. Reload the page, or try a newer browser.';
    root.replaceChildren(note);
  }
}
