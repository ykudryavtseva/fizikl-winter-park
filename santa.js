"use strict";
(()=>{
const state=document.getElementById('state'),posts=document.getElementById('posts'),retry=document.getElementById('retry'),photo=document.getElementById('photo');
if(window.self!==window.top)document.getElementById('back').hidden=true;
document.getElementById('close').onclick=()=>photo.close();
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
async function load(){
posts.replaceChildren();retry.hidden=true;state.hidden=false;
if(!base){state.textContent='Санта ещё в пути. Скоро здесь появятся первые отчёты команды.';return;}
try{
const origin=new URL(base);if(origin.protocol!=='https:'||origin.username||origin.password)throw Error('Invalid API origin');
state.textContent='Открываем посылки…';
const response=await fetch(base+'/api/santa/posts?visitor='+encodeURIComponent(visitor),{signal:AbortSignal.timeout(15000),credentials:'omit'});if(!response.ok)throw Error('Unavailable');
const data=await response.json();if(!Array.isArray(data.posts))throw Error('Invalid posts');
for(const post of data.posts){
if(typeof post.author!=='string'||typeof post.text!=='string'||!Array.isArray(post.photos))continue;
const card=element('article','card');const names=post.photos.filter(n=>/^[a-f0-9]{32}\.jpg$/.test(n));
if(names.length){const strip=element('div','photos');for(const name of names){const src=base+'/api/santa/media/'+name,button=element('button');button.type='button';button.setAttribute('aria-label','Увеличить фото подарка');const img=element('img');img.src=src;img.alt='Подарок · '+post.author;img.loading='lazy';button.append(img);button.onclick=()=>{document.getElementById('large').src=src;photo.showModal();};strip.append(button);}card.append(strip);if(names.length>1)card.append(element('p','count',names.length+' фото · листай в сторону'));}
const copy=element('div','copy');copy.append(element('h2','author',post.author),element('p','text',post.text));card.append(copy);addReactions(card,post);posts.append(card);
}
state.hidden=posts.children.length>0;if(!state.hidden)state.textContent='Первые посылки ещё распаковывают. Загляни чуть позже.';
}catch{state.textContent='Не удалось открыть отчёты. Попробуем ещё раз?';retry.hidden=false;}
}
retry.onclick=load;load();
})();
