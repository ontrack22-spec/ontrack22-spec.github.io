'use strict';
/* Illustrative system locations, not a model-specific service diagram. */
(() => {
 const root=document.getElementById('vehicle-system-map');
 if(!root)return;
 const art=root.querySelector('.system-map-art'), controls=root.querySelector('.system-map-controls');
 const shape=root.querySelector('select'), detail=root.querySelector('.system-map-detail');
 const legend=root.querySelector('.system-map-legend');
 const places=[
  ['cooling',1,54,48,146,52],['engine',2,54,105,153,103],
  ['transmission',3,54,164,158,157],['ac',4,54,244,152,231],
  ['electrical',5,306,84,212,84],['brakes',6,306,143,247,111],
  ['suspension',7,306,306,244,345],['tires',8,306,380,258,355]
 ];
 const bodies={
  sedan:'M125 20 Q180 5 235 20 Q254 26 258 54 L258 378 Q257 421 238 438 Q180 452 122 438 Q103 421 102 378 L102 54 Q106 26 125 20Z',
  hatch:'M125 20 Q180 5 235 20 Q254 26 258 54 L258 382 Q257 427 242 439 Q180 445 118 439 Q103 427 102 382 L102 54 Q106 26 125 20Z',
  suv:'M125 18 Q180 7 235 18 Q257 24 260 50 L260 395 Q259 430 242 444 Q180 449 118 444 Q101 430 100 395 L100 50 Q103 24 125 18Z'
 };
 const wheel=(x,y)=>'<g><rect x="'+x+'" y="'+y+'" width="17" height="49" rx="6" fill="#30444a" stroke="#182d32" stroke-width="2"/><path d="M'+(x+4)+' '+(y+7)+'v35m5-35v35" stroke="#839b9c" stroke-width="1.5"/></g>';
 const brake=(x,y)=>'<g data-part="brakes" class="map-part"><circle cx="'+x+'" cy="'+y+'" r="10"/><circle cx="'+x+'" cy="'+y+'" r="4" fill="#fff" stroke="none"/></g>';
 const suspension=(x,y)=>'<g data-part="suspension" class="map-part"><path d="M'+(x-8)+' '+(y-12)+'l16 6-16 6 16 6-16 6" fill="none" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></g>';
 const wheels=wheel(91,85)+wheel(252,85)+wheel(91,326)+wheel(252,326);
 const pins=places.map(([id,n,x,y,ax,ay])=>'<g data-map-system="'+id+'" class="map-pin" role="button" tabindex="0"><path d="M'+x+' '+y+' L'+ax+' '+ay+'" class="map-leader"/><circle cx="'+x+'" cy="'+y+'" r="16"/><text x="'+x+'" y="'+(y+5)+'" text-anchor="middle">'+n+'</text></g>').join('');
 art.innerHTML='<svg viewBox="0 0 360 466" aria-label="رسم توضيحي من أعلى لأنظمة العربية" role="group" xmlns="http://www.w3.org/2000/svg">'+
 '<defs><linearGradient id="map-body-fill" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#f5faf7"/><stop offset="1" stop-color="#c8dcd4"/></linearGradient></defs>'+
 wheels+'<path class="map-body" d="'+bodies.sedan+'" fill="url(#map-body-fill)" stroke="#46675f" stroke-width="2.5"/>'+
 '<path d="M116 58 Q180 41 244 58 M114 180 Q180 190 246 180 M114 345 Q180 355 246 345 M119 412 Q180 421 241 412" fill="none" stroke="#718b82" stroke-width="2"/>'+
 '<path d="M121 188 Q180 170 239 188 L229 218 Q180 207 131 218Z M131 322 Q180 334 229 322 L237 341 Q180 352 123 341Z" fill="#779a9e" stroke="#49686c" stroke-width="1.5"/>'+
 '<g data-part="cooling" class="map-part"><rect x="139" y="43" width="82" height="16" rx="5"/><path d="M149 47h62m-62 4h62m-62 4h62" fill="none" stroke-width="1.5"/></g>'+
 '<g data-part="engine" class="map-part"><rect x="130" y="69" width="70" height="64" rx="10"/><path d="M141 83h48m-48 10h48m-48 10h48m-48 10h48" fill="none" stroke-width="2"/></g>'+
 '<g data-part="electrical" class="map-part"><rect x="205" y="68" width="31" height="30" rx="4"/><path d="M211 78h8m-4-4v8m9-4h7" fill="none" stroke-width="2"/></g>'+
 '<g data-part="transmission" class="map-part"><path d="M151 137h48l-5 25-12 17h-16l-12-17z"/><circle cx="174" cy="153" r="8" fill="none" stroke-width="2"/></g>'+
 '<g data-part="ac" class="map-part"><rect x="144" y="223" width="72" height="39" rx="8"/><path d="M154 233h52m-52 8h52m-52 8h52" fill="none" stroke-width="2"/></g>'+
 '<g fill="#e3eee9" stroke="#829b90" stroke-width="1.5"><rect x="132" y="270" width="35" height="42" rx="9"/><rect x="193" y="270" width="35" height="42" rx="9"/></g>'+
 '<g data-part="tires" class="map-part map-tires"><rect x="91" y="85" width="17" height="49" rx="6"/><rect x="252" y="85" width="17" height="49" rx="6"/><rect x="91" y="326" width="17" height="49" rx="6"/><rect x="252" y="326" width="17" height="49" rx="6"/></g>'+
 brake(115,109)+brake(245,109)+brake(115,350)+brake(245,350)+suspension(125,145)+suspension(235,145)+suspension(125,365)+suspension(235,365)+pins+'</svg>';
 const buttons=new Map();
 for(const [id,n] of places){
  const label=systemLabel(id),b=document.createElement('button');b.type='button';b.className='system-map-choice';b.dataset.mapSystem=id;
  const number=document.createElement('span');number.className='map-number';number.textContent=String(n);
  const name=document.createElement('span');name.className='map-name';name.textContent=label;
  const sub=document.createElement('small');sub.className='map-state';
  b.append(number,name,sub);controls.append(b);buttons.set(id,b);
  art.querySelector('[data-map-system="'+id+'"]').setAttribute('aria-label',label);
 }
 const classify=s=>{
  const t=normalizedService(s);
  if(/تكييف|مكيف|تبريد الكابينه|air condition|a c |cabin filter|pollen/.test(t))return 'ac';
  if(/فرامل|تيل|طنابير|brake/.test(t))return 'brakes';
  if(/فتيس|ناقل الحركه|transmission|gearbox|cvt/.test(t))return 'transmission';
  if(/عفشه|مساعدين|مقصات|suspension|shock absorber|strut/.test(t))return 'suspension';
  if(/كاوتش|اطارات|tyre|tire|wheel rotation/.test(t))return 'tires';
  if(/بطاريه|كهرباء|كهربا|battery|electrical/.test(t))return 'electrical';
  if(/سائل التبريد|مياه الردياتير|ردياتير|coolant|radiator|cooling/.test(t))return 'cooling';
  if(/محرك|بوجيه|فلتر الزيت|engine|spark plug|motor oil/.test(t))return 'engine';
  return null;
 };
 const cache=new Map();let request=0,currentKey='',schedule=null;
 const vehicle=()=>listedCars().find(c=>c.id===activeCar)??null;
 const shapeKey=c=>'ontrack-map-shape-v1:'+JSON.stringify([c.id,c.type??'',c.model??'']);
 const guess=c=>{const s=[c?.type,c?.model,c?.name].join(' ').toLowerCase();return /suv|كروس|كروس اوفر|جيب|4x4/.test(s)?'suv':/hatch|هاتش|hatchback/.test(s)?'hatch':'sedan'};
 function getShape(c){if(!c)return 'sedan';try{let v=localStorage.getItem(shapeKey(c));return Object.hasOwn(bodies,v)?v:guess(c)}catch{return guess(c)}}
 function loadReference(c){
  let pref=c&&typeof referencePreference==='function'?referencePreference(c):{};
  let path=typeof pref.path==='string'&&referencePath.test(pref.path)?pref.path:'';
  let key=c&&path?JSON.stringify([c.id,c.type,c.model,c.modelYear,path]):'';
  if(key===currentKey)return;
  currentKey=key;schedule=null;let seq=++request;
  if(!key)return;
  if(!cache.has(path))cache.set(path,readScheduleJson(path).catch(()=>null));
  cache.get(path).then(data=>{
   if(seq!==request)return;
   if(data?.scope?.market==='EG'&&data.distance_unit==='km'&&Array.isArray(data.items))schedule={path,data};
   render(false);
  });
 }
 function states(c){
  const result=new Map(places.map(([id])=>[id,{state:'unknown',text:'مفيش موعد مرجعي مؤكد',rank:0}]));
  if(!c||!schedule)return result;
  try{
   let pref=referencePreference(c),ctx=serviceContext(localDate(),null,null);
   for(const entry of scheduleEntries(schedule.data)){
    let id=classify(entry.label);if(!id)continue;
    let cmp=compareService(schedule.path,entry,ctx,pref.origin??null),t=cmp.target;
    if(!t||cmp.state==='conditional'||cmp.state==='ended')continue;
    let state='',rank=0;
    if(cmp.state==='reached'){state='reached';rank=2}
    else if(cmp.state==='open'&&((t.km!=null&&ctx.km!=null&&t.km-ctx.km<=1000&&t.km>ctx.km)||(t.date&&ctx.date&&Date.parse(t.date)-Date.parse(ctx.date)<=30*86400000&&t.date>ctx.date))){state='soon';rank=1}
    if(rank>result.get(id).rank)result.set(id,{state,text:rank===2?'وصل لموعد مرجعي؛ راجع السجل':'موعد مرجعي قريب',rank});
    else if(!result.get(id).rank)result.set(id,{state:'normal',text:'لا يوجد موعد قريب ظاهر',rank:0});
   }
  }catch{}
  return result;
 }
 function render(check=true){
  let c=vehicle();if(check)loadReference(c);
  shape.value=getShape(c);shape.disabled=!c;
  art.querySelector('.map-body').setAttribute('d',bodies[shape.value]);
  let status=states(c);
  for(const [id,b] of buttons){
   let s=status.get(id),selected=activeSystem===id;
   b.dataset.state=s.state;b.setAttribute('aria-pressed',String(selected));b.querySelector('.map-state').textContent=s.text;
   let pin=art.querySelector('[data-map-system="'+id+'"]');pin.dataset.state=s.state;pin.setAttribute('aria-pressed',String(selected));
   for(const part of art.querySelectorAll('[data-part="'+id+'"]')){part.dataset.state=s.state;part.classList.toggle('is-selected',selected)}
  }
  let n=activeSystem==='all'?null:rows.filter(r=>storedSystems(r).includes(activeSystem));
  detail.replaceChildren();
  let title=document.createElement('strong');title.textContent=n?systemLabel(activeSystem):'اختار نظام من الرسمة';
  let desc=document.createElement('p');desc.textContent=n?'عدد السجلات: '+fmt.format(n.length)+(n[0]?.date?' · آخر تسجيل: '+dateFmt.format(new Date(n[0].date+'T12:00:00')):''):'اضغط على رقم أو اسم النظام لعرض سجلاته.';
  detail.append(title,desc);
  if(n){let link=document.createElement('button');link.type='button';link.className='light';link.textContent='عرض سجل النظام';link.onclick=()=>document.getElementById('records-title').scrollIntoView({behavior:'smooth',block:'start'});detail.append(link)}
  legend.hidden=!schedule;
 }
 function choose(id){if(!buttons.has(id))return;selectSystem(activeSystem===id?'all':id);render()}
 controls.addEventListener('click',e=>{let b=e.target.closest('[data-map-system]');if(b)choose(b.dataset.mapSystem)});
 art.addEventListener('click',e=>{let p=e.target.closest('[data-map-system]');if(p)choose(p.dataset.mapSystem)});
 art.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){let p=e.target.closest('[data-map-system]');if(p){e.preventDefault();choose(p.dataset.mapSystem)}}});
 shape.addEventListener('change',()=>{let c=vehicle();if(c&&Object.hasOwn(bodies,shape.value)){try{localStorage.setItem(shapeKey(c),shape.value)}catch{}render()}});
 window.addEventListener('ontrack-system-map-refresh',()=>render());
 document.addEventListener('close',()=>render(),true);
 window.addEventListener('storage',()=>render());
 render();
})();
