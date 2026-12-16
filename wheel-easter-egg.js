"use strict";
(()=>{
const park=document.getElementById('park'),flag=document.getElementById('wheel-flag'),scene=document.getElementById('wheel-scene'),wheel=document.getElementById('wheel-sprite'),notice=document.getElementById('wheel-notice');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let busy=false,gameOpen=false,animation=null,noticeTimer=0,loadPromise=null,generation=0;
function announce(text){notice.textContent=text;notice.classList.add('visible');clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>notice.classList.remove('visible'),4200);}
function assets(){if(!loadPromise)loadPromise=Promise.all([...scene.querySelectorAll('img')].map(img=>{img.src=img.dataset.src;return img.decode();})).catch(error=>{loadPromise=null;throw error;});return loadPromise;}
function reset(){generation++;animation?.cancel();animation=null;busy=false;scene.hidden=true;flag.removeAttribute('aria-busy');flag.classList.remove('activated');}
async function activate(){
 if(busy||gameOpen)return;
 if(reduced.matches){announce('Колесо хотело укатиться. Но решило поберечь вестибулярку.');flag.classList.add('activated');setTimeout(()=>flag.classList.remove('activated'),1000);return;}
 document.dispatchEvent(new CustomEvent('park:easter-egg',{detail:{id:'wheel'}}));
 busy=true;const run=++generation;flag.setAttribute('aria-busy','true');flag.classList.add('activated');
 try{
 await assets();if(run!==generation||gameOpen)return;
 scene.hidden=false;const {width:w,height:h}=park.getBoundingClientRect();const pose=(x,y,r)=>`translate(${w*x}px,${h*y}px) rotate(${r}deg)`;
 animation=wheel.animate([
 {offset:0,transform:pose(0,0,0)},
 {offset:.08,transform:pose(0,-.002,18),easing:'ease-in'},
 {offset:.23,transform:pose(0,0,-720),easing:'ease-in'},
 {offset:.31,transform:pose(.004,-.024,-1080)},
 {offset:.40,transform:pose(-.055,.052,-1280)},
 {offset:.57,transform:pose(-.36,.10,-1800)},
 {offset:.70,transform:pose(-.36,.10,-1800)},
 {offset:.80,transform:pose(-.23,-.025,-1600)},
 {offset:.94,transform:pose(0,-.008,-1440)},
 {offset:.97,transform:pose(0,.003,-1440)},
 {offset:1,transform:pose(0,0,-1440)}
 ],{duration:6800,easing:'linear',fill:'forwards'});
 announce('Аттракцион вышел из себя. Сейчас вернётся.');
 await animation.finished;
 if(run===generation){reset();announce('Даже колесо не вывезло этот год.');}
 }catch(error){if(run===generation){reset();if(error.name!=='AbortError')announce('Колесо пока держится. Попробуй нажать ещё раз.');}}
}
flag.addEventListener('click',activate);
document.addEventListener('park:easter-egg',event=>{if(event.detail.id!=='wheel'){reset();notice.classList.remove('visible');}});
document.addEventListener('park:game',event=>{gameOpen=event.detail.open;if(gameOpen){reset();notice.classList.remove('visible');}});
window.addEventListener('resize',()=>{if(busy)reset();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&busy)reset();});
reduced.addEventListener('change',()=>{if(busy)reset();});
})();
