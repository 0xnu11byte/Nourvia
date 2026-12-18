"""Offline authorized challenger only. Never changes production/demo artifacts."""
from train import features,validate,metric,FEATURES,export,dump
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.linear_model import Ridge
import argparse,pandas as pd, numpy as np,hashlib
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('csv',type=Path);p.add_argument('--out',type=Path,required=True);a=p.parse_args()
if a.out.exists():raise SystemExit('Use a fresh output directory; never overwrite a champion.')
df=pd.read_csv(a.csv,keep_default_na=False,na_values={'actual_demand':['','NA'],'unmet':['','NA']})
for col in ['stockout','censored']:
 if df[col].dtype!=bool:
  df[col]=df[col].map({'true':True,'false':False,'True':True,'False':False,True:True,False:False})
  if df[col].isna().any():raise ValueError('Invalid boolean '+col)
quality=validate(df);f=features(df);dates=sorted(f.date.unique())
if len(dates)<60 or len(f)<120:raise SystemExit('Insufficient history for meaningful challenger evaluation (minimum 60 dates, 120 uncensored rows).')
n=len(dates);train=f[f.date<dates[int(n*.7)]];val=f[(f.date>=dates[int(n*.7)])&(f.date<dates[int(n*.85)])];test=f[f.date>=dates[int(n*.85)]]
models={'ridge':Ridge(alpha=20),'boost':GradientBoostingRegressor(n_estimators=80,max_depth=2,random_state=42)}
for model in models.values():model.fit(train[FEATURES],train.y)
scores={k:metric(val.y.to_numpy(),m.predict(val[FEATURES])) for k,m in models.items()};name=min(scores,key=lambda n:scores[n]['mae']);m=models[name]
# Keep validation separate; no real-world calibration or automatic promotion.
res=metric(test.y.to_numpy(),m.predict(test[FEATURES]));baseline=metric(test.y.to_numpy(),np.ceil(test.registered*test.legacy_median))
a.out.mkdir(parents=True)
dump(a.out/'challenger.json',{'schema':1,'provenance':'authorized challenger NOT approved','features':FEATURES,'model':export(m),'algorithm':name,'source_types':sorted(df.source.unique().tolist()),'dataset_sha256':hashlib.sha256(a.csv.read_bytes()).hexdigest()})
dump(a.out/'evaluation.json',{'quality':quality,'validation':scores,'test':res,'legacy_test':baseline,'status':'requires human approval, provenance audit, calibration, deployment review','split_counts':[len(train),len(val),len(test)]})
print('Challenger written; no promotion:',name,res)
