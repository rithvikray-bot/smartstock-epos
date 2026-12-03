const {Pool}=require('pg');
const {createHash,timingSafeEqual}=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
let pool, init;
function sha(v){return createHash('sha256').update(v).digest('hex')}
function fail(status,message){const e=new Error(message);e.status=status;throw e}
function check(v,msg){if(!v)fail(400,msg)}
const integer=(n,min=0)=>Number.isSafeInteger(n)&&n>=min&&n<=2147483647;
const str=(x,n=180)=>typeof x==='string'&&x.length>0&&x.length<=n;
const pence=n=>{check(typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=21474836,'Invalid monetary amount');return Math.round(n*100)};
const connection=()=>process.env.DATABASE_URL||process.env.POSTGRES_URL;
function db(){if(!pool)pool=new Pool({connectionString:connection(),max:2,connectionTimeoutMillis:8000,idleTimeoutMillis:10000});return pool}
async function schema(){if(!init)init=db().query(fs.readFileSync(path.join(process.cwd(),'db/schema.sql'),'utf8')).catch(e=>{init=null;throw e});await init}
function normalizeAccessKey(v){return String(v||'').normalize('NFKC').replace(/[\u2010-\u2015\u2212]/g,'-').replace(/[\s\u200b-\u200d\ufeff]/g,'').toLowerCase()}
function validKey(req){const k=normalizeAccessKey(process.env.SMARTSTOCK_ACCESS_KEY);const header=String(req.headers.authorization||'');const match=header.match(/^Bearer\s+(.+)$/i);const got=match?normalizeAccessKey(match[1]):'';return k.length>=24&&got.length>0&&timingSafeEqual(Buffer.from(sha(got)),Buffer.from(sha(k)))}
function validate(body){
  const s=body?.snapshot,rs=body?.receipts;
  check(s?.version===1&&Array.isArray(s.catalogue)&&s.db&&Array.isArray(s.db.inventory)&&Array.isArray(s.db.ledger)&&s.applied&&typeof s.applied==='object','Invalid workspace');
  check(Array.isArray(rs)&&rs.length<=20000&&s.db.inventory.length<=20000&&s.db.ledger.length<=100000,'Workspace size limit');
  check(integer(body.revision),'Invalid revision');
  const keys=new Set(),barcodes=new Set(),ids=new Set();
  const products=s.db.inventory.map(i=>{
    check(str(i.store,80)&&str(i.sku,80)&&str(i.name)&&integer(i.stock),'Invalid product or stock');
    const key=i.store+'|'+i.sku;check(!keys.has(key),'Duplicate store/SKU');keys.add(key);
    const bc=i.barcode||s.catalogue.find(p=>p.sku===i.sku)?.barcode||null;
    if(bc){check(str(bc,100)&&!barcodes.has(i.store+'|'+bc),'Duplicate barcode');barcodes.add(i.store+'|'+bc)}
    return {store_id:i.store,sku:i.sku,barcode:bc,name:i.name,stock:i.stock,cost_pence:pence(i.cost),price_pence:pence(i.price),details:i};
  });
  const receipts=rs.map(r=>{
    check(str(r.id,100)&&!ids.has(r.id)&&str(r.store,80)&&Number.isFinite(r.ts)&&r.ts>0&&r.ts<4102444800000&&['Cash','Card'].includes(r.method)&&typeof r.voided==='boolean'&&Array.isArray(r.lines)&&r.lines.length>0&&r.lines.length<=500,'Invalid receipt');
    ids.add(r.id);let subtotal=0;
    const lines=r.lines.map((l,i)=>{check(str(l.sku,80)&&str(l.name)&&integer(l.qty,1)&&typeof l.disc==='number'&&l.disc>=0&&l.disc<=100,'Invalid receipt line');const amount=pence(l.total);check(Math.abs(amount-Math.round(l.price*l.qty*(1-l.disc/100)*100))<=1,'Receipt line total mismatch');subtotal+=amount;return {receipt_id:r.id,line_no:i,sku:l.sku,name:l.name,qty:l.qty,price_pence:pence(l.price),total_pence:amount}});
    check(Math.abs(subtotal-pence(r.cd||0)-pence(r.total))<=1,'Receipt total mismatch');
    check(s.applied[r.id]===!r.voided,'Receipt stock reconciliation mismatch');
    return {id:r.id,sold_at:new Date(r.ts).toISOString(),store_id:r.store,method:r.method,total_pence:pence(r.total),voided:r.voided,payload:r,lines};
  });
  const movements=s.db.ledger.map(l=>{check(str(l.id,120)&&str(l.store,80)&&str(l.sku,80)&&str(l.type,100)&&Number.isSafeInteger(l.qty)&&Math.abs(l.qty)<=2147483647,'Invalid stock movement');return {id:l.id,store_id:l.store,sku:l.sku,movement_type:l.type,qty:l.qty,details:l}});
  return {s,products,receipts,movements};
}
async function write(body){
 const {s,products,receipts,movements}=validate(body);
 const digest=sha(JSON.stringify({snapshot:s,receipts:body.receipts}));
 const c=await db().connect();
 try{
  await c.query('BEGIN');
  const row=(await c.query('SELECT revision,digest FROM ss_workspace WHERE id=1 FOR UPDATE')).rows[0];
  if(row.digest===digest){await c.query('COMMIT');return {revision:row.revision,replayed:true}}
  if(row.revision!==body.revision)fail(409,'Workspace changed on another device. Do not overwrite; export local data and reconcile.');
  const existing=(await c.query('SELECT id,payload,voided FROM ss_receipts')).rows;
  const incoming=new Map(receipts.map(r=>[r.id,r]));
  for(const old of existing){
    const next=incoming.get(old.id);if(!next)fail(409,'Saved receipt missing from device. Sync refused.');
    if(old.voided&&!next.voided)fail(409,'Cannot reverse a previously voided receipt.');
    const same=(await c.query("SELECT ($1::jsonb - 'voided') = ($2::jsonb - 'voided') AS ok",[JSON.stringify(old.payload),JSON.stringify(next.payload)])).rows[0].ok;
    if(!same)fail(409,'Existing receipt cannot be rewritten.');
  }
  await c.query('DELETE FROM ss_products');
  await c.query('INSERT INTO ss_products SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(store_id text,sku text,barcode text,name text,stock integer,cost_pence integer,price_pence integer,details jsonb)',[JSON.stringify(products)]);
  await c.query('INSERT INTO ss_receipts SELECT id,sold_at,store_id,method,total_pence,voided,payload FROM jsonb_to_recordset($1::jsonb) AS x(id text,sold_at timestamptz,store_id text,method text,total_pence integer,voided boolean,payload jsonb) ON CONFLICT(id) DO UPDATE SET voided=EXCLUDED.voided,payload=EXCLUDED.payload',[JSON.stringify(receipts)]);
  await c.query('INSERT INTO ss_receipt_lines SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(receipt_id text,line_no integer,sku text,name text,qty integer,price_pence integer,total_pence integer) ON CONFLICT DO NOTHING',[JSON.stringify(receipts.flatMap(r=>r.lines))]);
  await c.query('INSERT INTO ss_stock_movements SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(id text,store_id text,sku text,movement_type text,qty integer,details jsonb) ON CONFLICT DO NOTHING',[JSON.stringify(movements)]);
  const updated=(await c.query('UPDATE ss_workspace SET revision=revision+1,digest=$1,snapshot=$2::jsonb,updated_at=now() WHERE id=1 RETURNING revision',[digest,JSON.stringify(s)])).rows[0];
  await c.query('COMMIT');return updated;
 }catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
}
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(!connection()||!(process.env.SMARTSTOCK_ACCESS_KEY||'').length||process.env.SMARTSTOCK_ACCESS_KEY.length<24)return res.status(503).json({error:'SQL database or store access key not configured'});
 if(!validKey(req))return res.status(401).json({error:'Store access key required'});
 if(!['GET','POST'].includes(req.method))return res.status(405).json({error:'Method not allowed'});
 try{
  await schema();
  if(req.method==='POST'){const b=typeof req.body==='string'?JSON.parse(req.body):req.body;return res.status(200).json(await write(b))}
  if(req.query?.report==='revision'){
   const q=await db().query('SELECT revision FROM ss_workspace WHERE id=1');return res.status(200).json(q.rows[0]);
  }
  if(req.query?.report==='daily'){
   const q=await db().query("SELECT sale_date::text,store_id,transactions::int,revenue_pence::text,voids::int FROM ss_daily_sales ORDER BY sale_date DESC,store_id LIMIT 3660");
   return res.status(200).json({days:q.rows});
  }
  const c=await db().connect();try{
   await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
   const row=(await c.query('SELECT revision,snapshot,updated_at FROM ss_workspace WHERE id=1')).rows[0];
   const receipts=(await c.query('SELECT payload FROM ss_receipts ORDER BY sold_at,id')).rows.map(r=>r.payload);
   await c.query('COMMIT');return res.status(200).json({...row,receipts});
  }catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
 }catch(e){console.error('SmartStock sync:',e.code||e.status||e.name);return res.status(e.status||500).json({error:e.status?e.message:'SQL operation failed; local records are unchanged.'})}
};
