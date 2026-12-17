/* L3 · Updates & e-mailcentrum. One strict-mode IIFE, data-berichten-* hooks, no globals. */
(() => {
 'use strict';
 const q=(s,el=document)=>el.querySelector(s);
 const all=(s,el=document)=>Array.from(el.querySelectorAll(s));

 /* Preview width: desktop (600 px) or mobile (375 px), without reloading the frame. */
 const frame=q('[data-berichten-frame]');
 for(const toggle of all('[data-berichten-width]')){
  toggle.addEventListener('click',event=>{
   if(!frame)return;
   event.preventDefault();
   frame.classList.toggle('br-mobile',toggle.dataset.berichtenWidth==='mobiel');
   for(const other of all('[data-berichten-width]'))other.setAttribute('aria-pressed',String(other===toggle));
  });
 }

 /* Plan: the date field only counts for "Op een moment". */
 const at=q('[data-berichten-at]');
 const moments=all('[data-berichten-moment]');
 if(at&&moments.length){
  const sync=()=>{at.disabled=!moments.some(radio=>radio.checked&&radio.value==='later');};
  for(const radio of moments)radio.addEventListener('change',sync);
  sync();
 }

 /* F2.2 · On phones the client filters scroll sideways: bring the chosen one into view, without moving the page. */
 const scopes=q('[data-beheer-scopes]');
 const chosen=scopes&&q('[aria-current]',scopes);
 if(chosen&&scopes.scrollWidth>scopes.clientWidth)scopes.scrollLeft=Math.max(0,chosen.offsetLeft-scopes.offsetLeft-4);

 const form=q('[data-berichten-form]');
 if(!form)return;

 /* E-mail-only settings follow the e-mail channel. */
 const email=q('[data-berichten-email]',form);
 const channel=()=>{for(const part of all('[data-berichten-email-only]',form))part.hidden=Boolean(email&&!email.checked);};
 if(email){email.addEventListener('change',channel);channel();}

 /* Starter texts fill the fields in place. Typed text is never replaced without asking. */
 const field=name=>form.elements.namedItem(name);
 const starters=all('[data-berichten-start]');
 const known=new Set(['',...starters.flatMap(link=>[link.dataset.title,link.dataset.summary,link.dataset.body])]);
 for(const link of starters){
  link.addEventListener('click',event=>{
   event.preventDefault();
   const typed=['title','summary','body'].some(name=>field(name)&&!known.has(field(name).value.trim()));
   if(typed&&!window.confirm('Je tekst vervangen door de voorbeeldtekst „'+link.textContent.trim()+'”?'))return;
   for(const name of ['title','summary','body'])if(field(name))field(name).value=link.dataset[name];
   const category=form.querySelector('input[name=category][value="'+link.dataset.category+'"]');
   if(category){category.checked=true;category.dispatchEvent(new Event('change',{bubbles:true}));}
   field('title')?.focus();
  });
 }

 /* Live audience count. */
 const url=form.dataset.berichtenCountUrl;
 const count=q('[data-berichten-count]',form);
 if(!url||!count)return;
 const sample=q('[data-berichten-sample]',form);
 const suppressed=q('[data-berichten-suppressed]',form);
 const optedOut=q('[data-berichten-opted-out]',form);
 let timer=0, controller=null;
 /* Never leave old names under a count we couldn't make: they would list the wrong people. */
 const unavailable=text=>{
  count.textContent=text;
  if(sample){sample.replaceChildren();sample.hidden=true;}
  if(suppressed)suppressed.hidden=true;
  if(optedOut)optedOut.hidden=true;
 };
 const refresh=()=>{
  window.clearTimeout(timer);
  timer=window.setTimeout(async()=>{
   const data=new FormData();
   for(const [key,value] of new FormData(form))if(key.startsWith('audience[')||key==='_token')data.append(key,value);
   const category=form.querySelector('input[name=category]:checked');
   if(category&&!(email&&!email.checked))data.append('category',category.value);
   controller?.abort();
   controller=new AbortController();
   try{
    const response=await fetch(url,{method:'POST',body:data,headers:{Accept:'application/json'},credentials:'same-origin',signal:controller.signal});
    if(!response.ok){unavailable(response.status===422?'Kies minstens één rol':'Telling niet beschikbaar');return;}
    const result=await response.json();
    /* A list is expected; an object with numeric keys (older server) is read the same way. */
    const names=Array.isArray(result.sample)?result.sample:Object.values(result.sample||{});
    count.textContent=result.text;
    if(sample){
     sample.replaceChildren(...names.map(name=>{const item=document.createElement('li');item.textContent=String(name);return item;}));
     sample.hidden=names.length===0;
    }
    if(optedOut){
     /* A Dienstbericht reaches people who turned news off: say how many, whatever kind is chosen now. */
     optedOut.hidden=!result.opted_out;
     optedOut.textContent='Gaat ook naar wie nieuws uitzette ('+result.opted_out+')';
    }
    if(suppressed){
     suppressed.hidden=!result.suppressed;
     suppressed.textContent=result.suppressed===1?'1 adres heeft nieuws uitgezet en wordt overgeslagen.':result.suppressed+' adressen hebben nieuws uitgezet en worden overgeslagen.';
    }
   }catch(error){if(error.name!=='AbortError')unavailable('Telling niet beschikbaar');}
  },250);
 };
 form.addEventListener('change',event=>{
  if(event.target.closest('[data-berichten-audience]')||event.target.name==='category'||event.target===email)refresh();
 });
 for(const pick of all('.br-pick',form)){
  const label=q('.br-picked',pick);
  pick.addEventListener('change',()=>{const n=all('input:checked',pick).length;if(label)label.textContent=n?n+' gekozen':'';});
 }
})();
