import { analyzeFile } from './analysis.mjs';
import { renderResult } from './results.mjs';

const byId = id => document.getElementById(id);
const input = byId('file-input');
const zone = byId('drop-zone');
const guide = byId('guide');
const results = byId('results');
const status = byId('status');
let latest = 0;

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
    const terms = document.querySelector('.terms');
    terms.replaceChildren(...result.coverage.map(term => {
      const item = document.createElement('li'); item.textContent = term; return item;
    }));
    renderResult(results,result);
    status.textContent = '分析完成，已生成本次证据清单。';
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
