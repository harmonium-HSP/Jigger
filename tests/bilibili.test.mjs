import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBili } from '../analysis/bilibili.mjs';

const sample = ['2024-02-29 08:15:03', '000123', '直播礼物', '6.50元', '—', '微信', '支付成功'];
const line = (changes = {}) => sample.map((value, i) => changes[i] ?? value).join('\t');

test('无头 TSV 保留单号、单位和明确商品用途', () => {
  assert.deepEqual(parseBili(line()), { rows: [{ time: sample[0], order: '000123', product: '直播礼物', paid: '6.50', coins: '—', channel: '微信', status: '支付成功', category: '直播打赏' }], errors: [], warnings: [] });
});

test('乱序表头、跨行时间、空单号在原位读取', () => {
  const data = '商品名称\t实付金额（元）\t订单号\t交易时间\t支付渠道\tB币数量\t订单状态\r\n个性装扮\t¥2.30\t\t2024-02-29\r\n08:15:03\t微信\t0 B币\t已退款';
  const result = parseBili(data);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.rows[0], { time: sample[0], order: '', product: '个性装扮', paid: '2.30', coins: '0', channel: '微信', status: '已退款', category: '未计入' });
});

test('拒绝不合法日期、时间、金额和错列，不影响其他行', () => {
  const bad = [line({0:'2023-02-29 12:00:00'}), line({0:'2024-04-31 12:00:00'}), line({0:'2024-01-01 24:00:00'}), line({3:'6e2'}), line({3:'1.234'}), line({4:'2元'}), line({3:'12abc'}), line()+'\t多余列'];
  const result = parseBili([...bad, line()].join('\n'));
  assert.equal(result.errors.length, bad.length);
  assert.deepEqual(result.rows, parseBili(line()).rows);
});

test('相同订单只留一笔，冲突订单不静默采信，空单号逐笔保留', () => {
  const blank = line({1:''});
  const repeated = parseBili([line(), line(), blank, blank].join('\n'));
  assert.deepEqual(repeated.rows.map(r => r.order), ['000123', '', '']);
  assert.match(repeated.warnings.join(' '), /重复/);
  const conflicting = parseBili([line(), line({3:'7'}), line(), blank].join('\n'));
  assert.match([...conflicting.errors, ...conflicting.warnings].join(' '), /冲突/);
  assert.deepEqual(conflicting.rows.map(r => r.order), ['']);
});

test('明确用途与未明充值分开，非目标消费不标记为三类', () => {
  const category = product => parseBili(line({2:product})).rows[0]?.category;
  assert.equal(category('给UP主充电'), '博主打赏（充电）');
  assert.equal(category('B币充值'), '用途未明');
  for (const product of ['会员购 直播礼物模型','直播礼物制作课程','大会员','付费内容','商城充电器','直播门票']) {
    assert.ok(!['直播打赏','博主打赏（充电）','个性装扮'].includes(category(product)));
  }
  assert.equal(parseBili(line({6:'支付失败'})).rows[0].status, '支付失败');
});

test('无效输入和不完整表头给出可读诊断', () => {
  for (const text of [null, {}, '', '订单号\t商品名称', '一列']) {
    const result = parseBili(text);
    assert.deepEqual(result.rows, []);
    assert.equal(typeof result.errors[0], 'string');
  }
});

test('无头数据里的普通字段与表头同名仍可解析', () => {
  assert.equal(parseBili(line({2:'商品',5:'渠道'})).rows.length, 1);
});

test('万笔无单号合成记录不互相覆盖', () => {
  const blank = line({1:'', 2:'头像挂件✨'});
  const result = parseBili(Array(10000).fill(blank).join('\n'));
  assert.equal(result.rows.length, 10000);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.warnings, []);
});

const official = '消费时间\t订单号\t商品名称\t支付金额\t消费B币\t消费渠道\t订单状态';
test('官方七列识别并报告只有表头', () => {
  assert.deepEqual(parseBili(`${official}\n${line()}`), parseBili(line()));
  assert.match(parseBili(official + '\n\n').errors.join(' '), /没有订单记录/);
});

test('内容付费与付费课程优先排除，不因直播或打赏单词推断送礼', () => {
  const category = product => parseBili(line({2:product})).rows[0].category;
  for (const item of ['直播送礼 · 内容付费','直播礼物 · 付费课程']) assert.equal(category(item), '非目标消费');
  for (const item of ['直播间消费','打赏','直播间购物','直播间门票']) assert.notEqual(category(item), '直播打赏');
  assert.equal(category('直播打赏'), '直播打赏');
});

test('退款保留有符号金额和币，未退款、失败和普通消费不允许负数', () => {
  const refund = parseBili(line({3:'-6.50元',4:'-2 B币',6:'已退款'}));
  assert.deepEqual(refund.errors, []);
  assert.equal(refund.rows[0].paid, '-6.50');
  assert.equal(refund.rows[0].coins, '-2');
  for (const status of ['支付成功','未退款','退款失败']) {
    for (const key of [3,4]) assert.equal(parseBili(line({[key]:'-2',6:status})).errors.length, 1);
  }
});

test('缺少消费渠道或两种金额均缺失时拒绝该行，零金额不是缺失', () => {
  for (const changes of [{5:''},{5:'—'},{3:'',4:'—'}]) assert.equal(parseBili(line(changes)).errors.length, 1);
  assert.equal(parseBili(line({3:'—',4:'0'})).rows[0].coins, '0');
});

test('无秒时间既可单行也可跨行，保留原有时间精度', () => {
  for (const separator of [' ','\n']) {
    assert.equal(parseBili(line({0:`2024-02-29${separator}08:15`})).rows[0]?.time, '2024-02-29 08:15');
  }
  assert.equal(parseBili(line({0:'2024-02-29 08:60'})).errors.length, 1);
});

test('原文模式保留首笔的七列与跨行时间，规范化去重不影响后续原文', () => {
  const labels = ['order','商品名称','支付金额','消费B币','消费渠道','订单状态','消费时间'];
  const first = [' 001 ','直播礼物','6.00元','0','微信','支付成功','"2024-02-29\n08:15"'];
  const duplicate = ['001','直播礼物','¥6.00','0','微信','支付成功','2024-02-29 08:15'];
  const next = ['',' 装扮 ','6 B币','0','微信','已退款','2024-02-29 08:26'];
  const text = [labels,first,duplicate,next,next].map(cells => cells.join('\t')).join('\r\n');
  const result = parseBili(text,{includeOriginal:true});
  assert.deepEqual(result.errors,[]);
  assert.equal(result.warnings.length,1);
  assert.deepEqual(result.rows.map(row => row.original),[first,next,next].map(raw => labels.map((label,i) => [label,raw[i]])));
  assert.deepEqual(result.rows.map(({original,...normalized}) => normalized),parseBili(text).rows);
});

test('只有明示成功才归类；同一商品的其他状态保留但未计入', () => {
  for (const status of ['支付失败','已取消','处理中','未知','支付成功（已退款）','部分退款','未支付成功']) {
    const [row] = parseBili(line({6:status})).rows;
    assert.equal(row.status,status);
    assert.equal(row.category,'未计入',status);
  }
});

test('用途取自完整商品或渠道；不把标题、充值和冲突当成用途', () => {
  const category = (product,channel) => parseBili(line({2:product,5:channel})).rows[0].category;
  for (const [channel,expected] of [['直播送礼','直播打赏'],['个性装扮','个性装扮'],['UP主充电','博主打赏（充电）']]) {
    assert.equal(category('订单商品',channel),expected);
  }
  for (const title of ['直播送礼指南','个性装扮指南','UP主充电器']) assert.equal(category(title,'微信'),'用途未明');
  assert.equal(category('直播礼物','个性装扮'),'用途未明');
  assert.equal(category('B币充值','直播送礼'),'用途未明');
  assert.equal(category('直播送礼入门电子书','微信'),'非目标消费');
  assert.equal(category('电子书','直播送礼'),'非目标消费');
  assert.equal(category('直播礼物','内容付费'),'非目标消费');
});

test('状态列存在但为空时保留整批，真正缺列仍报错', () => {
  const blank = line({1:'002',6:''});
  const result = parseBili([line(),blank].join('\n'),{includeOriginal:true});
  assert.deepEqual(result.errors,[]);
  assert.deepEqual(result.rows.map(row => row.category),['直播打赏','未计入']);
  assert.deepEqual(result.rows[1].original.at(-1),['订单状态','']);
  assert.equal(parseBili(blank.slice(0,-1)).errors.length,1);
});

test('只有明确支付或交易成功、已付款以及官方成功状态可计入', () => {
  for (const status of ['成功','交易成功','支付成功','付款成功','已支付','已付款']) {
    assert.equal(parseBili(line({6:status})).rows[0].category,'直播打赏',status);
  }
  for (const status of ['已完成','交易完成','消费成功']) {
    assert.equal(parseBili(line({6:status})).rows[0].category,'未计入',status);
  }
});

test('网页七行可连续复制，长单号、空字段、原文和去重均保持对齐', () => {
  const id = '0000000000000000000000000000123456';
  const one = [sample[0], id, ' 虚构商品 ', '¥6.50', '', '虚构渠道', '支付成功'];
  const two = [sample[0], '', '虚构商品乙', '', '2 B币', '虚构渠道乙', ''];
  for (const heading of [[], official.split('\t')]) {
    const text = ['', ...heading, ...one, ...one, '', ...two].join('\r\n');
    const result = parseBili(text, {includeOriginal:true});
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.rows.map(r => [r.order,r.coins,r.status]), [[id,'—','支付成功'],['','2','']]);
    assert.deepEqual(result.rows.map(r => r.original.map(([,v]) => v)), [one,two]);
    assert.equal(result.warnings.length, 1);
  }
});

test('网页残段、空渠道和错序表头均报错', () => {
  const record = sample.join('\n');
  for (const bad of [sample.slice(0,6), sample.with(5,''), ['订单号','时间',...official.split('\t').slice(2)]]) {
    assert.ok(parseBili([record,...bad].join('\n')).errors.length);
  }
  assert.match(parseBili(official.replaceAll('\t','\n')).errors.join(' '), /没有订单记录/);
});
