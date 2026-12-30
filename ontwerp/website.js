/* L5 · Website, onderhoud, licenties & uren. Loaded by L5 views only. data-ws-* hooks, no globals. */
(() => {
 'use strict';
 for(const button of document.querySelectorAll('[data-ws-print]')){
   button.hidden=false;
   button.addEventListener('click',()=>window.print());
 }
 const minutes=value=>{
   const text=value.trim();
   if(/^\d{1,3}$/.test(text))return Number(text);
   const parts=/^(\d{1,2}):([0-5]\d)$/.exec(text);
   return parts?Number(parts[1])*60+Number(parts[2]):null;
 };
 const clock=total=>Math.floor(total/60)+':'+String(total%60).padStart(2,'0');
 for(const form of document.querySelectorAll('[data-ws-book]')){
   const field=form.elements.duration;
   const chips=[...form.querySelectorAll('input[name=chip]')];
   const sync=()=>{
     const value=minutes(field.value);
     for(const chip of chips)chip.checked=value!==null&&Number(chip.value)===value;
   };
   for(const chip of chips)chip.addEventListener('change',()=>{if(chip.checked)field.value=clock(Number(chip.value))});
   field.addEventListener('input',sync);
   form.addEventListener('reset',()=>setTimeout(sync));
   sync();
 }
 // Soort werk in a dialog: at least one. The browser says so before the form goes out; the server checks it as well.
 for(const form of document.querySelectorAll('dialog form')){
   const kinds=[...form.querySelectorAll('input[name="kinds[]"]')];
   if(!kinds.length)continue;
   const check=()=>kinds[0].setCustomValidity(kinds.some(box=>box.checked)?'':'Kies minstens één soort werk.');
   form.addEventListener('change',check);
   form.addEventListener('reset',()=>setTimeout(check));
   check();
 }
 // Werk registreren: Gedaan or Inplannen (partials/work-register). website.css already shows one side with :has(); here
 // the other side's fields are switched off too, so their checks never block the form and they are not sent. A button
 // with data-ws-mode opens the dialog on that side. "Ook afboeken" only shows for a chosen client with tegoed.
 for(const form of document.querySelectorAll('[data-ws-work]')){
   const dialog=form.closest('dialog');
   const modes=[...form.querySelectorAll('input[name=mode][type=radio]')];
   const title=form.elements.namedItem('title');
   const client=form.elements.namedItem('client');
   const credit=form.querySelector('[data-ws-credit]');
   const nocredit=form.querySelector('[data-ws-nocredit]');
   if(title)title.dataset.donePlaceholder=title.placeholder;
   const plan=()=>modes.some(radio=>radio.checked&&radio.value==='plan');
   const sync=()=>{
     const side=plan()?'plan':'done';
     for(const part of (dialog||form).querySelectorAll('[data-ws-only]')){
       const on=part.dataset.wsOnly===side;
       part.hidden=!on;
       for(const field of part.querySelectorAll('input,textarea,select'))field.disabled=!on;
     }
     if(title?.dataset.planPlaceholder)title.placeholder=side==='plan'?title.dataset.planPlaceholder:title.dataset.donePlaceholder;
     if(credit&&client instanceof HTMLSelectElement){
       const option=client.selectedOptions[0];
       const has=!option||!option.value||option.hasAttribute('data-credit');
       credit.hidden=!has;
       credit.querySelector('input').disabled=!has||side==='plan';
       if(nocredit)nocredit.hidden=has;
     }
   };
   form.addEventListener('change',sync);
   form.addEventListener('reset',()=>setTimeout(sync));
   if(dialog)for(const opener of document.querySelectorAll('[data-open="'+dialog.id+'"][data-ws-mode]')){
     opener.addEventListener('click',()=>{
       const radio=modes.find(option=>option.value===opener.dataset.wsMode);
       if(radio&&!radio.checked){radio.checked=true;sync();}
       form.dispatchEvent(new Event('mp:pristine'));
     });
   }
   sync();
 }
 // ?boeken=1 opens Uren boeken, ?werk=<task> or ?gepland=<planned task> opens Werk registreren for that task (Registreren
 // met tijd on Vandaag). The parameter then leaves the address, so a reload or the back button does not open it again.
 const params=new URLSearchParams(location.search);
 for(const [param,id] of [['boeken','hours-book'],['werk','work-register'],['gepland','work-register']]){
   const dialog=document.getElementById(id);
   if(params.has(param)&&(param!=='boeken'||params.get(param)==='1')&&dialog instanceof HTMLDialogElement&&!document.getElementById('errors')&&!document.querySelector('dialog[open]')){
     dialog.showModal();
     params.delete(param);
     const rest=params.toString();
     history.replaceState(null,'',location.pathname+(rest?'?'+rest:'')+location.hash);
   }
 }
 // F1 · after a server error on a field without its own autofocus (the file picker), the reopened dialog focuses that field.
 for(const form of document.querySelectorAll('form[data-kl-focus]')){
   const field=document.getElementById(form.dataset.klFocus);
   if(field&&form.closest('dialog')?.open)field.focus();
 }
 // Website toevoegen: a website outside the maintenance does not get the licences that come with it, one under it does.
 for(const form of document.querySelectorAll('dialog form')){
   const care=[...form.querySelectorAll('[data-ws-care]')];
   const covered=form.querySelector('input[type=checkbox][name=maintained]');
   if(!care.length||!covered)continue;
   covered.addEventListener('change',()=>{for(const box of care)box.checked=covered.checked;});
 }
 // The mails of the Maandronde: the button says how many go out, and is off while none is ticked.
 for(const form of document.querySelectorAll('[data-mr-mails]')){
   const button=form.querySelector('[data-mr-send]');
   const boxes=[...form.querySelectorAll('input[name="mail[]"]')];
   const count=()=>{
     const picked=boxes.filter(box=>box.checked).length;
     button.disabled=picked===0;
     button.textContent=picked===0?'Versturen':picked===1?'1 mail versturen':picked+' mails versturen';
   };
   form.addEventListener('change',count);
   count();
 }
})();
