import { readStatement } from './analysis/statement.mjs';

import { markCategory, summarize, refundRows } from './analysis/grouping.mjs';
import { coverage, evidence, InvalidAmount } from './analysis/evidence.mjs';
import { platformRecharges as findPlatformRecharges } from './analysis/platforms.mjs';

const names = ['游戏充值','卡牌盲盒','视频应用充值','二手交易'];
const maxFileMiB = 32;
const unrecognized = '这不是一份可识别的个人对账文件。请使用「用于个人对账」导出的 XLSX 或 CSV。';
const emptyMessage = '这份对账文件里没有发现疑似支出。规则没覆盖到的消费不会出现在清单里。';

export async function analyzeFile(file) {
  const base = {ok:false, message:unrecognized, nickname:'', period:'', hasAccount:false,
    coverage:[...coverage], total:{count:0,amount:0}, refunds:[], unclear:[], platformRecharges:[],
    groups:names.map(name => ({name,count:0,amount:0,rows:[]}))};
  if (file?.size > maxFileMiB*1024*1024) {
    return {...base,message:`文件超过 ${maxFileMiB} MiB，未读取。请缩短导出时间范围后再试。`};
  }
  let statement;
  try { statement = await readStatement(file); }
  catch { return base; }
  if (!statement) return base;
  const {source,nickname,period,hasAccount} = statement;
  let found;
  try { found = statement.records.flatMap(evidence); }
  catch (error) {
    if (error instanceof InvalidAmount) return {...base,message:error.message};
    throw error;
  }
  const candidates = found.filter(row => !row.未确认);
  const unclear = found.filter(row => row.未确认);
  const rows = names.flatMap(name => markCategory(name,candidates));
  const refunds = refundRows(rows);
  const groups = names.map(name => summarize(name,rows));
  const total = {count:groups.reduce((sum,g) => sum+g.count,0), amount:groups.reduce((sum,g) => sum+Math.round(g.amount*100),0)/100};
  const message = rows.length ? '' : unclear.length ? `没有确认的疑似支出；另有 ${unclear.length} 笔未确认。` : emptyMessage;
  const cashRecords = statement.records.filter(row => row['收/支'] === '支出');
  const platformRecharges = findPlatformRecharges(statement.records);
  return {...base,ok:true,message,source,nickname,period,hasAccount,groups,refunds,total,unclear,cashRecords,platformRecharges};
}
