/* L2 · Beveiliging & accounts. One strict-mode IIFE, data-account-* hooks, no globals. */
(() => {
 'use strict';
 const q=(s,el=document)=>el.querySelector(s);
 // Password reset: the token travels in the URL fragment. Move it into the form and out of the address bar, like activation does.
 const token=q('[data-account-token]');
 if(token){
   if(/^#[a-f0-9]{64}$/.test(location.hash)){
     token.value=location.hash.slice(1);
     history.replaceState(null,'',location.pathname+location.search);
   }
   const ready=/^[a-f0-9]{64}$/.test(token.value);
   const form=q('[data-account-reset]'), missing=q('[data-account-reset-missing]');
   if(form)form.hidden=!ready;
   if(missing)missing.hidden=ready;
 }
 // Activation is hidden until portaal.js has read the invitation from the fragment, so the browser skipped its autofocus:
 // after an error, put focus on the first field that has one (A11Y-7).
 const activation=q('[data-activation]');
 if(activation&&!activation.hidden){
   const field=q('[autofocus]',activation);
   if(field&&document.activeElement!==field)field.focus();
 }
 // Copy buttons for the setup key and recovery codes. Hidden without a clipboard: the text stays selectable.
 if(navigator.clipboard){
   for(const button of document.querySelectorAll('[data-account-copy]')){
     const label=button.firstChild;
     button.hidden=false;
     button.setAttribute('aria-live','polite');
     button.addEventListener('click',async()=>{
       try{
         await navigator.clipboard.writeText(button.dataset.accountCopy);
         if(label&&label.nodeType===3)label.nodeValue='Gekopieerd ';
       }catch{
         if(label&&label.nodeType===3)label.nodeValue='Selecteer de tekst om te kopiëren ';
       }
     });
   }
 }
})();
