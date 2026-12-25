'use strict';
(function(){
 const key='ontrack-reminder-v1',tokenKey='ontrack-push-device-v1',pushEnabledKey='ontrack-push-enabled-v1';
 const ui=id=>document.getElementById('push-'+id);
 const home=el('ontrack-reminder-home');
 let api=null,vapid=null,activated=fromStore(pushEnabledKey)==='1',working=false,configChecked=false,scheduleGeneration=0;
 function fromStore(k){try{return localStorage.getItem(k)}catch{return null}}
 function put(k,v){if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v)}
 function saved(){try{return JSON.parse(fromStore(key))??null}catch{return null}}
 function aboutCar(){return listedCars().find(car=>car.id===activeCar)}
 function canPush(){return 'serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window&&window.isSecureContext}
 const localFormat=new Intl.DateTimeFormat('ar-EG',{dateStyle:'medium',timeStyle:'short'});
 const dateText=time=>localFormat.format(new Date(time));
 function localInputValue(ms){
  const dt=new Date(ms),two=x=>String(x).padStart(2,'0');
  return dt.getFullYear()+'-'+two(dt.getMonth()+1)+'-'+two(dt.getDate())+'T'+two(dt.getHours())+':'+two(dt.getMinutes());
 }
 function render(){
  const reminder=saved(),car=aboutCar();
  ui('vehicle').textContent=car?'العربية الحالية: '+[car.type??car.name,car.model].filter(Boolean).join(' · '):'';
  home.hidden=!reminder||reminder.carId!==activeCar;
  if(!home.hidden)el('ontrack-reminder-home-text').textContent=(reminder.dueAt<=Date.now()?'موعد التذكير وصل: ':'التذكير القادم: ')+dateText(reminder.dueAt);
  ui('remove').hidden=!reminder;
  ui('enable').hidden=!(api&&vapid&&canPush()&&!activated);
  ui('disable').hidden=!activated;
  ui('test').hidden=!activated;
  ui('service').textContent=activated?(vapid?'إشعارات المتصفح مفعّلة على الجهاز ده.':'إشعارات الخلفية مفعّلة لكن الخدمة مش متصلة دلوقتي.'):
    !configChecked?'':api&&!canPush()?'المتصفح ده ما بيدعمش إشعارات الخلفية. التذكير ظاهر جوّه البرنامج.':
    api&&vapid?'فعّل إشعارات Ontrack عشان التذكير يوصلك والبرنامج مقفول.':'التذكير جوّه Ontrack متاح. الإرسال والبرنامج مقفول لسه مش متفعّل.';
 }
 function busy(flag){working=flag;for(const name of ['suggest','save','remove','enable','disable','test'])ui(name).disabled=flag}
 function report(msg){ui('status').textContent=msg}
 function getToken(create=false){
  let existing=fromStore(tokenKey);
  if(!existing&&create){existing=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');put(tokenKey,existing)}
  return existing;
 }
 async function call(path,method,body,token){
  const headers=token?{Authorization:'Bearer '+token}:{};
  if(body!==undefined)headers['Content-Type']='application/json';
  const response=await fetch(api+'/v1/'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(8000)});
  const result=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(result.error??'unavailable');
  return result;
 }
 const registration=()=>navigator.serviceWorker.ready;
 async function registerReminder(dueAt,subscription){
  return call('subscription','PUT',{dueAt,subscription:subscription.toJSON()},getToken(true));
 }
 async function configure(){
  try{
   const response=await fetch('./push-config.json',{cache:'no-store',signal:AbortSignal.timeout(4500)});
   const config=await response.json();
   if(config.api===null)return;
   const address=new URL(config.api);
   if(address.protocol!=='https:'||address.username||address.password||address.search||address.hash||address.pathname!=='/')return;
   api=address.origin;
   const result=await call('config','GET');
   if(!/^[A-Za-z0-9_-]{87}$/.test(result.publicKey))return;
   vapid=result.publicKey;
   if(canPush()&&getToken()&&Notification.permission==='granted'){
    const reg=await navigator.serviceWorker.getRegistration();
    if(await reg?.pushManager.getSubscription())activated=true;
   }
  }catch{}finally{configChecked=true;render()}
 }
 ui('form').addEventListener('submit',async event=>{
  event.preventDefault();if(working)return;
  const dueAt=new Date(ui('date').value).getTime();
  if(!Number.isFinite(dueAt)||dueAt<Date.now()+120000||dueAt>Date.now()+366*86400000){report('اختار معاد بعد دقيقتين على الأقل، وخلال السنة الجاية.');return}
  const previous=saved();
  if(previous&&previous.carId!==activeCar&&!window.confirm('فيه تذكير محفوظ لعربية تانية. تستبدله بالتذكير ده؟'))return;
  busy(true);
  try{
   if(activated){
    if(!api||!vapid)throw Error('unavailable');
    const subscription=await (await registration()).pushManager.getSubscription();
    if(!subscription)throw Error('not_registered');
    await registerReminder(dueAt,subscription);
   }
   put(key,JSON.stringify({carId:activeCar,dueAt}));
   report(activated?'اتحفظ معاد إشعار Ontrack: '+dateText(dueAt):'اتحفظ التذكير على الجهاز: '+dateText(dueAt));
  }catch{report('المعاد الجديد ما اتحفظش. اتأكد من الاتصال وحاول تاني.')}finally{busy(false);render()}
 });
 ui('remove').onclick=async()=>{
  if(working)return;busy(true);
  try{
   if(activated){if(!api||!vapid)throw Error('unavailable');const subscription=await (await registration()).pushManager.getSubscription();if(!subscription)throw Error('not_registered');await registerReminder(null,subscription)}
   put(key,null);ui('date').value='';report('اتلغى التذكير.');
  }catch{report('التذكير لسه موجود. اتصل بالإنترنت عشان تلغيه.')}finally{busy(false);render()}
 };
 ui('enable').onclick=async()=>{
  if(working||!vapid||!canPush())return;busy(true);
  try{
   if(await Notification.requestPermission()!=='granted'){report('إذن الإشعارات مش متاح. تقدر تفعّله من إعدادات المتصفح.');return}
   const reg=await registration();
   const bytes=Uint8Array.from(atob(vapid.replace(/-/g,'+').replace(/_/g,'/')+'='),ch=>ch.charCodeAt(0));
   const subscription=await reg.pushManager.getSubscription()??await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
   const reminder=saved();const dueAt=reminder?.dueAt>=Date.now()+120000?reminder.dueAt:null;
   try{await registerReminder(dueAt,subscription)}
   catch(error){
    if(error.message==='reconnect'){
     await subscription.unsubscribe();const next=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
     await registerReminder(dueAt,next);
    }else throw error;
   }
   activated=true;put(pushEnabledKey,'1');report(dueAt?'اتفعّل إرسال التذكير لما Ontrack يبقى مقفول.':'اتفعّلت إشعارات Ontrack. احفظ معاد عشان يوصلك تذكير.');
  }catch{report('الاتصال بخدمة الإشعارات ما اكتملش. التذكير المحلي لسه متاح.')}finally{busy(false);render()}
 };
 ui('test').onclick=async()=>{
  if(working||!activated)return;if(!api||!vapid){report('خدمة الإشعارات مش متصلة دلوقتي.');return}busy(true);
  try{await call('test','POST',undefined,getToken());report('خدمة الإشعارات قبلت الاختبار. شوف لوحة الإشعارات على جهازك.')}
  catch(e){report(e.message==='try_later'?'استنى دقيقة قبل الاختبار التاني.':'الإشعار التجريبي ما اتبعتش.')}finally{busy(false);render()}
 };
 ui('disable').onclick=async()=>{
  if(working||!activated)return;if(!api||!vapid){report('خدمة الإشعارات مش متصلة دلوقتي.');return}busy(true);
  try{
   await call('subscription','DELETE',undefined,getToken());
   activated=false;
   try{const sub=await (await registration()).pushManager.getSubscription();if(sub)await sub.unsubscribe()}catch{}
   put(tokenKey,null);put(pushEnabledKey,null);report('اتقفلت إشعارات الخلفية. التذكير الداخلي لسه ظاهر لو كان محفوظ.');
  }catch{report('ما اتأكدناش من إيقاف إشعارات الخلفية. جرّب لما يبقى فيه اتصال.')}finally{busy(false);render()}
 };
 ui('suggest').onclick=async()=>{
  if(working)return;
  const car=aboutCar(),pref=car?referencePreference(car):{},ticket=++scheduleGeneration,id=activeCar;
  if(!pref.path){report('أكد جدول عربيتك أولًا من «قراءة العداد وجدول الصيانة» جوّه سجل الصيانة، أو اختار معاد بنفسك.');return}
  busy(true);
  try{
   const idx=await readScheduleJson('index.json');
   const ref=(idx.schedules??[]).find(x=>x.path===pref.path&&x.market==='EG'&&referencePath.test(x.path)&&scheduleMatches(car.type,x.make)&&scheduleMatches(car.model,x.model));
   if(!ref)throw Error('scope');
   const doc=await readScheduleJson(ref.path);if(doc.scope?.market!==ref.market||doc.scope?.variant!==ref.variant||doc.make!==ref.make||doc.model!==ref.model||doc.distance_unit!=='km')throw Error('scope');
   if(ticket!==scheduleGeneration||activeCar!==id)return;
   const ctx=serviceContext(localDate(),null,null);
   const candidates=scheduleEntries(doc).map(entry=>({entry,result:compareService(ref.path,entry,ctx,pref.origin)}));
   const dates=candidates.filter(x=>x.result.target?.date).sort((a,b)=>a.result.target.date.localeCompare(b.result.target.date));
   const incoming=candidates.filter(x=>x.result.state==='reached').length;
   if(!dates.length){report((incoming?'فيه '+fmt.format(incoming)+' بنود وصلت لفترتها حسب آخر عداد. ':'')+'الجدول مش مدي تاريخ نقدر نحدده من البيانات المسجلة. اختار معاد التذكير بنفسك.');return}
   const date=new Date(dates[0].result.target.date+'T09:00:00');
   if(date.getTime()<Date.now()+120000)date.setTime(Date.now()+60*60*1000);
   ui('date').value=localInputValue(date.getTime());
   report('اقتراح حسب الجدول: '+dates[0].entry.label+'. راجع المعاد واضغط حفظ التذكير.');
  }catch{report('ما قدرناش نحمّل الجدول لحساب الموعد. تقدر تختار معادك بنفسك.')}finally{busy(false)}
 };
 const reminder=saved();if(reminder)ui('date').value=localInputValue(reminder.dueAt);
 window.addEventListener('ontrack-records-refreshed',render);
 window.addEventListener('hashchange',render);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)render()});
 render();void configure();
})();
