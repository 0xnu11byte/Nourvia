"""CPU-only reproducible synthetic benchmark, training, exports and reports."""
import argparse, hashlib, json, math, time
from pathlib import Path
import numpy as np
import pandas as pd
import sklearn
from sklearn.linear_model import LinearRegression, Ridge
from sklearn.ensemble import RandomForestRegressor, ExtraTreesRegressor, GradientBoostingRegressor, HistGradientBoostingRegressor
from sklearn.inspection import permutation_importance
from sklearn.metrics import r2_score
ROOT=Path(__file__).resolve().parent
REPORT=ROOT/'reports'; DATA=ROOT/'data'; ART=ROOT/'artifacts'
FEATURES=['registered','breakfast','lunch','weekend','month_sin','month_cos','special_menu','rain','weather_missing','event','hist_rate','hist_last','hist_count']
def dump(path,obj): path.write_text(json.dumps(obj,indent=2,allow_nan=False)+'\n')
def generate(seed=42,kitchens=8,days=730,start='2024-01-01',shift=0):
    rng=np.random.default_rng(seed); rows=[]
    biases=rng.normal(0,.045,kitchens)
    dates=pd.date_range(start,periods=days)
    for d in dates:
        for k in range(kitchens):
            for i,slot in enumerate(['breakfast','lunch','dinner']):
                reg=int(rng.integers(55,380)); rain=rng.random()<.23; unknown=rng.random()<.1
                special=rng.random()<.18; event=rng.random()<.12
                rate=.84+biases[k]+[ -.10,.02,0][i]-.075*(d.dayofweek>=5)-.055*rain+.05*special-.10*event+.025*math.sin(d.month*math.pi/6)+shift
                rate+=.025*special*(i==2)+.018*(reg>250)+rng.normal(0,.045)
                demand=int(max(0, rng.binomial(reg,np.clip(rate,.15,.98))+rng.poisson(3)+ (rng.integers(15,40) if rng.random()<.025 else 0)))
                cooked=int(max(0,round(reg*(.82+biases[k])+rng.normal(0,12))))
                served=min(cooked,demand); unmet=demand-served; censored=unmet>0 and rng.random()<.16
                rows.append(dict(kitchen=f'sim-{seed}-{k}',date=d.strftime('%Y-%m-%d'),slot=slot,registered=reg,menu='special' if special else 'regular',weather='' if unknown else ('rain' if rain else 'clear'),event='event' if event else '',prepared=cooked,served=served,unmet=None if censored else unmet,leftover=cooked-served,stockout=unmet>0,censored=censored,actual_demand=None if censored else demand,source='synthetic',seed=seed))
    return pd.DataFrame(rows)
def validate(df):
    assert not df.duplicated(['kitchen','date','slot']).any()
    assert pd.to_datetime(df.date,format='%Y-%m-%d').notna().all()
    assert df.slot.isin(['breakfast','lunch','dinner']).all()
    assert (df[['registered','prepared','served','leftover']]>=0).all().all()
    assert (df.served+df.leftover==df.prepared).all()
    assert (df.registered>0).all()
    good=~df.censored
    assert df.loc[~good,'actual_demand'].isna().all()
    assert df.loc[good,'unmet'].notna().all()
    assert (df.loc[good,'unmet']>=0).all()
    assert (df.loc[good,'served']+df.loc[good,'unmet']==df.loc[good,'actual_demand']).all()
    return {'records':len(df),'censored_excluded':int(df.censored.sum()),'valid_labels':int(good.sum()),'weather_missing':int((df.weather=='').sum()),'stockouts':int(df.stockout.sum())}
def features(df):
    # Process sorted dates; history strictly previous dates, per kitchen and slot.
    rows=[]; hist={}
    for r in df.sort_values(['date','kitchen','slot']).itertuples():
        h=hist.setdefault((r.kitchen,r.slot),[]); last=h[-28:]
        rates=sorted(min(1,y/reg) for y,reg in last); rate=float(np.median(rates)) if last else .85
        lower_median=rates[(len(rates)-1)//2] if rates else .85
        upper=rates[int((len(rates)-1)*.8)] if rates else .85
        last_d=last[-1][0] if last else r.registered*.85
        d=pd.Timestamp(r.date)
        f=[r.registered,int(r.slot=='breakfast'),int(r.slot=='lunch'),int(d.dayofweek>=5),math.sin(d.month*math.pi/6),math.cos(d.month*math.pi/6),int(r.menu=='special'),int(r.weather=='rain'),int(not r.weather),int(bool(r.event)),rate,last_d,len(last)]
        if not r.censored:
            rows.append(dict(zip(FEATURES,f))|{'y':int(r.actual_demand),'date':r.date,'kitchen':r.kitchen,'slot':r.slot,'legacy_median':lower_median,'legacy_upper':upper,'historical_median':float(np.median([y for y,reg in last])) if last else r.registered*.85})
            h.append((int(r.actual_demand),r.registered))
    return pd.DataFrame(rows)
def metric(y,p):
    p=np.maximum(0,np.rint(p)); e=p-y; short=np.maximum(-e,0); excess=np.maximum(e,0)
    return dict(n=len(y),mae=float(np.mean(abs(e))),rmse=float(np.sqrt(np.mean(e**2))),wape=float(100*sum(abs(e))/sum(y)) if sum(y) else None,bias=float(np.mean(e)),median_ae=float(np.median(abs(e))),r2=float(r2_score(y,p)),shortfall=int(sum(short)),excess=int(sum(excess)),short_days=int(sum(e<0)),excess_days=int(sum(e>0)),worst_shortfall=int(max(short)),total_pred=int(sum(p)),total_actual=int(sum(y)))
def original():
    rng=np.random.default_rng(42); dt=pd.date_range('2025-01-01',periods=420); reg=rng.integers(160,241,420); wk=(dt.dayofweek>=5).astype(int); rain=rng.binomial(1,.2,420); festival=rng.binomial(1,.08,420); special=rng.binomial(1,.22,420)
    y=np.clip(np.rint(reg*(.86-.06*wk-.06*rain-.13*festival+.06*special)+rng.normal(0,9,420)),0,reg)
    x=np.column_stack([reg,wk,rain,festival,special]); opts=[]
    for leaf in (1,3,6):
        m=RandomForestRegressor(n_estimators=120,min_samples_leaf=leaf,random_state=42,n_jobs=2).fit(x[:294],y[:294])
        opts.append((metric(y[294:357],m.predict(x[294:357]))['mae'],leaf))
    leaf=min(opts)[1]; m=RandomForestRegressor(n_estimators=120,min_samples_leaf=leaf,random_state=42,n_jobs=2).fit(x[:357],y[:357]); p=m.predict(x[357:])
    baseline=np.array([np.median(y[:357][wk[:357]==w][-28:]) for w in wk[357:]])
    dump(REPORT/'benchmark_results.json',{'method':'Approximation: exact original code absent; start date, coefficients, rates and RNG inferred, not adjusted to reproduce reported scores','split':[294,63,63],'leaf':leaf,'validation':opts,'median':metric(y[357:],baseline),'forest':metric(y[357:],p),'reserve':{str(k):metric(y[357:],p+k) for k in [0,12,18]}})
def tree(t):
    return {'left':t.children_left.tolist(),'right':t.children_right.tolist(),'feature':t.feature.tolist(),'threshold':t.threshold.tolist(),'value':t.value[:,0,0].tolist()}
def export(m):
    if isinstance(m,(LinearRegression,Ridge)):return {'kind':'linear','coef':m.coef_.tolist(),'intercept':float(m.intercept_)}
    if isinstance(m,(RandomForestRegressor,ExtraTreesRegressor)):return {'kind':'forest','trees':[tree(t.tree_) for t in m.estimators_]}
    if isinstance(m,GradientBoostingRegressor):return {'kind':'boost','trees':[tree(t.tree_) for t in m.estimators_.flat],'base':float(m.init_.constant_[0,0]),'scale':m.learning_rate}
    raise ValueError('Not portable')
def portable(m,x):
    if m['kind']=='linear':return m['intercept']+np.dot(x,m['coef'])
    def eval_tree(t):
        n=0
        while t['left'][n]!=-1:n=t['left'][n] if np.float32(x[t['feature'][n]])<=t['threshold'][n] else t['right'][n]
        return t['value'][n]
    vals=[eval_tree(t) for t in m['trees']]
    return np.mean(vals) if m['kind']=='forest' else m['base']+m['scale']*sum(vals)
def main():
    pa=argparse.ArgumentParser();pa.add_argument('--kitchens',type=int,default=8);pa.add_argument('--days',type=int,default=730);pa.add_argument('--seed',type=int,default=42);pa.add_argument('--quick',action='store_true');pa.add_argument('--authorized-csv',type=Path,help='Offline canonical aggregate rows; separate challenger evaluation only');args=pa.parse_args()
    for p in [REPORT,DATA,ART]:p.mkdir(exist_ok=True)
    original()
    raw=generate(args.seed,args.kitchens,args.days);quality=validate(raw)
    raw.to_csv(DATA/'synthetic.csv.gz',index=False,compression={'method':'gzip','mtime':0})
    f=features(raw);dates=sorted(f.date.unique()); n=len(dates)
    train=f[f.date<dates[int(n*.7)]]; val=f[(f.date>=dates[int(n*.7)])&(f.date<dates[int(n*.8)])];cal=f[(f.date>=dates[int(n*.8)])&(f.date<dates[int(n*.85)])];test=f[f.date>=dates[int(n*.85)]]
    # Tuning on early chronological windows: one expanding fold and latest validation.
    specs={'Linear':[(LinearRegression,{})],'Ridge':[(Ridge,{'alpha':a}) for a in [1,20,100]],'RandomForest':[(RandomForestRegressor,dict(n_estimators=45,max_depth=d,min_samples_leaf=l,random_state=42,n_jobs=2)) for d,l in [(5,10),(8,5)]], 'ExtraTrees':[(ExtraTreesRegressor,dict(n_estimators=45,max_depth=d,min_samples_leaf=5,random_state=42,n_jobs=2)) for d in [5,8]],'GradientBoost':[(GradientBoostingRegressor,dict(n_estimators=80,max_depth=d,learning_rate=.08,random_state=42)) for d in [2,3]],'HistGradientBoost':[(HistGradientBoostingRegressor,dict(max_iter=100,max_leaf_nodes=d,random_state=42,early_stopping=False)) for d in [15,31]]}
    models={}; trials=[]; timings={}; best_params={}
    trdates=sorted(train.date.unique()); cut=trdates[int(len(trdates)*.8)]; early=train[train.date<cut]; late=train[train.date>=cut]
    for name,configs in specs.items():
        options=[]
        for ctor,kw in configs[:1] if args.quick else configs:
            st=time.perf_counter(); scores=[]
            for a,b in [(early,late),(train,val)]:
                m=ctor(**kw).fit(a[FEATURES],a.y);scores.append(metric(b.y.to_numpy(),m.predict(b[FEATURES]))['mae'])
            score=float(np.mean(scores));trials.append({'model':name,'parameters':kw,'fold_mae':scores,'mean_mae':score,'seconds':time.perf_counter()-st});options.append((score,ctor,kw))
        score,ctor,kw=min(options,key=lambda x:x[0]);best_params[name]=kw
        st=time.perf_counter();models[name]=ctor(**kw).fit(pd.concat([train,val])[FEATURES],pd.concat([train,val]).y);timings[name]=time.perf_counter()-st
    # Predeclared selection: smallest average chronological validation MAE among portable candidates.
    # HGB is reported as a non-deployable challenger; no private sklearn tree-format dependence.
    ranked=sorted(specs,key=lambda name:min(t['mean_mae'] for t in trials if t['model']==name))
    winner=next(n for n in ranked if n!='HistGradientBoost');m=models[winner]; exported=export(m)
    cp=np.maximum(0,np.rint(m.predict(cal[FEATURES]))); residual=cal.y.to_numpy()-cp
    q=float(np.quantile(abs(residual),min(1,math.ceil((len(residual)+1)*.8)/len(residual)),method='higher'))
    # planning penalty 3:1, empirical residual 75th percentile (calibration only).
    reserve=max(0,int(math.ceil(np.quantile(residual,.75,method='higher'))))
    artifact={'schema':1,'version':f'simulation-{winner.lower()}-{args.seed}-v1','provenance':'synthetic demonstration only','features':FEATURES,'model':exported,'interval_radius':q,'reserve':reserve,'residuals':np.sort(residual).astype(int).tolist(),'calibration_n':len(residual),'registration_range':[55,379],'trained_through':val.date.max(),'selection':winner}
    dump(ART/'model.json',artifact);sha=hashlib.sha256((ART/'model.json').read_bytes()).hexdigest();(ART/'model.sha256').write_text(sha+'\n')
    parity=max(abs(portable(exported,x)-y) for x,y in zip(test[FEATURES].iloc[:128].to_numpy(),m.predict(test[FEATURES].iloc[:128])))
    assert parity<1e-5,parity
    dump(REPORT/'parity_vectors.json',[{'features':x.tolist(),'expected':float(y)} for x,y in zip(test[FEATURES].iloc[:32].to_numpy(),m.predict(test[FEATURES].iloc[:32]))])
    y=test.y.to_numpy(); preds={'Registrations':test.registered.to_numpy(),'Existing attendance median':np.ceil(test.registered*test.legacy_median),'Last comparable':test.hist_last,'Historical median 28':test.historical_median}
    # Exact legacy lower order-statistic attendance median, with prior scoped services only.
    for name,model in models.items():preds[name]=model.predict(test[FEATURES])
    rows=[]
    for name,p in preds.items():
        entry={'model':name}|metric(y,p)
        if name in models:
            st=time.perf_counter();model=models[name];model.predict(test[FEATURES].iloc[:128]);entry['batch_ms_per_row']=(time.perf_counter()-st)*1000/128
            if name!='HistGradientBoost':entry['portable_artifact_bytes']=len(json.dumps(export(model)).encode())
        rows.append(entry)
    pd.DataFrame(rows).to_csv(REPORT/'model_comparison.csv',index=False)
    p=np.maximum(0,np.rint(preds[winner])); low=np.maximum(0,p-q);high=p+q
    policy=[]
    for label,prep in [('point',p),('fixed12',p+12),('fixed18',p+18),('10percent',p+np.ceil(p*.1)),('calibrated75',p+reserve),('existing initial',preds['Existing attendance median']),('existing upper',np.ceil(test.registered*test.legacy_upper))]:
        e=metric(y,prep);policy.append({'policy':label,**e,'illustrative_cost':3*e['shortfall']+e['excess']})
    pd.DataFrame(policy).to_csv(REPORT/'reserve_policy_results.csv',index=False)
    independent=generate(args.seed+100,3,160,'2026-01-01',-.045);validate(independent);ind=features(independent); ip=np.maximum(0,np.rint(m.predict(ind[FEATURES])));iy=ind.y.to_numpy()
    def interval(a,b):return {'n':len(a),'coverage':float(np.mean(abs(a-b)<=q)),'mean_width':float(np.mean(b+q-np.maximum(0,b-q)))}
    dump(REPORT/'interval_evaluation.json',{'method':'80% chronological calibration absolute residual empirical interval; not a guarantee under shift','radius':q,'test':interval(y,p),'unseen_kitchen_shift':interval(iy,ip),'by_slot':{s:interval(y[test.slot==s],p[test.slot==s]) for s in test.slot.unique()},'risk':'empirical residual scenario frequencies only, not calibrated real-world probabilities'})
    pd.DataFrame({'date':test.date,'kitchen':test.kitchen,'slot':test.slot,'actual':y,'predicted':p,'low':low,'high':high}).to_csv(REPORT/'test_predictions.csv',index=False)
    importance=permutation_importance(m,cal[FEATURES],cal.y,n_repeats=3,random_state=42,scoring='neg_mean_absolute_error',n_jobs=1)
    pd.DataFrame({'feature':FEATURES,'mae_increase':importance.importances_mean}).sort_values('mae_increase',ascending=False).to_csv(REPORT/'feature_importance.csv',index=False)
    dump(REPORT/'data_quality_report.json',quality);dump(REPORT/'training_metadata.json',{'seed':args.seed,'kitchens':args.kitchens,'days':args.days,'sklearn':sklearn.__version__,'numpy':np.__version__,'splits':{k:{'n':len(v),'start':v.date.min(),'end':v.date.max()} for k,v in [('train',train),('validation',val),('calibration',cal),('test',test)]},'trials':trials,'selected':winner,'validation_rank':ranked,'best_parameters':best_params,'train_seconds':timings,'artifact_bytes':(ART/'model.json').stat().st_size,'sha256':sha,'parity_max_abs':float(parity),'independent_shift':metric(iy,ip),'selection_policy':'lowest mean expanding-fold MAE among portable trained models; HGB challenger only; simulation only, no promotion to real operations'})
    if args.authorized_csv:
        # Validate separately; do not overwrite/promote deployed artifact with real rows.
        authorized=pd.read_csv(args.authorized_csv,keep_default_na=False,na_values={'actual_demand':['','NA'],'unmet':['','NA']})
        dump(REPORT/'authorized_quality.json',validate(authorized))
    import matplotlib;matplotlib.use('Agg');import matplotlib.pyplot as plt
    fig,ax=plt.subplots(2,2,figsize=(12,8));ax[0,0].scatter(raw.registered,raw.actual_demand,s=2,alpha=.15);ax[0,0].set(xlabel='Registrations',ylabel='Demand',title='Synthetic registrations vs demand');ax[0,1].hist(y-p,bins=35,color='#ff863d');ax[0,1].set(title='Holdout residuals',xlabel='Demand − forecast');ax[1,0].plot(y[:100],label='Actual');ax[1,0].plot(p[:100],label='Forecast');ax[1,0].legend();ax[1,0].set(title='First 100 held-out services');ax[1,1].barh([r['model'] for r in rows],[r['mae'] for r in rows],color='#176b82');ax[1,1].set(title='Holdout MAE (portions)');fig.tight_layout();fig.savefig(REPORT/'synthetic_evaluation.png',dpi=135);plt.close(fig)
    print(winner,quality,metric(y,p), 'artifact',sha, 'parity',parity)
if __name__=='__main__':main()
