'use strict';
/* Local matching only. The reference, item, and action are explicitly selected. */
const matchingPanel=el('entry-schedule-match'), matchFields=el('entry-schedule-fields');
const referenceSelect=el('entry-schedule-reference'), firstService=el('entry-first-service');
const matchList=el('entry-schedule-lines'), matchStatus=el('entry-schedule-status');
const suggestionPanel=el('entry-service-suggestions'),suggestionSummary=el('entry-service-summary'),suggestionCards=el('entry-service-cards');
const linkDetails=el('entry-link-details');

const referencePath=/^[a-z0-9-]+\/[a-z0-9-]+\.json$/;
const serviceRefs=new Map();
let matchCar=null,matchRef=null,matchData=null,matchDraft=[],matchRequest=0,matchEditId,matchTimer;
const matchKey=car=>'ontrack-schedule-confirmation-v1:'+JSON.stringify([car.id,car.type,car.model,car.modelYear??'']);
function referencePreference(car){
 try{return JSON.parse(localStorage.getItem(matchKey(car)))??{}}catch{return {}}
}
function positive(n){return Number.isFinite(n)&&n>0?n:null}
function serviceKm(km){return Number.isFinite(km)&&km>=0}
function addServiceMonths(date,months){
 if(!isPurchaseDate(date)||!Number.isInteger(months)||months<0)return null;
 const day=new Date(date+'T00:00:00Z'),n=day.getUTCDate();
 day.setUTCDate(1);day.setUTCMonth(day.getUTCMonth()+months);
 const end=new Date(day);end.setUTCMonth(end.getUTCMonth()+1,0);
 day.setUTCDate(Math.min(n,end.getUTCDate()));
 return Number.isFinite(+day)?day.toISOString().slice(0,10):null;
}
const matchItemKey=item=>JSON.stringify([item.item,item.condition??'']);
function scheduleEntries(data){
 const results=[];
 const matrixRows=data.format==='checkpoint_matrix';
 for(const [item,matrix] of [...data.items.map(item=>[item,matrixRows]),...(Array.isArray(data.intervals)?data.intervals.map(item=>[item,false]):[])]){
  const actions=matrix?Object.keys(item.actions??{}):[item.action];
  for(const action of actions)if(Object.hasOwn(scheduleActions,action)){
   const points=matrix?(item.actions[action]??[]).map(n=>data.checkpoints[n]).filter(Boolean):null;
   if(points&&!points.length)continue;
   results.push({item,action,key:matchItemKey(item),label:String(item.label??item.item),points});
  }
 }
 return results;
}
function latestLinked(path,entry,history){
 return history.find(row=>row.scheduleLinks?.some(link=>link.path===path&&link.item===entry.key&&link.action===entry.action));
}
function serviceContext(date,typedKm,excludeId){
 const day=isPurchaseDate(date)?date:null;
 const history=day?rows.filter(row=>row.id!==excludeId&&row.date<=day):[];
 const prior=history.find(row=>serviceKm(row.km));
 const purchase=currentVehicle();
 const fallback=prior?.km??(day&&purchase?.purchaseDate&&purchase.purchaseDate<=day&&serviceKm(purchase.purchaseKm)?purchase.purchaseKm:null);
 return {date:day,km:typedKm??fallback,history,kmSource:typedKm!=null?'entered':prior?'recorded':fallback!=null?'purchase':null};
}
function scheduleTarget(value,kmStart,dateStart){
 const distance=positive(value?.distance),months=positive(value?.months);
 return {km:distance&&serviceKm(kmStart)?kmStart+distance:null,date:months?addServiceMonths(dateStart,months):null};
}
function reachedTarget(point,context){
 return (point.km!=null&&serviceKm(context.km)&&context.km>=point.km)||(point.date&&context.date&&context.date>=point.date);
}
function compareService(path,entry,context,origin){
 const last=latestLinked(path,entry,context.history);
 if(entry.item.condition)return {last,target:null,state:'conditional'};
 if(!entry.points){
  if(last&&entry.item.first&&!positive(entry.item.distance)&&!positive(entry.item.months))return {last,target:null,state:'ended'};
  const target=last?scheduleTarget(entry.item,last.km,last.date):scheduleTarget(entry.item.first??entry.item,0,origin);
  return {last,target,state:reachedTarget(target,context)?'reached':'open'};
 }
 const targets=entry.points.map(point=>({...scheduleTarget(point,0,origin),sourceMonths:positive(point.months)}));
 const fulfilled=target=>last&&reachedTarget(target,{km:last.km,date:last.date});
 const reached=targets.filter(t=>reachedTarget(t,context)).at(-1);
 if(reached&&!fulfilled(reached))return {last,target:reached,state:'reached'};
 const next=targets.find(t=>!reachedTarget(t,context)&&!fulfilled(t));
 return {last,target:next??null,state:next?'open':'ended'};
}
const displayDay=date=>dateFmt.format(new Date(date+'T12:00:00'));
function targetText(target){
 if(!target)return '';
 return [target.km!=null?fmt.format(target.km)+' كم':'',target.date?displayDay(target.date):target.sourceMonths?fmt.format(target.sourceMonths)+' شهر من أول تشغيل':''].filter(Boolean).join(' أو ');
}
function comparisonCell(path,entry,context,origin){
 const status=compareService(path,entry,context,origin), cell=p('div','','service-comparison');
 const last=status.last;
 cell.append(p('small',last?'آخر تنفيذ مرتبط: '+displayDay(last.date)+(serviceKm(last.km)?' · '+fmt.format(last.km)+' كم':''):'مفيش تنفيذ مربوط'));
 const target=targetText(status.target);
 const text=status.state==='conditional'?'بند مشروط؛ راجع شرط الجدول.':status.state==='ended'?'مفيش فترة تالية موثّقة.':target?(status.state==='reached'?'وصلت للفترة المرجعية: ':'الفترة التالية في الجدول: ')+target:'الموعد محتاج قراءة أو تاريخ أوضح.';
 cell.append(p('small',text,status.state==='reached'?'service-reached':''));
 return cell;
}
function scheduleComparison(ref,data){
 const car=currentVehicle(), pref=car?referencePreference(car):{};
 if(data.distance_unit!=='km'||pref.path!==ref.path)return null;
 return {ref,context:serviceContext(localDate(),null,null),origin:pref.origin??null};
}
function normalizedService(text){
 return String(text).toLowerCase().replace(/[\u064b-\u065f\u0670ـ]/g,'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي')
 .replace(/الموتور|موتور|المحرك/g,'محرك').replace(/(?:الفلاتر|الفلتر|فلتر)/g,'فلتر').replace(/(?:الزيت|زيت)/g,'زيت')
 .replace(/(?:البوجيهات|بوجيهات|شمعات الاشعال)/g,'بوجيهات').replace(/(?:الكاوتشات?|الاطارات|اطارات)/g,'اطارات')
 .replace(/(?:الفرامل|فرامل)/g,'فرامل').replace(/[^\p{L}\p{N} ]/gu,' ').trim();
}
const actionCues={inspect:/فحص|كشف|مراجعه|اختبار|قياس|inspect/,replace:/تغيير|غيرت|غيرنا|تبديل|استبدال|replace/,add:/اضافه|تزويد|زودت|top up/,rotate:/تدوير|تبديل اماكن|تبديل مواقع|rotate/,tighten:/تربيط|شد مسامير|tighten/};
function itemScore(line,entry){
 const a=normalizedService(line),b=normalizedService(entry.label);
 const wanted=Object.keys(actionCues).filter(key=>actionCues[key].test(a));
 if(wanted.length&&!wanted.includes(entry.action))return -1;
 const ignore=new Set(['و','في','تم','تغيير','تبديل','استبدال','فحص','كشف','مراجعه','غيرت','غيرنا','اضافه','تدوير','تزويد']);
 const words=new Set(a.split(/\s+/).filter(word=>word&&!ignore.has(word)));
 const terms=b.split(/\s+/).filter(word=>word&&!ignore.has(word));
 return (b&&a.includes(b)?12:0)+terms.filter(word=>words.has(word)).length*3-(terms.length?terms.length*.1:0);
}
function timedCandidates(entries,context,origin,path){
 return entries.map(entry=>{
  const copy=compareService(path,entry,context,origin),t=copy.target;
  const ratios=[t?.km!=null&&serviceKm(context.km)?Math.max(0,t.km-context.km)/10000:null,t?.date&&context.date?Math.max(0,Date.parse(t.date)-Date.parse(context.date))/15552000000:null].filter(Number.isFinite);
  const timing=copy.state==='reached'?3:ratios.length?1/(1+Math.min(...ratios)):0;
  return {entry,copy,timing};
 });
}
function orderCandidates(line,candidates){
 return candidates.map(candidate=>({...candidate,score:itemScore(line,candidate.entry)})).sort((a,b)=>(b.score>=0)-(a.score>=0)||Number(b.score>=2)-Number(a.score>=2)
  ||(b.score>=2&&a.score>=2?b.score-a.score:0)||b.timing-a.timing);
}
function draftLines(job){
 const seen=new Map();
 return jobLines(job).map(line=>{const n=seen.get(line)??0;seen.set(line,n+1);return {line,n}});
}
function checkedScheduleLinks(links,job){
 if(links===undefined)return [];
 if(!Array.isArray(links)||links.length>100)throw Error('links');
 const lines=draftLines(job);
 const seen=new Set();
 return links.map(link=>{
  if(!link||typeof link!=='object'||typeof link.path!=='string'||!referencePath.test(link.path)||typeof link.item!=='string'||link.item.length>600||
   !['inspect','replace','add','rotate','tighten'].includes(link.action)||typeof link.line!=='string'||link.line.length>1500||!Number.isInteger(link.n)||
   !lines.some(row=>row.n===link.n&&row.line===link.line))throw Error('link');
  const key=JSON.stringify([link.line,link.n]);if(seen.has(key))throw Error('duplicate link');seen.add(key);
  return {line:link.line,n:link.n,path:link.path,item:link.item,action:link.action};
 });
}
function pendingScheduleLinks(job){
 const lines=draftLines(job);
 return matchDraft.filter(link=>lines.some(line=>line.n===link.n&&line.line===link.line));
}
function renderServiceSuggestions(context=null,candidates=null){
 const mileage=norm(field('km').value);
 if(!/^[0-9]{1,9}$/.test(mileage)){
  suggestionSummary.textContent='اكتب قراءة العداد واختار الجدول المطابق عشان تظهر الاقتراحات.';
  suggestionCards.hidden=true;suggestionCards.replaceChildren();return;
 }
 if(!matchRef||!matchData||!context||!candidates){
  suggestionSummary.textContent=matchStatus.textContent;
  suggestionCards.hidden=true;suggestionCards.replaceChildren();return;
 }
 const present=candidates.filter(x=>x.copy.state==='reached');
 const origin=isPurchaseDate(firstService.value)?firstService.value:null;
 const future=candidates.flatMap(candidate=>{
  if(candidate.copy.state==='open'&&candidate.timing>0)return [candidate];
  if(candidate.copy.state!=='reached'||!candidate.entry.points)return [];
  // A fixed manufacturer checkpoint still has a next period without a logged job.
  const targets=candidate.entry.points.map(point=>({...scheduleTarget(point,0,origin),sourceMonths:positive(point.months)}));
  const target=targets.find(t=>!reachedTarget(t,context)&&(t.km!=null||t.date));
  if(!target)return [];
  const gaps=[target.km!=null&&serviceKm(context.km)?Math.max(0,target.km-context.km)/10000:null,
    target.date&&context.date?Math.max(0,Date.parse(target.date)-Date.parse(context.date))/15552000000:null].filter(Number.isFinite);
  return gaps.length?[{...candidate,copy:{...candidate.copy,target},timing:1/(1+Math.min(...gaps))}]:[];
 });
 const nearest=Math.max(0,...future.map(x=>x.timing));
 const soon=future.filter(x=>Math.abs(x.timing-nearest)<1e-9);
 const groups=[];
 for(const [rows,stage] of [[present,'وصلت لفترتها'],[soon,'الفترة الجاية']]){
  const actions=new Map();
  for(const item of rows){
   const action=item.entry.action;
   if(!actions.has(action))actions.set(action,[]);
   actions.get(action).push(item);
  }
  for(const [action,items] of actions)groups.push({action,items,stage});
 }
 suggestionSummary.textContent=groups.length
  ?'حسب '+fmt.format(context.km)+' كم. اسحب بالعرض وشوف البنود. الاقتراحات مش تسجيل تنفيذ.'
  :'مفيش بنود إضافية نقدر نقترحها من الفترات المتاحة. راجع الجدول للبنود المشروطة.';
 const oldScroll=suggestionCards.scrollLeft;
 suggestionCards.replaceChildren(...groups.map(({action,items,stage})=>{
  const card=p('article','','service-suggestion-card');
  const heading=p('h4',scheduleActions[action]);heading.append(p('small',stage));
  const list=p('ul','');
  for(const {entry,copy} of items){
   const li=p('li',entry.label),when=targetText(copy.target);
   if(when)li.append(p('small',when));list.append(li);
  }
  card.append(heading,list);return card;
 }));
 suggestionCards.hidden=!groups.length;
 if(groups.length)suggestionCards.scrollLeft=oldScroll;
}
function drawMatchOptions(){
 if(!matchData||!matchRef){renderServiceSuggestions();return;}
 const date=field('date').value,raw=norm(field('km').value);
 const context=serviceContext(date,/^[0-9]{1,9}$/.test(raw)?Number(raw):null,matchEditId);
 const origin=isPurchaseDate(firstService.value)?firstService.value:null;
 const kmNote=context.kmSource==='entered'?'العداد المكتوب':context.kmSource==='recorded'?'آخر قراءة مسجّلة لحد تاريخ الصيانة':context.kmSource==='purchase'?'قراءة الشراء المسجّلة':'مفيش قراءة عداد لحد التاريخ ده';
 matchStatus.textContent=kmNote+(context.km!=null?': '+fmt.format(context.km)+' كم':'')+'. اختار الرابط لو البند اتعمل فعلاً.';
 const candidates=timedCandidates(scheduleEntries(matchData),context,origin,matchRef.path);
 renderServiceSuggestions(context,candidates);
 const draft=pendingScheduleLinks(field('job').value);
 const lines=draftLines(field('job').value).filter(x=>x.line.length<=1500).slice(0,100);
 const output=lines.map(({line,n})=>{
  const card=p('div','','service-link-line'),label=p('label',line), input=p('select','');
  const saved=draft.find(link=>link.line===line&&link.n===n);
  const ranked=orderCandidates(line,candidates);
  const recommended=ranked.find(x=>x.score>=2||x.score>=0&&x.timing>0);
  input.add(new Option('من غير ربط',''));
  if(saved&&!ranked.some(x=>saved.path===matchRef.path&&saved.item===x.entry.key&&saved.action===x.entry.action))
   input.add(new Option('الإبقاء على الرابط المحفوظ من جدول تاني','existing'));
  ranked.forEach((value,i)=>{
   const entry=value.entry, hit=value===recommended?'اقتراح: ':'', when=targetText(value.copy.target);
   input.add(new Option(hit+entry.label+' · '+scheduleActions[entry.action]+(entry.item.condition?' · '+entry.item.condition:'')+(hit&&when?' · '+when:''),String(i)));
  });
  if(saved){
   const i=ranked.findIndex(x=>saved.path===matchRef.path&&saved.item===x.entry.key&&saved.action===x.entry.action);
   input.value=i>=0?String(i):'existing';
  }
  input.addEventListener('change',()=>{
   if(input.value==='existing')return;
   matchDraft=matchDraft.filter(link=>!(link.line===line&&link.n===n));
   if(input.value==='')return;
   const entry=ranked[Number(input.value)]?.entry;if(!entry)return;
   matchDraft.push({line,n,path:matchRef.path,item:entry.key,action:entry.action});
  });
  label.append(input);card.append(label);return card;
 });
 linkDetails.hidden=!output.length;
 matchList.replaceChildren(...output);
}
async function activateMatch(ref,explicit=false){
 const request=++matchRequest;
 matchData=null;matchRef=null;firstService.disabled=true;matchList.replaceChildren();linkDetails.hidden=true;
 if(!ref){firstService.disabled=true;matchStatus.textContent='اختار الجدول المطابق لنسخة عربيتك.';if(explicit)try{localStorage.removeItem(matchKey(matchCar))}catch{}renderServiceSuggestions();return}
 matchStatus.textContent='جاري تحميل بنود الجدول…';renderServiceSuggestions();
 try{
  if(!referencePath.test(ref.path))throw Error('path');
  let data=serviceRefs.get(ref.path);
  if(!data)data=await readScheduleJson(ref.path);
  if(request!==matchRequest||!el('form-dialog').open)return;
  if(data.schema_version!==1||data.make!==ref.make||data.model!==ref.model||data.scope?.market!==ref.market||data.scope?.variant!==ref.variant||
     data.distance_unit!=='km'||!Array.isArray(data.items)||!['checkpoint_matrix','interval_excerpt'].includes(data.format)||
     (data.format==='checkpoint_matrix'&&!Array.isArray(data.checkpoints)))throw Error('scope');
  serviceRefs.set(ref.path,data);
  const pref=referencePreference(matchCar);
  firstService.value=pref.path===ref.path&&isPurchaseDate(pref.origin)?pref.origin:'';
  firstService.disabled=false;
  matchRef=ref;matchData=data;
  if(explicit)saveReferencePreference();
  drawMatchOptions();
 }catch{
  if(request===matchRequest){matchStatus.textContent='الجدول مش متاح دلوقتي. تقدر تحفظ الصيانة من غير ربط.';renderServiceSuggestions();}
 }
}
function saveReferencePreference(){
 if(!matchRef||!matchCar)return;
 try{localStorage.setItem(matchKey(matchCar),JSON.stringify({path:matchRef.path,origin:isPurchaseDate(firstService.value)?firstService.value:null}))}catch{}
}
let visibleMatchRefs=[];
async function beginEntryMatch(row){
 matchCar=listedCars().find(car=>car.id===activeCar);
 matchDraft=Array.isArray(row?.scheduleLinks)?row.scheduleLinks.slice():[];
 matchData=null;matchRef=null;matchEditId=row?.id;
 clearTimeout(matchTimer);const ticket=++matchRequest;
 matchFields.hidden=true;firstService.disabled=true;matchList.replaceChildren();matchingPanel.open=false;suggestionPanel.open=false;linkDetails.open=false;linkDetails.hidden=true;suggestionCards.scrollLeft=0;
 matchStatus.textContent='اختار الجدول المطابق عشان يظهر اقتراح لكل بند.';
 if(!matchCar?.type||!matchCar.model){matchStatus.textContent='حدّد الماركة والموديل أولاً من صفحة السيارات.';renderServiceSuggestions();return}
 matchStatus.textContent='بندوّر على جدول موثّق للموديل…';renderServiceSuggestions();
 try{
  const index=await readScheduleJson('index.json');
  if(ticket!==matchRequest||!el('form-dialog').open)return;
  visibleMatchRefs=(index.schedules??[]).filter(ref=>ref.market==='EG'&&referencePath.test(ref.path)&&scheduleMatches(matchCar.type,ref.make)&&scheduleMatches(matchCar.model,ref.model));
  if(!visibleMatchRefs.length){matchStatus.textContent='لسه مفيش جدول مصري موثّق للموديل ده. تقدر تحفظ الصيانة عادي.';renderServiceSuggestions();return}
  referenceSelect.replaceChildren(new Option('اختار النسخة المطابقة',''),...visibleMatchRefs.map(ref=>new Option(ref.variant+' · مصر',ref.path)));
  matchFields.hidden=false;
  const pref=referencePreference(matchCar);
  const chosen=visibleMatchRefs.find(ref=>ref.path===pref.path);
  if(chosen)referenceSelect.value=chosen.path;
  await activateMatch(chosen);
 }catch{
  if(ticket===matchRequest){matchStatus.textContent='مكتبة الجداول مش متاحة دلوقتي. تقدر تحفظ الصيانة عادي.';renderServiceSuggestions();}
 }
}
referenceSelect.addEventListener('change',()=>activateMatch(visibleMatchRefs.find(ref=>ref.path===referenceSelect.value),true));
firstService.addEventListener('change',()=>{saveReferencePreference();drawMatchOptions()});
for(const key of ['job','date','km'])field(key).addEventListener('input',()=>{
 clearTimeout(matchTimer);matchTimer=setTimeout(drawMatchOptions,180);
});
el('form-dialog').addEventListener('close',()=>{matchRequest++;clearTimeout(matchTimer)});
