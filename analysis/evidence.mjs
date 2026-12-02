// 名单的单一数据源。页面和测试都读这里，不再各存一份。
// 收词标准：仅词面含「游戏」或「Games」的品牌可单用；法人、平台、游戏名及其他品牌须配对；短集团名只做分组。
// 出处与获取日期写在每组上方；标「待账单复核」的只有官方协议或公开报道，还没有授权账单正例。
export const coverage = [
  {词:'4399游戏', 品类:'游戏充值', 类型:'可单用词', 分组:'4399'}, // https://u.4399.com/appeal/course.html
  {词:'4399游戏支付', 品类:'游戏充值', 类型:'可单用词', 分组:'4399'}, // https://my.4399.com/help/article-view-id-6086
  {词:'四三九九网络股份有限公司', 品类:'游戏充值', 类型:'须配对词', 配对:['游戏','充值','点券','游戏币'], 分组:'4399'}, // 同上
  {词:'miHoYo Games', 品类:'游戏充值', 类型:'可单用词', 分组:'米哈游'}, // xlsx_test/脱敏_支付记录.xlsx
  {词:'米哈游', 品类:'游戏充值', 类型:'须配对词', 配对:['游戏','充值','月卡','原石','创世结晶','绳网会员'], 分组:'米哈游'}, // 同上
  {词:'杭州网易雷火科技有限公司', 品类:'游戏充值', 类型:'须配对词', 配对:['游戏','充值','礼包','月卡','点券','皮肤'], 分组:'网易'}, // 待账单复核：https://www.thepaper.cn/newsdetail_forward_19711993
  {词:'上海叠纸互娱网络科技有限公司', 品类:'游戏充值', 类型:'须配对词', 配对:['游戏','充值','月卡','礼包','抽卡'], 分组:'叠纸'}, // 待账单复核：http://finance.ce.cn/stock/gsgdbd/202605/t20260512_2961239.shtml
  // 同一主体也承接腾讯视频会员，必须和游戏业务词出现在同一行才算命中。
  // 待账单复核：https://hb.dzwww.com/p/5226578.html 与 https://m.xfb315.com/tousu/101444358
  {词:'深圳市腾讯计算机系统有限公司', 品类:'游戏充值', 类型:'须配对词', 配对:['点券','游戏','钻石','皮肤','战令'], 分组:'腾讯'},
  // 库洛：官方用户协议 1.1 / 1.3，待账单复核。https://wutheringwaves.kurogames.com/p/agreement_public.html
  {词:'广州库洛科技有限公司', 品类:'游戏充值', 类型:'须配对词', 配对:['游戏','充值','月卡','月相'], 分组:'库洛'},
  {词:'上海库洛七实科技有限公司', 品类:'游戏充值', 类型:'须配对词', 配对:['游戏','充值','月卡','月相'], 分组:'库洛'},
  {词:'库洛游戏', 品类:'游戏充值', 类型:'可单用词', 分组:'库洛'},
  {词:'Kuro Games', 品类:'游戏充值', 类型:'可单用词', 分组:'库洛'},
  // 鹰角：《终末地》隐私政策与官网应用信息，待账单复核。https://user.hypergryph.com/protocol/plain/endfield/privacy
  {词:'上海鹰角网络科技有限公司', 品类:'游戏充值', 类型:'须配对词', 配对:['游戏','充值','月卡','源石','礼包'], 分组:'鹰角'},
  {词:'上海鹰角塔罗斯网络科技有限公司', 品类:'游戏充值', 类型:'须配对词', 配对:['游戏','充值','月卡','源石','礼包'], 分组:'鹰角'},
  {词:'上海鹰角开拓者网络科技有限公司', 品类:'游戏充值', 类型:'须配对词', 配对:['游戏','充值','月卡','源石','礼包','终末地'], 分组:'鹰角'},
  {词:'鹰角网络', 品类:'游戏充值', 类型:'须配对词', 配对:['游戏','充值','月卡','源石','礼包'], 分组:'鹰角'},
  {词:'Hypergryph', 品类:'游戏充值', 类型:'须配对词', 配对:['游戏','充值','月卡','源石'], 分组:'鹰角'},
  // 莉莉丝：官方许可及服务协议 6.1，待账单复核。http://www.lilithcdn.com/termofservice
  {词:'上海莉莉丝网络科技有限公司', 品类:'游戏充值', 类型:'须配对词', 配对:['游戏','充值','月卡','礼包'], 分组:'莉莉丝'},
  {词:'上海莉莉丝计算机技术有限公司', 品类:'游戏充值', 类型:'须配对词', 配对:['游戏','充值','月卡','礼包'], 分组:'莉莉丝'},
  {词:'上海莉莉丝科技股份有限公司', 品类:'游戏充值', 类型:'须配对词', 配对:['游戏','充值','月卡','礼包'], 分组:'莉莉丝'},
  {词:'莉莉丝游戏', 品类:'游戏充值', 类型:'可单用词', 分组:'莉莉丝'},
  {词:'Lilith Games', 品类:'游戏充值', 类型:'可单用词', 分组:'莉莉丝'},
  // 心动：官网与 1818 黄金眼报道，待账单复核。https://www.xd.com/
  {词:'心动网络股份有限公司', 品类:'游戏充值', 类型:'须配对词', 配对:['游戏','充值','月卡','礼包','心钻'], 分组:'心动'},
  {词:'易玩（上海）网络科技有限公司', 品类:'游戏充值', 类型:'须配对词', 配对:['游戏','内购','充值','礼包'], 分组:'心动'},
  {词:'TapTap', 品类:'游戏充值', 类型:'须配对词', 配对:['游戏','内购','充值','礼包'], 分组:'心动'},
  // 厂商主数据 M06，待账单复核：https://www.chinanews.com.cn/sh/2024/06-02/10227353.shtml
  {词:'深圳市腾讯天游科技有限公司', 品类:'游戏充值', 类型:'须配对词', 配对:['点券','游戏','钻石','皮肤','战令'], 分组:'腾讯'},
  // 厂商主数据 M24，待账单复核：https://www.chinanews.com.cn/sh/2024/06-02/10227353.shtml
  {词:'北京龙威互动科技有限公司', 品类:'游戏充值', 类型:'须配对词', 配对:['游戏','游戏币','点券','充值'], 分组:'龙威'},
  // 厂商主数据 M27，待账单复核：http://finance.ce.cn/stock/gsgdbd/202601/t20260107_2687519.shtml
  {词:'上海巨人统平网络科技有限公司', 品类:'游戏充值', 类型:'须配对词', 配对:['点券','游戏','钻石','皮肤','战令','游戏币'], 分组:'巨人'},
  // 厂商主数据 M20，待账单复核：https://www.chinanews.com.cn/sh/2024/06-02/10227353.shtml
  {词:'迷你世界', 品类:'游戏充值', 类型:'须配对词', 配对:['迷你币','游戏','充值','礼包'], 分组:'迷你玩'},
  // 厂商主数据 M26，待账单复核：http://m.toutiao.com/group/7620646735555183142/
  {词:'巨人网络游戏平台', 品类:'游戏充值', 类型:'须配对词', 配对:['游戏','点券','游戏币','充值'], 分组:'巨人'},
];

const normalize = text => text.replace(/[《》\s]/gu,'').normalize('NFKC').toLowerCase();

const subjectNames = coverage.map(entry => normalize(entry.词));

// 每段都是两个主体名之间的原文；重叠的主体名共同遮住整个区间。
function productSegments(goods) {
  const ranges = [];
  for (const name of subjectNames) {
    for (let i = goods.indexOf(name); i !== -1; i = goods.indexOf(name, i + 1)) {
      ranges.push([i, i + name.length]);
    }
  }
  const segments = [];
  let cursor = 0;
  for (const [start, end] of ranges.sort((a,b) => a[0] - b[0])) {
    if (start > cursor) segments.push(goods.slice(cursor,start));
    cursor = Math.max(cursor,end);
  }
  return [...segments, goods.slice(cursor)];
}

// 主体词可以落在交易对方、商品或转账备注；配对词只查商品列。
function inspect(entry, fields, segments) {
  const subject = normalize(entry.词);
  if (!fields.some(text => text.includes(subject))) return null;
  if (entry.类型 !== '须配对词') return {entry, pair:null, confirmed:true};
  const pair = entry.配对.find(word => segments.some(segment => segment.includes(normalize(word))));
  return {entry, pair, confirmed:Boolean(pair)};
}

function amountInYuan(text) {
  const value = text.replace(/^[￥¥]\s*/u,'');
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(value)) return null;
  const amount = Number(value.replaceAll(',',''));
  return Number.isSafeInteger(Math.round(amount*100)) ? amount : null;
}

export class InvalidAmount extends Error {}

export function evidence(record) {
  const {交易时间,交易类型,交易对方,商品,支付方式,当前状态,交易单号,商户单号,备注} = record;
  if (record['收/支'] !== '支出' || /红包|提现|零钱通|理财通|信用卡还款|^(?:零钱)?充值$/.test(交易类型)) return [];
  const transfer = 交易类型 === '转账' || 交易类型 === '个人转账';
  const fields = (transfer ? [交易对方,商品,备注] : [交易对方,商品]).map(normalize);
  const segments = productSegments(fields[1]);
  const hits = coverage.map(entry => inspect(entry, fields, segments)).filter(Boolean);
  const confirmed = hits.filter(hit => hit.confirmed);
  const 金额 = amountInYuan(record['金额(元)']);
  if (!confirmed.length) {
    // 命中须配对词、但商品列没有配对词的支出，作为未确认列出，不进入证据清单。
    const pending = hits.find(hit => !hit.confirmed && hit.entry.类型 === '须配对词');
    if (!pending || /退款|退还/.test(当前状态)) return [];
    return [{交易时间,交易类型:transfer ? '个人转账' : 交易类型,交易对方,商品,金额:金额,支付方式,当前状态,交易单号,
      品类:pending.entry.品类,对上的词:[pending.entry.词],未确认:true}];
  }
  // 一行同时命中多个品类时，按名单里的先后顺序取第一个。
  const 品类 = confirmed[0].entry.品类;
  const words = confirmed.flatMap(hit => hit.pair ? [hit.entry.词, hit.pair] : [hit.entry.词]);
  if (金额 === null) throw new InvalidAmount('有品类命中的支出金额无法识别，未生成证据清单。请核对原始文件后再试。');
  return [{交易时间,交易类型:transfer ? '个人转账' : 交易类型,交易对方,商品,金额,支付方式,当前状态,交易单号,
    商户单号:商户单号 === '/' ? '' : 商户单号,品类,判断:/退款|退还/.test(当前状态) ? '已退款' : '待核对',加重标记:[],对上的词:words}];
}
