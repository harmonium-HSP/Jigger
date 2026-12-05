import { utils, write } from './vendor/xlsx.mjs';
import { findStatementHeader, readStatementWorkbook } from './analysis/statement.mjs';

function maskString(str, visibleStart = 1, visibleEnd = 0) {
  if (!str || str === '/') return str;
  const s = String(str).trim();
  if (s.length <= 1) return s + '*';
  if (visibleEnd === 0) {
    return s.slice(0, visibleStart) + '*'.repeat(Math.max(1, s.length - visibleStart));
  }
  if (s.length <= visibleStart + visibleEnd) {
    return s.slice(0, 1) + '*'.repeat(Math.max(1, s.length - 1));
  }
  return s.slice(0, visibleStart) + '*'.repeat(s.length - visibleStart - visibleEnd) + s.slice(-visibleEnd);
}

export function createOrderIdReplacer() {
  const ids = { TX: new Map(), MCH: new Map() };
  return (row, column, prefix) => {
    const original = String(row[column]?.v ?? '').trim();
    if (!original || original === '/') return false;
    const map = ids[prefix];
    if (!map.has(original)) map.set(original, `${prefix}-${String(map.size + 1).padStart(6, '0')}`);
    row[column] = { t: 's', v: map.get(original) };
    return true;
  };
}

function anonymizeText(text) {
  return text
    .replace(/(微信昵称\s*[:：]\s*\[)([^\]\n]+)(\])/g, '$1用户***$3')
    .replace(/(微信号\s*[:：]\s*\[)([^\]\n]+)(\])/g, '$1wxid_******$3')
    .replace(/(姓名\s*[:：]\s*\[)([^\]\n]+)(\])/g, '$1某**$3')
    .replace(/(\d{6})\d{8,11}(\d{3}[\dXx])/g, '$1********$2')
    // 括号里 5 位以上的数字常见于账号、订单或联系方式，统一打码。
    .replace(/[（(][^（）()\n]*[）)]/g, group => group.replace(/\d{5,}/g, digits => '*'.repeat(digits.length)));
}

const csvBytes = text => new TextEncoder().encode(`\uFEFF${text}`);

function maskAlipay(sheet, {index,columns,accountColumn,fields}, stats, replaceOrderId) {
  const value = (row,col) => String(row[col]?.v ?? '').trim();
  const safe = text => /^[\s\uFEFF]*[=+@\-＝＋－＠]|^[\r\n\t]/u.test(text) ? `'${text}` : text;
  const output = [fields.map(col => value(sheet[index],col))];
  stats.maskedAccounts = sheet.slice(0,index).filter(row => /^(?:姓名|支付宝账户)\s*[:：]/.test(value(row ?? [],0))).length;
  for (const row of sheet.slice(index+1)) {
    if (!row?.some(cell => String(cell?.v ?? '').trim())) continue;
    if (!/^\d{4}[-/]\d{1,2}[-/]\d{1,2}[ T]\d{1,2}:\d{2}(?::\d{2})?$/.test(value(row,columns.交易时间)) ||
        !['收入','支出','不计收支'].includes(value(row,columns['收/支']))) {
      throw new Error('发现无法识别的支付宝交易明细，未生成副本。');
    }
    stats.totalRows++;
    if (replaceOrderId(row,columns.交易单号,'TX')) stats.maskedTransactions++;
    replaceOrderId(row,columns.商户单号,'MCH');
    const payment = value(row,columns.支付方式);
    const overrides = new Map([[accountColumn,''],[columns.支付方式,!payment || payment === '/' ? payment :
      /银行卡|储蓄卡|信用卡/.test(payment) ? '银行卡' : /^(?:账户)?余额(?:宝)?$|^花呗$/.test(payment) ? payment : '已隐藏']]);
    if (/转账|红包/.test(value(row,columns.交易类型))) overrides.set(columns.交易对方,'已隐藏');
    const masked = col => {
      if (overrides.has(col)) return safe(overrides.get(col));
      if (col === columns.商品 || col === columns.备注) return safe(anonymizeText(value(row,col)));
      return safe(value(row,col));
    };
    if (stats.sampleRows.length < 5) stats.sampleRows.push({time:masked(columns.交易时间),target:masked(columns.交易对方),
      item:masked(columns.商品),amount:masked(columns['金额(元)']),maskedTx:masked(columns.交易单号)});
    output.push(fields.map(masked));
  }
  return csvBytes(utils.sheet_to_csv(utils.aoa_to_sheet(output)));
}

export function anonymizeStatementInMemory(arrayBuffer, isXlsx) {
  const extension = isXlsx ? 'xlsx' : 'csv';
  const workbook = readStatementWorkbook(new Uint8Array(arrayBuffer), extension);
  if (!workbook?.SheetNames.length) throw new Error('无法读取对账文件。');

  const stats = {
    totalRows: 0,
    maskedTransactions: 0,
    maskedAccounts: 0,
    sampleRows: []
  };

  const replaceOrderId = createOrderIdReplacer();
  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name];
    if (!sheet) continue;

    const rows = sheet;
    const header = findStatementHeader(rows, extension);
    if (!header) throw new Error('未找到标准的微信或支付宝对账表头，请选择「用于个人对账」导出的文件。');
    if (header.source === '支付宝') {
      const outputBuffer = maskAlipay(sheet, header, stats, replaceOrderId);
      return { outputBuffer, stats };
    }
    const {index:headerIndex,columns:colMap} = header;

    // 1. 脱敏表头前方的元数据
    for (let r = 0; r < headerIndex; r++) {
      const row = rows[r];
      if (!row) continue;
      for (const cell of row) {
        if (cell && typeof cell.v === 'string') {
          const original = cell.v;
          cell.v = anonymizeText(cell.v);
          if (cell.v !== original) stats.maskedAccounts++;
          if (cell.w) cell.w = anonymizeText(cell.w);
        }
      }
    }

    // 2. 脱敏明细
    for (let r = headerIndex + 1; r < rows.length; r++) {
      const row = rows[r];
      if (!row || !row.length) continue;

      const txCol = colMap['交易单号'];
      const mchCol = colMap['商户单号'];
      const targetCol = colMap['交易对方'];
      const typeCol = colMap['交易类型'];
      const noteCol = colMap['备注'];
      const amountCol = colMap['金额(元)'];
      const timeCol = colMap['交易时间'];
      const itemCol = colMap['商品'];

      stats.totalRows++;

      if (replaceOrderId(row, txCol, 'TX')) stats.maskedTransactions++;
      replaceOrderId(row, mchCol, 'MCH');

      // 个人转账脱敏姓名
      const txType = String(row[typeCol]?.v ?? '');
      if (targetCol !== undefined && row[targetCol]?.v && (txType.includes('转账') || txType.includes('红包'))) {
        const name = String(row[targetCol].v);
        row[targetCol].v = maskString(name, 1, 0);
        if (row[targetCol].w) row[targetCol].w = row[targetCol].v;
      }

      // 备注和商品说明里的账号、联系方式等文字脱敏
      for (const col of [noteCol,itemCol]) {
        if (col === undefined || !row[col]?.v) continue;
        row[col].v = anonymizeText(String(row[col].v));
        if (row[col].w) row[col].w = row[col].v;
      }

      // 收集脱敏后的前 5 条作为预览样例
      if (stats.sampleRows.length < 5) {
        stats.sampleRows.push({
          time: String(row[timeCol]?.v ?? ''),
          target: String(row[targetCol]?.v ?? ''),
          item: String(row[itemCol]?.v ?? ''),
          amount: String(row[amountCol]?.v ?? ''),
          maskedTx: String(row[txCol]?.v ?? '')
        });
      }
    }
  }

  let outputBuffer;
  if (isXlsx) {
    outputBuffer = write(workbook, { type: 'array', bookType: 'xlsx' });
  } else {
    const csvContent = utils.sheet_to_csv(workbook.Sheets[workbook.SheetNames[0]]);
    const encoder = new TextEncoder();
    const csvBytes = encoder.encode(csvContent);
    // 补齐 UTF-8 BOM
    const bom = new Uint8Array([0xEF, 0xBB, 0xBF]);
    outputBuffer = new Uint8Array(bom.length + csvBytes.length);
    outputBuffer.set(bom, 0);
    outputBuffer.set(csvBytes, bom.length);
  }

  return { outputBuffer, stats };
}

// 绑定页面交互
function initMaskUI() {
  const dropZone = document.getElementById('mask-drop-zone');
  const fileInput = document.getElementById('mask-file-input');
  const statusEl = document.getElementById('mask-status');
  const resultCard = document.getElementById('mask-result-card');
  const downloadBtn = document.getElementById('mask-download-btn');
  const previewTable = document.getElementById('mask-preview-body');

  let currentFileBlob = null;
  let currentFileName = '';
  let requestId = 0;

  function setStatus(msg, isError = false) {
    if (!statusEl) return;
    statusEl.textContent = msg;
    statusEl.style.color = isError ? '#9e2a2b' : 'var(--pine)';
  }

  async function handleFile(file) {
    if (!file) return;
    const id = ++requestId;
    currentFileBlob = null;
    resultCard.hidden = true;
    previewTable.replaceChildren();
    const name = file.name;
    const isXlsx = /\.xlsx$/i.test(name);
    const isCsv = /\.csv$/i.test(name);

    if (!isXlsx && !isCsv) {
      setStatus('格式不支持：请选择微信 XLSX、微信 CSV 或支付宝 CSV 个人对账文件。', true);
      return;
    }

    if (file.size > 32 * 1024 * 1024) {
      setStatus('文件过大：请选择 32 MiB 以内的账单文件', true);
      return;
    }

    setStatus(`正在本地分析并脱敏: ${name} ...`);
    const startTime = performance.now();

    try {
      const buffer = await file.arrayBuffer();
      if (id !== requestId) return;
      const { outputBuffer, stats } = anonymizeStatementInMemory(buffer, isXlsx);
      const elapsed = Math.round(performance.now() - startTime);

      currentFileName = `脱敏_${name}`;
      currentFileBlob = new Blob([outputBuffer], {
        type: isXlsx ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'text/csv;charset=utf-8'
      });

      // 渲染统计
      document.getElementById('stat-total').textContent = stats.totalRows;
      document.getElementById('stat-tx').textContent = stats.maskedTransactions;
      document.getElementById('stat-account').textContent = stats.maskedAccounts;
      document.getElementById('stat-time').textContent = `${elapsed}ms`;

      // 渲染预览表格
      for (const row of stats.sampleRows) {
        const tr = previewTable.insertRow();
        for (const value of [row.time, row.target, row.item, `¥${row.amount}`, row.maskedTx]) {
          tr.insertCell().textContent = value;
        }
      }

      resultCard.hidden = false;
      setStatus(`✓ 脱敏完成！共处理 ${stats.totalRows} 笔流水，耗时 ${elapsed} 毫秒。文件已就绪。`);
      resultCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (err) {
      if (id !== requestId) return;
      console.error(err);
      setStatus(`脱敏失败：${err.message}`, true);
      resultCard.hidden = true;
    }
  }

  // 阻止拖到页面其他位置的文件被浏览器打开。
  for (const name of ['dragover', 'drop']) {
    document.addEventListener(name, e => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
    });
  }

  ['dragenter', 'dragover'].forEach(name => {
    dropZone.addEventListener(name, e => {
      e.preventDefault();
      dropZone.classList.add('drag-over');
    });
  });

  ['dragleave', 'drop'].forEach(name => {
    dropZone.addEventListener(name, e => {
      e.preventDefault();
      dropZone.classList.remove('drag-over');
    });
  });

  dropZone.addEventListener('drop', e => {
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFile(file);
  });

  fileInput.addEventListener('change', e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) handleFile(file);
  });

  // 下载动作
  downloadBtn.addEventListener('click', () => {
    if (!currentFileBlob) return;
    const url = URL.createObjectURL(currentFileBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = currentFileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setStatus(`已开始下载：${currentFileName}`);
  });
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMaskUI);
  } else {
    initMaskUI();
  }
}
