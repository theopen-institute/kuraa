// A link's life (1000 S2): where it stands with the other end, one state at a time, and what moves it on. What is taken
// of what the other end says follows from it (inbox.ts), as does what may be sent it: `accepted` and `closed` are read
// from the state, not kept beside it.
//
// Not of its life, and so kept apart on the link: what its hello showed (`belongs`: it knows the workspace's secret) and
// what this device showed it (`proved`), each true from then on whatever the state; whether the other end has let this
// device in (`letInThere`), which is the other end's state, not this one's; and that its connection is read no more for a
// while (link.ts, hold). Whether its device is out of the workspace is asked of the policy each time (node.ts, isOut), as
// it changes under a link let in.

/**
 * Where a link stands:
 * - `connecting`: made; no hello of its has said enough to go on from.
 * - `joining`: this device is joining, and has heard its hello: its welcome is waited for (welcomes.ts).
 * - `proving`: it has shown it knows the workspace's secret, not yet that it is in: its proof is waited for (hearing.ts).
 * - `in`: let in: all it says is taken, and it is fetched from and served.
 * - `turned-away`: told to go (bye), and closed in a moment: nothing more it says is taken but its own bye. `letIn`:
 *   whether it was in before.
 * - `closed`: over: nothing moves it on from here. `letIn`: whether it was ever in, by which it is told gone (node.ts).
 */
export type LinkState =
  | { readonly at: 'connecting' | 'joining' | 'proving' | 'in' }
  | { readonly at: 'turned-away' | 'closed'; readonly letIn: boolean };

/** What a link waits for, its hello heard, before it is let in: its welcome, or its proof (LinkState). */
export type Awaited = 'joining' | 'proving';

/** A link's state and its moves: PeerLink is one, and a test's stand-in for a link may be. */
export class LinkLife {
  private state_: LinkState = { at: 'connecting' };
  /**
   * Whether one end told the other to go (a bye, said or heard): still so once closed. Such a device is not one lost,
   * to be looked for at once (1032): it would turn this one away again.
   */
  refused = false;

  get state(): LinkState {
    return this.state_;
  }

  /** Whether the other end was let in: and still so as it is told to go, and once closed (what it was, node.ts says it gone by). */
  get accepted(): boolean {
    const s = this.state_;
    return s.at === 'in' || ((s.at === 'turned-away' || s.at === 'closed') && s.letIn);
  }

  get closed(): boolean {
    return this.state_.at === 'closed';
  }

  /** Its hello heard, but not let in by it: what is waited for now. Not one in, told to go or closed. */
  awaits(what: Awaited): void {
    if (this.notYet) this.state_ = { at: what };
  }

  /** Let in. Whether it is: not one told to go, or closed meanwhile. */
  letIn(): boolean {
    if (this.notYet) this.state_ = { at: 'in' };
    return this.state_.at === 'in';
  }

  /** Told to go (a bye said to it). */
  turnedAway(): void {
    this.refused = true;
    if (this.state_.at !== 'closed') this.state_ = { at: 'turned-away', letIn: this.accepted };
  }

  /** Over. Whether it was not already. */
  protected ended(): boolean {
    if (this.closed) return false;
    this.state_ = { at: 'closed', letIn: this.accepted };
    return true;
  }

  /** Neither in, nor told to go, nor closed. */
  private get notYet(): boolean {
    const at = this.state_.at;
    return at === 'connecting' || at === 'joining' || at === 'proving';
  }
}
