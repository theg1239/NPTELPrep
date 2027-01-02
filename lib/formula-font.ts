/**
 * Android has no font for formulas, and without one the brackets of a matrix, a root over a fraction
 * and a brace stay as small as a letter. Pages with questions ask for `formula.woff2` at once, and the
 * others when they have loaded, so that it is there before a question is opened.
 */
export const formulaFont = `if(/Android/.test(navigator.userAgent)){
  document.documentElement.dataset.android='';
  const get=()=>{
    const link=document.createElement('link');
    link.rel='preload';
    link.as='font';
    link.type='font/woff2';
    link.crossOrigin='anonymous';
    link.href='/formula.woff2';
    document.head.append(link)
  };
  if(/^\\/courses\\/\\d+\\/(?:week|quiz|flashcards)/.test(location.pathname))get();
  else addEventListener('load',()=>document.fonts.load('1em Formula').catch(()=>{}))
}`;
