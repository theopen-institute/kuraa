// What this format uses of foliate-js (0460), which is plain JavaScript with no types of its own.
declare module 'foliate-js/epub.js' {
  export class EPUB {
    constructor(loader: {
      loadText(name: string): Promise<string> | null;
      loadBlob(name: string, type?: string): Promise<Blob> | null;
      getSize(name: string): number;
      sha1?: (text: string) => Promise<Uint8Array>;
    });
    /** The book, its package and contents read (the view's `Book`). */
    init(): Promise<unknown>;
  }
}

declare module 'foliate-js/vendor/zip.js' {
  export function configure(o: { useWebWorkers?: boolean }): void;
  export class BlobReader {
    constructor(blob: Blob);
  }
  export class TextWriter {}
  export class BlobWriter {
    constructor(type?: string);
  }
  export class ZipReader {
    constructor(reader: BlobReader);
    getEntries(): Promise<{ filename: string; uncompressedSize: number; getData(writer: unknown): Promise<unknown> }[]>;
    close(): Promise<void>;
  }
}

declare module 'foliate-js/view.js' {
  /** The `<foliate-view>` element, defined as the module is loaded. */
  export class View extends HTMLElement {
    book: unknown;
    isFixedLayout: boolean;
    renderer: HTMLElement & { setStyles?(css: string | [string, string]): void };
    open(book: unknown): Promise<void>;
    close(): void;
    init(o: { lastLocation?: string; showTextStart?: boolean }): Promise<void>;
    goTo(target: string | number): Promise<unknown>;
    goLeft(): Promise<void>;
    goRight(): Promise<void>;
    prev(distance?: number): Promise<void>;
    next(distance?: number): Promise<void>;
  }
}

declare module 'foliate-js/overlayer.js' {
  /** An SVG over a chapter drawn: marks over ranges of it, each by its key. */
  export class Overlayer {
    readonly element: SVGSVGElement;
    add(key: string, range: Range | ((root: Node) => Range), draw: (rects: DOMRectList, options?: unknown) => SVGElement, options?: unknown): void;
    remove(key: string): void;
    redraw(): void;
    hitTest(e: { x: number; y: number }): [string, Range] | [];
    static highlight(rects: DOMRectList, options?: { color?: string }): SVGGElement;
    static underline(rects: DOMRectList, options?: { color?: string; width?: number; writingMode?: string }): SVGGElement;
  }
}
