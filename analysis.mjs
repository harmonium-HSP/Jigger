import { readStatement } from './analysis/statement.mjs';

import { summarize, refundRows } from './analysis/grouping.mjs';
import { coverage, evidence } from './analysis/evidence.mjs';

const names = ['游戏充值','卡牌盲盒','直播打赏','二手交易'];
const unrecognized = '这不是一份可识别的个人对账文件。请使用「用于个人对账」导出的 XLSX 或 CSV。';
const emptyMessage = '这份对账文件里没有发现疑似支出。规则没覆盖到的消费不会出现在清单里。';

export async function analyzeFile(file) {
  const base = {ok:false, message:unrecognized, nickname:'', period:'', hasAccount:false,
    coverage:[...coverage], total:{count:0,amount:0}, refunds:[],
    groups:names.map(name => ({name,count:0,amount:0,rows:[]}))};
  let statement;
  try { statement = await readStatement(file); }
  catch { return base; }
  if (!statement) return base;
  const {nickname,period,hasAccount} = statement;
  const rows = statement.records.flatMap(evidence);
  const refunds = refundRows(rows);
  const groups = names.map(name => summarize(name,rows));
  const total = {count:groups.reduce((sum,g) => sum+g.count,0), amount:groups.reduce((sum,g) => sum+Math.round(g.amount*100),0)/100};
  return {...base,ok:true,message:rows.length ? '' : emptyMessage,nickname,period,hasAccount,groups,refunds,total};
}
