"""Authorized aggregate export; never called by training automatically."""
import argparse,os,json,urllib.request,urllib.parse,csv
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('--endpoint',required=True);p.add_argument('--out',type=Path,required=True);p.add_argument('--kitchen-alias',required=True);p.add_argument('--unmet-complete',action='store_true',help='Only if the operator confirms that zero unmet really means zero missed diners');args=p.parse_args()
url=urllib.parse.urlparse(args.endpoint)
if url.scheme!='https' or not url.netloc or url.username or url.password or url.query or url.fragment:raise SystemExit('Use a trusted HTTPS API Endpoint.')
token=os.environ.get('NOURVIA_ACCESS_TOKEN')
if not token:raise SystemExit('Set a temporary Cognito access token in the environment (do not commit it).')
if args.out.exists():raise SystemExit('Choose a new private output path.')
with urllib.request.urlopen(urllib.request.Request(args.endpoint.rstrip('/')+'/services',headers={'Authorization':'Bearer '+token}),timeout=30) as r:items=json.load(r)['items']
fields=['kitchen','date','slot','registered','menu','weather','event','prepared','served','unmet','leftover','stockout','censored','actual_demand','source']
with args.out.open('x',newline='',encoding='utf8') as f:
 w=csv.DictWriter(f,fieldnames=fields);w.writeheader()
 for item in items:
  i,a=item['input'],item['actuals'];stockout=a['served']>=a['cooked'] or a['unmet']>0;censored=stockout and a['unmet']==0 and not args.unmet_complete
  w.writerow(dict(kitchen=args.kitchen_alias,date=i['serviceDate'],slot=i['slot'],registered=i['registered'],menu='special' if any('special' in x.lower().split() for x in i['menu']) else 'regular',weather='rain' if 'rain' in i.get('weather','').lower() else ('clear' if i.get('weather') else ''),event=i.get('event',''),prepared=a['cooked'],served=a['served'],unmet='NA' if censored else a['unmet'],leftover=a['leftover'],stockout=stockout,censored=censored,actual_demand='NA' if censored else a['served']+a['unmet'],source='authorized_export'))
print('Rows:',len(items),'; private export. Current backend list limit applies; request a reviewed paginated export for longer histories.')
