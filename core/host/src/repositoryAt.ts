// Which git the host's repositories are had through (0283, 0346): libgit2, with the git program beside it where the
// computer has it and the owner wants it (gitProgram.ts), or alone, as on a phone.
import { libgit, libgitError, libgitPath } from '@kuraa-writer/git-native';
import { gitVersion } from './git.js';
import { GitProgram } from './gitProgram.js';
import { fetchingFirst, versionSourceFor } from './peers/letGo.js';
import type { Repository } from './repository.js';
import { libgitLongOnly, libgitThreads, longOnThread, ThreadedRepository } from './repositoryThreaded.js';
import { LibgitRepository } from './repositoryLibgit.js';

/**
 * Which git the host's repositories are had through (KURAA_GIT): libgit2, always (0346), with the git program beside it
 * for what only the program does (0248, 0283); `libgit2` asks for the program beside it whatever the setting says,
 * `libgit2-alone` for none (a phone's, 0260). Not set, the owner's setting decides whether the program is beside libgit2
 * (useGitProgram). Beside libgit2 only where it starts: where this computer has none (a desktop that brings none, 0285),
 * libgit2 alone, said so. Where libgit2 does not load, there is no git: the host says why, and opens no workspace.
 */
type GitMode = { git: 'libgit2' | 'libgit2-alone'; why?: string };

/** The owner's setting (Settings › Host, `gitProgram`, 0283): off, the host has libgit2 alone where it loads. */
let programWanted = true;

/**
 * Have the git program beside libgit2 or not (the owner's setting, given by the hub as it starts and as the settings
 * change; repositories made after take it). KURAA_GIT wins over it, as a flag does (gitProgramFlag).
 */
export function useGitProgram(use: boolean): void {
  programWanted = use;
}

/** The setting KURAA_GIT gives, as a flag gives one: it wins, and Settings says so. None where it is not set. */
export function gitProgramFlag(): { gitProgram?: boolean } {
  const asked = process.env.KURAA_GIT;
  return asked ? { gitProgram: asked !== 'libgit2-alone' } : {};
}

/** Whether libgit2 loads here: where it does not, the host has no git, and opens no workspace (0346). */
export function libgitHere(): boolean {
  return !!libgit();
}

/** Whether the git program starts here (`git --version`, asked once for each program: useGit). */
export function gitProgramHere(): boolean {
  return gitVersion() !== 'unknown';
}

/** libgit2 with the program beside it where it starts here; alone, saying why, where not. */
const beside = (): GitMode => (gitProgramHere() ? { git: 'libgit2' } : { git: 'libgit2-alone', why: 'no git program here' });

function gitMode(wanted = programWanted): GitMode {
  const asked = process.env.KURAA_GIT ?? '';
  if (asked !== '' && asked !== 'libgit2' && asked !== 'libgit2-alone') {
    throw new Error(`KURAA_GIT=${asked}: it is libgit2 or libgit2-alone (or not set), as the git program alone is no longer the host's git (0346)`);
  }
  if (!libgit()) throw new Error(`libgit2, the host's git, is not here: ${libgitError()}`);
  if (asked === 'libgit2-alone') return { git: asked };
  if (asked === 'libgit2') return beside();
  return wanted ? beside() : { git: 'libgit2-alone', why: 'as set' };
}

/**
 * Which git the host's repositories are had through (repositoryAt), in words, for its log: the desktop app's and the
 * server's say it as they start (and the release's smoke test reads it, 0136). `program`: a hub's person's own setting
 * (0479), in place of useGitProgram's.
 */
export function gitInUse(program = programWanted): string {
  let mode: GitMode;
  try {
    mode = gitMode(program);
  } catch (e) {
    return (e as Error).message;
  }
  const with_ = mode.git === 'libgit2-alone' ? `alone${mode.why ? ` (${mode.why})` : ''}` : `the git program ${gitVersion()} beside it`;
  return `libgit2, ${with_}, ${libgitThreads() ? 'on threads of its own' : libgitLongOnly() ? "on the host's thread, its long calls on one of their own" : "on the host's thread"} (${libgitPath() ?? "Bare's addon"})`;
}

/**
 * What is wrong with the host's git, for a host or server to say as it starts (0151): libgit2 not here, or KURAA_GIT
 * not one it takes; none where libgit2 is, which needs no program.
 */
export function gitWarning(): string | null {
  try {
    gitMode();
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}

/**
 * The repository a host or a tool works in: `dir`'s, its commits by these (GIT_AUTHOR_NAME and the like). Through
 * libgit2 in this process (0221's step 3; the host's only git since 0346), the git program beside it asked for what
 * libgit2 is not (gitMode). Throws, saying why, where libgit2 is not here. `program`: whether the person whose host it
 * is wants the program beside libgit2 (their setting, 0283; each hub's own on a device of several people, 0479), in
 * place of useGitProgram's.
 */
export function repositoryAt(dir: string, env: Record<string, string> = {}, o: { program?: boolean } = {}): Repository {
  const { git } = gitMode(o.program ?? programWanted);
  const lg = libgit()!;
  // libgit2-alone: no git program beside it, as on a phone (0221), so what still needs one says so (NotHere).
  const program = git === 'libgit2-alone' ? null : GitProgram.at(dir, env);
  // Past versions this device let go of fetched before anything reads them (0756), from the whole copies the
  // workspace's node reaches; where nothing was let go of, each call is the repository's own.
  const fetching = (r: Repository) => fetchingFirst(r, () => versionSourceFor(dir)?.get ?? null);
  // On libgit2's own threads, so it never holds the host's (0266); in place where no worker can start here.
  if (libgitThreads()) return fetching(ThreadedRepository.at(dir, env, program));
  // Or in place, its long calls alone on a thread, started for them (the notes host's, 0601).
  if (libgitLongOnly()) return fetching(longOnThread(new LibgitRepository(lg, dir, env, program), env));
  return fetching(new LibgitRepository(lg, dir, env, program));
}
