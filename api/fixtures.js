module.exports=async function(req,res){
 if(req.method!=='GET')return res.status(405).json({error:'GET only'});
 const key=process.env.FOOTBALL_DATA_API_KEY;if(!key)return res.status(503).json({error:'Football fixture provider not configured'});
 const now=new Date(),end=new Date(+now+13*86400000),day=d=>d.toISOString().slice(0,10);
 try{const r=await fetch('https://api.football-data.org/v4/competitions/PL/matches?dateFrom='+day(now)+'&dateTo='+day(end),{headers:{'X-Auth-Token':key},signal:AbortSignal.timeout(8000)});
 if(!r.ok)return res.status(502).json({error:'Fixture provider unavailable'});
 const data=await r.json();const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'});const date=v=>{const p=fmt.formatToParts(new Date(v));return ['year','month','day'].map(k=>p.find(x=>x.type===k).value).join('-')};
 const fixtures=(data.matches||[]).filter(m=>['TIMED','SCHEDULED'].includes(m.status)).map(m=>({day:date(m.utcDate),home:m.homeTeam.name,away:m.awayTeam.name}));
 res.setHeader('Cache-Control','s-maxage=900, stale-while-revalidate=300');return res.status(200).json({fixtures});
 }catch(e){return res.status(502).json({error:'Fixture provider unavailable'});}
};