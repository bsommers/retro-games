// Everything the player reads passes through here: pilgrim names, era words, currency.
import type { EraDef, LexKey } from '../core/types.ts';

export interface Vars { name: string; other: string; leader: string; n: number; place: string }

export function capital(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

export function money(era: EraDef, amount: number): string {
  const n = Math.round(amount);
  const digits = String(Math.abs(n));
  const body = era.currency.markAfter ? digits + era.currency.mark : era.currency.mark + digits;
  return n < 0 ? `-${body}` : body;
}

export function credits(amount: number): string {
  return `${Math.round(amount)}k`;
}

export function signed(n: number, show: (n: number) => string = String): string {
  return n < 0 ? show(n) : `+${show(n)}`;
}

/**
 * Swap {vars}, [lexicon] and $money in one pass, so that inserted text (a player's own words) is never read again.
 * An article before a lexicon word is corrected: "a [message]" is "an email" in one era and "a telegram" in another.
 */
export function fmt(era: EraDef, text: string, vars: Vars): string {
  return text.replace(
    /\{n\} pilgrims|\{(\w+)\}|(?:\b([Aa])n? )?\[(\w+)\]|\$(\d+)/g,
    (whole: string, name?: string, article?: string, key?: string, amount?: string) => {
      if (amount !== undefined) return money(era, Number(amount));
      if (key !== undefined) {
        const low = key.toLowerCase();
        const word = era.lexicon[low as LexKey];
        if (word === undefined) return low;
        const out = key === low ? word : capital(word);
        return article ? `${article}${/^[aeiou]/i.test(word) ? 'n' : ''} ${out}` : out;
      }
      if (name === undefined) return `${vars.n} ${vars.n === 1 ? 'pilgrim' : 'pilgrims'}`;
      const value = (vars as unknown as Record<string, string | number | undefined>)[name];
      return value === undefined ? '' : String(value);
    },
  );
}

/** Clean text typed by the player: no markup or template characters, no control characters, bounded length. */
export function clean(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  const plain = value.replace(/[<>{}[\]]/g, '').replace(/[\p{Cc}\p{Cf}\p{Cs}\s]+/gu, ' ').trim();
  return [...plain].slice(0, maxLength).join('').trim();
}
