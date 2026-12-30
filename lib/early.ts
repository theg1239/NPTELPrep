/**
 * A page shows before its scripts have arrived, and on a slow connection that is seconds. This holds
 * the last button pressed or option chosen in that time, and does it once the app says it is ready.
 * It also puts back text typed in a search box, which React clears. Links work without scripts.
 */
export const early = `{
  let held,typed;
  const drop=()=>{
    held?.el.removeAttribute('data-held');
    held=undefined
  };
  const hold=(el,act)=>{
    drop();
    el.setAttribute('data-held','');
    held={el,act,text:el.textContent}
  };
  const heard={
    click({target}){
      const el=target.closest?.('a,button');
      if(!el)return;
      if(el.matches('a,#retry-script'))drop();
      else hold(el,()=>el.click())
    },
    input({target:el}){
      drop();
      if(el.matches('input'))typed={el,value:el.value}
    },
    change({target:el}){
      if(!el.matches('select'))return;
      const {value}=el;
      hold(el,()=>{
        el.value=value;
        el.dispatchEvent(new Event('change',{bubbles:true}))
      })
    },
    keydown({target:el,key}){
      if(key==='Enter'&&el.matches?.('[type=search]'))
        hold(el,()=>el.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true})))
    }
  };
  for(const type in heard)addEventListener(type,heard[type],true);
  addEventListener('ready',()=>{
    for(const type in heard)removeEventListener(type,heard[type],true);
    const last=held;
    drop();
    if(typed){
      const {el,value}=typed;
      // React would not notice a value set the usual way.
      el.setRangeText(value,0,el.value.length,'end');
      el.dispatchEvent(new Event('input',{bubbles:true}))
    }
    if(last?.el.isConnected&&last.el.textContent===last.text)last.act()
  },{once:true})
}`;
