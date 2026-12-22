/* Cardstead: today's price snapshots in the Android app.
 * The app package carries pack-ev-data.js (pack values, sealed prices, the USD to CA$ rate) and price-history.js
 * (price graphs) from the day it was built, while the website gets a fresh copy from the daily price refresh.
 * In the app, read the website's copy first and keep the packaged one as the offline fallback.
 * The website's file is read as data: the JSON it assigns is parsed, never run, so only numbers and text
 * come over the network. On the website itself nothing changes (same-origin files are already current). */
(function(root){
const SITE='https://cardstead.kcaron.top/';
const TIMEOUT_MS=6000;
const isNum=v=>typeof v==='number'&&Number.isFinite(v);
const isNative=()=>!!(root.PokeFlipNative&&root.PokeFlipNative.isNative);
const HEAD=name=>'(function(root){root.'+name+'=';
const TAIL=name=>";if(typeof module!=='undefined'&&module.exports)module.exports=root."+name+";})(typeof window!=='undefined'?window:globalThis);";
/** The object a generated snapshot file (tools/build-pack-ev.mjs, tools/build-price-history.py) assigns to root[name],
 *  or null when the text is anything else. */
function parse(text,name){
 if(typeof text!=='string'||!/^[A-Za-z]+$/.test(name))return null;
 const head=HEAD(name),tail=TAIL(name),a=text.indexOf(head),b=text.lastIndexOf(tail);
 if(a<0||b<a+head.length||text.slice(b+tail.length).trim()!==''||text.slice(0,a).replace(/\/\*[^]*?\*\//g,'').trim()!=='')return null;
 try{const v=JSON.parse(text.slice(a+head.length,b));return v&&typeof v==='object'&&!Array.isArray(v)?v:null}catch{return null}
}
const validPack=v=>!!(v&&v.prices&&typeof v.prices.asOf==='string'&&v.fx&&isNum(v.fx.usdToCad)&&v.fx.usdToCad>0&&Array.isArray(v.sets)&&v.sets.length);
const validHistory=v=>!!(v&&Array.isArray(v.dates)&&v.dates.length&&v.series&&typeof v.series==='object');
async function fetchLive(file,name,valid){
 if(!isNative()||typeof root.fetch!=='function')return null;
 const ctl=typeof root.AbortController==='function'?new root.AbortController():null;
 const timer=ctl?setTimeout(()=>ctl.abort(),TIMEOUT_MS):null;
 try{
  const r=await root.fetch(SITE+file,{cache:'no-cache',signal:ctl?ctl.signal:undefined});
  if(!r||!r.ok)return null;
  const v=parse(await r.text(),name);
  return valid(v)?v:null;
 }catch{return null}finally{if(timer)clearTimeout(timer)}
}
const note=(what,v,stamp)=>{try{root.console&&root.console.info&&root.console.info('[cardstead] '+what+': '+(v?'website copy '+stamp(v):'packaged copy'))}catch{}};
/** Today's pack snapshot from the website, or null (not the app, offline, slow or not a valid snapshot). */
async function packData(){const v=await fetchLive('pack-ev-data.js','CardsteadPackData',validPack);note('pack prices',v,x=>x.prices.asOf);return v}
/** Today's price history from the website, or null. */
async function priceHistory(){const v=await fetchLive('price-history.js','CardsteadPriceHistory',validHistory);note('price history',v,x=>x.dates[x.dates.length-1]);return v}
const api={SITE,TIMEOUT_MS,parse,validPack,validHistory,isNative,packData,priceHistory};
root.CardsteadLiveSnapshot=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
