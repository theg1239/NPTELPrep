/**
 * With Android's text size set above normal, Chrome enlarges only the paragraphs it thinks are long
 * enough, so an option ends up larger than its question. This makes the whole page larger by as much
 * instead, like the browser's zoom, and Chrome then leaves the text alone. It runs in the head, before
 * anything is drawn.
 */
export const textSize = `{
  // Chrome enlarges long text in the page, but never in a box taken out of it.
  const chosen=()=>{
    const text=document.createElement('div'),word=document.createRange();
    text.style.cssText='visibility:hidden;font:16px monospace';
    text.textContent='word '.repeat(200);
    document.documentElement.append(text);
    word.setStart(text.firstChild,0);
    word.setEnd(text.firstChild,4);
    const enlarged=word.getBoundingClientRect().width;
    text.style.position='absolute';
    const plain=word.getBoundingClientRect().width;
    text.remove();
    return Math.round(enlarged/plain*100)/100
  };
  const size=/Android/.test(navigator.userAgent)?chosen():1;
  if(size>1){
    const own=document.createElement('meta');
    own.name='viewport';
    // The one added or changed last counts, so this one is put back after each change to the page's own.
    const fit=()=>{
      const page=document.querySelector('meta[name=viewport]');
      own.content=page.content.replace('width=device-width, initial-scale=1','initial-scale='+size);
      document.head.append(own)
    };
    fit();
    new MutationObserver(changes=>{
      if(changes.some(({target,addedNodes})=>[target,...addedNodes].some(el=>el!==own&&el.name==='viewport')))fit()
    }).observe(document.head,{childList:true,subtree:true,attributeFilter:['content']});
    // Otherwise a tap waits to see if a second one follows, to zoom in.
    document.documentElement.style.touchAction='manipulation'
  }
}`;
