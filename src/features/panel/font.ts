// Geist and IBM Plex Mono for the card. Chrome ignores @font-face inside a shadow root, so the faces are declared once in
// the page's <head> (a small <style> with our own id) and the shadow root only names the family.
import fonts from "unrush:fonts";

/** id of the <style> in the page head that holds the faces. */
const FONT_STYLE_ID = "unrush-font-faces";

/** The @font-face rules, or "" when the font files were not bundled. Pure. */
export function fontFaceCss(urls: { regular: string; semi: string; bold: string; mono: string }): string {
  const face = (family: string, url: string, weight: number): string =>
    url ? `@font-face{font-family:"${family}";font-style:normal;font-weight:${weight};font-display:swap;src:url("${url}") format("woff2");}` : "";
  return face("Geist", urls.regular, 400) + face("Geist", urls.semi, 600) + face("Geist", urls.bold, 700) + face("IBM Plex Mono", urls.mono, 500);
}

/** Adds the faces to the page once. Returns a function that removes them again. */
export function installFont(): () => void {
  const css = fontFaceCss(fonts);
  if (!css || document.getElementById(FONT_STYLE_ID)) return () => {};
  const style = document.createElement("style");
  style.id = FONT_STYLE_ID;
  style.textContent = css;
  (document.head ?? document.documentElement).append(style);
  return () => style.remove();
}
