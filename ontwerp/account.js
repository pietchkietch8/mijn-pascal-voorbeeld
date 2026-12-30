/* L2 · Beveiliging & accounts. One strict-mode IIFE, data-account-* hooks, no globals. */
(() => {
 'use strict';
 const q=(s,el=document)=>el.querySelector(s);
 // Password reset: the key and the address of the account travel in the URL fragment. Move them into the form and out of the
 // address bar, like activation does.
 const token=q('[data-account-token]'), address=q('[data-account-address]');
 if(token){
   const link=location.hash.match(/^#([a-f0-9]{64})(?:\.(.+))?$/);
   if(link){
     token.value=link[1];
     try{ if(link[2]&&address)address.value=decodeURIComponent(link[2]); }catch{ /* a damaged link: the address is typed */ }
     history.replaceState(null,'',location.pathname+location.search);
   }
   const ready=/^[a-f0-9]{64}$/.test(token.value);
   const form=q('[data-account-reset]'), missing=q('[data-account-reset-missing]');
   if(form)form.hidden=!ready;
   if(missing)missing.hidden=ready;
 }
 // "Wachtwoord vergeten?": the address that was typed on the login page goes along, in this tab only.
 const CARRY='mp-adres', forgot=q('[data-account-forgot]');
 try{
   const carried=sessionStorage.getItem(CARRY);
   sessionStorage.removeItem(CARRY);
   if(carried&&address&&!token)address.value=carried;
   if(forgot)forgot.addEventListener('click',()=>{
     const typed=q('input[name="email"]',forgot.closest('form')).value.trim();
     if(typed)sessionStorage.setItem(CARRY,typed);
   });
 }catch{ /* no storage: the address is typed again */ }
 // A link to a part of a page (#bericht-12) opens on that part after signing in: the browser keeps the fragment on the
 // redirects when the form was sent with it. Read now, so "Naar inhoud" doesn't change it.
 if(location.hash){
   for(const form of document.querySelectorAll('[data-account-hash]'))form.action=form.action.split('#')[0]+location.hash;
 }
 // Copy buttons, for the setup key and recovery codes and for what a payment needs (partials/invoice-pay). Hidden without a
 // clipboard: the text stays selectable. "Gekopieerd" stands only at what is on the clipboard now, so of three in a row the last.
 if(navigator.clipboard){
   let back=()=>{};
   for(const button of document.querySelectorAll('[data-account-copy]')){
     const label=button.firstChild,named=label&&label.nodeType===3?label.nodeValue:null;
     button.hidden=false;
     button.setAttribute('aria-live','polite');
     const say=text=>{
       if(named===null)return;
       back();
       label.nodeValue=text;
       // Going back is not news: a screen reader hears only what was copied.
       back=()=>{button.setAttribute('aria-live','off');label.nodeValue=named;setTimeout(()=>button.setAttribute('aria-live','polite'),500);};
     };
     button.addEventListener('click',async()=>{
       try{await navigator.clipboard.writeText(button.dataset.accountCopy);say('Gekopieerd ');}
       catch{say('Selecteer de tekst om te kopiëren ');}
     });
   }
 }
})();
