"use strict";
(()=>{
const flag=document.getElementById('logo-flag'),svg=document.getElementById('logo-easter-svg'),paths=[...svg.querySelectorAll('.logo-easter-line')],dots=[...svg.querySelectorAll('.logo-easter-dot')],reduced=matchMedia('(prefers-reduced-motion: reduce)');
let busy=false,gameOpen=false,generation=0,animations=[],timer=0;
function reset(){generation++;for(const a of animations)a.cancel();animations=[];clearTimeout(timer);svg.setAttribute('hidden','');svg.style.opacity='';for(const p of paths)p.style.strokeDashoffset='';for(const d of dots)d.style.opacity='';busy=false;flag.removeAttribute('aria-busy');}
function animate(node,frames,options){const a=node.animate(frames,{...options,fill:'forwards'});animations.push(a);return a.finished;}
async function activate(){
 if(busy||gameOpen)return;
 document.dispatchEvent(new CustomEvent('park:easter-egg',{detail:{id:'logo'}}));
 busy=true;const run=++generation;svg.removeAttribute('hidden');flag.setAttribute('aria-busy','true');
 if(reduced.matches){for(const p of paths)p.style.strokeDashoffset='0';for(const d of dots)d.style.opacity='1';timer=setTimeout(reset,2200);return;}
 try{
 const nodes=dots.map((dot,i)=>animate(dot,[{opacity:0},{offset:.65,opacity:1},{opacity:.9}],{delay:i*100,duration:260,easing:'ease-out'}));
 const lines=paths.map((path,i)=>animate(path,[{strokeDashoffset:1},{strokeDashoffset:0}],{delay:400+i*230,duration:i===0?850:540,easing:'ease-in-out'}));
 await Promise.all([...nodes,...lines]);if(run!==generation)return;
 await animate(svg,[{opacity:1},{opacity:1}],{duration:1800});if(run!==generation)return;
 await animate(svg,[{opacity:1},{opacity:0}],{duration:650,easing:'ease-out'});if(run===generation)reset();
 }catch{if(run===generation)reset();}
}
flag.addEventListener('click',activate);
document.addEventListener('park:easter-egg',event=>{if(event.detail.id!=='logo')reset();});
document.addEventListener('park:game',event=>{gameOpen=event.detail.open;if(gameOpen)reset();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&busy)reset();});
window.addEventListener('resize',()=>{if(busy)reset();});
reduced.addEventListener('change',()=>{if(busy)reset();});
})();
