(() => {
 'use strict';
 const q=(s,el=document)=>el.querySelector(s);
 const all=(s,el=document)=>Array.from(el.querySelectorAll(s));
 const invite=q('input[name=invitation]');
 if(invite && /^#[a-f0-9]{64}$/.test(location.hash)){
   invite.value=location.hash.slice(1);
   history.replaceState(null,'',location.pathname);
 }
 if(invite&&/^[a-f0-9]{64}$/.test(invite.value)){
   q('[data-private]').hidden=true;
   q('[data-activation]').hidden=false;
 }
 const displayPrice=(amount,unit)=>{
   const val=Number(amount.replace(',','.'));
   if(!Number.isFinite(val)||val<=0)return 'Het bedrag is nog in overleg.';
   const currency=val.toLocaleString('nl-NL',{style:'currency',currency:'EUR',minimumFractionDigits:val%1?2:0});
   return currency+' '+({year:'per jaar',month:'per maand',once:'eenmalig'}[unit])+' excl. btw.';
 };
 function reflect(f){
   const el=f.elements;
   const active=f.dataset.kind==='default'||el.active.value==='1', at=q('[data-till]',f);
   const p=q('[data-effect]',f);
   const policy=el.policy?.value;
   q('[data-rate]',f).hidden=!active||Boolean(policy&&policy!=='bill');
   const standard=q('[data-standard]',f);
   if(standard){
     standard.hidden=!active||policy!=='bill';
     if(!standard.hidden&&el.standard.checked)q('[data-rate]',f).hidden=true;
   }
   if(at)at.hidden=!active;
   if(!p)return;
   if(f.dataset.kind==='care'){
     const date=el.maintenance_until.value;
     const expired=date && date < new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam'}).format(new Date());
     const list=f.dataset.included;
     const valid=active&&!expired;
     const bundle=q('[data-bundle]',f);
     if(bundle){
       bundle.hidden=!valid;
       bundle.querySelector('input').disabled=!valid;
     }
     p.textContent=list?(valid?'Bij onderhoud inbegrepen · '+list+'.':'Opnieuw afspreken · '+list+'. Er komen geen automatische kosten bij.'):(valid?'Het onderhoudscontract is actief.':'Er is geen actief onderhoudscontract.');
     p.classList.toggle('warn',!!list&&!valid);
   }else{
     const review=active && policy==='care'&&f.dataset.care==='0';
     const effect={care:review?'Opnieuw afspreken. Geen actief onderhoud, dus geen automatische toeslag.':'Bij onderhoud inbegrepen. Geen extra kosten.',own:'De klant betaalt rechtstreeks aan de leverancier.',free:'Gratis voor de klant, ook zonder onderhoud.',bill:el.standard?.checked?displayPrice(String(+el.quoted_cents.value/100),el.quoted_period.value):displayPrice(el.price.value,el.period.value)};
     p.textContent=!active?'Inactief. De klant krijgt hiervoor geen kosten.':effect[policy];
     p.classList.toggle('warn',review);
   }
 }
 for(const config of all('.config')){
   reflect(config);
   config.addEventListener('input',()=>reflect(config));
   config.addEventListener('change',()=>reflect(config));
 }
 // Prijs tonen als (App\Support\Price::choices): each option previews the price with the amount and period being typed.
 // Only a preview of the server's words; without JavaScript the options show the saved amount.
 const PER={month:'per maand',year:'per jaar',once:'eenmalig'}, MONTHS={month:1,year:12};
 const BILLED={month:'maandelijks gefactureerd',year:'jaarlijks gefactureerd'};
 const euro=c=>'€ '+(c/100).toLocaleString('nl-NL',{minimumFractionDigits:c%100?2:0,maximumFractionDigits:2});
 const typedCents=raw=>{const m=/^\s*(\d{1,7})(?:[.,](\d{1,2}))?\s*$/.exec(raw||'');return m?Number(m[1])*100+Number((m[2]||'').padEnd(2,'0')):null;};
 function previewDisplay(select){
   const el=select.form.elements, period=el.period?.value, cents=typedCents(el.price?.value);
   const from=el.price_from?.checked&&cents!==null?'vanaf ':'';
   for(const option of select.options){
     const shown=option.value, converts=shown&&MONTHS[period]&&shown!==period;
     let detail='';
     if(cents!==null&&cents>0){
       if(converts)detail=from+euro(Math.round(cents*MONTHS[shown]/MONTHS[period]))+' '+PER[shown]+', '+BILLED[period];
       else if(shown&&!MONTHS[period])detail='niet bij eenmalig';
       else detail=from+euro(cents)+' '+PER[period];
     }
     option.textContent=option.dataset.label+(detail?' ('+detail+')':'');
   }
 }
 for(const select of all('select[data-price-display]')){
   const update=()=>previewDisplay(select);
   select.form.addEventListener('input',update);
   select.form.addEventListener('change',update);
   select.form.addEventListener('reset',()=>setTimeout(update));
 }
 for(const control of all('[data-open]')){
   control.setAttribute('aria-haspopup','dialog');
   control.setAttribute('aria-controls',control.dataset.open);
   // Safari does not focus a button on click; focusing it first lets the dialog hand focus back to it on close (R2 A11Y-13).
   control.addEventListener('click',()=>{if(document.activeElement!==control)control.focus({preventScroll:true});document.getElementById(control.dataset.open)?.showModal();});
 }
 // Dialogs never lose typed text (L4). A form dialog ignores backdrop clicks; ✕, Annuleren or Escape on a changed form
 // asks first (UX-20), and only a confirmed discard resets the form. Info sheets keep closing on a backdrop click.
 // A script that fills a form itself (a tile that preselects a product) dispatches 'mp:pristine' on that form, so the
 // filled state counts as the starting point (FP-18). The ⌘K palette holds a search, not work: it is not guarded (A11Y-5).
 const editable=f=>all('input:not([type=hidden]):not([type=submit]):not([type=button]),textarea,select',f);
 const snapshot=f=>JSON.stringify(editable(f).map(el=>el.type==='file'?el.files.length:(el.type==='checkbox'||el.type==='radio')?el.checked:el.value));
 const saved=new WeakMap();
 const remember=f=>saved.set(f,snapshot(f));
 const changed=d=>all('form',d).some(f=>saved.has(f)&&saved.get(f)!==snapshot(f));
 const discard=d=>{
   for(const f of all('form',d)){
    f.reset();
    if(f.classList.contains('config'))reflect(f);
    remember(f);
   }
 };
 let ask;
 const confirmDiscard=d=>{
   if(!ask){
    ask=document.createElement('dialog');
    ask.className='sp-discard';
    ask.setAttribute('aria-labelledby','sp-discard-title');
    ask.innerHTML='<div class="dialog-body"><h2 id="sp-discard-title">Wijzigingen weggooien?</h2><p>Wat je hebt getypt, gaat dan verloren.</p><div class="actions"><button type="button" class="pill" value="drop">Weggooien</button><button type="button" class="pill primary" value="keep" autofocus>Behouden</button></div></div>';
    document.body.append(ask);
    for(const b of all('button',ask))b.addEventListener('click',()=>ask.close(b.value));
   }
   ask.returnValue='keep';
   ask.onclose=()=>{
    if(ask.returnValue==='drop'){discard(d);d.close();}
    else editable(d).find(el=>el.offsetParent!==null)?.focus({preventScroll:true});
   };
   ask.showModal();
 };
 const leave=d=>changed(d)?confirmDiscard(d):d.close();
 for(const d of all('dialog')){
   const sheet=editable(d).length>0;
   if(!d.matches('[data-overzicht-palette]'))for(const f of all('form',d)){
     remember(f);
     f.addEventListener('mp:pristine',()=>remember(f));
   }
   for(const close of all('[data-close]',d))close.addEventListener('click',()=>leave(d));
   d.addEventListener('cancel',e=>{
     if(changed(d)){e.preventDefault();confirmDiscard(d);}
   });
   d.addEventListener('click',e=>{
    if(e.target!==d||sheet)return;
    const r=d.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();
   });
   // A dialog opens at its top, with the kicker, title and ✕ in view. Opening focuses the first field, which on a
   // landscape phone scrolled the sheet past them (FP-19); focus stays on that field, only the view goes back up.
   // WebKit scrolls to the focused field a frame later, so the view goes back up once more after the next paint.
   const top=()=>{d.scrollTop=0;for(const body of all('.dialog-body',d))body.scrollTop=0;};
   new MutationObserver(()=>{
     if(!d.open)return;
     top();
     requestAnimationFrame(()=>requestAnimationFrame(top));
   }).observe(d,{attributes:true,attributeFilter:['open']});
   d.addEventListener('close',()=>{
    for(const f of all('form',d))if(f.classList.contains('config'))reflect(f);
    const error=q('[role=alert]',d);
    if(error) error.hidden=true;
   });
 }
 for(const palette of all('.mp-palette')){
   const form=palette.closest('form'),summary=q('.mp-selected',palette),sample=q('.mp-sample',palette);
   const name=form.elements.namedItem('name');
   const reflectCover=()=>{
     const current=q('input:checked',palette);
     if(!current)return;
     summary.dataset.cover=sample.dataset.cover=current.value||summary.dataset.automatic;
     summary.lastElementChild.textContent=current.closest('label').lastElementChild.textContent;
     sample.lastElementChild.textContent=name.value.trim()||'Je bedrijfsnaam';
   };
   palette.addEventListener('change',reflectCover);
   name.addEventListener('input',reflectCover);
   palette.addEventListener('toggle',()=>{
     reflectCover();
     if(palette.open)palette.scrollIntoView({block:'nearest'});
   });
   form.addEventListener('reset',()=>{palette.open=false;queueMicrotask(reflectCover)});
   reflectCover();
 }
 // A sheet opened from a link (?nieuw=1, ?gegevens=1, ?licentie=…) drops those one-time parameters from the address, but
 // keeps the klantweergave (voorbeeld, rol, van): a reload or the next link then stays in the client's view.
 const settle=(hash='')=>{
   const keep=new URLSearchParams();
   for(const [key,value] of new URLSearchParams(location.search))if(['voorbeeld','rol','van'].includes(key))keep.append(key,value);
   const rest=keep.toString();
   history.replaceState(null,'',location.pathname+(rest?'?'+rest:'')+hash);
 };
 const errors=q('#errors');
 if(errors?.dataset.reopen){
   const d=document.getElementById(errors.dataset.reopen);
   if(d instanceof HTMLDialogElement){
     const values=JSON.parse(d.dataset.restore||'{}');
     for(const el of all('input:not([type=hidden]):not([type=file]), textarea, select',d)){
      if(!Object.hasOwn(values,el.name))continue;
      if(el.type==='radio'||el.type==='checkbox')el.checked=values[el.name]===el.value;
      else el.value=values[el.name]??'';
     }
     if(q('.config',d))reflect(q('.config',d));
     errors.hidden=true;
     d.showModal();
   }
 }else if(!errors&&new URLSearchParams(location.search).get('nieuw')==='1'&&q('#new-ticket')){
   q('#new-ticket').showModal();
   settle();
 }
 if(!errors&&new URLSearchParams(location.search).get('nieuw')==='1'&&q('#new-client')){
   q('#new-client').showModal();
   settle();
 }
 if(!errors&&new URLSearchParams(location.search).get('nieuw')==='1'&&q('#new-project')){
   q('#new-project').showModal();
   settle();
 }
 if(!errors&&new URLSearchParams(location.search).get('gegevens')==='1'&&q('#details')){
   q('#details').showModal();
   settle();
 }
 const product=new URLSearchParams(location.search).get('licentie');
 if(!errors&&!q('dialog[open]')&&product&&/^\d+$/.test(product)){
    const sheet=document.getElementById('license-'+product);
    if(sheet instanceof HTMLDialogElement){
      const trigger=q('[data-open="license-'+product+'"]');
      trigger?.focus({preventScroll:true});
      sheet.showModal();
      settle('#licenties');
    }
 }
 // Moneybird contact search in "Klant toevoegen" and Klantgegevens: a combobox like the ⌘K palette (overzicht.js).
 // Typing searches Moneybird (moneybird.search, debounced); picking a contact looks up that exact customer number
 // (moneybird.lookup), which binds it to the form; Pascal confirms with the checkbox. Only that number is submitted.
 for(const box of all('[data-lookup]')){
   const form=box.closest('form');
   const input=q('[role=combobox]',box), list=q('[role=listbox]',box);
   const number=form.elements.customer_number, proof=form.elements.moneybird_preview;
   const confirm=form.elements.moneybird_confirm, company=form.elements.namedItem('name');
   const find=q('[data-find]',box), panel=q('[data-contact]',box), result=q('[data-result]',box);
   const help=result.textContent.trim();
   const norm=value=>value.replace(/\s+/g,' ').trim();
   let found=[], options=[], active=-1, timer=0, searching=null, checking=null, last='', cache=null, autoName='';
   const say=(text,warn=false,keys='')=>{
     const parts=[document.createTextNode(text)];
     if(keys){
       const span=document.createElement('span');
       span.className='oz-keys';
       span.textContent=' '+keys;
       parts.push(span);
     }
     result.replaceChildren(...parts);
     result.classList.toggle('warn',warn);
   };
   const select=index=>{
     options.forEach((option,i)=>option.setAttribute('aria-selected',String(i===index)));
     active=index;
     if(index<0){
       input.removeAttribute('aria-activedescendant');
       return;
     }
     input.setAttribute('aria-activedescendant',options[index].id);
     options[index].scrollIntoView({block:'nearest'});
   };
   const close=()=>{
     list.replaceChildren();
     list.hidden=true;
     found=[];
     options=[];
     select(-1);
     input.setAttribute('aria-expanded','false');
   };
   // Forget the chosen contact: a new search or an edited field never keeps an earlier confirmation.
   const forget=()=>{
     checking?.abort();
     checking=null;
     number.value='';
     proof.value='';
     confirm.checked=false;
     confirm.required=false;
     panel.hidden=true;
     if(!box.dataset.dossier&&company&&company.value===autoName&&autoName){
       company.value='';
       company.dispatchEvent(new Event('input',{bubbles:true}));
     }
     autoName='';
   };
   const render=(data,query)=>{
     close();
     for(const contact of data.contacts||[]){
       const option=document.createElement('div');
       option.setAttribute('role','option');
       option.setAttribute('aria-selected','false');
       option.id='mb-option-'+options.length;
       const topic=document.createElement('span');
       topic.className='topic';
       const title=document.createElement('b');
       title.textContent=contact.name;
       const detail=document.createElement('small');
       detail.textContent=[contact.person,'Klantnummer '+contact.customer_number,contact.email,contact.city].filter(Boolean).join('\u00a0· ');
       topic.append(title,detail);
       if(contact.linked){
         const linked=document.createElement('small');
         linked.className='mb-linked';
         linked.textContent='Al gekoppeld aan '+contact.linked;
         topic.append(linked);
       }
       option.append(topic);
       // The field keeps focus (and the keyboard stays open on a phone) while a contact is clicked.
       option.addEventListener('mousedown',e=>e.preventDefault());
       option.addEventListener('click',()=>pick(contact));
       option.addEventListener('mousemove',()=>{if(options[active]!==option)select(options.indexOf(option));});
       list.append(option);
       found.push(contact);
       options.push(option);
     }
     if(!options.length){
       say('Niets gevonden voor “'+query+'”. Probeer een deel van de naam, het e-mailadres of het klantnummer.',true);
       return;
     }
     list.hidden=false;
     input.setAttribute('aria-expanded','true');
     select(0);
     const more=data.more?' Staat je klant er niet bij? Typ meer van de naam.':'';
     say((options.length===1?'1 contact gevonden.':options.length+' contacten gevonden.')+more,false,'Kies met de pijltjes en Enter.');
   };
   const search=async query=>{
     clearTimeout(timer);
     searching?.abort();
     searching=new AbortController();
     const {signal}=searching;
     say('Zoeken in Moneybird…');
     try{
       const url=new URL(box.dataset.search,location.href);
       url.searchParams.set('q',query);
       const response=await fetch(url,{headers:{Accept:'application/json'},credentials:'same-origin',redirect:'error',signal});
       const data=await response.json().catch(()=>({}));
       if(signal.aborted||norm(input.value)!==query)return;
       if(!response.ok){
         close();
         say(response.status===429?'Je zocht snel achter elkaar. Wacht een minuut en probeer het opnieuw.':(data.message||'Zoeken is niet gelukt. Controleer of je nog bent ingelogd en probeer het opnieuw.'),true);
         return;
       }
       cache={query,data};
       render(data,query);
     }catch{
       if(signal.aborted)return;
       close();
       say('Zoeken is niet gelukt. Controleer je verbinding en probeer het opnieuw.',true);
     }
   };
   const pick=async contact=>{
     clearTimeout(timer);
     searching?.abort();
     close();
     forget();
     input.removeAttribute('aria-invalid');
     input.value=contact.name;
     last=norm(input.value);
     number.value=contact.customer_number;
     checking=new AbortController();
     const {signal}=checking;
     say('Moneybird controleert '+contact.name+'…');
     try{
       const response=await fetch(box.dataset.lookup,{
         method:'POST',signal,credentials:'same-origin',redirect:'error',
         headers:{'Accept':'application/json','Content-Type':'application/json','X-CSRF-TOKEN':form.elements._token.value},
         body:JSON.stringify({customer_number:contact.customer_number,client_id:box.dataset.dossier||null})
       });
       const data=await response.json().catch(()=>({}));
       if(signal.aborted)return;
       if(!response.ok||!data.preview||data.customer_number!==contact.customer_number){
         number.value='';
         const error=response.status===422?data.errors?.customer_number?.[0]:null;
         say(error||(response.status===429?'Probeer het over een minuut opnieuw.':'Controleer of je nog bent ingelogd en probeer het opnieuw.'),true);
         input.setAttribute('aria-invalid','true');
         return;
       }
       proof.value=data.preview;
       if(!box.dataset.dossier&&company&&!company.value.trim()){
         autoName=data.name.slice(0,120);
         company.value=autoName;
         company.dispatchEvent(new Event('input',{bubbles:true}));
       }
       q('[data-company]',box).textContent=data.name;
       q('[data-city]',box).textContent=['Klantnummer '+data.customer_number,contact.email,data.city].filter(Boolean).join('\u00a0· ');
       panel.hidden=false;
       confirm.required=true;
       say(autoName?'Gevonden in Moneybird. De bedrijfsnaam is ingevuld. Controleer het contact en bevestig.':'Gevonden in Moneybird. Controleer het contact en bevestig.');
       confirm.focus({preventScroll:true});
       confirm.scrollIntoView({block:'nearest'});
     }catch{
       if(signal.aborted)return;
       number.value='';
       say('Controleren is niet gelukt. Controleer je verbinding en probeer het opnieuw.',true);
     }
   };
   const searchNow=()=>{
     const query=norm(input.value);
     if(query.length<2){
       close();
       input.setAttribute('aria-invalid','true');
       say('Typ minstens twee tekens van de naam, het e-mailadres of het klantnummer.',true);
       return;
     }
     last=query;
     if(cache?.query===query){
       render(cache.data,query);
       return;
     }
     search(query);
   };
   input.addEventListener('input',()=>{
     input.removeAttribute('aria-invalid');
     if(number.value||proof.value)forget();
     const query=norm(input.value);
     clearTimeout(timer);
     if(query===last)return;
     last=query;
     searching?.abort();
     if(query.length<2){
       close();
       say(query?'Typ minstens twee tekens.':help);
       return;
     }
     timer=setTimeout(()=>search(query),350);
   });
   input.addEventListener('keydown',e=>{
     if(e.isComposing)return;
     if(e.key==='ArrowDown'||e.key==='ArrowUp'){
       e.preventDefault();
       if(!options.length){
         if(!number.value)searchNow();
         return;
       }
       select((active+(e.key==='ArrowDown'?1:-1)+options.length)%options.length);
     }else if(e.key==='Enter'){
       // Enter never submits the client form from here: it picks the highlighted contact or searches.
       e.preventDefault();
       if(active>=0&&found[active])pick(found[active]);
       else if(!number.value)searchNow();
     }else if(e.key==='Escape'&&!list.hidden){
       // First Escape closes the list, the next one the dialog.
       e.preventDefault();
       e.stopPropagation();
       close();
     }
   });
   input.addEventListener('blur',()=>setTimeout(()=>{if(document.activeElement!==input)close();},120));
   find.addEventListener('click',()=>{
     input.focus();
     if(!number.value)searchNow();
   });
   confirm.addEventListener('change',()=>{
     if(confirm.checked&&result.classList.contains('warn'))say('Gevonden in Moneybird. Controleer het contact en bevestig.');
   });
   // A name in the field that was never picked would silently create an unlinked dossier: ask to pick or clear it.
   form.addEventListener('submit',e=>{
     if(norm(input.value)&&!proof.value){
       e.preventDefault();
       e.stopImmediatePropagation();
       close();
       input.setAttribute('aria-invalid','true');
       say(checking?'Even geduld: Moneybird controleert het contact nog.':'Kies een contact uit Moneybird, of maak het zoekveld leeg om zonder koppeling op te slaan.',true);
       input.focus();
     }
   });
   const restart=()=>{
     clearTimeout(timer);
     searching?.abort();
     close();
     forget();
     last='';
     cache=null;
     input.removeAttribute('aria-invalid');
     say(help);
   };
   form.addEventListener('reset',restart);
   form.closest('dialog')?.addEventListener('close',restart);
   if(box.hasAttribute('data-held')&&proof.value){
     // The server kept the checked contact after a validation error elsewhere in the form.
     last=norm(input.value);
     confirm.required=true;
     say('Gevonden in Moneybird. Controleer het contact en bevestig.');
   }else restart();
 }
 for(const access of all('[data-access-note]')){
   const dialog=access.closest('dialog');
   const role=q('select[name=role]',dialog);
   const rights={
     owner:'Deze persoon volgt projecten, kan bestellen en ziet bedragen, facturen en tickets.',
     finance:'Deze persoon kan alleen facturen bekijken en downloaden.',
     team:'Deze persoon ziet projecten, diensten en algemene tickets. Prijzen en facturen blijven afgeschermd.'
   };
   const updateRights=()=>{
      const number=access.dataset.number;
      const details=number&&['owner','finance'].includes(role.value)?' Het gaat om Moneybird-klant '+number+'.':'';
      access.textContent=(rights[role.value]||'Kies welke onderdelen van dit dossier iemand mag zien.')+details;
   };
   role.addEventListener('change',updateRights);
   dialog.addEventListener('close',updateRights);
   updateRights();
 }
 // Keep native selects for touch and keyboard use. Filter their actual options for iOS.
 const searchKey=value=>value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('nl');
 function setupSearch(label,filter){
   const input=q('input',label);
   label.hidden=false;
   input.addEventListener('keydown',e=>{if(e.key==='Enter')e.preventDefault()});
   input.addEventListener('input',()=>filter(searchKey(input.value)));
   label.closest('dialog')?.addEventListener('close',()=>filter(''));
 }
 for(const label of all('[data-options-for]')){
   const select=label.closest('form').elements.namedItem(label.dataset.optionsFor);
   const options=all('option',select).filter(o=>o.value).map(o=>({o,parent:o.parentNode,key:searchKey(o.text)}));
   const groups=all('optgroup',select);
   setupSearch(label,term=>{
      const previous=select.value;
      let count=0;
      for(const {o,parent,key} of options){
        if(key.includes(term)){parent.append(o);count++}
        else o.remove();
      }
      for(const group of groups){
        if(group.children.length)select.append(group);
        else group.remove();
      }
      select.value=previous;
      if(select.selectedIndex<0)select.value='';
      if(previous!==select.value)select.dispatchEvent(new Event('change',{bubbles:true}));
      q('small',label).textContent=!term?'':!count?'Geen resultaten.':count===1?'1 resultaat':count+' resultaten';
   });
 }
 // Dienst toevoegen (services-add): filter the Aanbod and the maandpakketten while typing; a group without a match hides.
 const pickFind=q('[data-pick-find]');
 if(pickFind){
   const rows=all('[data-pick-option]').map(row=>({row,key:searchKey(row.textContent)}));
   const groups=all('[data-pick-group]');
   setupSearch(pickFind,term=>{
     let count=0;
     for(const {row,key} of rows){row.hidden=!key.includes(term);if(!row.hidden)count++}
     for(const group of groups)group.hidden=!q('[data-pick-option]:not([hidden])',group);
     q('small',pickFind).textContent=!term?'':!count?'Niets gevonden. Kies Eigen dienst.':count===1?'1 dienst':count+' diensten';
   });
 }
 const extras=q('.mp-extra');
 if(extras){
   const fields=all('[data-company-option]',extras);
   const form=extras.closest('form'),summary=q('[data-granted]',form);
   const find=q('[data-company-find]',extras);
   if(find){
     const rows=fields.map(field=>({field,key:searchKey(q('span',field).textContent)}));
     setupSearch(find,term=>{
       for(const {field,key} of rows)field.hidden=!key.includes(term);
       q('[data-no-company]',extras).hidden=rows.some(row=>!row.field.hidden);
     });
   }
   for(const select of all('[data-previous-role]',extras)){
     select.value=select.dataset.previousRole;
     extras.open=true;
   }
   const count=()=>{
     const selected=fields.filter(field=>q('select',field).value);
     q('[data-extra-count]',extras).textContent=selected.length?' · '+selected.length+' gekozen':'';
     summary.hidden=!selected.length;
     summary.replaceChildren();
     for(const field of selected){
       const row=document.createElement('small');
       row.textContent=q('span',field).firstChild.textContent.trim()+' · '+q('select',field).selectedOptions[0].text;
       summary.append(row);
     }
   };
   extras.addEventListener('change',count);
   extras.closest('dialog').addEventListener('close',()=>{extras.open=false;count()});
   form.addEventListener('formdata',e=>{
     for(const field of all('select',extras))if(!field.value)e.formData.delete(field.name);
   });
   count();
 }
 const attach=q('#attach form');
 if(attach){
  const help=q('[data-attach-note]',attach);
  const action=q('[data-access-action]',attach);
  const original=help.textContent,standard=action.textContent;
  const sync=()=>{
   const account=attach.elements.account.value;
   const resume=account.startsWith('resume:');
   help.textContent=resume?'Deze login is uitgeschakeld. Bij herstel blijven alle eerdere bedrijven afgesloten.':
    account.startsWith('invite:')?'De bestaande uitnodigingslink geeft na activatie ook toegang tot dit bedrijf.':original;
   const email=attach.elements.account.selectedOptions[0]?.dataset.contact;
   action.textContent=!email?standard:resume?'Herstel de login van '+email+' en geef alleen toegang tot':'Geef '+email+' toegang tot';
   attach.elements.confirm.checked=false;
  };
  attach.elements.account.addEventListener('change',sync);
  attach.elements.role.addEventListener('change',sync);
  attach.closest('dialog').addEventListener('close',sync);
  sync();
 }
 // Copy link (A11Y-27): the result goes to its own live region below the row, created empty at load so screen readers
 // announce it. The button keeps its name, so the surrounding role=status section is not re-read on every click.
 for(const copy of all('[data-copy]')){
   const row=copy.closest('.copy')||copy.parentElement;
   const status=document.createElement('p');
   status.className='copy-status';
   status.setAttribute('role','status');
   row.after(status);
   const say=text=>{status.textContent='';requestAnimationFrame(()=>{status.textContent=text;});};
   copy.addEventListener('click',async ()=>{
     const input=copy.previousElementSibling;
     try{await navigator.clipboard.writeText(input.value);say('Gekopieerd');}
     catch{input.focus();input.select();say(/Mac|iP(hone|ad)/.test(navigator.platform)?'Kopiëren lukte niet. De link is geselecteerd: kopieer met ⌘ C.':'Kopiëren lukte niet. De link is geselecteerd: kopieer met Ctrl C.');}
   });
 }
 // Toast (A11Y-2): the role=status region is empty in the HTML, so the message is announced when it is inserted.
 // It stays at least 20 s, pauses while the pointer or focus is on it, and has its own close button.
 const toast=q('[data-toast]');
 if(toast){
   const text=q('[data-toast-text]',toast),close=q('[data-toast-close]',toast),source=q('template[data-toast-message]',toast);
   let timer=0,left=20000,started=0,held=false;
   const hide=()=>{
     clearTimeout(timer);
     if(toast.contains(document.activeElement))q('#main')?.focus({preventScroll:true});
     toast.hidden=true;
   };
   const run=()=>{started=Date.now();timer=setTimeout(hide,left)};
   const hold=()=>{if(held)return;held=true;clearTimeout(timer);left=Math.max(4000,left-(Date.now()-started))};
   const release=()=>{if(!held||toast.matches(':hover')||toast.contains(document.activeElement))return;held=false;run()};
   toast.addEventListener('pointerenter',hold);
   toast.addEventListener('pointerleave',release);
   toast.addEventListener('focusin',hold);
   toast.addEventListener('focusout',()=>setTimeout(release));
   close.addEventListener('click',hide);
   setTimeout(()=>{
     text.textContent=source.content.textContent.trim();
     close.hidden=false;
     toast.classList.add('is-shown');
     run();
   },120);
 }
 window.addEventListener('pageshow',e=>{if(e.persisted && q('#app'))location.reload()});
})();
(() => {
 const care=document.querySelector('[data-maintenance]');
 const included=document.querySelectorAll('[data-needs-care]');
 function applyCare(){
   for(const box of included){
     box.disabled=!care?.checked;
     if(box.disabled)box.checked=false;
   }
 }
 applyCare();
 care?.addEventListener('change',applyCare);
 document.querySelector('#assign')?.addEventListener('close',applyCare);
 const template=document.querySelector('[data-hour-template]');
 template?.addEventListener('change',()=>{
   const selected=template.selectedOptions[0];
   const form=template.form.elements;
   form.hours.value=selected.value;
   form.price.value=selected.dataset.price||'';
   form.valid_until.value=selected.dataset.end||'';
 });
 const more=document.querySelector('[data-color-row]');
 if(more){
   const hidden=()=>more.parentElement.querySelector('.rate[hidden]');
   more.hidden=!hidden();
   more.addEventListener('click',()=>{
     const row=hidden();
     if(!row)return;
     row.hidden=false;
     row.querySelector('input').focus();
     more.hidden=!hidden();
   });
 }
 const copied=document.querySelector('#copied');
 for(const item of document.querySelectorAll('[data-hex]')){
   item.addEventListener('click',async()=>{
     try{
       await navigator.clipboard.writeText(item.dataset.hex);
       copied.textContent=item.dataset.hex+' gekopieerd';
     }catch{
       const range=document.createRange(),selection=getSelection();
       range.selectNodeContents(item.querySelector('small'));
       selection.removeAllRanges();selection.addRange(range);
       copied.textContent='Kopieer de geselecteerde kleurcode';
     }
   });
 }
})();
(() => {
 const nav=document.querySelector('[data-store-nav]');
 if(nav){
   const links=[...nav.querySelectorAll('[data-section]')];
   const sections=links.map(link=>document.getElementById(link.dataset.section)).filter(Boolean);
   let waiting=false;
   const update=()=>{
     waiting=false;
     let current=sections[0];
     for(const section of sections)if(section.getBoundingClientRect().top<=innerHeight*.38)current=section;
     for(const link of links){
       if(link.dataset.section===current?.id)link.setAttribute('aria-current','true');
       else link.removeAttribute('aria-current');
     }
   };
   addEventListener('scroll',()=>{if(!waiting){waiting=true;requestAnimationFrame(update)}},{passive:true});
   update();
 }
 const form=document.querySelector('[data-print-form]');
 if(!form)return;
 const list=document.getElementById('print-formats');
 const options=[...list.options].map(option=>option.cloneNode());
 const sync=()=>{
   const product=form.querySelector('[name="print[product]"]:checked')?.value;
   list.replaceChildren(...options.filter(option=>!product||option.dataset.product===product).map(option=>option.cloneNode()));
 };
 form.addEventListener('change',e=>{if(e.target.name==='print[product]')sync()});
 form.addEventListener('reset',()=>setTimeout(sync));
 for(const tile of document.querySelectorAll('[data-pick]')){
   tile.addEventListener('click',()=>{
     const choice=form.querySelector('[name="print[product]"][value="'+tile.dataset.pick+'"]');
     if(choice){choice.checked=true;sync();form.dispatchEvent(new Event('mp:pristine'))}
   });
 }
 sync();
})();
(() => {
 const method=document.querySelector('[data-invite-method]');
 if(!method)return;
 const submit=method.form.querySelector('button[type=submit]');
 method.addEventListener('change',()=>{
   submit.firstChild.textContent=method.value==='1'?'Uitnodiging versturen ':'Maak link ';
 });
})();
