---
status: done
area: research
changes: [0812, 0254]
---
# 0881 · Kokoro's model, a choice for the device

> Kokoro reads with its 8-bit model everywhere since [0812](0812-kokoro-on-an-iphone.md), chosen for speed, size and
> never giving a passage as silence, and because the owner then heard no difference. Listening again at faster speeds
> (18 December 2026), they do. So a computer may read with the 16-bit model instead, by a choice kept for the device,
> the 8-bit staying the default; an iPhone keeps the 8-bit alone.

## What was found

Read aloud's speed never reaches Kokoro: the model always runs at its own speed input of 1, and the player stretches
the audio afterwards, pitch kept (the page's `playbackRate`; AVAudioUnitTimePitch in the desktop and iPhone apps). So
the two models render the same thing at every speed, and speed can only change how audible their difference is.

Measured on the owner's Mac (six passages, af_heart and bm_george, rendered through the component's own pipeline; a
band-averaged log-spectral distance, 234 Hz bands, 0 being identical; stretched by ffmpeg's `atempo` and `rubberband`
as stand-ins for the players'):

| pair | 1× | 2× | 3× |
|---|---|---|---|
| fp16 against q8f16 | 2.8 dB | 2.9–3.5 dB | 3.1–3.5 dB |
| fp16 against itself on another number of threads | 0.6–1.2 dB | about the same | about the same |
| q8f16 against itself on another number of threads | 0.00 | 0.00 | 0.00 |

A clear, modest difference across the band, which stretching raises by under 1 dB. The 8-bit model is bit-identical on
two and four threads; the 16-bit varies a little by thread count and gave one passage in six as silence on each (ONNX
Runtime 1.31.1's fp16, [0812](0812-kokoro-on-an-iphone.md)), said again on the other, as the component does. Render
time, as a share of the audio's: 0.11–0.15 for the 8-bit, 0.21–0.27 for the 16-bit. The owner, listening blind (an
ABX page, the browser's own stretch), hears significant differences.

## Decided

- **A choice a voice source offers for the device** (`read-aloud.voices` 1.1, `VoiceSource.choice`): its options by
  name, which is chosen, and choosing; shown in read aloud's settings (Settings › Components › Read aloud, with the
  voices in the list) under *Kokoro's model*, as radio buttons: *8-bit · Smaller and faster* and *16-bit · Fuller
  sound; 163 MB more, and twice as long to render*. Choosing fetches what the option needs at once, and the line
  beneath says how far it has come, as the player does for a download. Kept by the source for the device alone, never
  synced: the model is the device's affair, as its downloads are. The page asks it by a route (`choose`); the service
  (`read-aloud.speech` 1.1) has `choose(source, option)`.
- **The 16-bit model is a download of its own** (`kokoro-16-bit`, the model file alone, 163 MB, data so an app may
  fetch it), beside the 8-bit one, which stays and is needed too (its voices, misaki). A source's `downloads` and
  `version` answer as the choice stands each time read aloud asks (properties computed, never spread): with the 16-bit
  chosen, its download is among them and the version names fp16, so passages kept from the 8-bit are not reused, and
  back. Both of Kokoro's sources (English; its other languages by espeak) read with the model chosen.
- **8-bit by default, on every device.** An iPhone offers no choice and fetches no 16-bit model: fp16 cannot both keep
  up and stay under iOS's limit there ([0812](0812-kokoro-on-an-iphone.md)). Not a phone special case: a capability
  the device lacks, like Kokoro's other languages there.
- **The model is switched between passages**: the component lets go of a loaded model where the next passage's file
  is another, inside its queue, never under a passage being said.

## Steps

1. The contract and the broker: `choice` on a source and in its state, `choose` on the service and as a route, the
   fetch of what the option needs as it is chosen. *Built.*
2. Kokoro: the 16-bit download, the choice kept for the device, both sources reading with the model chosen, the model
   file switched between passages. *Built.*
3. The settings: the choice shown with the voices in the list, its download followed. *Built.*

## Not decided

- **Whether the 16-bit should become a computer's default** once an ONNX Runtime runs it without NaN: the owner's,
  after reading with it for a while.

## Later

- Kokoro's own speed input (the model speaking faster, sounds shortened as a speaker would) in place of, or before,
  the player's stretch for the ordinary 1.25–1.5× range: unused today; worth a listen against the stretch.
