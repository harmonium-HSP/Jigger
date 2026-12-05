import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeFile } from '../analysis.mjs';
import { coverage } from '../analysis/evidence.mjs';

const headers = ['交易时间','交易类型','交易对方','商品','收/支','金额(元)','支付方式','当前状态','交易单号','商户单号','备注'];
const categories = ['游戏充值','卡牌盲盒','视频应用充值','二手交易'];
const empty = '这份对账文件里没有发现疑似支出。规则没覆盖到的消费不会出现在清单里。';
const row = (fields = {}) => headers.map(key => ({交易时间:'2026-01-02 12:00:00',交易类型:'商户消费',交易对方:'便利店',商品:'饮料','收/支':'支出','金额(元)':'12.34',支付方式:'零钱',当前状态:'支付成功',交易单号:'000123456789012345678',商户单号:'000002',备注:'/',...fields})[key]);
const csv = (rows, name = '对账.csv') => new File(['\uFEFF',rows.map(r => r.map(v => `"${String(v).replaceAll('"','""')}"`).join(',')).join('\r\n')], name);

test('现金手选保留未命中商户和原始支出字段，排除收入和不计收支', async () => {
  const ordinary = row({商品:'无命中商户',交易类型:'转账',备注:'原样保留',商户单号:'/'});
  const matched = row({商品:'4399游戏'});
  const result = await analyzeFile(csv([headers,ordinary,row({'收/支':'收入'}),matched,row({'收/支':'不计收支'})]));
  assert.deepEqual(result.cashRecords,[ordinary,matched].map(cells => Object.fromEntries(headers.map((key,i) => [key,cells[i]]))));
  assert.deepEqual(result.groups.map(group => group.name),categories);
});

test('支付宝现金手选保留未命中的支出和原金额文本', async () => {
  const fields = ['交易时间','交易分类','交易对方','对方账号','商品说明','收/支','金额','收/付款方式','交易状态','交易订单号','商家订单号','备注'];
  const record = ['2026/11/6 22:39','日用','合成商户','','合成商品','支出','6.00','余额','交易成功','00001','00002','备注'];
  const result = await analyzeFile(csv([fields,record]));
  assert.equal(result.source,'支付宝');
  assert.deepEqual(result.cashRecords.map(r => [r.商品,r['金额(元)'],r.交易单号]),[['合成商品','6.00','00001']]);
});

test('取消或失败保留旧结果，在途解析不能复活结果', async t => {
  class Element {
    children = [];
    textContent = '';
    append(...nodes) { this.children.push(...nodes); }
    replaceChildren(...nodes) { this.children = nodes; }
    addEventListener(type,listener) { this['on'+type] = listener; }
    createTHead() { return new Element(); }
    createTBody() { return new Element(); }
    insertRow() { return new Element(); }
    setAttribute() {}
    focus() {}
    scrollIntoView() {}
  }
  const elements = new Map();
  const el = id => {
    if (!elements.has(id)) elements.set(id,new Element());
    return elements.get(id);
  };
  const document = {getElementById:el,createElement:()=>new Element(),createDocumentFragment:()=>new Element()};
  for (const [key,value] of Object.entries({document,window:new Element(),Option:Element})) {
    const previous = Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(() => previous ? Object.defineProperty(globalThis,key,previous) : Reflect.deleteProperty(globalThis,key));
  }
  await import('../app.mjs');
  const input = el('file-input');
  const select = (...files) => { input.files = files; input.onchange(); };
  const tick = () => new Promise(resolve => setImmediate(resolve));
  const source = csv([headers,row()]);
  select(source); await tick();
  assert.match(el('status').textContent,/分析完成/);
  const old = el('results').children;
  assert.ok(old.length);
  for (const files of [[],[new File(['invalid'],'bad.csv')],[source,source]]) {
    select(...files); await tick();
    assert.equal(el('results').children,old);
  }
  const pending = Promise.withResolvers();
  const zone = el('drop-zone');
  const classes = new Set();
  zone.classList = {add:name=>classes.add(name),remove:name=>classes.delete(name)};
  zone.contains = () => false;
  const event = {preventDefault(){},dataTransfer:{types:['Files'],files:[{name:'slow.csv',arrayBuffer:()=>pending.promise}]}};
  zone.ondragover(event);
  assert.equal(classes.has('dragging'),true);
  zone.ondragleave(event);
  assert.equal(classes.has('dragging'),false);
  zone.ondrop(event);
  assert.match(el('status').textContent,/正在/);
  const fresh = csv([headers,row({商品:'4399游戏'})]);
  select(fresh); await tick();
  const freshResults = el('results').children;
  pending.resolve(await source.arrayBuffer()); await tick();
  assert.equal(el('results').children,freshResults);
  assert.doesNotMatch(el('status').textContent,/正在/);
});

test('B站虚拟货币充值触发用途指引，不进入证据清单', async () => {
  const result = await analyzeFile(csv([headers,row({交易对方:'上海宽娱数码科技有限公司',商品:'[哔哩哔哩直播]电池（bili_000购买）','金额(元)':'6'})]));
  assert.equal(result.ok,true);
  assert.equal(result.platformRecharges.length,1);
  assert.equal(result.platformRecharges[0].name,'B站');
  assert.equal(result.platformRecharges[0].rows.length,1);
  assert.deepEqual(result.groups.flatMap(g => g.rows),[]);
  assert.deepEqual(result.total,{count:0,amount:0});
  assert.equal(result.message,empty);
  const direct = await analyzeFile(csv([headers,row({交易对方:'上海宽娱数码科技有限公司',商品:'个性装扮'})]));
  assert.deepEqual(direct.platformRecharges,[]);
});

test('reads account metadata and keeps everyday expenses outside evidence', async () => {
  const examples = ['校园卡充值','腾讯视频','美团','闲鱼上的自行车','护肤品','4399','充值','腾讯'];
  const result = await analyzeFile(csv([['微信昵称：[合成账户]'],['起始时间：[2026-01-01 00:00:00] 终止时间：[2026-01-31 23:59:59]'], headers,...examples.map(商品 => row({商品,'金额(元)':'6',交易时间:'2026-01-01 22:00:00'}))]));
  assert.equal(result.ok,true);
  assert.equal(result.nickname,'合成账户');
  assert.equal(result.hasAccount,true);
  assert.match(result.period,/2026-01-01.*2026-01-31/);
  assert.equal(result.message,empty);
  assert.deepEqual(result.groups.flatMap(g => g.rows),[]);
  assert.deepEqual(result.coverage,coverage);
});

test('coverage is the single source and declares category and match type', () => {
  assert.equal(new Set(coverage.map(entry => entry.词)).size,coverage.length);
  for (const entry of coverage) {
    assert.ok(categories.includes(entry.品类));
    assert.ok(['可单用词','须配对词'].includes(entry.类型));
    assert.ok(entry.分组);
    if (entry.类型 === '可单用词') assert.match(entry.词,/游戏|Games/i);
    if (entry.类型 === '须配对词') assert.ok(entry.配对?.length > 0);
  }
  for (const short of ['腾讯','网易','心动','库洛','鹰角','莉莉丝']) {
    assert.equal(coverage.some(entry => entry.词 === short),false,`${short} 只能当分组，不能参与匹配`);
  }
});

for (const [交易对方,商品,词,配对,命中] of [
  ['miHoYo Games','授权码销售','miHoYo Games',null,true],
  ['米哈游','授权码销售','米哈游',null,false],
  ['深圳市腾讯天游科技有限公司','点券','深圳市腾讯天游科技有限公司','点券',true],
  ['迷你世界','迷你币','迷你世界','迷你币',true],
  ['迷你世界','授权码销售','迷你世界',null,false],
  ['合成商户','巨人网络游戏平台','巨人网络游戏平台',null,false],
  ['合成商户','巨人网络游戏平台 游戏','巨人网络游戏平台','游戏',true],
]) {
  test(`${交易对方} / ${商品}: ${命中 ? '命中' : '未确认'}`, async () => {
    const result = await analyzeFile(csv([headers,row({交易对方,商品,'金额(元)':'6'})]));
    assert.equal(result.ok,true);
    const words = 配对 ? [词,配对] : [词];
    assert.deepEqual(result.groups.flatMap(g => g.rows.map(r => [g.name,r.对上的词])),
      命中 ? [['游戏充值',words]] : []);
    assert.deepEqual(result.unclear.map(r => [r.未确认,r.对上的词]),
      命中 ? [] : [[true,words]]);
    assert.deepEqual(result.total,命中 ? {count:1,amount:6} : {count:0,amount:0});
  });
}

test('跨主体配对只使用所有主体名称之外的连续商品文字', async () => {
  const company = '上海巨人统平网络科技有限公司';
  const platform = '巨人网络游戏平台';
  for (const 商品 of [platform, `点${platform}券`, `${platform} 点券`]) {
    const result = await analyzeFile(csv([headers,row({交易对方:company,商品})]));
    const paired = 商品.endsWith(' 点券');
    assert.deepEqual(result.groups.flatMap(g => g.rows.map(r => r.对上的词)),
      paired ? [[company,'点券',platform,'点券']] : [], 商品);
    assert.deepEqual(result.unclear.map(r => r.对上的词), paired ? [] : [[company]], 商品);
  }
});

test('matches full-width and half-width variants of a legal name', async () => {
  const result = await analyzeFile(csv([headers,row({交易对方:'易玩(上海)网络科技有限公司',商品:'内购礼包','金额(元)':'6'})]));
  const hit = result.groups[0].rows[0];
  assert.equal(hit.交易对方,'易玩(上海)网络科技有限公司');
  assert.deepEqual(hit.对上的词,['易玩（上海）网络科技有限公司','内购']);
  assert.deepEqual(result.total,{count:1,amount:6});
});

test('pairs the Tencent entity with a game word and keeps Tencent Video out', async () => {
  const rows = [
    row({交易时间:'2026-01-02 09:00:00',交易对方:'深圳市腾讯计算机系统有限公司',商品:'腾讯视频VIP包月自动续费','金额(元)':'25'}),
    row({交易时间:'2026-01-02 12:00:00',交易对方:'深圳市腾讯计算机系统有限公司',商品:'和平精英点券','金额(元)':'6'}),
    row({交易时间:'2026-01-02 14:00:00',交易对方:'杭州网易雷火科技有限公司',商品:'蛋仔派对礼包','金额(元)':'30'}),
    row({交易时间:'2026-01-02 16:00:00',交易对方:'上海叠纸互娱网络科技有限公司',商品:'叠纸充值中心','金额(元)':'98'}),
  ];
  const result = await analyzeFile(csv([headers,...rows]));
  const group = result.groups[0];
  assert.equal(group.name,'游戏充值');
  assert.deepEqual(result.total,{count:2,amount:36});
  assert.deepEqual(group.rows.map(r => [r.交易对方,r.判断]),[
    ['杭州网易雷火科技有限公司','高度疑似'],['深圳市腾讯计算机系统有限公司','高度疑似'],['上海叠纸互娱网络科技有限公司','待核对']]);
  assert.deepEqual(group.rows.map(r => r.品类),['游戏充值','游戏充值','游戏充值']);
  assert.deepEqual(group.rows.find(r => r.交易对方 === '深圳市腾讯计算机系统有限公司').对上的词,
    ['深圳市腾讯计算机系统有限公司','点券']);
  assert.equal(group.rows.some(r => r.商品 === '腾讯视频VIP包月自动续费'),false);
});

test('counts multi-business charges without a product word as unconfirmed', async () => {
  const rows = [
    row({交易时间:'2026-01-02 12:00:00',交易对方:'深圳市腾讯计算机系统有限公司',商品:'腾讯视频VIP包月自动续费','金额(元)':'25'}),
    row({交易时间:'2026-01-02 14:00:00',交易对方:'深圳市腾讯计算机系统有限公司',商品:'授权码销售','金额(元)':'30'}),
    row({交易时间:'2026-01-02 16:00:00',交易对方:'深圳市腾讯计算机系统有限公司',商品:'和平精英点券','金额(元)':'6'}),
  ];
  const result = await analyzeFile(csv([headers,...rows]));
  assert.deepEqual(result.total,{count:1,amount:6});
  assert.deepEqual(result.groups[0].rows.map(r => r.商品),['和平精英点券']);
  assert.equal(result.unclear.length,2);
  assert.deepEqual(result.unclear.map(r => [r.商品,r.金额,r.品类,r.对上的词,r.未确认]),[
    ['腾讯视频VIP包月自动续费',25,'游戏充值',['深圳市腾讯计算机系统有限公司'],true],
    ['授权码销售',30,'游戏充值',['深圳市腾讯计算机系统有限公司'],true]]);
  assert.equal(result.message,'');
});

test('the pair word must appear in the product column, not in remarks or the other column', async () => {
  const rows = [
    row({交易类型:'转账',交易对方:'深圳市腾讯计算机系统有限公司',商品:'饮料',备注:'点券','金额(元)':'6'}),
    row({交易对方:'点券卖家',商品:'深圳市腾讯计算机系统有限公司','金额(元)':'6'}),
  ];
  const result = await analyzeFile(csv([headers,...rows]));
  assert.deepEqual(result.groups.flatMap(g => g.rows),[]);
  assert.deepEqual(result.total,{count:0,amount:0});
  assert.equal(result.unclear.length,2);
  assert.match(result.message,/未确认/);
});

// Positive examples: https://u.4399.com/appeal/course.html and https://my.4399.com/help/article-view-id-6086
// All amounts, account details and transaction identifiers are synthetic.
test('XLSX evidence preserves source fields, transfer scope, overlapping names and refunds', async () => {
  const {utils,write} = await import('../vendor/xlsx.mjs');
  const rows = [headers,
    row({交易类型:'转账',交易对方:'朋友',备注:'《4399 游 戏支付》',商户单号:'/',交易时间:'2026-01-02 11:00:00'}),
    row({交易类型:'扫二维码付款',商品:'四三九九网络股份有限公司 游戏充值',当前状态:'已部分退款', '金额(元)':'￥1,234.50'}),
    row({交易对方:'4399游戏',当前状态:'已退还',支付方式:'银行卡'}),
    row({交易对方:'4399游戏',当前状态:'已退款','收/支':'收入'}),
    row({交易类型:'扫二维码付款',备注:'4399游戏'}), row({交易对方:'4399',商品:'游戏'}),
    ...['微信红包（单发）','充值','零钱提现','零钱通转入','理财通','信用卡还款'].map(交易类型 => row({交易类型,商品:'4399游戏'}))];
  const wb = utils.book_new();
  utils.book_append_sheet(wb,utils.aoa_to_sheet(rows),'账单');
  const result = await analyzeFile(new File([write(wb,{type:'array',bookType:'xlsx'})],'账单.xlsx'));
  assert.equal(result.ok,true);
  assert.equal(result.hasAccount,false);
  assert.deepEqual(result.groups[0].rows,[{交易时间:'2026-01-02 11:00:00',交易类型:'个人转账',交易对方:'朋友',商品:'饮料',金额:12.34,支付方式:'零钱',当前状态:'支付成功',交易单号:'000123456789012345678',商户单号:'',品类:'游戏充值',判断:'待核对',加重标记:[],对上的词:['4399游戏','4399游戏支付']}]);
  assert.deepEqual(result.total,{count:0,amount:0});
  assert.deepEqual(result.refunds.map(r => [r.判断,r.金额,...r.对上的词]),[['已退款',1234.5,'四三九九网络股份有限公司','游戏'],['已退款',12.34,'4399游戏']]);
});

test('flags both neighbors at ten minutes, sorts by judgment then time, sums only high suspicion', async () => {
  const times = ['05:59:59','12:00:00','12:10:00','12:20:00','12:30:01','21:59:59','22:00:00'];
  const dates = times.map(t => `2026-01-${t === '22:00:00' ? '03' : '02'} ${t}`);
  const result = await analyzeFile(csv([headers,...dates.map(交易时间 => row({交易时间,商品:'4399游戏',支付方式:'零钱通'}))]));
  const group = result.groups[0];
  assert.deepEqual(result.total,{count:5,amount:61.70});
  assert.deepEqual([group.count,group.amount],[5,61.7]);
  assert.deepEqual(group.rows.map(r => [r.交易时间,r.判断,...r.加重标记]),[
    [dates[6],'高度疑似','深夜支出'],[dates[3],'高度疑似','短时连扣'],[dates[2],'高度疑似','短时连扣'],[dates[1],'高度疑似','短时连扣'],[dates[0],'高度疑似','深夜支出'],[dates[5],'待核对'],[dates[4],'待核对']]);
});

test('recognizes only exact standard tiers, with cent-accurate totals and independent files', async () => {
  const amounts = ['¥6.00','30','68','128','328','648','9.9','19.90','49.9','6.01','￥1,648.00'];
  const detailed = csv([headers,...amounts.map((a,i) => row({交易时间:`2026-01-${String(i+1).padStart(2,'0')} 09:00:00`,交易对方:'4399游戏','金额(元)':a}))]);
  const [result, other] = await Promise.all([analyzeFile(detailed),analyzeFile(csv([headers]))]);
  assert.deepEqual(result.total,{count:9,amount:1287.7});
  assert.deepEqual(result.groups[0].rows.map(r => r.加重标记),[...Array.from({length:9},() => ['标准档位']),[],[]]);
  assert.deepEqual(other.total,{count:0,amount:0});
});

test('reads spreadsheet date cells as statement wall time, independently of cell display format', async () => {
  const {utils,write} = await import('../vendor/xlsx.mjs');
  const sheet = utils.aoa_to_sheet([headers,row({交易时间:46024.9375,商品:'4399游戏'})]);
  sheet.A2.z = 'yyyy/m/d h:mm AM/PM';
  const wb = utils.book_new();
  utils.book_append_sheet(wb,sheet,'账单');
  const result = await analyzeFile(new File([write(wb,{type:'array',bookType:'xlsx'})],'账单.xlsx'));
  assert.equal(result.groups[0].rows[0].交易时间,'2026-01-02 22:30:00');
  assert.deepEqual(result.groups[0].rows[0].加重标记,['深夜支出']);
});

test('uses exact numeric XLSX amount despite rounded display', async () => {
  const {utils,write} = await import('../vendor/xlsx.mjs');
  const sheet = utils.aoa_to_sheet([headers,row({商品:'4399游戏','金额(元)':6.01})]);
  sheet.F2.z = '0';
  const wb = utils.book_new();
  utils.book_append_sheet(wb,sheet,'对账');
  const result = await analyzeFile(new File([write(wb,{type:'array',bookType:'xlsx'})],'对账.xlsx'));
  assert.equal(result.groups[0].rows[0].金额,6.01);
  assert.deepEqual(result.groups[0].rows[0].加重标记,[]);
  assert.deepEqual(result.total,{count:0,amount:0});
});

test('blank nickname never consumes the next metadata line', async () => {
  const result = await analyzeFile(csv([['微信昵称：'],['起始时间：[2026-01-01] 终止时间：[2026-01-02]'],headers]));
  assert.equal(result.ok,true);
  assert.equal(result.nickname,'');
  assert.equal(result.hasAccount,false);
  assert.match(result.period,/2026-01-01.*2026-01-02/);
});

test('refunds participate in the ten-minute window but not category or overall totals', async () => {
  const result = await analyzeFile(csv([headers,row({商品:'4399游戏'}),row({商品:'4399游戏',当前状态:'已退款',交易时间:'2026-01-02 12:10:00','金额(元)':'45'})]));
  const group = result.groups[0];
  assert.deepEqual(group.rows.map(r => [r.判断,...r.加重标记]),[['高度疑似','短时连扣']]);
  assert.deepEqual(result.refunds.map(r => [r.判断,r.金额,...r.加重标记]),[['已退款',45,'短时连扣']]);
  assert.deepEqual([group.count,group.amount],[1,12.34]);
  assert.deepEqual(result.total,{count:1,amount:12.34});
});

test('a matched malformed amount rejects the whole statement rather than hiding a row', async () => {
  for (const 当前状态 of ['支付成功','已部分退款']) {
    const result = await analyzeFile(csv([headers,row({商品:'4399游戏','金额(元)':'6'}),row({商品:'4399游戏','金额(元)':'不详',当前状态})]));
    assert.equal(result.ok,false);
    assert.match(result.message,/金额/);
    assert.deepEqual(result.total,{count:0,amount:0});
    assert.deepEqual(result.groups.flatMap(g => g.rows),[]);
    assert.deepEqual(result.refunds,[]);
  }
  assert.equal((await analyzeFile(csv([headers,row({'金额(元)':'不详'})]))).ok,true);
});

test('rejects files above 32 MiB before reading, but accepts the exact limit', async () => {
  const source = csv([headers]);
  let reads = 0;
  const sized = size => ({name:source.name,size,arrayBuffer() { reads++; return source.arrayBuffer(); }});
  const limit = 32*1024*1024;
  const rejected = await analyzeFile(sized(limit+1));
  assert.equal(reads,0);
  assert.equal(rejected.ok,false);
  assert.match(rejected.message,/32\s*MiB/i);
  assert.deepEqual(rejected.total,{count:0,amount:0});
  assert.equal((await analyzeFile(sized(limit))).ok,true);
  assert.equal(reads,1);
});

test('reads an Alipay personal CSV by header and applies existing expense rules', async () => {
  const fields = ['交易时间','交易分类','交易对方','对方账号','商品说明','收/支','金额','收/付款方式','交易状态','交易订单号','商家订单号','备注'];
  const expense = ['2026/11/6 22:39','数码娱乐','合成商户','合成账号','miHoYo Games, 合成商品','支出','6','余额','交易成功','000123456789012345678','000002',''];
  const withDirection = direction => expense.map((value,index) => index === 5 ? direction : value);
  const result = await analyzeFile(csv([['导出信息：'],['姓名：'],['支付宝账户：'],
    ['起始时间：[2026-11-01 00:00:00]    终止时间：[2026-11-24 23:59:59]'],
    ['不计收支：1笔'],fields,expense,withDirection('收入'),withDirection('不计收支')], '支付宝账单.csv'));
  assert.equal(result.ok,true);
  assert.equal(result.source,'支付宝');
  assert.equal(result.hasAccount,false);
  assert.equal(result.period,'2026-11-01 00:00:00 至 2026-11-24 23:59:59');
  assert.deepEqual(result.total,{count:1,amount:6});
  assert.deepEqual(result.groups[0].rows,[{交易时间:'2026/11/6 22:39',交易类型:'数码娱乐',交易对方:'合成商户',商品:'miHoYo Games, 合成商品',金额:6,支付方式:'余额',当前状态:'交易成功',交易单号:'000123456789012345678',商户单号:'000002',品类:'游戏充值',判断:'高度疑似',加重标记:['深夜支出','标准档位'],对上的词:['miHoYo Games']}]);
});

test('Alipay masking removes identifiers and keeps the CSV usable for screening', async () => {
  const {anonymizeStatementInMemory} = await import('../mask-app.mjs');
  const {anonymizeStatement} = await import('../mask_statement.mjs');
  const fields = ['交易时间','交易分类','交易对方','对方账号','商品说明','收/支','金额','收/付款方式','交易状态','交易订单号','商家订单号','备注'];
  const expense = ['2026/11/6 22:39','数码娱乐','合成商户','private@example.test','miHoYo Games, "合成"\n商品','支出','6','储蓄卡(9876)','交易成功','000123456789012345678','000002','=合成文本'];
  const transfer = [expense[0],'转账红包','合成个人','合成账号','转账','收入','10','余额','交易成功',expense[9],'/',''];
  const input = await csv([['姓名：合成姓名'],['支付宝账户：合成主账号'],fields,expense,transfer]).arrayBuffer();
  const {outputBuffer,stats} = anonymizeStatementInMemory(input,false);
  assert.deepEqual(Buffer.from(outputBuffer),anonymizeStatement(Buffer.from(input),false));
  const output = new TextDecoder().decode(outputBuffer);
  for (const token of ['合成姓名','合成主账号','private@example.test','9876','合成个人','合成账号',expense[9]]) {
    assert.equal(output.includes(token),false);
    assert.equal(JSON.stringify(stats.sampleRows).includes(token),false);
  }
  assert.equal(stats.totalRows,2);
  assert.equal(stats.sampleRows[0].maskedTx,stats.sampleRows[1].maskedTx);
  assert.ok(output.includes("'=合成文本"));
  const result = await analyzeFile(new File([outputBuffer],'脱敏.csv'));
  assert.equal(result.source,'支付宝');
  assert.deepEqual(result.total,{count:1,amount:6});
  assert.equal(result.groups[0].rows[0].商品,expense[4]);
  assert.equal(result.groups[0].rows[0].商户单号,'MCH-000001');
  assert.throws(() => anonymizeStatement(new TextEncoder().encode('无法识别,不能输出'),false),/表头/);
});

test('WeChat can still be masked and screened in CSV and XLSX formats', async () => {
  const {anonymizeStatementInMemory} = await import('../mask-app.mjs');
  const {utils,write} = await import('../vendor/xlsx.mjs');
  const rows = [['微信昵称：[合成姓名]'],headers,row({商品:'4399游戏'})];
  const wb = utils.book_new();
  utils.book_append_sheet(wb,utils.aoa_to_sheet(rows),'账单');
  for (const [data,isXlsx] of [[await csv(rows).arrayBuffer(),false],[write(wb,{type:'array',bookType:'xlsx'}),true]]) {
    const {outputBuffer} = anonymizeStatementInMemory(data,isXlsx);
    const result = await analyzeFile(new File([outputBuffer],isXlsx ? '脱敏.xlsx' : '脱敏.csv'));
    assert.equal(result.source,'微信');
    assert.equal(result.nickname,'用户***');
    assert.equal(result.groups[0].rows[0].交易单号,'TX-000001');
  }
});

test('rejects unsupported or unrecognizable files without evidence', async () => {
  for (const file of [null,csv([headers],'证明.pdf'),csv([headers.slice(0,-1),row()]),new File(['not a workbook'],'假.xlsx')]) {
    const result = await analyzeFile(file);
    assert.equal(result.ok,false);
    assert.match(result.message,/可识别的个人对账文件/);
    assert.deepEqual(result.total,{count:0,amount:0});
    assert.deepEqual(result.coverage,coverage);
    assert.deepEqual(result.refunds,[]);
    assert.deepEqual(result.groups,categories.map(name => ({name,count:0,amount:0,rows:[]})));
  }
});

test('脱敏覆盖商品说明和备注括号里 5 位以上的数字', async () => {
  const {anonymizeStatementInMemory} = await import('../mask-app.mjs');
  const {utils,write,read} = await import('../vendor/xlsx.mjs');
  const rows = [['微信昵称：[合成姓名]'],headers,
    row({'交易对方':'哔哩哔哩弹幕网','商品':'哔哩哔哩B币充值(为1309209453购买)','备注':'订单(2026)已支付，编号(12345)，数量(12)'})];
  const source = csv(rows);
  const {outputBuffer:wechatCsv} = anonymizeStatementInMemory(await source.arrayBuffer(), false);
  const csvText = new TextDecoder().decode(wechatCsv);
  assert.equal(csvText.includes('1309209453'),false);
  assert.ok(csvText.includes('(为**********购买)'));
  assert.ok(csvText.includes('订单(2026)已支付'));
  assert.ok(csvText.includes('编号(*****)'));
  assert.ok(csvText.includes('数量(12)'));
  assert.ok(csvText.includes('哔哩哔哩弹幕网'));
  const wb = utils.book_new();
  utils.book_append_sheet(wb,utils.aoa_to_sheet(rows),'账单');
  const {outputBuffer:xlsx} = anonymizeStatementInMemory(write(wb,{type:'array',bookType:'xlsx'}), true);
  const out = read(xlsx,{type:'array'});
  const cells = utils.sheet_to_json(out.Sheets[out.SheetNames[0]],{header:1,raw:false,defval:''});
  const record = cells.find(line => line.includes('哔哩哔哩弹幕网'));
  assert.ok(record);
  const recordText = record.join('\n');
  assert.equal(recordText.includes('1309209453'),false);
  assert.ok(recordText.includes('哔哩哔哩B币充值(为**********购买)'));
  assert.ok(recordText.includes('订单(2026)已支付'));
  assert.ok(recordText.includes('编号(*****)'));
  assert.ok(recordText.includes('数量(12)'));
});

test('支付宝商品说明和备注括号里 5 位以上的数字也会打码', async () => {
  const {anonymizeStatementInMemory} = await import('../mask-app.mjs');
  const fields = ['交易时间','交易分类','交易对方','对方账号','商品说明','收/支','金额','收/付款方式','交易状态','交易订单号','商家订单号','备注'];
  const expense = ['2026/11/6 22:39','数码娱乐','哔哩哔哩弹幕网','','哔哩哔哩B币充值(为1309209453购买)','支出','6','余额','交易成功','000123456789012345678','000002','备注(2026)，编号(12345)，数量(12)'];
  const {outputBuffer} = anonymizeStatementInMemory(await csv([fields,expense],'支付宝账单.csv').arrayBuffer(), false);
  const text = new TextDecoder().decode(outputBuffer);
  assert.equal(text.includes('1309209453'),false);
  assert.ok(text.includes('(为**********购买)'));
  assert.ok(text.includes('备注(2026)'));
  assert.ok(text.includes('编号(*****)'));
  assert.ok(text.includes('数量(12)'));
});
