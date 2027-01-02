#!/usr/bin/env python3
import os,unittest
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import browser_regression as base
class PushBrowser(unittest.TestCase):
 @classmethod
 def setUpClass(cls):cls.pw=sync_playwright().start();cls.browser=cls.pw.chromium.launch(executable_path='/usr/lib/chromium/chromium',headless=True,args=['--no-sandbox'])
 @classmethod
 def tearDownClass(cls):cls.browser.close();cls.pw.stop()
 def test_device_and_sender_states_are_distinct(self):
  for width,dark in [(1440,False),(390,True)]:
   with self.subTest(width=width):
    c=self.browser.new_context(viewport={'width':width,'height':1000},color_scheme='dark' if dark else 'light',reduced_motion='reduce',service_workers='block');self.addCleanup(c.close);api=base.FakeApi();c.route('**/*',api.handle);p=c.new_page();base.BrowserRegression().login(p)
    p.evaluate('''()=>{window.qaPushReady=false;window.qaPushRegistered=false;window.qaPushUnavailable=false;window.UNIVERY_PUSH={refresh:async()=>({}),getStatus:async()=>{if(window.qaPushUnavailable)throw Error('Synthetic unavailable');return {enabled:window.qaPushRegistered,deliveryEnabled:window.qaPushReady,count:window.qaPushRegistered?1:0}},subscribe:async()=>{window.qaPushRegistered=true;return {enabled:true}},unsubscribe:async()=>{window.qaPushRegistered=false;return {enabled:false}}};App.setPage('profile')}''')
    push=p.locator('button[onclick="App.togglePushNotifications()"]');expect(push).to_contain_text('Off on this device');push.click();expect(push).to_contain_text('Registered · sending unavailable');self.assertTrue(p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'))
    directory=os.getenv('QA_SCREENSHOTS')
    if directory:Path(directory).mkdir(parents=True,exist_ok=True);push.screenshot(path=str(Path(directory)/('registered-'+str(width)+'.png')))
    p.evaluate("qaPushReady=true;App.setPage('profile')");expect(push).to_contain_text('On this device · sender available');push.click();expect(push).to_contain_text('Off on this device')
    p.evaluate("qaPushUnavailable=true;App.setPage('profile')");expect(push).to_contain_text('Status unavailable · tap to retry');p.evaluate('qaPushUnavailable=false');push.click();expect(push).to_contain_text('Off on this device')
if __name__=='__main__':unittest.main(verbosity=2)
