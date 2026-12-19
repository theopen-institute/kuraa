// Reading aloud's words.
export const S = {
  label: 'Read aloud',
  menu: 'Read Aloud',
  help: 'Read aloud from the cursor, or pause. ⌥-click a word to read from there.',
  player: 'Reading aloud',
  play: 'Read',
  pause: 'Pause',
  back: 'Back a sentence',
  forward: 'Forward a sentence',
  speed: 'Speed',
  voice: 'Voice',
  stop: 'Stop reading',
  follow: 'Back to the reading',
  /** The reading moved to where the person put the cursor (0692): in the player, and beside a selection. */
  fromCursor: 'Read from the cursor',
  fromHere: 'Read from here',
  starting: 'Starting…',
  /** The providers of the voices that name none of their own, as the voice list groups them. */
  own: { system: 'System', browser: 'Browser' },
  quality: { premium: 'Premium', enhanced: 'Enhanced', default: '' } as Record<string, string>,
  noVoice: 'No voice here.',
  /** The offer of a host's voices not yet fetched (Kokoro): what they are, and how much comes. */
  fetch: (label: string, mb: number) => `${label} voices: download (${mb} MB)`,
  fetching: (label: string) => `Downloading ${label}…`,
  /** A voice that sends the text away, before the person says yes to it for this workspace. */
  sendsTo: (to: string) => `sends to ${to}`,
  /** A voice its account cannot use now: what it lacks (0254). */
  needs: (what: string) => `needs ${what}`,
  askTitle: (to: string) => `Send this workspace’s text to ${to}?`,
  ask: (voice: string, to: string) => `${voice} sends the text it reads to ${to}.`,
  askYes: 'Send it',
  askNo: 'Not here',
  failed: (why: string) => `Not read: ${why}`,
  /** Said in the player under why its voice could not read (0785). */
  chooseAnother: 'Choose another voice.',
  /** The player's list, where the setting leaves voices out (0721): all of them for now, and back. */
  moreVoices: (n: number) => `More voices… (${n})`,
  fewerVoices: 'Fewer voices',
  /** Read aloud's panel of your settings (0721): which voices the player lists. */
  list: {
    label: 'Voices in the list',
    about: 'The voices the player lists. More voices… there shows the rest.',
    yourLanguages: 'Only voices in your languages',
    yourLanguagesAbout: (names: string) => `${names}, and the document’s language.`,
    yourLanguagesNone: 'Your browser’s languages, and the document’s.',
    better: 'Only the better voices',
    betterAbout: 'Hides plain voices where a language has enhanced or premium ones.',
    count: (listed: number, all: number) => `${listed} of ${all} listed`,
    all: 'All',
    none: 'None',
    rules: 'Back to the rules',
    rulesAbout: 'Forget your own ticks.',
    loading: 'Looking for voices…',
    empty: 'No voices yet.',
    later: 'Voices to download, or needing a key, are listed once ready.',
    /** A source's choice for this device (0881): 'Kokoro’s model'. */
    choiceOf: (source: string, choice: string) => `${source}’s ${choice.toLowerCase()}`,
  },
};
