/**
 * A page shows before its scripts have arrived, and on a slow connection that is seconds. This holds
 * the last button pressed or option chosen in that time, and does it once the app says it is ready.
 * It also puts back text typed in a search box, which React clears. Links work without scripts.
 */
export const early = `{
  let held,typed;
  // Saved answers can bring up another question, or this one with an option already picked.
  const seen=el=>el.closest('.pair')?.innerHTML??el.textContent;
  const drop=()=>{
    held?.el.removeAttribute('data-held');
    held=undefined
  };
  const hold=(event,el,act)=>{
    drop();
    held={event,el,act,was:seen(el)};
    el.setAttribute('data-held','')
  };
  const heard={
    click(event){
      const el=event.target.closest?.('a,button');
      if(!el)return;
      if(el.matches('a,#retry-script'))drop();
      else hold(event,el,()=>el.click())
    },
    input({target:el}){
      drop();
      if(el.matches('input'))typed={el,value:el.value}
    },
    change(event){
      const el=event.target;
      if(!el.matches('select'))return;
      const {value}=el;
      hold(event,el,()=>{
        el.value=value;
        el.dispatchEvent(new Event('change',{bubbles:true}))
      })
    },
    keydown(event){
      const {target:el,key}=event;
      if(key==='Enter'&&el.matches?.('[type=search]'))
        hold(event,el,()=>el.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true})))
    }
  };
  for(const type in heard)addEventListener(type,heard[type],true);
  // From here on React answers. A tap while it is starting makes it finish at once and answer that tap.
  addEventListener('hydrated',()=>{
    for(const type in heard)removeEventListener(type,heard[type],true);
    if(held?.event.eventPhase)drop()
  },{once:true});
  addEventListener('ready',()=>{
    const last=held;
    drop();
    if(typed){
      const {el,value}=typed;
      // React would not notice a value set the usual way.
      el.setRangeText(value,0,el.value.length,'end');
      el.dispatchEvent(new Event('input',{bubbles:true}))
    }
    if(last?.el.isConnected&&seen(last.el)===last.was)last.act()
  },{once:true})
}`;
