#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { anonymizeStatementInMemory } from './mask-app.mjs';

export function anonymizeStatement(inputBuffer, isXlsx) {
  return Buffer.from(anonymizeStatementInMemory(inputBuffer, isXlsx).outputBuffer);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const [inputFile, output] = process.argv.slice(2);
  if (!inputFile) {
    console.error('用法：node mask_statement.mjs <微信 XLSX/CSV 或支付宝 CSV> [输出文件路径]');
    process.exit(1);
  }
  const ext = path.extname(inputFile).toLowerCase();
  if (ext !== '.xlsx' && ext !== '.csv') {
    console.error('只支持微信 XLSX/CSV 和支付宝 CSV。');
    process.exit(1);
  }
  const outputFile = output || path.join(path.dirname(inputFile), `脱敏_${path.basename(inputFile)}`);
  try {
    const sanitized = anonymizeStatement(fs.readFileSync(inputFile), ext === '.xlsx');
    fs.writeFileSync(outputFile, sanitized, {flag:'wx'});
    console.log(`脱敏副本已保存：${outputFile}。分享前请复核，勿直接公开。`);
  } catch (err) {
    console.error('脱敏失败：', err.message);
    process.exitCode = 1;
  }
}
