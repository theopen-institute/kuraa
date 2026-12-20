---
status: done
area: people
changes: [0689]
---
# 0869 · A claim leaves once its notice is held

> Asked by the owner (2026-12-17), after the v0.32.5 release found *founded again* flaky on CI: "fix the
> founded-again 1.5 s wait".

**Status: built.**

## What changed

A device that claims ownership of a workspace (0753), or goes on in someone else's claim, says so in the old workspace
before it leaves. It makes the `founded` or `joined` record, then its leaving (a revoke of its person). 0689 had it
wait "a moment for the record to travel" before it left: a fixed 1.5 s, after which it closed its connections. A
record still on the way was then dropped with them. On a slow network, or through a relay, those who stayed might not
hear of the claim until another device that held it came by. If no other device held it, they never heard.

Now it leaves once the devices connected to it **show they hold** what it said, or after 15 s at most. Each connected
device of the workspace is sent those records again, then asked for them back. The ask is a `want` that lists every
record this device holds except those records, with `reply` set so nothing is asked in turn. A device answers a want
with the records it holds that the want leaves out. A connection takes its messages one at a time, in order. So the
records come back only once the device holds them. This adds no new message: a device on an older version answers
the same way. Waiting ends early for a device whose link closes. A device that takes the leaving drops the link a
second later, after it has answered.

Where no device is connected it leaves at once: waiting reached no one before either. Where some did not show they
hold the records within the limit, the log says which. Those that did pass the records on to the others, as before.


## Mended (2026-12-20)

The test of it failed once on CI (Check, Linux, v0.35.1's candidate): Ada did not hold Bo's claim as his device left.
Traced, the wait had never happened: the device leaving gave up within 50–100 ms in every run, having seen no one
hold its records. It was not the others that had cut the connection. The leaving device had cut its own:

- its leaving makes the workspace's secret anew (0916), and with a new secret it made its swarm again under it
  (`rekey`), which closes every connection it had, records still on their way on them;
- any record it took after leaving said it was out, and it closed itself (`changed`);
- and Ada never got the notice from Bo at all. He made it while passing on records her device had brought, and that
  pass leaves out the device that brought them (`except`). Every record in it was marked told, so no later pass sent
  it to her. She heard of it only from Cy, if Cy was connected.

So it reached her when Cy happened to be quick, and the test read it at once. Now a device leaving by its person's
own word (`Members.leave`, `PeerNode.leaving`) keeps its connections until its caller closes it: no swarm made again,
no closing itself. A pass that leaves out the device whose records it carries still sends that device the records
made here. The others hold the notice before the leaving, on the same connection. Each cuts the connection only once
it has taken the leaving, as it makes its own swarm again under the new secret. So the wait ends once they hold the
notice, or at the 15 s limit.
