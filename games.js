"use strict";
(()=>{
const games=new Map();
function remember(id){const url=new URL(location.href);url.hash=id;history.replaceState(null,'',url);}
for(const [id,url] of [['snowballs','snowballs.html?v=7'],['quest','quest.html?v=14'],['wish','wish.html?v=10'],['bingo','bingo.html?v=11'],['santa','santa.html?v=8']]){
const entry=document.getElementById(id+'-entry'),dialog=document.getElementById(id+'-dialog'),frame=document.getElementById(id+'-frame'),close=document.getElementById(id+'-close');
function setOpen(open){
 if(id==='wish'||id==='snowballs')frame.contentWindow?.postMessage({type:'park:visibility',open},'*');
 const anyOpen=[...games.values()].some(game=>game.dialog.open);
 document.body.classList.toggle('game-open',anyOpen);
 document.dispatchEvent(new CustomEvent('park:game',{detail:{open:anyOpen}}));
}
function open(){
 if(dialog.open)return;
 for(const game of games.values())if(game.dialog.open)game.dialog.close();
 if(!frame.getAttribute('src'))frame.setAttribute('src',url);
 dialog.showModal();remember(id);setOpen(true);close.focus();
}
games.set(id,{dialog,open});
entry.addEventListener('click',event=>{
 if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
 event.preventDefault();open();
});
frame.addEventListener('load',()=>{if(id==='wish'||id==='snowballs')frame.contentWindow?.postMessage({type:'park:visibility',open:dialog.open},'*');});
close.addEventListener('click',()=>dialog.close());
dialog.addEventListener('close',()=>{
 if(dialog.open)return;
 if(location.hash==='#'+id)remember('');
 setOpen(false);
 if(![...games.values()].some(game=>game.dialog.open))entry.focus({preventScroll:true});
});
// Keep each game mounted so returning to the park does not reset an unfinished session.
}
function restore(){
 const route=location.hash.slice(1);
 const game=games.get(route==='dots'?'snowballs':route);
 if(route==='dots'&&game)remember('snowballs');
 if(game)game.open();
 else for(const item of games.values())if(item.dialog.open)item.dialog.close();
}
window.addEventListener('hashchange',restore);
restore();
})();
