// A stylesheet imported as a string (0426 §3): its text, built in by Vite (`?inline`), as the app's build and a
// component's (the template's build.mjs) do, and returned as the page part's `styles`.
declare module '*.css?inline' {
  const css: string;
  export default css;
}
