/* L4 · Support & communicatie: file picker preview, newest message in view, reply/note switch, drafts. data-support-* hooks only. */
(() => {
 'use strict';
 const q=(s,el=document)=>el.querySelector(s);
 const all=(s,el=document)=>Array.from(el.querySelectorAll(s));

 // Attachments (UX-16): an image opens full size in the #sp-view dialog instead of downloading. The dialog is
 // rendered once by partials/ticket-files and moved to <body>, so a chat bubble's colours don't reach it.
 // A modified click (new tab, new window) keeps the link: it opens the sandboxed preview.
 const view=document.getElementById('sp-view');
 if(view){
   document.body.append(view);
   const image=q('[data-sp-view-image]',view),get=q('[data-sp-view-get]',view),title=q('h2',view);
   let opener=null;
   for(const link of all('[data-sp-view]')){
     link.setAttribute('aria-haspopup','dialog');
     link.setAttribute('aria-controls','sp-view');
     link.addEventListener('click',e=>{
       if(e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
       e.preventDefault();
       const name=q('.sp-file-name b',link)?.textContent.trim()||'Bijlage';
       title.textContent=name;
       image.alt='Voorbeeld van '+name;
       image.src=link.dataset.spView;
       get.href=link.dataset.spView;
       get.download=name;
       get.setAttribute('aria-label',name+' downloaden');
       opener=link;
       view.showModal();
     });
   }
   // Safari does not focus a clicked link, so closing would leave focus on the page: go back to the thumbnail.
   view.addEventListener('close',()=>{image.removeAttribute('src');opener?.focus({preventScroll:true});});
 }

 // File picker: show what was chosen, let every file go again and stop files the server will refuse anyway.
 const types=['image/png','image/jpeg','image/webp','application/pdf'];
 const size=bytes=>bytes>=1048576?(bytes/1048576).toLocaleString('nl-NL',{maximumFractionDigits:1})+' MB':Math.max(1,Math.round(bytes/1024))+' kB';
 // Only a DataTransfer can change which files an input holds; an older browser keeps the plain picker, without a cross.
 const hold=files=>{const data=new DataTransfer();for(const file of files)data.items.add(file);return data.files;};
 const holds=(()=>{try{return hold([]).length===0;}catch{return false;}})();
 const same=(a,b)=>a.name===b.name&&a.size===b.size&&a.lastModified===b.lastModified;
 // aria-invalid is "true" or absent (an empty value counts as false). A server error stays until the user picks again.
 for(const input of all('[data-support-files]')){
   const list=document.getElementById(input.getAttribute('aria-describedby').split(' ')[0]);
   const error=document.getElementById(input.id+'-error');
   const cross=holds?q('[data-support-file-drop]',input.closest('.sp-attach'))?.content.firstElementChild:null;
   const maxFiles=Number(input.dataset.maxFiles)||5, maxBytes=(Number(input.dataset.maxKb)||10240)*1024;
   const wrong=file=>!types.includes(file.type)||/\.svg$/i.test(file.name), big=file=>file.size>maxBytes;
   let stale=false, files=[];
   const check=()=>{
     const bad=files.find(file=>wrong(file)||big(file));
     const problem=files.length>maxFiles?'Kies maximaal '+maxFiles+' bestanden.':!bad?'':wrong(bad)?bad.name+' is geen PNG, JPG, WebP of pdf.':bad.name+' is groter dan '+Math.round(maxBytes/1048576)+' MB.';
     input.setCustomValidity(problem);
     if(problem)input.setAttribute('aria-invalid','true');
     else if(!error||stale)input.removeAttribute('aria-invalid');
   };
   // One file goes, the others stay as they are. The focus moves to the cross beside it, or back to the picker.
   const drop=(file,item)=>{
     files=files.filter(other=>other!==file);
     input.files=hold(files);
     const beside=item.nextElementSibling||item.previousElementSibling;
     item.remove();
     check();
     (beside?q('button',beside):input).focus();
   };
   const show=()=>{
     list.replaceChildren(...files.map(file=>{
       const item=document.createElement('li');
       const name=document.createElement('span'), note=document.createElement('small');
       name.textContent=file.name;
       note.textContent=wrong(file)?'niet toegestaan':big(file)?'te groot':size(file.size);
       item.classList.toggle('is-alert',wrong(file)||big(file));
       item.append(name,note);
       if(cross){
         const button=cross.cloneNode(true);
         button.setAttribute('aria-label',file.name+' weghalen');
         button.addEventListener('click',()=>drop(file,item));
         item.append(button);
       }
       return item;
     }));
     check();
   };
   input.addEventListener('change',()=>{
     const picked=Array.from(input.files);
     // Picking again adds: a phone camera hands over one photo at a time.
     files=holds?[...files.filter(file=>!picked.some(other=>same(file,other))),...picked]:picked;
     if(holds)input.files=hold(files);
     if(error&&!stale){
       stale=true;
       error.hidden=true;
       input.setAttribute('aria-describedby',input.getAttribute('aria-describedby').split(' ').filter(id=>id!==error.id).join(' '));
     }
     show();
   });
   const start=()=>{files=Array.from(input.files);show();};
   input.form?.addEventListener('reset',()=>queueMicrotask(start));
   start();
 }

 // Conversation: arriving through a fragment or "Nieuw" brings the newest message into view. With a reply that was not sent
 // yet (partials/unsent) the browser goes to that form itself.
 const talk=q('.sp-thread .conversation');
 if(talk){
   const target=location.hash.startsWith('#bericht-')?document.getElementById(location.hash.slice(1)):null;
   const newest=talk.lastElementChild;
   const focusTo=target||(['#nieuw','#reacties'].includes(location.hash)&&!q('[data-unsent]')?newest:null);
   if(focusTo&&!q('[aria-invalid=true]',talk.parentElement)){
     requestAnimationFrame(()=>{
       focusTo.scrollIntoView({block:'start'});
       if(location.hash!=='#reacties')focusTo.focus({preventScroll:true});
     });
   }
 }

 // Reply or internal note: one switch, both forms stay plain forms without JavaScript.
 const tabs=q('[data-support-tabs]');
 if(tabs){
   const buttons=all('[role=tab]',tabs);
   const select=(button,focus)=>{
     for(const other of buttons){
       const on=other===button;
       other.setAttribute('aria-selected',String(on));
       other.tabIndex=on?0:-1;
       document.getElementById(other.getAttribute('aria-controls')).hidden=!on;
     }
     if(focus)button.focus();
   };
   tabs.hidden=false;
   select(buttons.find(b=>b.getAttribute('aria-selected')==='true')||buttons[0],false);
   for(const button of buttons){
     button.addEventListener('click',()=>select(button,false));
     // Arrows move round; Home and End go to the first and last tab (A11Y-25, the APG tabs pattern).
     button.addEventListener('keydown',e=>{
       const at=buttons.indexOf(button);
       const to={ArrowRight:(at+1)%buttons.length,ArrowLeft:(at+buttons.length-1)%buttons.length,Home:0,End:buttons.length-1}[e.key];
       if(to===undefined||e.altKey||e.ctrlKey||e.metaKey)return;
       e.preventDefault();
       select(buttons[to],true);
     });
   }
   if(location.hash==='#notitie')select(buttons[1],false);
 }

 // Drafts: typed text survives a reload, a failed post and an expired session (QA-4, contract C4). Sending only marks the
 // draft as sent; the next page clears it once the post is confirmed: "#bericht-N" on the ticket it was posted to, or the
 // success toast. Passing the login page means the post did not land, so after that only "#bericht-N" confirms it.
 // Errors, getting back to the form, or three hours drop the mark and keep the draft. A confirmed discard clears it.
 let store;
 try{store=window.sessionStorage;store.getItem('x');}catch{store=null;}
 const SENT='mp-draft:sent';
 // Drafts belong to the signed-in person (R2 A11Y-3): the key carries their id, so on a shared computer the next person
 // never gets someone else's text, and "Uitloggen" removes every draft of this tab. So does what the editor of Communicatie
 // keeps: that stands in localStorage, because there it survives a closed tab.
 const owner=q('#app')?.dataset.draftOwner||'';
 const keyOf=form=>'mp-draft:'+(owner?owner+':':'')+form.dataset.supportDraft;
 for(const out of all('form[data-logout]'))out.addEventListener('submit',()=>{
   for(const place of ['sessionStorage','localStorage'])try{
     for(const key of Object.keys(window[place]))if(key.startsWith('mp-draft:'))window[place].removeItem(key);
   }catch{/* this browser keeps nothing */}
 });
 if(store){
   let sent=null;
   try{sent=JSON.parse(store.getItem(SENT)||'null');}catch{sent=null;}
   if(sent&&typeof sent.key==='string'&&sent.key.startsWith('mp-draft:')){
     const here=location.pathname,to=String(sent.action||'');
     const landed=/^#bericht-\d+$/.test(location.hash)&&to!==''&&(here.startsWith(to)||to.startsWith(here));
     const toast=!sent.interrupted&&!!q('[data-toast]')&&!q('#errors');
     const back=all('[data-support-draft]').some(form=>keyOf(form)===sent.key);
     if(landed||toast){store.removeItem(sent.key);store.removeItem(SENT);}
     else if(!q('#app')){sent.interrupted=true;store.setItem(SENT,JSON.stringify(sent));}
     else if(q('#errors')||back||!(Date.now()-sent.at<108e5))store.removeItem(SENT);
   }
 }
 for(const form of all('[data-support-draft]')){
   if(!store)break;
   const key=keyOf(form);
   const fields=all('[data-support-keep]',form);
   let draft={};
   try{draft=JSON.parse(store.getItem(key)||'{}')||{};}catch{draft={};}
   for(const field of fields){
     if(!field.value&&typeof draft[field.name]==='string')field.value=draft[field.name];
   }
   const save=()=>{
     const data={};
     for(const field of fields)if(field.value.trim())data[field.name]=field.value;
     if(Object.keys(data).length)store.setItem(key,JSON.stringify(data));else store.removeItem(key);
   };
   form.addEventListener('input',save);
   form.addEventListener('submit',()=>{
     store.setItem(SENT,JSON.stringify({key,at:Date.now(),action:new URL(form.action,location.href).pathname}));
     // Tells the server this text is kept in the browser: only then may an expired session promise it (R2 A11Y-1).
     if(!form.elements._draft){const mark=document.createElement('input');mark.type='hidden';mark.name='_draft';mark.value='1';form.append(mark);}
   });
   form.addEventListener('reset',()=>store.removeItem(key));
 }

 // Filters that apply on choice (the search button still submits without JavaScript).
 for(const select of all('[data-support-submit]'))select.addEventListener('change',()=>select.form.requestSubmit());

 // Aanvragen: an archived request is a closed <details>; open it when a link or redirect points at it.
 const reveal=()=>{
   const id=decodeURIComponent(location.hash.slice(1));
   const target=id&&document.getElementById(id);
   if(target instanceof HTMLDetailsElement&&!target.open){
     target.open=true;
     target.scrollIntoView({block:'start'});
   }
 };
 reveal();
 window.addEventListener('hashchange',reveal);

 // "Voorstel sturen": ?voorstel=1 opens the dialog (the dossier links here), unless a failed submit reopens it already.
 const proposal=q('dialog#proposal');
 if(proposal&&!q('#errors')&&new URLSearchParams(location.search).get('voorstel')==='1'){
   proposal.showModal();
   const url=new URL(location.href);
   url.searchParams.delete('voorstel');
   history.replaceState(null,'',url.pathname+url.search+url.hash);
 }

 // Picking something from the aanbod fills in its price and period, as long as Pascal has not typed his own.
 // A maandpakket (Social media) brings its own amount, so then the hidden amount is not asked; a client who has a package or
 // an own amount for it already pays no start, unless Pascal typed one.
 for(const select of all('[data-support-offering]')){
   const form=select.form, {price,period,plan,start,client}=form.elements;
   let filled=price.value;
   const start0=start.defaultValue;
   const ask=()=>{price.required=!(select.selectedOptions[0]?.hasAttribute('data-packages')&&plan.value!=='eigen');};
   select.addEventListener('change',()=>{
     ask();
     const option=select.selectedOptions[0];
     if(!option||!option.value||(price.value&&price.value!==filled))return;
     price.value=filled=option.dataset.price||'';
     if(option.dataset.period)period.value=option.dataset.period;
   });
   plan.addEventListener('change',ask);
   ask();
   if(client instanceof HTMLSelectElement)client.addEventListener('change',()=>{
     const has=client.selectedOptions[0]?.hasAttribute('data-started');
     if(has&&start.value===start0)start.value='';else if(!has&&!start.value)start.value=start0;
   });
 }

 // "Voorstel sturen" for a client nobody signs in for yet: what happens then and what Pascal can do, for the chosen client.
 const unread=all('[data-support-client]'), chosen=q('#proposal-client');
 if(chosen&&unread.length){
   const show=()=>{for(const note of unread)note.hidden=note.dataset.supportClient!==chosen.value;};
   chosen.addEventListener('change',show);
   show();
 }

 // "Nieuw ticket": facturen can reach somebody else than the other topics, so the note about who hears follows the choice.
 const notes=all('[data-support-topic]'), about=q('#new-ticket-context');
 if(about&&notes.length){
   const show=()=>{for(const note of notes)note.hidden=(note.dataset.supportTopic==='ticket.billing')!==about.value.startsWith('invoice');};
   about.addEventListener('change',show);
   show();
 }
})();
