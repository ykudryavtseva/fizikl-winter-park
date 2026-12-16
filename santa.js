"use strict";
(()=>{
const state=document.getElementById('state'),posts=document.getElementById('posts'),retry=document.getElementById('retry'),photo=document.getElementById('photo');
if(window.self!==window.top)document.getElementById('back').hidden=true;
document.getElementById('close').onclick=()=>photo.close();
const base=String(window.SANTA_API_BASE||'').replace(/\/$/,'');
function element(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;}
async function load(){
posts.replaceChildren();retry.hidden=true;state.hidden=false;
if(!base){state.textContent='Санта ещё в пути. Скоро здесь появятся первые отчёты команды.';return;}
try{
const origin=new URL(base);if(origin.protocol!=='https:'||origin.username||origin.password)throw Error('Invalid API origin');
state.textContent='Открываем посылки…';
const response=await fetch(base+'/api/santa/posts',{signal:AbortSignal.timeout(15000),credentials:'omit'});if(!response.ok)throw Error('Unavailable');
const data=await response.json();if(!Array.isArray(data.posts))throw Error('Invalid posts');
for(const post of data.posts){
if(typeof post.author!=='string'||typeof post.text!=='string'||!Array.isArray(post.photos))continue;
const card=element('article','card');const names=post.photos.filter(n=>/^[a-f0-9]{32}\.jpg$/.test(n));
if(names.length){const strip=element('div','photos');for(const name of names){const src=base+'/api/santa/media/'+name,button=element('button');button.type='button';button.setAttribute('aria-label','Увеличить фото подарка');const img=element('img');img.src=src;img.alt='Подарок · '+post.author;img.loading='lazy';button.append(img);button.onclick=()=>{document.getElementById('large').src=src;photo.showModal();};strip.append(button);}card.append(strip);if(names.length>1)card.append(element('p','count',names.length+' фото · листай в сторону'));}
const copy=element('div','copy');copy.append(element('h2','author',post.author),element('p','text',post.text));card.append(copy);posts.append(card);
}
state.hidden=posts.children.length>0;if(!state.hidden)state.textContent='Первые посылки ещё распаковывают. Загляни чуть позже.';
}catch{state.textContent='Не удалось открыть отчёты. Попробуем ещё раз?';retry.hidden=false;}
}
retry.onclick=load;load();
})();
