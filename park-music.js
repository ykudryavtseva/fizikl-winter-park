"use strict";
(()=>{
// One player belongs to the park, so iframe navigation never restarts the track.
const music=new Audio('park-music.mp3?v=1');
music.loop=true;music.preload='none';music.volume=.07;
const buttons=[...document.querySelectorAll('[data-music-toggle]')];
const voices=typeof voice!=='undefined'?[voice,benchVoice,stopVoice]:[];
let enabled=false,fadeTimer=0;
function render(){for(const button of buttons){button.textContent=enabled?'Выключить музыку':'Включить музыку';button.setAttribute('aria-pressed',String(enabled));}}
function level(){
 const active=document.querySelector('.game-dialog[open]')?.id;
 const base=active==='quest-dialog'?.025:active&&active!=='snowballs-dialog'?.045:.07;
 const speaking=voices.some(v=>!v.paused&&!v.ended);
 const target=speaking?Math.min(base,.018):base;
 clearInterval(fadeTimer);const start=music.volume;let step=0;
 fadeTimer=setInterval(()=>{music.volume=Math.max(0,Math.min(1,start+(target-start)*(++step/8)));if(step>=8)clearInterval(fadeTimer);},30);
}
async function play(){if(!enabled||document.hidden)return;try{level();await music.play();}catch{enabled=false;render();}}
for(const button of buttons)button.addEventListener('click',()=>{enabled=!enabled;render();if(enabled)play();else music.pause();});
for(const v of voices)for(const event of ['play','pause','ended','error'])v.addEventListener(event,level);
document.addEventListener('park:game',level);
document.addEventListener('visibilitychange',()=>{if(document.hidden)music.pause();else play();});
window.addEventListener('pagehide',()=>{music.pause();clearInterval(fadeTimer);});
render();
})();
