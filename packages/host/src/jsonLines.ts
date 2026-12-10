// One JSON value a line (0613, 2D): how an app and the host it starts speak to each other, each way: the desktop's shell
// and its hub (apps/tauri/src/host.ts, on stdin), a phone's app and its worklet (host-bare's phone.ts), the notes app and
// its worklet (host-bare's notes.ts). Bytes come in chunks that end anywhere, in the middle of a character too: they are
// kept until their line ends, and each line decoded whole (M5: a character split between two chunks, decoded a chunk at
// a time, became U+FFFD, and was saved so).
//
// Plain: nothing of Node's, as Bare runs it too.

/** The longest line taken, in bytes: a note's text and what it was, or a platform's answer, are well within it. */
export const LONGEST_LINE = 64 * 1024 * 1024;

export interface LineOptions {
  /** The longest line taken, in bytes (LONGEST_LINE): a longer one is dropped whole, its bytes not kept meanwhile. */
  longest?: number;
  /** A line dropped as too long: how many bytes it had when it was. */
  tooLong?(bytes: number): void;
}

const NEWLINE = 10;

/**
 * What takes chunks as they come (bytes, or text), and gives `line` each line once it has ended, decoded as UTF-8 whole,
 * without its `\n` (nor a `\r` before it).
 */
export function lineReader(line: (text: string) => void, o: LineOptions = {}): (chunk: Uint8Array | string) => void {
  const longest = o.longest ?? LONGEST_LINE;
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let parts: Uint8Array[] = [];
  let size = 0;
  /** Over the longest: the rest of this line let go of as it comes. */
  let dropping = false;
  const whole = (last: Uint8Array): Uint8Array => {
    if (!parts.length) return last;
    const all = new Uint8Array(size + last.length);
    let at = 0;
    for (const p of parts) {
      all.set(p, at);
      at += p.length;
    }
    all.set(last, at);
    return all;
  };
  return (chunk) => {
    const bytes = typeof chunk === 'string' ? encoder.encode(chunk) : chunk;
    let start = 0;
    for (let nl = bytes.indexOf(NEWLINE); nl >= 0; nl = bytes.indexOf(NEWLINE, start)) {
      const end = nl > start && bytes[nl - 1] === 13 ? nl - 1 : nl;
      const last = bytes.subarray(start, end);
      const was = dropping;
      const text = was || size + last.length > longest ? null : decoder.decode(whole(last));
      if (!was && text === null) o.tooLong?.(size + last.length);
      parts = [];
      size = 0;
      dropping = false;
      start = nl + 1;
      if (text !== null) line(text);
    }
    if (start >= bytes.length || dropping) return;
    const rest = bytes.subarray(start);
    if (size + rest.length > longest) {
      o.tooLong?.(size + rest.length);
      parts = [];
      size = 0;
      dropping = true;
      return;
    }
    // A copy: the chunk's memory may be the caller's to use again.
    parts.push(rest.slice());
    size += rest.length;
  };
}

export interface JsonLineOptions extends LineOptions {
  /** A line that is not JSON: its text (cut short to 200 characters). */
  notJson?(text: string): void;
}

/** As `lineReader`, each line parsed as JSON and given `value`; blank lines skipped. */
export function jsonLines(value: (v: unknown) => void, o: JsonLineOptions = {}): (chunk: Uint8Array | string) => void {
  return lineReader((text) => {
    if (!text.trim()) return;
    let v: unknown;
    try {
      v = JSON.parse(text);
    } catch {
      o.notJson?.(text.slice(0, 200));
      return;
    }
    value(v);
  }, o);
}
