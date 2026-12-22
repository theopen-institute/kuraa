// The marks made on a PDF's page away from Kuraa (decisions 0181, 0242, 0251): a tablet's highlights and ink, as a kind
// of device reads them (Devices' `devices.kinds`, 0427 §4) and a reference library's provider writes them into its PDF
// (`PdfMarkWrite`). Plain types, feature-kit's until 1000 (M5): in References' contract, as Devices depends on
// References (it writes marks to its libraries) and not the other way; Devices' contract gives them too.

/** A highlight made on a device, on a page of what was sent: its text, as the device read it from the page. */
export interface DeviceHighlight {
  kind: 'highlight';
  /** Its id on the device, which never changes (a reMarkable's: the page's and the CRDT id of its first fragment). */
  id: string;
  /** The text highlighted, its fragments (one per line on the device) joined. */
  text: string;
  /** Its colour, as people name it ('yellow'). */
  colour: string;
  /** Where in the page's text the device says it starts, if it says. */
  start?: number;
  /** Its colour as it is shown (hex). */
  hex?: string;
  /**
   * Where the device drew it: a box for each of its fragments (a line, on a reMarkable), in the file's points, `x`
   * from the page's middle and `y` from its top, as `DeviceInk.box`. Where to find its text on the page, not its
   * shape: a PDF reader's highlight follows the glyphs (0251).
   */
  rects?: { x: number; y: number; w: number; h: number }[];
}

/**
 * Ink made on a device (step 3): strokes lying close together (a word written in the margin, a circle, an
 * underline, an arrow), drawn as an SVG of their own.
 */
export interface DeviceInk {
  kind: 'ink';
  /** Its id on the device, which never changes (a reMarkable's: the page's and the CRDT id of its first stroke). */
  id: string;
  /** The strokes, drawn: an SVG document of the component's own making, with nothing in it but paths. */
  svg: string;
  /**
   * Where it is on the page, in the file's points: `x` from the page's middle (left of it negative), `y` from its
   * top; null where the device keeps it relative to something else on the page (a reMarkable's ink on a page with
   * typed text, anchored to the text).
   */
  box: { x: number; y: number; w: number; h: number } | null;
  /**
   * Its strokes where they lie, as `box` is (absent where it is null): each one's points ([x, y] in the file's points,
   * `x` from the page's middle, `y` from its top), its pen's width in points, and its colour (hex), in the order drawn
   * (0251: written into a PDF reader's ink).
   */
  strokes?: { points: [number, number][]; width: number; colour: string }[];
  /**
   * What text it is about (0242: placed by the component, by the text of the page it was made on, the PDF format's reading of its text (`PersonContext.shownType(name).layout`)):
   * the words it lies over, the line beside it, or what it was near. Absent where it is about the page alone: on a
   * page added on the device, anchored to typed text, or a page whose text could not be read.
   */
  about?: InkPlace;
}

/** What text ink is about (DeviceInk.about): the words it lies over, the line beside it, or what it was near. */
export type InkPlace = { how: 'over' | 'beside'; text: string } | { how: 'near'; text: string | null };
