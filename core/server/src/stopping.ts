// How long a server may take to stop, in one order with one bound (1000 B4): its server devices first, together, each
// sealing its copy (which a large one takes a while for) within SERVER_DEVICE_STOP_MS or killed; then its own hub,
// saving everything, within a minute more. The server's command line exits once SERVER_STOP_MS has passed (cli.ts),
// and the service that runs it gives it longer still before it kills it (apps/kuraa's selfupdate.ts: TimeoutStopSec,
// ExitTimeOut), so neither cuts off a seal under way. Kept apart, with nothing imported, for the service's writer.

/** How long a server device's process may take to stop (its copy sealed) before it is killed: by the server, and by itself. */
export const SERVER_DEVICE_STOP_MS = 5 * 60_000;

/** How long the server's own hub is given to close, once its server devices have stopped. */
const HUB_STOP_MS = 60_000;

/** How long a server may take to stop, from the moment it is asked: its server devices', then its hub's. */
export const SERVER_STOP_MS = SERVER_DEVICE_STOP_MS + HUB_STOP_MS;

/** How long its service waits for it to stop before killing it, in seconds: beyond the server's own bound. */
export const SERVICE_STOP_SECONDS = SERVER_STOP_MS / 1000 + 30;
