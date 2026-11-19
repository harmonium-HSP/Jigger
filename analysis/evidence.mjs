export const coverage = ['4399游戏','4399游戏支付','四三九九网络股份有限公司'];
const normalize = text => text.replace(/[《》\s]/gu,'').toLowerCase();

function amountInYuan(text) {
  const value = text.replace(/^[￥¥]\s*/u,'');
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(value)) return null;
  const amount = Number(value.replaceAll(',',''));
  return Number.isSafeInteger(Math.round(amount*100)) ? amount : null;
}

export function evidence(record) {
  const {交易时间,交易类型,交易对方,商品,支付方式,当前状态,交易单号,商户单号,备注} = record;
  if (record['收/支'] !== '支出' || /红包|提现|零钱通|理财通|信用卡还款|^(?:零钱)?充值$/.test(交易类型)) return [];
  const transfer = 交易类型 === '转账' || 交易类型 === '个人转账';
  const fields = (transfer ? [交易对方,商品,备注] : [交易对方,商品]).map(normalize);
  const words = coverage.filter(word => fields.some(text => text.includes(normalize(word))));
  const 金额 = amountInYuan(record['金额(元)']);
  if (!words.length || 金额 === null) return [];
  return [{交易时间,交易类型:transfer ? '个人转账' : 交易类型,交易对方,商品,金额,支付方式,当前状态,交易单号,
    商户单号:商户单号 === '/' ? '' : 商户单号,品类:'游戏充值',判断:/退款|退还/.test(当前状态) ? '已退款' : '待核对',加重标记:[],对上的词:words}];
}
