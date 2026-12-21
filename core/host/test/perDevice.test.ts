// "One at a time for each device, again if asked meanwhile" (1000 R9): one helper for the peers' six.
import { describe, expect, it } from 'vitest';
import { PerDevice } from '../src/peers/perDevice.js';

/** A gate a run waits at until opened. */
function gate() {
  let open!: () => void;
  const shut = new Promise<void>((r) => (open = r));
  return { shut, open };
}

describe('one run at a time for each device, again if asked meanwhile (1000 R9)', () => {
  it('asked three times during a run: runs twice in all, the second with what was asked last; each who asked waits for both', async () => {
    const failed: string[] = [];
    const each = new PerDevice<string>({ failed: (_k, e) => void failed.push(e.message) });
    const ran: string[] = [];
    const first = gate();
    const one = each.run('ada', async () => {
      ran.push('first');
      await first.shut;
    });
    await Promise.resolve();
    const asked = ['second', 'third', 'fourth'].map((n) => each.run('ada', async () => void ran.push(n)));
    let ended = 0;
    for (const p of [one, ...asked]) void p.then(() => ended++);
    await new Promise((r) => setTimeout(r, 10));
    expect(ran).toEqual(['first']);
    expect(ended).toBe(0);
    first.open();
    await Promise.all([one, ...asked]);
    expect(ran).toEqual(['first', 'fourth']);
    expect(failed).toEqual([]);
    expect(each.running('ada')).toBe(false);
  });

  it('each device its own: one does not wait for another', async () => {
    const each = new PerDevice<string>({ failed: () => undefined });
    const held = gate();
    const ran: string[] = [];
    void each.run('ada', () => held.shut);
    await each.run('bo', async () => void ran.push('bo'));
    expect(ran).toEqual(['bo']);
    expect(each.running('ada')).toBe(true);
    held.open();
    await Promise.all(each.all());
    expect(each.running('ada')).toBe(false);
  });

  it('a run that fails is said, and what was asked meanwhile still runs after it', async () => {
    const failed: string[] = [];
    const each = new PerDevice<string>({ failed: (k, e) => void failed.push(`${k}: ${e.message}`) });
    const held = gate();
    let again = 0;
    const one = each.run('ada', async () => {
      await held.shut;
      throw new Error('the link closed');
    });
    await Promise.resolve();
    const two = each.run('ada', async () => void again++);
    held.open();
    await Promise.all([one, two]);
    expect(failed).toEqual(['ada: the link closed']);
    expect(again).toBe(1);
  });

  it('nothing more runs once stopped, nor anything asked after', async () => {
    let stopped = false;
    const each = new PerDevice<string>({ failed: () => undefined, stopped: () => stopped });
    const held = gate();
    let ran = 0;
    const one = each.run('ada', async () => {
      ran++;
      await held.shut;
    });
    await Promise.resolve();
    void each.run('ada', async () => void ran++);
    stopped = true;
    held.open();
    await one;
    expect(ran).toBe(1);
    await each.run('ada', async () => void ran++);
    expect(ran).toBe(1);
    expect(each.running('ada')).toBe(false);
  });
});
