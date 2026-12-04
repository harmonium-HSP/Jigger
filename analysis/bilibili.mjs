const columns = {
  time: ['消费时间','交易时间','订单时间','创建时间','下单时间','支付时间','时间'],
  order: ['订单号','订单编号','交易单号','交易订单号','商户订单号','单号'],
  product: ['商品','商品名','商品名称','商品说明','商品描述','项目名称'],
  paid: ['实付','实付金额','实付款','实际支付金额','支付金额','付款金额','现金支付'],
  coins: ['消费b币','b币','b币数量','b币金额','支付b币','b币支付','消耗b币','使用b币','b币消费'],
  channel: ['消费渠道','支付渠道','支付方式','渠道','付款方式'],
  status: ['状态','支付状态','交易状态','订单状态'],
};
const defaultHeaders = ['消费时间','订单号','商品名称','支付金额','消费B币','消费渠道','订单状态'];
const fields = Object.keys(columns);
const aliases = new Map(fields.flatMap(key => [key, ...columns[key]].map(name => [name, key])));
const headerKey = name => aliases.get(name.normalize('NFKC').toLowerCase().replace(/\s|\((?:元|人民币|b币|个)\)/g, ''));

const successful = new Set(['成功','交易成功','支付成功','付款成功','已支付','已付款']);
const purposeNames = {
  '直播打赏':['直播送礼','直播礼物','直播打赏','直播间打赏','直播间送礼','直播间礼物','直播间赠送礼物'],
  '个性装扮':['个性装扮','头像挂件','动态卡片','装扮套装'],
  '博主打赏（充电）':['博主打赏(充电)','充电','充电计划','博主充电','up主充电','为up主充电','给up主充电'],
};
const purposes = new Map(Object.entries(purposeNames).flatMap(([category,words]) => words.map(word => [word,category])));
export const isTargetPurpose = category => Object.hasOwn(purposeNames, category);
export const isSuccessfulOrder = status => successful.has(status);
const normalizePurpose = value => value.normalize('NFKC').replace(/\s/g,'').toLowerCase();

function categoryOf({product,channel,status}) {
  if (!isSuccessfulOrder(status)) return '未计入';
  const evidence = [product,channel].map(normalizePurpose);
  if (evidence.some(text => /课程|课堂|内容付费|付费内容|内容购买|付费视频|商城|会员|漫画|电影|购课|电子书|门票/.test(text))) return '非目标消费';
  if (evidence.some(text => /b币充值|充值b币/.test(text))) return '用途未明';
  const [fromProduct,fromChannel] = evidence.map(text => purposes.get(text));
  if (fromProduct && fromChannel && fromProduct !== fromChannel) return '用途未明';
  return fromProduct ?? fromChannel ?? '用途未明';
}

function timestamp(value) {
  const parts = /^(\d{4})([-/])(\d{1,2})\2(\d{1,2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  if (!parts) return null;
  const [, year,, month, day, hour, minute, second] = parts;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (+year < 1 || +month < 1 || +month > 12 || +day < 1 || +day > days[month-1] || hour > 23 || minute > 59 || second > 59) return null;
  return `${year}-${month.padStart(2,'0')}-${day.padStart(2,'0')} ${hour}:${minute}${second ? `:${second}` : ''}`;
}

function amount(value, currency, refunded) {
  if (['', '-', '—'].includes(value)) return '—';
  const pattern = currency ? /^(?:[￥¥]\s*)?(-?\d+(?:\.\d{1,2})?)(?:\s*元)?$/ : /^(-?\d+(?:\.\d{1,2})?)(?:\s*B币)?$/i;
  const number = pattern.exec(value)?.[1];
  return number && (refunded || !number.startsWith('-')) ? number : null;
}

export const isRefund = status => /^(?:已退款|退款|全额退款|部分退款|退款成功|退款完成|已全额退款|已部分退款)$/.test(status);

function parseRecord(values, keys) {
  if (values.length !== fields.length) throw new Error('应有七列，请检查制表符');
  const raw = Object.fromEntries(keys.map((key, i) => [key, values[i]]));
  const time = timestamp(raw.time);
  if (!time) throw new Error('日期或时间无效');
  if (!raw.product) throw new Error('缺少商品');
  if (['', '-', '—'].includes(raw.channel)) throw new Error('缺少消费渠道');
  const refunded = isRefund(raw.status);
  const paidInCoins = /B币$/i.test(raw.paid);
  const payment = amount(raw.paid, !paidInCoins, refunded);
  const paid = paidInCoins && payment !== null ? `${payment} B币` : payment;
  const coins = amount(raw.coins, false, refunded);
  if (paid === '—' && coins === '—') throw new Error('支付金额与消费 B 币不能同时缺失');
  if (paid === null || coins === null) throw new Error('实付金额或 B 币数量无效');
  return { ...raw, time, paid, coins, category: categoryOf(raw) };
}

function reconcile(records, errors, warnings) {
  const seen = new Map(), conflicts = new Set(), rows = [];
  for (const record of records) {
    const { row, line } = record;
    const id = row.order;
    if (!id || id === '—' || id === '-') { rows.push(record); continue; }
    const signature = JSON.stringify(row);
    if (!seen.has(id)) { seen.set(id, signature); rows.push(record); }
    else if (seen.get(id) === signature) warnings.push(`第 ${line} 行：订单重复，未重复计入`);
    else { conflicts.add(id); errors.push(`第 ${line} 行：同一单号的内容冲突，该单号所有记录均未计入`); }
  }
  return rows.filter(({row}) => !conflicts.has(row.order));
}

export function parseBili(text, {includeOriginal = false} = {}) {
  const errors = [], warnings = [], records = [];
  if (typeof text !== 'string' || !text.trim()) return { rows: [], errors: ['请输入七列订单文本'], warnings };
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n?|\n/);
  const first = lines.findIndex(line => line.trim());
  const cells = line => line.split('\t').map(value => value.trim());
  const vertical = !text.includes('\t');
  const candidate = vertical ? lines.slice(first, first + fields.length) : lines[first].split('\t');
  const header = candidate.map(headerKey);
  const hasHeader = vertical ? Boolean(header[0]) : !/^\s*"?\d{4}[-/]/.test(lines[first]) && header.filter(Boolean).length >= 2;
  const validHeader = fields.every((key, i) => vertical ? header[i] === key : header.includes(key));
  if (hasHeader && (header.length !== fields.length || !validHeader)) {
    return { rows: [], errors: [`第 ${first+1} 行：表头缺失、重复或无法识别`], warnings };
  }
  const keys = hasHeader ? header : fields;
  for (let i = first + (hasHeader ? (vertical ? fields.length : 1) : 0); i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    const line = i + 1, timeIndex = keys.indexOf('time');
    let original = vertical ? lines.slice(i, i + fields.length) : lines[i].split('\t');
    if (vertical) {
      if (original.length !== fields.length) {
        errors.push(`第 ${line} 行：这笔网页订单不足七行，请检查缺失字段`);
        break;
      }
      i += fields.length - 1;
    }
    let values = original.map(value => value.trim());
    if (!vertical && values.length === timeIndex + 1 && /^"?\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(values[timeIndex]) && /^\s*\d{2}:\d{2}(?::\d{2})?"?(?:\t|$)/.test(lines[i+1] ?? '')) {
      original = (lines[i] + '\n' + lines[i+1]).split('\t');
      const [clock, ...rest] = cells(lines[++i]);
      values = [...values.slice(0,-1), `${values[timeIndex]} ${clock}`.replace(/^"(.*)"$/, '$1'), ...rest];
    }
    try { records.push({ row: parseRecord(values, keys), line, original }); }
    catch (error) { errors.push(`第 ${line} 行：${error.message}`); }
  }
  if (hasHeader && !records.length && !errors.length) errors.push('只有表头，没有订单记录');
  const labels = hasHeader ? candidate : defaultHeaders;
  const rows = reconcile(records, errors, warnings).map(({row, original}) => includeOriginal
    ? {...row, original: labels.map((label, i) => [label, original[i]])} : row);
  return { rows, errors, warnings };
}
