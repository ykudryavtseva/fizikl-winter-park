"use strict";
(()=>{
const $=id=>document.getElementById(id),arena=$('arena'),targets=$('targets'),effects=$('effects'),reduced=matchMedia('(prefers-reduced-motion: reduce)'),KEY='fizikl-snowballs-record-v2',DURATION=60000;
const words=[['СРОЧНАЯ','ПРАВКА'],['ДАВАЙТЕ','СОЗВОНИМСЯ'],['НУЖНО','ВЧЕРА'],['ЭТО НА','ПЯТЬ МИНУТ'],['ФИНАЛ','final_7'],['МАЛЕНЬКИЙ','ВОПРОС'],['А МОЖНО','ПОБЫСТРЕЕ?'],['ЕЩЁ ОДНА','ИТЕРАЦИЯ'],['ПОПРАВЬ','ЧУТЬ-ЧУТЬ']];
const holidays=['ВЫХОДНОЙ','ОБЕД','ОТПУСК СОГЛАСОВАН','ВЕЧЕР БЕЗ СОЗВОНОВ'];
const positions=[[18,25],[50,25],[82,25],[18,49],[50,49],[82,49],[18,73],[50,73],[82,73]];
const bossPlaces=[[25,28],[75,28],[25,51],[75,51],[25,73],[75,73]];
let best=0;try{best=Math.max(0,Number(localStorage.getItem(KEY))||0)}catch{}
let state,frame=0,lastWord=-1,messageTimer=0,animations=[],serial=0,bossButton=null;
const active=new Map(),mobile=()=>matchMedia('(max-width:600px)').matches;
function fresh(){return {phase:'ready',level:1,score:0,hits:0,shots:0,combo:0,maxCombo:0,escaped:0,mistakes:0,elapsed:0,start:0,nextSpawn:0,spawns:0,bossHp:7,bossDefeated:false,victoryAt:0,savedPhase:null,bossPosition:0,bossMoveAt:null,bossNextMove:0};}
function multiplier(){return state.combo>=10?4:state.combo>=6?3:state.combo>=3?2:1;}
function hud(){const m=multiplier();$('score').textContent=state.score;$('time').textContent=Math.max(0,Math.ceil((DURATION-state.elapsed)/1000));$('time-fill').style.width=Math.max(0,100-state.elapsed/DURATION*100)+'%';$('combo').textContent='×'+m;$('combo-label').textContent=state.combo>1?'Серия: '+state.combo+' попаданий':'Серия попаданий';document.querySelector('.combo').classList.toggle('hot',m>1);$('best').textContent='Рекорд: '+best;}
function levelUI(){for(let i=1;i<=3;i++){const node=$('level-'+i),done=i<state.level||(i===3&&state.bossDefeated);node.classList.toggle('current',i===state.level&&!done);node.classList.toggle('done',done);node.querySelector('b').textContent=done?'✓':i;if(i===state.level)node.setAttribute('aria-current','step');else node.removeAttribute('aria-current');}}
function message(text,bad=false){$('message').textContent=text;$('message').classList.toggle('message-bad',bad);clearTimeout(messageTimer);messageTimer=setTimeout(()=>$('message').textContent='',1900);}
function effect(node,keyframes,options){effects.append(node);const a=node.animate(keyframes,{fill:'forwards',...options});animations.push(a);a.finished.catch(()=>{}).finally(()=>{node.remove();animations=animations.filter(x=>x!==a)});return a;}
function point(button){const r=button.getBoundingClientRect(),a=arena.getBoundingClientRect();return {x:r.x+r.width/2-a.x,y:r.y+r.height/2-a.y};}
function impact(x,y,points,big=false){
 const rect=arena.getBoundingClientRect();
 const shot=document.createElement('i');shot.className='shot';shot.style.left=(rect.width*.5)+'px';shot.style.top=(rect.height-12)+'px';effect(shot,[{transform:'translate(-50%,-50%) scale(1.3)',opacity:1},{transform:`translate(${x-rect.width*.5}px,${y-rect.height+12}px) scale(.8)`,opacity:.9}],{duration:reduced.matches?1:120,easing:'ease-out'});
 const count=reduced.matches?3:big?22:12;
 for(let i=0;i<count;i++){const snow=i%3!==0,n=document.createElement('i');n.className=snow?'snow-puff':'fragment';n.style.left=x+'px';n.style.top=y+'px';const a=Math.random()*Math.PI*2,d=(big?55:30)+Math.random()*(big?80:47),dx=Math.cos(a)*d,dy=Math.sin(a)*d;effect(n,[{transform:'translate(-50%,-50%) scale(.6)',opacity:1},{transform:`translate(${dx}px,${dy+28}px) rotate(${Math.random()*240-120}deg) scale(.2)`,opacity:0}],{duration:reduced.matches?120:380+Math.random()*200,easing:'cubic-bezier(.1,.6,.4,1)'});}
 if(points){const n=document.createElement('span');n.className='floating-score';n.textContent=(points>0?'+':'')+points;if(points<0)n.classList.add('negative');n.style.left=x+'px';n.style.top=(y-15)+'px';effect(n,[{transform:'translate(-50%,-30%) scale(.8)',opacity:1},{offset:.2,transform:'translate(-50%,-60%) scale(1.12)',opacity:1},{transform:'translate(-50%,-130%) scale(1)',opacity:0}],{duration:reduced.matches?300:700,easing:'ease-out'});}
}
function announceLevel(text){const node=document.createElement('div');node.className='level-toast';const inner=document.createElement('span');inner.textContent=text;node.append(inner);effect(node,[{opacity:0},{offset:.15,opacity:1},{offset:.7,opacity:1},{opacity:0}],{duration:900,easing:'ease-out'});}
function addPoints(){state.shots++;state.hits++;state.combo++;state.maxCombo=Math.max(state.maxCombo,state.combo);const value=10*multiplier();state.score+=value;hud();if([3,6,10].includes(state.combo))message('Серия '+state.combo+'! Очки ×'+multiplier());return value;}
function removeItem(id,expired=false){const item=active.get(id);if(!item)return;active.delete(id);item.button.disabled=true;item.button.classList.add(expired?'expired':'hit');setTimeout(()=>item.button.remove(),280);}
function hit(id,button){
 if(!['playing','boss'].includes(state.phase)||button.disabled)return;
 const {x,y}=point(button),item=active.get(id);
 if(item?.kind==='safe'){state.shots++;state.mistakes++;state.combo=0;state.score=Math.max(0,state.score-25);removeItem(id);impact(x,y,-25);hud();message('Праздник задет! -25 очков, серия сброшена.',true);return;}
 if(id!=='boss'&&!item)return;
 const value=addPoints();
 if(id==='boss'){
  state.bossHp--;button.querySelectorAll('.boss-health i')[6-state.bossHp]?.classList.add('spent');impact(x+(Math.random()-.5)*35,y+(Math.random()-.5)*20,value);
  if(!state.bossHp){state.bossDefeated=true;state.score+=100;state.phase='victory';state.victoryAt=state.elapsed+700;button.disabled=true;button.classList.add('hit');impact(x,y,100,true);$('boss-banner').textContent='СОЗВОН ОТМЕНЁН';message('Созвон отменён. Выходные отстояли!');hud();levelUI();setTimeout(()=>button.remove(),280);}
  else scheduleBossMove(360);
 }else{removeItem(id);impact(x,y,value);}
}
function chooseWord(kind){if(kind==='safe')return holidays[Math.floor(Math.random()*holidays.length)];let n;do{n=Math.floor(Math.random()*words.length)}while(n===lastWord);lastWord=n;return words[n].join(' ');}
function spot(slot){const [x,y]=positions[slot];return {x:mobile()?x:x===18?23:x===82?77:50,y};}
function overlapsBoss(pos){if(!bossButton||state.phase!=='boss')return false;const a=arena.getBoundingClientRect(),bw=bossButton.offsetWidth,bh=bossButton.offsetHeight,[bx,by]=bossPlaces[state.bossPosition],tw=mobile()?Math.max(94,a.width*.30):Math.min(174,Math.max(112,a.width*.17)),th=mobile()?100:110;return Math.abs(pos.x-bx)*a.width/100<(bw+tw)/2+12&&Math.abs(pos.y-by)*a.height/100<(bh+th)/2+19;}
function spawn(forcedKind,forcedSlot){
 const laneMode=state.level===2,kind=forcedKind||(state.level===3?'safe':(++state.spawns%3===0?'safe':'bad'));
 const available=positions.map((_,i)=>i).filter(slot=>{if([...active.values()].some(t=>laneMode?t.row===Math.floor(slot/3):t.slot===slot))return false;return !overlapsBoss(spot(slot));});
 if(!available.length)return;
 const slot=available.includes(forcedSlot)?forcedSlot:available[Math.floor(Math.random()*available.length)],pos=spot(slot),id=++serial,b=document.createElement('button');b.type='button';b.className='target'+(kind==='safe'?' safe':'')+(laneMode?' moving':'');b.dataset.kind=kind;b.dataset.stage=state.level;b.style.left=pos.x+'%';b.style.top=pos.y+'%';b.style.setProperty('--angle',(Math.random()*6-3)+'deg');const text=chooseWord(kind);b.setAttribute('aria-label',(kind==='safe'?'Беречь, не стрелять: ':'Сбить: ')+text);const small=document.createElement('span'),name=document.createElement('span');small.className='target-top';small.textContent=kind==='safe'?'НЕ ТРОГАТЬ':'РАБОЧИЙ ХАОС';name.className='target-name';name.textContent=text;b.append(small,name);if(kind==='safe'){const bottom=document.createElement('span');bottom.className='target-bottom';bottom.textContent='береги праздник';b.append(bottom);}b.onclick=()=>hit(id,b);targets.append(b);
 const life=state.level===1?3400:state.level===2?3700:3000;
 active.set(id,{button:b,kind,slot,row:Math.floor(slot/3),x:pos.x,y:pos.y,created:state.elapsed,expires:state.elapsed+life,life,dir:Math.random()<.5?1:-1,phase:Math.random()*Math.PI*2,ducked:false,stage:state.level});
}
function clearTargets(){active.clear();targets.replaceChildren();bossButton=null;}
function motionAndExpiry(){
 for(const [id,item] of active){
 if(state.elapsed>=item.expires){if(item.kind==='bad'){state.escaped++;state.combo=0;hud();}removeItem(id,true);continue;}
 if(item.stage===2){const age=state.elapsed-item.created,u=age/item.life,ducked=u>.48&&u<.64&&!reduced.matches;
 if(ducked!==item.ducked){item.ducked=ducked;item.button.dataset.ducked=String(ducked);item.button.disabled=ducked;item.button.setAttribute('aria-hidden',String(ducked));item.button.tabIndex=ducked?-1:0;}
 if(!reduced.matches){const x=18+64*(item.dir>0?u:1-u);item.button.style.left=x+'%';item.button.style.top=(item.y+Math.sin(age/600+item.phase)*1.5)+'%';}
 }
 }
}
function bossCanStand(index){if(!bossButton)return true;const [x,y]=bossPlaces[index],a=arena.getBoundingClientRect();return [...active.values()].every(item=>Math.abs(item.x-x)*a.width/100>(bossButton.offsetWidth+item.button.offsetWidth)/2+12||Math.abs(item.y-y)*a.height/100>(bossButton.offsetHeight+item.button.offsetHeight)/2+19);}
function placeBoss(){let choices=bossPlaces.map((_,i)=>i).filter(i=>i!==state.bossPosition&&bossCanStand(i));if(!choices.length){for(const id of [...active.keys()])removeItem(id,true);choices=bossPlaces.map((_,i)=>i).filter(i=>i!==state.bossPosition);}state.bossPosition=choices[Math.floor(Math.random()*choices.length)];const [x,y]=bossPlaces[state.bossPosition];bossButton.style.left=x+'%';bossButton.style.top=y+'%';bossButton.classList.remove('relocating');bossButton.disabled=false;state.bossMoveAt=null;state.bossNextMove=state.elapsed+1850;}
function scheduleBossMove(delay){if(!bossButton||state.bossMoveAt!==null)return;bossButton.disabled=true;bossButton.classList.add('relocating');state.bossMoveAt=state.elapsed+delay;}
function enterLevel(level){
 clearTargets();state.level=level;levelUI();state.spawns=0;
 if(level===2){$('arena-sign').textContent='2 / ВСЁ СРОЧНО';announceLevel('Уровень 2 · Всё срочно');message('Мишени ездят и прячутся. Праздник всё ещё бережём.');spawn('bad',0);spawn('safe',7);state.nextSpawn=state.elapsed+900;}
 else{state.phase='boss';$('arena-sign').textContent='3 / ПОСЛЕДНИЙ СОЗВОН';$('boss-banner').hidden=false;announceLevel('Финал · Последний созвон');message('Босс меняет место. Не задень выходные.');const b=document.createElement('button');b.type='button';b.className='target boss';b.dataset.kind='boss';b.setAttribute('aria-label','Созвон 31 декабря. Нужно семь попаданий.');const top=document.createElement('span'),name=document.createElement('span'),health=document.createElement('span');top.className='target-top';top.textContent='ЕСТЬ МИНУТОЧКА?';name.className='target-name';name.textContent='СОЗВОН 31 ДЕКАБРЯ';health.className='boss-health';health.setAttribute('aria-hidden','true');for(let i=0;i<7;i++)health.append(document.createElement('i'));b.append(top,name,health);b.onclick=()=>hit('boss',b);targets.append(b);bossButton=b;placeBoss();spawn('safe');state.nextSpawn=state.elapsed+1200;}
}
function finish(){
 state.phase='finished';cancelAnimationFrame(frame);clearTargets();$('pause').disabled=true;$('boss-banner').hidden=true;$('message').textContent='';clearTimeout(messageTimer);$('final-score').textContent=state.score;$('final-hits').textContent=state.hits;$('final-combo').textContent=state.maxCombo;$('result-kicker').textContent=state.bossDefeated?'3 УРОВНЯ. СОЗВОН ОТМЕНЁН.':'МИНУТА ОКОНЧЕНА';$('result-title').textContent=state.bossDefeated?'Выходные отстояли.':'Дедлайнам досталось.';$('result-copy').textContent=state.bossDefeated?(state.mistakes?'Созвон отменён. В следующем раунде попробуй ещё и праздник не задеть.':'Финальный созвон отменён, праздник цел. Вот так и надо закрывать год.'):'Последний созвон уцелел. Ещё попытка - и разберёшься с ним.';$('final-accuracy').textContent='Точность: '+(state.shots?Math.round(state.hits/state.shots*100):0)+'%';$('final-safe').textContent='Праздник задет: '+state.mistakes;const record=state.score>best;if(record){best=state.score;try{localStorage.setItem(KEY,String(best))}catch{}}$('record').textContent=record?'Новый личный рекорд!':'Твой рекорд: '+best;$('result').hidden=false;hud();levelUI();$('result-title').focus({preventScroll:true});
}
function tick(now){
 if(!['playing','boss','victory'].includes(state.phase))return;
 state.elapsed=Math.min(DURATION,Math.max(0,now-state.start));hud();
 if(state.phase==='victory'){if(state.elapsed>=state.victoryAt||state.elapsed>=DURATION){finish();return;}}
 else if(state.elapsed>=DURATION){finish();return;}
 else{
 if(state.elapsed>=40000&&state.level<3)enterLevel(3);else if(state.elapsed>=15000&&state.level<2)enterLevel(2);
 motionAndExpiry();
 if(state.phase==='boss'){if(state.bossMoveAt!==null&&state.elapsed>=state.bossMoveAt)placeBoss();else if(state.bossMoveAt===null&&state.elapsed>=state.bossNextMove)scheduleBossMove(260);}
 if(state.elapsed>=state.nextSpawn){const max=state.level===1?4:state.level===2?3:2;if(active.size<max)spawn();state.nextSpawn=state.elapsed+(state.level===1?1150:state.level===2?900:1350);}
 }
 frame=requestAnimationFrame(tick);
}
function begin(){
 if(state.phase!=='ready')return;const p=point($('start'));state=fresh();state.phase='playing';state.start=performance.now();state.nextSpawn=950;$('start-layer').hidden=true;$('pause').disabled=false;$('arena-sign').textContent='1 / РАЗГРЕБАЕМ ВХОДЯЩИЕ';const value=addPoints();impact(p.x,p.y,value,true);spawn('bad',4);spawn('safe',3);message('Дедлайны сбивай. Зелёные таблички береги.');levelUI();frame=requestAnimationFrame(tick);
}
function togglePause(){
 if(state.phase==='paused'){state.phase=state.savedPhase;state.start=performance.now()-state.elapsed;$('pause-layer').hidden=true;$('pause').textContent='Ⅱ';$('pause').setAttribute('aria-label','Приостановить раунд');frame=requestAnimationFrame(tick);return;}
 if(!['playing','boss'].includes(state.phase))return;
 state.savedPhase=state.phase;state.phase='paused';cancelAnimationFrame(frame);$('pause-layer').hidden=false;$('pause').textContent='▶';$('pause').setAttribute('aria-label','Продолжить раунд');$('resume').focus();
}
function ready(){cancelAnimationFrame(frame);clearTargets();for(const a of animations)a.cancel();animations=[];effects.replaceChildren();clearTimeout(messageTimer);state=fresh();$('start-layer').hidden=false;$('result').hidden=true;$('pause-layer').hidden=true;$('boss-banner').hidden=true;$('boss-banner').textContent='НЕ ЗАДЕНЬ ПРАЗДНИК';$('arena-sign').textContent='ЗАКРОЙ ГОД КРАСИВО';$('pause').disabled=true;$('pause').textContent='Ⅱ';$('message').textContent='';hud();levelUI();}
$('start').addEventListener('click',begin);$('pause').addEventListener('click',togglePause);$('resume').addEventListener('click',togglePause);$('again').addEventListener('click',()=>{ready();$('start').focus({preventScroll:true})});
arena.addEventListener('pointerdown',e=>{if(!['playing','boss'].includes(state.phase)||e.target.closest('button,a,.overlay,.start-layer'))return;state.shots++;state.combo=0;state.score=Math.max(0,state.score-3);const r=arena.getBoundingClientRect();impact(e.clientX-r.left,e.clientY-r.top,0);hud();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&['playing','boss'].includes(state.phase))togglePause();});
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&['playing','boss','paused'].includes(state.phase)){e.preventDefault();togglePause();}});
if(window.parent!==window)$('snowballs-back').hidden=true;
window.addEventListener('message',event=>{if(event.source!==window.parent||event.origin!==location.origin||event.data?.type!=='park:visibility')return;if(!event.data.open&&['playing','boss'].includes(state.phase))togglePause();});
ready();
})();
