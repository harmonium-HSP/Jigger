import { utils, write } from './vendor/xlsx.mjs';

const columns = ['判断','交易时间','交易类型','交易对方','商品','金额','支付方式','当前状态','交易单号','商户单号','品类','加重标记','对上的词'];
const money = value => value.toFixed(2);
const values = row => columns.map(key => key === '金额' ? money(row[key]) : Array.isArray(row[key]) ? row[key].join('、') : row[key]);

function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (className) el.className = className;
  return el;
}

function csvCell(value) {
  const safe = /^[\s\uFEFF]*[=+@\-＝＋－＠]|^[\r\n\t]/u.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"','""')}"`;
}

export function evidenceWorkbook(rows) {
  const sheet = utils.aoa_to_sheet([columns,...rows.map(row => values(row).map((value,index) =>
    columns[index] === '金额' ? row.金额 : String(value ?? '')))]);
  sheet['!cols'] = columns.map(key => ({wch: key.endsWith('单号')
    ? rows.reduce((width,row) => Math.max(width,(row[key]?.length ?? 0) + 3), 24)
    : key === '交易时间' ? 22 : 16}));
  for (let i = 0; i < rows.length; i++) sheet[`F${i + 2}`].z = '0.00';
  const workbook = utils.book_new();
  utils.book_append_sheet(workbook,sheet,'证据清单');
  return write(workbook,{type:'array',bookType:'xlsx'});
}

function exportActions(rows) {
  const actions = node('div', undefined, 'actions');
  const copy = node('button','复制证据清单');
  const excel = node('button','下载 Excel');
  const download = node('button','下载 CSV');
  const status = node('p');
  status.setAttribute('role','status');
  const csv = () => [columns,...rows.map(values)].map(line => line.map(csvCell).join(',')).join('\r\n');
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(csv());
      status.textContent = `已复制 ${rows.length} 笔，可粘贴为 CSV 文本。`;
    } catch { status.textContent = '未能写入剪贴板，请下载 CSV。'; }
  };
  download.onclick = () => {
    const url = URL.createObjectURL(new Blob(['\uFEFF',csv()],{type:'text/csv;charset=utf-8'}));
    const link = node('a'); link.href = url; link.download = '证据清单.csv';
    link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  excel.onclick = () => {
    const url = URL.createObjectURL(new Blob([evidenceWorkbook(rows)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    const link = node('a'); link.href = url; link.download = '证据清单.xlsx';
    link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  actions.append(excel,download,copy,status,node('small','要在 Excel 中查看完整单号，请直接下载 Excel。CSV 适合导入其他工具。'));
  return actions;
}

function groupSection(group, refunded = false) {
  const section = node('section',undefined,'evidence-group');
  section.append(node('h3',group.name),node('p',refunded ? `${group.rows.length} 笔 · 显示原金额，不计入汇总` : `高度疑似 ${group.count} 笔 · ${money(group.amount)} 元`));
  if (!group.rows.length) { section.append(node('small','没有清单行')); return section; }
  const wrap = node('div',undefined,'table-scroll'); wrap.tabIndex = 0;
  wrap.setAttribute('role','region'); wrap.setAttribute('aria-label',`${group.name}明细，可横向滚动`);
  const table = node('table'); const header = table.createTHead().insertRow();
  columns.forEach(label => { const th = node('th',label); th.scope = 'col'; header.append(th); });
  const body = table.createTBody();
  group.rows.forEach(row => { const tr = body.insertRow(); values(row).forEach(value => tr.append(node('td',value))); });
  wrap.append(table); section.append(wrap); return section;
}

function unclearSection(rows) {
  const section = node('section', undefined, 'evidence-group unclear');
  const details = node('details');
  const summary = node('summary');
  const toggle = node('span', undefined, 'toggle');
  toggle.setAttribute('aria-hidden','true');
  summary.append(node('h3', `查看未确认明细（${rows.length} 笔）`), toggle);
  details.append(summary,
    node('p','这些支出由已知兼营主体收取，商品里没有对上游游戏业务的词。它们不计入高度疑似，也不在证据清单里。','note'));
  const wrap = node('div', undefined, 'table-scroll'); wrap.tabIndex = 0;
  wrap.setAttribute('role','region'); wrap.setAttribute('aria-label','未确认明细，可横向滚动');
  const labels = ['交易时间','交易对方','商品','金额','当前状态'];
  const table = node('table'); const header = table.createTHead().insertRow();
  labels.forEach(label => { const th = node('th', label); th.scope = 'col'; header.append(th); });
  const body = table.createTBody();
  rows.forEach(row => {
    const tr = body.insertRow();
    [row.交易时间,row.交易对方,row.商品,row.金额 === null ? '—' : money(row.金额),row.当前状态]
      .forEach(value => tr.append(node('td', value)));
  });
  wrap.append(table); details.append(wrap); section.append(details);
  return section;
}

function platformGuide(groups) {
  const section = node('section', undefined, 'platform-guide');
  section.append(node('h2', '看到虚拟货币充值'));
  section.append(node('p', '这些账单说明现金换成了平台虚拟货币，但看不出用途。可以按下面的步骤到平台查看；手机上也能打开。'));
  for (const group of groups) {
    section.append(node('h3', group.name));
    section.append(node('p', `账单里写的是 ${group.currencyLabel}，不能说明用途。`, 'note'));
    const rows = node('ul', undefined, 'platform-rows');
    for (const row of group.rows) {
      const amount = row['金额(元)'] === null || row['金额(元)'] === '' ? '—' : `${row['金额(元)']} 元`;
      rows.append(node('li', `${row.交易时间} · ${row.交易对方} · ${row.商品} · ${amount}`));
    }
    section.append(rows);
    const steps = node('ol', undefined, 'steps');
    for (const step of group.steps) steps.append(node('li', step));
    section.append(steps);
    if (group.url) {
      const link = node('a', `打开 ${group.name}交易记录页`);
      link.href = group.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      section.append(link);
    }
  }
  section.append(node('p', '这一步不影响证据清单；无法登录时可以跳过。', 'note'));
  return section;
}

export function renderResult(root, result) {
  const account = node('section',undefined,'account');
  account.append(node('h2','在查账户'),node('p',`账单来源：${result.source}`));
  if (result.source === '微信') account.append(node('p',result.hasAccount ? `微信昵称：${result.nickname}` : '没有读到账户名称'));
  account.append(node('p',result.period || '没有读到账单起止时间'));
  const totals = node('section',undefined,'totals');
  totals.append(node('h2','高度疑似汇总'),node('strong',`${result.total.count} 笔 · ${money(result.total.amount)} 元`),node('p','待核对和已退款不计入汇总。疑似支出不表示未经同意。'));
  const unclear = result.unclear ?? [];
  if (unclear.length) totals.append(node('p',`另有 ${unclear.length} 笔未确认，不计入汇总。`));
  const platformGuides = result.platformRecharges ?? [];
  const rows = [...result.groups.flatMap(g => g.rows),...result.refunds];
  root.replaceChildren(account,totals,...(platformGuides.length ? [platformGuide(platformGuides)] : []),
    ...(unclear.length ? [unclearSection(unclear)] : []),
    node('h2','证据清单'),rows.length ? exportActions(rows) : node('p',result.message,'empty'),...result.groups.map(g => groupSection(g)),groupSection({name:'已退款',rows:result.refunds},true));
}
