import type { Card, Meter } from '../core/types.ts';
import { button, el, pct, setTone } from './dom.ts';

export function renderCard(card: Card, choose: (id: string) => void): HTMLElement {
  const id = card.id;
  const node = id !== undefined ? button('card box') : el('div', 'card box');
  if (id !== undefined && node instanceof HTMLButtonElement) {
    node.dataset.key = `card:${id}`;
    node.disabled = !!card.disabled;
    node.addEventListener('click', () => choose(id));
  }
  if (card.disabled) node.classList.add('off');

  const head = el('span', 'card-head');
  head.append(el('span', 'card-title', card.title));
  if (card.badge) {
    const badge = el('span', 'badge', card.badge);
    setTone(badge, card.badgeTone);
    head.append(badge);
  }
  node.append(head);

  const meta = el('span', 'card-meta');
  if (card.stars !== undefined) {
    const n = Math.max(0, Math.min(5, Math.round(card.stars)));
    const stars = el('span', 'stars');
    stars.setAttribute('role', 'img');
    stars.setAttribute('aria-label', `${n} of 5 stars`);
    stars.append(el('span', '', '★'.repeat(n)), el('span', 'faint', '★'.repeat(5 - n)));
    meta.append(stars);
  }
  if (card.subtitle) meta.append(el('span', 'card-sub', card.subtitle));
  if (meta.hasChildNodes()) node.append(meta);
  if (card.body) node.append(el('span', 'card-body', card.body));
  if (card.stats?.length) {
    const row = el('span', 'card-stats');
    for (const s of card.stats) {
      const item = el('span', 'stat');
      const value = el('b', '', s.value);
      setTone(value, s.tone);
      item.append(el('i', '', s.label), value);
      row.append(item);
    }
    node.append(row);
  }
  if (card.bar) {
    const track = el('span', 'track');
    const fill = el('span', 'fill');
    fill.style.width = pct(card.bar.value);
    setTone(fill, card.bar.tone);
    track.append(fill);
    node.append(track);
  }
  return node;
}

export function renderMeter(meter: Meter): HTMLElement {
  const node = el('div', 'meter');
  const track = el('span', 'track');
  const fill = el('span', 'fill');
  fill.style.width = pct(meter.value, meter.max);
  setTone(fill, meter.tone);
  track.append(fill);
  node.setAttribute('role', 'meter');
  node.setAttribute('aria-label', meter.label);
  node.setAttribute('aria-valuemin', '0');
  node.setAttribute('aria-valuemax', String(meter.max));
  node.setAttribute('aria-valuenow', String(meter.value));
  node.append(el('span', 'meter-label', meter.label), track, el('span', 'meter-num', `${Math.round(meter.value)}/${meter.max}`));
  return node;
}
