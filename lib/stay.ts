/**
 * The router answers a failed request by loading the address in full, which without a connection is
 * the browser's own error page. This keeps the open page and says why. It runs before the app's
 * scripts, so a page that has only half loaded is covered too. A request can also get no answer and
 * no error, which the router and every later tap on that link would wait on for good.
 */
export const stay = `{
  let turn=0,known,timer;
  const get=window.fetch;
  window.fetch=(to,init)=>{
    if(!/[?&]_rsc=/.test(to))return get(to,init);
    const stop=new AbortController(),quit=()=>stop.abort(),given=init?.signal;
    if(given?.aborted)quit();
    given?.addEventListener('abort',quit);
    // Time without anything new, as a slow connection can need longer for the whole page.
    let late=setTimeout(quit,10000);
    return get(to,{...init,signal:stop.signal}).then(async answer=>{
      // The router would wait for the rest of a page that stops half way, so it gets whole ones.
      const parts=answer.clone().body?.getReader();
      while(parts&&!(await parts.read()).done){
        clearTimeout(late);
        late=setTimeout(quit,10000)
      }
      return answer
    }).finally(()=>clearTimeout(late))
  };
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
    fetch('/n.svg',{method:'HEAD',cache:'no-store',signal:AbortSignal.timeout(5000)}).then(()=>{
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

/**
 * A failed entry script, or a page cut off half way, cannot reach the React error boundary. Chrome
 * leaves a cut off page loading for good, so one that stops growing before the body ends counts as
 * well — but once the document has arrived, slow module scripts must not show a false error. A script
 * can also get no answer and no error. When nothing at all has arrived for a while, the page offers
 * to load again, and stops offering it if the script comes after all.
 */
export const retry = `{
  const data=document.documentElement.dataset;
  let size=0,stalled;
  const broken=()=>data.scriptError='';
  const arrived=()=>{
    const page=self[Symbol.for('vinext.navigationRuntime')]?.bootstrap?.rsc;
    return !!document.getElementById('offline')&&(!page||page.done)
  };
  addEventListener('error',e=>{
    if(e.target instanceof HTMLScriptElement && e.target.src.startsWith(location.origin+'/_next/static/')){
      stalled=false;
      broken()
    }
  },true);
  const watch=setInterval(()=>{
    if(arrived()){clearInterval(watch);return}
    const now=document.getElementsByTagName('*').length;
    if(now===size&&!('scriptError' in data)){stalled=true;broken()}
    size=now
  },6000);
  document.addEventListener('DOMContentLoaded',()=>{
    clearInterval(watch);
    if(!arrived())broken();
    else if(stalled)delete data.scriptError
  });
  let late;
  const wait=()=>{
    clearTimeout(late);
    late=setTimeout(()=>{if(!('scriptError' in data))data.late=''},20000)
  };
  const arrivals=new PerformanceObserver(wait);
  arrivals.observe({type:'resource'});
  wait();
  addEventListener('hydrated',()=>{
    arrivals.disconnect();
    clearTimeout(late);
    delete data.late
  },{once:true});
  // On the window, as React holds back clicks on a page it is still waiting for.
  addEventListener('click',e=>{if(e.target.id==='retry-script')location.reload()},true);
  // A script the page asks for later can fail, or the next page can be cut off. The router then puts
  // an error page of its own in place of this one, and does not always raise an error.
  new MutationObserver(()=>{
    if(document.documentElement.id!=='__next_error__')return;
    try{
      if(Date.now()-sessionStorage.getItem('reloaded')<30000)return;
      sessionStorage.setItem('reloaded',Date.now())
    }catch{return}
    location.reload()
  }).observe(document.documentElement,{attributeFilter:['id']})
}`;
