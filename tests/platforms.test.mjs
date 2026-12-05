import test from 'node:test';
import assert from 'node:assert/strict';
import { platformRecharges } from '../analysis/platforms.mjs';

const record = (fields = {}) => ({
  '交易时间':'2026-01-02 12:00:00','交易类型':'商户消费','交易对方':'上海宽娱数码科技有限公司',
  '商品':'[哔哩哔哩直播]电池（bili_000购买）','收/支':'支出','金额(元)':'6.00','支付方式':'零钱',
  '当前状态':'支付成功','交易单号':'1','商户单号':'2','备注':'/',...fields
});

test('B站虚拟货币充值合并为一组', () => {
  const groups = platformRecharges([record(), record({'商品':'B币充值'})]);
  assert.equal(groups.length,1);
  assert.equal(groups[0].name,'B站');
  assert.equal(groups[0].url,'https://pay.bilibili.com/pay-v2-web/bcoin_record');
  assert.equal(groups[0].rows.length,2);
});

test('直接购买服务、无关商户、收入与退款都不触发', () => {
  for (const fields of [
    {'商品':'个性装扮'},
    {'商品':'充电'},
    {'交易对方':'便利店','商品':'电池'},
    {'收/支':'收入'},
    {'当前状态':'已退款'},
  ]) assert.deepEqual(platformRecharges([record(fields)]),[],JSON.stringify(fields));
});

test('B 币的大小写和空格都能识别', () => {
  assert.equal(platformRecharges([record({'商品':'b 币充值'})]).length,1);
});

test('脱敏账单里的哔哩哔哩弹幕网也能识别', () => {
  const groups = platformRecharges([record({
    '交易对方':'哔哩哔哩弹幕网',
    '商品':'哔哩哔哩B币充值(为1309209453购买)',
    '金额(元)':'1',
  })]);
  assert.equal(groups.length,1);
  assert.equal(groups[0].rows[0]['交易对方'],'哔哩哔哩弹幕网');
});

test('抖音钻石充值和抖音电商商家分开', () => {
  const groups = platformRecharges([record({'交易对方':'抖音','商品':'钻石充值','金额(元)':'1'})]);
  assert.equal(groups.length,1);
  assert.equal(groups[0].name,'抖音');
  assert.equal(groups[0].currencyLabel,'钻石');
  assert.deepEqual(platformRecharges([record({
    '交易对方':'抖音电商商家',
    '商品':'抖音App-良品铺子鸡肉虾仁肠5...(6931596884494155652)',
    '金额(元)':'49.9',
  })]),[]);
});

test('斗鱼鱼翅充值识别为索引', () => {
  const groups = platformRecharges([record({'交易对方':'斗鱼直播','商品':'斗鱼直播-1鱼翅（诚***2）','金额(元)':'1'})]);
  assert.equal(groups.length,1);
  assert.equal(groups[0].name,'斗鱼');
  assert.equal(groups[0].currencyLabel,'鱼翅');
});
