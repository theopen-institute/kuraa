// The refs a space's history is on (0066, step 5: `refs/spaces/<id>/heads/<branch>`), and whose a ref is: the names
// the sync core and the host's spaces (spaces.ts) share, in the sync core's leaf (peers/base, 0792 R2).

export const SPACES = 'refs/spaces/';
export const spaceRef = (id: string, branch: string) => `${SPACES}${id}/heads/${branch}`;
/** Whose a branch is: '' the workspace's (refs/heads/), a space's id (refs/spaces/<id>/heads/), else undefined. */
export const spaceOfRef = (name: string): string | undefined =>
  name.startsWith('refs/heads/') ? '' : /^refs\/spaces\/([0-9a-f]{32})\/heads\//.exec(name)?.[1];
