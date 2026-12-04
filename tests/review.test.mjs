import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm, access } from 'node:fs/promises';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Run against the actual page at phone width, without a framework or network dependency.
async function browser() {
  for (const path of [process.env.CHROME_BIN, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/chromium','/usr/bin/google-chrome','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean)) {
    try { await access(path); return path; } catch { /* try next installed browser */ }
  }
}
function exercise(mountReview) {
  const el = id => document.getElementById(id);
  const check = (condition, message) => { if (!condition) throw Error(message); };
  let clears = 0;
  const review = mountReview(() => clears++);
  const draft = text => { el('review-text').value = text; el('review-text').dispatchEvent(new Event('input')); };
  const click = id => el(id).click();
  const pick = id => { el(id).selectedIndex = 1; el(id).dispatchEvent(new Event('change')); };
  const a = '2024-02-29 08:15:03\t001\t直播礼物\t6.00元\t6 B币\t微信\t支付成功';
  const b = a.replace('001','002').replace('直播礼物','B币充值').replace('08:15','08:25');
  const webA = a.replace('001','00000000000000000000001').split('\t');
  draft([...webA, ...b.split('\t')].join('\n')); click('review-preview');
  check(Array.from(el('review-table').querySelectorAll('tbody tr:first-child td'), cell => cell.textContent).join('\t') === webA.join('\t'), 'original seven-line fields');
  check(el('bili-select').options.length === 1, 'draft is not committed');
  click('review-confirm'); pick('bili-select');
  check(el('bili-detail').textContent.includes(webA[1]), 'confirmed long order id');
  draft(a+'\n'+webA.join('\n')); click('review-preview');
  check(el('review-confirm').disabled, 'mixed formats block confirmation');
  click('clear-bili');
  draft(a+'\n'+b); click('review-preview');
  check(el('review-table').querySelectorAll('tbody tr').length===2,'seven-column preview');
  check(!el('bili-select').value,'preview must not select');
  click('review-confirm'); pick('bili-select');
  check(el('bili-detail').textContent.includes('视频应用充值') && el('bili-detail').textContent.includes('6.00元'),'original detail and purpose');
  check(el('review-hint').textContent.includes('10 分钟'),'inclusive short interval');
  check(!el('cash-detail').textContent,'no automatic cash selection');
  review.setCash('支付宝',[{'交易时间':'2024-02-29 08:15:03','收/支':'支出','金额(元)':'6','商品':'虚构商品','交易订单号':'现金编号'}]); pick('cash-select');
  check(el('cash-detail').textContent.includes('虚构商品') && el('cash-detail').textContent.includes('元'),'cash source and units');
  check(el('cash-detail').textContent.includes('商品说明'),'支付宝 original field label');
  for(const invalid of ['', a+'\n坏行', a+'\t多列']) {
    draft(invalid); click('review-preview'); check(el('review-confirm').disabled,'errors block confirmation'); click('review-cancel');
    check(el('bili-detail').textContent.includes('直播礼物'),'retain committed detail');
  }
  draft(b); click('review-preview'); draft(a); check(el('review-confirm').disabled,'editing invalidates preview');
  click('review-preview'); click('review-confirm'); check(!el('bili-detail').textContent && !!el('cash-detail').textContent,'replace only selected side');
  pick('bili-select'); click('clear-cash'); check(clears===1 && !el('cash-detail').textContent && !!el('bili-detail').textContent,'clear cash only');
  review.setCash('微信',[{'收/支':'支出','商品':'现金记录'}]); pick('cash-select'); click('clear-bili');
  check(!!el('cash-detail').textContent && !el('bili-detail').textContent,'clear site only');
  draft(a); click('review-preview'); click('clear-all');
  check(clears===2 && !el('cash-detail').textContent && !el('review-text').value && !el('review-table').textContent,'clear everything');
  const reordered = '商 品 名\t时间\t交 易 单 号\t支付金额\t消费B币\t消费渠道\t订单状态';
  const rawLine = '虚构  商品\t2024-02-29\n08:15\t\t¥6.50\t0 B币\t微信\t支付成功';
  draft(reordered+'\n'+rawLine); click('review-preview');
  check(el('review-table').querySelector('th')?.textContent==='商 品 名','original reordered headers');
  check(el('review-table').scrollWidth>el('review-table').clientWidth,'table scrolls inside phone viewport');
  click('review-confirm'); pick('bili-select');
  check(el('bili-detail').textContent.includes('¥6.50') && el('bili-detail').textContent.includes('虚构  商品'),'raw reordered fields');
  check(!el('review-hint').textContent,'single order is not a burst');
  const headers = 'order\t商品名称\t支付金额\t消费B币\t消费渠道\t订单状态\t消费时间';
  const first = 'a\t直播礼物\t6\t0\t微信\t支付成功\t2024-02-29\n08:10';
  const last = 'b\t头像挂件\t6 B币\t0\t微信\t已退款\t2024-02-29 08:11';
  draft([headers,first,first,last].join('\n')); click('review-preview');
  check(!el('review-confirm').disabled,'explicit B币 payment is valid');
  check(el('review-table').querySelectorAll('tbody tr').length===2,'preview matches accepted orders');
  check(!el('review-status').textContent.includes('支付金额以元计'),'no inferred payment unit');
  click('review-confirm'); el('bili-select').selectedIndex=2; el('bili-select').dispatchEvent(new Event('change'));
  check(el('bili-detail').textContent.includes('头像挂件') && el('bili-detail').textContent.includes('6 B币'),'deduplicated original fields stay aligned');
  check(!el('bili-detail').textContent.includes('视频应用充值'),'refund not presented as target spending');
  check(!el('review-hint').textContent,'refund inside window and duplicates do not trigger hint');
    for (const status of ['已退款','未知','已取消','支付失败','','已完成','交易完成']) {
    draft(a+'\n'+b.replace('支付成功',status)); click('review-preview'); click('review-confirm');
    check(el('bili-select').options.length===3 && !el('review-text').value,'both orders confirmed: '+status);
    el('bili-select').selectedIndex=2; el('bili-select').dispatchEvent(new Event('change'));
    check(el('bili-select').selectedOptions[0].textContent.includes('未计入'),'excluded option: '+status);
    check(el('bili-detail').lastChild.textContent==='未计入' && !el('review-hint').textContent,'excluded detail and hint: '+status);
  }
  for (const [item,purpose] of [['直播礼物','直播打赏'],['头像挂件','个性装扮'],['给UP主充电','博主打赏（充电）']]) {
    draft(a.replace('直播礼物',item)); click('review-preview'); click('review-confirm'); pick('bili-select');
    check(el('bili-detail').lastChild.textContent==='视频应用充值 · '+purpose,'exact purpose: '+item);
  }
  for (const [item,channel,purpose] of [['直播送礼入门电子书','微信','非目标消费'],['B币充值','直播送礼','用途未明'],['直播礼物','个性装扮','用途未明'],['不明商品','微信','用途未明'],['礼物订单','直播送礼','视频应用充值 · 直播打赏']]) {
    draft(a.replace('直播礼物',item).replace('微信',channel)); click('review-preview'); click('review-confirm'); pick('bili-select');
    check(el('bili-detail').lastChild.textContent===purpose,'product/channel evidence: '+item);
  }
  draft(a+'\n'+b.replace('08:25:03','08:25:04')); click('review-preview'); click('review-confirm');
  check(!el('review-hint').textContent,'two successes outside the window');
  check(document.documentElement.scrollWidth<=innerWidth,'no page overflow');
}
test('手机宽度下本机预览、手选、取消、替换及清除双账', async t => {
  const binary = await browser(); if(!binary) return t.skip('Set CHROME_BIN to a Chromium browser');
  const profile = await mkdtemp(join(tmpdir(),'jigger-review-'));
  const paths = new Set(['/styles.css','/review-ui.mjs','/analysis/bilibili.mjs']);
  const server = createServer(async(req,res) => {
    const pathname = req.url.split('?')[0];
    try {
      const data = pathname==='/' ? (await readFile(new URL('../index.html',import.meta.url),'utf8')).replace(/<script defer src="\.\/app\.bundle\.js"><\/script>/,'<script type="module" src="/exercise.mjs"></script>') : pathname==='/exercise.mjs' ? `import {mountReview} from '/review-ui.mjs'; try { (${exercise})(mountReview); document.body.textContent='REVIEW_OK'} catch(e){document.body.textContent='REVIEW_FAILED: '+e.message}` : paths.has(pathname) ? await readFile(new URL('..'+pathname,import.meta.url)) : null;
      res.writeHead(data===null?404:200,{'content-type':(pathname==='/'?'text/html':pathname.endsWith('.css')?'text/css':'text/javascript')+'; charset=utf-8'});res.end(data);
    } catch {res.writeHead(404);res.end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try {
    const {stdout} = await promisify(execFile)(binary,['--headless','--disable-gpu','--disable-background-networking','--no-first-run',`--user-data-dir=${profile}`,'--window-size=390,844','--dump-dom',`http://127.0.0.1:${server.address().port}/`],{timeout:25000,maxBuffer:2**21});
    assert.equal(stdout.match(/<body>(REVIEW_[^<]+)/)?.[1], 'REVIEW_OK');
  } finally {server.close(); await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:150});}
});