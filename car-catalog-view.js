'use strict';
/* Read-only catalog, independent of the list of vehicles saved by the user. */
const catalogTrigger=el('cars-catalog-trigger'), catalogResults=el('catalog-results'), catalogInput=el('catalog-search');
const catalogTitle=el('catalog-title'), catalogStatus=el('catalog-status');
const catalogQuery=new URLSearchParams(location.search);
let catalogDeveloperMode=catalogQuery.get('ai')==='maintenance-batch'||catalogQuery.get('developer')==='1'||new URLSearchParams(location.hash.split('?')[1]??'').get('dev')==='1';
const publicCatalogOpen=el('public-catalog-open');
publicCatalogOpen.addEventListener('click',()=>{location.hash='catalog'});
el('catalog-batch-research').parentElement.hidden=!catalogDeveloperMode;
let tapCount=0,tapStart=0,tapLast=0,catalogBrand=null,catalogModel=null,catalogRefs=null,catalogBrandsReady=false,catalogRequest=0,catalogReviewNotes=[];
catalogTrigger.addEventListener('click',()=>{
 if(location.hash!=='#cars')return;
 const now=performance.now();
 if(!tapCount||now-tapLast>500||now-tapStart>1800){tapCount=0;tapStart=now}
 tapLast=now;
 if(++tapCount===5){tapCount=0;location.hash='catalog?dev=1'}
});
function setCatalogBrand(brand,model=null){
 catalogBrand=brand;catalogModel=model;
 el('catalog-share-box').hidden=true;
 const batch=el('catalog-batch-research');
 batch.hidden=!catalogDeveloperMode||!!model;
 batch.textContent=brand?'نسخ لينك AI لكل موديلات الماركة':'نسخ لينك AI لكل الكتالوج';
 catalogTitle.textContent=model?[brand,model].join(' · '):brand?('موديلات '+brand):'كتالوج السيارات';
 el('catalog-intro').textContent=catalogDeveloperMode?(model?'الموديل المطلوب البحث عن جدول صيانته.':brand?'حالة الجدول بتوضح لو فيه مرجع للموديل؛ اتأكد من النسخة والسوق قبل استخدامه.':'اختار الماركة عشان تشوف كل الموديلات اللي في البرنامج.'):(brand?'اختار موديل العربية وشوف جدول الصيانة المتاح.':'اختار ماركة عربيتك علشان تشوف الموديلات وجداول الصيانة.');
 el('catalog-back').textContent=model?'كل موديلات الماركة':brand?'رجوع للماركات':'رجوع للسيارات';
 el('catalog-search-label').textContent=brand?'ابحث عن موديل':'ابحث عن ماركة';
 catalogInput.value='';catalogInput.closest('label').hidden=!!model;
 drawCatalog();window.scrollTo(0,0);catalogTitle.focus({preventScroll:true});
}
function matchingCatalogSchedules(brand,model){
 return catalogRefs?.filter(ref=>scheduleMatches(brand,ref.make)&&scheduleMatches(model,ref.model))??[];
}
function researchURL(brand,model){
 const url=new URL('./',location.href);
 url.searchParams.set('v','55');
 const target=new URLSearchParams();
 if(brand)target.set('make',brand);
 if(model)target.set('model',model);
 else{
  url.searchParams.set('ai','maintenance-batch');
  if(brand)url.searchParams.set('make',brand);
 }
 url.hash='catalog'+(target.size?'?'+target.toString():'');
 return url.href;
}
async function copyCatalogLink(brand,model){
 const url=researchURL(brand,model), input=el('catalog-share-link'),status=el('catalog-share-status');
 input.value=url;
 el('catalog-share-label').textContent=model?'لينك البحث عن جدول الموديل':brand?'لينك AI لكل موديلات '+brand:'لينك AI لكل موديلات الكتالوج';
 el('catalog-share-box').hidden=false;
 status.textContent='';
 try{await navigator.clipboard.writeText(url);status.textContent=model?'اتنسخ اللينك. ابعته في الشات عشان تطلب البحث.':'اتنسخ لينك الدفعة. ابعته في الشات للبحث عن الموديلات مع بعض.'}
 catch{input.focus({preventScroll:true});input.select();status.textContent='النسخ التلقائي مش متاح. انسخ اللينك من الخانة دي.'}
 el('catalog-share-box').scrollIntoView({block:'nearest'});
}
function modelBadge(brand,model,matches){
 if(!catalogRefs)return p('span','حالة الجدول غير متاحة','catalog-badge');
 const egypt=matches.some(ref=>ref.market==='EG');
 return p('span',egypt?'جدول مصري متاح':matches.length?'مرجع لسوق تاني':'مفيش جدول موثّق','catalog-badge'+(egypt?' catalog-badge-eg':matches.length?' catalog-badge-other':''));
}
function drawCatalog(){
 const query=normalizedBrandSearch(catalogInput.value);
 const options=catalogModel?[catalogModel]:catalogBrand?modelsForBrand(catalogBrand):carTypeOptions;
 const visible=options.filter(label=>[label,catalogBrand?'':brandAssets[label]?.[2]??''].some(text=>normalizedBrandSearch(text).includes(query)));
 const nodes=visible.map(label=>{
  const li=p('li','');
  if(catalogBrand){
   const row=p('div','','catalog-model'),title=p('strong',label);title.dir='auto';
   const brand=catalogBrand,matches=matchingCatalogSchedules(brand,label);
   const actions=p('div','','catalog-row-actions');
   const research=button('نسخ لينك البحث','light',()=>copyCatalogLink(brand,label));
   research.setAttribute('aria-label','نسخ لينك البحث عن '+label);
   if(catalogDeveloperMode)actions.append(research);
   if(!matches.length&&catalogReviewNotes.some(n=>n.show_reference&&scheduleMatches(brand,n.make)&&scheduleMatches(label,n.model))){
    actions.append(button('مرجع دليل المالك','light',()=>void openSchedule({type:brand,model:label})));
   }
   if(matches.length){
    const open=button('افتح الجدول','',()=>void openSchedule({type:brand,model:label}));
    open.setAttribute('aria-label','افتح جدول '+label);
    actions.append(open);
   }
   row.append(title,modelBadge(brand,label,matches),actions);li.append(row);
  }else{
   const entry=button('','catalog-brand',()=>setCatalogBrand(label));
   const models=modelsForBrand(label),total=models.length;
   const refs=catalogRefs?.filter(ref=>scheduleMatches(label,ref.make));
   const missing=refs?models.filter(model=>!refs.some(ref=>scheduleMatches(model,ref.model))).length:null;
   const count=p('small','','catalog-brand-count'),ratio=p('bdi','');
   ratio.dir='ltr';
   ratio.append(p('span',fmt.format(total)),document.createTextNode('/'),p('span',missing===null?'—':fmt.format(missing),missing===null?'':'catalog-brand-count-missing'));
   const countDescription=fmt.format(total)+' موديل، '+(missing===null?'عدد الموديلات من غير جدول مش متاح':fmt.format(missing)+' من غير جدول صيانة موثّق');
   count.title=countDescription;count.setAttribute('aria-hidden','true');count.append(ratio);
   entry.setAttribute('aria-label',label+'، '+countDescription);
   entry.append(vehicleBrandIcon(label),p('strong',label),count);
   const research=button('نسخ لينك AI','light catalog-brand-research',()=>void copyCatalogLink(label));
   research.setAttribute('aria-label','نسخ لينك AI لكل موديلات '+label);
   li.className='catalog-brand-row';li.append(entry);if(catalogDeveloperMode)li.append(research);
  }
  return li;
 });
 catalogResults.replaceChildren(...nodes);
 catalogStatus.textContent=visible.length?fmt.format(visible.length)+' من '+fmt.format(options.length)+(catalogBrand?' موديل':' ماركة'):
  query?'مفيش نتائج للبحث.':catalogBrand?'لسه مفيش موديلات مضافة للماركة دي.':catalogBrandsReady?'مفيش ماركات في القائمة دلوقتي.':'جاري تحميل الماركات…';
}
function catalogNavigation(){
 tapCount=0;
 const ticket=++catalogRequest;
 const query=new URLSearchParams(location.search);
 catalogDeveloperMode=query.get('ai')==='maintenance-batch'||query.get('developer')==='1'||new URLSearchParams(location.hash.split('?')[1]??'').get('dev')==='1';
 el('catalog-batch-research').parentElement.hidden=!catalogDeveloperMode;
 el('catalog-share-box').hidden=true;
 const fromBatchQuery=!location.hash&&query.get('ai')==='maintenance-batch';
 if(!fromBatchQuery&&location.hash!=='#catalog'&&!location.hash.startsWith('#catalog?'))return;
 const params=fromBatchQuery?query:new URLSearchParams(location.hash.split('?')[1]??'');
 const make=params.get('make'),model=params.get('model');
 const validMake=make&&make.length<=80&&(carTypeOptions.includes(make)||modelsForBrand(make).length>0);
 const validModel=validMake&&model&&model.length<=100&&modelsForBrand(make).includes(model);
 if(validMake)setCatalogBrand(make,validModel?model:null);else setCatalogBrand(null);
 void fetchCarTypes().then(()=>{if(ticket===catalogRequest){catalogBrandsReady=true;drawCatalog()}});
 void readScheduleJson('index.json').then(index=>{
  if(ticket!==catalogRequest)return;
  if(index.schema_version!==1||!Array.isArray(index.schedules))throw Error('index');
  catalogRefs=index.schedules;catalogReviewNotes=Array.isArray(index.review_notes)?index.review_notes:[];drawCatalog();
 }).catch(()=>{if(ticket===catalogRequest){catalogRefs=null;drawCatalog()}});
}
el('catalog-back').addEventListener('click',()=>{if(catalogModel)setCatalogBrand(catalogBrand);else if(catalogBrand)setCatalogBrand(null);else location.hash='cars'});
el('catalog-batch-research').addEventListener('click',()=>void copyCatalogLink(catalogBrand));
catalogInput.addEventListener('input',drawCatalog);
window.addEventListener('hashchange',catalogNavigation);
catalogNavigation();
