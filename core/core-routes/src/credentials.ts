// The person's credentials (0831 R10e, 0298): every one a component here asks for, whose account each reaches (never
// the credential), one kept or removed, and on all your computers or taken off them (0206). The host's
// credential-routes.ts answers them, the page's hostApi.ts asks them.
import { coreRoute, wire } from './route.js';

/** How a credential stands for being on all your computers (0206). */
export interface CredentialSharing {
  travels: boolean | 'if-allowed';
  /** Whether it goes to all your computers: as you said, or its component's word (0440: on for one that travels, off for one that asks first). */
  allowed: boolean;
  /** Whether it is sealed in your settings now. */
  shared: boolean;
  why: string | null;
}

/**
 * A credential a component asks for (0298), as Settings shows it: what it is for, what is entered, whose account it
 * reaches (never the credential), and how it stands for sharing (0206).
 */
export interface CredentialView {
  /** What it is kept and named by: `features.device-remarkable/pairing`, `features.references-zotero/key`, `online/github.com`. */
  name: string;
  kind: 'backups' | 'features';
  /** Its component's id and name, and what it is called here (for one by site, with the site). */
  component: string;
  componentLabel: string;
  label: string;
  description: string;
  /** For one by site (an online copy's token): the site, as people read it. */
  site?: string;
  credential: { label: string; placeholder: string | null; help: string | null; reach: string | null; user: { label: string; placeholder?: string; address?: boolean } | null };
  /** Whose account it reaches; with the address entered with it, where its component takes one (0871). */
  account: { name: string; limits?: string; address?: string } | null;
  sharing: CredentialSharing | null;
  /**
   * In a browser signed in to a server (0539): whether it is kept here (the server's, for you), and whether your
   * computers share one, sealed for them alone; absent anywhere else.
   */
  serverDevice?: { here: boolean; onComputers: boolean };
}

export interface CredentialsInfo {
  /** Credentials are added here: the host manages its person (0047), or is a server device that keeps some (0382, 0385). */
  canConnect: boolean;
  /** A server device (0382, 0385): what is added is kept there, where the server can read it. */
  onServer?: boolean;
  credentials: CredentialView[];
  /** Asked with an address: the names kept for that address's site (one for each component that keeps one by site). */
  forUrl?: string[];
}

/** One credential, as it stands after. */
const VIEW = wire<CredentialView>();

export const CREDENTIALS = {
  /** Every credential asked for here; with an address, the one by site for its site too, kept or not. */
  list: coreRoute({ method: 'GET', path: '/api/credentials', query: wire<{ url?: string }>(), reply: wire<CredentialsInfo>() }),
  /** What was entered, checked by its component (422 where it is not right) and kept on this computer. */
  keep: coreRoute({ method: 'POST', path: '/api/credentials', body: wire<{ name: string; secret: string; user?: string }>(), reply: VIEW }),
  /** One removed, with what its component kept beside it. */
  remove: coreRoute({ method: 'DELETE', path: '/api/credentials', query: wire<{ name: string }>(), reply: VIEW }),
  /** On all your computers, or taken off them (0206); where its component asks first, allowed or not. */
  share: coreRoute({ method: 'POST', path: '/api/credentials/share', body: wire<{ name: string; on?: boolean; allow?: boolean }>(), reply: VIEW }),
} as const;
