#!/usr/bin/env python3
import os,unittest,re
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright,expect
import browser_regression as base
from support_cases_browser import SupportApi,CASE
RIDER='d1111111-1111-4111-8111-111111111111'
def contrast(a,b):
 def luminance(value):
  values=[float(x)/255 for x in re.findall(r'[0-9.]+',value)[:3]];linear=[x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in values];return sum(x*w for x,w in zip(linear,[.2126,.7152,.0722]))
 high,low=sorted([luminance(a),luminance(b)],reverse=True);return (high+.05)/(low+.05)
class TrackingApi(SupportApi):
 def __init__(self):super().__init__();self.report_calls=[];self.location_writes=[];self.order_status='in_transit'
 def handle(self,route):
  url=urlparse(route.request.url);path=url.path
  if route.request.method=='OPTIONS':return super().handle(route)
  if path=='/qa/tracking-map.mjs':return route.fulfill(content_type='application/javascript',body=Path('src/services/map.mjs').read_text())
  if path=='/qa/tracking-state.mjs':return route.fulfill(content_type='application/javascript',body=Path('src/services/tracking-state.mjs').read_text())
  if url.hostname=='tile.openstreetmap.org' or url.hostname and url.hostname.endswith('.tile.openstreetmap.org'):
   return route.fulfill(content_type='image/svg+xml',body='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#e8ece2"/><path d="M0 128H256M128 0V256" stroke="white" stroke-width="12"/><text x="12" y="28" font-size="14">Synthetic QA street tile</text></svg>')
  if path.endswith('/rider_live_locations') and route.request.method in ['POST','PATCH']:
   self.location_writes.append((route.request.method,route.request.post_data_json));return route.fulfill(json=[],headers={'Access-Control-Allow-Origin':'*'})
  if path.endswith('/orders') and url.hostname==base.FAKE:
   order={**base.ORDER,'status':self.order_status,'payment_status':'paid','assigned_rider_id':RIDER,'delivery_address_snapshot':{'label':'QA test address','address_line1':'Synthetic campus delivery','latitude':4.905,'longitude':6.93},'merchant_businesses':{'name':'QA Test Kitchen','public_address':'Synthetic pickup','latitude':4.9,'longitude':6.92}}
   return route.fulfill(json=[order],headers={'Access-Control-Allow-Origin':'*','Access-Control-Expose-Headers':'Content-Range','Content-Range':'0-0/1'})
  if path.endswith('/rpc/report_delivery_handover_issue'):
   self.report_calls.append(route.request.post_data_json);self.cases[0].update({'subject':'Delivery handover issue · pin problem','message':route.request.post_data_json['p_message'],'status':'open'});return route.fulfill(json=CASE,headers={'Access-Control-Allow-Origin':'*'})
  return super().handle(route)
class TrackingBrowser(unittest.TestCase):
 @classmethod
 def setUpClass(cls):cls.pw=sync_playwright().start();cls.browser=cls.pw.chromium.launch(executable_path='/usr/lib/chromium/chromium',headless=True,args=['--no-sandbox'])
 @classmethod
 def tearDownClass(cls):cls.browser.close();cls.pw.stop()
 def setup_page(self,width,rider=False):
  c=self.browser.new_context(viewport={'width':width,'height':1000},color_scheme='dark' if width==390 else 'light',reduced_motion='reduce',service_workers='block');self.addCleanup(c.close);api=TrackingApi();api.roles=('customer','rider') if rider else ('customer',);c.route('**/*',api.handle);c.add_init_script('window.qaGpsCalls=0;window.qaWatchCleared=0;navigator.geolocation.getCurrentPosition=(_success,error)=>{window.qaGpsCalls++;error?.({code:1})};navigator.geolocation.watchPosition=(success,error)=>{window.qaWatchSuccess=success;window.qaWatchFailure=error;return 42};navigator.geolocation.clearWatch=()=>{window.qaWatchCleared++}');p=c.new_page();p.set_default_timeout(10000);base.BrowserRegression().login(p);p.wait_for_function('Boolean(window.L?.map)');p.evaluate("App.setPage('orders')");expect(p.locator('.order-card').first).to_be_visible();return p,api
 def install_map(self,p):
  p.evaluate('''async()=>{
   const {createMapService}=await import('/qa/tracking-map.mjs');window.qaRiderRead=0;window.qaRiderRemoved=0;window.qaPins=[];window.qaGeoRequests=0;const circle=window.L.circleMarker;window.L.circleMarker=(point,options)=>{qaPins.push(point);return circle(point,options)};window.qaLocationAt=new Date().toISOString();
   const client={from(){return{select(){return this},eq(){return this},async maybeSingle(){qaRiderRead++;return {data:{user_id:'d1111111-1111-4111-8111-111111111111',latitude:4.901,longitude:6.922,availability:'available',accuracy_m:25,updated_at:qaLocationAt},error:null}}}},channel(){return {state:'joined',on(event,filter,callback){window.qaRiderUpdate=callback;return this},subscribe(callback){window.qaRiderConnection=callback;callback('SUBSCRIBED');return this}}},removeChannel(){qaRiderRemoved++}};
   window.UNIVERY_MAP=createMapService({client,fetchImpl:async()=>{qaGeoRequests++;throw Error('QA blocks provider requests')}});App.openLiveOrder('88888888-8888-4888-8888-888888888888');
  }''')
 def capture(self,p,name):
  directory=os.getenv('QA_SCREENSHOTS')
  if directory:Path(directory).mkdir(parents=True,exist_ok=True);(p.get_by_role('dialog',name='Handover support case',exact=True) if name.startswith('handover') else p.locator('.live-order-map-shell')).screenshot(path=str(Path(directory)/(name+'.png')))
 def test_saved_pins_connection_and_silent_expiry(self):
  for width in [390,1440]:
   with self.subTest(width=width):
    p,api=self.setup_page(width);p.clock.install();gps_before=p.evaluate('qaGpsCalls');self.install_map(p);fresh=p.locator('.live-rider-freshness strong');expect(fresh).to_have_text('Rider shared a recent location');expect(p.locator('.live-rider-freshness small')).to_contain_text('±25 m');expect(p.locator('.live-order-map-summary')).to_contain_text('no arrival estimate');expect(p.locator('path[fill="#2F7D4A"]')).to_have_count(1);colors=p.evaluate("()=>{const badge=document.querySelector('.customer-order-status'),note=document.querySelector('.delivery-code-card p'),card=document.querySelector('.delivery-code-card');return [[getComputedStyle(badge).color,getComputedStyle(badge).backgroundColor],[getComputedStyle(note).color,getComputedStyle(card).backgroundColor]]}");self.assertTrue(all(contrast(*pair)>=4.5 for pair in colors));self.assertEqual(p.evaluate('qaGpsCalls'),gps_before);self.assertEqual(p.evaluate('qaGeoRequests'),0);self.assertEqual(p.evaluate('qaPins.slice(0,2)'),[[4.9,6.92],[4.905,6.93]]);p.evaluate("dispatchEvent(new Event('offline'))");expect(fresh).to_have_text('Location updates interrupted');expect(p.locator('path[fill="#2F7D4A"]')).to_have_count(0);p.evaluate("dispatchEvent(new Event('online'))");expect(fresh).to_have_text('Rider shared a recent location');p.clock.fast_forward(120001);expect(fresh).to_have_text('Rider location is out of date');expect(p.locator('path[fill="#2F7D4A"]')).to_have_count(0);self.capture(p,'stale-'+str(width));p.evaluate("qaRiderUpdate({new:{user_id:'"+RIDER+"',latitude:4.902,longitude:6.923,accuracy_m:30,availability:'available',updated_at:new Date().toISOString()}})");expect(fresh).to_have_text('Rider shared a recent location');self.assertTrue(p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'));self.capture(p,'recent-'+str(width));p.evaluate("App.setPage('orders')");self.assertGreaterEqual(p.evaluate('qaRiderRemoved'),1)
 def test_completed_order_does_not_subscribe_to_rider_location(self):
  p,api=self.setup_page(1440);api.order_status='completed';p.reload();expect(p.locator('.topbar')).to_be_visible();p.wait_for_function('Boolean(window.L?.map)');p.evaluate("App.setPage('orders')");expect(p.locator('.order-card').first).to_be_visible();self.install_map(p);expect(p.locator('.live-rider-freshness strong')).to_have_text('Rider location is not shown for this order');self.assertEqual(p.evaluate('qaRiderRead'),0);expect(p.locator('path[fill="#2F7D4A"]')).to_have_count(0)
 def test_rider_silence_does_not_republish_old_gps_and_permission_loss_stops_sharing(self):
  p,api=self.setup_page(390,True);p.clock.install();p.evaluate('App.toggleRiderLocationSharing()');self.assertTrue(p.evaluate('App.isRiderLocationSharing()'))
  with p.expect_response(lambda response:'/rest/v1/rider_live_locations' in response.url and response.request.method=='POST'):
   p.evaluate('qaPublishedAt=Date.now()-12000;qaWatchSuccess({timestamp:qaPublishedAt,coords:{latitude:4.9,longitude:6.92,accuracy:20}})')
  self.assertEqual(len(api.location_writes),1);self.assertEqual(api.location_writes[0][1]['updated_at'],p.evaluate('new Date(qaPublishedAt).toISOString()'));p.clock.fast_forward(180000);self.assertEqual(len(api.location_writes),1)
  with p.expect_response(lambda response:'/rest/v1/rider_live_locations' in response.url and response.request.method=='PATCH'):
   p.evaluate("qaWatchFailure({code:1,message:'Permission denied'})")
  self.assertFalse(p.evaluate('App.isRiderLocationSharing()'));self.assertEqual(api.location_writes[-1],('PATCH',{'availability':'offline'}));self.assertGreaterEqual(p.evaluate('qaWatchCleared'),1);expect(p.locator('.toast-message')).to_contain_text('Location permission was lost');p.evaluate("qaLatePublish=0;const build=UNIVERY_BUILD_RIDER_LOCATION;window.UNIVERY_BUILD_RIDER_LOCATION=(...args)=>{qaLatePublish++;return build(...args)};qaWatchSuccess({timestamp:Date.now(),coords:{latitude:4.9,longitude:6.92,accuracy:20}})");self.assertEqual(p.evaluate('qaLatePublish'),0);p.evaluate('window.UNIVERY_SIGN_OUT=async()=>{window.qaSignedOut=true};App.signOut()');p.wait_for_function('Boolean(window.qaSignedOut)')
 def test_handover_report_never_confirms_delivery(self):
  p,api=self.setup_page(390);self.install_map(p);p.get_by_role('button',name='Report a handover problem',exact=True).click();dialog=p.get_by_role('dialog',name='Handover problem',exact=True);dialog.locator('[name=reason]').select_option('pin_problem');dialog.locator('[name=details]').fill('Synthetic handover cannot be verified.');dialog.get_by_role('button',name='Report handover problem',exact=True).click();case=p.get_by_role('dialog',name='Handover support case',exact=True);expect(case.locator('.support-case-heading')).to_be_visible();self.assertEqual(len(api.report_calls),1);self.assertEqual(api.report_calls[0]['p_reason'],'pin_problem');self.assertEqual(api.order_status,'in_transit');self.assertFalse(any('confirm_delivery' in x[0] or 'verify_delivery' in x[0] for x in api.calls));self.capture(p,'handover-390')
if __name__=='__main__':unittest.main(verbosity=2)
