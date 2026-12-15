// The Rust crate's C entry points (../rust/src/lib.rs).
#include <stdint.h>

char *kokoro_spike_run(const char *dir, const char *options);
void kokoro_spike_free(char *s);
