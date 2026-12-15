// Models run for the host (decision 0812, `platform.onnx`), as the Swift asks the kuraa crate
// (apps/tauri/src-tauri/src/onnx.rs), linked into the same app; declared beside the signer's, the crate's other C
// functions.
#ifndef KURAA_ONNX_H
#define KURAA_ONNX_H

#include <stdint.h>

/// The host's call (method: open, run, close; args: its arguments as a JSON array): `{"ok": …}` or `{"error": …}` as
/// JSON, freed by kuraa_onnx_free. Blocks while a run takes and while paced: called on a queue of its own.
char *kuraa_onnx_call(const char *method, const char *args);

void kuraa_onnx_free(char *said);

/// The app gone to the background (1) or back in front (0): runs paced to a share of a core, or not.
void kuraa_onnx_background(int32_t background);

#endif
