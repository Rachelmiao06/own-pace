// WebP images imported from code are inlined as data URLs by the build (scripts/build.mjs, "dataurl" loader).
declare module "*.webp" {
  const url: string;
  export default url;
}
