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

