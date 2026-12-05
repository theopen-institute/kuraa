// The app's start (0399): Tauri's mobile entry, `start_app`, in the kuraa crate's static library (its src/mobile.rs),
// which makes the app and its plugin (apps/ios/plugin) and hands the main thread to UIKit, never to return.
extern void start_app(void);

int main(int argc, char *argv[]) {
  start_app();
  return 0;
}
