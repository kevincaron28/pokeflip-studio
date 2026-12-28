/* The accessibility rules tests/accessibility-browser.py runs inside a page. Written by hand, no library.
 * window.cardsteadA11y() returns [{rule, where, detail}] for what is on screen now:
 *   name      a link, button or field without a name a screen reader can say (a placeholder alone is not a name)
 *   alt       a picture without an alt text (alt="" is fine for decoration)
 *   ref       aria-labelledby, aria-describedby, aria-controls or label[for] pointing at nothing; the same id twice
 *   page      no language, no title, no or several main areas, no h1 or several in one language, a heading level skipped
 *   contrast  text under 4.5:1 against its background (3:1 for large text), WCAG 2.2 AA; switched off controls don't count
 *   mouse     something with a pointing hand that the keyboard can't reach; tabindex above 0
 *   size      a button, link on its own or field smaller than 24 x 24 px, WCAG 2.2 AA */
(function(){'use strict';
const FOCUS='a[href],button,input:not([type=hidden]),select,textarea,summary,[tabindex],[contenteditable=true]';
const shown=e=>e.checkVisibility({visibilityProperty:true})&&[...e.getClientRects()].some(r=>r.width>0&&r.height>0);
const hiddenToAT=e=>!!e.closest('[aria-hidden=true],[inert]');
const where=e=>{const one=x=>x.nodeName.toLowerCase()+(x.id?'#'+x.id:'')+(typeof x.className==='string'&&x.className.trim()?'.'+x.className.trim().split(/\s+/).slice(0,2).join('.'):'');
 const box=e.parentElement?.closest('[id]');return (box&&!e.id?'#'+box.id+' ':'')+one(e)};
const clean=s=>String(s||'').replace(/\s+/g,' ').trim();
function textOf(e){let out='';for(const n of e.childNodes){if(n.nodeType===3)out+=n.nodeValue;else if(n.nodeType===1){if(n.getAttribute('aria-hidden')==='true'||(!n.checkVisibility()&&!n.classList.contains('sr-only')))continue;
 out+=' '+(n.getAttribute('aria-label')||(n.nodeName==='IMG'?n.alt:n.nodeName==='svg'?n.querySelector('title')?.textContent||'':textOf(n)))}}return out}
function nameOf(e){
 const by=e.getAttribute('aria-labelledby');if(by){const v=clean(by.split(/\s+/).map(i=>document.getElementById(i)?.textContent||'').join(' '));if(v)return v}
 const l=clean(e.getAttribute('aria-label'));if(l)return l;
 if(e.labels?.length){const v=clean([...e.labels].map(x=>x.textContent).join(' '));if(v)return v}
 if(e.nodeName==='INPUT'&&/^(button|submit|reset)$/.test(e.type)&&clean(e.value))return clean(e.value);
 if(!/^(INPUT|SELECT|TEXTAREA)$/.test(e.nodeName)){const v=clean(textOf(e));if(v)return v}
 return clean(e.title);
}
// ---- colours
const cv=document.createElement('canvas');cv.width=cv.height=1;const cx=cv.getContext('2d',{willReadFrequently:true});
function rgba(c){const m=/^rgba?\(([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)(?:[,/ ]+([\d.]+)(%?))?\)$/.exec(c);if(m)return [+m[1],+m[2],+m[3],m[4]===undefined?1:+m[4]/(m[5]?100:1)];
 cx.clearRect(0,0,1,1);cx.fillStyle='#000';cx.fillStyle=c;cx.fillRect(0,0,1,1);const d=cx.getImageData(0,0,1,1).data;return [d[0],d[1],d[2],d[3]/255]}
const over=(a,b)=>{const k=a[3]+b[3]*(1-a[3]);return k?[0,1,2].map(i=>(a[i]*a[3]+b[i]*b[3]*(1-a[3]))/k).concat(k):[0,0,0,0]};
const lum=c=>{const f=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2])};
const ratio=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
/** The possible backgrounds under an element: one per colour of a gradient; null when a photo is behind it. */
function grounds(e){
 const layers=[];
 for(let x=e;x;x=x.parentElement){const s=getComputedStyle(x),img=s.backgroundImage,c=rgba(s.backgroundColor);
  if(img!=='none'){if(/url\(/.test(img)&&x!==document.body&&x!==document.documentElement)return null;const stops=(img.replace(/url\([^)]*\)/g,'').match(/rgba?\([^)]*\)/g)||[]).map(rgba);if(stops.length)layers.push(stops.map(k=>over(k,c)).concat(stops.some(k=>k[3]<.05)?[c]:[]));else if(c[3])layers.push([c])}
  else if(c[3])layers.push([c]);
  if(layers.length&&layers.at(-1).every(k=>k[3]>.99))break}
 let out=[[11,18,32,1]];for(const l of layers.reverse()){const next=[];for(const top of l)for(const b of out)next.push(over(top,b));out=next.slice(0,64)}return out;
}
function opacity(e){let o=1;for(let x=e;x;x=x.parentElement)o*=+getComputedStyle(x).opacity;return o}
function contrast(e,color,s){
 const bg=grounds(e);if(!bg)return null;const c=rgba(color),o=opacity(e);c[3]*=o;if(c[3]<.02)return null;
 const px=parseFloat(s.fontSize),big=px>=24||(px>=18.66&&+s.fontWeight>=700),need=big?3:4.5;
 const worst=Math.min(...bg.map(b=>ratio(over(c,b),b)));return worst<need-.005?`${worst.toFixed(2)}:1, needs ${need}:1 (${color})`:null;
}
const off=e=>!!e.closest(':disabled,[aria-disabled=true]');
window.cardsteadA11y=()=>{
 const out=[],add=(rule,e,detail)=>out.push({rule,where:typeof e==='string'?e:where(e),detail:clean(detail).slice(0,160)});
 const all=[...document.querySelectorAll('body *')],modal=[...document.querySelectorAll('dialog:modal')].at(-1),live=modal?[...modal.querySelectorAll('*')]:all;
 const vis=live.filter(shown);
 for(const e of live)if(e.nodeName==='IMG'&&!e.hasAttribute('alt')&&e.checkVisibility()&&!hiddenToAT(e))add('alt',e,e.src);   // also while it loads
 for(const e of vis){
  if(hiddenToAT(e)){if(e.matches(FOCUS)&&e.tabIndex>=0&&!off(e))add('mouse',e,'focusable but hidden from screen readers');continue}
  const active=e.matches(FOCUS)&&e.getAttribute('tabindex')!=='-1'||e.matches('[role=button],[role=link],[role=tab],[role=checkbox],[role=switch],[role=menuitem]');
  if(active&&!nameOf(e))add('name',e,(e.placeholder?'placeholder only: '+e.placeholder:e.outerHTML));
  if(e.matches('[role=dialog],dialog')&&!clean(e.getAttribute('aria-label'))&&!clean((e.getAttribute('aria-labelledby')||'').split(/\s+/).map(i=>document.getElementById(i)?.textContent||'').join('')))add('name',e,'a dialog without a name');
  if(e.nodeName==='svg'&&e.getAttribute('role')==='img'&&!clean(e.getAttribute('aria-label'))&&!e.querySelector('title')&&!e.hasAttribute('aria-labelledby'))add('alt',e,'svg role=img without a name');
  if(+e.getAttribute('tabindex')>0)add('mouse',e,'tabindex above 0');
  const s=getComputedStyle(e);
  if(s.cursor==='pointer'&&getComputedStyle(e.parentElement).cursor!=='pointer'&&!e.closest(FOCUS+',label')&&!e.querySelector(FOCUS))add('mouse',e,'clickable, but not with the keyboard: '+e.textContent);
  if(active&&!off(e)&&e.nodeName!=='SUMMARY'){let r=e.getBoundingClientRect();const lab=e.matches('input[type=checkbox],input[type=radio]')&&(e.closest('label')||e.labels?.[0]);if(lab)r=lab.getBoundingClientRect();
   const inline=s.display==='inline'&&e.nodeName==='A';if(!inline&&(r.width<23.5||r.height<23.5))add('size',e,`${Math.round(r.width)} x ${Math.round(r.height)} px: ${nameOf(e)}`)}
  if([...e.childNodes].some(n=>n.nodeType===3&&clean(n.nodeValue))&&!off(e)&&!e.closest('svg')&&e.nodeName!=='OPTION'){const bad=contrast(e,s.color,s);if(bad)add('contrast',e,bad+' "'+clean(e.textContent).slice(0,50)+'"')}
  if(e.closest('svg')&&e.nodeName==='text'&&clean(e.textContent)){const bad=contrast(e.closest('svg'),s.fill,s);if(bad)add('contrast',e,bad+' "'+clean(e.textContent)+'"')}
  if(e.placeholder&&!e.value&&!off(e)){const p=getComputedStyle(e,'::placeholder'),bad=contrast(e,p.color,s);if(bad)add('contrast',e,'placeholder '+bad)}
 }
 const ids=new Map();for(const e of document.querySelectorAll('[id]'))ids.set(e.id,(ids.get(e.id)||0)+1);
 for(const [id,n] of ids)if(n>1)add('ref','#'+id,`${n} elements with this id`);
 for(const a of ['aria-labelledby','aria-describedby','aria-controls'])for(const e of document.querySelectorAll(`[${a}]`))for(const id of e.getAttribute(a).split(/\s+/))if(id&&!ids.has(id))add('ref',e,`${a}="${id}" points at nothing`);
 for(const e of document.querySelectorAll('label[for]'))if(!ids.has(e.htmlFor))add('ref',e,`label for="${e.htmlFor}" points at nothing`);
 if(!modal){
  if(!document.documentElement.lang)add('page','html','no language');if(!clean(document.title))add('page','html','no title');
  const mains=all.filter(e=>shown(e)&&e.matches('main,[role=main]')).length;if(mains!==1)add('page','main',`${mains} main areas`);
  const hs=vis.filter(e=>/^H[1-6]$/.test(e.nodeName)&&!hiddenToAT(e)&&!e.closest('[role=dialog]')),h1=hs.filter(h=>h.nodeName==='H1');
  if(!h1.length||new Set(h1.map(h=>h.closest('[lang]')?.lang)).size!==h1.length)add('page','h1',`${h1.length} h1 on screen: ${h1.map(h=>h.textContent).join(' / ')}`);
  let last=0;for(const h of hs){const n=+(h.getAttribute('aria-level')||h.nodeName[1]);if(last&&n>last+1)add('page',h,`h${last} then h${n}: ${h.textContent}`);last=n}
 }
 return out;
};
/** The focused element, and whether it looks different from when it is not focused. */
window.cardsteadFocus=()=>{const e=document.activeElement;if(!e||e===document.body)return null;
 const look=x=>{const s=getComputedStyle(x);return [s.outlineStyle==='none'||parseFloat(s.outlineWidth)===0?'':s.outline,s.boxShadow,s.borderColor,s.backgroundColor,s.textDecoration].join('|')};
 const box=e.matches('input[type=checkbox],input[type=radio],input[type=file]')&&e.closest('label')||e;const on=look(e)+look(box),r=e.getBoundingClientRect();const id=(e.dataset.a11y||=String(window.__a11yN=(window.__a11yN||0)+1));
 // Leaving a date field would send Tab back to its first part: there the outline alone counts.
 if(/^(date|time|month|week|datetime-local)$/.test(e.type))return {id,where:where(e),name:nameOf(e).slice(0,60),seen:!!look(e).split('|')[0],visible:shown(e)};
 e.blur();const plain=look(e)+look(box);e.focus({preventScroll:true});
 return {id,where:where(e),name:nameOf(e).slice(0,60),seen:on!==plain,visible:shown(e)&&r.width>1}};
window.cardsteadTabbable=()=>[...document.querySelectorAll(FOCUS)].filter(e=>shown(e)&&e.tabIndex>=0&&!off(e)&&!(e.type==='radio'&&!e.checked)).length;
})();
