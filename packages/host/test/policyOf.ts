// The policy as a device works it out from operations it holds with no base's order (0616): in one order, parents
// first, then by ID (linearOrder, as movingOrder places them), each judged by all before it (evaluateInOrder). The
// tests' stand-in for who.ts's policyInOrder over movingOrder, with who is who given (`ctx`) rather than read from
// records.
import type { Policy } from '../src/peers/policy.js';
import type { PolicyEntry } from '../src/peers/policyOps.js';
import { evaluateInOrder, linearOrder, type PolicyContext } from '../src/peers/judging.js';

export const evaluate = (entries: PolicyEntry[], ctx: PolicyContext): Policy => evaluateInOrder(linearOrder(entries), ctx);
