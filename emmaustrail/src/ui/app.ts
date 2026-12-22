// The interface: a thin renderer of whatever View the engine returns.
import type { Action, App, AppDeps, Choice, Line, MinigameHandle, MinigameResult, SceneRenderer, View } from '../core/types.ts';
import { renderCard, renderMeter } from './cards.ts';
import { button, el, gearIcon, setText } from './dom.ts';
import { createHud } from './hud.ts';
import { createSheet, loadSettings, saveSettings } from './settings.ts';
import { Typewriter } from './typewriter.ts';

const DOUBLE_TAP_MS = 300;
const CPS = { slow: 45, fast: 140, instant: 0 } as const;
const THEME_KEYS = ['bg', 'panel', 'ink', 'dim', 'accent', 'good', 'bad', 'border'] as const;

declare global {
  interface Window {
    __emmausAuto?: unknown;
    __emmausApp?: { view: () => View; act: (a: Action) => void };
  }
}

interface Running {
  key: string;
  host: HTMLElement | null;
  handle: MinigameHandle | null;
  timer: number;
  over: boolean;
}

export function createApp(root: HTMLElement, deps: AppDeps): App {
  const settings = loadSettings(deps.storage);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const touch = window.matchMedia('(pointer: coarse)');

  const shell = el('div', 'shell');
  const stage = el('div', 'scene box');
  const canvas = el('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const gear = button('gear');
  gear.append(gearIcon());
  gear.setAttribute('aria-label', 'Settings');
  stage.append(canvas, gear);
  const hud = createHud();
  const panel = el('main', 'panel box');
  const meters = el('div', 'meters');
  const scroll = el('div', 'scroll');
  scroll.setAttribute('aria-live', 'polite');
  const title = el('h1');
  const log = el('div', 'log');
  const cards = el('div', 'cards');
  scroll.append(title, log, cards);
  panel.append(meters, scroll);
  const foot = el('nav', 'foot');
  const form = el('form', 'entry');
  const choices = el('div', 'choices');
  foot.append(form, choices);

  const typer = new Typewriter(scroll, () => deps.audio.sfx('type'));
  let current: View;
  let scene: SceneRenderer;
  let prevScreen: string | null = null;
  let prevLines: string[] = [];
  let cardsKey = '';
  let metersKey = '';
  let inputKey = '';
  let inputValue = '';
  let field: HTMLInputElement | null = null;
  let travelTimer = 0;
  let running: Running | null = null;
  let started = false;
  /** When the screen last changed, so that the second tap of a double tap does not answer the next one. */
  let turnedAt = 0;

  const sheet = createSheet(
    settings,
    () => {
      deps.audio.setMuted(!settings.sound);
      saveSettings(deps.storage, settings);
      if (settings.text === 'instant') typer.finish();
    },
    () => {
      setInert(false);
      gear.focus();
      scheduleTick();
    },
  );
  const setInert = (on: boolean): void => {
    for (const node of [stage, hud.root, panel, foot]) node.inert = on;
    if (running?.host) running.host.inert = on;
  };

  function dispatch(action: Action): void {
    let next: View;
    try {
      next = deps.engine.act(action);
    } catch (error) {
      console.error(error);
      return;
    }
    render(next);
  }

  function press(action: Action): void {
    deps.audio.sfx('select');
    dispatch(action);
  }
  const choose = (id: string): void => press({ t: 'choose', id });

  function scheduleTick(): void {
    clearTimeout(travelTimer);
    const travel = current?.travel;
    if (!travel || document.hidden || sheet.open || running) return;
    const ms = Math.max(30, (travel.dayMs || 1000) / settings.travel);
    travelTimer = window.setTimeout(() => dispatch({ t: 'tick' }), ms);
  }

  // ---- lines ------------------------------------------------------------------------------------------------
  function renderLines(lines: Line[], sameScreen: boolean, instant: boolean): boolean {
    const keys = lines.map((l) => `${l.tone ?? ''}|${l.text}`);
    // The log is a sliding window: keep the longest tail of the old lines that heads the new ones.
    let keep = 0;
    if (sameScreen) {
      for (let k = Math.min(prevLines.length, keys.length); k > 0; k--) {
        if (prevLines.slice(prevLines.length - k).every((v, i) => v === keys[i])) {
          keep = k;
          break;
        }
      }
    }
    const changed = keep !== keys.length || keep !== prevLines.length;
    if (changed) {
      typer.finish();
      for (let drop = prevLines.length - keep; drop > 0; drop--) log.firstChild?.remove();
      if (!sameScreen) log.replaceChildren();
      const cps = instant || reducedMotion.matches ? 0 : CPS[settings.text];
      for (const line of lines.slice(keep)) {
        const p = el('p');
        p.dataset.tone = line.tone ?? 'normal';
        log.append(p);
        typer.add(p, line.text, cps);
      }
    }
    prevLines = keys;
    return changed;
  }

  // ---- choices ----------------------------------------------------------------------------------------------
  const chosen = new WeakMap<HTMLButtonElement, string>();

  function choiceButton(): HTMLButtonElement {
    const b = button('btn choice');
    const text = el('span', 'text');
    text.append(el('span', 'label'), el('span', 'hint'));
    b.append(el('span', 'num'), text, el('span', 'cost'));
    b.addEventListener('click', () => choose(chosen.get(b) ?? ''));
    return b;
  }

  function renderChoices(list: Choice[]): void {
    const old = new Map<string, HTMLButtonElement>();
    for (const b of choices.querySelectorAll('button')) old.set(b.dataset.key ?? '', b);
    list.forEach((c, i) => {
      const key = `choice:${c.id}`;
      const b = old.get(key) ?? choiceButton();
      old.delete(key);
      b.dataset.key = key;
      chosen.set(b, c.id);
      b.disabled = !!c.disabled;
      b.dataset.tone = c.tone ?? '';
      const [num, text, cost] = b.children as unknown as HTMLElement[];
      if (!num || !text || !cost) return;
      setText(num, i < 9 ? String(i + 1) : '');
      const [label, hint] = text.children as unknown as HTMLElement[];
      if (label && hint) {
        setText(label, c.label);
        setText(hint, c.hint ?? '');
        hint.hidden = !c.hint;
      }
      setText(cost, c.cost ?? '');
      cost.hidden = !c.cost;
      if (choices.children[i] !== b) choices.insertBefore(b, choices.children[i] ?? null);
    });
    for (const b of old.values()) b.remove();
    choices.dataset.size = list.length >= 5 ? 'many' : list.length >= 3 ? 'some' : 'few';
    choices.hidden = list.length === 0;
  }

  // ---- text input -------------------------------------------------------------------------------------------
  function renderInput(view: View): void {
    const input = view.input;
    form.hidden = !input;
    if (!input) {
      form.replaceChildren();
      inputKey = '';
      field = null;
      return;
    }
    const key = JSON.stringify([view.screen, input.label, input.placeholder, input.maxLength, input.suggestions]);
    if (key === inputKey && field) {
      // Keep what the player is typing unless the engine changed the value itself.
      if (input.value !== inputValue) field.value = input.value ?? '';
      inputValue = input.value;
      return;
    }
    inputKey = key;
    inputValue = input.value;
    const label = el('label', '', input.label);
    label.htmlFor = 'emmaus-field';
    const box = el('input', 'box');
    box.id = 'emmaus-field';
    box.type = 'text';
    box.autocomplete = 'off';
    box.spellcheck = false;
    box.enterKeyHint = 'done';
    box.placeholder = input.placeholder ?? '';
    if (input.maxLength > 0) box.maxLength = input.maxLength;
    box.value = input.value ?? '';
    field = box;
    const ok = el('button', 'btn ok', 'OK');
    ok.type = 'submit';
    const row = el('div', 'entry-row');
    row.append(box, ok);
    form.replaceChildren(label, row);
    if (input.suggestions?.length) {
      const chips = el('div', 'chips');
      for (const s of input.suggestions) {
        const chip = button('btn chip', s);
        chip.addEventListener('click', () => {
          deps.audio.sfx('select');
          box.value = input.maxLength > 0 ? s.slice(0, input.maxLength) : s;
          if (!touch.matches) box.focus();
        });
        chips.append(chip);
      }
      form.append(chips);
    }
  }
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (field) press({ t: 'input', value: field.value });
  });

  // ---- minigames --------------------------------------------------------------------------------------------
  function stopMinigame(): void {
    const run = running;
    if (!run) return;
    running = null;
    run.over = true;
    clearTimeout(run.timer);
    try {
      run.handle?.destroy();
    } catch (error) {
      console.error(error);
    }
    run.host?.remove();
    shell.classList.remove('playing');
  }

  function renderMinigame(view: View): void {
    const request = view.minigame;
    if (!request) {
      stopMinigame();
      return;
    }
    const key = `${view.screen}:${request.game}:${request.seed}`;
    if (running?.key === key) return;
    stopMinigame();
    const run: Running = { key, host: null, handle: null, timer: 0, over: false };
    running = run;
    const done = (result: MinigameResult): void => {
      if (run.over) return;
      run.over = true;
      // Deferred: a game may finish inside its own factory, before there is a handle to destroy.
      queueMicrotask(() => {
        if (running !== run) return;
        stopMinigame();
        dispatch({ t: 'minigame', result });
      });
    };
    const skip = (): void => {
      run.timer = window.setTimeout(() => done({ score: 0.8, success: true }), 50);
    };
    if (window.__emmausAuto) {
      skip();
      return;
    }
    const host = el('div', 'mg-host box');
    run.host = host;
    shell.classList.add('playing');
    shell.append(host);
    typer.finish();
    try {
      run.handle = deps.minigames[request.game]({
        host, request, theme: view.theme, audio: deps.audio, sprites: deps.sprites, done,
      });
    } catch (error) {
      console.error(error);
      skip();
    }
  }

  // ---- render -----------------------------------------------------------------------------------------------
  function render(view: View): void {
    current = view;
    const sameScreen = view.screen === prevScreen;
    const focused = document.activeElement;
    const focusKey = focused instanceof HTMLElement && shell.contains(focused) ? focused.dataset.key : undefined;

    for (const k of THEME_KEYS) if (view.theme?.[k]) root.style.setProperty(`--${k}`, view.theme[k]);
    root.dataset.screen = view.screen;
    root.dataset.era = view.scene.era;

    hud.update(view.hud);
    scene.setScene(view.scene);

    title.hidden = !view.title;
    setText(title, view.title ?? '');

    const nextMeters = JSON.stringify(view.meters ?? []);
    if (nextMeters !== metersKey) {
      metersKey = nextMeters;
      meters.replaceChildren(...(view.meters ?? []).map(renderMeter));
    }
    meters.hidden = !view.meters?.length;

    const nextCards = JSON.stringify(view.cards ?? []);
    if (nextCards !== cardsKey || !sameScreen) {
      cardsKey = nextCards;
      cards.replaceChildren(...(view.cards ?? []).map((c) => renderCard(c, choose)));
    }
    cards.hidden = !view.cards?.length;

    renderInput(view);
    let list = view.choices ?? [];
    if (!list.length && !view.input && !view.minigame && !view.travel) {
      list = [{ id: 'continue', label: 'Continue', tone: 'primary' }];
    }
    renderChoices(list);
    shell.dataset.layout = view.cards?.length ? 'cards' : view.input ? 'input' : 'text';

    if (!sameScreen) {
      turnedAt = performance.now();
      scroll.scrollTop = 0;
      choices.scrollTop = 0;
    }
    const newLines = renderLines(view.lines ?? [], sameScreen, !!view.travel);
    // With instant text, follow the newest line now. Card screens start at the top.
    if (newLines && !typer.busy && (sameScreen || !view.cards?.length)) {
      const last = log.lastElementChild;
      if (last) {
        const over = last.getBoundingClientRect().bottom - scroll.getBoundingClientRect().bottom;
        if (over > 0) scroll.scrollTop += over + 6;
      }
    }
    prevScreen = view.screen;

    renderMinigame(view);

    for (const id of view.sfx ?? []) deps.audio.sfx(id);
    if (view.music !== undefined) deps.audio.music(view.music);
    deps.audio.setEra(view.scene.era);

    if (!touch.matches && !sheet.open && !running) restoreFocus(sameScreen, focusKey);
    scheduleTick();
  }

  function restoreFocus(sameScreen: boolean, focusKey: string | undefined): void {
    const active = document.activeElement;
    if (sameScreen) {
      if (active && active !== document.body && shell.contains(active) && !(active as HTMLButtonElement).disabled) return;
      const again = focusables().find((n) => n.dataset.key === focusKey);
      if (again) {
        again.focus({ preventScroll: true });
        return;
      }
    }
    const first =
      choices.querySelector<HTMLElement>('button:not(:disabled)') ??
      field ??
      cards.querySelector<HTMLElement>('button:not(:disabled)');
    first?.focus({ preventScroll: true });
  }

  function focusables(): HTMLElement[] {
    return [...shell.querySelectorAll<HTMLElement>('.cards button:not(:disabled), .entry input, .choices button:not(:disabled)')];
  }

  // ---- input devices ----------------------------------------------------------------------------------------
  function onKey(e: KeyboardEvent): void {
    deps.audio.unlock();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (sheet.open) {
      if (e.key === 'Escape') sheet.hide();
      return;
    }
    if (running) return;
    const typing = e.target instanceof HTMLInputElement;
    if (typer.busy) {
      typer.finish();
      // The key that skips the typing must not also pick a choice.
      if (!typing && (e.key === 'Enter' || e.key === ' ' || /^[1-9]$/.test(e.key))) {
        e.preventDefault();
        return;
      }
    }
    if (/^[1-9]$/.test(e.key)) {
      if (typing || e.repeat) return;
      const b = choices.querySelectorAll('button')[Number(e.key) - 1];
      if (b && !b.disabled) {
        e.preventDefault();
        b.click();
      }
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const list = focusables();
      if (!list.length) return;
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      const at = list.indexOf(document.activeElement as HTMLElement);
      const to = at < 0 ? (step > 0 ? 0 : list.length - 1) : (at + step + list.length) % list.length;
      list[to]?.focus();
    } else if (e.key === 'Enter' && e.repeat) {
      e.preventDefault();
    }
  }

  return {
    start() {
      if (started) return;
      started = true;
      shell.append(stage, hud.root, panel, foot, sheet.root);
      root.replaceChildren(shell);
      deps.audio.setMuted(!settings.sound);
      scene = deps.createScene(canvas);

      gear.addEventListener('click', () => {
        deps.audio.sfx('select');
        typer.finish();
        clearTimeout(travelTimer);
        setInert(true);
        sheet.show();
      });
      window.addEventListener('keydown', onKey, true);
      window.addEventListener('pointerdown', () => {
        deps.audio.unlock();
        typer.finish();
      }, true);
      // A finger going down is not yet a gesture that may start audio (iPhone); lifting it is.
      for (const type of ['touchend', 'click']) window.addEventListener(type, () => deps.audio.unlock(), true);
      // Keyboard and scripted clicks have no click count, and are never held back.
      shell.addEventListener('click', (e) => {
        const onChoice = e.target instanceof Element && e.target.closest('.choice, .card');
        if (onChoice && e.detail > 0 && performance.now() - turnedAt < DOUBLE_TAP_MS) e.stopPropagation();
      }, true);
      document.addEventListener('visibilitychange', scheduleTick);

      render(deps.engine.view());
      new ResizeObserver(() => scene.resize()).observe(stage);
      scene.resize();
      scene.start();
      window.__emmausApp = { view: () => current, act: (a) => press(a) };
    },
  };
}
