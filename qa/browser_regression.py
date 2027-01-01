#!/usr/bin/env python3
"""UNIVERY isolated browser regressions. No real identities, payments or network requests.
Run with localhost Vite configured to the exact fake hostname (see QA doc).
"""
import base64, json, os, time, unittest
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright, expect
BASE='http://127.0.0.1:4917'
FAKE='univery-qa.invalid'
U='11111111-1111-4111-8111-111111111111'; C='22222222-2222-4222-8222-222222222222'; UNI='33333333-3333-4333-8333-333333333333'; B='44444444-4444-4444-8444-444444444444'; P='55555555-5555-4555-8555-555555555555'; CART='66666666-6666-4666-8666-666666666666'; A='77777777-7777-4777-8777-777777777777'; O='88888888-8888-4888-8888-888888888888'
NOW='2026-12-30T12:00:00Z'; USER={'id':U,'aud':'authenticated','role':'authenticated','email':'qa-user@univery-qa.invalid','email_confirmed_at':NOW,'created_at':NOW,'app_metadata':{'provider':'email','providers':['email']},'user_metadata':{},'identities':[]}
def segment(d): return base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip('=')
TOKEN=segment({'alg':'HS256','typ':'JWT'})+'.'+segment({'sub':U,'role':'authenticated','aud':'authenticated','exp':int(time.time())+3600})+'.'+segment({'synthetic':True})
SESSION={'access_token':TOKEN,'token_type':'bearer','expires_in':3600,'refresh_token':'qa-refresh-not-a-secret','user':USER}
PROFILE={'id':U,'full_name':'QA Synthetic Customer','phone':'+2348000000000','university_id':UNI,'campus_id':C,'avatar_path':None,'suspended_at':None,'onboarding_step':3,'onboarding_preferences':[],'onboarding_completed_at':NOW,'terms_version':'2026-12-05-prelaunch','privacy_version':'2026-12-05-prelaunch','affiliation_type':'visitor','matric_number':None,'faculty':None,'department':None,'academic_level':None}
ADDRESS={'id':A,'campus_id':C,'label':'QA test address','address_line1':'Synthetic location','latitude':4.90,'longitude':6.92,'location_accuracy_m':15,'location_captured_at':NOW,'is_default':True,'created_at':NOW}
STORE={'id':B,'name':'QA Test Kitchen','slug':'qa-kitchen','description':'Synthetic catalog','business_type':'food','university_id':UNI,'campus_id':C,'public_address':'Synthetic location','latitude':4.90,'longitude':6.92,'delivery_fee_kobo':100000,'is_open':True,'status':'approved'}
PRODUCT={'id':P,'business_id':B,'category_id':None,'name':'QA Rice','slug':'qa-rice','description':'Synthetic item','price_kobo':200000,'image_path':None,'is_available':True}
ORDER={'id':O,'customer_id':U,'business_id':B,'campus_id':C,'status':'pending','payment_status':'pending','subtotal_kobo':200000,'delivery_fee_kobo':100000,'service_fee_kobo':10000,'service_fee_vat_kobo':750,'total_kobo':310750,'created_at':NOW,'order_items':[],'order_events':[]}
class FakeApi:
    roles=('customer',)
    def __init__(self): self.calls=[]; self.order_created=False; self.cart={'id':CART,'business_id':B,'created_at':NOW,'updated_at':NOW}; self.item={'id':'99999999-9999-4999-8999-999999999999','cart_id':CART,'business_id':B,'product_id':P,'quantity':1,'note':'','created_at':NOW,'updated_at':NOW}
    def handle(self, route):
        req=route.request; url=urlparse(req.url); path=url.path; method=req.method; q=parse_qs(url.query)
        if url.netloc=='127.0.0.1:4917':
            if path=='/api/paystack/initialize':
                self.calls.append(('payment_initialize',method,req.post_data_json)); return route.fulfill(status=502,json={'error':'QA test: payment provider unavailable'})
            return route.continue_()
        if url.hostname!=FAKE: return route.abort() # fail closed: external analytics, CDN, actual APIs
        headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PATCH,DELETE,OPTIONS,HEAD','Access-Control-Expose-Headers':'Content-Range','Content-Range':'0-0/1'}
        if method=='OPTIONS': return route.fulfill(status=204,headers=headers)
        payload=None
        try: payload=req.post_data_json if method in ('POST','PATCH') and req.post_data else None
        except: pass
        self.calls.append((path,method,payload))
        def send(data, status=200): return route.fulfill(status=status,headers=headers,json=data)
        if path=='/auth/v1/signup': return send(USER)
        if path=='/auth/v1/token': return send(SESSION)
        if path=='/auth/v1/user': return send(USER)
        if path=='/auth/v1/logout': return route.fulfill(status=204,headers=headers)
        if path=='/auth/v1/recover': return send({})
        if path.startswith('/rest/v1/rpc/'):
            name=path.rsplit('/',1)[-1]
            if name=="admin_get_delivery_readiness": return send([])
            if name=="ambassador_list_my_campaigns": return send([])
            if name=='get_or_create_ambassador_code': return send("TESTCAMPUS")
            if name in {"merchant_list_inventory_history","merchant_list_product_reviews","merchant_list_delivery_zones","get_my_payout_history","rider_get_dispatch_offers"}: return send([])
            if name=='quote_delivery_for_cart': return send({'eligible':True,'delivery_fee_kobo':100000,'distance_km':1.1,'service_fee_kobo':10000,'service_fee_vat_kobo':750,'subtotal_kobo':200000,'total_kobo':310750})
            if name=='create_order_from_cart': self.order_created=True; return send(O)
            if name in {'get_my_refund_requests','get_my_order_rider_identities'}: return send([])
            return send({'message':'Unimplemented QA fixture operation','code':'QA_UNIMPLEMENTED'},400)
        if path.startswith('/rest/v1/'):
            table=path.rsplit('/',1)[-1]; records={'universities':[{'id':UNI,'name':'QA University'}],'campuses':[{'id':C,'university_id':UNI,'name':'QA Campus','campus_type':'main'}],'profiles':[PROFILE],'user_roles':[{'role':'admin','status':'approved'}] if 'role=eq.admin' in url.query and 'admin' in self.roles else [] if 'role=eq.admin' in url.query else [{'role':role,'status':'approved'} for role in self.roles],'role_applications':[],'merchant_businesses':[STORE],'product_categories':[],'products':[PRODUCT],'customer_addresses':[ADDRESS],'shopping_carts':[self.cart],'shopping_cart_items':[self.item],'orders':[ORDER] if self.order_created else []}.get(table,[])
            if table=='orders':
                status_filter=q.get('status',[''])[0]
                terminal={'delivered','completed','cancelled','rejected'}
                if status_filter.startswith('not.in.'):records=[row for row in records if row['status'] not in terminal]
                elif status_filter.startswith('in.'):records=[row for row in records if row['status'] in terminal]
                if 'id' in q:records=[row for row in records if row['id']==q['id'][0].removeprefix('eq.')]
                count=len(records);offset=int(q.get('offset',[0])[0]);limit=int(q.get('limit',[1000])[0]);records=records[offset:offset+limit]
                headers['Content-Range']=f'{offset}-{offset+len(records)-1}/{count}' if records else f'*/{count}'
            if table=="user_notifications": records=[{"id":"qa-event","kind":"delivery_assigned","title":"Synthetic delivery update","body":"QA notification","created_at":NOW,"read_at":NOW}]
            if table=="admin_staff_permissions": records=[{"permission":"orders"}]
            if table=="rider_profiles": records=[{"user_id":U,"status":"approved","is_available":False,"vehicle_type":"bike"}]
            if table=="product_inventory": records=[{"product_id":P,"on_hand":4,"reserved":1}]
            if table=="ambassador_referral_codes": records=[{"code":"TESTCAMPUS","is_active":True,"created_at":NOW}]
            if method not in ('GET','HEAD'): return send({'message':'Read-only QA fixture','code':'QA_UNIMPLEMENTED'},400)
            if 'application/vnd.pgrst.object+json' in req.headers.get('accept',''): return send(records[0] if records else None)
            return send(records)
        return send({'message':'Unimplemented QA fixture endpoint','code':'QA_UNIMPLEMENTED'},400)

class BrowserRegression(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw=sync_playwright().start(); cls.engine=os.environ.get('QA_ENGINE','chromium')
        if cls.engine=='webkit': cls.browser=cls.pw.webkit.launch(headless=True)
        elif cls.engine=='chromium':
            opts={'headless':True,'args':['--no-sandbox']}
            if os.environ.get('QA_CHROMIUM'): opts['executable_path']=os.environ['QA_CHROMIUM']
            cls.browser=cls.pw.chromium.launch(**opts)
        else: raise ValueError('QA_ENGINE must be chromium or webkit')
    @classmethod
    def tearDownClass(cls): cls.browser.close(); cls.pw.stop()
    def context(self, device=None, engine=None, **extra):
        browser=engine or self.browser; opts=dict(self.pw.devices[device]) if device else {'viewport':{'width':1440,'height':900}}
        opts.pop('default_browser_type',None); opts.update(extra); c=browser.new_context(**opts,service_workers='block'); self.addCleanup(c.close); api=FakeApi(); c.route('**/*',api.handle); p=c.new_page(); p.set_default_timeout(6000); return c,p,api
    def capture(self,p,name):
        directory=os.getenv("QA_SCREENSHOTS")
        if directory:
            os.makedirs(directory,exist_ok=True)
            p.wait_for_timeout(850)  # Capture the settled page after Chromium view transitions.
            p.screenshot(path=os.path.join(directory,name+".jpg"),quality=88)
    def open_home(self,p): p.goto(BASE+'/',wait_until='domcontentloaded'); expect(p.locator('.public-header')).to_be_visible()
    def visible_auth(self,p,mode): p.locator(f'[data-public-auth="{mode}"]:visible').first.click(); expect(p.locator(f'[data-auth-screen="{mode}"]')).to_be_visible()
    def login(self,p):
        self.open_home(p); self.visible_auth(p,'login'); p.locator('#field-email').fill(USER['email']); p.locator('#field-password').fill('Synthetic-test-password7!'); p.locator('#auth-form button[type=submit]').click(); expect(p.locator('.public-header')).to_have_count(0); p.wait_for_function('window.App && document.body.innerText.includes("QA")',timeout=15000)
    def test_public_registration_and_partner_roles(self):
        for device in ((None,'iPhone 13','iPad Mini') if self.engine=='webkit' else (None,'Pixel 7') if os.environ.get('QA_NATIVE_ENGINE_ONLY') else (None,'iPhone 13','Pixel 7','iPad Mini')):
            with self.subTest(device=device):
                c,p,api=self.context(device); self.open_home(p)
                expect(p.locator('[data-airdrop-story]')).to_have_count(1)
                expect(p.locator('.univery-airdrop-sticky')).to_be_visible()
                self.assertTrue(p.evaluate('document.documentElement.scrollWidth <= innerWidth + 2'))
                p.goto(BASE+'/partners'); expect(p.locator('[data-public-role="merchant"]:visible').first).to_be_visible()
                for role in ('merchant','rider','influencer'):
                    p.locator(f'[data-public-role="{role}"]:visible').first.click(); expect(p.locator('[data-auth-screen="register"]')).to_be_visible(); self.assertEqual(p.evaluate('sessionStorage.getItem("univery.pending-partner-role")'),role)
                    p.locator('[data-action="return-preview"]').click(); expect(p.locator('.public-header')).to_be_visible()
                self.visible_auth(p,'register'); p.locator('#auth-form button[type=submit]').click(); expect(p.locator('#error-full_name')).to_be_visible(); self.assertFalse(any(call[0]=='/auth/v1/signup' for call in api.calls))
                p.locator('#field-full_name').fill('QA Synthetic Customer'); p.locator('#field-email').fill(USER['email']); p.locator('#field-phone').fill('08000000000'); p.locator('#field-password').fill('Cedar!River7Moon#'); p.locator('#field-confirm_password').fill('Cedar!River7Moon#'); p.locator('[name=accept_policies]').check(); p.locator('#auth-form button[type=submit]').click(); expect(p.locator('[data-auth-screen="verification"]')).to_be_visible(timeout=10000); self.assertTrue(any(call[0]=='/auth/v1/signup' for call in api.calls)); c.close()
    def test_guest_admin_denied(self):
        c,p,api=self.context(); p.goto(BASE+'/admin/orders'); expect(p.locator('#login')).to_be_visible(); expect(p.locator('.admin-sidebar')).to_have_count(0)
    def test_authenticated_customer_checkout_logout(self):
        c,p,api=self.context(); self.login(p); p.wait_for_function('document.body.innerText.includes("QA Test Kitchen")',timeout=15000)
        self.assertTrue(p.evaluate('window.UNIVERY_CONTEXT.roles.length===1 && window.UNIVERY_CONTEXT.roles[0]==="customer"'))
        p.get_by_role('button',name='Open account menu').or_(p.locator('.account-menu-trigger')).first.click(); expect(p.locator('[aria-label="Switch role"] option')).to_have_count(1); expect(p.locator('[aria-label="Switch role"] option')).to_have_attribute('value','customer'); p.evaluate('App.setMode("merchant")'); expect(p.get_by_text('This mode is not approved for your account.',exact=True)).to_be_visible()
        p.locator('button[onclick="App.setPage(\'profile\')"]:visible').first.click(); expect(p.locator('[aria-label="Appearance theme"]')).to_be_visible(); p.locator('[aria-label="Appearance theme"]').select_option('dark'); self.assertEqual(p.locator('html').get_attribute('data-theme'),'dark')
        p.get_by_role('button',name='Open cart').click(); expect(p.locator('.checkout-btn')).to_be_enabled(timeout=15000); p.locator('.checkout-btn').first.click(); expect(p.get_by_text('QA test: payment provider unavailable',exact=False)).to_be_visible(timeout=10000)
        self.assertTrue(any(call[0]=='/rest/v1/rpc/create_order_from_cart' for call in api.calls)); self.assertTrue(any(call[0]=='payment_initialize' for call in api.calls)); self.assertTrue(api.order_created)
        p.locator('.account-menu-trigger').click(); p.get_by_role('button',name='Sign out',exact=True).click(); expect(p.locator('.public-header')).to_be_visible(timeout=15000); self.assertTrue(any(call[0]=='/auth/v1/logout' for call in api.calls))
    def test_pwa_manifest(self):
        c,p,api=self.context(); self.open_home(p)
        # Use the browser's routed network and bound every resource check.
        result=p.evaluate('''async()=>{
            const response=await fetch('/manifest.webmanifest',{signal:AbortSignal.timeout(10000)});
            const manifest=await response.json();
            const paths=['/service-worker.js',...manifest.icons.map(icon=>icon.src)];
            const resources=await Promise.all(paths.map(async path=>(await fetch(path,{signal:AbortSignal.timeout(10000)})).ok));
            return {ok:response.ok,manifest,resources};
        }''')
        self.assertTrue(result['ok']);self.assertEqual(result['manifest']['display'],'standalone');self.assertEqual(result['manifest']['scope'],'/');self.assertTrue(all(result['resources']))
    def test_staff_access(self):
        c,p,api=self.context()
        api.roles=["admin"]
        p.goto(BASE+"/admin/orders")
        expect(p.locator("#login")).to_be_visible()
        p.locator("[name=identity]").fill(USER["email"])
        p.locator("[name=password]").fill("Synthetic-test-password7!")
        p.locator("#login button").click()
        nav=p.locator(".admin-sidebar")
        expect(nav).to_be_visible(timeout=15000)
        expect(nav.locator('a[href="/admin/orders"]')).to_be_visible()
        expect(nav.locator('a[href="/admin/staff"]')).to_have_count(0)
        self.capture(p,"staff")
        c.close()

    def test_approved_workspaces(self):
        c,p,api=self.context(viewport={"width":390,"height":844},color_scheme="dark")
        api.roles=["customer","merchant","rider","influencer"]
        self.login(p)
        for mode,tab,content in [("merchant","Products","QA Rice"),("rider","Earnings","Earnings")]:
            p.evaluate("(mode)=>App.setMode(mode)",mode)
            nav=p.locator(".partner-tabs")
            nav.get_by_role("button",name=tab,exact=True).click(timeout=15000)
            expect(p.locator(".partner-workspace")).to_contain_text(content)
            expect(nav.get_by_role("button",name=tab,exact=True)).to_have_attribute("aria-current","page")
            self.assertTrue(p.evaluate("document.documentElement.scrollWidth <= innerWidth+2"))
            self.capture(p,mode)
        p.evaluate("App.setMode('ambassador')")
        expect(p.locator(".page-content")).to_contain_text("TESTCAMPUS",timeout=12000)
        self.capture(p,"ambassador")
        p.evaluate("App.setPage('campaigns')")
        expect(p.locator(".page-content h1")).to_contain_text("Campaigns")
        expect(p.locator(".mobile-search")).to_have_count(0)
        p.locator(".notification-btn").click()
        expect(p.locator(".activity-list")).to_contain_text("Synthetic delivery update")
        self.assertTrue(p.evaluate("document.documentElement.scrollWidth <= innerWidth+2"))
        c.close()
    def test_mobile_drawer_and_theme(self):
        c,p,api=self.context(viewport={"width":390,"height":844},color_scheme="dark")
        self.login(p)
        expect(p.locator("html")).to_have_attribute("data-theme","dark")
        p.emulate_media(color_scheme="light")
        expect(p.locator("html")).to_have_attribute("data-theme","light")
        p.get_by_role("button",name="Open cart").first.click()
        checkout=p.locator(".checkout-btn").first
        expect(checkout).to_be_enabled(timeout=15000)
        expect(p.locator(".bottom-nav")).to_be_hidden()
        expect(p.locator('.drawer')).to_contain_text('Your bag')
        p.wait_for_function("document.querySelector('.drawer').contains(document.activeElement)")
        p.locator('.drawer button').last.focus()
        p.keyboard.press('Tab')
        self.assertTrue(p.evaluate("document.querySelector('.drawer').contains(document.activeElement)"))
        p.keyboard.press('Escape')
        expect(p.locator('.drawer')).to_have_count(0)
        expect(p.get_by_role('button',name='Open cart').first).to_be_focused()
        p.get_by_role('button',name='Open cart').first.click()
        checkout.click(trial=True)
        self.capture(p,"cart")
        self.assertFalse(api.order_created)
        self.assertTrue(p.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        c.close()

    def test_flight_accessibility(self):
        c,p,api=self.context(viewport={"width":360,"height":640})
        p.add_init_script("""const original = HTMLCanvasElement.prototype.getContext;
            HTMLCanvasElement.prototype.getContext = function(kind,...args) {
              return kind==='webgl2' ? null : original.call(this,kind,...args);
            }""")
        self.open_home(p)
        stage=p.locator(".univery-airdrop-sticky")
        expect(stage).to_have_attribute("data-airdrop-renderer","vector")
        expect(p.locator(".univery-install-prompt")).to_be_hidden()
        for fraction,chapter in [(0,0),(.36,1),(.53,2),(.75,3),(.96,4),(.36,1),(0,0)]:
            stage.evaluate("""(el,f)=>window.scrollTo({top:f===0?0:el.parentElement.getBoundingClientRect().top+scrollY+f*(el.parentElement.offsetHeight-innerHeight),behavior:'instant'})""",fraction)
            expect(stage).to_have_attribute("data-airdrop-stage",str(chapter))
        self.capture(p,"fallback")
        p.locator("[data-airdrop-skip]").click()
        p.wait_for_function("document.activeElement.matches('h1,h2,h3')")
        self.assertLessEqual(stage.bounding_box()["y"]+stage.bounding_box()["height"],2)
        p.emulate_media(reduced_motion="reduce")
        expect(stage).to_have_attribute("data-airdrop-stage","4")
        self.assertLessEqual(p.locator("[data-airdrop-story]").bounding_box()["height"],640)
        c.close()
if __name__=='__main__': unittest.main(verbosity=2)
