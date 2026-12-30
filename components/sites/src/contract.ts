// The Sites feature's contract (0873): what other components may rely on. A site is where a person's writing is
// published that also holds it (a Ghost blog), as a device is where they read and write away from Kuraa (0181); Sites is
// the broker of kinds of site, as Devices is of kinds of device (0427 §4), and a site's provider gives one kind.
//
// - `sites.kinds` 1.1, a contribution point: a kind of site (Ghost), contributed from a provider's person part, opened
//   with the provider's own credential (its address and key, which Sites never holds). The kind says what a site of it
//   holds and where each thing goes in a place linked to it: its collections, each a folder (Posts, Pages), and its own
//   files' folder (Site), and for each document its folders and name in its collection's. That layout is the kind's,
//   the same on every computer: a site has no folders of its own to follow, as a tablet has.
// - `sites.connections` 1.0, a service point: Sites' service, from its person part: each kind's site opened once for
//   the person and every workspace.
import { contributionPoint, servicePoint, type Json } from '@kuraa-writer/feature-kit';

/** A collection of a site's documents (its posts, its pages), a folder of the place it is linked to. */
export interface SiteCollection {
  /** Its id, as the kind names it (`posts`). */
  id: string;
  /** Its folder in the place linked (`Posts`). */
  folder: string;
  /** What one of it is called, in words (`post`). */
  one: string;
}

/** Whose site a credential reaches, as people know it, and where it is (the address its key was entered with). */
export interface SiteAccount {
  name: string;
  address: string;
}

/** A document of a site, as listed: enough to tell whether it changed and where it goes, without reading it. */
export interface SiteListed {
  /** Its id on the site, which never changes. */
  id: string;
  /** Its collection's id. */
  collection: string;
  /** Its version there: another once it changed (a Ghost post's `updated_at`). */
  version: string;
  /** The folders it goes in, below its collection's (`['2024']`, `['Drafts']`, `[]`), as the kind lays them out. */
  place: string[];
  /** Its file's name there, without `.md` (its slug): unique in its collection. */
  name: string;
  /** It is a draft there, seen by no reader: left out of a place linked to the site unless asked for (1.1, 1108). */
  draft?: boolean;
}

/** A document of a site, read whole. */
export interface SiteDocument extends SiteListed {
  title: string;
  /**
   * Its header's fields, as Kuraa's documents carry them (Document details' `status`, `keywords` and `synopsis`;
   * Pandoc's `author` and `date`), each a value JSON can say. Never a field of Kuraa's own (`kuraa-…`).
   */
  fields: { [field: string]: Json };
  /** Its text as HTML, as the site shows it: made Markdown by Sites. */
  html: string;
  /** What the site holds of it, whole, as it gives it: kept beside it, so that nothing of it is lost to the Markdown. */
  record: Json;
  /** Its image, as the site shows it above it, where it has one. */
  image: string | null;
  /** Where it is on the site, for people, where it is published. */
  url: string | null;
}

/** A file of the site's own (its settings, its tags, its people), kept in the site's folder of the place. */
export interface SiteFile {
  /** Its name there (`settings.json`). */
  name: string;
  text: string;
}

/** A site, opened. Each function throws, in words for people, where the site cannot be read. */
export interface SiteConnection {
  /** Every document it holds, listed: a few requests whatever has changed. */
  list(): Promise<SiteListed[]>;
  /** Documents read whole, by id: those it no longer holds left out. */
  read(ids: string[]): Promise<SiteDocument[]>;
  /** Its own files, and what of them could not be read, and why (its key may not reach them). */
  files(): Promise<{ files: SiteFile[]; unread: { name: string; why: string }[] }>;
  /**
   * A file the site serves (an image in a document), where its address is the site's own; null where it is not, or it
   * cannot be had. Never throws.
   */
  asset(url: string): Promise<{ bytes: Uint8Array; type: string | null } | null>;
  close?(): void;
}

/** A kind of site (Ghost), as a provider contributes it. */
export interface SiteKind {
  /** Its id (`ghost`): the header's fields of its documents are named by it (`kuraa-ghost-document`). */
  id: string;
  /** Its name, as people know it. */
  label: string;
  /** Its collections, each a folder of a place linked to one of its sites. */
  collections: SiteCollection[];
  /** The folder of a place linked to it that its own files go in (`Site`). */
  siteFolder: string;
  /** Whose site the person's credential reaches, and where; null where they have given none. */
  account(): Promise<SiteAccount | null>;
  /** Told when the person's credential is given, changed or taken away. Returns how to stop. */
  onAccount(fn: () => void): (() => void) | void;
  /** The site opened, with the person's credential; null where they have given none. */
  open(): Promise<SiteConnection | null>;
}

/** `sites.kinds` 1.x, a contribution point (a provider contract): a kind of site, from a provider's person part. */
export const SITE_KINDS = contributionPoint<SiteKind>('sites.kinds', 1);

/** A kind of site, as Sites gives it: what it is, and which feature gives it. */
export interface SiteKindView {
  id: string;
  label: string;
  feature: string;
  collections: SiteCollection[];
  siteFolder: string;
}

/** Sites' service (`sites.connections`), from its person part: the person's sites, each kind's opened once. */
export interface SiteConnections {
  kinds(): SiteKindView[];
  account(kind: string): Promise<SiteAccount | null>;
  /** The kind's site opened (once, until its credential changes); null where the person gave no credential. */
  connection(kind: string): Promise<SiteConnection | null>;
  /** Told when a kind's credential changes. Returns how to stop. */
  onAccount(kind: string, fn: () => void): () => void;
}

/** `sites.connections` 1.x, a service point: Sites' service, from its person part. */
export const SITE_CONNECTIONS = servicePoint<SiteConnections>('sites.connections', 1);

/** A place linked to a site, as it stands, as the page shows it. */
export interface SiteLinkView {
  /** The workspace's folder, `''` for the whole workspace. */
  path: string;
  kind: { id: string; label: string };
  /** The site's address, and its name when it was linked. */
  site: string;
  name: string;
  by: { name: string; you: boolean } | null;
  /**
   * waiting: not yet kept in step; filling: documents still to bring in; in-step; elsewhere: kept by the linker's
   * Kuraa, not this one; problem: the last round failed (`why`).
   */
  state: 'waiting' | 'filling' | 'in-step' | 'elsewhere' | 'problem';
  why: string[];
  at: string | null;
  documents: number;
  waiting: number;
  /** The site's drafts come here too (1108). */
  drafts: boolean;
}
