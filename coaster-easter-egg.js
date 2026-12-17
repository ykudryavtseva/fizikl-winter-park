"use strict";
(()=>{
const park=document.getElementById('park'),flag=document.getElementById('coaster-flag'),scene=document.getElementById('coaster-scene'),cart=document.getElementById('coaster-cart'),image=document.getElementById('coaster-cart-image'),parcels=document.getElementById('coaster-parcels'),notice=document.getElementById('coaster-notice');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const path=document.createElementNS('http://www.w3.org/2000/svg','path');
path.setAttribute('d','M1220 187 C1275 180 1310 164 1345 127 C1381 87 1417 59 1453 57 C1483 54 1504 62 1512 88 C1520 117 1519 156 1540 190 C1553 211 1582 223 1607 219');
const length=path.getTotalLength();
let busy=false,gameOpen=false,frame=0,generation=0,loadPromise=null,noticeTimer=0,finishTimer=0,animations=[];
function announce(text){notice.textContent=text;notice.classList.add('visible');clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>notice.classList.remove('visible'),4200);}
function reset(){generation++;cancelAnimationFrame(frame);clearTimeout(finishTimer);for(const a of animations)a.cancel();animations=[];parcels.replaceChildren();scene.hidden=true;busy=false;flag.removeAttribute('aria-busy');flag.classList.remove('activated');}
function asset(){if(!loadPromise){image.src='coaster-cart-lite.webp';loadPromise=image.decode().catch(error=>{loadPromise=null;throw error;});}return loadPromise;}
// Uphill takes most of the time; the final drop is deliberately much faster.
const timing=[[0,0],[.12,.10],[.35,.32],[.64,.58],[.72,.66],[.82,.81],[1,1]];
function distance(t){for(let i=1;i<timing.length;i++){const [end,value]=timing[i],[start,previous]=timing[i-1];if(t<=end)return previous+(value-previous)*(t-start)/(end-start);}return 1;}
function burst(x,y,w,h,run){
 for(let i=0;i<7;i++){const gift=document.createElement('span');gift.className='coaster-parcel';gift.append(document.createElement('i'));gift.style.left=x+'px';gift.style.top=y+'px';parcels.append(gift);const dx=(i-3)*w*.015,dy=h*(.035+(i%3)*.016),angle=(i-3)*70;const a=gift.animate([{transform:'translate(-50%,-50%) scale(.6)',opacity:0},{offset:.12,opacity:1},{offset:.48,transform:`translate(calc(-50% + ${dx*.5}px),calc(-50% - ${h*.045}px)) rotate(${angle*.5}deg) scale(1)`,opacity:1},{transform:`translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) rotate(${angle}deg) scale(.7)`,opacity:0}],{duration:1150+i*45,easing:'ease-out',fill:'forwards'});animations.push(a);}
 finishTimer=setTimeout(()=>{if(run===generation){reset();announce('Подарки доставлены. Тормоза - по остаточному принципу.');}},1500);
}
async function activate(){
 if(busy||gameOpen)return;
 document.dispatchEvent(new CustomEvent('park:easter-egg',{detail:{id:'coaster'}}));
 if(reduced.matches){announce('Подарки едут с ветерком. Вестибулярку сегодня бережём.');return;}
 busy=true;const run=++generation;flag.classList.add('activated');flag.setAttribute('aria-busy','true');
 try{await asset();if(run!==generation||gameOpen)return;scene.hidden=false;cart.style.opacity='0';announce('Доставка с ветерком. Держите свой оливье.');const {width:w,height:h}=park.getBoundingClientRect();const start=performance.now();
 function tick(now){if(run!==generation)return;const t=Math.min(1,(now-start)/5400),d=distance(t)*length,p=path.getPointAtLength(d),before=path.getPointAtLength(Math.max(0,d-1)),after=path.getPointAtLength(Math.min(length,d+1)),angle=Math.atan2((after.y-before.y)*h/941,(after.x-before.x)*w/1671)*180/Math.PI;cart.style.left=(p.x*w/1671)+'px';cart.style.top=(p.y*h/941)+'px';cart.style.transform=`translate(-50%,-85%) rotate(${angle}deg)`;cart.style.opacity=String(Math.min(1,t/.045,(1-t)/.025));if(t<1)frame=requestAnimationFrame(tick);else{cart.style.opacity='0';burst(p.x*w/1671,p.y*h/941,w,h,run);}}
 frame=requestAnimationFrame(tick);
 }catch{if(run===generation){reset();announce('Доставка задерживается. Попробуй нажать ещё раз.');}}
}
flag.addEventListener('click',activate);
document.addEventListener('park:easter-egg',event=>{if(event.detail.id!=='coaster'){reset();notice.classList.remove('visible');}});
document.addEventListener('park:game',event=>{gameOpen=event.detail.open;if(gameOpen){reset();notice.classList.remove('visible');}});
window.addEventListener('resize',()=>{if(busy)reset();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&busy)reset();});
reduced.addEventListener('change',()=>{if(busy)reset();});
})();
