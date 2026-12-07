import os, hmac
import numpy as np
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field
from statsforecast.models import AutoETS, CrostonClassic
from lightgbm import LGBMRegressor
from ortools.sat.python import cp_model

app = FastAPI()
class Series(BaseModel):
    id: str
    history: list[float] = Field(min_length=14,max_length=365)
    horizon: int = Field(ge=1,le=120)
class Request(BaseModel):
    series: list[Series] = Field(max_length=100)
def auth(key):
    expected=os.getenv("RB_ML_KEY","")
    if len(expected)<24 or not hmac.compare_digest(key or "",expected):
        raise HTTPException(403,"Unauthorized")
def predict(h,n,kind):
    if kind=="baseline":
        return np.repeat(np.mean(h[-14:]),n)
    if kind=="seasonal":
        return np.resize(h[-7:],n)
    if kind=="ets":
        return AutoETS(season_length=7).forecast(y=h,h=n)["mean"]
    if kind=="croston":
        return CrostonClassic().forecast(y=h,h=n)["mean"]
    def features(a,i):
        return [i%7,a[-1],a[-7],np.mean(a[-7:]),np.mean(a[-14:])]
    model=LGBMRegressor(n_estimators=60,max_depth=3,num_leaves=7,min_child_samples=5,verbosity=-1,n_jobs=1,random_state=42)
    model.fit([features(h[:i],i) for i in range(14,len(h))],h[14:])
    a=list(h);out=[]
    for _ in range(n):
        v=max(0,float(model.predict([features(a,len(a))])[0]));a.append(v);out.append(v)
    return np.array(out)
def forecast(s):
    h=np.asarray(s.history,dtype=float)
    if not np.isfinite(h).all() or (h<0).any() or (h>1000000).any(): raise ValueError("Invalid history")
    kinds=["baseline","seasonal"]
    if len(h)>=42:kinds+=["ets","croston"]
    if len(h)>=90:kinds+=["lightgbm"]
    cut=len(h)-7; scores={}
    for k in kinds:
        try:
            p=np.maximum(0,predict(h[:cut],7,k))
            if np.isfinite(p).all():scores[k]=float(np.abs(p-h[cut:]).sum())
        except Exception:pass
    best=min(scores,key=scores.get)
    p=np.maximum(0,predict(h,s.horizon,best))
    if not np.isfinite(p).all():raise ValueError("Invalid prediction")
    return {"id":s.id,"daily":p.tolist(),"name":best,"validation_mae":scores[best]/7}
@app.post("/forecast")
def run(req:Request,x_rb_key:str=Header(default="")):
    auth(x_rb_key)
    try:return {"series":[forecast(s) for s in req.series]}
    except ValueError as e:raise HTTPException(400,str(e))
class Candidate(BaseModel):
    id:str
    cost:int=Field(ge=1,le=100000000)
    pack:int=Field(ge=1,le=1000000)
    moq:int=Field(ge=0,le=10000000)
    qty:int=Field(ge=0,le=10000000)
    need:int=Field(ge=0,le=10000000)
    margin:int=Field(ge=0,le=100000000)
class Order(BaseModel):
    budget:int=Field(ge=0,le=100000000)
    candidates:list[Candidate]=Field(max_length=1000)
@app.post("/optimize")
def optimize(req:Order,x_rb_key:str=Header(default="")):
    auth(x_rb_key)
    m=cp_model.CpModel();costs=[];values=[];variables=[]
    for c in req.candidates:
        maximum=c.qty//c.pack
        q=m.NewIntVar(0,maximum,"q"+c.id); active=m.NewBoolVar("a"+c.id)
        m.Add(q<=maximum*active);m.Add(q>=max(1,(c.moq+c.pack-1)//c.pack)*active)
        useful=m.NewIntVar(0,min(c.need,c.qty),"u"+c.id);m.Add(useful<=q*c.pack)
        costs.append(q*c.pack*c.cost);values.append(useful*c.margin);variables.append((c,q))
    m.Add(sum(costs)<=req.budget);m.Maximize(sum(values))
    solver=cp_model.CpSolver();solver.parameters.max_time_in_seconds=3;solver.parameters.num_search_workers=1
    status=solver.Solve(m)
    if status not in (cp_model.OPTIMAL,cp_model.FEASIBLE):raise HTTPException(503,"No solution")
    return {"picks":[{"id":c.id,"qty":solver.Value(q)*c.pack} for c,q in variables if solver.Value(q)],"optimal":status==cp_model.OPTIMAL}
