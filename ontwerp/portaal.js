(() => {
 'use strict';
 const q=(s,el=document)=>el.querySelector(s);
 const all=(s,el=document)=>Array.from(el.querySelectorAll(s));
 // An invitation link keeps its key behind the #, so it never reaches a server log. Hand it to the page that checks it.
 const invite=q('[data-invitation]');
 if(invite && /^#[a-f0-9]{64}$/.test(location.hash)){
   invite.value=location.hash.slice(1);
   history.replaceState(null,'',location.pathname);
   const wait=q('[data-invitation-wait]');
   if(wait){wait.hidden=false;q('[data-invitation-ask]').hidden=true;}
   invite.form.submit();
 }
 // An amount as it is typed, in cents: "89,50", "1450" and "1.450,00", as Offer::centsFrom() reads it.
 const typedCents=raw=>{
   const said=(raw||'').trim(), m=/^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(said)?said.replaceAll('.',''):said);
   return m?Number(m[1])*100+Number((m[2]||'').padEnd(2,'0')):null;
 };
 const displayPrice=(amount,unit)=>{
   const val=(typedCents(amount)??0)/100;
   if(val<=0)return 'Het bedrag is nog in overleg.';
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
   // Voor welke websites (partials/license-sites): only asked while the licence is on, and then at least one.
   const where=q('[data-sites]',f);
   if(where){
     where.hidden=!active;
     const boxes=all('input[type=checkbox]:enabled',where);
     boxes[0]?.setCustomValidity(active&&!boxes.some(box=>box.checked)?'Kies minstens één website.':'');
   }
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
 // Klant toevoegen and Klantgegevens: a part that a choice takes out of the form (portaal.css) is not sent and never blocks
 // saving. "Eigen bedrijf" has no invoices, contact person or invitation, and without maintenance there is no price. "Nu
 // uitnodigen" goes to the contact person, so that address has to be there.
 for(const own of all('[type=checkbox][name=own]')){
   const form=own.form, parts=all('.mb-lookup,.contact-part,.invite-now',form), terms=q('.setup-terms',form);
   const fit=()=>{
     for(const part of parts)part.disabled=own.checked;
     if(terms)terms.disabled=own.checked||form.elements.setup.value==='none';
     form.elements.contact_email.required=!own.checked&&form.elements.login?.value==='now';
   };
   form.addEventListener('change',fit);
   form.addEventListener('reset',()=>queueMicrotask(fit));
   fit();
 }
 // Prijs tonen als (App\Support\Price::choices): each option previews the price with the amount and period being typed.
 // Only a preview of the server's words; without JavaScript the options show the saved amount.
 const PER={month:'per maand',year:'per jaar',once:'eenmalig'}, MONTHS={month:1,year:12};
 const BILLED={month:'maandelijks gefactureerd',year:'jaarlijks gefactureerd'};
 const euro=c=>'€ '+(c/100).toLocaleString('nl-NL',{minimumFractionDigits:c%100?2:0,maximumFractionDigits:2});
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
 // What opens a sheet, and the sheets themselves, are bound once; a script that puts some on the page later says so (mp:added, below).
 const bound=new WeakSet();
 const opens=control=>{
   if(bound.has(control))return;
   bound.add(control);
   control.setAttribute('aria-haspopup','dialog');
   control.setAttribute('aria-controls',control.dataset.open);
   // Safari does not focus a button on click; focusing it first lets the dialog hand focus back to it on close (R2 A11Y-13).
   // A link that opens a sheet (an invoice row) is a real link without JavaScript; with it, the sheet opens in place.
   control.addEventListener('click',e=>{if(control.matches('a[href]')&&document.getElementById(control.dataset.open))e.preventDefault();if(document.activeElement!==control)control.focus({preventScroll:true});document.getElementById(control.dataset.open)?.showModal();});
 };
 for(const control of all('[data-open]'))opens(control);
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
 const dress=d=>{
   if(bound.has(d))return;
   bound.add(d);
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
 };
 for(const d of all('dialog'))dress(d);
 // Rows and sheets that a script put on the page (dashboard.js): they open, close and guard what was typed like all others.
 document.addEventListener('mp:added',()=>{for(const control of all('[data-open]'))opens(control);for(const d of all('dialog'))dress(d);});
 for(const palette of all('.mp-palette')){
   const form=palette.closest('form'),summary=q('.mp-selected',palette),sample=q('.mp-sample',palette);
   const name=form.elements.namedItem('name'),own=q('input[type=color]',palette),mine=q('[name=cover_colour][value=own]',palette);
   const colours=all('.mp-tint',palette),drawings=all('.mp-drawings [data-cover]',palette),look=input=>q('.mp-tint',input.closest('label'));
   // What a colour of his own becomes, asked once per colour. The page has the one it opened with (data-tint="cover-own").
   const made=new Map([[own.value,{}]]);
   const dye=(el,as,tint)=>{
     if(as)el.dataset.tint=as;else delete el.dataset.tint;
     for(const [property,value] of [['--paper-color',tint.paper],['--paint',tint.ink],['--lines',tint.line]])
       if(value)el.style.setProperty(property,value);else el.style.removeProperty(property);
   };
   let asking=false;
   const ask=async()=>{
     if(asking)return;
     asking=true;
     await new Promise(done=>setTimeout(done,90));
     const colour=own.value,url=new URL(palette.dataset.tints,location.href);
     url.searchParams.set('kleur',colour);
     try{
       const answer=await fetch(url,{headers:{Accept:'application/json'}});
       made.set(colour,answer.ok?await answer.json():null);
     }catch{made.set(colour,null);}
     asking=false;
     reflectCover();
   };
   const reflectCover=()=>{
     const drawing=q('[name=cover]:checked',palette),colour=q('[name=cover_colour]:checked',palette);
     if(!drawing||!colour)return;
     for(const el of [summary,sample,...colours])el.dataset.cover=drawing.value||summary.dataset.automatic;
     summary.lastElementChild.textContent=[drawing,colour].filter(input=>input.value).map(input=>input.closest('label').lastElementChild.textContent).join(' · ')||'Automatisch';
     sample.lastElementChild.textContent=name.value.trim()||'Je bedrijfsnaam';
     const tint=made.get(own.value);
     if(tint===undefined)ask();
     if(tint)dye(look(mine),'cover-own',tint);
     if(tint||colour!==mine)for(const el of [summary,sample,...drawings])dye(el,look(colour).dataset.tint,colour===mine?tint:{});
   };
   palette.addEventListener('change',reflectCover);
   own.addEventListener('input',()=>{mine.checked=true;reflectCover();});
   // Choosing "Eigen kleur" with a finger or the mouse opens the colours right away; the keyboard goes on to the field itself.
   mine.addEventListener('click',e=>{if(e.detail)own.click();});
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
 // A sheet the server opened for a browser without JavaScript (x-modal open): from here showModal() opens it.
 const asked=all('dialog[open]');
 for(const d of asked)d.removeAttribute('open');
 const errors=q('#errors');
 if(errors?.dataset.reopen){
   const d=document.getElementById(errors.dataset.reopen);
   if(d instanceof HTMLDialogElement){
     const values=JSON.parse(d.dataset.restore||'{}');
     for(const el of all('input:not([type=hidden]):not([type=file]), textarea, select',d)){
      if(!Object.hasOwn(values,el.name))continue;
      // A choice that is empty ("Automatisch") comes back as null.
      if(el.type==='radio'||el.type==='checkbox')el.checked=(values[el.name]??'')===el.value;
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
 // Any other sheet a link asks for, when that link was opened in a new tab: a click on the page itself opens it without an address.
 if(!errors&&asked[0]&&!q('dialog[open]'))asked[0].showModal();
 // Moneybird contact search in "Klant toevoegen" and Klantgegevens: a combobox like the ⌘K palette (overzicht.js).
 // Typing searches Moneybird (moneybird.search, debounced); picking a contact looks up that exact customer number
 // (moneybird.lookup), which binds it to the form; Pascal confirms with the checkbox. Only that number is submitted.
 for(const box of all('[data-lookup]')){
   const form=box.closest('form');
   const input=q('[role=combobox]',box), list=q('[role=listbox]',box);
   const number=form.elements.customer_number, proof=form.elements.moneybird_preview;
   const confirm=form.elements.moneybird_confirm;
   const find=q('[data-find]',box), panel=q('[data-contact]',box), result=q('[data-result]',box);
   const help=result.textContent.trim();
   const norm=value=>value.replace(/\s+/g,' ').trim();
   let found=[], options=[], active=-1, timer=0, searching=null, checking=null, last='', cache=null;
   // What picking a contact filled in, so another contact can replace it. Never over something that was typed.
   const auto=new Map();
   const put=(field,value)=>{
     field.value=value;
     field.dispatchEvent(new Event('input',{bubbles:true}));
   };
   const fill=(name,value)=>{
     const field=form.elements.namedItem(name);
     if(!field||!value||field.value.trim())return;
     put(field,value.slice(0,field.maxLength>0?field.maxLength:undefined));
     auto.set(name,field.value);
   };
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
     for(const [name,value] of auto){
       const field=form.elements.namedItem(name);
       if(field.value===value)put(field,'');
     }
     auto.clear();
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
       for(const [name,value] of [['name',data.name],['website',data.website],['contact_name',data.person],['contact_email',data.email],['contact_phone',data.phone],['kvk_number',data.kvk]])fill(name,value);
       q('[data-company]',box).textContent=data.name;
       q('[data-city]',box).textContent=['Klantnummer '+data.customer_number,contact.email,data.city].filter(Boolean).join('\u00a0· ');
       panel.hidden=false;
       confirm.required=true;
       say('Gevonden in Moneybird. '+(auto.size?'Wat leeg was, is ingevuld'+(auto.has('website')?' (de website komt uit het e-mailadres)':'')+'. ':'')+'Controleer het contact en bevestig.');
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
 // A select of maandpakketten (partials/package-notes): what is in the chosen one stays under it, the others hide.
 for(const notes of all('[data-plans]')){
   const form=notes.closest('form'), {plan}=form.elements, rows=all('[data-plan]',notes);
   const show=()=>{
     for(const row of rows)row.hidden=row.dataset.plan!==plan.value;
     notes.hidden=!rows.some(row=>!row.hidden);
   };
   form.addEventListener('change',show);
   form.addEventListener('reset',()=>setTimeout(show));
   show();
 }
 // Dienst toevoegen (services-add): filter the Aanbod and the maandpakketten while typing; a group without a match hides.
 const pickFind=q('[data-pick-find]');
 if(pickFind){
   const rows=all('[data-pick-option]').map(row=>({row,key:searchKey(row.textContent)}));
   const groups=all('[data-pick-group]');
   const none=pickFind.dataset.pickFind||'Kies Eigen dienst.',[one,more]=(pickFind.dataset.pickWords||'dienst diensten').split(' ');
   setupSearch(pickFind,term=>{
     let count=0;
     for(const {row,key} of rows){row.hidden=!key.includes(term);if(!row.hidden)count++}
     for(const group of groups)group.hidden=!q('[data-pick-option]:not([hidden])',group);
     q('small',pickFind).textContent=!term?'':!count?'Niets gevonden. '+none:count===1?'1 '+one:count+' '+more;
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
 const announce=toast=>{
   if(!toast)return;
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
 };
 announce(q('[data-toast]'));
 // A form that was sent in the background has a message too: the script put it on the page (communicatie-versturen.js).
 document.addEventListener('mp:toast',()=>announce(q('[data-toast]')));
 window.addEventListener('pageshow',e=>{if(e.persisted && q('#app'))location.reload()});
 {
 // Afspraken → Kies een moment: how long, the day and the time switch in place. Every length and day is already on the
 // page (partials/meeting-pick); without JavaScript they are links and one form. A panel that is not shown is disabled
 // and loses its choice, so only the time you see can be sent. The address follows the choice, for a reload or a share.
 for(const pick of all('[data-av-pick]')){
   const form=q('.av-form-pick',pick);
   if(!form)continue;
   const length=form.elements.namedItem('duration'),then=q('.av-then',pick),chosen=q('[data-av-chosen]',pick);
   const panels=all('[data-av-panel]',pick),calendars=all('[data-av-cal]',pick);
   const stacked=matchMedia('(max-width: 899px)'),still=matchMedia('(prefers-reduced-motion: reduce)');
   const summarize=()=>{
     const picked=q('[data-av-panel]:not([disabled]) input[name=start]:checked',pick);
     chosen.hidden=!picked;
     q('span',chosen).textContent=picked?picked.dataset.avSummary:'';
   };
   const show=(minutes,day)=>{
     const calendar=calendars.find(c=>c.dataset.avCal===minutes)||calendars[0];
     const days=all('[data-av-day]',calendar).map(a=>a.dataset.avDay);
     if(!days.includes(day))day=days[0];
     for(const c of calendars)c.hidden=c!==calendar;
     for(const a of all('[data-av-length]',pick))a.dataset.avLength===minutes?a.setAttribute('aria-current','true'):a.removeAttribute('aria-current');
     for(const a of all('[data-av-day]',calendar))a.dataset.avDay===day?a.setAttribute('aria-current','date'):a.removeAttribute('aria-current');
     let open=null;
     for(const panel of panels){
       const on=panel.dataset.avPanel===minutes+'|'+day;
       if(!on)for(const radio of all('input:checked',panel))radio.checked=false;
       panel.hidden=panel.disabled=!on;
       if(on)open=panel;
     }
     then.hidden=!open;
     length.value=minutes;
     const url=new URL(location.href);
     url.searchParams.set('duur',minutes);
     day?url.searchParams.set('dag',day):url.searchParams.delete('dag');
     history.replaceState(history.state,'',url.pathname+url.search+'#kies');
     summarize();
     return open;
   };
   pick.addEventListener('click',e=>{
     const link=e.target.closest('a[data-av-length],a[data-av-day]');
     if(!link||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button)return;
     e.preventDefault();
     const day=q('[data-av-cal]:not([hidden]) [data-av-day][aria-current]',pick)?.dataset.avDay;
     const open=link.dataset.avLength?show(link.dataset.avLength,day):show(length.value,link.dataset.avDay);
     // On a phone the times are under the calendar: bring them up after picking a day.
     if(link.dataset.avDay&&open&&stacked.matches)open.scrollIntoView({behavior:still.matches?'auto':'smooth',block:'start'});
   });
   pick.addEventListener('change',e=>{if(e.target.name==='start')summarize();});
   summarize();
 }
 // Agenda → Beschikbaarheid: Ochtend, Middag and Hele dag fill Van and Tot, and a line says how many start times a client
 // gets per day. + on a weekday opens the sheet with only that day ticked; the other openers open it with none.
 for(const form of all('.av-form')){
   const opens=form.elements.namedItem('opens'),closes=form.elements.namedItem('closes'),count=q('[data-av-count]',form),presets=q('[data-av-presets]',form);
   if(!opens||!closes)continue;
   const grid=Number(form.dataset.grid)||15;
   const minute=value=>{const [h,m]=String(value).split(':').map(Number);return h*60+m;};
   const update=()=>{
     const span=minute(closes.value)-minute(opens.value);
     const lengths=all('[name="durations[]"]:checked',form).map(box=>Number(box.value)).filter(minutes=>span>=minutes);
     const parts=lengths.map((minutes,i)=>{const n=Math.floor((span-minutes)/grid)+1;return n+(i?'':n===1?' begintijd':' begintijden')+' van '+minutes+' min';});
     count.hidden=!parts.length;
     count.textContent=parts.length?'Per dag zijn dat '+parts.join(' en ')+'.':'';
     for(const button of all('[data-av-preset]',form))button.setAttribute('aria-pressed',String(button.dataset.avPreset===opens.value+'-'+closes.value));
   };
   if(presets){
     presets.hidden=false;
     presets.addEventListener('click',e=>{
       const button=e.target.closest('[data-av-preset]');
       if(!button)return;
       [opens.value,closes.value]=button.dataset.avPreset.split('-');
       update();
     });
   }
   form.addEventListener('input',update);
   form.addEventListener('change',update);
   form.addEventListener('reset',()=>setTimeout(update));
   update();
 }
 for(const opener of all('[data-av-weekday]')){
   opener.addEventListener('click',()=>{
     const form=q('#'+opener.dataset.open+' form');
     if(!form)return;
     const kind=q('[name=kind][value=weekly]',form);
     if(opener.dataset.avWeekday&&kind)kind.checked=true;
     for(const box of all('[name="weekdays[]"]',form))box.checked=box.value===opener.dataset.avWeekday;
     form.dispatchEvent(new Event('change'));
     form.dispatchEvent(new Event('mp:pristine'));
   });
 }
 }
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
