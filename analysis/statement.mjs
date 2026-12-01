import { read, utils, SSF } from '../vendor/xlsx.mjs';

const required = ['交易时间','交易类型','交易对方','商品','收/支','金额(元)','支付方式','当前状态','交易单号','商户单号','备注'];
const alipayFields = ['交易时间','交易分类','交易对方','商品说明','收/支','金额','收/付款方式','交易状态','交易订单号','商家订单号','备注'];
const formats = [
  {source:'微信',fields:required,signature:required},
  {source:'支付宝',extension:'csv',fields:alipayFields,signature:[...alipayFields,'对方账号']}
];
const clean = value => String(value ?? '').trim();
const normalizeHeader = value => clean(value).normalize('NFKC').replace(/\s/g,'');

export function findStatementHeader(rows, extension) {
  for (const [index,row] of rows.entries()) {
    if (!row) continue;
    const headers = row.map(cell => normalizeHeader(cell?.v));
    const matches = formats.filter(({extension:only,signature}) =>
      (!only || only === extension) && signature.every(key =>
        headers.indexOf(key) !== -1 && headers.indexOf(key) === headers.lastIndexOf(key)));
    if (matches.length !== 1) continue;
    const {source,fields,signature} = matches[0];
    return {index,source,columns:Object.fromEntries(required.map((key,i) => [key,headers.indexOf(fields[i])])),
      accountColumn:headers.indexOf('对方账号'),fields:signature.map(key => headers.indexOf(key)).sort((a,b) => a-b)};
  }
  return null;
}

export function readStatementWorkbook(bytes, extension) {
  if (extension === 'xlsx') {
    if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) return null;
    return read(bytes,{type:'array',dense:true,cellHTML:false,dateNF:'yyyy-mm-dd hh:mm:ss'});
  }
  let text;
  try { text = new TextDecoder('utf-8',{fatal:true}).decode(bytes); }
  catch { text = new TextDecoder('gb18030').decode(bytes); }
  if (text.includes('\0') || /^\s*(?:<|%PDF)/i.test(text)) return null;
  return read(text,{type:'string',raw:true,dense:true,FS:',',cellHTML:false});
}

function metadata(rows) {
  const text = rows.map(r => r.map(clean).join(' ')).join('\n');
  const nickname = clean(text.match(/微信昵称[^\S\r\n]*[:：][^\S\r\n]*(?:\[([^\]\n]*)\]|【([^】\n]*)】|([^\n]*))/)?.slice(1).find(Boolean));
  const date = '(\\d{4}[-/]\\d{1,2}[-/]\\d{1,2}(?: \\d{1,2}:\\d{2}:\\d{2})?)';
  const start = text.match(new RegExp('起始时间\\s*[:：]\\s*[【\\[]?'+date))?.[1];
  const end = text.match(new RegExp('终止时间\\s*[:：]\\s*[【\\[]?'+date))?.[1];
  return {nickname, hasAccount:Boolean(nickname), period:start && end ? `${start} 至 ${end}` : ''};
}

export async function readStatement(file) {
  const extension = /\.(xlsx|csv)$/i.exec(file?.name)?.[1].toLowerCase();
  if (!extension || typeof file.arrayBuffer !== 'function') return null;
  const workbook = readStatementWorkbook(new Uint8Array(await file.arrayBuffer()),extension);
  for (const name of workbook?.SheetNames ?? []) {
    const sheet = workbook.Sheets[name];
    const header = findStatementHeader(sheet,extension);
    if (!header) continue;
    const {index,source,columns} = header;
    const records = sheet.slice(index+1).filter(Boolean).map(cells => {
      return Object.fromEntries(required.map(key => {
        const cell = cells[columns[key]];
        if (cell?.t === 'n' && key === '金额(元)') return [key,String(cell.v)];
        if (cell?.t === 'n' && key === '交易时间') {
          const date1904 = Boolean(workbook.Workbook?.WBProps?.date1904);
          return [key,SSF.format('yyyy-mm-dd hh:mm:ss',cell.v,{date1904})];
        }
        return [key,clean(cell && utils.format_cell(cell))];
      }));
    });
    const preamble = sheet.slice(0,index).filter(Boolean).map(row => row.map(cell => cell?.v));
    return {...metadata(preamble),source,records};
  }
  return null;
}
