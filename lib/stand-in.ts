/**
 * While a font downloads, Firefox passes over every other `@font-face` that is not ready yet, even one
 * from the device. It would show the page in its own font, which is wider, and lines would go away when
 * Source arrives. This makes the stand-in fonts of `app/globals.css` ready before anything is drawn.
 */
export const standIn = `if(CSS.supports('-moz-appearance','none'))
  for(const font of document.fonts)if(font.family.includes('Stand-in'))font.load().catch(()=>{});`;
