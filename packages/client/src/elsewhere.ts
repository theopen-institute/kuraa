// The page's side of the person's workspaces on this device (0629), asked of the hub: the other workspaces open, as
// Move to… offers them (0393) and a link may import a document of theirs (0415), and how an import stands against its
// source (0415, step 2); and who is using Kuraa, where this page kept no name (0402). Out of App.vue: it holds the hub,
// the list and the workspace open; this asks the hub's routes for the rest.
import { computed } from 'vue';
import type { HubApi, HubWorkspace } from './hubApi.js';

/** Who someone is, as a move or an import credits them. */
type By = { name: string; email?: string; color?: string };

/** What the elsewhere of the page is made from: the hub, its workspaces as you arranged them (0463), and the one open. */
export interface ElsewhereOptions {
  hubApi: () => HubApi;
  /** The hub's workspaces. */
  workspaces: () => readonly HubWorkspace[] | null;
  /** The same, as you arranged them (0463): as the menu, Move to… and imports list them. */
  arranged: () => readonly HubWorkspace[] | null;
  /** The workspace open. */
  chosen: () => string | null;
  /** You, as a move or an import credits you. */
  person: () => By;
}

/** Across the hub's workspaces, from the page. */
export function useElsewhere(o: ElsewhereOptions) {
  /** The open workspace, and the others open (not failed, not opening), as you arranged them; null where there are none. */
  const others = () => {
    const here = o.workspaces()?.find((w) => w.id === o.chosen());
    const rest = o.arranged()?.filter((w) => w.id !== o.chosen() && !w.error && !w.opening) ?? [];
    return here && rest.length ? { here, rest } : null;
  };
  // The host's other workspaces, open, which Move to… offers (0393): none for a host of one workspace.
  const moveElsewhere = computed(() => {
    const at = others();
    if (!at) return undefined;
    const from = at.here.id;
    return {
      workspace: at.here.name,
      workspaces: at.rest.map((w) => ({ id: w.id, name: w.name })),
      files: async (id: string) => (await o.hubApi().workspaceApi(id).tree()).files,
      move: (path: string, to: string, folder: string) => o.hubApi().moveAcross(from, path, to, folder),
      moveAll: (paths: string[], to: string, folder: string) => o.hubApi().moveAllAcross(from, paths, to, folder),
    };
  });
  // The same workspaces, as a link may import a document of theirs into the open one (0415).
  const importElsewhere = computed(() => {
    const at = others();
    if (!at) return null;
    const to = at.here.id;
    return {
      workspaces: at.rest.map((w) => ({ id: w.id, name: w.name })),
      documents: async (id: string) => (await o.hubApi().workspaceApi(id).tree()).files,
      import: (from: string, path: string) => o.hubApi().importAcross(from, path, to, o.person()),
    };
  });
  // Imports from other workspaces (0415, step 2): asked of the hub, which may hold the workspace one is from.
  const imports = {
    standing: async (path: string) => {
      const id = o.chosen();
      return id ? o.hubApi().importStanding(id, path) : null;
    },
    update: async (path: string) => {
      const id = o.chosen();
      if (id) await o.hubApi().updateImport(id, path, o.person());
    },
  };
  return { moveElsewhere, importElsewhere, imports };
}

/**
 * Who uses this device, as the hub knows them, where this page kept no name (0402): their name, email and colour from
 * their settings it keeps (0205), else their identity's name; null where it knows none, or does not answer in a while.
 */
export async function whoFromHub(h: HubApi): Promise<By | null> {
  const asked = <T,>(p: Promise<T>) => Promise.race([p.catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 3000))]);
  const [yours, here] = await Promise.all([asked(h.yourSettings.you()), asked(h.peopleHere.people())]);
  const me = here?.people.find((p) => p.folder === here.signedIn && p.signedIn);
  const name = yours?.name || me?.name;
  return name ? { name, ...(yours?.email ? { email: yours.email } : {}), ...(yours?.color ? { color: yours.color } : {}) } : null;
}
