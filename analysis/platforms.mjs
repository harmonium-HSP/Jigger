// 现金账单里能识别的平台虚拟货币充值。它只触发查看站内用途的指引，不进入证据清单。
// 目前覆盖 B 站、抖音、斗鱼；新增平台时在 platforms 里加一条。
const platforms = [
  {
    name: 'B站',
    url: 'https://pay.bilibili.com/pay-v2-web/bcoin_record',
    currencyLabel: 'B 币或电池',
    merchant: /哔哩哔哩|bilibili|宽娱/i, // 实测账单也会写「哔哩哔哩弹幕网」
    currency: /B\s*币|电池/i,
    steps: [
      '用要核对的账号登录 B 站。',
      '打开交易记录页，设好要核对的时间范围。',
      '看商品名称和消费渠道，确认是直播打赏、个性装扮还是充电。',
    ],
  },
  {
    name: '抖音',
    url: '',
    currencyLabel: '钻石',
    merchant: /^抖音$/,
    currency: /钻石|抖币/i, // 旧账单可能还写「抖币」
    steps: [
      '打开抖音 App，进入「我的钱包」或「我的钻石」。',
      '查看「钻石明细」，对照充值和消耗。',
      '区分直播打赏、专属会员和其他用途；充值本身不说明已经送礼。',
    ],
  },
  {
    name: '斗鱼',
    url: '',
    currencyLabel: '鱼翅',
    merchant: /斗鱼直播/,
    currency: /鱼翅/,
    steps: [
      '打开斗鱼 App，进入「我的 → 我的账户」。',
      '查看礼物或消费记录，区分鱼丸、鱼翅和其他项目。',
      '确认鱼翅是否用于礼物或贵族；充值本身不说明已经打赏。',
    ],
  },
];

const text = value => String(value ?? '').normalize('NFKC');

export function platformRecharges(records) {
  const groups = new Map();
  for (const record of records) {
    if (record['收/支'] !== '支出') continue;
    if (/退款|退还/.test(record['当前状态'] || '')) continue;
    const merchant = text(record['交易对方']);
    const product = text(record['商品']);
    for (const platform of platforms) {
      if (!platform.merchant.test(merchant) && !platform.merchant.test(product)) continue;
      if (!platform.currency.test(product)) continue;
      if (!groups.has(platform.name)) {
        groups.set(platform.name, {
          name: platform.name, url: platform.url, currencyLabel: platform.currencyLabel,
          steps: platform.steps, rows: [],
        });
      }
      groups.get(platform.name).rows.push(record);
    }
  }
  return [...groups.values()];
}
