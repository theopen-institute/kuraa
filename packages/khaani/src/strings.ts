// Kuraa Khaani's words (0570).
const n = (x: number) => x.toLocaleString();
const plural = (x: number, one: string, many: string) => `${n(x)} ${x === 1 ? one : many}`;

export const S = {
  dashboard: 'Khaani',
  mark: 'Khaani project',
  make: 'Make a Khaani project',
  unmake: 'No longer a Khaani project',
  unmakeAsk: (name: string) => `${name} will no longer be a Khaani project. Its documents, their kinds and their links stay as they are.`,
  unmakeOk: 'No longer a project',
  made: (name: string) => `${name} is a Khaani project.`,
  top: 'Workspace',
  notProject: 'This folder is not a Khaani project.',
  makeHere: 'Make it one',
  loading: 'Reading the project…',
  summary: (documents: number, steps: number) => `${plural(documents, 'document', 'documents')} · ${plural(steps, 'next step', 'next steps')}`,
  nextSteps: 'Next steps',
  noSteps: 'Nothing is waiting: every observation has its field memo, every reading response its literature memo, and every argument its theory memo.',
  moreSteps: (x: number) => `Show ${n(x)} more`,
  fewerSteps: 'Show fewer',
  add: (kind: string) => `New ${kind.toLowerCase()}`,
  titlePlaceholder: (kind: string) => `Title of the new ${kind.toLowerCase()}…`,
  none: (many: string) => `No ${many.toLowerCase()} yet.`,
  from: 'From',
  fromMissing: (x: number) => `${plural(x, 'link', 'links')} to a document not in the project`,
  written: (x: number, one: string, many: string) => `${n(x)} ${(x === 1 ? one : many).toLowerCase()}`,
  source: 'Reads',
  noSource: 'No source yet',
  code: 'Code',
  argument: 'Argument',
  map: (categories: number, locations: number, args: number, done: number, plans: number) =>
    `${plural(categories, 'category', 'categories')}, ${plural(locations, 'location', 'locations')} · ${plural(args, 'argument', 'arguments')} · ${n(done)}/${n(plans)} next steps done`,
  unkinded: 'Not of a kind yet',
  unkindedAbout: 'Documents in the project whose header names no kind. Give each one, and it joins its line of work.',
  chooseKind: 'Kind…',
  open: (title: string) => `Open ${title}`,
};
