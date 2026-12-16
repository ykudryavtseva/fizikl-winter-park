"use strict";
(()=>{
const park=document.getElementById('park'),flag=document.getElementById('globe-flag'),canvas=document.getElementById('globe-easter-canvas'),ctx=canvas.getContext('2d'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
let busy=false,gameOpen=false,frame=0,generation=0,glowTimer=0;
function reset(){generation++;cancelAnimationFrame(frame);clearTimeout(glowTimer);canvas.hidden=true;ctx.clearRect(0,0,canvas.width,canvas.height);flag.classList.remove('activated');flag.removeAttribute('aria-busy');busy=false;}
function logo(x,y,size,angle,color,opacity){ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.globalAlpha=opacity;ctx.strokeStyle=color;ctx.lineWidth=1.5;ctx.lineJoin='round';ctx.lineCap='round';ctx.shadowColor=color;ctx.shadowBlur=6;const a=size/2,b=-size*.125;ctx.strokeRect(-a,-a,size,size);ctx.beginPath();ctx.moveTo(-a,-a);ctx.lineTo(0,b);ctx.lineTo(a,-a);ctx.moveTo(0,-a);ctx.lineTo(0,b);ctx.moveTo(-a,a);ctx.lineTo(0,b);ctx.lineTo(a,a);ctx.stroke();ctx.restore();}
function activate(){
 if(busy||gameOpen)return;
 document.dispatchEvent(new CustomEvent('park:easter-egg',{detail:{id:'globe'}}));
 flag.classList.add('activated');
 if(reduced.matches){glowTimer=setTimeout(()=>flag.classList.remove('activated'),900);return;}
 busy=true;const run=++generation;flag.setAttribute('aria-busy','true');canvas.hidden=false;
 const box=park.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(box.width*dpr);canvas.height=Math.round(box.height*dpr);const sx=canvas.width/1671,sy=canvas.height/941;
 const colors=[[204,158,255],[182,132,242],[230,202,255]];
 const TAU=Math.PI*2,mod=n=>((n%TAU)+TAU)%TAU;
 const particles=Array.from({length:94},(_,i)=>{const angle=Math.random()*TAU,speed=2.9+Math.random()*.55,release=2.15+mod(-Math.PI/2-angle-2.15*speed)/speed;return {angle,speed,release,radius:180+Math.random()*22,ry:136+Math.random()*18,size:12+Math.random()*15,phase:Math.random()*TAU,color:colors[i%colors.length],kind:i%5===0?'logo':i%3===0?'spark':'mist'};});
 const start=performance.now();
 function tick(now){
 if(run!==generation)return;
 const seconds=(now-start)/1000,total=6.9,fadeIn=Math.min(1,seconds/.45);
 ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);ctx.setTransform(sx,0,0,sy,0,0);
 for(const p of particles){
 const u=Math.max(0,Math.min(1,(seconds-p.release)/2.55)),lifted=seconds>=p.release;
 if(lifted&&u>=1)continue;
 let x,y,opacity=fadeIn,size=p.size;
 if(!lifted){const angle=p.angle+seconds*p.speed;x=820+Math.cos(angle)*p.radius;y=466+Math.sin(angle)*p.ry;}
 else{const spread=Math.sin(Math.PI*u*.8);x=820+78*u+Math.sin(u*7+p.phase)*spread*(17+u*28);y=466-p.ry-260*Math.pow(u,.92)+Math.sin(u*8+p.phase)*u*8;opacity*=Math.pow(1-u,.7);size*=1+u*1.6;}
 const [r,g,b]=p.color;
 if(p.kind==='logo'){logo(x,y,10+p.size*.22,lifted?u+p.phase:seconds*.35+p.phase,`rgb(${r},${g},${b})`,opacity*(lifted?.35:.75));}
 else if(p.kind==='spark'){ctx.save();ctx.globalAlpha=opacity*(.45+.3*Math.sin(seconds*4+p.phase)**2);ctx.fillStyle=`rgb(${r},${g},${b})`;ctx.shadowColor=ctx.fillStyle;ctx.shadowBlur=7;ctx.beginPath();ctx.arc(x,y,lifted?1.1:1.6,0,TAU);ctx.fill();ctx.restore();}
 else{const haze=ctx.createRadialGradient(x,y,0,x,y,size);haze.addColorStop(0,`rgba(${r},${g},${b},${opacity*(lifted?.16:.13)})`);haze.addColorStop(.45,`rgba(${r},${g},${b},${opacity*(lifted?.09:.07)})`);haze.addColorStop(1,`rgba(${r},${g},${b},0)`);ctx.fillStyle=haze;ctx.fillRect(x-size,y-size,size*2,size*2);}
 }
 if(seconds<total)frame=requestAnimationFrame(tick);else reset();
 }
 frame=requestAnimationFrame(tick);
}
flag.addEventListener('click',activate);
document.addEventListener('park:easter-egg',event=>{if(event.detail.id!=='globe')reset();});
document.addEventListener('park:game',event=>{gameOpen=event.detail.open;if(gameOpen)reset();});
window.addEventListener('resize',()=>{if(busy)reset();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&busy)reset();});
reduced.addEventListener('change',()=>{if(busy)reset();});
})();
