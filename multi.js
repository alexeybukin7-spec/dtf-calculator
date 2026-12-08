/* Multi-print order extension: keeps old settings/history compatible. */
(function(){
'use strict';
const by=id=>document.getElementById(id);
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key)||'null')??fallback}catch(e){return fallback}};
const store=(key,val)=>{try{localStorage.setItem(key,JSON.stringify(val))}catch(e){alert('Не удалось сохранить данные на устройстве')}};
const libraryKey='dtf-print-library-v1',orderKey='dtf-active-order-v1';
let prints=read(libraryKey,[]);if(!Array.isArray(prints))prints=[];
let orderItems=read(orderKey,[]);if(!Array.isArray(orderItems))orderItems=[];
let editing=null;const selectedItems=new Set();
const money=x=>rub(Number(x)||0),fmt=x=>Number(x||0).toLocaleString('ru-RU',{maximumFractionDigits:3});
const newid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const val=id=>Math.max(0,Number(by(id)?.value)||0);
const parameters=()=>{const p={};lengthIds.forEach(id=>p[id]=by(id).type==='checkbox'?by(id).checked:by(id).value);return p};
function metrage(p,qty){
 const v=id=>Math.max(0,Number(p[id])||0);
 const w=p.rotate?v('printH'):v('printW'),h=p.rotate?v('printW'):v('printH');
 const gap=v('gap'),usable=v('filmW')-2*v('edge');
 const cols=w>0?Math.floor((usable+gap)/(w+gap)):0;
 if(w<=0||h<=0||cols<1||qty<=0)return null;
 const rows=Math.ceil(qty/cols),raw=(rows*h+Math.max(0,rows-1)*gap)/100;
 return Number((raw*(1+v('reserve')/100)).toFixed(3));
}
function persistOrder(){store(orderKey,orderItems)}
function groupedRows(raw){
 const result=[],groups=new Map();
 for(const r of raw){
  const source=orderItems.find(x=>x.id===r.id),key=source?.groupId;
  if(!key){result.push({...r,components:[{name:r.name,qty:r.qty,meters:r.meters}],groupId:null});continue}
  let group=groups.get(key);
  if(!group){
   group={id:key,groupId:key,name:source.groupName||'Изделие с несколькими принтами',
    qty:r.qty,meters:0,base:0,partner:0,transferFee:0,total:0,unit:0,production:0,bankCost:0,components:[]};
   groups.set(key,group);result.push(group);
  }
  group.meters+=r.meters;group.base+=r.base;group.partner+=r.partner;
  group.transferFee+=r.transferFee;group.total+=r.total;
  group.production+=r.production;group.bankCost+=r.bankCost;
  group.components.push({name:r.name,qty:r.qty,meters:r.meters});
 }
 result.forEach(item=>{item.unit=item.qty>0?item.total/item.qty:0});
 return result;
}
by('groupSelected').onclick=()=>{
 const chosen=orderItems.filter(x=>selectedItems.has(x.id));
 if(chosen.length<2)return alert('Отметь не менее двух принтов.');
 if(chosen.some(x=>Math.floor(Number(x.qty)||0)!==Math.floor(Number(chosen[0].qty)||0)))
  return alert('Для объединения количество у принтов должно совпадать. Если на одном изделии два принта, задай одинаковое количество обоих принтов.');
 const initial=chosen.find(x=>x.groupName)?.groupName||'Изделие с несколькими принтами';
 const name=prompt('Как назвать готовое изделие для клиента?',initial);
 if(name===null)return;
 if(!name.trim())return alert('Название изделия не может быть пустым.');
 const groupId=newid();
 chosen.forEach(x=>{x.groupId=groupId;x.groupName=name.trim()});
 selectedItems.clear();persistOrder();renderOrder();calc();
};
by('ungroupSelected').onclick=()=>{
 const chosen=orderItems.filter(x=>selectedItems.has(x.id));
 if(!chosen.length)return alert('Выбери принты для разъединения.');
 const ids=new Set(chosen.map(x=>x.groupId).filter(Boolean));
 for(const item of orderItems){if(ids.has(item.groupId)){delete item.groupId;delete item.groupName}}
 selectedItems.clear();persistOrder();renderOrder();calc();
};
function renderLibrary(){
 const select=by('choosePrint'),prev=select.value;
 select.replaceChildren();
 const empty=document.createElement('option');empty.value='';empty.textContent='Выбрать сохранённый принт';select.append(empty);
 const target=by('savedPrintList');target.replaceChildren();
 for(const p of prints){
  const option=document.createElement('option');option.value=p.id;option.textContent=p.name+' · '+fmt(p.qty)+' шт. · '+fmt(p.meters)+' м';select.append(option);
  const card=document.createElement('div');card.className='printSaved';
  const info=document.createElement('div');info.className='printSavedInfo';
  const b=document.createElement('b');b.textContent=p.name;
  const detail=document.createElement('span');detail.textContent=fmt(p.qty)+' шт. · '+fmt(p.meters)+' м · '+fmt(p.params?.printW)+'×'+fmt(p.params?.printH)+' см';
  info.append(b,detail);
  const controls=document.createElement('div');controls.className='printSavedActions';
  function action(label,fn,del=false){const btn=document.createElement('button');btn.type='button';btn.textContent=label;if(del)btn.className='danger';btn.onclick=fn;controls.append(btn)}
  action('Изменить',()=>{
   editing=p.id;by('printName').value=p.name;
   for(const id of lengthIds){if(p.params?.[id]!==undefined){if(by(id).type==='checkbox')by(id).checked=!!p.params[id];else by(id).value=p.params[id]}}
   calcLength();by('savePrint').textContent='Обновить принт';by('printName').scrollIntoView({behavior:'smooth',block:'center'});
  });
  action('В заказ',()=>{addPrint(p);tab('price')});
  action('Удалить',()=>{if(!confirm('Удалить принт «'+p.name+'» из библиотеки?'))return;prints=prints.filter(x=>x.id!==p.id);if(editing===p.id){editing=null;by('savePrint').textContent='Сохранить принт'}store(libraryKey,prints);renderLibrary();renderOrder() },true);
  card.append(info,controls);target.append(card);
 }
 if(prints.some(x=>x.id===prev))select.value=prev;
 by('savedPrintEmpty').classList.toggle('hide',prints.length>0);
}
function addPrint(p){
 if(!(p.meters>0&&p.qty>0))return alert('В принте должны быть метраж и количество.');
 orderItems.push({id:newid(),sourceId:p.id||null,name:p.name,meters:Number(p.meters),qty:Number(p.qty),params:p.params||null});
 persistOrder();renderOrder();calc();
}
by('savePrint').onclick=()=>{
 const name=by('printName').value.trim(),qty=Math.floor(val('printQty'));
 if(!name)return alert('Укажи название принта.');
 if(lastLength===null||qty<=0)return alert('Проверь размеры и количество принтов.');
 const p={id:editing||newid(),name,meters:Number(lastLength.toFixed(3)),qty,params:parameters(),updatedAt:new Date().toISOString()};
 const idx=prints.findIndex(x=>x.id===p.id);if(idx>=0)prints[idx]=p;else prints.unshift(p);
 // Keep current-order items linked to this print recalculated on edits.
 orderItems.forEach(item=>{if(item.sourceId===p.id){item.name=p.name;item.qty=p.qty;item.meters=p.meters;item.params=p.params}});
 editing=null;by('savePrint').textContent='Сохранить принт';store(libraryKey,prints);persistOrder();['cash','bank'].forEach(id=>by(id).addEventListener('click',()=>calc()));
renderLibrary();renderOrder();calc();
 by('choosePrint').value=p.id;
};
by('newPrint').onclick=()=>{editing=null;by('printName').value='';by('savePrint').textContent='Сохранить принт';by('printName').focus()};
by('addSaved').onclick=()=>{const p=prints.find(x=>x.id===by('choosePrint').value);if(p)addPrint(p);else alert('Сначала выбери сохранённый принт.')};
by('addManual').onclick=()=>{
 const qty=Math.floor(val('pieces')),meters=val('meters');
 if(!qty||!meters)return alert('Укажи количество и метраж для ручной позиции.');
 const raw=prompt('Название позиции', 'DTF-печать');
 if(raw===null)return;
 addPrint({name:raw.trim()||'DTF-печать',qty,meters,params:null});
};
by('clearOrder').onclick=()=>{if(!orderItems.length)return;if(!confirm('Очистить текущий состав заказа?'))return;orderItems=[];persistOrder();renderOrder();calc()};
function rows(){
 const rate=val('price'),pct=val('pct'),transfer=by('transfer').checked,trPrice=val('transferPrice'),trCost=val('transferCost');
 const bank=payment==='bank',bankPct=val('bankPct'),valid=!bank||bankPct<100;
 return orderItems.map(item=>{
  const qty=Math.max(0,Math.floor(Number(item.qty)||0)),meters=Math.max(0,Number(item.meters)||0);
  const base=meters*rate,partner=base*pct/100,transferFee=transfer?qty*trPrice:0;
  const net=base+partner+transferFee,total=valid?(bank?net/(1-bankPct/100):net):0;
  return {id:item.id,name:item.name,qty,meters,base,partner,transferFee,total,unit:qty?total/qty:0,
   production:meters*val('cost')+(transfer?qty*trCost:0),bankCost:valid?total-net:0,params:item.params||null};
 });
}
function totals(){
 const rr=rows(),presented=groupedRows(rr);
 const t=rr.reduce((acc,r)=>{acc.total+=r.total;acc.meters+=r.meters;acc.partner+=r.partner;acc.production+=r.production;acc.mine+=r.base+r.transferFee-r.production;acc.bankCost+=r.bankCost;return acc},{total:0,meters:0,partner:0,production:0,mine:0,bankCost:0});
 t.qty=presented.reduce((sum,r)=>sum+r.qty,0);
 return {rows:presented,rawRows:rr,...t,margin:t.partner+t.mine};
}
function renderOrder(){
 const target=by('orderPrintList');target.replaceChildren();
 by('orderEmpty').classList.toggle('hide',orderItems.length>0);
 for(const item of orderItems){
  const row=document.createElement('div');row.className='orderPrint';
  const head=document.createElement('div');head.className='orderPrintHead';
  const check=document.createElement('input');check.type='checkbox';check.className='orderCheck';check.checked=selectedItems.has(item.id);check.setAttribute('aria-label','Выбрать '+item.name);
  check.onchange=()=>{if(check.checked)selectedItems.add(item.id);else selectedItems.delete(item.id)};
  const label=document.createElement('strong');label.className='orderPrintLabel';label.textContent=item.name;
  const remove=document.createElement('button');remove.type='button';remove.textContent='Убрать';remove.onclick=()=>{orderItems=orderItems.filter(x=>x.id!==item.id);persistOrder();renderOrder();calc()};
  head.append(check,label,remove);
  const detail=document.createElement('div');detail.className='small';detail.textContent=fmt(item.qty)+' шт. · '+fmt(item.meters)+' м';
  const rr=rows().find(x=>x.id===item.id);
  const moneyline=document.createElement('div');moneyline.className='orderPrice';
  moneyline.textContent=money(rr?.unit)+' / шт. · Всего '+money(rr?.total);
  row.append(head,detail);
  if(item.groupId){const tag=document.createElement('div');tag.className='orderGroupTag';tag.textContent='В составе изделия: '+(item.groupName||'Без названия');row.append(tag)}
  row.append(moneyline);target.append(row);
 }
 const groups=groupedRows(rows()).filter(x=>x.groupId);
 for(const group of groups){
  const box=document.createElement('div');box.className='orderGroupSummary';
  const title=document.createElement('b');title.textContent=group.name;
  const detail=document.createElement('div');detail.className='small';
  detail.textContent=group.components.length+' принта · '+fmt(group.qty)+' изделий · '+money(group.unit)+'/шт. · '+money(group.total)+' всего';
  box.append(title,detail);target.prepend(box);
 }
}
calc=function(){
 const t=totals(),bank=payment==='bank',valid=!bank||val('bankPct')<100;
 by('transferFields').classList.toggle('hide',!by('transfer').checked);
 by('bankFields').classList.toggle('hide',!bank);by('bankRow').classList.toggle('hide',!bank);
 by('error').classList.toggle('hide',valid);
 by('cash').classList.toggle('active',!bank);by('bank').classList.toggle('active',bank);
 const display=x=>valid?money(x):'—';
 by('total').textContent=display(t.total);
 by('unit').textContent=t.rows.length===1&&valid?money(t.rows[0].unit):t.rows.length>1?'По каждой позиции ниже':'—';
 by('partner').textContent=display(t.partner);by('mine').textContent=display(t.mine);
 by('partnerRevenue').textContent=valid&&t.total?percent(t.partner/t.total*100)+' от выручки':'—';
 by('mineRevenue').textContent=valid&&t.total?percent(t.mine/t.total*100)+' от выручки':'—';
 by('partnerMargin').textContent=valid&&t.margin>0?percent(t.partner/t.margin*100)+' от маржи':'—';
 by('mineMargin').textContent=valid&&t.margin>0?percent(t.mine/t.margin*100)+' от маржи':'—';
 by('production').textContent=money(t.production);by('bankExpense').textContent=display(t.bankCost);
 by('bar').style.display=valid&&t.margin>0&&t.mine>=0?'flex':'none';
 by('partnerBar').style.width=Math.max(0,Math.min(100,t.margin?t.partner/t.margin*100:0))+'%';
 copyText='DTF расчёт\nИтого: '+display(t.total)+'\nПартнёру: '+display(t.partner)+'\nТебе: '+display(t.mine);
 try{const settings={payment};ids.forEach(id=>settings[id]=by(id).type==='checkbox'?by(id).checked:by(id).value);localStorage.setItem('dtf-settings',JSON.stringify(settings))}catch(e){}
 renderOrder();
 updateClientQuote();
};
updateClientQuote=function(){
 const t=totals(),valid=orderItems.length>0&&(payment!=='bank'||val('bankPct')<100);
 const list=by('clientItemRows');list.replaceChildren();
 for(const item of t.rows){
  const row=document.createElement('div');row.className='quoteProductRow';
  const name=document.createElement('div');name.className='quoteProductName';name.textContent=item.name;
  const meta=document.createElement('div');meta.className='quoteProductMeta';
  meta.textContent=fmt(item.qty)+' шт. · '+fmt(item.meters)+' м';
  if(item.components.length>1)meta.textContent+=' · '+item.components.map(x=>x.name).join(' + ');
  const unit=document.createElement('div');unit.className='quoteProductUnit';unit.textContent=valid?money(item.unit)+'/шт.':'—';
  const total=document.createElement('strong');total.className='quoteProductTotal';total.textContent=valid?money(item.total):'—';
  const left=document.createElement('div');left.append(name,meta);
  row.append(left,unit,total);list.append(row);
 }
 by('clientTotal').textContent=valid?money(t.total):'—';
 by('clientUnit').textContent='Позиций: '+t.rows.length+' · Изделий: '+fmt(t.qty)+' шт.';
 const lines=['Ракель Принт-КМВ','РАСЧЁТ СТОИМОСТИ DTF'];
 t.rows.forEach((item,i)=>{lines.push((i+1)+'. '+item.name+' — '+fmt(item.qty)+' шт. × '+money(item.unit)+' = '+money(item.total));if(item.components.length>1)lines.push('   Принты: '+item.components.map(x=>x.name).join(' + '))});
 lines.push('','ВСЕГО К ОПЛАТЕ: '+(valid?money(t.total):'—'));
 clientQuoteText=lines.join('\n');
 quoteData=valid?{text:clientQuoteText,amount:t.total,meters:t.meters,qty:t.qty,items:t.rows.map(x=>({name:x.name,qty:x.qty,meters:x.meters,unit:x.unit,total:x.total,params:x.params||null,components:x.components})),orderItems:orderItems.map(x=>({...x})),createdAt:new Date().toISOString()}:null;
};
function billEntryItems(entry){
 if(Array.isArray(entry.items)&&entry.items.length)return entry.items.map(x=>({...x,qty:Number(x.qty)||0,total:Number(x.total)||0,unit:Number(x.unit)||0,meters:Number(x.meters)||0}));
 const old=pdfFields(entry);return [{name:'DTF-печать',qty:old.qty,meters:old.meters,total:old.total,unit:old.qty?old.total/old.qty:0}];
}
makeInvoicePdf=async function(entry){
 const items=billEntryItems(entry),perPage=8,pages=Math.max(1,Math.ceil(items.length/perPage)),images=[];
 const logo=await invoiceLogoPromise;
 const moneyPdf=x=>Number(x).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})+' ₽';
 for(let page=0;page<pages;page++){
  const c=document.createElement('canvas');c.width=1240;c.height=1754;
  const g=c.getContext('2d',{alpha:false});if(!g)throw Error('Canvas недоступен');
  const W=1240,H=1754,left=90,right=1150;
  const txt=(value,x,y,size=26,bold=400,color='#21232a',align='left')=>{g.fillStyle=color;g.textAlign=align;g.font=bold+' '+size+'px Arial, sans-serif';g.fillText(String(value),x,y)};
  const rule=y=>{g.strokeStyle='#e3e3e8';g.lineWidth=2;g.beginPath();g.moveTo(left,y);g.lineTo(right,y);g.stroke()};
  const fit=(str,maxPx,size=30)=>{let s=String(str);g.font='600 '+size+'px Arial';while(s.length>4&&g.measureText(s).width>maxPx)s=s.slice(0,-2);return s===str?s:s+'…'};
  g.fillStyle='white';g.fillRect(0,0,W,H);
  if(logo)g.drawImage(logo,right-455,75,455,67);
  txt('Расчёт стоимости',left,209,55,700,'#17181b');
  txt('DTF-печать · '+new Date(entry.createdAt||Date.now()).toLocaleDateString('ru-RU'),left,263,25,400,'#747781');
  rule(303);
  if(page===0){
   txt('Количество изделий',left,365,27,400,'#61646e');txt(fmt(entry.qty)+' шт.',right,365,28,650,'#23252d','right');
   txt('Общий метраж',left,420,27,400,'#61646e');txt(fmt(entry.meters)+' м',right,420,28,650,'#23252d','right');
  }else txt('Продолжение расчёта · страница '+(page+1),left,405,26,400,'#666977');
  rule(463);
  txt('НАИМЕНОВАНИЕ И КОЛИЧЕСТВО',left,520,20,650,'#666b76');
  txt('ЦЕНА / ШТ.',855,520,19,650,'#666b76','right');
  txt('СУММА',right,520,19,650,'#666b76','right');rule(538);
  const slice=items.slice(page*perPage,(page+1)*perPage);
  slice.forEach((item,i)=>{
   const y=600+i*103;
   txt(fit(item.name,555,30),left,y,30,650,'#22242a');
   const itemDetails=(Array.isArray(item.components)&&item.components.length>1)?item.components.map(x=>x.name).join(' + '):fmt(item.meters)+' м';
   txt(fit(fmt(item.qty)+' шт. · '+itemDetails,550,22),left,y+35,22,400,'#737580');
   txt(moneyPdf(item.unit),855,y+12,26,500,'#30323a','right');
   txt(moneyPdf(item.total),right,y+12,27,650,'#22242a','right');
   rule(y+63);
  });
  if(page===pages-1){
   const yy=1442;
   g.fillStyle='#f4f4f6';g.beginPath();g.roundRect(left,yy,right-left,142,18);g.fill();
   txt('Всего к оплате',left+28,yy+87,37,700,'#23252a');
   txt(moneyPdf(entry.amount),right-28,yy+91,49,700,'#23252a','right');
  }
  rule(1669);txt('Ракель Принт-КМВ · Предварительный расчёт',left,1712,21,400,'#83868f');
  txt((page+1)+' / '+pages,right,1712,20,400,'#83868f','right');
  const uri=c.toDataURL('image/jpeg',.91).split(',')[1],raw=atob(uri),jpg=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)jpg[i]=raw.charCodeAt(i);
  images.push(jpg);
 }
 const enc=new TextEncoder(),chunks=[],offsets=[0];let pos=0;
 const put=d=>{const b=typeof d==='string'?enc.encode(d):d;chunks.push(b);pos+=b.length};
 const obj=(n,head,stream)=>{offsets[n]=pos;put(n+' 0 obj\n'+head);if(stream){put('\nstream\n');put(stream);put('\nendstream')}put('\nendobj\n')};
 put('%PDF-1.4\n');obj(1,'<</Type /Catalog /Pages 2 0 R>>');
 const kids=images.map((_,i)=>(3+i*3)+' 0 R').join(' ');
 obj(2,'<</Type /Pages /Count '+images.length+' /Kids ['+kids+']>>');
 images.forEach((jpg,i)=>{
  const pg=3+i*3,im=pg+1,ct=pg+2,command='q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ\n';
  obj(pg,'<</Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources <</XObject <</Im0 '+im+' 0 R>>>> /Contents '+ct+' 0 R>>');
  obj(im,'<</Type /XObject /Subtype /Image /Width 1240 /Height 1754 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpg.length+'>>',jpg);
  obj(ct,'<</Length '+enc.encode(command).length+'>>',enc.encode(command));
 });
 const xref=pos,max=2+images.length*3;put('xref\n0 '+(max+1)+'\n0000000000 65535 f \n');
 for(let i=1;i<=max;i++)put(String(offsets[i]).padStart(10,'0')+' 00000 n \n');
 put('trailer\n<</Size '+(max+1)+' /Root 1 0 R>>\nstartxref\n'+xref+'\n%%EOF');
 return new Blob(chunks,{type:'application/pdf'});
};
renderHistory=function(){
 const target=by('historyItems');target.replaceChildren();by('historyEmpty').classList.toggle('hide',quoteHistory.length>0);
 for(const entry of quoteHistory){
  const card=document.createElement('div');card.className='historyEntry';
  const h=document.createElement('div');h.className='historyHead';
  const amt=document.createElement('b');amt.className='historyAmount';amt.textContent=money(entry.amount);
  const date=document.createElement('span');date.className='small';date.textContent=new Date(entry.createdAt).toLocaleString('ru-RU');
  h.append(amt,date);
  const info=document.createElement('div');info.className='historyDetails';
  info.textContent=Array.isArray(entry.items)?entry.items.length+' позиций · '+fmt(entry.qty)+' шт.':fmt(entry.qty)+' шт. · '+fmt(entry.meters)+' м';
  const actions=document.createElement('div');actions.className='historyActions';
  const action=(title,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=title;b.onclick=fn;actions.append(b)};
  action('Открыть',()=>{
   if(entry.settings){ids.forEach(id=>{if(entry.settings[id]!==undefined){if(by(id).type==='checkbox')by(id).checked=!!entry.settings[id];else by(id).value=entry.settings[id]}});payment=entry.settings.payment==='bank'?'bank':'cash'}
   if(Array.isArray(entry.orderItems)&&entry.orderItems.length)orderItems=entry.orderItems.map(x=>({...x,id:newid(),sourceId:null}));
   else if(Array.isArray(entry.items)&&entry.items.length)orderItems=entry.items.flatMap(x=>Array.isArray(x.components)&&x.components.length>1?x.components.map(c=>({id:newid(),sourceId:null,name:c.name,meters:c.meters,qty:c.qty,groupId:x.name+'-'+entry.id,groupName:x.name,params:null})): [{id:newid(),sourceId:null,name:x.name,meters:x.meters,qty:x.qty,params:x.params||null}]);
   else orderItems=[{id:newid(),sourceId:null,name:'DTF-печать',meters:entry.meters,qty:entry.qty,params:null}];
   selectedItems.clear();persistOrder();calc();tab('price');by('clientTotal').scrollIntoView({behavior:'smooth',block:'center'});
  });
  action('PDF',()=>sendPdf(entry));action('Скачать',()=>downloadPdf(entry));
  action('Удалить',()=>{if(confirm('Удалить расчёт из истории?')){quoteHistory=quoteHistory.filter(x=>x.id!==entry.id);store(historyKey,quoteHistory);renderHistory()}});
  card.append(h,info,actions);target.append(card);
 }
};
by('useLength').onclick=()=>{
 if(lastLength===null)return;
 by('meters').value=Number(lastLength.toFixed(3));by('pieces').value=Math.floor(val('printQty'));
 addPrint({name:by('printName').value.trim()||'Принт '+(orderItems.length+1),qty:Math.floor(val('printQty')),meters:lastLength,params:parameters()});
 tab('price');
};
['price','cost','meters','pieces','pct','transfer','transferPrice','transferCost','bankPct'].forEach(id=>{
 by(id)?.addEventListener('input',()=>{calc()});
});
renderLibrary();renderOrder();calc();
})();
