/* Dashboard editor (FP-22): a strict-mode IIFE that finds its own forms, so it needs no global and no call from portaal.js.
   head-assets loads it on Instellingen → Dashboard; a client's Homepage page loads it itself. There the outline also shows
   the aanraders at their place (data-ctas) and what Misschien iets voor jou shows (data-featured). */
(() => {
 'use strict';
 /* Automatisch or Zelf kiezen: the choices only count, and only take input, with Zelf kiezen. */
 document.querySelectorAll('[data-choice]').forEach(form=>{
   const sync=()=>{
     const mode=form.querySelector('[name=mode]:checked')?.value;
     form.querySelectorAll('[data-choice-for]').forEach(group=>{group.disabled=group.dataset.choiceFor!==mode;});
   };
   form.addEventListener('change',event=>{if(event.target.name==='mode')sync();});
   sync();
 });
 /* An aanrader from the Aanbod or with its own text; a free one asks a question or links out. */
 document.querySelectorAll('[data-cta-form]').forEach(form=>{
   const sync=()=>{
     const kind=form.querySelector('[name=kind]:checked')?.value;
     const action=form.querySelector('[name=action]:checked')?.value;
     form.querySelectorAll('[data-kind]').forEach(el=>{el.hidden=el.dataset.kind!==kind;});
     form.querySelectorAll('[data-action]').forEach(el=>{el.hidden=el.dataset.action!==action;});
   };
   form.addEventListener('change',event=>{if(['kind','action'].includes(event.target.name))sync();});
   sync();
 });
})();
(() => {
 'use strict';
 const board=document.querySelector('[data-board]');
 if(!board)return;
 const container=board.closest('.mp-dashboard');
 const pick=(sel)=>container.querySelector(sel);
 const outline=pick('[data-outline]');
 let ctas={};
 try{ctas=JSON.parse(outline.dataset.ctas||'{}');}catch(error){ctas={};}
 const mini=(key,text,detail)=>{
   const li=document.createElement('li');
   li.className='mp-mini-'+key;
   li.textContent=text;
   if(detail){
     const small=document.createElement('small');
     small.textContent=detail;
     li.append(small);
   }
   return li;
 };
 /* What Misschien iets voor jou shows: the picks, and with "Ook je tools laten zien" the tools up to three (CustomerDashboard::suggestions). */
 const featured=()=>{
   const picks=[...board.querySelectorAll('[name="services[]"]:checked')].map(i=>i.nextElementSibling.textContent);
   const tools=board.querySelector('[data-tools]:checked');
   if(!tools)return picks;
   return [...picks,...JSON.parse(tools.dataset.tools).filter(name=>!picks.includes(name)).slice(0,Math.max(0,3-picks.length))];
 };
 const update=(dirty=true)=>{
   const rows=[...board.querySelectorAll('[data-block]')];
   const options=[...board.querySelectorAll('[name="services[]"]')];
   const count=options.filter(i=>i.checked).length;
   outline.replaceChildren();
   options.forEach(i=>i.disabled=!i.checked&&count>=4);
   pick('[data-live-title]').textContent=board.elements.title.value||'Je overzicht';
   const counter=pick('[data-pick-count]');
   if(counter)counter.textContent=count+' / 4';
   /* An aanrader after a block that is switched off moves up to the nearest block before it that is on (CustomerDashboard::place). */
   const keys=rows.map(row=>row.dataset.block);
   const on=rows.filter(row=>row.querySelector('input').checked).map(row=>row.dataset.block);
   const slots={};
   Object.entries(ctas).forEach(([position,titles])=>{
     let slot=position==='bottom'?'bottom':'top';
     for(let at=keys.indexOf(position);at>=0;at--){
       if(on.includes(keys[at])){slot=keys[at];break;}
     }
     (slots[slot]=slots[slot]||[]).push(...titles);
   });
   const place=(slot)=>(slots[slot]||[]).forEach(title=>outline.append(mini('cta',title,'Aanrader')));
   place('top');
   rows.forEach((row,i)=>{
     row.querySelector('[data-move=up]').disabled=i===0;
     row.querySelector('[data-move=lower]').disabled=i===rows.length-1;
     if(!row.querySelector('input').checked)return;
     let detail=null;
     if(row.dataset.block==='featured'){
       detail=options.length?(featured().join(' · ')||'Geen selectie'):(outline.dataset.featured||null);
     }
     outline.append(mini(row.dataset.block,row.querySelector('label > span').firstChild.textContent,detail));
     place(row.dataset.block);
   });
   place('bottom');
   if(dirty){
     pick('[data-dirty]').textContent='Nog niet opgeslagen';
     pick('.mp-save').classList.add('is-dirty');
   }
 };
 board.addEventListener('input',event=>{
    board.querySelectorAll('input:invalid').forEach(el=>el.setCustomValidity(''));
    if(['services[]','tools'].includes(event.target.name)&&event.target.checked)pick('[data-block=featured] input').checked=true;
    update();
 });
 board.addEventListener('click',event=>{
   const button=event.target.closest('[data-move]');
   if(!button)return;
   const row=button.closest('[data-block]');
   const up=button.dataset.move==='up';
   if(up&&row.previousElementSibling)row.previousElementSibling.before(row);
   else if(!up&&row.nextElementSibling)row.before(row.nextElementSibling);
   update();
   (button.disabled?row.querySelector('[data-move]:not([disabled])'):button).focus({preventScroll:true});
 });
 board.addEventListener('submit',event=>{
   const fixed=['attention','feature','hub','tickets','summary'];
   if(!fixed.some(key=>pick('[data-block='+key+'] input')?.checked)){
     event.preventDefault();
     const essential=pick('[data-block=hub] input');
     essential.setCustomValidity('Kies ook een onderdeel dat elke klant kan zien, zoals Voor jou te doen of Snel naar.');
     essential.reportValidity();
   }
 });
 update(false);
})();
