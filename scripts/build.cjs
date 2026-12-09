const fs=require('node:fs'),zlib=require('node:zlib');
fs.mkdirSync('public',{recursive:true});
for(const file of ['index.html','sw.js','manifest.webmanifest'])fs.copyFileSync(file,'public/'+file);
function crc32(buf){let c=0xffffffff;for(const b of buf){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;}
function chunk(name,data){const type=Buffer.from(name),len=Buffer.alloc(4),crc=Buffer.alloc(4);len.writeUInt32BE(data.length);crc.writeUInt32BE(crc32(Buffer.concat([type,data])));return Buffer.concat([len,type,data,crc]);}
function icon(n){
 const raw=Buffer.alloc(n*(1+n*3)),navy=[12,21,51],white=[242,246,255],green=[14,162,113];
 const rect=(x,y,l,t,r,b)=>x>=l&&x<r&&y>=t&&y<b;
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const u=x/n,v=y/n;let col=navy;
  if(rect(u,v,.22,.26,.78,.37)||rect(u,v,.22,.445,.60,.555)||rect(u,v,.22,.63,.48,.74))col=white;
  if(rect(u,v,.64,.44,.78,.74)||rect(u,v,.49,.63,.78,.74))col=green;
  const off=y*(1+n*3)+1+x*3;raw[off]=col[0];raw[off+1]=col[1];raw[off+2]=col[2];
 }
 const hdr=Buffer.alloc(13);hdr.writeUInt32BE(n,0);hdr.writeUInt32BE(n,4);hdr[8]=8;hdr[9]=2;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',hdr),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
}
for(const n of [192,512])fs.writeFileSync('public/icon-'+n+'.png',icon(n));

// Ship the barcode decoder and license locally, so scanning does not need a CDN.
const zxingRoot=require('node:path').dirname(require.resolve('@zxing/library/package.json'));
fs.copyFileSync(zxingRoot+'/umd/index.min.js','public/zxing.min.js');
fs.copyFileSync(zxingRoot+'/LICENSE','public/zxing-LICENSE.txt');

require('esbuild').buildSync({entryPoints:['retail-ai-worker.mjs'],bundle:true,platform:'browser',format:'esm',target:'es2022',outfile:'public/retail-ai-worker.js',logLevel:'warning'});

require('esbuild').buildSync({entryPoints:['retail-buddy-files.mjs'],bundle:true,platform:'browser',format:'esm',target:'es2022',external:['/retail-pdfjs/pdf.mjs','/retail-excel.js'],outfile:'public/retail-buddy-files.js',logLevel:'warning'});
const pdfRoot=require('node:path').dirname(require.resolve('pdfjs-dist/package.json'));fs.mkdirSync('public/retail-pdfjs',{recursive:true});for(const name of ['pdf.mjs','pdf.worker.mjs'])fs.copyFileSync(pdfRoot+'/build/'+name,'public/retail-pdfjs/'+name);
require('esbuild').buildSync({stdin:{contents:"import ExcelJS from 'exceljs/dist/exceljs.min.js'; export default ExcelJS;",resolveDir:process.cwd()},bundle:true,platform:'browser',format:'esm',target:'es2022',outfile:'public/retail-excel.js',logLevel:'warning'});
