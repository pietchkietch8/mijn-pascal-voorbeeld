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

 // File picker: show what was chosen and stop files the server will refuse anyway.
 const types=['image/png','image/jpeg','image/webp','application/pdf'];
 const size=bytes=>bytes>=1048576?(bytes/1048576).toLocaleString('nl-NL',{maximumFractionDigits:1})+' MB':Math.max(1,Math.round(bytes/1024))+' kB';
 // aria-invalid is "true" or absent (an empty value counts as false). A server error stays until the user picks again.
 for(const input of all('[data-support-files]')){
   const list=document.getElementById(input.getAttribute('aria-describedby').split(' ')[0]);
   const error=document.getElementById(input.id+'-error');
   const maxFiles=Number(input.dataset.maxFiles)||5, maxBytes=(Number(input.dataset.maxKb)||10240)*1024;
   let stale=false;
   const show=picked=>{
     list.replaceChildren();
     let problem='';
     const files=Array.from(input.files);
     if(files.length>maxFiles)problem='Kies maximaal '+maxFiles+' bestanden.';
     for(const file of files){
       const item=document.createElement('li');
       const name=document.createElement('span'), note=document.createElement('small');
       name.textContent=file.name;
       const wrong=!types.includes(file.type)||/\.svg$/i.test(file.name), big=file.size>maxBytes;
       note.textContent=wrong?'niet toegestaan':big?'te groot':size(file.size);
       if(wrong||big){
         item.className='is-alert';
         problem=problem||(wrong?file.name+' is geen PNG, JPG, WebP of pdf.':file.name+' is groter dan '+Math.round(maxBytes/1048576)+' MB.');
       }
       item.append(name,note);
       list.append(item);
     }
     input.setCustomValidity(problem);
     if(picked&&error&&!stale){
       stale=true;
       error.hidden=true;
       input.setAttribute('aria-describedby',input.getAttribute('aria-describedby').split(' ').filter(id=>id!==error.id).join(' '));
     }
     if(problem)input.setAttribute('aria-invalid','true');
     else if(!error||stale)input.removeAttribute('aria-invalid');
   };
   input.addEventListener('change',()=>show(true));
   input.form?.addEventListener('reset',()=>queueMicrotask(()=>show(false)));
   show(false);
 }

 // Conversation: arriving through a fragment or "Nieuw" brings the newest message into view.
 const talk=q('.sp-thread .conversation');
 if(talk){
   const target=location.hash.startsWith('#bericht-')?document.getElementById(location.hash.slice(1)):null;
   const newest=talk.lastElementChild;
   const focusTo=target||(['#nieuw','#reacties'].includes(location.hash)?newest:null);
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
 // never gets someone else's text, and "Uitloggen" removes every draft of this tab.
 const owner=q('#app')?.dataset.draftOwner||'';
 const keyOf=form=>'mp-draft:'+(owner?owner+':':'')+form.dataset.supportDraft;
 if(store)for(const out of all('form[data-logout]'))out.addEventListener('submit',()=>{
   for(const key of Object.keys(store))if(key.startsWith('mp-draft:'))store.removeItem(key);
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
 for(const select of all('[data-support-offering]')){
   const form=select.form, price=form.elements.price, period=form.elements.period;
   let filled=price.value;
   select.addEventListener('change',()=>{
     const option=select.selectedOptions[0];
     if(!option||!option.value||(price.value&&price.value!==filled))return;
     price.value=filled=option.dataset.price||'';
     if(option.dataset.period)period.value=option.dataset.period;
   });
 }
})();
