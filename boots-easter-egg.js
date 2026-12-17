"use strict";
(()=>{
const park=document.getElementById('park'),flag=document.getElementById('boots-flag'),scene=document.getElementById('boots-scene'),actor=document.getElementById('boots-actor'),left=document.getElementById('boot-left'),right=document.getElementById('boot-right'),bubble=document.getElementById('boots-bubble'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
let busy=false,gameOpen=false,frame=0,generation=0,loadPromise=null;
function reset(){generation++;cancelAnimationFrame(frame);scene.hidden=true;bubble.classList.remove('visible');bubble.hidden=true;busy=false;flag.classList.remove('activated');flag.removeAttribute('aria-busy');}
function assets(){if(!loadPromise){const img=new Image();img.src='boots-sprites-lite.webp';loadPromise=img.decode().catch(error=>{loadPromise=null;throw error;});}return loadPromise;}
function position(x,y){actor.style.left=x/1671*100+'%';actor.style.top=y/941*100+'%';}
async function activate(){
 if(busy||gameOpen)return;
 document.dispatchEvent(new CustomEvent('park:easter-egg',{detail:{id:'boots'}}));
 busy=true;const run=++generation;flag.classList.add('activated');flag.setAttribute('aria-busy','true');
 try{await assets();if(run!==generation||gameOpen)return;scene.hidden=false;bubble.hidden=true;position(575,405);const {width:w,height:h}=park.getBoundingClientRect();const start=performance.now();
 function tick(now){if(run!==generation)return;const t=now-start;let x=570,y=494;
 if(reduced.matches){position(x,y);left.style.transform=right.style.transform='none';}
 else if(t<700){const u=t/700;x=575-5*u;y=405+89*u-Math.sin(Math.PI*u)*87;left.style.transform=`rotate(${-12+12*u}deg)`;right.style.transform=`translateY(-5px) rotate(${10-10*u}deg)`;}
 else if(t<3600){const rock=Math.sin(t/230);left.style.transform=`rotate(${rock*2}deg)`;right.style.transform=`rotate(${-rock*2}deg)`;}
 else{const u=Math.min(1,(t-3600)/1600),hops=u*3,bounce=Math.sin((hops%1)*Math.PI);x=570+200*u;y=494+25*u-bounce*21;const step=Math.sin(hops*Math.PI*2);left.style.transform=`translate(${step*4}px,${-Math.max(0,step)*8}px) rotate(${step*13}deg)`;right.style.transform=`translate(${-step*4}px,${-Math.max(0,-step)*8}px) rotate(${-step*13}deg)`;}
 position(x,y);
 const speak=t>=700&&t<3550;
 bubble.hidden=!speak;bubble.classList.toggle('visible',speak);
 if(speak){bubble.style.left=(x*w/1671+24)+'px';bubble.style.top=(y*h/941-actor.getBoundingClientRect().height-50)+'px';}
 if(t<(reduced.matches?3800:5300))frame=requestAnimationFrame(tick);else reset();
 }
 frame=requestAnimationFrame(tick);
 }catch{if(run===generation)reset();}
}
flag.addEventListener('click',activate);
document.addEventListener('park:easter-egg',event=>{if(event.detail.id!=='boots')reset();});
document.addEventListener('park:game',event=>{gameOpen=event.detail.open;if(gameOpen)reset();});
window.addEventListener('resize',()=>{if(busy)reset();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&busy)reset();});
reduced.addEventListener('change',()=>{if(busy)reset();});
})();
