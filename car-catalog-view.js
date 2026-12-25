'use strict';
/* Read-only catalog, independent of the list of vehicles saved by the user. */
const catalogTrigger=el('cars-catalog-trigger'), catalogResults=el('catalog-results'), catalogInput=el('catalog-search');
const catalogTitle=el('catalog-title'), catalogStatus=el('catalog-status');
let tapCount=0,tapStart=0,tapLast=0,catalogBrand=null,catalogRefs=null,catalogBrandsReady=false,catalogRequest=0;
catalogTrigger.addEventListener('click',()=>{
 if(location.hash!=='#cars')return;
 const now=performance.now();
 if(!tapCount||now-tapLast>500||now-tapStart>1800){tapCount=0;tapStart=now}
 tapLast=now;
 if(++tapCount===5){tapCount=0;location.hash='catalog'}
});
function setCatalogBrand(brand){
 catalogBrand=brand;
 catalogTitle.textContent=brand?('موديلات '+brand):'كتالوج السيارات';
 el('catalog-intro').textContent=brand?'حالة الجدول بتوضح لو فيه مرجع للموديل؛ اتأكد من النسخة والسوق قبل استخدامه.':'اختار الماركة عشان تشوف كل الموديلات اللي في البرنامج.';
 el('catalog-back').textContent=brand?'رجوع للماركات':'رجوع للسيارات';
 el('catalog-search-label').textContent=brand?'ابحث عن موديل':'ابحث عن ماركة';
 catalogInput.value='';
 drawCatalog();window.scrollTo(0,0);catalogTitle.focus({preventScroll:true});
}
function modelBadge(brand,model){
 if(!catalogRefs)return p('span','حالة الجدول غير متاحة','catalog-badge');
 const matches=catalogRefs.filter(ref=>scheduleMatches(brand,ref.make)&&scheduleMatches(model,ref.model));
 const egypt=matches.some(ref=>ref.market==='EG');
 return p('span',egypt?'جدول مصري متاح':matches.length?'مرجع لسوق تاني':'مفيش جدول موثّق','catalog-badge'+(egypt?' catalog-badge-eg':matches.length?' catalog-badge-other':''));
}
function drawCatalog(){
 const query=normalizedBrandSearch(catalogInput.value);
 const options=catalogBrand?modelsForBrand(catalogBrand):carTypeOptions;
 const visible=options.filter(label=>[label,catalogBrand?'':brandAssets[label]?.[2]??''].some(text=>normalizedBrandSearch(text).includes(query)));
 const nodes=visible.map(label=>{
  const li=p('li','');
  if(catalogBrand){
   const row=p('div','','catalog-model'),title=p('strong',label);title.dir='auto';
   row.append(title,modelBadge(catalogBrand,label));li.append(row);
  }else{
   const entry=button('','catalog-brand',()=>setCatalogBrand(label));
   entry.append(vehicleBrandIcon(label),p('strong',label),p('small',fmt.format(modelsForBrand(label).length)+' موديل'));
   li.append(entry);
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
 if(location.hash!=='#catalog')return;
 setCatalogBrand(null);
 void fetchCarTypes().then(()=>{if(ticket===catalogRequest){catalogBrandsReady=true;drawCatalog()}});
 void readScheduleJson('index.json').then(index=>{
  if(ticket!==catalogRequest)return;
  if(index.schema_version!==1||!Array.isArray(index.schedules))throw Error('index');
  catalogRefs=index.schedules;drawCatalog();
 }).catch(()=>{if(ticket===catalogRequest){catalogRefs=null;drawCatalog()}});
}
el('catalog-back').addEventListener('click',()=>{if(catalogBrand)setCatalogBrand(null);else location.hash='cars'});
catalogInput.addEventListener('input',drawCatalog);
window.addEventListener('hashchange',catalogNavigation);
catalogNavigation();
