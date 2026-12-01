import { analyzeFile } from './analysis.mjs';
import { coverage } from './analysis/evidence.mjs';
import { renderResult } from './results.mjs';

const byId = id => document.getElementById(id);
const input = byId('file-input');
const zone = byId('drop-zone');
const guide = byId('guide');
const results = byId('results');
const status = byId('status');
const coverageList = byId('coverage-list');
let latest = 0;

// 按品类分组渲染名单；数据来自 evidence.mjs，页面不再手写一份。
function renderCoverage(entries) {
  const groups = new Map();
  for (const entry of entries) {
    if (!groups.has(entry.品类)) groups.set(entry.品类, []);
    groups.get(entry.品类).push(entry.词);
  }
  coverageList.replaceChildren(...[...groups].flatMap(([name, words]) => {
    const title = document.createElement('p');
    title.className = 'category';
    title.textContent = name;
    const list = document.createElement('ul');
    list.className = 'terms';
    list.append(...words.map(word => {
      const item = document.createElement('li');
      item.textContent = word;
      return item;
    }));
    return [title, list];
  }));
}

renderCoverage(coverage);

async function selectFiles(files) {
  if (!files.length) return;
  const request = ++latest;
  results.replaceChildren();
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
