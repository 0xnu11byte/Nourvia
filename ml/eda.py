import pandas as pd,json
from pathlib import Path
root=Path(__file__).resolve().parent;r=root/'reports';d=pd.read_csv(root/'data/synthetic.csv.gz');t=pd.read_csv(r/'test_predictions.csv')
t['absolute_error']=(t.actual-t.predicted).abs();t['covered']=(t.actual>=t.low)&(t.actual<=t.high)
d['weekday']=pd.to_datetime(d.date).dt.day_name();d['attend_rate']=d.actual_demand/d.registered;d['weather']=d.weather.fillna('missing');d['event']=d.event.fillna('none')
profile={'records':len(d),'registration_summary':d.registered.describe().to_dict(),'demand_summary':d.actual_demand.describe().to_dict(),'attendance_rate_summary':d.attend_rate.describe().to_dict(),'missing_counts':d.isna().sum().to_dict(),'groups':{},'outcome_totals':{'prepared':int(d.prepared.sum()),'served':int(d.served.sum()),'leftover':int(d.leftover.sum())}}
for k in ['weekday','slot','kitchen','menu','weather','event']:profile['groups'][k]=d.groupby(k).actual_demand.agg(['count','mean','std']).fillna(0).to_dict('index')
(r/'synthetic_eda.json').write_text(json.dumps(profile,indent=2))
t=t.merge(d[['date','kitchen','slot','event','weather']],on=['date','kitchen','slot'],how='left')
out=[]
for k in ['slot','weather','event']:
 for key,g in t.groupby(k):out.append(dict(group=k,value=key,n=len(g),mae=g.absolute_error.mean(),wape=100*g.absolute_error.sum()/g.actual.sum(),coverage=g.covered.mean()))
pd.DataFrame(out).to_csv(r/'holdout_subgroups.csv',index=False)
