/* Products and multi-print DTF orders. Local-first and offline-ready. */
(function(){
'use strict';
const by=id=>document.getElementById(id);
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key)||'null')??fallback}catch(e){return fallback}};
const store=(key,v)=>{try{localStorage.setItem(key,JSON.stringify(v));return true}catch(e){alert('Не удалось сохранить данные на этом устройстве');return false}};
const key='dtf-products-v1',selectionKey='dtf-selected-products-v1';
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const num=v=>Math.max(0,Number(v)||0),val=id=>num(by(id)?.value),qty=v=>Math.max(0,Math.floor(num(v)));
const fmt=v=>num(v).toLocaleString('ru-RU',{maximumFractionDigits:3});
const cash=v=>rub(num(v));
const attr=(id,text)=>{by(id).textContent=text};
let products=read(key,null);
if(!Array.isArray(products)){
 const prior=read('dtf-print-library-v1',[]);
 products=Array.isArray(prior)?prior.filter(x=>x?.params&&x?.name).map(x=>({
  id:uid(),name:x.name,qty:qty(x.qty)||1,
  prints:[{id:uid(),name:x.name,params:x.params,copies:1}]
 })):[];
 store(key,products);
}
products=products.filter(p=>p&&p.id&&Array.isArray(p.prints));
let selected=read(selectionKey,[]);
if(!Array.isArray(selected))selected=[];
selected=selected.filter(id=>products.some(p=>p.id===id));
let activeProductId=null,editPrintId=null;
let manualMeters=by('meters').value,manualPieces=by('pieces').value,wasProductMode=false;
const button=(text,action,cl)=>{const b=document.createElement('button');b.type='button';b.textContent=text;if(cl)b.className=cl;b.onclick=action;return b};
const div=(cls,text)=>{const d=document.createElement('div');if(cls)d.className=cls;if(text!==undefined)d.textContent=text;return d};
const allParams=()=>{const p={};lengthIds.forEach(id=>p[id]=by(id).type==='checkbox'?by(id).checked:by(id).value);return p};
function lengthOf(params,quantity){
 const p=id=>num(params?.[id]);
 const w=params?.rotate?p('printH'):p('printW'),h=params?.rotate?p('printW'):p('printH');
 const available=p('filmW')-2*p('edge'),gap=p('gap');
 const cols=w>0?Math.floor((available+gap)/(w+gap)):0;
 if(w<=0||h<=0||available<=0||cols<1||quantity<=0)return null;
 const rows=Math.ceil(quantity/cols),raw=(rows*h+(rows-1)*gap)/100;
 return Number((raw*(1+p('reserve')/100)).toFixed(3));
}
function productPrints(product){
 return product.prints.map(pr=>{
  const count=qty(product.qty)*Math.max(1,qty(pr.copies));
  return {...pr,count,meters:lengthOf(pr.params,count)};
 });
}
function metersOf(product){
 const parts=productPrints(product);
 return parts.every(p=>p.meters!==null)&&parts.length?Number(parts.reduce((v,p)=>v+p.meters,0).toFixed(3)):null;
}
function persist(){store(key,products);store(selectionKey,selected)}
function startEditor(productId,printId=null){
 const product=products.find(x=>x.id===productId);if(!product)return;
 const existing=product.prints.find(x=>x.id===printId);
 activeProductId=product.id;editPrintId=existing?.id||null;
 by('printEditor').classList.remove('hide');by('printPreview').classList.remove('hide');
 by('printEditorTitle').textContent=(existing?'Изменить':'Добавить')+' принт · '+product.name;
 by('printName').value=existing?.name||'';
 by('printCopies').value=existing?.copies||1;
 if(existing?.params){for(const id of lengthIds){if(existing.params[id]!==undefined){
  if(by(id).type==='checkbox')by(id).checked=!!existing.params[id];else by(id).value=existing.params[id];
 }}}
 syncPrintQty();by('savePrint').textContent=existing?'Сохранить изменения':'Сохранить принт';
 by('printEditor').scrollIntoView({behavior:'smooth',block:'start'});
}
function closeEditor(){
 activeProductId=null;editPrintId=null;
 by('printEditor').classList.add('hide');by('printPreview').classList.add('hide');
 by('printName').value='';by('printCopies').value='1';
}
function syncPrintQty(){
 const product=products.find(x=>x.id===activeProductId);
 if(!product)return;
 by('printQty').value=qty(product.qty)*Math.max(1,qty(by('printCopies').value));
 by('printQty').readOnly=true;by('printQty').title='Количество принтов = количество изделий × принтов на изделие';
 calcLength();
}
by('createProduct').onclick=()=>{
 const name=by('newProductName').value.trim();
 if(!name)return alert('Укажи название изделия.');
 const item={id:uid(),name,qty:1,prints:[]};
 products.unshift(item);by('newProductName').value='';
 persist();renderProducts();renderSelection();
 startEditor(item.id);
};
by('newProductName').addEventListener('keydown',e=>{if(e.key==='Enter')by('createProduct').click()});
by('printCopies').addEventListener('input',syncPrintQty);
by('cancelPrint').onclick=closeEditor;by('cancelPrintBottom').onclick=closeEditor;
by('savePrint').onclick=()=>{
 const product=products.find(p=>p.id===activeProductId);
 if(!product)return alert('Сначала создай изделие.');
 const name=by('printName').value.trim(),copies=qty(by('printCopies').value);
 if(!name)return alert('Укажи название принта.');
 if(!copies)return alert('Количество принтов на изделии должно быть не меньше одного.');
 syncPrintQty();
 if(lastLength===null||!(lastLength>0))return alert('Принт не помещается на плёнку или не задано количество.');
 const next={id:editPrintId||uid(),name,copies,params:allParams()};
 const index=product.prints.findIndex(pr=>pr.id===next.id);
 if(index>=0)product.prints[index]=next;else product.prints.push(next);
 persist();closeEditor();renderProducts();renderSelection();calc();
};
function setQuantity(productId,value){
 const product=products.find(x=>x.id===productId);if(!product)return;
 product.qty=qty(value);
 if(activeProductId===productId)syncPrintQty();
 persist();renderSelection();calc();
}
function renderProducts(){
 const root=by('productLibrary');root.replaceChildren();
 by('productLibraryEmpty').classList.toggle('hide',products.length>0);
 for(const p of products){
  const card=div('productCard'),head=div('productCardHead');
  const title=div('',p.name);title.style.fontWeight='700';
  head.append(title);
  const actions=div('productCardActions');
  actions.append(button('Добавить принт',()=>startEditor(p.id)));
  actions.append(button('Копировать',()=>{
   const copy=JSON.parse(JSON.stringify(p));
   copy.id=uid();copy.name=p.name+' (копия)';copy.prints=copy.prints.map(x=>({...x,id:uid()}));
   products.unshift(copy);persist();renderProducts();renderSelection();
  }));
  actions.append(button('Переименовать',()=>{
   const name=prompt('Новое название изделия',p.name);
   if(name===null)return;
   if(!name.trim())return alert('Название не может быть пустым.');
   p.name=name.trim();persist();renderProducts();renderSelection();calc();
  }));
  actions.append(button('Удалить',()=>{
   if(!confirm('Удалить изделие «'+p.name+'» и все принты внутри него?'))return;
   if(activeProductId===p.id)closeEditor();
   products=products.filter(x=>x.id!==p.id);
   selected=selected.filter(x=>x!==p.id);
   persist();renderProducts();renderSelection();calc();
  },'danger'));
  const line=div('productQtyLine'),label=document.createElement('label');
  label.textContent='Количество изделий, шт.';
  const input=document.createElement('input');input.type='number';input.min='0';input.step='1';input.value=p.qty;input.setAttribute('aria-label','Количество для '+p.name);
  input.oninput=()=>setQuantity(p.id,input.value);
  input.onchange=()=>renderProducts();
  line.append(label,input);
  const parts=productPrints(p),total=metersOf(p);
  const stat=div('productStats',parts.length+' принтов · '+(total===null?'Нужен расчёт':fmt(total)+' м плёнки'));
  card.append(head,line,stat,actions);
  if(!parts.length)card.append(div('small','Добавь первый принт — его расчёт будет привязан к количеству изделий.'));
  for(const pr of parts){
   const chip=div('printChip'),info=div('printChipText');
   info.append(div('',pr.name),div('',pr.copies+' на изделие · '+fmt(pr.count)+' шт. · '+(pr.meters===null?'Ошибка раскладки':fmt(pr.meters)+' м')));
   info.firstChild.style.fontWeight='650';
   const controls=div('printChipActions');
   controls.append(button('Изменить',()=>startEditor(p.id,pr.id)));
   controls.append(button('Удалить',()=>{
    if(!confirm('Удалить принт «'+pr.name+'»?'))return;
    if(activeProductId===p.id&&editPrintId===pr.id)closeEditor();
    p.prints=p.prints.filter(x=>x.id!==pr.id);
    persist();renderProducts();renderSelection();calc();
   },'danger'));
   chip.append(info,controls);card.append(chip);
  }
  root.append(card);
 }
}
function renderSelection(){
 const root=by('productSelection');root.replaceChildren();
 by('productsSelectionEmpty').classList.toggle('hide',products.length>0);
 for(const p of products){
  const label=document.createElement('label');label.className='productSelectCard';
  const check=document.createElement('input');check.type='checkbox';check.checked=selected.includes(p.id);
  const info=div('productSelectInfo'),title=document.createElement('b');title.textContent=p.name;
  const total=metersOf(p),sub=div('',fmt(p.qty)+' шт. · '+p.prints.length+' принт(ов) · '+(total===null?'не рассчитан':fmt(total)+' м'));
  sub.style.fontSize='12px';sub.style.color='#b9b3ca';
  const details=div('small',p.prints.map(x=>x.name).join(' + ')||'Принтов пока нет');
  info.append(title,sub,details);label.append(check,info);
  check.onchange=()=>{
   if(check.checked){
    if(!p.prints.length||p.qty<1||total===null){check.checked=false;return alert('В изделии должны быть рассчитанные принты и количество изделий.')}
    if(!selected.includes(p.id))selected.push(p.id);
   }else selected=selected.filter(id=>id!==p.id);
   persist();calc();renderSelection();
  };
  root.append(label);
 }
}
function activeProducts(){return selected.map(id=>products.find(p=>p.id===id)).filter(Boolean)}
function calculate(){
 const bank=payment==='bank',pct=val('pct'),rate=val('price'),cost=val('cost'),bankPct=val('bankPct');
 const transfer=by('transfer').checked,trPrice=val('transferPrice'),trCost=val('transferCost');
 const factor=bank?(bankPct>=100?0:1/(1-bankPct/100)):1;
 const chosen=activeProducts();
 let manual=chosen.length===0;
 if(manual){
  const m=val('meters'),q=qty(val('pieces'));
  if(m>0&&q>0)chosen.push({id:'manual',name:'DTF-печать',qty:q,prints:[{id:'manual-print',name:'DTF-принт',copies:1,meters:m,manual:true}]});
 }
 const result=[],totals={total:0,qty:0,meters:0,mine:0,partner:0,production:0,bankCost:0};
 for(const p of chosen){
  const q=qty(p.qty);
  if(!q||!p.prints.length)continue;
  const prints=[];let netPrints=0,basePrints=0,partnerTotal=0,productionPrints=0,meters=0;
  for(const pr of p.prints){
   const met=pr.manual?num(pr.meters):lengthOf(pr.params,q*Math.max(1,qty(pr.copies)));
   if(met===null)continue;
   const base=met*rate,partner=base*pct/100;
   const net=base+partner,customer=net*factor;
   prints.push({name:pr.name,copies:pr.copies||1,meters:met,qty:q,unit:q?customer/q:0,total:customer});
   netPrints+=net;basePrints+=base;partnerTotal+=partner;productionPrints+=met*cost;meters+=met;
  }
  if(!prints.length)continue;
  const trNet=transfer?q*trPrice:0,trCustomer=trNet*factor;
  const costTotal=productionPrints+(transfer?q*trCost:0);
  const netTotal=netPrints+trNet,total=(netTotal)*factor;
  const mine=basePrints+trNet-costTotal;
  result.push({id:p.id,name:p.name,qty:q,meters,prints,transfer:trCustomer,transferUnit:q?trCustomer/q:0,total,unit:total/q,
   partner:partnerTotal,mine,production:costTotal,bankCost:total-netTotal,base:basePrints});
  totals.total+=total;totals.qty+=q;totals.meters+=meters;totals.mine+=mine;
  totals.partner+=partnerTotal;totals.production+=costTotal;totals.bankCost+=total-netTotal;
 }
 return {rows:result,totals,valid:!bank||bankPct<100,manual};
}
function syncFields(data){
 const active=activeProducts().length>0,m=by('meters'),q=by('pieces');
 if(active&&!wasProductMode){manualMeters=m.value;manualPieces=q.value}
 if(!active&&wasProductMode){m.value=manualMeters;q.value=manualPieces}
 m.readOnly=active;q.readOnly=active;
 m.style.opacity=active?'.72':'1';q.style.opacity=active?'.72':'1';
 m.title=active?'Метраж рассчитан автоматически по выбранным изделиям':'Ручной метраж';
 q.title=active?'Сумма количеств выбранных изделий':'Количество вручную';
 if(active){m.value=Number(data.totals.meters.toFixed(3));q.value=data.totals.qty}
 wasProductMode=active;
 attr('selectedProductsCount',String(data.rows.length));
 attr('selectedPrintCount',String(data.rows.reduce((a,p)=>a+p.prints.length,0)));
}
calc=function(){
 let t=calculate();const previousMode=wasProductMode;
 syncFields(t);
 if(previousMode&&!wasProductMode)t=calculate();
 const s=t.totals,bank=payment==='bank',valid=t.valid;
 by('transferFields').classList.toggle('hide',!by('transfer').checked);
 by('bankFields').classList.toggle('hide',!bank);by('bankRow').classList.toggle('hide',!bank);
 by('error').classList.toggle('hide',valid);
 by('cash').classList.toggle('active',!bank);by('bank').classList.toggle('active',bank);
 const money=x=>valid?cash(x):'—';
 attr('total',money(s.total));
 attr('unit',t.rows.length===1&&valid?cash(t.rows[0].unit):t.rows.length>1?'По каждому изделию ниже':'—');
 attr('partner',money(s.partner));attr('mine',money(s.mine));
 attr('partnerRevenue',valid&&s.total?percent(s.partner/s.total*100)+' от выручки':'—');
 attr('mineRevenue',valid&&s.total?percent(s.mine/s.total*100)+' от выручки':'—');
 const margin=s.partner+s.mine;
 attr('partnerMargin',valid&&margin>0?percent(s.partner/margin*100)+' от маржи':'—');
 attr('mineMargin',valid&&margin>0?percent(s.mine/margin*100)+' от маржи':'—');
 attr('production',cash(s.production));attr('bankExpense',money(s.bankCost));
 by('bar').style.display=valid&&margin>0&&s.mine>=0?'flex':'none';
 by('partnerBar').style.width=Math.max(0,Math.min(100,margin?s.partner/margin*100:0))+'%';
 copyText=['DTF расчёт','Итого клиенту: '+money(s.total),'Партнёру: '+money(s.partner),'Твоя прибыль: '+money(s.mine)].join('\n');
 try{const settings={payment};ids.forEach(id=>settings[id]=by(id).type==='checkbox'?by(id).checked:by(id).value);localStorage.setItem('dtf-settings',JSON.stringify(settings))}catch(e){}
 updateClientQuote();
};
updateClientQuote=function(){
 const data=calculate(),items=data.rows,valid=data.valid&&items.length>0;
 const root=by('clientItemRows');root.replaceChildren();
 const makeRow=(name,meta,unit,total,cls)=>{
  const row=div('quoteProductRow '+cls),left=div('');
  left.append(div('quoteProductName',name),div('quoteProductMeta',meta));
  const each=div('quoteProductUnit',cash(unit)+'/шт.'),sum=div('quoteProductTotal',cash(total));
  row.append(left,each,sum);root.append(row);
 };
 for(const p of items){
  makeRow(p.name,fmt(p.qty)+' изделий · '+fmt(p.meters)+' м',p.unit,p.total,'isProduct');
  for(const pr of p.prints){
   makeRow('↳ '+pr.name,fmt(pr.copies)+' на изделие · '+fmt(pr.meters)+' м',pr.unit,pr.total,'isPrint');
  }
  if(p.transfer>0)makeRow('↳ Перенос принтов','На готовое изделие — один раз',p.transferUnit,p.transfer,'isPrint');
 }
 attr('clientQty',fmt(data.totals.qty)+' шт.');
 attr('clientMeters',fmt(data.totals.meters)+' м');
 attr('clientTotal',valid?cash(data.totals.total):'—');
 attr('clientUnit','Изделий: '+fmt(data.totals.qty)+' шт. · Позиций: '+items.length);
 const lines=['Ракель Принт-КМВ','РАСЧЁТ СТОИМОСТИ DTF'];
 for(const [index,p] of items.entries()){
  lines.push((index+1)+'. '+p.name+' — '+fmt(p.qty)+' шт. × '+cash(p.unit)+' = '+cash(p.total));
  for(const pr of p.prints)lines.push('    '+pr.name+': '+cash(pr.unit)+'/шт. · '+cash(pr.total));
  if(p.transfer>0)lines.push('    Перенос: '+cash(p.transferUnit)+'/шт. · '+cash(p.transfer));
 }
 lines.push('','ВСЕГО К ОПЛАТЕ: '+(valid?cash(data.totals.total):'—'));
 clientQuoteText=lines.join('\n');
 quoteData=valid?{
  text:clientQuoteText,amount:data.totals.total,meters:data.totals.meters,qty:data.totals.qty,
  items:items.map(p=>({name:p.name,qty:p.qty,meters:p.meters,unit:p.unit,total:p.total,
   prints:p.prints.map(x=>({...x})),transfer:p.transfer,transferUnit:p.transferUnit})),
  productSnapshots:activeProducts().length?JSON.parse(JSON.stringify(activeProducts())):[],
  createdAt:new Date().toISOString()
 }:null;
};
const invoiceLogoPromise=Promise.resolve().then(()=>new Promise(resolve=>{
 const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>resolve(null);img.src='./invoice-logo.svg';
}));
function pdfLines(entry){
 const items=Array.isArray(entry.items)&&entry.items.length?entry.items:[{name:'DTF-печать',qty:entry.qty||0,meters:entry.meters||0,total:entry.amount||0,unit:entry.qty?entry.amount/entry.qty:0}];
 const out=[];
 for(const p of items){
  out.push({kind:'product',name:p.name,qty:num(p.qty),meters:num(p.meters),unit:num(p.unit),total:num(p.total)});
  for(const pr of p.prints||[])out.push({kind:'print',name:pr.name,qty:p.qty,meters:pr.meters,unit:pr.unit,total:pr.total,copies:pr.copies});
  if(p.transfer>0)out.push({kind:'print',name:'Перенос принтов',qty:p.qty,meters:0,unit:p.transferUnit,total:p.transfer});
 }
 return out;
}
makeInvoicePdf=async function(entry){
 const list=pdfLines(entry),perPage=9,pages=Math.max(1,Math.ceil(list.length/perPage)),images=[];
 const logo=await invoiceLogoPromise;
 const moneyPdf=x=>num(x).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})+' ₽';
 for(let page=0;page<pages;page++){
  const c=document.createElement('canvas');c.width=1240;c.height=1754;
  const g=c.getContext('2d',{alpha:false});if(!g)throw Error('Не удалось создать изображение PDF');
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
  txt('ИЗДЕЛИЕ / ПРИНТ',left,520,20,650,'#666b76');
  txt('ЦЕНА / ШТ.',855,520,19,650,'#666b76','right');
  txt('СУММА',right,520,19,650,'#666b76','right');rule(538);
  list.slice(page*perPage,(page+1)*perPage).forEach((item,i)=>{
   const y=599+i*92,isPrint=item.kind==='print';
   txt(fit((isPrint?'↳  ':'')+item.name,550,isPrint?24:29),left+(isPrint?15:0),y,isPrint?24:29,isPrint?450:700,isPrint?'#5f636d':'#22242a');
   const description=isPrint?(item.meters?fmt(item.meters)+' м · ':'')+(item.copies>1?item.copies+' на изделие':'Цена одного изделия'):fmt(item.qty)+' шт. · '+fmt(item.meters)+' м';
   txt(fit(description,530,20),left+(isPrint?15:0),y+32,20,400,'#83868f');
   txt(moneyPdf(item.unit),855,y+11,isPrint?23:26,500,'#30323a','right');
   txt(moneyPdf(item.total),right,y+11,isPrint?23:27,isPrint?450:700,'#22242a','right');
   rule(y+62);
  });
  if(page===pages-1){
   const yy=1448;g.fillStyle='#f4f4f6';g.beginPath();g.roundRect(left,yy,right-left,140,18);g.fill();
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
 const root=by('historyItems');root.replaceChildren();
 by('historyEmpty').classList.toggle('hide',quoteHistory.length>0);
 for(const entry of quoteHistory){
  const card=div('historyEntry'),head=div('historyHead');
  head.append(div('historyAmount',cash(entry.amount)),div('small',new Date(entry.createdAt).toLocaleString('ru-RU')));
  const info=div('historyDetails',Array.isArray(entry.items)?entry.items.length+' изделий · '+fmt(entry.qty)+' шт.':fmt(entry.qty)+' шт. · '+fmt(entry.meters)+' м');
  const actions=div('historyActions');
  actions.append(button('Открыть',()=>{
   if(entry.settings){ids.forEach(id=>{if(entry.settings[id]!==undefined){
    if(by(id).type==='checkbox')by(id).checked=!!entry.settings[id];else by(id).value=entry.settings[id]
   }});payment=entry.settings.payment==='bank'?'bank':'cash'}
   let restored=[];
   if(Array.isArray(entry.productSnapshots)&&entry.productSnapshots.length){
    restored=JSON.parse(JSON.stringify(entry.productSnapshots)).map(p=>({...p,id:uid(),name:p.name+' (из истории)',prints:p.prints.map(pr=>({...pr,id:uid()}))}));
   }else if(Array.isArray(entry.items)&&entry.items.length){
    restored=entry.items.map(p=>({id:uid(),name:p.name,qty:qty(p.qty),prints:(p.prints||[]).filter(pr=>pr.params).map(pr=>({id:uid(),name:pr.name,copies:pr.copies||1,params:pr.params}))}));
   }
   if(restored.length){
    products.unshift(...restored);selected=restored.map(x=>x.id);
    persist();renderProducts();renderSelection();
   }else{
    selected=[];by('meters').value=entry.meters||0;by('pieces').value=entry.qty||0;
    store(selectionKey,selected);renderSelection();
   }
   calc();tab('price');by('clientTotal').scrollIntoView({behavior:'smooth',block:'center'});
  }));
  actions.append(button('PDF',()=>sendPdf(entry)),button('Скачать',()=>downloadPdf(entry)));
  actions.append(button('Удалить',()=>{if(confirm('Удалить расчёт из истории?')){
   quoteHistory=quoteHistory.filter(x=>x.id!==entry.id);
   store(historyKey,quoteHistory);renderHistory();
  }},'danger'));
  card.append(head,info,actions);root.append(card);
 }
};
['price','cost','meters','pieces','pct','transfer','transferPrice','transferCost','bankPct'].forEach(id=>{
 by(id)?.addEventListener('input',()=>{if(!wasProductMode){if(id==='meters')manualMeters=by(id).value;if(id==='pieces')manualPieces=by(id).value}calc()});
});
['cash','bank'].forEach(id=>by(id).addEventListener('click',()=>calc()));
by('printQty').readOnly=true;
closeEditor();renderProducts();renderSelection();calc();
})();
