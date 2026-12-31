'use strict';
const scheduleDialog=el('schedule-dialog');
const scheduleChoices=el('schedule-choices'),scheduleBody=el('schedule-body');
const scheduleStatus=el('schedule-status');
const scheduleActions={inspect:'فحص',replace:'تغيير',add:'إضافة',rotate:'تدوير',tighten:'تربيط'};
let scheduleRequest=0,scheduleFromCatalog=false;
const scheduleMarket=code=>({EG:'مصر',US:'الولايات المتحدة',INT:'خارج مصر',FR:'فرنسا · خارج مصر'})[code]??code;
function scheduleMatches(actual,label){
 const key=normalizedBrandSearch(actual||'');
 if(!key||typeof label!=='string')return false;
 const aliases=[label,...label.split(/[()（）]/u).map(x=>x.trim())];
 return aliases.some(x=>normalizedBrandSearch(x)===key);
}
async function readScheduleJson(path){
 const res=await fetch('./maintenance-schedules/'+path,{cache:'no-cache',signal:AbortSignal.timeout(8500)});
 if(!res.ok)throw Error('fetch');
 return res.json();
}
function scheduleInterval(value,unit){
 const km=Number.isFinite(value?.distance)?fmt.format(value.distance)+' '+unit:'';
 const mo=Number.isFinite(value?.months)?fmt.format(value.months)+' شهر':'';
 return [km,mo].filter(Boolean).join(' / ')||'—';
}
function scheduleTable(headers,rows,matrix=false,rowActions=[],tableClass=""){
 const wrap=p('div','','schedule-table-wrap');wrap.tabIndex=0;
 wrap.setAttribute('role','region');wrap.setAttribute('aria-label','جدول بنود الصيانة');
 const table=p('table','','schedule-table'+(matrix?' matrix-table':'')+(tableClass?' '+tableClass:''));
 const top=p('thead',''),tr=p('tr','');top.append(tr);
 for(const label of headers){const th=p('th',label);th.scope='col';tr.append(th)}
 const body=p('tbody','');
 for(const [rowIndex,row] of rows.entries()){
  const r=p('tr','');
  if(!matrix&&Object.hasOwn(scheduleActions,rowActions[rowIndex]))r.dataset.action=rowActions[rowIndex];
  for(const [i,v] of row.entries()){
   const cell=p(i===0?'th':'td','');if(i===0)cell.scope='row';
   const action=matrix&&i>0?rowActions[rowIndex]?.[i-1]:null;
   if(Object.hasOwn(scheduleActions,action))cell.dataset.action=action;
   if(typeof v==='string')cell.textContent=v;else if(v)cell.append(v);
   r.append(cell);
  }body.append(r);
 }
 table.append(top,body);wrap.append(table);return wrap;
}
function scheduleItemLabel(item){
 const label=p('span',String(item.label??item.item??''));
 if(item.condition)label.append(p('small',String(item.condition)));
 return label;
}
function displaySchedule(data,ref){
 const unit=data.distance_unit==='mi'?'ميل':'كم';
 if(!Array.isArray(data.items))throw Error('format');
 const warning=data.scope.market!=='EG'
  ?'الجدول للسوق المذكور مش للسوق المصري. ما تستخدموش لنسخة تانية.'
  :'اتأكد إن كود العربية والجيل والموتور والفتيس مطابقين للمصدر قبل ما تعتمد على الجدول.';
 const meta=[scheduleMarket(data.scope.market),data.scope.variant,data.scope.year?String(data.scope.year):null,data.scope.engine,data.scope.transmission].filter(Boolean).join(' · ');
 scheduleBody.replaceChildren(p('p',meta,'schedule-scope'),p('p',warning,'schedule-caution'));
 const comparison=!scheduleFromCatalog&&typeof scheduleComparison==='function'?scheduleComparison(ref,data):null;
 const comparisons=new Map(comparison?scheduleEntries(data).map(entry=>[JSON.stringify([entry.key,entry.action]),entry]):[]);
 const compare=(item,action)=>{const entry=comparisons.get(JSON.stringify([matchItemKey(item),action]));return entry?comparisonCell(ref.path,entry,comparison.context,comparison.origin):'—'};
 if(comparison)scheduleBody.append(p('p','المقارنة بتستخدم البنود اللي ربطتها بنفسك وآخر عداد مسجّل. الوصول لموعد في الجدول مش دليل إن البند ما اتعملش.','schedule-metadata'));
 else if(!scheduleFromCatalog&&data.scope.market==='EG')scheduleBody.append(p('p','عشان تظهر المقارنة هنا، اختار الجدول المطابق في «اربط ببند من جدول الصيانة» داخل سجل الصيانة.','schedule-metadata'));

 const source=new URL(data.source?.url);
 if(source.protocol==='https:'){
  const link=p('a','المصدر: '+String(data.source?.publisher??'الجدول الأصلي'),'schedule-source');
  link.href=source.href;link.target='_blank';link.rel='noopener noreferrer';scheduleBody.append(link);
 }
 if(data.trigger==='whichever_first')scheduleBody.append(p('p','لو المسافة والمدة مذكورين، الموعد بأيهما ييجي الأول.','schedule-metadata'));
 const intervalRows=items=>scheduleTable(['البند','الإجراء','الفترة',...(comparison?['مقارنة بسجلك']:[])],items.map(item=>{
   const periods=value=>[
    Number.isFinite(value?.distance)?fmt.format(value.distance)+' '+unit:'',
    Number.isFinite(value?.months)?fmt.format(value.months)+' شهر':''
   ].filter(Boolean);
   const when=p('div','','schedule-interval-value'), next=periods(item), first=periods(item.first);
   const appendPeriod=(parent,parts)=>parts.forEach((part,i)=>parent.append(p('span',(i&&data.trigger==='whichever_first'?'أو ':'')+part)));
   if(next.length)appendPeriod(when,next);
   if(first.length){
    const initial=p('small','','schedule-interval-first');initial.append(p('span','أول مرة'));appendPeriod(initial,first);when.append(initial);
   }
   if(!next.length&&!first.length)when.textContent='—';
   return [scheduleItemLabel(item),scheduleActions[item.action]??'—',when,...(comparison?[Object.hasOwn(scheduleActions,item.action)?compare(item,item.action):'—']:[])];
  }),false,items.map(item=>item.action),comparison?'interval-table interval-table-compare':'interval-table');
 if(data.format==='checkpoint_matrix'){
  if(!Array.isArray(data.checkpoints)||!data.checkpoints.length||data.checkpoints.length>100)throw Error('format');
  const checkpoints=data.checkpoints.map(x=>scheduleInterval(x,unit));
  const getAction=(item,n)=>Object.keys(scheduleActions).find(action=>Array.isArray(item.actions?.[action])&&item.actions[action].includes(n));
  const controls=p('label','اختار فترة الصيانة','schedule-controls'), select=p('select','');
  checkpoints.forEach((label,n)=>select.append(new Option(label,String(n))));
  controls.append(select);
  const detail=p('div','');
  const renderPoint=()=>{
   const point=Number(select.value);
   const pointRows=data.items.map(item=>[item,getAction(item,point)]).filter(([,a])=>a);
   detail.replaceChildren(pointRows.length?scheduleTable(['البند','الإجراء',...(comparison?['مقارنة بسجلك']:[])],pointRows.map(([item,a])=>[scheduleItemLabel(item),scheduleActions[a],...(comparison?[compare(item,a)]:[])]),false,pointRows.map(([,a])=>a)):p('p','مفيش بنود واضحة مسجّلة للفترة دي.'));
  };
  select.addEventListener('change',renderPoint);renderPoint();
  const all=p('details','','schedule-detail-toggle'), summary=p('summary','عرض الجدول الكامل (اسحب يمين وشمال)');
  all.append(summary,scheduleTable(['البند',...checkpoints],data.items.map(item=>[scheduleItemLabel(item),...checkpoints.map((_,n)=>scheduleActions[getAction(item,n)]??'—')]),true,data.items.map(item=>checkpoints.map((_,n)=>getAction(item,n)))));
  scheduleBody.append(controls,detail,all);
  if(Array.isArray(data.intervals)&&data.intervals.length)scheduleBody.append(p('p','بنود لها فترات منفصلة عن أعمدة الجدول','schedule-metadata'),intervalRows(data.intervals));
 }else if(data.format==='interval_excerpt'){
  scheduleBody.append(p('p','البنود المتحقّق منها من الجدول، مش كل بنوده.','schedule-metadata'));
  scheduleBody.append(intervalRows(data.items));
 }else throw Error('format');
 if(Array.isArray(data.notes_ar)&&data.notes_ar.length){
  const refs=p('details','','schedule-detail-toggle');refs.append(p('summary','ملاحظات الجدول'));
  const list=p('ul','');for(const note of data.notes_ar)list.append(p('li',String(note)));refs.append(list);scheduleBody.append(refs);
 }
}
async function chooseSchedule(ref,choice){
 const ticket=++scheduleRequest;
 for(const b of scheduleChoices.children)b.setAttribute('aria-pressed',String(b===choice));
 scheduleBody.replaceChildren();scheduleStatus.textContent='جاري تحميل الجدول…';
 try{
  if(!/^[a-z0-9-]+\/[a-z0-9-]+\.json$/.test(ref.path))throw Error('path');
  const data=await readScheduleJson(ref.path);
  if(ticket!==scheduleRequest||!scheduleDialog.open)return;
  if(data.schema_version!==1||data.make!==ref.make||data.model!==ref.model||data.scope?.market!==ref.market||data.scope?.variant!==ref.variant)throw Error('scope');
  displaySchedule(data,ref);scheduleStatus.textContent='';
 }catch{
  if(ticket!==scheduleRequest||!scheduleDialog.open)return;
  scheduleBody.replaceChildren();scheduleStatus.textContent='الجدول ما اتحمّلش. جرّب تاني لما تكون متصل بالإنترنت.';
 }
}
async function openSchedule(catalogCar=null){
 if((!catalogCar&&!storageReady)||scheduleDialog.open)return;
 const car=catalogCar??listedCars().find(item=>item.id===activeCar);
 scheduleFromCatalog=!!catalogCar;
 if(!car)return;
 const ticket=++scheduleRequest;
 el('schedule-car').textContent=car.type?[car.type,car.model].filter(Boolean).join(' · '):car.name;
 scheduleStatus.textContent='';scheduleChoices.replaceChildren();scheduleBody.replaceChildren();
 scheduleDialog.showModal();
 if(!car.type||!car.model){
  scheduleStatus.textContent='حدّد ماركة العربية والموديل من صفحة السيارات عشان نعرض الجداول المناسبة.';
  return;
 }
 scheduleStatus.textContent='بندوّر على الجداول المتاحة…';
 try{
  const index=await readScheduleJson('index.json');
  if(ticket!==scheduleRequest||!scheduleDialog.open)return;
  if(index.schema_version!==1||!Array.isArray(index.schedules))throw Error('index');
  const matches=index.schedules.filter(ref=>scheduleMatches(car.type,ref.make)&&scheduleMatches(car.model,ref.model));
  matches.sort((a,b)=>Number(b.market==='EG')-Number(a.market==='EG'));
  if(!matches.length){
   scheduleStatus.textContent='لسه مفيش جدول موثّق للموديل ده في المكتبة.';
   const notes=(index.review_notes??[]).filter(n=>n.show_reference&&scheduleMatches(car.type,n.make)&&scheduleMatches(car.model,n.model));
   for(const n of notes){
    try{
     const url=new URL(n.source_url);
     if(url.protocol!=='https:')continue;
     scheduleBody.append(p('p',String(n.note||''),'schedule-metadata'));
     const a=p('a','افتح مرجع دليل المالك','schedule-source');a.href=url.href;a.target='_blank';a.rel='noopener noreferrer';scheduleBody.append(a);
    }catch{}
   }
   return;
  }
  scheduleStatus.textContent=matches.length>1?'اختار الجدول المطابق لكود عربيتك والسوق.':'جدول مرجعي متاح للموديل ده. راجع نطاقه قبل الاستخدام.';
  for(const ref of matches){
   const choice=button(ref.variant+' · '+scheduleMarket(ref.market),'light',()=>chooseSchedule(ref,choice));
   choice.setAttribute('aria-pressed','false');scheduleChoices.append(choice);
  }
  if(matches.length===1&&matches[0].market==='EG')void chooseSchedule(matches[0],scheduleChoices.firstElementChild);
 }catch{
  if(ticket!==scheduleRequest||!scheduleDialog.open)return;
  scheduleStatus.textContent='مش قادرين نحمّل مكتبة الجداول دلوقتي. جرّب تاني مع اتصال بالإنترنت.';
 }
}
el('active-car-icon').addEventListener('click',()=>openSchedule());
el('schedule-close').onclick=()=>scheduleDialog.close();
scheduleDialog.addEventListener('close',()=>{scheduleRequest++});
