'use strict';
const actor=document.getElementById('oleg'), sprite=document.getElementById('sprite'),statusEl=document.getElementById('status');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
// Coordinates represent feet, as percentages of the artwork. Paths skirt the globe footprint.
const HOME={x:10.8,y:83.8};
const WALK_HOME={x:14,y:90.5};
const OUT=[{x:25.5,y:94},{x:30,y:93},{x:46,y:95},{x:64,y:93},{x:72,y:85},{x:73,y:78},{x:70,y:72},{x:70,y:64},{x:68.5,y:58}];
const ROUTE=[...OUT,...OUT.slice(0,-1).reverse(),WALK_HOME];
let gameOpen=false,totalWalkDistance=0;
const stepDisplay=document.getElementById("walk-steps");
function stepLabel(n){return n%10===1&&n%100!==11?"шаг":n%10>=2&&n%10<=4&&(n%100<12||n%100>14)?"шага":"шагов";}
let x=HOME.x,y=HOME.y,mode='sit',elapsed=0,index=0,paused=false,hover=false,focus=false,until=0,last=0,clock=0,direction=1,facing='side',walkDistance=0;
function frame(n){sprite.style.backgroundPosition=((n%4)*100/3)+'% '+(n<4?'0%':'100%');}
function talking(){return hover||focus||clock<until||voicePlaying;}
function reset(){x=HOME.x;y=HOME.y;mode='sit';elapsed=0;index=0;direction=1;facing='side';walkDistance=0;}
function render(){
const talk=talking();
const steps=Math.floor(totalWalkDistance/.76);stepDisplay.textContent='Олег находил: '+steps+' '+stepLabel(steps);
// One world scale for every pose: getting up must never shrink the character.
const size=13+(y-HOME.y)*.12;
actor.style.left=x+'%';actor.style.top=y+'%';actor.style.width=size+'%';
const stepping=(mode==='rise'&&elapsed>400)||(mode==='sitdown'&&elapsed<700);
const walking=mode==='walk'&&!talk;
sprite.style.backgroundImage=(stepping&&!talk)||(walking&&facing!=='side')?"url('oleg-directions.webp')":"url('oleg.webp')";
sprite.style.transform=walking&&facing==='side'&&direction<0?'scaleX(-1)':'';
// Animate by distance travelled; pauses hold the feet still.
const gait=Math.floor(walkDistance/.38)%4;
if(stepping&&!talk)frame((mode==='rise'?4:0)+Math.min(3,Math.floor(elapsed/300)));
else if(walking&&facing!=='side')frame((facing==='back'?0:4)+gait);
else frame(talk?3:mode==='sit'?0:mode==='rise'||mode==='sitdown'?1:walking?4+gait:2);
statusEl.textContent=talk?'Олег говорит':paused?'Олег: «Передохну»':reduced.matches?'Прогулка на паузе':mode==='sit'?'Олег отдыхает':mode==='rise'?'Олег встаёт':'Олег гуляет';
}
function tick(now){const dt=Math.min(now-(last||now),70);last=now;clock=now;
if(!gameOpen&&!paused&&!reduced.matches&&!talking()){
elapsed+=dt;
if(mode==='sit'&&elapsed>4500){mode='rise';elapsed=0;}
else if(mode==='rise'){
const t=Math.min(1,Math.max(0,(elapsed-300)/1500)),ease=t*t*(3-2*t);
x=HOME.x+(WALK_HOME.x-HOME.x)*ease;y=HOME.y+(WALK_HOME.y-HOME.y)*ease;
if(elapsed>=1800){x=WALK_HOME.x;y=WALK_HOME.y;mode='stand';elapsed=0;}
}
else if(mode==='sitdown'){
const t=Math.min(1,elapsed/1800),ease=t*t*(3-2*t);
x=WALK_HOME.x+(HOME.x-WALK_HOME.x)*ease;y=WALK_HOME.y+(HOME.y-WALK_HOME.y)*ease;
if(t===1)reset();
}
else if(mode==='stand'&&elapsed>450){mode='walk';elapsed=0;}
else if(mode==='walk'){
const p=ROUTE[index],dx=p.x-x,dy=p.y-y;
// Percent Y covers fewer pixels than percent X on the wide map.
const aspect=941/1672,dist=Math.hypot(dx,dy*aspect),step=dt*.00115;
if(Math.abs(dy*aspect)>Math.abs(dx)*.8)facing=dy<0?'back':'front';
else{facing='side';if(Math.abs(dx)>.001)direction=Math.sign(dx);}
const travelled=Math.min(step,dist);walkDistance+=travelled;totalWalkDistance+=travelled;
if(dist<=step){x=p.x;y=p.y;index++;if(index===ROUTE.length){mode='sitdown';elapsed=0;}}
else{x+=dx/dist*step;y+=dy/dist*step;if(Math.abs(dx)>.03)direction=Math.sign(dx);}
}}
render();requestAnimationFrame(tick);}
actor.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){hover=true;playVoice();}});
actor.addEventListener('pointerleave',()=>{hover=false;});
actor.addEventListener('focus',()=>{if(actor.matches(':focus-visible')){focus=true;playVoice();}});
actor.addEventListener('blur',()=>focus=false);
actor.addEventListener('click',()=>{until=performance.now()+2800;playVoice();});
document.getElementById('pause').addEventListener('click',e=>{paused=!paused;e.currentTarget.setAttribute('aria-pressed',String(paused));e.currentTarget.textContent=paused?'Продолжить прогулку':'Остановить Олега';if(paused)playStopVoice();});
document.getElementById('home').addEventListener('click',()=>{reset();hover=false;focus=false;until=0;playBenchVoice();});
for(let i=0;i<24;i++){let s=document.createElement('i');s.className='snow';s.style.left=(i*41.7%100)+'%';s.style.top='-10px';s.style.animationDuration=(9+i%9)+'s';s.style.animationDelay=(-i*1.6)+'s';document.getElementById('park').append(s);}
document.addEventListener('visibilitychange',()=>{last=0;if(document.hidden){stopVoices();}});
window.parkDemo={getState:()=>({x,y,mode,index,paused,steps:Math.floor(totalWalkDistance/.76),talking:talking()}),reset};
const voice=new Audio('oleg-voice.mp3');
const benchVoice=new Audio('oleg-bench.mp3?v=3');
const stopVoice=new Audio('oleg-stop.mp3?v=2');
stopVoice.preload='none';stopVoice.volume=.85;
function playStopVoice(){
 stopVoices();
 if(gameOpen||!soundEnabled)return;
 stopVoice.currentTime=0;voicePlaying=true;
 stopVoice.play().catch(()=>{voicePlaying=false;});
}
stopVoice.addEventListener('ended',()=>voicePlaying=false);
stopVoice.addEventListener('error',()=>voicePlaying=false);
benchVoice.preload='none';benchVoice.volume=.85;
function stopVoices(){voice.pause();benchVoice.pause();stopVoice.pause();voicePlaying=false;}
function playBenchVoice(){
 stopVoices();
 if(gameOpen||!soundEnabled)return;
 benchVoice.currentTime=0;voicePlaying=true;
 benchVoice.play().catch(()=>{voicePlaying=false;});
}
benchVoice.addEventListener('ended',()=>voicePlaying=false);
benchVoice.addEventListener('error',()=>voicePlaying=false);
voice.preload='none';voice.volume=.85;
const soundButton=document.getElementById('sound');
let soundEnabled=false,voicePlaying=false,lastVoice=-Infinity;
function soundLabel(){soundButton.textContent=soundEnabled?'Выключить голос Олега':'Включить голос Олега';soundButton.setAttribute('aria-pressed',String(soundEnabled));}
function playVoice(){
if(gameOpen||voicePlaying||!soundEnabled)return;
const now=performance.now();if(now-lastVoice<4000)return;
lastVoice=now;voicePlaying=true;voice.currentTime=0;
voice.play().catch(()=>{voicePlaying=false;soundEnabled=false;lastVoice=-Infinity;soundLabel();statusEl.textContent='Не удалось включить звук. Попробуй нажать на Олега.';});
}
voice.addEventListener('ended',()=>voicePlaying=false);
voice.addEventListener('error',()=>{voicePlaying=false;soundEnabled=false;soundLabel();});
soundButton.addEventListener('click',()=>{
soundEnabled=!soundEnabled;
if(!soundEnabled)stopVoices();
else for(const clip of [voice,benchVoice,stopVoice])if(clip.preload==='none'){clip.preload='auto';clip.load()}
soundLabel();
});
requestAnimationFrame(tick);




document.addEventListener('park:game',event=>{
 gameOpen=event.detail.open;
 last=0;
 if(gameOpen){stopVoices();hover=false;focus=false;until=0;}
});
