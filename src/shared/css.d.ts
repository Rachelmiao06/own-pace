// CSS files are bundled as text (see scripts/build.mjs) and injected into the panel's shadow root.
declare module "*.css" {
  const css: string;
  export default css;
}
