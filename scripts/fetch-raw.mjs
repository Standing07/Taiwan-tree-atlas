// 依官方網址重新下載所有原始資料到 data-raw/。
// 執行：npm run data:fetch
//
// 原始檔沒有進版控（共 280MB 以上，台中 KML 解壓後就有 236MB），
// 所以重新 clone 這個專案之後，要先跑這支腳本，再跑 npm run data / data:freeway。
//
// 全部都是政府開放資料，授權為「政府資料開放授權條款第1版」。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RAW = path.resolve(__dirname, '..', 'data-raw');
fs.mkdirSync(RAW, { recursive: true });

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120 Safari/537.36';

const SOURCES = [
  {
    file: 'TaipeiTree.json',
    url: 'https://tppkl.blob.core.windows.net/blobfs/TaipeiTree.json',
    desc: '臺北市行道樹及公園樹木分布圖（data.gov.tw/dataset/128274）',
  },
  {
    file: 'taichung-trees.kmz',
    url: 'https://drive.google.com/uc?export=download&id=1F5pfh7bhOVjijNumIou8vOfAni6p4K7e',
    desc: '臺中市行道樹分佈圖 KMZ（data.gov.tw/dataset/109853 指定之檔案網址）',
    unzipTo: 'taichung-kmz',
  },
  {
    file: 'chiayi-county-protected.csv',
    url: 'https://ws-tm.cyhg.gov.tw/Download.ashx?u=LzAwMS9VcGxvYWQvMTM0OS9yZWxmaWxlLzEyNTY1LzIwNTQ0OC83NjExMjViNy02MzQzLTQ4YmUtYTQzZS0wZTk2N2ZkYzNjMDkuY3N2&n=6ICB5qi56LOH5paZLTEuY3N2',
    desc: '嘉義縣受保護樹木（data.gov.tw/dataset/133889，Big5 編碼）',
  },
  {
    file: 'tycg-protected.csv',
    url: 'https://opendata.tycg.gov.tw/api/dataset/25bbcd34-16a8-4c4e-a341-4666cd0db5b4/resource/64ead2ac-24d0-48b5-8c4d-8ea4deec0baf/download',
    desc: '桃園市受保護樹木資料（data.gov.tw/dataset/26129）',
  },
  {
    file: 'freeway-seasons.csv',
    url: 'https://www.motc.gov.tw/uploaddowndoc?file=datagov/1318425923699085312.csv&filedisplay=%E9%AB%98%E9%80%9F%E5%85%AC%E8%B7%AF%E5%9B%9B%E5%AD%A3%E6%99%AF%E8%A7%80.csv&flag=doc',
    desc: '高速公路四季景觀（data.gov.tw/dataset/48553，Big5 編碼）',
  },
  {
    file: 'freeway-plants.ods',
    url: 'https://www.freeway.gov.tw/UserFiles/file/Construction/opendata/%E9%AB%98%E9%80%9F%E5%85%AC%E8%B7%AF%E6%A4%8D%E7%89%A9%E7%94%9F%E6%85%8B%E8%AA%BF%E6%9F%A5%E8%B3%87%E6%96%99.ods',
    desc: '高速公路植物生態調查資料（data.gov.tw/dataset/31289）',
  },
  {
    file: 'freeway-gantry.csv',
    url: 'https://www.freeway.gov.tw/Download_File_Direct.ashx?id=112&FileConditionsID=1',
    desc: '國道計費門架座標及里程牌價表（data.gov.tw/dataset/21165），用來把文字里程換算成座標',
  },
  {
    file: 'freeway-beauty.html',
    url: 'https://beauty.freeway.gov.tw/ch-a-002.html',
    desc: '高公局「國道之美」四季花況頁（政府網站公開資訊），補開放資料沒有的花種',
  },
];

console.log(`下載原始資料到 ${RAW}\n`);
let ok = 0;
for (const s of SOURCES) {
  const dest = path.join(RAW, s.file);
  process.stdout.write(`  ${s.file} … `);
  try {
    execFileSync('curl', ['-sL', '--max-time', '180', '-A', UA, s.url, '-o', dest], { stdio: 'pipe' });
    const size = fs.statSync(dest).size;
    if (size < 500) throw new Error(`檔案過小（${size} bytes），可能下載失敗`);
    console.log(`${(size / 1e6).toFixed(2)} MB ✓`);
    ok += 1;
    if (s.unzipTo) {
      const outDir = path.join(RAW, s.unzipTo);
      fs.mkdirSync(outDir, { recursive: true });
      execFileSync('unzip', ['-o', '-q', dest, '-d', outDir], { stdio: 'pipe' });
      console.log(`    解壓到 ${s.unzipTo}/`);
    }
  } catch (e) {
    console.log(`失敗：${e.message}`);
    console.log(`    來源：${s.desc}`);
  }
}
console.log(`\n完成 ${ok}/${SOURCES.length}。接著執行：npm run data && npm run data:freeway`);
