#!/usr/bin/env python3
import os,unittest
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright,expect
import browser_regression as base
from admin_layout_regression import AdminApi
class PaymentApi(AdminApi):
 def __init__(self,admin=False):super().__init__();self.roles=('admin',) if admin else ('customer',);self.order_created=True;self.checks=[]
 def handle(self,route):
  request=route.request;path=urlparse(request.url).path
  if path in ['/api/paystack/verify','/api/paystack/reconcile']:
   self.checks.append(request.post_data_json);return route.fulfill(status=200,json={'status':'pending','message':'Payment is still awaiting provider confirmation. Check again shortly; avoid paying twice.'})
  if path.endswith('/rpc/admin_payment_reconciliation'):
   body=request.post_data_json;page=body['p_page'];items=[{'payment_id':base.P,'order_id':base.O,'reference':'UNI-QA-123456789000','amount_kobo':'310750','currency':'NGN','provider':'paystack','status':'initialized','order_status':'awaiting_payment','payment_status':'pending','attention':'stale_pending','created_at':base.NOW,'last_check_outcome':None,'last_checked_at':None}]
   return route.fulfill(json={'page':page,'page_size':25,'has_more':page==1,'items':items if page==1 else []},headers={'Access-Control-Allow-Origin':'*'})
  return super().handle(route)
class PaymentBrowser(unittest.TestCase):
 @classmethod
 def setUpClass(cls):cls.pw=sync_playwright().start();cls.browser=cls.pw.chromium.launch(executable_path='/usr/lib/chromium/chromium',headless=True,args=['--no-sandbox'])
 @classmethod
 def tearDownClass(cls):cls.browser.close();cls.pw.stop()
 def context(self,width,admin):
  c=self.browser.new_context(viewport={'width':width,'height':1000},color_scheme='dark' if width==390 else 'light',reduced_motion='reduce',service_workers='block');self.addCleanup(c.close);api=PaymentApi(admin);c.route('**/*',api.handle);return c.new_page(),api
 def capture(self,p,name):
  directory=os.getenv('QA_SCREENSHOTS')
  if directory:p.evaluate('scrollTo(0,0)');Path(directory).mkdir(parents=True,exist_ok=True);p.screenshot(path=str(Path(directory)/(name+'.png')),full_page=True)
 def test_customer_check_never_starts_checkout(self):
  for width in [390,1440]:
   with self.subTest(width=width):
    p,api=self.context(width,False);base.BrowserRegression().login(p);p.evaluate("App.setPage('orders')");button=p.get_by_role('button',name='Already paid? Check status').first;expect(button).to_be_visible();button.click();expect(p.locator('.toast-message')).to_contain_text('awaiting provider confirmation');self.assertEqual(api.checks,[{'orderId':base.O}]);self.assertFalse(any(c[0]=='payment_initialize' for c in api.calls));self.assertTrue(p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'));self.capture(p,'customer-'+str(width))
 def test_finance_filters_pagination_and_provider_check(self):
  for width in [390,1440]:
   with self.subTest(width=width):
    p,api=self.context(width,True);p.goto(base.BASE+'/admin/payments');p.locator('[name=identity]').fill(base.USER['email']);p.locator('[name=password]').fill('Synthetic-test-password7!');p.locator('#login button').click();expect(p.locator('.admin-main')).to_be_visible();p.goto(base.BASE+'/admin/payments');expect(p.get_by_role('heading',name='Payment reconciliation',exact=True)).to_be_visible();p.get_by_role('button',name='Verify with provider').click();expect(p.locator('[data-payment-feedback]')).to_contain_text('awaiting provider confirmation');self.assertEqual(len(api.checks),1);p.get_by_role('button',name='Next',exact=True).click();expect(p.locator('[data-payment-next]')).to_be_disabled();expect(p.locator('.admin-main')).to_contain_text('No attempts match');p.get_by_role('button',name='Previous',exact=True).click();expect(p.get_by_role('button',name='Verify with provider')).to_be_visible();p.locator('[name=search]').fill('UNI-QA');p.get_by_role('button',name='Apply filters').click();expect(p.locator('[name=search]')).to_have_value('UNI-QA');self.assertEqual(p.evaluate("()=>{document.body.classList.add('admin-page-switching');const display=getComputedStyle(document.body,'::after').display;document.body.classList.remove('admin-page-switching');return display}"),'none');self.assertTrue(p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'));self.capture(p,'admin-'+str(width))
if __name__=='__main__':unittest.main(verbosity=2)
