"use strict";
(()=>{
const state=document.getElementById('state'),posts=document.getElementById('posts'),retry=document.getElementById('retry'),photo=document.getElementById('photo');
if(window.self!==window.top)document.getElementById('back').hidden=true;
document.getElementById('close').onclick=()=>photo.close();
let album=[],photoIndex=0;
function showPhoto(index){photoIndex=(index+album.length)%album.length;document.getElementById('large').src=album[photoIndex];document.getElementById('photo-position').textContent=(photoIndex+1)+' / '+album.length;document.getElementById('photo-prev').hidden=album.length<2;document.getElementById('photo-next').hidden=album.length<2;}
document.getElementById('photo-prev').onclick=()=>showPhoto(photoIndex-1);
document.getElementById('photo-next').onclick=()=>showPhoto(photoIndex+1);
photo.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'){e.preventDefault();showPhoto(photoIndex-1);}if(e.key==='ArrowRight'){e.preventDefault();showPhoto(photoIndex+1);}});
let layoutQueued=false;
function requestLayout(){if(layoutQueued)return;layoutQueued=true;requestAnimationFrame(()=>{layoutQueued=false;const gap=22,width=posts.clientWidth;if(!width)return;const columns=Math.max(1,Math.min(3,Math.floor((width+gap)/342))),cardWidth=(width-gap*(columns-1))/columns,heights=Array(columns).fill(0);posts.classList.add('masonry');for(const card of posts.children){card.style.width=cardWidth+'px';const col=heights.indexOf(Math.min(...heights));card.style.left=(col*(cardWidth+gap))+'px';card.style.top=heights[col]+'px';heights[col]+=card.getBoundingClientRect().height+gap;}posts.style.height=Math.max(0,Math.max(0,...heights)-gap)+'px';});}
const observer=new ResizeObserver(requestLayout);observer.observe(posts);
window.addEventListener('resize',requestLayout);
const base=String(window.SANTA_API_BASE||'').replace(/\/$/,'');
const emojis=['❤️','🎉','😁','🎄','🥰','😂','🔥'];
let visitor='';
try{visitor=localStorage.getItem('fizikl-santa-visitor')||'';if(!/^[a-f0-9]{32}$/.test(visitor)){visitor=crypto.randomUUID().replaceAll('-','');localStorage.setItem('fizikl-santa-visitor',visitor);}}catch{visitor='';}
function addReactions(card,post){
if(!post.reactions)return;
const row=element('div','reactions'),message=element('p','reaction-message');message.setAttribute('role','status');
let current=post.reactions,busy=false;
const buttons=emojis.map(emoji=>{const b=element('button','reaction');b.type='button';b.disabled=!visitor;b.onclick=async()=>{
if(busy)return;busy=true;buttons.forEach(x=>x.disabled=true);message.textContent='';
try{const response=await fetch(base+'/api/santa/reactions',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'omit',signal:AbortSignal.timeout(10000),body:JSON.stringify({post:post.id,visitor,emoji,active:!current.mine.includes(emoji)})});if(!response.ok)throw Error();current=await response.json();if(!current.counts||!Array.isArray(current.mine))throw Error();}
catch{message.textContent='Не удалось сохранить реакцию. Нажми ещё раз.';}
finally{busy=false;paint();}
};row.append(b);return b;});
function paint(){buttons.forEach((b,i)=>{const emoji=emojis[i],selected=current.mine.includes(emoji),count=Number(current.counts[emoji])||0;b.textContent=emoji+' '+count;b.setAttribute('aria-pressed',String(selected));b.setAttribute('aria-label',emoji+': '+count+(selected?' · снять реакцию':' · поставить реакцию'));b.disabled=!visitor;});}
paint();if(!visitor)message.textContent='Разреши сохранение данных в браузере, чтобы ставить реакции.';card.append(row,message);
}
function element(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;}
const mediaCache=new Map();
function media(name){
 if(!mediaCache.has(name))mediaCache.set(name,(async()=>{
  const src=base+'/api/santa/media/'+name;
  try{
   const response=await fetch(src,{credentials:'omit',signal:AbortSignal.timeout(10000)});if(!response.ok)throw Error('Unavailable photo');
   const blob=await response.blob(),bytes=await blob.arrayBuffer();
   const digest=await crypto.subtle.digest('SHA-256',bytes);
   return {src:URL.createObjectURL(blob),key:Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')};
  }catch{return {src,key:name};}
 })());
 return mediaCache.get(name);
}
async function uniquePhotos(names){
 const items=await Promise.all([...new Set(names)].map(media)),seen=new Set();
 return items.filter(item=>{if(seen.has(item.key))return false;seen.add(item.key);return true;}).map(item=>item.src);
}
async function load(){
for(const card of posts.children)observer.unobserve(card);posts.replaceChildren();posts.style.height="0px";retry.hidden=true;state.hidden=false;
if(!base){state.textContent='Санта ещё в пути. Скоро здесь появятся первые отчёты команды.';return;}
try{
const origin=new URL(base);if(origin.protocol!=='https:'||origin.username||origin.password)throw Error('Invalid API origin');
state.textContent='Открываем посылки…';
const response=await fetch(base+'/api/santa/posts?visitor='+encodeURIComponent(visitor),{signal:AbortSignal.timeout(15000),credentials:'omit'});if(!response.ok)throw Error('Unavailable');
const data=await response.json();if(!Array.isArray(data.posts))throw Error('Invalid posts');
for(const post of data.posts){
if(typeof post.author!=='string'||typeof post.text!=='string'||!Array.isArray(post.photos))continue;
const card=element('article','card');const names=post.photos.filter(n=>/^[a-f0-9]{32}\.jpg$/.test(n));
const urls=await uniquePhotos(names);
if(urls.length){const strip=element('div','photos album-'+Math.min(urls.length,4));for(const [i,src] of urls.slice(0,4).entries()){const button=element('button');button.type='button';button.setAttribute('aria-label','Открыть фото '+(i+1)+' из '+urls.length);const img=element('img');img.src=src;img.alt='Подарок · '+post.author;img.loading='lazy';img.addEventListener('load',requestLayout);button.append(img);if(i===3&&urls.length>4)button.append(element('span','more-photos','+'+(urls.length-4)));button.onclick=()=>{album=urls;showPhoto(i);photo.showModal();};strip.append(button);}card.append(strip);}
const copy=element('div','copy');copy.append(element('h2','author',post.author),element('p','text',post.text));card.append(copy);addReactions(card,post);posts.append(card);observer.observe(card);requestLayout();
}
state.hidden=posts.children.length>0;if(!state.hidden)state.textContent='Первые посылки ещё распаковывают. Загляни чуть позже.';
}catch{state.textContent='Не удалось открыть отчёты. Попробуем ещё раз?';retry.hidden=false;}
}
retry.onclick=load;load();
})();
