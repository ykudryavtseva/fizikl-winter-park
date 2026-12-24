"use strict";
(()=>{
const groups={'wheel-flag':['wheel-background-lite.webp','wheel-sprite-lite.webp'],'coaster-flag':['coaster-cart-lite.webp'],'boots-flag':['boots-sprites-lite.webp']},cache=new Map();
function load(url){if(cache.has(url))return cache.get(url);const image=new Image();image.fetchPriority='low';image.decoding='async';image.src=url;const promise=image.decode().catch(error=>{cache.delete(url);throw error;});cache.set(url,promise);return promise;}
function warm(urls){for(const url of urls)load(url).catch(()=>{});}
for(const [id,urls] of Object.entries(groups)){const flag=document.getElementById(id);if(!flag)continue;for(const event of ['pointerenter','focus','touchstart'])flag.addEventListener(event,()=>warm(urls),{passive:true});}
function idle(){if(navigator.connection?.saveData)return;const task=()=>warm(['oleg-directions.webp',...Object.values(groups).flat()]);if('requestIdleCallback' in window)requestIdleCallback(task,{timeout:2500});else setTimeout(task,500);}
function ready(){const backdrop=document.querySelector('.backdrop');if(backdrop)backdrop.decode().catch(()=>{}).finally(()=>requestAnimationFrame(idle));else idle();}
if(document.readyState==='complete')ready();else window.addEventListener('load',ready,{once:true});
})();
