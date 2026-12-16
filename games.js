'use strict';
(()=>{
for(const [id,url] of [['dots','dots.html?v=2'],['quest','quest.html?v=4'],['wish','wish.html?v=2'],['bingo','bingo.html?v=5'],['santa','santa.html?v=2']]){
const entry=document.getElementById(id+'-entry'),dialog=document.getElementById(id+'-dialog'),frame=document.getElementById(id+'-frame'),close=document.getElementById(id+'-close');
function setOpen(open){if(id==='wish')frame.contentWindow?.postMessage({type:'park:visibility',open},'*');document.body.classList.toggle('game-open',open);document.dispatchEvent(new CustomEvent('park:game',{detail:{open}}));}
entry.addEventListener('click',event=>{
 if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
 event.preventDefault();
 if(!frame.getAttribute('src'))frame.setAttribute('src',url);
 dialog.showModal();setOpen(true);close.focus();
});
frame.addEventListener('load',()=>{if(id==='wish')frame.contentWindow?.postMessage({type:'park:visibility',open:dialog.open},'*');});
close.addEventListener('click',()=>dialog.close());
dialog.addEventListener('close',()=>{setOpen(false);entry.focus({preventScroll:true});});
// Keep each game mounted so returning to the park does not reset an unfinished session.
}
})();

