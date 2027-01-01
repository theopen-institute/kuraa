// The causal diagram as Kuraa draws and changes it (0784): its numbers, and its changes to DAGitty's model. The model
// is DAGitty's library, which Kuraa does not carry (GPL): its tests run where this computer has it (downloaded, or
// KURAA_DAGITTY), and are skipped elsewhere.
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { dagittyFile } from '../src/host.js';
import { analyse, freeName, link, linkKey, nameProblem, relink, roleOf, setRole, type DagittyLibrary } from '../src/model.js';
import { bendThrough, boundary, fit, linkShape, nodeSize, roughMeasure, toModel, toScreen } from '../src/scene.js';

describe('the drawing’s numbers', () => {
  it('finds where a line leaves a variable’s outline, on its flat sides and its round ends', () => {
    const n = { x: 100, y: 50, w: 120, h: 34 };
    expect(boundary(n, 0, -1)).toEqual({ x: 100, y: 33 });
    expect(boundary(n, 1, 0)).toEqual({ x: 160, y: 50 });
    // At 45°, through the flat bottom (it runs 43 either side of the centre).
    const flat = boundary(n, 1, 1);
    expect(flat.x).toBeCloseTo(117, 6);
    expect(flat.y).toBeCloseTo(67, 6);
    // Shallower, through the round end: on the circle of radius 17 about (143, 50).
    const p = boundary(n, 4, 1);
    expect(Math.hypot(p.x - 143, p.y - 50)).toBeCloseTo(17, 6);
    expect(p.x).toBeGreaterThan(143);
  });

  it('fits a model into a width, centred, and never spreads two variables further than it is asked', () => {
    const pts = [{ x: 0, y: 0, w: 80 }, { x: 1, y: 0, w: 80 }];
    const { view, height } = fit(pts, 800, { minH: 100, maxH: 400, spread: 200 });
    expect(view.scale).toBe(200);
    const a = toScreen(view, 0, 0);
    const b = toScreen(view, 1, 0);
    expect((a.x + b.x) / 2).toBe(400);
    // High enough for its circles.
    expect(height).toBe(128);
    expect(toModel(view, b.x, b.y)).toEqual({ x: 1, y: 0 });
    // A wide model is made to fit the width, its widest variable inside.
    const wide = fit([{ x: 0, y: 0, w: 100 }, { x: 10, y: 0, w: 100 }, { x: 20, y: 0, w: 100 }], 600, { minH: 100, maxH: 400 });
    expect(toScreen(wide.view, 0, 0).x - 50).toBeGreaterThanOrEqual(0);
    expect(toScreen(wide.view, 20, 0).x + 50).toBeLessThanOrEqual(600);
  });

  it('draws a link from outline to outline, its line stopping under its head', () => {
    const a = { id: 'a', x: 0, y: 0, w: 80, h: 34, role: null };
    const b = { id: 'b', x: 200, y: 0, w: 80, h: 34, role: null };
    const s = linkShape(a, b, null, false, true);
    expect(s.start).toMatchObject({ x: 40, y: 0 });
    expect(s.end).toMatchObject({ x: 160, y: 0, ax: 1, ay: 0 });
    expect(s.d).toBe('M40,0 L152,0');
  });

  it('bends a link so that its middle is where it is dragged, and all but straight, not at all', () => {
    const [a, b] = [{ id: 'a', x: 0, y: 0, w: 80, h: 80, role: null }, { id: 'b', x: 300, y: 0, w: 40, h: 40, role: null }];
    const bend = bendThrough(a, b, { x: 170, y: -60 })!;
    const { mid } = linkShape(a, b, bend, false, true);
    expect(mid.x).toBeCloseTo(170, 0);
    expect(mid.y).toBeCloseTo(-60, 0);
    expect(bendThrough(a, b, { x: 150, y: 4 })).toBeNull();
  });

  it('makes a variable a circle with room for its name and its role’s mark, a long name set on lines', () => {
    expect(nodeSize('x', null, roughMeasure)).toEqual({ d: 40, lines: ['x'], textW: roughMeasure('x') });
    expect(nodeSize('smoking', 'exposure', roughMeasure).d).toBeGreaterThan(nodeSize('smoking', null, roughMeasure).d);
    const long = nodeSize('socioeconomic status at birth', null, roughMeasure);
    expect(long.lines.length).toBeGreaterThan(1);
    expect(long.lines.join(' ')).toBe('socioeconomic status at birth');
    expect(long.d).toBeLessThan(nodeSize('socioeconomicstatusatbirth', null, roughMeasure).d);
    // The circle holds the lines' block: its corners within it.
    expect(Math.hypot(long.textW, long.lines.length * 17)).toBeLessThanOrEqual(long.d);
  });
});

/** DAGitty's library, run as the page runs it, where this computer has it. */
function library(): DagittyLibrary | null {
  const file = dagittyFile();
  if (!file) return null;
  const ctx: Record<string, unknown> = { console, navigator: { userAgent: 'node' } };
  ctx.window = ctx;
  ctx.self = ctx;
  runInNewContext(readFileSync(file, 'utf8'), ctx);
  return ctx as unknown as DagittyLibrary;
}
const lib = library();

describe.skipIf(!lib)('changes to DAGitty’s model', () => {
  const L = lib!;
  const model = () => L.GraphParser.parseDot('dag { Smoking [exposure,pos="0,1"] Cancer [outcome,pos="2,1"] Age [pos="1,0"] Tar [pos="1,1"] Smoking -> Tar -> Cancer Age -> Smoking Age -> Cancer }');

  it('marks a variable as one thing at a time, as DAGitty does', () => {
    const g = model();
    setRole(g, 'Age', 'adjusted');
    expect(roleOf(g, g.getVertex('Age')!)).toBe('adjusted');
    setRole(g, 'Age', 'latent');
    expect(roleOf(g, g.getVertex('Age')!)).toBe('latent');
    expect(g.toString()).toContain('Age [latent');
    setRole(g, 'Age', null);
    expect(roleOf(g, g.getVertex('Age')!)).toBeNull();
  });

  it('refuses a link that would make a cycle, or one there already, and leaves the model as it was', () => {
    const g = model();
    const before = g.toString();
    expect(link(L, g, 'Cancer', 'Smoking')).toMatchObject({ refused: 'cycle' });
    expect(link(L, g, 'Smoking', 'Tar')).toEqual({ refused: 'exists' });
    expect(g.toString()).toBe(before);
    expect(link(L, g, 'Age', 'Tar')).toBeNull();
    expect(g.toString()).toContain('Age -> Tar');
  });

  it('turns a link round, or makes it another kind, unless a cycle would follow', () => {
    const g = model();
    const e = () => g.getEdges().find((x) => x.v1.id === 'Age' && x.v2.id === 'Smoking')!;
    expect(relink(L, g, e(), 'bidirected')).toBeNull();
    expect(g.toString()).toContain('Age <-> Smoking');
    const tar = g.getEdges().find((x) => x.v1.id === 'Tar')!;
    expect(relink(L, g, tar, 'directed', true)).toBeNull();
    expect(g.toString()).toContain('Cancer -> Tar');
    // a -> c turned round, beside a -> b -> c, would close a cycle.
    const h = L.GraphParser.parseDot('dag { a -> b -> c a -> c }');
    const ac = h.getEdges().find((x) => x.v1.id === 'a' && x.v2.id === 'c')!;
    expect(relink(L, h, ac, 'directed', true)).toMatchObject({ refused: 'cycle' });
    expect(h.toString()).toContain('a -> c');
  });

  it('says what to adjust for, which links bias, and what can be tested', () => {
    const g = model();
    const a = analyse(L, g);
    expect(a.adjustment).toEqual([['Age']]);
    expect([...a.biasing].sort()).toEqual([linkKey({ v1: { id: 'Age' }, v2: { id: 'Cancer' }, directed: 1 }), linkKey({ v1: { id: 'Age' }, v2: { id: 'Smoking' }, directed: 1 })].sort());
    expect(a.causal.size).toBe(2);
    expect(a.implications).toContain('Tar ⊥ Age | Smoking');
    setRole(g, 'Age', 'adjusted');
    expect(analyse(L, g).biasing.size).toBe(0);
    // An unmeasured common cause: no adjustment will do.
    const u = L.GraphParser.parseDot('dag { a [exposure] y [outcome] u [latent] u -> a u -> y a -> y }');
    expect(analyse(L, u).adjustment).toBe('impossible');
  });

  it('says what to adjust for to estimate the direct effect, past what lies between', () => {
    // A mediator: the total effect needs nothing, the direct effect the mediator.
    const m = L.GraphParser.parseDot('dag { x [exposure] y [outcome] x -> m -> y x -> y }');
    expect(analyse(L, m)).toMatchObject({ adjustment: [[]], direct: [['m']] });
    // A common cause of the mediator and the outcome, which adjusting for the mediator opens: it too.
    const c = L.GraphParser.parseDot('dag { x [exposure] y [outcome] x -> m -> y x -> y c -> m c -> y }');
    expect(analyse(L, c).direct).toEqual([['m', 'c']]);
    // Not measured: no set will do.
    const u = L.GraphParser.parseDot('dag { x [exposure] y [outcome] c [latent] x -> m -> y x -> y c -> m c -> y }');
    expect(analyse(L, u).direct).toBe('impossible');
    // Nothing between: the direct effect is the total effect.
    expect(analyse(L, L.GraphParser.parseDot('dag { x [exposure] y [outcome] c -> x -> y c -> y }')).direct).toBe('same');
    expect(analyse(L, model()).direct).toEqual([['Tar', 'Age']]);
    expect(analyse(L, L.GraphParser.parseDot('dag { x y x -> m -> y }')).direct).toBe('unset');
  });

  it('names the instruments, and what each is conditional on', () => {
    // The classic instrument: z moves x alone, while u, not measured, confounds x and y.
    const iv = L.GraphParser.parseDot('dag { x [exposure] y [outcome] u [latent] z -> x -> y u -> x u -> y }');
    expect(analyse(L, iv)).toMatchObject({ adjustment: 'impossible', instruments: [{ instrument: 'z', given: [] }] });
    // w opens a path from z to y: z is an instrument given w.
    const cond = L.GraphParser.parseDot('dag { x [exposure] y [outcome] u [latent] z -> x -> y u -> x u -> y w -> z w -> y }');
    expect(analyse(L, cond).instruments).toEqual([{ instrument: 'z', given: ['w'] }]);
    expect(analyse(L, model()).instruments).toEqual([]);
    // Only for one exposure and one outcome.
    expect(analyse(L, L.GraphParser.parseDot('dag { a [exposure] b [exposure] y [outcome] a -> y b -> y }')).instruments).toBe('unset');
  });

  it('names a new variable with a name no other has, and refuses names DAGitty cannot write', () => {
    const g = model();
    expect(freeName(g, 'Age')).toBe('Age 2');
    expect(nameProblem(g, ' ', undefined)).toBe('empty');
    expect(nameProblem(g, 'Tar', undefined)).toBe('taken');
    expect(nameProblem(g, 'Tar', 'Tar')).toBeNull();
    expect(nameProblem(g, 'say "hi"', undefined)).toBe('quote');
    g.addVertex(new L.Graph.Vertex({ id: 'lung function', layout_pos_x: 3, layout_pos_y: 1 }));
    expect(g.toString()).toContain('"lung function" [pos="3.000,1.000"]');
  });
});
