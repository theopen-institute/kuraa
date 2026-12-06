// The component's routes (0417 §8): each defined once, here, and shared by its host part, which serves it, and its page
// half, which asks it (`ctx.route(HELLO)`). The schemas check what comes and goes; any Standard Schema library does
// (zod here).
import { defineRoute } from '@kuraa-writer/feature-kit';
import { z } from 'zod';

/** GET /api/features/example.hello/hello: a greeting. */
export const HELLO = defineRoute({ method: 'GET', path: 'hello', reply: z.object({ hello: z.string() }) });
