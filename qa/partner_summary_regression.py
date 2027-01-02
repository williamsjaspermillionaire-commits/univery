#!/usr/bin/env python3
import os,unittest
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright,expect
import browser_regression as base
class SummaryApi(base.FakeApi):
 def __init__(self):super().__init__();self.roles=['customer','merchant','rider'];self.fail_summary=False
 def handle(self,route):
  u=urlparse(route.request.url)
  if u.hostname!='univery-qa.invalid':return super().handle(route)
  headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Expose-Headers':'Content-Range','Content-Range':'0-59/75'}
  if route.request.method=='OPTIONS':return route.fulfill(status=204,headers=headers)
  if u.path=='/rest/v1/orders':
   rows=[dict(base.ORDER,id=f'80000000-0000-4000-8000-{i:012}',status='completed',payment_status='paid',subtotal_kobo=100000,delivery_fee_kobo=30000,merchant_commission_kobo=10000,merchant_net_kobo=90000,assigned_rider_id=base.U,updated_at=base.NOW) for i in range(60)]
   return route.fulfill(json=rows,headers=headers)
  if u.path.endswith('/get_my_merchant_operational_summary') or u.path.endswith('/get_my_rider_operational_summary'):
   if self.fail_summary:return route.fulfill(status=400,json={'message':'Synthetic summary unavailable'},headers=headers)
   s={'paid_orders_today':80,'in_progress_orders':3,'paid_completed_orders':75,'reporting_timezone':'Africa/Lagos','period_start':None,'period_end':base.NOW,'generated_at':base.NOW}
   if u.path.endswith('/get_my_merchant_operational_summary'):s.update(business_id=base.B,awaiting_acceptance=1,gross_sales_kobo='7500000',commission_kobo='750000',net_sales_kobo='6750000',total_products=1005,published_products=1005,available_units=6024,low_stock_count=1,top_products=[{'product_id':base.P,'product_name':'QA Rice','quantity':150,'revenue_kobo':'7500000'}],low_stock=[{'product_id':base.P,'product_name':'QA Rice','on_hand':4,'reserved':4,'available_units':0,'missing':False}])
   else:s['gross_delivery_fees_kobo']='2250000'
   return route.fulfill(json=s,headers=headers)
  return super().handle(route)
class SummaryBrowser(unittest.TestCase):
 @classmethod
 def setUpClass(cls):cls.pw=sync_playwright().start();cls.browser=cls.pw.chromium.launch(executable_path='/usr/lib/chromium/chromium',headless=True,args=['--no-sandbox'])
 @classmethod
 def tearDownClass(cls):cls.browser.close();cls.pw.stop()
 def page(self,width=1440,dark=False):
  c=self.browser.new_context(viewport={'width':width,'height':1000},color_scheme='dark' if dark else 'light',reduced_motion='reduce',service_workers='block');self.addCleanup(c.close);api=SummaryApi();c.route('**/*',api.handle);p=c.new_page();p.set_default_timeout(12000);base.BrowserRegression().login(p);return p,api
 def capture(self,p,name):
  directory=os.getenv('QA_SCREENSHOTS')
  if directory:Path(directory).mkdir(exist_ok=True,parents=True);p.screenshot(path=str(Path(directory)/(name+'.jpg')),quality=82,animations='disabled')
 def test_merchant_all_history_and_error_recovery(self):
  for width,dark in [(1440,False),(390,True)]:
   with self.subTest(width=width):
    p,api=self.page(width,dark);p.evaluate("App.setMode('merchant')");expect(p.locator('.partner-overview-summary')).to_contain_text('1005 products');metrics=p.locator('.partner-metric-grid').first;expect(metrics).to_contain_text('75');expect(metrics).to_contain_text('₦75,000');expect(p.locator('.partner-insights')).to_contain_text('150 units sold');self.assertTrue(p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'));p.evaluate('scrollTo(0,0)');self.capture(p,'merchant-'+str(width))
    p.get_by_role('navigation',name='Merchant workspace').get_by_role('button',name='Earnings',exact=True).click();expect(p.locator('.partner-workspace')).to_contain_text('₦67,500');expect(p.locator('.partner-workspace')).to_contain_text('not a payout balance')
    api.fail_summary=True;p.evaluate('Partner.refresh()');expect(p.get_by_text('Totals unavailable',exact=True)).to_be_visible();expect(p.locator('.partner-metric-grid').first).not_to_contain_text('₦60,000');self.capture(p,'summary-error-'+str(width));api.fail_summary=False;p.get_by_role('button',name='Retry totals',exact=True).click();expect(p.get_by_text('Totals unavailable',exact=True)).to_have_count(0);expect(p.locator('.partner-workspace')).to_contain_text('₦67,500')
 def test_rider_totals_are_not_a_payout_balance(self):
  p,api=self.page(390,True);p.evaluate("App.setMode('rider')");p.get_by_role('navigation',name='Rider workspace').get_by_role('button',name='Earnings',exact=True).click();expect(p.locator('.partner-workspace')).to_contain_text('₦22,500');expect(p.locator('.partner-workspace')).to_contain_text('Not verified rider earnings or payouts');self.assertTrue(p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'));self.capture(p,'rider-390')
if __name__=='__main__':unittest.main(verbosity=2)
