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

function exportActions(rows) {
  const actions = node('div', undefined, 'actions');
  const copy = node('button','复制证据清单');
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
  actions.append(copy,download,status,node('small','用表格软件导入 CSV 时，请将交易单号和商户单号列设为文本，以保留完整号码。'));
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

export function renderResult(root, result) {
  const account = node('section',undefined,'account');
  account.append(node('h2','在查账户'),node('p',result.hasAccount ? `微信昵称：${result.nickname}` : '没有读到账户名称'),node('p',result.period || '没有读到账单起止时间'));
  const totals = node('section',undefined,'totals');
  totals.append(node('h2','高度疑似汇总'),node('strong',`${result.total.count} 笔 · ${money(result.total.amount)} 元`),node('p','待核对和已退款不计入汇总。疑似支出不表示未经同意。'));
  const rows = [...result.groups.flatMap(g => g.rows),...result.refunds];
  root.replaceChildren(account,totals,node('h2','证据清单'),rows.length ? exportActions(rows) : node('p',result.message,'empty'),...result.groups.map(g => groupSection(g)),groupSection({name:'已退款',rows:result.refunds},true));
}
