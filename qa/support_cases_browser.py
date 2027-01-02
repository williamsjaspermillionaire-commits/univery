#!/usr/bin/env python3
import os,unittest
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright,expect
import browser_regression as base
from admin_layout_regression import AdminApi
CASE='a1111111-1111-4111-8111-111111111111';NEW='a2222222-2222-4222-8222-222222222222'
class SupportApi(AdminApi):
 def __init__(self,admin=False):
  super().__init__();self.roles=('admin',) if admin else ('customer',);self.admin=admin;self.order_created=True;self.create_calls=[];self.reply_calls=[];self.lost_create=True;self.lost_reply=True;self.created={};self.replies={}
  self.cases=[{'id':CASE,'user_id':base.U,'order_id':base.O,'subject':'Synthetic payment question','message':'Original synthetic request','category':'payment','priority':'normal','status':'resolved','created_at':base.NOW,'updated_at':base.NOW}];self.messages={CASE:[{'id':'b1111111-1111-4111-8111-111111111111','message':'We are checking this with the provider. <img src=x onerror="window.qaInjected=true">','author':'support','is_internal':False,'created_at':base.NOW}]}
 def handle(self,route):
  request=route.request;path=urlparse(request.url).path;headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'}
  def send(data,status=200):return route.fulfill(json=data,status=status,headers=headers)
  if path.endswith('/user_notifications'):return send([{'id':'c1111111-1111-4111-8111-111111111111','title':'Support replied','body':'Open your support case.','kind':'chat_message','entity_type':'support_ticket','entity_id':CASE,'created_at':base.NOW,'read_at':None}])
  if path.endswith('/admin_support_tickets'):return send(self.cases)
  if '/rpc/' in path and request.method=='POST':
   name=path.rsplit('/',1)[-1];body=request.post_data_json
   if name=='admin_list_support_assignees':return send([])
   if name=='get_my_support_cases':return send({'page':body['p_page'],'has_more':False,'items':self.cases})
   if name=='get_support_case_thread':
    ticket=next(x for x in self.cases if x['id']==body['p_ticket_id']);return send({'ticket':ticket,'messages':self.messages.get(ticket['id'],[]),'has_more':False,'can_write_internal':self.admin})
   if name=='create_my_support_case':
    self.create_calls.append(body)
    if body['p_request_id'] not in self.created:
     self.created[body['p_request_id']]=NEW;self.cases.insert(0,{'id':NEW,'user_id':base.U,'order_id':body['p_order_id'],'subject':body['p_subject'],'message':body['p_message'],'category':body['p_category'],'priority':'normal','status':'open','created_at':base.NOW,'updated_at':base.NOW});self.messages[NEW]=[]
    if self.lost_create:self.lost_create=False;return send({'message':'Synthetic lost acknowledgement'},503)
    return send(self.created[body['p_request_id']])
   if name=='post_support_case_message':
    self.reply_calls.append(body)
    if body['p_request_id'] not in self.replies:
     identifier='b2222222-2222-4222-8222-'+str(len(self.replies)+1).zfill(12);self.replies[body['p_request_id']]=identifier;self.messages.setdefault(body['p_ticket_id'],[]).append({'id':identifier,'message':body['p_message'],'author':'support' if self.admin else 'requester','is_internal':body['p_internal'],'created_at':base.NOW});next(x for x in self.cases if x['id']==body['p_ticket_id'])['status']='open'
    if self.lost_reply:self.lost_reply=False;return send({'message':'Synthetic lost acknowledgement'},503)
    return send(self.replies[body['p_request_id']])
  return super().handle(route)
class SupportBrowser(unittest.TestCase):
 @classmethod
 def setUpClass(cls):cls.pw=sync_playwright().start();cls.browser=cls.pw.chromium.launch(executable_path='/usr/lib/chromium/chromium',headless=True,args=['--no-sandbox'])
 @classmethod
 def tearDownClass(cls):cls.browser.close();cls.pw.stop()
 def context(self,width,admin=False):
  c=self.browser.new_context(viewport={'width':width,'height':1000},color_scheme='dark' if width==390 else 'light',reduced_motion='reduce',service_workers='block');self.addCleanup(c.close);api=SupportApi(admin);c.route('**/*',api.handle);p=c.new_page();p.set_default_timeout(10000);return p,api
 def capture(self,p,name,locator=None):
  directory=os.getenv('QA_SCREENSHOTS')
  if directory:Path(directory).mkdir(parents=True,exist_ok=True);(locator or p).screenshot(path=str(Path(directory)/(name+'.png')))
 def test_customer_drafts_retries_and_durable_conversation(self):
  for width in [390,1440]:
   with self.subTest(width=width):
    p,api=self.context(width);base.BrowserRegression().login(p);p.evaluate('App.openSupport("'+base.O+'")');drawer=p.get_by_role('dialog',name='UNIVERY support');expect(drawer.locator('.support-order-ref')).to_contain_text(base.O);expect(drawer.get_by_role('button',name='Synthetic payment question')).to_be_visible();drawer.locator('[name=message]').fill('Please check the synthetic payment.');drawer.get_by_role('button',name='Send support request',exact=True).click();expect(drawer.locator('[name=message]')).to_have_value('Please check the synthetic payment.');drawer.get_by_role('button',name='Send support request',exact=True).click();expect(drawer.locator('.support-case-heading')).to_contain_text('Open');self.assertEqual(len(api.created),1);self.assertEqual(api.create_calls[0]['p_request_id'],api.create_calls[1]['p_request_id']);reply=drawer.locator('[name=caseReply]');reply.fill('I still need help.');drawer.get_by_role('button',name='Send reply',exact=True).click();expect(drawer.locator('[role=alert]')).to_contain_text('draft is preserved');expect(reply).to_have_value('I still need help.');drawer.get_by_role('button',name='Send reply',exact=True).click();expect(reply).to_have_value('');expect(drawer.locator('.support-case-messages')).to_contain_text('I still need help.');self.assertEqual(len(api.replies),1);self.assertEqual(api.reply_calls[0]['p_request_id'],api.reply_calls[1]['p_request_id']);self.assertFalse(p.evaluate('Boolean(window.qaInjected)'));self.assertTrue(p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'));drawer.evaluate('(el)=>el.scrollTop=0');self.assertGreaterEqual(drawer.locator('[name=message]').evaluate('(el)=>parseFloat(getComputedStyle(el).fontSize)'),16);self.capture(p,'customer-'+str(width),drawer);drawer.get_by_role('button',name='Close support',exact=True).click();p.reload();expect(p.locator('.topbar')).to_be_visible();p.evaluate('App.openSupport()');expect(p.get_by_role('button',name='Missing or incorrect item')).to_be_visible();p.get_by_role('button',name='Close support',exact=True).click();p.evaluate("App.setPage('activity')");p.get_by_role('button',name='View support case',exact=True).click();expect(p.locator('.support-case-heading')).to_contain_text('Synthetic payment question');self.assertEqual(p.locator('.support-case-messages img').count(),0)
 def test_support_staff_visibility_and_native_dialog(self):
  p,api=self.context(1440,True);api.lost_reply=False;p.goto(base.BASE+'/admin/support');p.locator('[name=identity]').fill(base.USER['email']);p.locator('[name=password]').fill('Synthetic-test-password7!');p.locator('#login button').click();expect(p.locator('.admin-main')).to_be_visible();p.goto(base.BASE+'/admin/support');p.get_by_role('button',name='Conversation / reply').click();dialog=p.get_by_role('dialog',name='Support conversation');expect(dialog.locator('.support-case-messages')).to_contain_text('<img');self.assertEqual(dialog.locator('.support-case-messages img').count(),0);self.assertFalse(p.evaluate('Boolean(window.qaInjected)'));dialog.locator('[name=caseInternal]').check();expect(dialog).to_contain_text('Only authorized support staff');dialog.locator('[name=caseReply]').fill('Synthetic internal follow-up');dialog.get_by_role('button',name='Save internal note').click();expect(dialog.locator('.support-case-messages')).to_contain_text('Synthetic internal follow-up');self.assertTrue(api.reply_calls[0]['p_internal']);self.capture(p,'staff-1440',dialog);p.keyboard.press('Escape');expect(p.get_by_role('dialog',name='Support conversation')).to_have_count(0)
if __name__=='__main__':unittest.main(verbosity=2)
