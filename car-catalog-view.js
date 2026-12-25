'use strict';
/* Read-only catalog, independent of the list of vehicles saved by the user. */
const catalogTrigger=el('cars-catalog-trigger'), catalogResults=el('catalog-results'), catalogInput=el('catalog-search');
const catalogTitle=el('catalog-title'), catalogStatus=el('catalog-status');
let tapCount=0,tapStart=0,tapLast=0,catalogBrand=null,catalogModel=null,catalogRefs=null,catalogBrandsReady=false,catalogRequest=0;
catalogTrigger.addEventListener('click',()=>{
 if(location.hash!=='#cars')return;
 const now=performance.now();
 if(!tapCount||now-tapLast>500||now-tapStart>1800){tapCount=0;tapStart=now}
 tapLast=now;
 if(++tapCount===5){tapCount=0;location.hash='catalog'}
});
function setCatalogBrand(brand,model=null,forResearch=false){
 catalogBrand=brand;catalogModel=model;
 el('catalog-share-box').hidden=true;
 catalogTitle.textContent=model?[brand,model].join(' · '):brand?('موديلات '+brand):'كتالوج السيارات';
 el('catalog-intro').textContent=model?'الموديل المطلوب البحث عن جدول صيانته.':forResearch?'اختار الموديل واضغط «نسخ لينك البحث» وابعت اللينك في الشات.':brand?'حالة الجدول بتوضح لو فيه مرجع للموديل؛ اتأكد من النسخة والسوق قبل استخدامه.':'اختار الماركة عشان تشوف كل الموديلات اللي في البرنامج.';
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
 url.searchParams.set('v','49');
 url.hash='catalog?'+new URLSearchParams({make:brand,model}).toString();
 return url.href;
}
async function copyCatalogLink(brand,model){
 const url=researchURL(brand,model), input=el('catalog-share-link'),status=el('catalog-share-status');
 input.value=url;el('catalog-share-box').hidden=false;
 status.textContent='';
 try{await navigator.clipboard.writeText(url);status.textContent='اتنسخ اللينك. ابعته في الشات عشان تطلب البحث.'}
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
   actions.append(research);
   if(matches.length){
    const open=button('افتح الجدول','',()=>void openSchedule({type:brand,model:label}));
    open.setAttribute('aria-label','افتح جدول '+label);
    actions.append(open);
   }
   row.append(title,modelBadge(brand,label,matches),actions);li.append(row);
  }else{
   const entry=button('','catalog-brand',()=>setCatalogBrand(label));
   entry.append(vehicleBrandIcon(label),p('strong',label),p('small',fmt.format(modelsForBrand(label).length)+' موديل'));
   const research=button('لينك بحث','light catalog-brand-research',()=>setCatalogBrand(label,null,true));
   research.setAttribute('aria-label','لينك بحث لموديلات '+label);
   li.className='catalog-brand-row';li.append(entry,research);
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
 if(location.hash!=='#catalog'&&!location.hash.startsWith('#catalog?'))return;
 const params=new URLSearchParams(location.hash.split('?')[1]??'');
 const make=params.get('make'),model=params.get('model');
 const valid=make&&model&&make.length<=80&&model.length<=100&&modelsForBrand(make).includes(model);
 if(valid)setCatalogBrand(make,model);else setCatalogBrand(null);
 void fetchCarTypes().then(()=>{if(ticket===catalogRequest){catalogBrandsReady=true;drawCatalog()}});
 void readScheduleJson('index.json').then(index=>{
  if(ticket!==catalogRequest)return;
  if(index.schema_version!==1||!Array.isArray(index.schedules))throw Error('index');
  catalogRefs=index.schedules;drawCatalog();
 }).catch(()=>{if(ticket===catalogRequest){catalogRefs=null;drawCatalog()}});
}
el('catalog-back').addEventListener('click',()=>{if(catalogModel)setCatalogBrand(catalogBrand);else if(catalogBrand)setCatalogBrand(null);else location.hash='cars'});
catalogInput.addEventListener('input',drawCatalog);
window.addEventListener('hashchange',catalogNavigation);
catalogNavigation();
