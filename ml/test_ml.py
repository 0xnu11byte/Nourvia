import unittest
import numpy as np
from train import generate,validate,features,portable,FEATURES
import json
from pathlib import Path
class TestData(unittest.TestCase):
 def test_repeat_and_valid(self):
  a=generate(42,2,12);b=generate(42,2,12);self.assertTrue(a.equals(b));self.assertEqual(validate(a)['records'],72)
 def test_invalid(self):
  a=generate(42,1,5);a.loc[0,'prepared']=-1
  with self.assertRaises(AssertionError):validate(a)
 def test_duplicate(self):
  a=generate(2,1,5);a.loc[1,['kitchen','date','slot']]=a.loc[0,['kitchen','date','slot']]
  with self.assertRaises(AssertionError):validate(a)
 def test_censored_excluded(self):
  a=generate(42,2,30);self.assertEqual(len(features(a)),int((~a.censored).sum()))
 def test_future_target_no_leakage(self):
  a=generate(4,2,20);b=a.copy();cut='2024-01-10';ix=(b.date>=cut)&~b.censored
  b.loc[ix,'actual_demand']+=100
  x=features(a);y=features(b)
  self.assertTrue(x[x.date<=cut][FEATURES].equals(y[y.date<=cut][FEATURES]))
 def test_cross_kitchen(self):
  a=generate(12,2,20);b=a.copy();ix=(b.kitchen==a.kitchen.iloc[0])&~b.censored;b.loc[ix,'actual_demand']+=20
  x=features(a);y=features(b);self.assertTrue(x[x.kitchen!=a.kitchen.iloc[0]][FEATURES].equals(y[y.kitchen!=a.kitchen.iloc[0]][FEATURES]))
 def test_portable(self):
  root=Path(__file__).resolve().parent
  a=json.loads((root/'artifacts/model.json').read_text())
  for v in json.loads((root/'reports/parity_vectors.json').read_text()):self.assertAlmostEqual(portable(a['model'],v['features']),v['expected'],places=5)
if __name__=='__main__':unittest.main()
