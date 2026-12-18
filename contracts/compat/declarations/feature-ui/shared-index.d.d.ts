/**
 * A file's icon: strokes in a 16×16 box, as SVG path data, one string per
 * stroke. The client draws every icon alike (thin lines in the text's colour,
 * no fill), so icons stay quiet and consistent whatever format defines them.
 */
interface FileIcon {
    paths: string[];
}

export type { FileIcon as F };
