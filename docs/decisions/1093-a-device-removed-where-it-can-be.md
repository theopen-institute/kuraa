---
status: done
area: people
changes: [0433, 0454, 0767]
---
# 1093 · A device removed only where it can be

**Status: built (2026-12-29).** From the owner's report in App Testing of the same day: **Remove…**, on an iPhone, asked
to be confirmed and then said *"Your identity key is on another device of yours. Do this there."*

A removal is signed by the identity's key, which one device has ([0454](0454-one-place-holds-your-identity.md)). The
button was shown on every device, and only the host's refusal said so, without saying which device.

1. **A device's view says where to remove it in place of the button**, by the name of the device that has the key
   (*Remove it from Laptop.*), as Add a device… does. The button stays where a removal can be made: where the key is on
   this device or in a server account, and where your settings do not say which device has it. *Built.*
2. **The device that has the key keeps its Remove…**, as it may be the one lost. The dialog says to keep the key on this
   device first, or say that it is lost, and has nothing to press until your recovery key is given. *Built.*
3. **The same dialog, opened from a workspace's People**, says at once that it is done from the device that has the key,
   and has no button for it. *Built.*
