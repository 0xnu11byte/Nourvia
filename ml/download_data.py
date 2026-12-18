"""Permitted public files only; do not evade access errors or redistribute restricted material."""
import urllib.request,urllib.parse,json,zipfile,io,hashlib
from pathlib import Path
root=Path(__file__).resolve().parent/'data'/'raw';root.mkdir(parents=True,exist_ok=True)
sources={
 'uci': 'https://archive.ics.uci.edu/static/public/409/daily+demand+forecasting+orders.zip',
 'finland': 'https://zenodo.org/records/20825233/files/'+urllib.parse.quote('Food waste data school Finland 2024-2025.xlsx')+'?download=1',
 'novanimal_metadata':'https://zenodo.org/api/records/3890931',
 'sweden_metadata':'https://data.mendeley.com/datasets/4zr5dwnbbv/2'
}
for name,url in sources.items():
 try:
  with urllib.request.urlopen(url,timeout=12) as r: data=r.read(8_000_000)
  if name=='uci':
   with zipfile.ZipFile(io.BytesIO(data)) as z: (root/'Daily_Demand_Forecasting_Orders.csv').write_bytes(z.read('Daily_Demand_Forecasting_Orders.csv'))
  elif name=='finland':
   if hashlib.md5(data).hexdigest()!='3f7e610fedc1810f7e8bc1bd47103ee7':raise ValueError('Publisher MD5 mismatch')
   (root/'finland.xlsx').write_bytes(data)
  else:
   # Metadata only; confirm data rights and schema before downloading a candidate.
   print(name,'metadata reachable; raw data not automatically redistributed');continue
  print(name,'downloaded',len(data),'bytes')
 except Exception as e:print(name,'unavailable:',type(e).__name__,str(e))
