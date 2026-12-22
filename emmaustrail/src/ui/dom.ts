import type { Tone } from '../core/types.ts';

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function button(cls: string, text?: string): HTMLButtonElement {
  const b = el('button', cls, text);
  b.type = 'button';
  return b;
}

/** Set text only when it changed, so in-place updates do not flicker or re-announce. */
export function setText(node: Element, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

export function setTone(node: HTMLElement, tone: Tone | undefined): void {
  node.dataset.tone = tone ?? 'normal';
}

export function pct(value: number, max = 1): string {
  const f = max > 0 ? value / max : 0;
  return `${Math.round(Math.max(0, Math.min(1, Number.isFinite(f) ? f : 0)) * 100)}%`;
}

/** A gear drawn in square pixels (the Unicode one renders as a colour emoji on many systems). */
export function gearIcon(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 11 11');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('shape-rendering', 'crispEdges');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('fill', 'currentColor');
  path.setAttribute('d', 'M4 0h3v2h1V1h2v2H9v1h2v3H9v1h1v2H8V9H7v2H4V9H3v1H1V8h1V7H0V4h2V3H1V1h2v1h1zM4 4v3h3V4z');
  svg.append(path);
  return svg;
}
