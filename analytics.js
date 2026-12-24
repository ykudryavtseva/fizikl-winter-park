"use strict";
(()=>{
// Only the top-level page counts. Embedded games are counted by the park.
if(window.self!==window.top||navigator.doNotTrack==='1'||navigator.globalPrivacyControl===true||new URLSearchParams(location.search).has('no_stats'))return;
if(!globalThis.crypto?.randomUUID||!globalThis.AbortSignal?.timeout)return;
const base=String(document.currentScript?.dataset.apiBase||window.SANTA_API_BASE||'').replace(/\/$/,'');if(!base.startsWith('https://'))return;
const section=document.currentScript?.dataset.section||'park';
const allowed=new Set(['park','wish','bingo','santa','quest','snowballs']);if(!allowed.has(section))return;
const makeId=()=>crypto.randomUUID().replaceAll('-','');
let visitor,session,lastSeen=0;
try{visitor=localStorage.getItem('fizikl-park-analytics-browser-v1');if(!/^[a-f0-9]{32}$/.test(visitor||'')){visitor=makeId();localStorage.setItem('fizikl-park-analytics-browser-v1',visitor)}}catch{visitor=makeId()}
function sessionId(){
 const now=Date.now();
 try{const item=JSON.parse(localStorage.getItem('fizikl-park-analytics-session-v1')||'null');if(item&&/^[a-f0-9]{32}$/.test(item.id)&&now>=item.last&&now-item.last<30*60*1000){session=item.id;lastSeen=item.last}}catch{}
 if(!session||now<lastSeen||now-lastSeen>=30*60*1000)session=makeId();lastSeen=now;
 try{localStorage.setItem('fizikl-park-analytics-session-v1',JSON.stringify({id:session,last:now}))}catch{}
 return session;
}
function record(kind,section){
 const body=JSON.stringify({id:makeId(),visitor,session:sessionId(),kind,section});
 async function send(attempt){
  try{const response=await fetch(base+'/api/santa/analytics/events',{method:'POST',headers:{'Content-Type':'application/json'},body,credentials:'omit',keepalive:true,signal:AbortSignal.timeout(7000)});if(!response.ok&&response.status>=500)throw Error('Retry')}catch{if(attempt<2)setTimeout(()=>send(attempt+1),1000*(attempt+1))}
 }
 send(0);
}
record('pageview',section);
if(section==='park'){
 const early=window.__parkAnalyticsBootstrap;early?.stop();
 if(Array.isArray(early?.sections))for(const id of early.sections)if(allowed.has(id)&&id!=='park')record('activity',id);
 let lastGame=early?(document.querySelector('.game-dialog[open]')?.id.replace(/-dialog$/,'')||''):'';
 function current(){const dialog=document.querySelector('.game-dialog[open]');const id=dialog?.id.replace(/-dialog$/,'')||'';if(!id){lastGame='';return}if(allowed.has(id)&&id!=='park'&&id!==lastGame){lastGame=id;record('activity',id)}}
 document.addEventListener('park:game',current);current();delete window.__parkAnalyticsBootstrap;
}
})();
