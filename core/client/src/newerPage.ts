// A page left open while its host was updated (1158): the host is heard again, and the page it gives now is not this
// one. It says so, with the page loaded again a press away; nothing is loaded by itself, as what is being written is
// here. Told apart by the name of the app's own script, which the build makes from what is in it, so no version is
// kept or asked for. An app's page is its own, and comes anew with it.

/** The app's own script, as a page's HTML names it. */
const script = (html: string) => /<script[^>]*\btype="module"[^>]*\bsrc="([^"]+)"/.exec(html)?.[1] ?? null;

/** Whether the host at `baseUrl` gives a newer page than this one; false where that can't be told. */
export async function newerPage(baseUrl: string): Promise<boolean> {
  const mine = document.querySelector('script[type="module"][src]')?.getAttribute('src');
  if (!mine || new URL(baseUrl, location.href).origin !== location.origin) return false;
  try {
    const answer = await fetch(new URL('index.html', document.baseURI), { cache: 'no-store' });
    const theirs = answer.ok ? script(await answer.text()) : null;
    return theirs !== null && theirs !== mine;
  } catch {
    // Lost again: asked the next time it is heard.
    return false;
  }
}
