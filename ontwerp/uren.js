/* L5 · Uren: the header timer and /uren. Everything works without this file; it only ticks the elapsed time of a running
   timer (data-ur-since, an ISO time from the server), closes the start panel on Escape or a click outside it, and shows
   only the chosen client's projects in a Project field (data-ur-project). Clocks and panel are looked up when needed:
   Vandaag replaces them while the page stays (vandaag.js). No globals. */
(() => {
 'use strict';
 const tick=()=>{
   for(const clock of document.querySelectorAll('[data-ur-since]')){
     const since=Date.parse(clock.dataset.urSince);
     if(Number.isNaN(since))continue;
     const minutes=Math.max(0,Math.floor((Date.now()-since)/60000));
     const text=Math.floor(minutes/60)+':'+String(minutes%60).padStart(2,'0');
     if(clock.textContent!==text)clock.textContent=text;
   }
 };
 tick();
 setInterval(tick,15000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick();});
 // Project: only the optgroup of the chosen client stays in the list (hiding options is not reliable in every browser);
 // no projects for that client hides the field. The server checks the client either way.
 for(const select of document.querySelectorAll('select[data-ur-project]')){
   const client=select.form?.elements.namedItem('client');
   if(!(client instanceof HTMLSelectElement))continue;
   const groups=[...select.querySelectorAll('optgroup')];
   const field=select.closest('.ur-project');
   const sync=()=>{
     const chosen=select.value;
     for(const group of groups)group.remove();
     const mine=groups.find(group=>group.dataset.client===client.value);
     if(mine)select.append(mine);
     select.value=mine&&[...mine.children].some(option=>option.value===chosen)?chosen:'';
     if(field)field.hidden=!mine;
   };
   client.addEventListener('change',sync);
   sync();
 }
 const PANEL='details[data-ur-timer][open]';
 document.addEventListener('toggle',event=>{
   if(event.target instanceof Element&&event.target.matches(PANEL))event.target.querySelector('select,input:not([type=hidden])')?.focus({preventScroll:true});
 },true);
 document.addEventListener('keydown',event=>{
   const panel=event.key==='Escape'&&event.target instanceof Element?event.target.closest(PANEL):null;
   if(!panel)return;
   event.preventDefault();
   panel.open=false;
   panel.querySelector('summary')?.focus();
 });
 document.addEventListener('click',event=>{
   for(const panel of document.querySelectorAll(PANEL))if(!panel.contains(event.target))panel.open=false;
 });
})();
