import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm, access } from 'node:fs/promises';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

async function browser() {
  for (const path of [process.env.CHROME_BIN, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/chromium','/usr/bin/google-chrome','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean)) {
    try { await access(path); return path; } catch { /* try next installed browser */ }
  }
}

function exercise(renderResult) {
  const groups = ['游戏充值','卡牌盲盒','视频应用充值','二手交易'].map(name => ({name,count:0,amount:0,rows:[]}));
  renderResult(document.getElementById('results'), {
    source:'微信', hasAccount:true, nickname:'合成账户', period:'2026-01-01 至 2026-01-31',
    total:{count:0,amount:0}, unclear:[], refunds:[], groups,
    message:'这份对账文件里没有发现疑似支出。规则没覆盖到的消费不会出现在清单里。',
    platformRecharges:[{name:'B站', url:'https://pay.bilibili.com/pay-v2-web/bcoin_record', currencyLabel:'B 币或电池',
      steps:['用要核对的账号登录 B 站。','打开交易记录页，设好要核对的时间范围。','看商品名称和消费渠道，确认是直播打赏、个性装扮还是充电。'],
      rows:[{'交易时间':'2026-01-02 12:00:00','交易对方':'上海宽娱数码科技有限公司','商品':'[哔哩哔哩直播]电池（bili_000购买）','金额(元)':'6.00'}]},
      {name:'抖音', url:'', currencyLabel:'钻石',
      steps:['打开抖音 App，进入「我的钱包」或「我的钻石」。','查看「钻石明细」，对照充值和消耗。','区分直播打赏、专属会员和其他用途；充值本身不说明已经送礼。'],
      rows:[{'交易时间':'2026-12-05 17:58:00','交易对方':'抖音','商品':'钻石充值','金额(元)':'1'}]}],
  });
  const body = document.body.textContent;
  const link = document.querySelector('#results a');
  const fail = message => { throw Error(message); };
  if (!body.includes('看到虚拟货币充值')) fail('guide heading missing');
  if (!body.includes('B 币或电池')) fail('currency label missing');
  if (!body.includes('打开 B站交易记录页')) fail('guide link missing');
  if (link.getAttribute('href') !== 'https://pay.bilibili.com/pay-v2-web/bcoin_record') fail('guide href');
  if (!body.includes('抖音') || !body.includes('钻石充值')) fail('douyin guide missing');
  if (body.includes('打开 抖音交易记录页')) fail('douyin should not render a link');
  if (document.querySelectorAll('#results a').length !== 1) fail('only B站 should have a link');
  if (document.getElementById('review')) fail('station section should be gone');
  if (document.documentElement.scrollWidth > innerWidth) fail('page overflow');
  document.body.textContent = 'GUIDE_OK';
}

test('手机宽度下结果页显示虚拟货币充值指引', async t => {
  const binary = await browser(); if(!binary) return t.skip('Set CHROME_BIN to a Chromium browser');
  const profile = await mkdtemp(join(tmpdir(),'jigger-guide-'));
  const paths = new Set(['/styles.css','/results.mjs','/vendor/xlsx.mjs']);
  const server = createServer(async(req,res) => {
    const pathname = req.url.split('?')[0];
    try {
      const data = pathname==='/' ? (await readFile(new URL('../index.html',import.meta.url),'utf8')).replace(/<script defer src="\.\/app\.bundle\.js(?:\?[^"]*)?"><\/script>/,'<script type="module" src="/exercise.mjs"></script>') : pathname==='/exercise.mjs' ? `import {renderResult} from '/results.mjs'; try { (${exercise})(renderResult); document.body.textContent='GUIDE_OK'} catch(e){document.body.textContent='GUIDE_FAILED: '+e.message}` : paths.has(pathname) ? await readFile(new URL('..'+pathname,import.meta.url)) : null;
      res.writeHead(data===null?404:200,{'content-type':(pathname==='/'?'text/html':pathname.endsWith('.css')?'text/css':'text/javascript')+'; charset=utf-8'});res.end(data);
    } catch {res.writeHead(404);res.end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try {
    const {stdout} = await promisify(execFile)(binary,['--headless','--disable-gpu','--disable-background-networking','--no-first-run',`--user-data-dir=${profile}`,'--window-size=390,844','--dump-dom',`http://127.0.0.1:${server.address().port}/`],{timeout:25000,maxBuffer:2**21});
    assert.equal(stdout.match(/<body>(GUIDE_[^<]+)/)?.[1], 'GUIDE_OK');
  } finally {server.close(); await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:150});}
});
