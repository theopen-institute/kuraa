// Codes of words (0171, 0172): what a person reads out or types from one screen
// to another, made of words from BIP39's English list of 2048 (@scure/bip39),
// each 11 bits. Shown with spaces; typed in any case, by spaces, hyphens or
// commas, each word by its first four letters if wished (no two words in the
// list share them). Pairing words (pairing.ts, beside this since 0632) and the
// code a server's sign-in page shows (the server's web.ts) are both such codes.
import { randomInt } from '../base/crypto.js';
import { wordlist } from '@scure/bip39/wordlists/english.js';

/**
 * The words of the code a server's sign-in page shows (0172): 4 (44 bits). A
 * guess there may hit any code waiting, and the server counts tries by address,
 * not by code, so it is not short like pairing's.
 */
export const SIGN_IN_WORDS = 4;

/**
 * The words of a pairing code (0171): a nameplate of two words and two secret words. A nameplate of one word was one of
 * 2048 places to meet, which anyone could watch all of, spending each offer's few tries or answering as a decoy (0702,
 * M16); of two, one of some four million.
 */
export const PAIR_CODE_WORDS = 4;
/** Of those, the nameplate's: where the two meet, no secret. */
export const NAMEPLATE_WORDS = 2;

/**
 * Whether what was typed is words, meant as a pairing code, rather than a line
 * (`kuraa-…:`): read as a code then, which says what is wrong with it if it is
 * not one (a word misspelt, one too few).
 */
export const isPairCode = (typed: string) => /^[a-z]+([\s,.-]+[a-z]+)+[\s,.]*$/i.test(typed.trim()) && !/^kuraa-/i.test(typed.trim());

/** `n` words, each chosen at random. */
export const randomWords = (n: number): string[] => Array.from({ length: n }, () => wordlist[randomInt(wordlist.length)]!);

/** Words as shown. */
export const formatWords = (words: string[]) => words.join(' ');

/** The words typed, as the list has them; null unless there are `n`, each one of the list's. */
export function parseWords(typed: string, n: number): string[] | null {
  const parts = typed.trim().toLowerCase().split(/[\s,.-]+/).filter(Boolean);
  if (parts.length !== n) return null;
  const words: string[] = [];
  for (const p of parts) {
    const w = wordlist.includes(p) ? p : p.length >= 4 ? wordlist.find((x) => x.startsWith(p.slice(0, 4))) : undefined;
    if (!w) return null;
    words.push(w);
  }
  return words;
}
