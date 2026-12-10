// The policy as a device works it out from operations it holds with no base's order (0616): in one order, parents
// first, then by ID (linearOrder, as movingOrder places them), each judged by all before it (evaluateInOrder). The
// tests' stand-in for who.ts's policyInOrder over movingOrder, with who is who given (`ctx`) rather than read from
// records.
import { evaluateInOrder, linearOrder, type Policy, type PolicyContext, type PolicyEntry } from '../src/peers/policy.js';

export const evaluate = (entries: PolicyEntry[], ctx: PolicyContext): Policy => evaluateInOrder(linearOrder(entries), ctx);
