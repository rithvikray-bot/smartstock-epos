import {PDFDocument, StandardFonts, rgb} from 'pdf-lib';
const safe=v=>String(v??'').normalize('NFKD').replace(/[^\x20-\x7e£]/g,'?');
const gbp=n=>'£'+Number(n||0).toFixed(2);
export async function orderPdf(report){
 const doc=await PDFDocument.create(),font=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold);
 doc.setTitle('Retail Buddy - Next order recommendation');doc.setAuthor('Retail Buddy');
 const navy=rgb(.05,.12,.23),blue=rgb(.09,.33,.58),gray=rgb(.35,.39,.45),light=rgb(.92,.95,.98);
 let page,y,pageNo=0;
 function text(v,x,yy,size=10,f=font,c=navy,max=530){
  let t=safe(v);while(t.length&&f.widthOfTextAtSize(t,size)>max)t=t.slice(0,-1);if(t!==safe(v)){while(t.length&&f.widthOfTextAtSize(t+'...',size)>max)t=t.slice(0,-1);t+='...';}
  page.drawText(t,{x,y:yy,size,font:f,color:c});
 }
 function wrapped(v,x,yy,width,size=10,f=font,c=gray){
  let line='',lines=[];for(const word of safe(v).split(/\s+/)){if(line&&f.widthOfTextAtSize(line+' '+word,size)>width){lines.push(line);line=word;}else line+=(line?' ':'')+word;}if(line)lines.push(line);
  for(const l of lines){text(l,x,yy,size,f,c,width);yy-=size+4;}return yy;
 }
 function newPage(){
  page=doc.addPage([595.28,841.89]);pageNo++;page.drawRectangle({x:0,y:760,width:595.28,height:82,color:navy});
  text('RETAIL BUDDY  /  ORDER INTELLIGENCE',34,813,11,bold,rgb(.8,.88,1));
  text('Next order recommendation',34,781,22,bold,rgb(1,1,1));
  text(report.mode==='demo'?'DEMO - SYNTHETIC DATA':'REAL STORE - RECORDED WORKSPACE',34,739,10,bold,blue);
  text(report.store+'  |  Data date '+report.as_of,34,722,10,font,gray);
  text('Recommendation only - not a submitted purchase order',34,30,8,font,gray);
  text('Page '+pageNo,520,30,8,font,gray,40);y=700;
 }
 function tableHead(){page.drawRectangle({x:34,y:y-18,width:527,height:23,color:light});text('Product / supplier',40,y-10,9,bold);text('Stock',296,y-10,9,bold);text('Buy',346,y-10,9,bold);text('Cases',390,y-10,9,bold);text('Cost',464,y-10,9,bold);y-=28;}
 newPage();page.drawRectangle({x:34,y:648,width:527,height:47,color:light});
 text(report.rows.length+' products',46,675,14,bold);text(report.units+' units',220,675,14,bold);text(gbp(report.total),414,675,14,bold);
 text('Suggested lines',46,657,9,font,gray);text('Total quantity',220,657,9,font,gray);text('Estimated purchase cost',414,657,9,font,gray);
 y=630;text('Budget: '+(report.budget===null?'Not set':gbp(report.budget))+'  |  Missing forecast history: '+report.missing.length+'  |  Review blocked: '+report.blocked.length,34,y,9,font,gray);y-=20;
 y=wrapped(report.method,34,y,527,9,font,gray)-8;tableHead();
 let last='';
 for(const row of report.rows){
  if(y<98){newPage();tableHead();last='';}
  if(row.supplier!==last){if(y<120){newPage();tableHead();}text(row.supplier,40,y-8,10,bold,blue,510);y-=20;last=row.supplier;}
  text(row.name,40,y-8,10,bold,navy,248);text(row.sku+' | Arrival '+(row.arrival||'not set')+' | '+row.coverage_days+'d cover',40,y-21,8,font,gray,248);
  text((row.forecast_model||'Forecast')+(Number.isFinite(row.wape_pct)?' | WAPE '+row.wape_pct+'%':''),40,y-32,8,font,gray,248);text(row.stock,296,y-8,10,font,navy,45);text(row.qty,346,y-8,10,bold,navy,40);text(row.cases,390,y-8,10,font,navy,54);text(gbp(row.cost),464,y-8,10,bold,navy,90);
  page.drawLine({start:{x:34,y:y-38},end:{x:561,y:y-38},thickness:.5,color:light});y-=44;
 }
 if(!report.rows.length)y=wrapped('No forecast-eligible order lines are recommended for this store and budget. Review missing history and blocked products below.',40,y-5,515,11,font,gray)-8;
 for(const [label,items] of [['Missing forecast history - manual review required',report.missing],['Blocked by draft order or accepted waste action',report.blocked]]){
  if(!items.length)continue;if(y<110)newPage();text(label,34,y-4,11,bold);y-=20;
  for(const item of items){if(y<65)newPage();text('- '+item,40,y,9,font,gray,515);y-=14;}
 }
 if(y<90)newPage();wrapped('Check stock counts, delivery dates, supplier minimums and available cash before approving a purchase. Figures reflect the selected workspace at generation time.',34,y-10,527,9,font,gray);
 return doc.save();
}
const LIMIT=10000;
export async function readAttachment(file){
 if(file.size>10*1024*1024)throw Error('Files must be 10 MB or smaller.');
 const ext=file.name.toLowerCase().split('.').at(-1);let raw='',detail='';
 if(['csv','tsv','txt','json'].includes(ext)){
  raw=await file.text();if(ext==='json'){try{JSON.parse(raw);}catch(e){throw Error('Invalid JSON file.');}}detail=ext.toUpperCase()+' text';
 }else if(ext==='pdf'){
  const pdfjs=await import('/retail-pdfjs/pdf.mjs');pdfjs.GlobalWorkerOptions.workerSrc='/retail-pdfjs/pdf.worker.mjs';
  const task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false});const pdf=await task.promise;
  try{const pages=[];for(let i=1;i<=Math.min(pdf.numPages,30);i++){const p=await pdf.getPage(i),t=await p.getTextContent();pages.push('Page '+i+'\n'+t.items.map(x=>x.str||'').join(' '));}raw=pages.join('\n\n');if(!raw.replace(/Page \d+/g,'').trim())throw Error('This PDF has no selectable text. Export an OCR/text PDF first.');detail='PDF text - '+Math.min(pdf.numPages,30)+' of '+pdf.numPages+' pages';}finally{await pdf.destroy();}
 }else if(ext==='xlsx'){
  const ExcelJS=await import('/retail-excel.js');const wb=new ExcelJS.default.Workbook();await wb.xlsx.load(await file.arrayBuffer());const parts=[];let count=0;
  for(const sheet of wb.worksheets.slice(0,8)){parts.push('Sheet: '+sheet.name);for(let n=1;n<=Math.min(sheet.rowCount,2000);n++){const row=sheet.getRow(n);const cells=[];for(let c=1;c<=Math.min(sheet.columnCount,40);c++)cells.push(row.getCell(c).text);const line=cells.join('\t');parts.push(line);count+=line.length;if(count>LIMIT*2)break;}if(count>LIMIT*2)break;}raw=parts.join('\n');detail='Excel preview (up to 8 sheets, 2,000 rows/sheet, 40 columns)';
 }else throw Error('Choose CSV, TSV, TXT, JSON, a text PDF, or XLSX.');
 if(!raw.trim())throw Error('The file is empty.');
 return {name:file.name.slice(0,150),description:detail+(raw.length>LIMIT?' - excerpt only':''),content:raw.slice(0,LIMIT)+(raw.length>LIMIT?'\n[Remaining file content omitted: excerpt only]':'')};
}
