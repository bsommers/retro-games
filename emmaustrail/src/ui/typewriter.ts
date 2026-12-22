// Reveals new lines character by character. The not-yet-typed remainder stays in the layout (transparent), so
// nothing jumps and screen readers get the whole sentence.
import { el } from './dom.ts';

interface Job { node: HTMLElement; text: string }

export class Typewriter {
  private jobs: Job[] = [];
  private shown: Text | null = null;
  private rest: Text | null = null;
  private at = 0;
  private last = 0;
  private frame = 0;
  private readonly box: HTMLElement;

  private readonly tick: () => void;

  /** `box` is the scrolling container that follows the text being typed; `tick` sounds as it types. */
  constructor(box: HTMLElement, tick: () => void = () => {}) {
    this.box = box;
    this.tick = tick;
  }

  get busy(): boolean {
    return this.jobs.length > 0;
  }

  /** `cps` = characters per second; 0 shows the text at once. */
  add(node: HTMLElement, text: string, cps: number): void {
    if (cps <= 0 || !text) {
      node.textContent = text;
      return;
    }
    node.replaceChildren(el('span'), el('span', 'untyped', text));
    this.jobs.push({ node, text });
    this.box.setAttribute('aria-busy', 'true');
    if (this.jobs.length === 1) this.begin(cps);
  }

  finish(): void {
    if (!this.busy) return;
    cancelAnimationFrame(this.frame);
    for (const job of this.jobs) job.node.textContent = job.text;
    const last = this.jobs[this.jobs.length - 1];
    this.jobs = [];
    this.box.removeAttribute('aria-busy');
    if (last) this.follow(last.node);
  }

  private begin(cps: number): void {
    const job = this.jobs[0];
    if (!job) {
      this.box.removeAttribute('aria-busy');
      return;
    }
    const [a, b] = job.node.children;
    this.shown = document.createTextNode('');
    this.rest = document.createTextNode(job.text);
    a?.replaceChildren(this.shown);
    b?.replaceChildren(this.rest);
    this.at = 0;
    this.last = performance.now();
    const step = (now: number): void => {
      const n = Math.floor(((now - this.last) / 1000) * cps);
      if (n > 0) {
        this.last = now;
        this.at = Math.min(job.text.length, this.at + n);
        if (this.shown) this.shown.data = job.text.slice(0, this.at);
        if (this.rest) this.rest.data = job.text.slice(this.at);
        if (a instanceof HTMLElement) this.follow(a);
        this.tick();
      }
      if (this.at >= job.text.length) {
        job.node.textContent = job.text;
        this.jobs.shift();
        this.begin(cps);
      } else {
        this.frame = requestAnimationFrame(step);
      }
    };
    this.frame = requestAnimationFrame(step);
  }

  /** Scroll down just far enough to show the bottom of `node`; never scrolls back up. */
  private follow(node: HTMLElement): void {
    const over = node.getBoundingClientRect().bottom - this.box.getBoundingClientRect().bottom;
    if (over > 0) this.box.scrollTop += over + 6;
  }
}
