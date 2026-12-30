'use strict';
const el = id => document.getElementById(id);
const form = el('form');
const field = name => form.elements.namedItem(name);
const fmt = new Intl.NumberFormat('ar-EG',{maximumFractionDigits:2});
const dateFmt = new Intl.DateTimeFormat('ar-EG',{dateStyle:'medium'});
let db, rows=[], allRows=[], cars=[], activeCar=0, editing=null, busy=false;
try{const saved=Number(localStorage.getItem('car-maintenance-active-v2'));if(Number.isSafeInteger(saved)&&saved>0)activeCar=saved}catch{}
const systems=[
 ['all','الكل','<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>'],
 ['engine','الموتور','<path d="M3 10v6m0-3h3m3-7h7m-3 0v3m-7 2h3l2-2h5l2 3h3v6h-5l-2-2H6z"/>'],
 ['brakes','الفرامل','<circle cx="11" cy="12" r="8"/><circle cx="11" cy="12" r="2"/><path d="M10 7h.01M6 12h.01m5 5h.01m6-12 3 2 2 6-2 3-3-2"/>'],
 ['electrical','الكهرباء والبطارية','<rect x="3" y="7" width="18" height="12" rx="2"/><path d="M7 5v2m10-2v2m-11 6h5m-2.5-2.5v5M15 13h3"/>'],
 ['cooling','التبريد','<path d="M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0zm2-6v9m5-10h3m-3 4h2"/><circle cx="12" cy="18" r="1"/>'],
 ['transmission','الفتيس','<circle cx="6" cy="5" r="1.5"/><circle cx="12" cy="5" r="1.5"/><circle cx="18" cy="5" r="1.5"/><circle cx="6" cy="19" r="1.5"/><circle cx="12" cy="19" r="1.5"/><path d="M6 7v10m6-10v10m6-10v5H6"/>'],
 ['suspension','العفشة','<path d="m7 4 13 13M4 7l3-3m10 16 3-3M7 10l3-3m-1 6 4-4m-1 7 4-4m-1 7 4-4"/>'],
 ['tires','الكاوتش','<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="m8 4 2 3m10 1-3 2m-1 10-2-3m-10-1 3-2"/>'],
 ['ac','التكييف','<path d="M12 3v18M4 7l16 10M4 17 20 7M9 5l3 2 3-2M9 19l3-2 3 2M4 10l3-1V6m10 12v-3l3-1M4 14l3 1v3m10-12v3l3 1"/>'],
 ['other','أخرى','<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>']
];
let activeSystem='all',storageReady=false,entrySystems=new Set();
const systemLabel=id=>systems.find(s=>s[0]===id)?.[1];
const validSystem=id=>typeof id==='string'&&id!=='all'&&!!systemLabel(id);
const storedSystems=row=>[...new Set((Array.isArray(row.systems)?row.systems:[row.system]).filter(validSystem))];
const systemsText=row=>storedSystems(row).map(systemLabel).join('، ');
function renderSystemView(){
 const label=systemLabel(activeSystem);
 const buckets=new Map(systems.map(([id])=>[id,[]]));
 buckets.set('all',rows);
 for(const row of rows)for(const id of storedSystems(row))buckets.get(id).push(row);
 for(const b of el('system-strip').children){
  const id=b.dataset.system,count=fmt.format(buckets.get(id).length);
  b.setAttribute('aria-pressed',String(id===activeSystem));
  b.setAttribute('aria-label',systemLabel(id)+'، عدد الصيانات: '+count);
  b.querySelector('.system-count').textContent=count;
 }
 const shown=buckets.get(activeSystem);
 el('records-title').textContent=activeSystem==='all'?'سجل الأعطال والصيانة':'سجل '+label;
 el('empty').textContent=activeSystem==='all'?'لسه مفيش أعطال أو صيانة مسجّلة.':'لسه مفيش سجلات للنظام ده.';
 el('empty').hidden=shown.length>0;
 renderRecords(shown);
}
function selectSystem(id){
 activeSystem=systemLabel(id)?id:'all';
 renderSystemView();
}
function systemButton(id,label,icon,action){
 const b=button('', 'system-tab',action);
 b.dataset.system=id;
 b.innerHTML='<span class="system-icon"><svg viewBox="0 0 24 24" aria-hidden="true">'+icon+'</svg></span>';
 b.append(p('span',label,'system-name'));
 return b;
}
function reflectEntrySystems(){
 for(const b of el('entry-system-strip').children)b.setAttribute('aria-pressed',String(entrySystems.has(b.dataset.system)));
}
function setEntrySystems(ids){
 entrySystems=new Set(ids);
 reflectEntrySystems();
 el('entry-system-strip').scrollLeft=0;
}
for(const [id,label,icon] of systems){
 const tab=systemButton(id,label,icon,()=>selectSystem(id));
 const count=p('span',fmt.format(0),'system-count');
 count.setAttribute('aria-hidden','true');
 tab.append(count);
 el('system-strip').append(tab);
 if(validSystem(id)){
  const b=systemButton(id,label,icon,()=>{
   if(entrySystems.has(id))entrySystems.delete(id);else entrySystems.add(id);
   reflectEntrySystems();
  });
  b.setAttribute('aria-pressed','false');
  el('entry-system-strip').append(b);
 }
}
const views=['home','cars','more'];
const nav=document.querySelector('.bottom-nav'),dockPath=el('dock-path');
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
let dockX=null,dockFrame=0;
function drawDock(x){const w=nav.clientWidth,h=nav.clientHeight;if(!w||!h)return;dockPath.setAttribute('d',`M0 0 H${x-54} C${x-39} 0 ${x-35} 5 ${x-28} 16 C${x-21} 31 ${x-12} 36 ${x} 36 C${x+12} 36 ${x+21} 31 ${x+28} 16 C${x+35} 5 ${x+39} 0 ${x+54} 0 H${w} V${h} H0Z`)}
function moveDock(animate=true){const a=nav.querySelector('[aria-current="page"]').getBoundingClientRect(),outer=nav.getBoundingClientRect();const goal=a.left+a.width/2-outer.left;const from=dockX??goal;cancelAnimationFrame(dockFrame);
if(!animate||reducedMotion.matches||Math.abs(from-goal)<1){dockX=goal;drawDock(goal);return}
let start;function tick(now){start??=now;const t=Math.min(1,(now-start)/300);dockX=from+(goal-from)*(1-Math.pow(1-t,3));drawDock(dockX);if(t<1)dockFrame=requestAnimationFrame(tick)}dockFrame=requestAnimationFrame(tick)}
window.addEventListener('resize',()=>moveDock(false));
function renderView(){
 const dest=location.hash.slice(1),catalog=dest==='catalog'||dest.startsWith('catalog?')||(!dest&&new URLSearchParams(location.search).get('ai')==='maintenance-batch'),view=catalog?'cars':views.includes(dest)?dest:'home';
 el('view-catalog').hidden=!catalog;
 for(const k of views){
  el('view-'+k).hidden=k!==view||catalog;
  const link=document.querySelector('[data-view="'+k+'"]');
  if(k===view)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
 }
 moveDock();window.scrollTo(0,0);
}
window.addEventListener('hashchange',renderView);renderView();
function localDate(){const n=new Date();return [n.getFullYear(),n.getMonth()+1,n.getDate()].map(x=>String(x).padStart(2,'0')).join('-')}
function norm(s){return s.trim().replace(/[٠-٩۰-۹]/g,c=>{const n=c.charCodeAt(0);return String(n>=1776?n-1776:n-1632)}).replace(/٫/g,'.')}
function openDB(){return new Promise((ok,no)=>{const r=indexedDB.open('car-maintenance-local-v1',2);r.onupgradeneeded=()=>{const s=r.result.objectStoreNames;if(!s.contains('maintenance'))r.result.createObjectStore('maintenance',{keyPath:'id',autoIncrement:true});if(!s.contains('cars'))r.result.createObjectStore('cars',{keyPath:'id',autoIncrement:true});};r.onsuccess=()=>{const conn=r.result;conn.onversionchange=()=>conn.close();ok(conn);};r.onerror=()=>no(r.error);r.onblocked=()=>no(new Error('blocked'));})}
function transact(mode,fn,store='maintenance'){return new Promise((ok,no)=>{const t=db.transaction(store,mode),r=fn(t.objectStore(store));t.oncomplete=()=>ok(r.result);t.onerror=()=>no(t.error||r.error);t.onabort=()=>no(t.error||r.error);})}
function reset(){editing=null;form.reset();setEntrySystems([]);field('date').value=localDate();el('form-title').textContent='سجّل عطل أو صيانة';el('save').textContent='حفظ الصيانة';el('cancel').hidden=true}
function edit(row){setEntrySystems(storedSystems(row));editing=row.id;for(const k of ['job','date','km','cost','shop','note'])field(k).value=row[k]??'';el('form-title').textContent='تعديل السجل';el('save').textContent='حفظ التعديل';el('cancel').hidden=false;}
function button(txt,css,act){const b=document.createElement('button');b.type='button';b.className=css;b.textContent=txt;b.addEventListener('click',act);return b}
function p(tag,txt,css){const n=document.createElement(tag);n.textContent=txt;if(css)n.className=css;return n}
const defaultCarName='العربية الأولى';
function listedCars(){
 const legacy=cars.find(car=>car.id===0)??(allRows.some(r=>(r.carId??0)===0)?{id:0,name:defaultCarName}:null);
 return [...(legacy?[legacy]:[]),...cars.filter(car=>car.id!==0)];
}
const carDetailLimits={type:80,model:100,modelYear:4,plate:30,ownerPhone:30};
function cleanCarDetails(input){
 const details={};
 for(const [field,limit] of Object.entries(carDetailLimits)){
  if(input[field]==null)continue;
  if(typeof input[field]!=='string')throw Error(field);
  const value=(field==='modelYear'?norm(input[field]):input[field].trim());
  if(!value)continue;
  if(value.length>limit||(field==='modelYear'&&!/^[1-9][0-9]{3}$/.test(value)))throw Error(field);
  if(field==='ownerPhone'&&(!/^\+?[0-9٠-٩۰-۹ ()-]+$/.test(value)||!/[0-9٠-٩۰-۹]/.test(value)))throw Error(field);
  details[field]=value;
 }
 return details;
}
const carDetailsDialog=el('car-details-dialog'),carDetailsForm=el('car-details-form');
const carDetailsSave=el('car-details-save'),carDetailsCancel=el('car-details-cancel'),carDetailsError=el('car-details-error');
let detailsCarId=null,addingCar=false;
const getDetailsField=name=>carDetailsForm.elements.namedItem(name);
const carTypeSelect=el('car-type-select'), carTypeCustom=el('car-type-custom');
const customTypeChoice='__custom__';
let carTypeOptions=[],initialType='',typeTouched=false;
function parseCarTypes(text){
 if(text.length>50000)return [];
 return [...new Set(text.split(/\r?\n/).map(line=>line.trim()).filter(line=>line&&!line.startsWith('#')&&line.length<=80&&line!==customTypeChoice))].slice(0,300);
}
const carTypesCacheKey='ontrack-vehicle-types-v1';
async function fetchCarTypes(){
 const url='https://raw.githubusercontent.com/ontrack22-spec/ontrack22-spec.github.io/ontrack-catalog/vehicle-types.txt';
 try{
  const res=await fetch(url,{cache:'no-cache',credentials:'omit',signal:AbortSignal.timeout(5000)});
  if(!res.ok||!res.headers.get('content-type')?.startsWith('text/plain'))throw Error('catalog');
  const raw=await res.text();
  const types=parseCarTypes(raw);
  if(!types.length&&!raw.split(/\r?\n/).some(line=>line.trim()==='# ontrack-catalog-empty'))throw Error('catalog');
  carTypeOptions=types;
  try{localStorage.setItem(carTypesCacheKey,types.join('\n'))}catch{}
  return;
 }catch{}
 try{const cached=localStorage.getItem(carTypesCacheKey);if(cached!==null){carTypeOptions=parseCarTypes(cached);return}}catch{}
 try{
  const res=await fetch('./vehicle-types.txt',{cache:'no-cache'});
  if(res.ok&&!res.headers.get('content-type')?.includes('text/html'))carTypeOptions=parseCarTypes(await res.text());
 }catch{/* Manual entry remains available. */}
}
const brandPicker=el('brand-picker-dialog'), brandOpen=el('brand-picker-open');
const brandSearch=el('brand-picker-search'), brandGrid=el('brand-picker-grid');
const brandAssets=window.ontrackBrandAssets??Object.create(null);
function normalizedBrandSearch(value){
 return value.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/[إأآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[^\p{L}\p{N}]+/gu,'');
}
function vehicleBrandIcon(name){
  const icon=p('span','','brand-tile-logo');icon.setAttribute('aria-hidden','true');
  const lookup=normalizedBrandSearch(name);
  const key=Object.hasOwn(brandAssets,name)?name:lookup&&Object.keys(brandAssets).find(k=>normalizedBrandSearch(k)===lookup||normalizedBrandSearch(brandAssets[k][2]??'')===lookup);
  const info=key?brandAssets[key]:null;
  if(info&&Number.isInteger(info[0])&&Number.isInteger(info[1])){
   icon.classList.add('has-brand-icon');icon.style.setProperty('--logo-x',(-info[0]*42)+'px');icon.style.setProperty('--logo-y',(-info[1]*42)+'px');
  }else{
   icon.innerHTML='<svg viewBox="0 0 24 24" width="27" height="27" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 11 1.5-4a2 2 0 0 1 1.9-1.3h9.2a2 2 0 0 1 1.9 1.3l1.5 4M5 17v2m14-2v2M3 12a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v5H3zm4 2h.01m10 0h.01"/></svg>';
  }
  return icon;
}
function renderBrandCards(){
 const query=normalizedBrandSearch(brandSearch.value);
 const filtered=carTypeOptions.filter(name=>{
  const info=Object.hasOwn(brandAssets,name)?brandAssets[name]:[];
  return normalizedBrandSearch(name+(info[2]??'')).includes(query);
 });
 const cards=filtered.map(name=>{
  const tile=button('', 'brand-card',()=>chooseBrand(name));
  const icon=vehicleBrandIcon(name);
  tile.setAttribute('aria-pressed',String(carTypeSelect.value===name));
  tile.append(icon,p('span',name,'brand-card-name'));return tile;
 });
 brandGrid.replaceChildren(...cards);
 el('brand-picker-empty').hidden=cards.length>0;
}
function updateBrandLabel(){
 const selected=carTypeSelect.value;
 el('brand-current').textContent=selected===customTypeChoice?'أخرى (اكتب الماركة)':selected||'اختار ماركة السيارة';
}
function chooseBrand(value){
 carTypeSelect.value=value;typeTouched=true;
 carTypeCustom.hidden=value!==customTypeChoice;
 brandChangedForModels();
 updateBrandLabel();brandPicker.close();if(value===customTypeChoice)getDetailsField('type').focus();else brandOpen.focus();
}
brandOpen.onclick=()=>{
 if(!carDetailsDialog.open||brandPicker.open)return;
 brandSearch.value='';renderBrandCards();brandPicker.showModal();brandPicker.scrollTop=0;
};
el('brand-picker-close').onclick=()=>brandPicker.close();
el('brand-picker-custom').onclick=()=>chooseBrand(customTypeChoice);
el('brand-picker-clear').onclick=()=>chooseBrand('');
brandSearch.addEventListener('input',renderBrandCards);
function setCarTypeOptions(saved){
 carTypeSelect.replaceChildren(new Option('اختار ماركة السيارة',''),...carTypeOptions.map(type=>new Option(type,type)),new Option('أخرى (اكتب الماركة)',customTypeChoice));
 carTypeSelect.value=!saved?'':carTypeOptions.includes(saved)?saved:customTypeChoice;
 carTypeCustom.hidden=carTypeSelect.value!==customTypeChoice;
 getDetailsField('type').value=saved??'';
 updateBrandLabel();if(brandPicker.open)renderBrandCards();
}
carTypeSelect.addEventListener('change',()=>{
 typeTouched=true;
 carTypeCustom.hidden=carTypeSelect.value!==customTypeChoice;
 if(!carTypeCustom.hidden)getDetailsField('type').focus();
});
getDetailsField('type').addEventListener('input',()=>{typeTouched=true});
void fetchCarTypes().then(()=>{if(carDetailsDialog.open&&!typeTouched)setCarTypeOptions(initialType)});
const modelOpen=el('model-picker-open'), modelPicker=el('model-picker-dialog');
const modelGrid=el('model-picker-grid'), modelSearch=el('model-picker-search');
const modelEmpty=el('model-picker-empty'), modelCustom=el('car-model-custom');
const modelCatalog=window.ontrackCarModels??Object.create(null);
const modelCarIcon='<svg viewBox="0 0 24 24" width="27" height="27" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 11 1.5-4a2 2 0 0 1 1.9-1.3h9.2a2 2 0 0 1 1.9 1.3l1.5 4M5 17v2m14-2v2M3 12a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v5H3zm4 2h.01m10 0h.01"/></svg>';
let modelBrandDraft='';
let modelManual=false;
function selectedCarBrand(){
 return carTypeSelect.value===customTypeChoice?getDetailsField('type').value.trim():carTypeSelect.value;
}
function modelsForBrand(brand){
 if(Object.hasOwn(modelCatalog,brand))return modelCatalog[brand];
 const normalized=normalizedBrandSearch(brand);
 if(!normalized)return [];
 const match=Object.keys(modelCatalog).find(key=>{
  const info=Object.hasOwn(brandAssets,key)?brandAssets[key]:[];
  return normalizedBrandSearch(key)===normalized||normalizedBrandSearch(info[2]??'')===normalized;
 });
 return match?modelCatalog[match]:[];
}
function updateModelLabel(){
 const model=getDetailsField('model').value.trim();
 el('model-current').textContent=model||(modelManual?'أخرى (اكتب الموديل)':'اختار الموديل');
 modelCustom.hidden=!modelManual;
}
function brandChangedForModels(){
 const brand=selectedCarBrand();
 if(normalizedBrandSearch(modelBrandDraft)!==normalizedBrandSearch(brand)){
  getDetailsField('model').value='';modelManual=false;updateModelLabel();
 }
 modelBrandDraft=brand;
}
function chooseModel(value,manual=false){
 modelManual=manual;
 if(!manual)getDetailsField('model').value=value;
 updateModelLabel();modelPicker.close();
 if(manual)getDetailsField('model').focus();else modelOpen.focus();
}
function renderModelCards(){
 const brand=selectedCarBrand(),models=modelsForBrand(brand),query=normalizedBrandSearch(modelSearch.value);
 const filtered=models.filter(item=>normalizedBrandSearch(item).includes(query));
 const selected=getDetailsField('model').value;
 modelGrid.replaceChildren(...filtered.map(item=>{
  const tile=button('', 'brand-card',()=>chooseModel(item));
  const icon=p('span','','brand-tile-logo');icon.setAttribute('aria-hidden','true');icon.innerHTML=modelCarIcon;
  const label=p('span',item,'brand-card-name');label.dir='auto';
  tile.setAttribute('aria-pressed',String(selected===item));tile.append(icon,label);return tile;
 }));
 el('model-picker-brand').textContent=brand||'اختار الماركة أول لو عايز تعرض موديلاتها.';
 el('model-slider-hint').hidden=filtered.length<2;
 modelEmpty.hidden=filtered.length>0;
 modelEmpty.textContent=models.length?'مفيش موديلات مطابقة للبحث.':'مفيش موديلات مقترحة هنا. تقدر تكتب الموديل بنفسك.';
}
modelOpen.onclick=()=>{
 if(!carDetailsDialog.open||modelPicker.open)return;
 modelSearch.value='';renderModelCards();modelPicker.showModal();modelPicker.scrollTop=0;modelGrid.scrollLeft=0;
};
el('model-picker-close').onclick=()=>modelPicker.close();
el('model-picker-custom').onclick=()=>chooseModel('',true);
el('model-picker-clear').onclick=()=>chooseModel('');
modelSearch.addEventListener('input',()=>{renderModelCards();modelGrid.scrollLeft=0});
getDetailsField('type').addEventListener('change',brandChangedForModels);
getDetailsField('model').addEventListener('input',updateModelLabel);
function openCarDetails(car=null){
 if(!storageReady||busy)return;
 addingCar=car===null;detailsCarId=car?.id??null;
 el('car-details-title').textContent=addingCar?'إضافة عربية':'بيانات السيارة';
 const caption=el('car-details-name');caption.textContent=car?.name??'';caption.hidden=addingCar;
 carDetailsSave.textContent=addingCar?'حفظ العربية':'حفظ البيانات';
 for(const name of Object.keys(carDetailLimits))getDetailsField(name).value=car?.[name]??'';
 initialType=car?.type??'';typeTouched=false;setCarTypeOptions(initialType);
 modelBrandDraft=initialType;modelManual=Boolean(car?.model&&!modelsForBrand(initialType).includes(car.model));updateModelLabel();
 carDetailsError.textContent='';
 carDetailsDialog.showModal();
}
el('car-add').onclick=()=>openCarDetails();
carDetailsCancel.onclick=()=>{if(!carDetailsSave.disabled)carDetailsDialog.close()};
carDetailsDialog.addEventListener('cancel',event=>{if(carDetailsSave.disabled)event.preventDefault()});
carDetailsForm.addEventListener('submit',async event=>{
 event.preventDefault();
 if(!storageReady||busy||!carDetailsDialog.open)return;
 const isNew=addingCar;
 let id=detailsCarId;
 const car=isNew?null:listedCars().find(item=>item.id===id);
 if(!isNew&&!car)return;
 carDetailsError.textContent='';
 let details;
 try{
  details=cleanCarDetails(Object.fromEntries(Object.keys(carDetailLimits).map(name=>[name,name==='type'&&carTypeSelect.value!==customTypeChoice?carTypeSelect.value:getDetailsField(name).value])));
 }catch(error){
  const messages={modelYear:'اكتب سنة الموديل من أربع أرقام، مثل ٢٠١٣.',ownerPhone:'اكتب رقم موبايل صحيح بالأرقام.'};
  carDetailsError.textContent=messages[error.message]??'البيانات أطول من الحد المسموح.';
  getDetailsField(error.message)?.focus();return;
 }
 if(isNew&&!details.type){
  carDetailsError.textContent='اختار ماركة العربية أو اكتبها.';
  if(carTypeSelect.value===customTypeChoice)getDetailsField('type').focus();else brandOpen.focus();
  return;
 }
 busy=true;carDetailsSave.disabled=carDetailsCancel.disabled=true;
 try{
  if(isNew){
   const name=[details.type,details.model].filter(Boolean).join(' ').slice(0,120).trim();
   const draft={name,...details};
   id=await transact('readwrite',store=>store.add(draft),'cars');
   cars.push({...draft,id});if(!listedCars().some(c=>c.id===activeCar))activeCar=id;
  }else{
   const updated={...car};
   for(const name of Object.keys(carDetailLimits))delete updated[name];
   Object.assign(updated,details);
   if(id===0&&updated.name===defaultCarName&&!Object.keys(updated).some(name=>name!=='id'&&name!=='name')){
    await transact('readwrite',store=>store.delete(0),'cars');cars=cars.filter(item=>item.id!==0);
   }else{
    await transact('readwrite',store=>store.put(updated),'cars');cars=[...cars.filter(item=>item.id!==id),updated].sort((a,b)=>a.id-b.id);
   }
  }
  carDetailsDialog.close();renderCars();el('export').disabled=!cars.length&&!allRows.length;
  el('car-status').textContent=isNew?'تمت إضافة العربية. اختارها عشان تبدأ تسجل صيانتها.':'تم حفظ بيانات العربية.';
  el('car-list').querySelector('[data-details-id="'+id+'"]')?.focus();
 }catch{carDetailsError.textContent='البيانات ما اتحفظتش. جرّب تاني.'}
 finally{busy=false;carDetailsSave.disabled=carDetailsCancel.disabled=false}
});
function renderCars(){
 const list=listedCars();
 el('car-list').replaceChildren(...list.map(car=>{
  const li=p('li',''), identity=p('div','','car-list-identity'), actions=p('div','','car-actions');
  const make=p('strong',car.type?.trim()||car.name);
  make.dir='auto';identity.append(make);
  if(car.model?.trim()){
   const model=p('small',car.model,'car-list-model');model.dir='auto';identity.append(model);
  }
  if(car.id===activeCar)actions.append(p('small','محددة حاليًا'));
  else actions.append(button('اختيار','light',async()=>{
   if(busy)return;
   activeCar=car.id;try{localStorage.setItem('car-maintenance-active-v2',String(activeCar))}catch{}
   activeSystem='all';reset();el('status').textContent='';await refresh();location.hash='home';
  }));
  const settings=button('','light car-settings',()=>openCarDetails(car));
  settings.dataset.detailsId=String(car.id);settings.setAttribute('aria-label','بيانات العربية: '+car.name);settings.title='بيانات العربية';
  settings.innerHTML='<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.75h1.45l.56 2.21 1.63.68 1.96-1.17 2.05 2.05-1.17 1.96.68 1.63 2.21.56v2.66l-2.21.56-.68 1.63 1.17 1.96-2.05 2.05-1.96-1.17-1.63.68-.56 2.21h-2.9l-.56-2.21-1.63-.68-1.96 1.17-2.05-2.05 1.17-1.96-.68-1.63-2.21-.56v-2.66l2.21-.56.68-1.63-1.17-1.96L6.4 4.47l1.96 1.17 1.63-.68.56-2.21z"/><circle cx="12" cy="12" r="3"/></svg>';
  const vehicle=p('div','','car-list-vehicle');
  const logo=p('span','','car-list-brand-mark');logo.append(vehicleBrandIcon(car.type??''));
  vehicle.append(logo,identity);actions.append(settings);
  const remove=button('','light car-settings',()=>deleteVehicle(car));
  remove.title='مسح العربية';remove.setAttribute('aria-label','مسح العربية: '+(car.type||car.name));
  remove.innerHTML='<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="#b3483e" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-1 14H7L6 7m4 4v6m4-6v6"/></svg>';
  actions.append(remove);li.append(vehicle,actions);return li;
 }));
 const homeCar=list.find(car=>car.id===activeCar)??list[0];
 el('active-car').textContent=homeCar?.type?.trim()||homeCar?.name||'مفيش عربية مسجّلة';
 const homeModel=el('active-car-model');
 homeModel.textContent=homeCar?.model?.trim()||'';
 homeModel.hidden=!homeModel.textContent;
 homeModel.dir='auto';
 el('active-car-icon').replaceChildren(vehicleBrandIcon(homeCar?.type??''));
 el('active-car-icon').disabled=!homeCar;
}
// In-page confirmation; unlike window.confirm this has no browser origin heading.
let vehicleRemovalDialog=null;
function confirmVehicleRemoval(label){
 if(!vehicleRemovalDialog){
  const d=document.createElement('dialog');d.className='vehicle-delete-dialog';
  d.setAttribute('aria-labelledby','vehicle-delete-title');d.setAttribute('aria-describedby','vehicle-delete-description');
  const icon=p('div','','vehicle-delete-icon');icon.setAttribute('aria-hidden','true');
  icon.innerHTML='<svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3m3 0-1 14H7L6 7m4 4v6m4-6v6"/></svg>';
  const title=p('h2','مسح العربية','vehicle-delete-title');title.id='vehicle-delete-title';
  const desc=p('p','','vehicle-delete-description');desc.id='vehicle-delete-description';
  const actions=p('div','','vehicle-delete-actions');
  const cancel=button('إلغاء','light',()=>d.close('cancel'));cancel.autofocus=true;
  const accept=button('مسح نهائي','danger',()=>d.close('delete'));
  actions.append(cancel,accept);d.append(icon,title,desc,actions);document.body.append(d);vehicleRemovalDialog=d;
 }
 const d=vehicleRemovalDialog;if(d.open)return Promise.resolve(false);
 d.querySelector('#vehicle-delete-description').textContent='هتتمسح بيانات '+label+' وكل سجلات صيانتها من المتصفح نهائيًا. مش هتقدر ترجعها إلا من نسخة احتياطية.';
 d.returnValue='';
 return new Promise(resolve=>{
  d.addEventListener('close',()=>resolve(d.returnValue==='delete'),{once:true});
  d.showModal();
 });
}
async function deleteVehicle(car){
 if(busy||!storageReady)return;
 const label=[car.type,car.model].filter(Boolean).join(' ')||car.name||'العربية';
 if(!await confirmVehicleRemoval(label))return;
 busy=true;
 try{
  await new Promise((resolve,reject)=>{
   const tx=db.transaction(['cars','maintenance'],'readwrite');
   tx.objectStore('cars').delete(car.id);
   const records=tx.objectStore('maintenance'),req=records.openCursor();
   req.onsuccess=()=>{const cur=req.result;if(!cur)return;if((cur.value.carId??0)===car.id)cur.delete();cur.continue()};
   tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('delete'));tx.onerror=()=>reject(tx.error||Error('delete'));
  });
  cars=cars.filter(c=>c.id!==car.id);
  allRows=allRows.filter(r=>(r.carId??0)!==car.id);
  if(activeCar===car.id){activeCar=listedCars()[0]?.id??0;try{localStorage.setItem('car-maintenance-active-v2',String(activeCar))}catch{}}
  activeSystem='all';reset();await refresh();el('car-status').textContent='تم مسح العربية وسجلات صيانتها من المتصفح.';
 }catch{el('car-status').textContent='المسح ما تمّش. جرّب تاني.'}
 finally{busy=false}
}
const currentVehicle=()=>cars.find(car=>car.id===activeCar);
const isPurchaseKm=km=>Number.isSafeInteger(km)&&km>=0&&km<=999999999;
function isPurchaseDate(date){
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||date.startsWith('0000'))return false;
 const parsed=new Date(date+'T00:00:00Z');
 return Number.isFinite(+parsed)&&parsed.toISOString().slice(0,10)===date;
}
const startDialog=el('odometer-start-dialog'),purchaseKmInput=el('purchase-km'),purchaseDateInput=el('purchase-date');
let startCarId=null;
el('odometer-start-open').addEventListener('click',()=>{
 if(!storageReady||busy||!listedCars().some(c=>c.id===activeCar))return;
 const car=currentVehicle();
 startCarId=activeCar;
 purchaseKmInput.value=car?.purchaseKm??'';
 purchaseDateInput.value=car?.purchaseDate??'';
 el('odometer-start-error').textContent='';
 startDialog.showModal();
 purchaseKmInput.focus();
});
el('odometer-start-close').addEventListener('click',()=>{if(!busy)startDialog.close()});
startDialog.addEventListener('cancel',event=>{if(busy)event.preventDefault()});
el('odometer-start-form').addEventListener('submit',async event=>{
 event.preventDefault();
 if(!storageReady||busy||!startDialog.open||startCarId!==activeCar)return;
 const km=norm(purchaseKmInput.value),date=purchaseDateInput.value,error=el('odometer-start-error');
 if(km&&!/^[0-9]{1,9}$/.test(km)){error.textContent='اكتب قراءة العداد كرقم صحيح من غير فواصل.';purchaseKmInput.focus();return}
 if(date&&!isPurchaseDate(date)){error.textContent='اكتب تاريخ شراء صحيح.';purchaseDateInput.focus();return}
 error.textContent='';
 const updated={...(currentVehicle()??{id:0,name:defaultCarName})};
 if(km)updated.purchaseKm=Number(km);else delete updated.purchaseKm;
 if(date)updated.purchaseDate=date;else delete updated.purchaseDate;
 const keep=updated.id!==0||updated.name!==defaultCarName||Object.keys(updated).some(name=>name!=='id'&&name!=='name');
 busy=true;el('odometer-start-save').disabled=true;
 try{
  await transact('readwrite',store=>keep?store.put(updated):store.delete(0),'cars');
  cars=cars.filter(car=>car.id!==updated.id);
  if(keep)cars.push(updated);
  cars.sort((a,b)=>a.id-b.id);
  renderSummary(rows);
  el('export').disabled=!cars.length&&!allRows.length;
  startDialog.close();el('status').textContent='تم حفظ نقطة البداية.';
 }catch{error.textContent='نقطة البداية ما اتحفظتش. جرّب تاني.'}
 finally{busy=false;el('odometer-start-save').disabled=false}
});
function renderSummary(records){
 const lastReading=records.find(record=>Number.isFinite(record.km)&&record.km>=0);
 el('count').textContent=fmt.format(records.length);
 const car=currentVehicle(),purchaseKm=car?.purchaseKm,purchaseDate=car?.purchaseDate;
 const kmText=isPurchaseKm(purchaseKm)?fmt.format(purchaseKm)+' كم':'';
 el('odometer-summary-label').textContent=!lastReading&&kmText?'العداد عند الشراء':'قراءة العداد';
 el('latest-odometer').textContent=lastReading?fmt.format(lastReading.km)+' كم':kmText||'غير مسجّلة';
 el('route-purchase-km').textContent=kmText;
 const date=el('route-purchase-date');
 const when=isPurchaseDate(purchaseDate)?purchaseDate:null;
 date.textContent=when?dateFmt.format(new Date(when+'T12:00:00')):'';
 if(when)date.dateTime=when;else date.removeAttribute('datetime');
 el('route-purchase').hidden=!kmText&&!when;
 el('total').textContent=fmt.format(records.reduce((sum,record)=>sum+(record.cost??0),0))+' ج.م.';
}
async function refresh(){allRows=(await transact('readonly',s=>s.getAll())).sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id);
const available=listedCars();if(!available.some(c=>c.id===activeCar))activeCar=available[0]?.id??0;
try{localStorage.setItem('car-maintenance-active-v2',String(activeCar))}catch{}
el('odometer-start-open').disabled=!available.length;
rows=allRows.filter(row=>(row.carId??0)===activeCar);renderCars();
renderSummary(rows);el('export').disabled=!allRows.length&&!cars.length;renderSystemView();window.dispatchEvent(new Event('ontrack-records-refreshed'));}
function openEntry(row){
 if(!listedCars().some(c=>c.id===activeCar)){location.hash='cars';return}
 el('form-status').textContent='';
 if(row){edit(row)}else{reset();setEntrySystems(validSystem(activeSystem)?[activeSystem]:[])}
 el('cancel').hidden=false;
 el('cancel').textContent=row?'إلغاء التعديل':'إلغاء';
 el('form-dialog').showModal();
 if(typeof beginEntryMatch==='function')void beginEntryMatch(row);
 el('entry-system-strip').firstElementChild?.focus({preventScroll:true});
}
function jobLines(job){return String(job??'').split(/\r\n?|\n/).map(line=>line.trim()).filter(Boolean)}
function openDetails(row){
 const lines=jobLines(row.job);
 const jobs=el('record-jobs');
 el('record-name').textContent=lines.length===1?lines[0]:'بنود الصيانة';
 jobs.hidden=lines.length<2;
 jobs.replaceChildren(...(jobs.hidden?[]:lines.map(line=>p('li',line))));
 const values=[
  ['الأنظمة',systemsText(row)||'بدون تصنيف'],
  ['التاريخ',dateFmt.format(new Date(row.date+'T12:00:00'))],
  ['قراءة العداد',row.km==null?'غير مسجّلة':fmt.format(row.km)+' كم'],
  ['التكلفة',row.cost==null?'غير مسجّلة':fmt.format(row.cost)+' ج.م.'],
  ['الورشة',row.shop||'غير مسجّلة'],['ملاحظات',row.note||'بدون ملاحظات']
 ];
 el('record-fields').replaceChildren(...values.map(([key,value])=>{const item=p('div','');item.append(p('dt',key),p('dd',value));return item}));
 el('record-status').textContent='';
 el('record-controls').replaceChildren(button('تعديل','light',()=>{el('record-dialog').close();openEntry(row)}),button('حذف','danger',async()=>{
  if(busy||!confirm('تحذف عملية الصيانة دي؟'))return;
  busy=true;
  try{await transact('readwrite',s=>s.delete(row.id));await refresh();el('record-dialog').close();el('status').textContent='تم الحذف.'}
  catch{el('record-status').textContent='الحذف ما تمّش.'}
  finally{busy=false}
 }));
 el('record-dialog').showModal();
}
function drawRoute(){
 const map=el('route-map');
 const records=el('records');
 if(!records.clientWidth)return;
 const intro=52,end=112;
 const heights=Array.from(records.children).slice(0,-1).map(station=>station.getBoundingClientRect().height);
 const body=heights.reduce((total,height)=>total+height,0);
 const finish=intro+body+48;
 let y=intro+14,d='M -12 '+y;
 if(!heights.length)d+=' H 154 Q 180 '+y+' 180 '+(y+23)+' V '+finish;
 heights.forEach((height,i)=>{
  const next=y+height,right=i%2===0,firstTurn=y+60,lastTurn=next-60;
  const near=right?258:102,edge=right?327:33,control=right?304:56;
  d+=' H '+near+' C '+control+' '+y+' '+edge+' '+(y+25)+' '+edge+' '+firstTurn;
  if(lastTurn>firstTurn)d+=' V '+lastTurn;
  d+=' C '+edge+' '+(next-25)+' '+control+' '+next+' '+near+' '+next;
  if(i===heights.length-1){const turn=right?201:159;d+=' H '+turn+' Q 180 '+next+' 180 '+(next+22)+' V '+finish}
  y=next;
 });
 map.setAttribute('viewBox','0 0 360 '+(intro+body+end));
 el('route-bed').setAttribute('d',d);
 el('route-dash').setAttribute('d',d);
}
if(typeof ResizeObserver==='function')new ResizeObserver(drawRoute).observe(el('records'));
else window.addEventListener('resize',drawRoute);
const plusIcon='<path d="M12 5v14M5 12h14"/>';
const toolIcon='<path d="m14.8 6.7 2.5 2.5L21 5.5a5.5 5.5 0 0 1-7.1 7.1L7 19.5a1.8 1.8 0 0 1-2.5-2.5l6.9-6.9a5.5 5.5 0 0 1 7.1-7.1z"/>';
function routeRow(row,index){
 const isAdd=!row;
 const side=isAdd?'end':index%2?'left':'right';
 const li=p('li','','route-row route-'+side);
 const b=button('','station-button',()=>isAdd?openEntry(null):openDetails(row));
 const icon=isAdd?plusIcon:toolIcon;
 b.innerHTML='<span class="station-disc"><svg viewBox="0 0 24 24" aria-hidden="true">'+icon+'</svg></span>';
 if(!isAdd){
  const kmKnown=Number.isFinite(row.km)&&row.km>=0;
  const km=p('span',kmKnown?fmt.format(row.km)+' كم':'غير مسجّل','station-km');
  km.setAttribute('dir','rtl');
  km.setAttribute('aria-label',kmKnown?'قراءة العداد: '+km.textContent:'قراءة العداد غير مسجّلة');
  const dial=b.querySelector('.station-disc');
  dial.classList.add('station-gauge');
  dial.style.setProperty('--gauge-fill', (storedSystems(row).length * (268 / 12)) + 'deg');
  dial.append(km);
  const meter=p('span','','station-meter');
  const date=p('time',dateFmt.format(new Date(row.date+'T12:00:00')),'station-date');
  date.setAttribute('datetime',row.date);
  date.setAttribute('dir','rtl');
  dial.replaceWith(meter);
  meter.append(dial,date);
 }
 const caption=p('span','','station-caption');
 const lines=isAdd?[]:jobLines(row.job);
 if(isAdd){caption.append(p('strong','إضافة صيانة جديدة'))}
 else{
  const jobs=p('span','','station-jobs');
  for(const line of lines.length?lines:['صيانة'])jobs.append(p('span',line,'station-job'));
  caption.append(jobs);
 }
 if(!isAdd){const label=systemsText(row);if(label)caption.append(p('span',label,'station-category'))}
 b.append(caption);b.disabled=isAdd&&!storageReady;li.append(b);
 return li;
}
function renderRecords(shown){
 const timeline=[...shown].reverse();
 el('records').replaceChildren(...timeline.map(routeRow),routeRow(null,timeline.length));
 drawRoute();
}
selectSystem('all');
el('record-close').addEventListener('click',()=>el('record-dialog').close());
el('form-close').addEventListener('click',()=>{if(!busy)el('form-dialog').close()});
el('form-dialog').addEventListener('cancel',event=>{if(busy)event.preventDefault()});
el('form-dialog').addEventListener('close',()=>{reset();el('form-status').textContent=''});
form.addEventListener('submit',async e=>{e.preventDefault();if(busy||!db||!listedCars().some(c=>c.id===activeCar))return;const job=field('job').value.trim(),km=norm(field('km').value),cost=norm(field('cost').value),date=field('date').value;
if(!job){el('form-status').textContent='اكتب نوع الصيانة.';return}
if((km&&!/^[0-9]{1,9}$/.test(km))||(cost&&!/^[0-9]{1,10}(\.[0-9]{1,2})?$/.test(cost))){el('form-status').textContent='العداد رقم صحيح والتكلفة رقم بالجنيه، بدون فواصل آلاف.';return}
const selectedSystems=[...entrySystems];
const links=typeof pendingScheduleLinks==='function'?pendingScheduleLinks(job):[];
const row={job,date,carId:activeCar,...(links.length?{scheduleLinks:links}:{}),systems:selectedSystems,system:selectedSystems[0]??null,km:km?Number(km):null,cost:cost?Number(cost):null,shop:field('shop').value.trim(),note:field('note').value.trim()};if(editing!==null)row.id=editing;busy=true;el('save').disabled=true;try{await transact('readwrite',s=>s.put(row));await refresh();el('form-dialog').close();el('status').textContent='اتحفظت على الجهاز ده.'}catch{el('form-status').textContent='الحفظ ما تمّش. اتأكد إن المتصفح يسمح بالتخزين.'}finally{busy=false;el('save').disabled=false}});
el('cancel').addEventListener('click',()=>{if(!busy)el('form-dialog').close()});
el('export').addEventListener('click',()=>{const a=document.createElement('a');const url=URL.createObjectURL(new Blob([JSON.stringify(backupData(),null,2)],{type:'application/json'}));a.href=url;a.download='car-maintenance-'+localDate()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});
reset();openDB().then(async x=>{db=x;cars=await transact('readonly',s=>s.getAll(),'cars');if(activeCar&&!cars.some(c=>c.id===activeCar))activeCar=0;await refresh();storageReady=true;renderSystemView();el('status').textContent='';el('save').disabled=false;el('car-add').disabled=false;el('odometer-start-open').disabled=!listedCars().length}).catch(()=>{el('status').textContent='التخزين المحلي غير متاح في المتصفح ده.';el('car-status').textContent=el('status').textContent;});
if('serviceWorker'in navigator){const state=el('offline');const ready=()=>{if(navigator.serviceWorker.controller)state.textContent='جاهز للاستخدام بدون إنترنت'};navigator.serviceWorker.addEventListener('controllerchange',ready);navigator.serviceWorker.register('./sw.js').then(ready).catch(()=>{state.textContent='العمل بدون إنترنت غير متاح هنا'})}else el('offline').textContent='العمل بدون إنترنت غير متاح هنا';

const installButton=el('install'),installHelp=el('install-help');
let installPrompt=null,alreadyInstalled=matchMedia('(display-mode:standalone)').matches||navigator.standalone===true;
function hideInstallHelp(){installHelp.hidden=true;installButton.setAttribute('aria-expanded','false')}
function setInstalled(){alreadyInstalled=true;installPrompt=null;installButton.hidden=true;hideInstallHelp()}
function explainInstall(){
 const android=/Android/i.test(navigator.userAgent);
 installHelp.textContent=android?'لو فاتح الصفحة من جوّه تطبيق تاني، افتحها في Chrome. من قائمة ⋮ اختار «إضافة إلى الشاشة الرئيسية» ثم «تثبيت» لو ظهر.':'من قائمة المتصفح، اختار «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية» لو الخيار متاح.';
 installHelp.hidden=false;installButton.setAttribute('aria-expanded','true');
}
if(alreadyInstalled)setInstalled();
window.addEventListener('beforeinstallprompt',event=>{if(alreadyInstalled)return;event.preventDefault();installPrompt=event;hideInstallHelp()});
window.addEventListener('appinstalled',setInstalled);
installButton.addEventListener('click',async()=>{
 if(alreadyInstalled)return;
 if(!installPrompt){if(installHelp.hidden)explainInstall();else hideInstallHelp();return;}
 const prompt=installPrompt;installPrompt=null;hideInstallHelp();installButton.disabled=true;
 try{await prompt.prompt();const choice=await prompt.userChoice;if(choice.outcome==='accepted')setInstalled()}catch{explainInstall()}finally{installButton.disabled=false}
});

// Google Drive backup for this browser; authorization is deliberately kept in memory.
function backupData(){return {version:3,cars:listedCars(),records:allRows}}
function initDriveBackup(){
 const scope='https://www.googleapis.com/auth/drive.file', key='car-maintenance-drive-v1';
 const api='https://www.googleapis.com/drive/v3/files';
 const uploadApi='https://www.googleapis.com/upload/drive/v3/files';
 const clientId='794022496803-umjd0m5ksl1mtj9dpttc8km34dcj8s61.apps.googleusercontent.com';
 const nodes={};for(const id of ['connect','now','disconnect','auto','status','last','open','account'])nodes[id]=el('drive-'+id);
 let config={};try{config=JSON.parse(localStorage.getItem(key)||'{}')||{}}catch{}
 let token='',expires=0,identity='',account='',requesting=false,uploading=false,downloading=false,gis=null,lastTry=0;
 const persist=()=>{try{localStorage.setItem(key,JSON.stringify(config));return true}catch{return false}};
 if(config.oauthClientId!==clientId){
  config={oauthClientId:clientId,auto:false,device:config.device};
  persist();
 }
 const status=message=>{nodes.status.textContent=message};
 const authorized=()=>Boolean(token&&identity&&Date.now()<expires);
 function render(){
  nodes.connect.textContent=config.linked?'إعادة ربط حساب Google':'ربط حساب Google';
  nodes.connect.disabled=requesting||uploading||downloading;
  el('restore-drive').disabled=requesting||uploading||downloading;
  nodes.account.hidden=!config.email;
  nodes.account.textContent=config.email?'حساب النسخ: '+config.email:'';
  nodes.auto.disabled=!authorized()||uploading||downloading;
  nodes.now.disabled=!authorized()||uploading||downloading||!storageReady||!navigator.onLine||(!cars.length&&!allRows.length);
  nodes.disconnect.hidden=!config.linked;nodes.disconnect.disabled=requesting||uploading||downloading;
  nodes.auto.checked=Boolean(config.auto);
  const last=config.last;
  nodes.last.textContent=last?.time?'آخر نسخة: '+new Date(last.time).toLocaleString('ar-EG'):'لسه مفيش نسخة على درايف.';
  nodes.open.hidden=!last?.id;
  if(last?.id)nodes.open.href='https://drive.google.com/open?id='+encodeURIComponent(last.id);
 }
 function sdk(){
  if(window.google?.accounts?.oauth2)return Promise.resolve(window.google.accounts.oauth2);
  if(!gis){gis=new Promise((resolve,reject)=>{
   let s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.async=true;
   s.onload=()=>window.google?.accounts?.oauth2?resolve(window.google.accounts.oauth2):reject(Error('sdk'));
   s.onerror=()=>{s.remove();reject(Error('sdk'))};document.head.append(s);
  }).catch(error=>{gis=null;throw error})}
  return gis;
 }
 async function request(url,options={}){
  const reply=await fetch(url,{...options,cache:'no-store',signal:AbortSignal.timeout(25000),headers:{...options.headers,Authorization:'Bearer '+token}});
  if(!reply.ok)throw Object.assign(Error('drive'),{status:reply.status});
  return reply.json();
 }
 function due(){return config.last?.day!==localDate()||config.last?.identity!==identity}
 async function backup(manual=false){
  if(uploading||downloading||!authorized()||!storageReady||!navigator.onLine||(!cars.length&&!allRows.length))return;
  if(!manual&&(!config.auto||!due()||document.visibilityState!=='visible'||Date.now()-lastTry<60000))return;
  lastTry=Date.now();
  uploading=true;render();status('جاري رفع النسخة…');
  try{
   if(!config.device){config.device=crypto.randomUUID();if(!persist())throw Error('storage')}
   const day=localDate();
   const name='Car-maintenance-'+day+'-'+config.device.slice(0,8)+'.json';
   const q=new URLSearchParams({q:"trashed = false and name = '"+name+"'",spaces:'drive',fields:'files(id,name,modifiedTime)',pageSize:'10'});
   const {files}=await request(api+'?'+q);
   const existing=files?.[0]?.id;
   if(existing&&!manual){
    config.last={id:existing,identity,day,time:Date.parse(files[0].modifiedTime)||Date.now()};persist();status('نسخة النهارده موجودة على درايف.');return;
   }
   const boundary='car_backup_'+crypto.randomUUID();
   const fileData=JSON.stringify({...backupData(),exportedAt:new Date().toISOString()},null,2);
   const body=new Blob(['--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n',JSON.stringify({name,mimeType:'application/json'}),'\r\n--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n',fileData,'\r\n--'+boundary+'--\r\n']);
   const url=uploadApi+(existing?'/'+encodeURIComponent(existing):'')+'?uploadType=multipart&fields=id';
   const uploaded=await request(url,{method:existing?'PATCH':'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},body});
   if(!uploaded.id)throw Error('unverified');
   config.last={id:uploaded.id,identity,day,time:Date.now()};persist();
   status('النسخة اتحفظت على Google Drive.');
  }catch(error){
   if(error.status===401){token='';expires=0;status('إذن Google انتهى. اضغط «إعادة ربط حساب Google».')}
   else if(error.status===403)status('Google رفض الرفع. اتأكد إن Drive API مفعّل وإن الحساب مسموح له.');
   else status('النسخة ما اترفعتش. جرّب تاني لما النت يبقى متاح.');
  }finally{uploading=false;render()}
 }
 async function authorize(forRestore=false){
  const feedback=forRestore?restoreUI.notice:status;
  const button=forRestore?'الاستعادة':'الربط';
  const expectedIdentity=forRestore&&config.linked?config.identity:'';
  if(requesting||uploading||downloading)return;
  if(!navigator.onLine){status('اتصل بالإنترنت الأول.');return}
  // If the library isn't ready, load it first and preserve a fresh user gesture for the popup.
  if(!window.google?.accounts?.oauth2){
   requesting=true;render();feedback('جاري تجهيز تسجيل الدخول…');
   try{await sdk();feedback('Google جاهز. اضغط زر '+button+' مرة تانية.')}catch{feedback('ما قدرناش نفتح تسجيل دخول Google. جرّب تاني.')}
   finally{requesting=false;render()}
   return;
  }
  requesting=true;render();
  const finish=message=>{requesting=false;feedback(message);render()};
  if(forRestore)feedback('جاري تجديد إذن Google للاستعادة…');
  try{
   const oauth=window.google.accounts.oauth2;
   const client=oauth.initTokenClient({client_id:clientId,scope,include_granted_scopes:false,
    ...(forRestore&&config.email?{login_hint:config.email}:{}),
    error_callback:()=>finish('نافذة Google اتقفلت أو ما فتحتش. جرّب تاني.'),
    callback:async response=>{
     if(response.error||!response.access_token||!oauth.hasGrantedAllScopes(response,scope)){finish('الربط ما تمّش. لازم توافق على إذن ملفات النسخ الاحتياطي.');return}
     token=response.access_token;expires=Date.now()+Math.max(0,Number(response.expires_in)-45)*1000;
     try{
      const {user}=await request('https://www.googleapis.com/drive/v3/about?fields=user(permissionId,emailAddress)');
      if(!user?.permissionId)throw Error('account');
      if(expectedIdentity&&user.permissionId!==expectedIdentity){
       token='';expires=0;finish('الحساب اللي اخترته مختلف عن حساب النسخ المسجّل. اختار نفس الحساب أو غيّره من زر ربط Google.');return;
      }
      identity=user.permissionId;account=user.emailAddress||'';
      const sameAccount=config.linked&&config.identity===identity;
      if(!sameAccount){config.auto=false;delete config.last}
      config.linked=true;config.email=account;config.identity=identity;persist();
      lastTry=0;
      if(forRestore){finish('تم تجديد إذن Google.');await restoreFromDrive();return}
      finish('اتربط حساب Google. اضغط «اعمل نسخة الآن» أو فعّل النسخ التلقائي.');
      if(sameAccount)void backup();
     }catch{token='';identity='';expires=0;finish('ما قدرناش نتحقق من حساب Drive. اتأكد إن Google Drive API مفعّل.')}
    }});
   client.requestAccessToken({prompt:forRestore&&config.email?'':'select_account'});
  }catch{finish('ما قدرناش نفتح نافذة Google. جرّب تاني.')}
 }
 nodes.connect.onclick=()=>void authorize();
 nodes.now.onclick=()=>void backup(true);
 el('restore-drive').onclick=()=>void restoreFromDrive();
 async function restoreFromDrive(){
  if(!restoreUI.canRestore()||requesting||uploading||downloading)return;
  if(!navigator.onLine){restoreUI.notice('اتصل بالإنترنت عشان ترجع نسخة من Drive.');return}
  if(!authorized()){await authorize(true);return}
  downloading=true;render();restoreUI.notice('جاري البحث عن آخر نسخة على Drive…');
  try{
   const q=new URLSearchParams({q:"trashed = false and mimeType = 'application/json' and name contains 'Car-maintenance-'",spaces:'drive',orderBy:'modifiedTime desc',fields:'nextPageToken,files(id,name,modifiedTime,size)',pageSize:'30'});
   let page, checked=0;
   do{
    if(page)q.set('pageToken',page);
    const result=await request(api+'?'+q);
    for(const file of result.files??[]){
     if(!/^Car-maintenance-\d{4}-\d{2}-\d{2}-[0-9a-f]{8}\.json$/i.test(file.name||'')||!file.id)continue;
     if(!Number.isFinite(Number(file.size))||Number(file.size)>5*1024*1024){restoreUI.notice('ملف النسخة مش بالحجم المدعوم للاستعادة.');return}
     const snapshot=validateRestore(await request(api+'/'+encodeURIComponent(file.id)+'?alt=media'));
     if(!snapshot.cars.length&&!snapshot.records.length)continue;
     if(!restoreUI.canRestore())return;
     const time=Date.parse(file.modifiedTime);
     const label=Number.isFinite(time)?new Date(time).toLocaleString('ar-EG'):'تاريخ غير متاح';
     restoreUI.preview(snapshot,'المصدر: Google Drive · آخر حفظ: '+label);
     return;
    }
    page=result.nextPageToken;
   }while(page&&++checked<4);
   restoreUI.notice('مفيش نسخة Ontrack فيها بيانات ظاهرة على الحساب ده. اتأكد إنك رابط نفس الإيميل اللي حفظت عليه النسخة.');
  }catch(error){
   if(error.status===401){token='';expires=0;restoreUI.notice('إذن Google انتهى. اضغط «استعادة آخر نسخة من Drive» لتجديده وإكمال الاستعادة.')}
   else if(error.status===403)restoreUI.notice('Google ما سمحش بقراءة النسخة. اتأكد من الحساب اللي اتعمل عليه الباك أب.');
   else if(error.message==='invalid')restoreUI.notice('آخر ملف نسخة مش صالح للاستعادة. جرّب ملف JSON سليم.');
   else restoreUI.notice('ما قدرناش نجيب نسخة Drive. جرّب تاني لما النت يبقى مستقر.');
  }finally{downloading=false;render()}
 }
 nodes.auto.onchange=()=>{if(!authorized()){render();return}config.auto=nodes.auto.checked;persist();if(config.auto){lastTry=0;void backup()}};
 nodes.disconnect.onclick=()=>{
  config.linked=false;config.auto=false;delete config.email;delete config.identity;delete config.last;persist();token='';identity='';account='';expires=0;
  status('اتوقف الربط على الجهاز ده. النسخ اللي على درايف لسه موجودة.');render();
 };
 function tick(){
  if(config.linked&&token&&!authorized()&&!requesting&&!uploading){
   token='';status('إذن Google انتهى. اضغط «إعادة ربط حساب Google».');
  }
  render();void backup();
 }
 if(config.linked)status('حساب النسخ محفوظ. Google ممكن يطلب تجديد الإذن عند الاستعادة.');
 if(navigator.onLine)void sdk().catch(()=>{});
 document.addEventListener('visibilitychange',tick);window.addEventListener('online',tick);window.addEventListener('offline',render);setInterval(tick,30000);render();
}


function validateRestore(data){
 const bad=()=>{throw Error('invalid')};
 const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const key=x=>Number.isSafeInteger(x)&&x>=0;
 const text=(x,max,optional=false)=>{if(optional&&x==null)return '';if(typeof x!=='string'||x.length>max)bad();return x};
 const number=x=>{if(x==null)return null;if(typeof x!=='number'||!Number.isFinite(x)||x<0)bad();return x};
 if(!object(data)||data.version!==3||!Array.isArray(data.cars)||!Array.isArray(data.records)||data.cars.length>500||data.records.length>10000)bad();
 const carIds=new Set([0]);let defaultSeen=false;
 const importedCars=[];
 for(const row of data.cars){
  if(!object(row)||!key(row.id)||!text(row.name,120).trim())bad();
  const details=cleanCarDetails(row);
  if(row.purchaseKm!=null){if(!isPurchaseKm(row.purchaseKm))bad();details.purchaseKm=row.purchaseKm}
  if(row.purchaseDate!=null){if(!isPurchaseDate(row.purchaseDate))bad();details.purchaseDate=row.purchaseDate}
  if(row.id===0){if(defaultSeen)bad();defaultSeen=true;if(row.name!==defaultCarName||Object.keys(details).length)importedCars.push({id:0,name:row.name,...details});continue}
  if(carIds.has(row.id))bad();
  carIds.add(row.id);importedCars.push({id:row.id,name:row.name,...details});
 }
 const ids=new Set(), importedRecords=[];
 for(const row of data.records){
  if(!object(row)||!key(row.id)||row.id===0||ids.has(row.id))bad();
  const carId=row.carId??0;
  if(!key(carId)||!carIds.has(carId))bad();
  const date=text(row.date,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date.slice(0,4)==='0000')bad();
  const parsed=new Date(date+'T00:00:00Z');
  if(!Number.isFinite(+parsed)||parsed.toISOString().slice(0,10)!==date)bad();
  const job=text(row.job,5*1024*1024);
  if(!job.trim())bad();
  if(row.system!=null&&!validSystem(row.system))bad();
  if(row.systems!==undefined&&(!Array.isArray(row.systems)||row.systems.length>systems.length-1||!row.systems.every(validSystem)))bad();
  const selected=storedSystems(row);
  const links=typeof checkedScheduleLinks==='function'?checkedScheduleLinks(row.scheduleLinks,job):[];
  ids.add(row.id);importedRecords.push({id:row.id,carId,date,job,...(links.length?{scheduleLinks:links}:{}),km:number(row.km),cost:number(row.cost),shop:text(row.shop,1000,true),note:text(row.note,2000,true),systems:selected,system:selected[0]??null});
 }
 return {cars:importedCars,records:importedRecords};
}
function commitRestore(snapshot){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(['cars','maintenance'],'readwrite');
  const carsStore=tx.objectStore('cars'),recordsStore=tx.objectStore('maintenance');
  const c=carsStore.count(),r=recordsStore.count();let finished=0,reason='';
  const ready=()=>{if(++finished!==2)return;
   if(c.result||r.result){reason='not-empty';tx.abort();return}
   try{for(const row of snapshot.cars)carsStore.add(row);for(const row of snapshot.records)recordsStore.add(row)}
   catch{tx.abort()}
  };
  c.onsuccess=ready;r.onsuccess=ready;
  tx.oncomplete=()=>resolve();
  tx.onabort=()=>reject(Error(reason||'write-failed'));
 });
}
function initRestore(){
 const pick=el('restore-pick'), input=el('restore-file'), dialog=el('restore-dialog'), apply=el('restore-apply'), cancel=el('restore-cancel'), status=el('restore-status'), err=el('restore-error');
 let snapshot=null, saving=false;
 const nonempty='فيه بيانات على الجهاز ده. حفاظًا عليها، الاستعادة متاحة في سجل فاضي بس.';
 function canRestore(){
  if(!storageReady){status.textContent='التخزين المحلي لسه مش متاح. جرّب تاني بعد ما التطبيق يفتح.';return false}
  if(busy||dialog.open)return false;
  if(cars.length||allRows.length){status.textContent=nonempty;return false}
  return true;
 }
 function preview(imported,source=''){
  snapshot=imported;
  el('restore-summary').textContent='عربيات إضافية: '+fmt.format(snapshot.cars.filter(car=>car.id!==0).length)+' · سجلات صيانة: '+fmt.format(snapshot.records.length);
  el('restore-source').textContent=source;el('restore-source').hidden=!source;
  err.textContent='';status.textContent='';dialog.showModal();
 }
 pick.onclick=()=>{
  status.textContent='';
  if(!canRestore())return;
  input.value='';input.click();
 };
 input.onchange=async ()=>{
  const file=input.files?.[0];if(!file||saving)return;
  if(file.size>5*1024*1024){status.textContent='الملف أكبر من الحد المسموح (٥ ميجابايت).';return}
  try{
   snapshot=validateRestore(JSON.parse((await file.text()).replace(/^\uFEFF/,'')));
   if(!snapshot.cars.length&&!snapshot.records.length){status.textContent='النسخة دي مفيهاش عربيات مضافة أو سجلات صيانة.';snapshot=null;return}
   if(canRestore())preview(snapshot);
  }catch{snapshot=null;status.textContent='الملف مش نسخة JSON صالحة من Ontrack.';}
 };
 cancel.onclick=()=>{if(!saving)dialog.close()};
 dialog.addEventListener('cancel',e=>{if(saving)e.preventDefault()});
 dialog.addEventListener('close',()=>{snapshot=null;input.value=''});
 apply.onclick=async ()=>{
  if(!snapshot||saving||busy||!storageReady)return;
  busy=true;saving=true;apply.disabled=true;cancel.disabled=true;err.textContent='';
  let saved=false;
  try{
   await commitRestore(snapshot);saved=true;
   cars=await transact('readonly',s=>s.getAll(),'cars');await refresh();dialog.close();
   status.textContent='تمت استعادة العربيات وسجلات الصيانة على الجهاز ده.';
  }catch(e){
   if(saved){dialog.close();status.textContent='البيانات اتحفظت، بس العرض ما اتحدّثش. افتح التطبيق تاني.';}
   else err.textContent=e.message==='not-empty'?nonempty:'الاستعادة ما تمتش، والبيانات الموجودة ما اتغيرتش.';
  }finally{busy=false;saving=false;apply.disabled=false;cancel.disabled=false;}
 };
 return {canRestore,preview,notice:message=>{status.textContent=message}};
}
const restoreUI=initRestore();
initDriveBackup();
