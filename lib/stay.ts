/**
 * The router answers a failed request by loading the address in full, which without a connection is
 * the browser's own error page. This keeps the open page and says why. It runs before the app's
 * scripts, so a page that has only half loaded is covered too.
 */
export const stay = `{
  let turn=0,known,timer;
  const hide=()=>document.getElementById('offline')?.classList.remove('up');
  const say=()=>{
    let box=document.getElementById('offline');
    if(!box){
      box=document.createElement('div');
      box.id='offline';
      box.className='toast';
      box.role='status';
      document.body.append(box)
    }
    box.textContent=navigator.onLine?'Could not connect. Try again.':'You’re offline. Reconnect to open that page.';
    box.classList.add('up');
    clearTimeout(timer);
    timer=setTimeout(hide,4000);
    // The router waits for the page it left to be shown again, and only then takes another click.
    setTimeout(()=>dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})))
  };
  window.navigation?.addEventListener('navigate',e=>{
    const kind=e.navigationType,{url,sameDocument}=e.destination;
    if(sameDocument){if(kind!=='replace'||url!==location.href){turn++;hide()}return}
    if(!e.cancelable||kind==='traverse'||e.downloadRequest)return;
    const mine=++turn;
    if(url===known){known='';return}
    if(!navigator.onLine){e.preventDefault();say();return}
    if(e.userInitiated||new URL(url).origin!==location.origin)return;
    e.preventDefault();
    fetch('/n.svg',{method:'HEAD',cache:'no-store',signal:AbortSignal.timeout(10000)}).then(()=>{
      if(mine!==turn)return;
      known=url;
      if(kind==='reload')location.reload();
      else location[kind==='replace'?'replace':'assign'](url)
    },()=>{if(mine===turn)say()})
  });
  addEventListener('click',e=>{
    const link=!navigator.onLine&&e.target.closest?.('a[href]');
    if(!link||window.navigation&&!link.target||link.hash&&link.pathname===location.pathname)return;
    e.preventDefault();
    say()
  },true)
}`;
