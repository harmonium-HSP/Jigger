const standardAmounts = new Set([6,30,68,128,328,648,9.9,19.9,49.9]);
const windowMs = 10 * 60 * 1000;

// Use a timezone-neutral clock: a WeChat statement records local wall time.
function clock(text) {
  const parts = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(text);
  if (!parts) return NaN;
  const [year,month,day,hour,minute,second=0] = parts.slice(1).map(v => Number(v ?? 0));
  if (hour > 23 || minute > 59 || second > 59) return NaN;
  const time = Date.UTC(year,month-1,day,hour,minute,second);
  const date = new Date(time);
  return date.getUTCMonth() === month-1 && date.getUTCDate() === day ? time : NaN;
}

const sortTime = value => Number.isFinite(value) ? value : -Infinity;
const newest = (a,b) => sortTime(b.time) - sortTime(a.time);
const isHigh = row => row.判断 === '高度疑似';

export function markCategory(name, candidates) {
  const timeline = candidates.filter(r => r.品类 === name)
    .map(row => ({row,time:clock(row.交易时间)})).sort(newest);
  return timeline.map(({row,time},index) => {
    const near = [timeline[index-1],timeline[index+1]].some(n => n && Math.abs(time-n.time) <= windowMs);
    const hour = new Date(time).getUTCHours();
    const flags = [...(near ? ['短时连扣'] : []),...(hour >= 22 || hour < 6 ? ['深夜支出'] : []),
      ...(standardAmounts.has(row.金额) ? ['标准档位'] : [])];
    const judgment = row.判断 === '已退款' ? '已退款' : flags.length ? '高度疑似' : '待核对';
    return {...row,判断:judgment,加重标记:flags};
  });
}

export function summarize(name, marked) {
  const rows = marked.filter(row => row.品类 === name && row.判断 !== '已退款')
    .sort((a,b) => Number(isHigh(b))-Number(isHigh(a)));
  const high = rows.filter(isHigh);
  return {name,count:high.length,amount:high.reduce((sum,row) => sum+Math.round(row.金额*100),0)/100,rows};
}

export function refundRows(candidates) {
  return candidates.filter(r => r.判断 === '已退款').map(row => ({row,time:clock(row.交易时间)}))
    .sort(newest).map(item => item.row);
}
