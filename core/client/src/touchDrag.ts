// A drag made of a finger's moves (0347). On a touch screen a press held still is a menu's (0309, 0342); moved after
// that, it drags what was pressed, as iOS does with a row held and then moved. WebKit's own drag of it was turned away
// for the menu, so the drag is the page's own: the browser's drag events, made here from the finger's moves and sent
// as the browser sends them, so that everything that takes a drag (Pragmatic drag and drop's draggables and drop
// targets, 0161: the file tree's rows, a set's, a pane's tabs) takes this one as it takes a mouse's, with no code of
// its own. A copy of what is dragged follows the finger.
//
// The events as the browser orders them: `dragstart` on what is dragged; as the finger reaches something else,
// `dragenter` there and then `dragleave` where it was; `dragover` where it is at each move (and every OVER_MS while it
// is held still, as the browser does, so a list scrolling under it has its places under it told); `drag` on what is
// dragged; let go, `drop` where it is if a `dragover` there was taken (its default prevented), and `dragend` on what is
// dragged.

/** A finger held still over something is still over it: told this often (ms). */
const OVER_MS = 100;

export interface TouchDrag {
  /** The finger moved to (x, y). */
  move(x: number, y: number): void;
  /** Let go at (x, y): dropped there, if what is there takes it. */
  end(x: number, y: number): void;
  /** Given up (the touch cancelled): nothing dropped. */
  cancel(): void;
}

/** A drag of `source` begun with the finger at (x, y), or null if `source` turned it away (its `dragstart` taken). */
export function touchDrag(source: HTMLElement, x: number, y: number): TouchDrag | null {
  const doc = source.ownerDocument;
  const view = doc.defaultView ?? window;
  let data: DataTransfer;
  try {
    data = new view.DataTransfer();
  } catch {
    return null;
  }

  function send(type: string, target: EventTarget, at: { x: number; y: number }, related: EventTarget | null = null): boolean {
    const event = new view.DragEvent(type, {
      bubbles: true,
      cancelable: type !== 'dragleave' && type !== 'dragend',
      composed: true,
      clientX: at.x,
      clientY: at.y,
      screenX: at.x + view.screenX,
      screenY: at.y + view.screenY,
      relatedTarget: related,
      dataTransfer: data,
      view,
    });
    // An engine that does not take a DataTransfer given (it gives its own only to drags of its own): this one.
    if (!event.dataTransfer) Object.defineProperty(event, 'dataTransfer', { value: data });
    return target.dispatchEvent(event);
  }

  const from = { x, y };
  if (!send('dragstart', source, from)) return null;

  // The copy that follows the finger: what is dragged, as it is drawn, over everything and taking no touch.
  const box = source.getBoundingClientRect();
  const ghost = source.cloneNode(true) as HTMLElement;
  for (const el of [ghost, ...ghost.querySelectorAll('[id], [data-testid]')]) {
    el.removeAttribute('id');
    el.removeAttribute('data-testid');
  }
  // Drawn apart from where it was, it keeps how it looked there: the styles it had from what it was in.
  const look = view.getComputedStyle(source);
  for (const prop of ['display', 'alignItems', 'gap', 'padding', 'font', 'color', 'lineHeight', 'boxSizing'] as const) ghost.style[prop] = look[prop];
  ghost.classList.add('touch-drag-ghost');
  ghost.setAttribute('aria-hidden', 'true');
  Object.assign(ghost.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
  doc.body.append(ghost);
  source.classList.add('touch-dragged');

  let at = from;
  let over: Element | null = null;
  let taken = false;

  function to(next: { x: number; y: number }) {
    at = next;
    ghost.style.transform = `translate(${at.x - from.x}px, ${at.y - from.y}px)`;
    const under = doc.elementFromPoint(at.x, at.y);
    if (under !== over) {
      const was = over;
      over = under;
      if (under) send('dragenter', under, at, was);
      if (was) send('dragleave', was, at, under);
    }
    send('drag', source, at);
    taken = !!over && !send('dragover', over, at);
  }
  to(from);
  const still = view.setInterval(() => to(at), OVER_MS);

  function finish() {
    view.clearInterval(still);
    ghost.remove();
    source.classList.remove('touch-dragged');
  }

  return {
    move: (mx, my) => to({ x: mx, y: my }),
    end(ex, ey) {
      to({ x: ex, y: ey });
      finish();
      if (taken && over) send('drop', over, at);
      else if (over) send('dragleave', over, at);
      send('dragend', source, at);
    },
    cancel() {
      finish();
      if (over) send('dragleave', over, at);
      send('dragend', source, at);
    },
  };
}
