import { analyzeFile } from './analysis.mjs';
import { coverage } from './analysis/evidence.mjs';
import { renderResult } from './results.mjs';
import { mountReview } from './review-ui.mjs';

const byId = id => document.getElementById(id);
const input = byId('file-input');
const zone = byId('drop-zone');
const guide = byId('guide');
const results = byId('results');
const status = byId('status');
const coverageList = byId('coverage-list');
let latest = 0;

const {setCash} = mountReview(() => {
  latest++;
  input.value = '';
  results.replaceChildren();
  status.textContent = '';
});

// 名单按品类分组，组内再按厂商收起；短集团名只做分组标题，不参与匹配。
function renderCoverage(entries) {
  const element = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const categories = new Map();
  for (const entry of entries) {
    if (!categories.has(entry.品类)) categories.set(entry.品类, new Map());
    const groups = categories.get(entry.品类);
    if (!groups.has(entry.分组)) groups.set(entry.分组, []);
    groups.get(entry.分组).push(entry);
  }
  coverageList.replaceChildren(...[...categories].flatMap(([name, groups]) => {
    const title = element('p', name, 'category');
    const vendors = [...groups].map(([label, items]) => {
      const details = element('details', undefined, 'vendor');
      const summary = element('summary');
      const toggle = element('span', undefined, 'toggle');
      toggle.setAttribute('aria-hidden', 'true');
      summary.append(element('span', label, 'group-name'), element('span', `${items.length} 个`, 'count'), toggle);
      const list = element('ul', undefined, 'terms');
      list.append(...items.map(entry => {
        const item = element('li', entry.词);
        if (entry.类型 === '须配对词') item.append(element('small', '需配对', 'pair-tag'));
        return item;
      }));
      details.append(summary, list);
      return details;
    });
    return [title, ...vendors];
  }));
}

renderCoverage(coverage);

async function selectFiles(files) {
  if (!files.length) return;
  const request = ++latest;
  if (files.length !== 1) {
    status.textContent = '一次只能分析一份对账文件，请重新选择。';
    return;
  }
  status.textContent = '正在本机读取对账文件…';
  try {
    const result = await analyzeFile(files[0]);
    if (request !== latest) return;
    if (!result.ok) { status.textContent = result.message; return; }
    guide.open = false;
    renderCoverage(result.coverage);
    renderResult(results,result);
    setCash(result.source,result.cashRecords);
    status.textContent = result.message ? '分析完成，没有筛出疑似支出。' : '分析完成，已生成本次证据清单。';
    results.tabIndex = -1;
    results.focus();
    results.scrollIntoView({block:'start'});
  } catch {
    if (request === latest) status.textContent = '未能完成分析，请重新选择对账文件。';
  }
}

input.addEventListener('change', () => {
  const files = Array.from(input.files); input.value = ''; void selectFiles(files);
});
byId('skip-guide').onclick = () => { guide.open = false; input.focus(); };
for (const event of ['dragover','drop']) {
  window.addEventListener(event, e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); });
}
zone.ondragover = e => { e.preventDefault(); zone.classList.add('dragging'); };
zone.ondragleave = e => { if (!zone.contains(e.relatedTarget)) zone.classList.remove('dragging'); };
zone.ondrop = e => { e.preventDefault(); zone.classList.remove('dragging'); void selectFiles(Array.from(e.dataTransfer.files)); };
