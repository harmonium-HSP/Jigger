import { parseBili, isSuccessfulOrder, isTargetPurpose } from './analysis/bilibili.mjs';

const $ = id => document.getElementById(id);
const ALIPAY_LABELS = {'商品':'商品说明','交易类型':'交易分类','金额(元)':'金额','支付方式':'收/付款方式','当前状态':'交易状态','交易单号':'交易订单号','商户单号':'商家订单号'};
const WINDOW_MINUTES = 10;
const node = (tag, text) => Object.assign(document.createElement(tag), {textContent:text});
const option = (label, value) => new Option(label, value);

function previewTable(rows) {
  const table = node('table','');
  const row = table.createTHead().insertRow();
  for (const [header] of rows[0].original) row.append(node('th',header));
  const body = table.createTBody();
  for (const {original} of rows) {
    const tr = body.insertRow();
    for (const [,value] of original) tr.append(node('td',value));
  }
  return table;
}

function showFields(side,fields) {
  $(side+'-detail').replaceChildren(...fields.flatMap(([name,value])=>[node('dt',name),node('dd',value || '（空）')]));
}

function populate(side,records,label) {
  const fragment = document.createDocumentFragment();
  fragment.append(option(records.length ? `请选择一条（共 ${records.length} 笔）` : '尚无记录',''));
  records.forEach((row,i)=>fragment.append(option(`${i+1}. ${label(row)}`,String(i))));
  $(side+'-select').replaceChildren(fragment);
  $(side+'-select').disabled = !records.length;
  showFields(side,[]);
}

function hasCloseTimes(rows) {
  const times = rows.filter(row => isSuccessfulOrder(row.status)).map(({time})=>Date.parse(time.replace(' ','T')+'Z')).filter(Number.isFinite).sort((a,b)=>a-b);
  return times.some((time,i)=>i>0 && time-times[i-1] <= WINDOW_MINUTES*60000);
}

function mountDraft(onConfirm) {
  let preview = null;
  const input = $('review-text'), status = $('review-status'), confirm = $('review-confirm');
  function reset(erase=false) {
    preview = null; confirm.disabled = true; $('review-table').replaceChildren(); status.textContent='';
    if (erase) input.value='';
  }
  input.oninput = ()=>reset();
  $('review-cancel').onclick = ()=>reset(true);
  $('review-preview').onclick = ()=>{
    reset();
    const {rows,errors,warnings} = parseBili(input.value, {includeOriginal:true});
    if (errors.length || !rows.length) { status.textContent=[...errors,...warnings].join('\n') || '没有订单记录'; return; }
    preview = {rows,text:input.value};
    $('review-table').replaceChildren(previewTable(rows));
    status.textContent=[`预览 ${rows.length} 笔，尚未替换当前站内账。金额与单位按原文显示。`,...warnings].join('\n');
    confirm.disabled=false;
  };
  confirm.onclick = ()=>{
    if (!preview || preview.text!==input.value) return;
    const {rows} = preview;
    onConfirm(rows); reset(true); status.textContent=`已确认 ${rows.length} 笔站内记录。`;
  };
  return ()=>reset(true);
}

export function mountReview(onClearCash) {
  let cash=[], bili=[], source='';
  function setCash(name,records) {
    source=name; cash=records.filter(row=>row['收/支']==='支出');
    $('cash-source').textContent=name ? `${name} · 现金账支出（元）` : '现金账支出';
    populate('cash',cash,row=>[row['交易时间'],row['交易对方'],row['商品'],row['金额(元)']+' 元'].join(' · '));
  }
  function setBili(rows) {
    bili=rows;
    populate('bili',rows,row=>`${row.time} · ${row.product} · ${row.order || '无单号'}${isSuccessfulOrder(row.status) ? '' : ' · 未计入'}`);
    $('review-hint').textContent=hasCloseTimes(rows) ? `站内有至少两笔成功订单相隔不超过 ${WINDOW_MINUTES} 分钟，请手动复核。这不改变用途判断，也不表示同一笔扣款。` : '';
  }
  const resetDraft=mountDraft(setBili);
  $('cash-select').onchange=()=>{
    const row=cash[$('cash-select').value];
    showFields('cash',row ? [['来源',source+'现金账 · 人民币（元）'],...Object.entries(row).map(([key,value])=>[source==='支付宝' ? ALIPAY_LABELS[key] ?? key : key,value])] : []);
  };
  $('bili-select').onchange=()=>{
    const row=bili[$('bili-select').value];
    showFields('bili',row ? [['来源','B 站官方站内订单（单位按原文）'],...row.original,['站内用途',isTargetPurpose(row.category) ?`视频应用充值 · ${row.category}`:row.category]] : []);
  };
  const clearCash=()=>{setCash('',[]);onClearCash();};
  const clearBili=()=>{resetDraft();setBili([]);};
  $('clear-cash').onclick=clearCash; $('clear-bili').onclick=clearBili;
  $('clear-all').onclick=()=>{clearCash();clearBili();};
  setCash('',[]);setBili([]);
  return {setCash};
}