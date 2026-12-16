"use strict";
window.ParkAPI=(()=>{
const base=String(window.SANTA_API_BASE||'').replace(/\/$/,'');
function identity(key){try{let value=localStorage.getItem(key)||'';if(!/^[a-f0-9]{32}$/.test(value)){value=crypto.randomUUID().replaceAll('-','');localStorage.setItem(key,value);}return value;}catch{return '';}}
async function request(path,payload){if(!base||!base.startsWith('https://'))throw Error('Connection unavailable');const response=await fetch(base+'/api/santa/'+path,{method:payload===undefined?'GET':'POST',headers:payload===undefined?{}:{'Content-Type':'application/json'},body:payload===undefined?undefined:JSON.stringify(payload),credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(15000)});if(!response.ok){const error=Error('Request failed');error.status=response.status;throw error;}return response.json();}
return {identity,request};
})();
