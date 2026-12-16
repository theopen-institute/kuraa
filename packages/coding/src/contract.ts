// Coding's contract (0146; 0570 step 2): what other components may rely on. Its page part offers the workspace's codebook
// as a service in the page (`PagePart.services`): a feature that says it uses it (`uses: { "coding.codebook": "1.0" }`)
// has it, while Coding is in use, from `ctx.service(CODEBOOK_SERVICE)`. And it gives a point, `coding.scopes`, where a
// component says, for a document, under which code its codes are kept (a Khaani project's, 0570): the code box then
// offers only the codes under it, and makes a new code there. And `coding.links`, where a component says that a link in
// a document stands for a code (a Khaani concept map's, 0589): Coding marks it, to be made a code where it is, as a #tag
// written in the text is (0584). No framework and no state of Coding's.
import { contributionPoint, servicePoint } from '@kuraa-writer/feature-kit';

/** A code, as the service gives it: one in use (not deleted, not merged into another). */
export interface CodebookCode {
  id: string;
  label: string;
  /** The code it is under, if any. */
  broader?: string;
  definition?: string;
  color?: string;
  /** Its synonyms: the names of the codes merged into it (0609), by which a tag or a name typed finds it. @since coding.codebook 1.2 */
  synonyms?: string[];
  /** The codes merged into it, each by its id and name: each may be separated from it again (`separate`). @since coding.codebook 1.3 */
  merged?: { id: string; label: string }[];
}

/** `coding.codebook` 1.x: the workspace's codebook, as the page has it, kept up to date. @since coding.codebook 1.0 */
export interface CodebookService {
  /** Its codes in use, in the codebook's order; [] until it is read (`ready`). */
  codes(): CodebookCode[];
  /** Once it has been read. */
  ready(): Promise<void>;
  /** The code in use an id names now: itself, or the one it was merged into; null for none (deleted, never one). */
  resolve(id: string): CodebookCode | null;
  /** Be told when the codebook changes. Returns how to stop. */
  onChange(fn: () => void): () => void;
  /** How many passages (and points, and documents) are coded with each code, by its id, everyone's. */
  counts(): Promise<Record<string, number>>;
  /** A code made, by its name, under another (`broader`) if given: its id, or null where it was not made (said why). */
  add(label: string, o?: { broader?: string }): Promise<string | null>;
  /** Everything coded with a code (and those under it) shown in the Retrieve panel. */
  retrieve(id: string): void;
  /**
   * Every document coded, with everyone's codings this device holds: each one's code (a merged code's as what replaces
   * it; a deleted code's left out), where its passage is in the document's text (null: a point, or not found), and
   * whether it codes the document as a whole. In the order of their paths. @since coding.codebook 1.1
   */
  coded(): Promise<CodedDocument[]>;
  /**
   * A code changed (0609: the codes' page): its name, and what it is under (null: the codebook's top). Whether it was
   * changed (said why where not). @since coding.codebook 1.2
   */
  change(id: string, o: { label?: string; broader?: string | null }): Promise<boolean>;
  /**
   * A code merged into another (0609): its codings, everyone's, count as the other's, its name the other's synonym, the
   * codes under it moved under the other. Whether it was merged (said why where not). @since coding.codebook 1.2
   */
  merge(id: string, into: string): Promise<boolean>;
  /** Every passage (and point, and document) coded with a code itself, not those under it: as Retrieve lists them. @since coding.codebook 1.2 */
  passages(id: string): Promise<CodedPassage[]>;
  /**
   * Codings of yours given another code (0609: a code split), in documents not open here (those open keep them in their
   * rooms as they are edited: `open`, to recode there). @since coding.codebook 1.2
   */
  recode(items: { path: string; id: string }[], into: string): Promise<{ recoded: number; open: string[] }>;
  /**
   * A code merged into another made a code of its own again (0841): nothing it coded was rewritten, so its codings,
   * everyone's, are its own again. Put under `broader` where given (null: the codebook's top), else under what it was
   * under, where that is still a code. The codes once under it stay where the merge put them. Whether it was separated
   * (said why where not). @since coding.codebook 1.3
   */
  separate(id: string, o?: { broader?: string | null }): Promise<boolean>;
  /**
   * A code deleted (0841): kept in the codebook, marked deleted, so the codings that name it (everyone's own, never
   * rewritten) still say what they were; the codes under it move up. Whether it was (said why where not). @since coding.codebook 1.3
   */
  remove(id: string): Promise<boolean>;
  /** A code deleted brought back, as `separate` places it. Whether it was (said why where not). @since coding.codebook 1.3 */
  restore(id: string, o?: { broader?: string | null }): Promise<boolean>;
}

/** A coding, as `CodebookService.passages` gives it. @since coding.codebook 1.2 */
export interface CodedPassage {
  path: string;
  /** The coding's id, in its maker's file. */
  id: string;
  /** Its maker's name. */
  by: string;
  /** The passage's words; null for a document coded as a whole, or a point. */
  quote: string | null;
  /** Where it is in the document's text (null: a point, the whole, or not found). */
  at: { from: number; to: number } | null;
  whole: boolean;
  /** Yours: one you may give another code. */
  mine: boolean;
}

/** A document coded, as `CodebookService.coded` gives it. @since coding.codebook 1.1 */
export interface CodedDocument {
  path: string;
  codings: { code: string; at: { from: number; to: number } | null; whole: boolean }[];
}

/** `coding.codebook` 1.x, a service point: the workspace's codebook, as a feature asks for it (`ctx.service(CODEBOOK_SERVICE)`). */
export const CODEBOOK_SERVICE = servicePoint<CodebookService>('coding.codebook', 1);

/** `coding.scopes` 1.x: where a document's codes are kept. @since coding.scopes 1.0 */
export interface CodeScope {
  /**
   * The code a document's codes are kept under (its path), or null to say nothing of it: the code box then offers the
   * codes under that one alone (not it), and a code made there is made under it. The first component to name one is
   * followed.
   */
  within(path: string): string | null;
}

/** `coding.scopes` 1.x, a contribution point: `contribute(CODE_SCOPES, { within })`. */
export const CODE_SCOPES = contributionPoint<CodeScope>('coding.scopes', 1);

/** What a link in a document stands for, as `CodeLinks.linked` says: a code, by name, perhaps one there already. @since coding.links 1.0 */
export interface CodeLink {
  /** The name the code box opens with (a concept map's title): the code of that name is offered first, or made. */
  label: string;
  /** The code it is already, where it says one (a concept map's `code:`): its id, its name then offered first instead. */
  code?: string | null;
  /** Told once a code is given for the link (made, perhaps, first): its id. A concept map naming none is made to name it. */
  given?(code: string): void;
}

/** `coding.links` 1.x: links in a document that stand for codes (0589). @since coding.links 1.0 */
export interface CodeLinks {
  /**
   * What a link in a document (its path) stands for, by its address as written (`doc:k7f3q2`), or null to say nothing
   * of it. Asked as the text is drawn, so answered from what is known now; `onChange` says when that is more.
   */
  linked(path: string, href: string): CodeLink | null;
  /** Be told when what it says may have changed: the text is drawn again. Returns how to stop. */
  onChange?(fn: () => void): () => void;
}

/** `coding.links` 1.x, a contribution point: `contribute(CODE_LINKS, { linked, onChange })`. */
export const CODE_LINKS = contributionPoint<CodeLinks>('coding.links', 1);

/** The codes under a code, all through (not it), in the order given; [] where it is not among them. */
export function codesUnder<C extends { id: string; broader?: string }>(codes: readonly C[], root: string): C[] {
  const byId = new Map(codes.map((c) => [c.id, c]));
  const under = (c: C): boolean => {
    const seen = new Set<string>([c.id]);
    for (let up = c.broader ? byId.get(c.broader) : undefined; up; up = up.broader ? byId.get(up.broader) : undefined) {
      if (up.id === root) return true;
      if (seen.has(up.id)) return false;
      seen.add(up.id);
    }
    return false;
  };
  return codes.filter((c) => c.id !== root && under(c));
}
