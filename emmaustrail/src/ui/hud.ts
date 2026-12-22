// The status strip: two short rows, plus a third row of lesser items that a tap expands.
import type { Hud } from '../core/types.ts';
import { button, el, pct, setText } from './dom.ts';

export interface HudView {
  root: HTMLElement;
  update(hud: Hud | undefined): void;
}

export function createHud(): HudView {
  const root = el('section', 'hud box');
  root.setAttribute('aria-label', 'Status');
  root.hidden = true;

  const stat = (cls: string, label: string): { box: HTMLElement; value: HTMLElement } => {
    const box = el('span', `stat ${cls}`);
    const value = el('b');
    if (label) box.append(el('i', '', label));
    box.append(value);
    return { box, value };
  };
  const bar = (label: string, cls: string): { box: HTMLElement; fill: HTMLElement } => {
    const box = el('span', `gauge ${cls}`);
    const track = el('span', 'track');
    const fill = el('span', 'fill');
    track.append(fill);
    box.append(el('i', '', label), track);
    return { box, fill };
  };

  const day = stat('day', '');
  const left = el('em');
  day.box.append(left);
  const next = stat('next', '');
  const credits = stat('credits', 'tok');
  const budget = stat('budget', '');
  const morale = bar('mor', 'morale');
  const fatigue = bar('tired', 'fatigue');
  const pips = el('span', 'pips');
  pips.setAttribute('role', 'img');
  const more = button('more');
  more.setAttribute('aria-label', 'More status');
  more.setAttribute('aria-expanded', 'false');

  const points = stat('points', 'pts');
  const patches = stat('patches', 'patch');
  const spares = stat('spares', 'spare');
  const weather = stat('weather', 'sky');
  const pace = stat('pace', 'pace');
  const effort = stat('effort', 'effort');
  const total = stat('total', 'trail');

  const top = el('div', 'hud-row');
  top.append(day.box, next.box, credits.box, budget.box);
  const mid = el('div', 'hud-row');
  mid.append(morale.box, fatigue.box, pips, more);
  const extra = el('div', 'hud-row hud-extra');
  extra.append(points.box, patches.box, spares.box, weather.box, pace.box, effort.box, total.box);
  root.append(top, mid, extra);

  root.addEventListener('click', () => {
    const open = root.classList.toggle('open');
    more.setAttribute('aria-expanded', String(open));
  });

  return {
    root,
    update(hud) {
      root.hidden = !hud;
      if (!hud) return;
      const late = hud.daysLeft < 0;
      setText(day.value, `Day ${hud.day}`);
      setText(left, late ? `${-hud.daysLeft} days late` : `${hud.daysLeft} left`);
      left.classList.toggle('warn', hud.daysLeft <= 5);
      setText(next.value, `${Math.round(hud.nextMiles ?? 0)}mi ${hud.nextName ?? ''}`);
      setText(credits.value, hud.credits ?? '');
      credits.box.classList.toggle('low', !!hud.creditsLow);
      setText(budget.value, hud.budget ?? '');
      morale.fill.style.width = pct(hud.morale, 100);
      morale.fill.classList.toggle('warn', hud.morale < 30);
      morale.box.title = `Morale ${Math.round(hud.morale)}`;
      fatigue.fill.style.width = pct(hud.fatigue, 100);
      fatigue.fill.classList.toggle('warn', hud.fatigue > 70);
      fatigue.box.title = `Fatigue ${Math.round(hud.fatigue)}`;

      const party = hud.party ?? [];
      while (pips.children.length > party.length) pips.lastChild?.remove();
      while (pips.children.length < party.length) {
        const pip = el('span', 'pip');
        pip.append(el('span', 'fill'));
        pips.append(pip);
      }
      party.forEach((p, i) => {
        const pip = pips.children[i] as HTMLElement;
        pip.classList.toggle('dead', !p.alive);
        pip.classList.toggle('ill', p.alive && p.ill);
        (pip.firstChild as HTMLElement).style.height = p.alive ? pct(p.coherence, 100) : '0%';
        pip.title = `${p.name}: ${p.alive ? `${Math.round(p.coherence)}${p.ill ? ', ill' : ''}` : 'dead'}`;
      });
      pips.setAttribute('aria-label', party.map((_, i) => (pips.children[i] as HTMLElement).title).join('; '));

      setText(points.value, hud.points ?? '');
      setText(patches.value, String(hud.patches ?? 0));
      setText(spares.value, String(hud.spares ?? 0));
      setText(weather.value, hud.weather ?? '');
      setText(pace.value, hud.pace ?? '');
      setText(effort.value, hud.effort ?? '');
      setText(total.value, `${Math.round(hud.mile ?? 0)}/${Math.round(hud.totalMiles ?? 0)}mi`);
    },
  };
}
