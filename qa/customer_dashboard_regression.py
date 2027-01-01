#!/usr/bin/env python3
"""Synthetic customer browsing, server pagination, theme and favicon checks."""
import os,sys,unittest
from pathlib import Path
from urllib.parse import urlparse,parse_qs
from playwright.sync_api import sync_playwright,expect
import browser_regression as regression
from browser_regression import FakeApi,STORE,PRODUCT,ORDER,ADDRESS,C,BASE
class DashboardApi(FakeApi):
    def __init__(self):
        super().__init__();self.order_calls=[];self.fail_history=False
        self.stores=[dict(STORE,id=f'40000000-0000-4000-8000-{i:012}',name=f'QA Store {i:02}',delivery_fee_kobo=(18-i)*10000) for i in range(1,18)]
        self.products=[dict(PRODUCT,id=f'50000000-0000-4000-8000-{i:012}',business_id=self.stores[0]['id'],category_id='food' if i<35 else 'drinks',name=f'QA Item {i:02}',price_kobo=(36-i)*10000) for i in range(1,36)]
        self.orders=[dict(ORDER,id=f'80000000-0000-4000-8000-{i:012}',status='in_transit' if i==0 else 'rejected' if i==1 else 'completed',payment_status='paid',merchant_businesses={'name':'QA Store 01'},order_items=[],total_kobo=250000,created_at=f'2026-12-{30-i//3:02}T12:00:00Z') for i in range(61)]
    def handle(self,route):
        url=urlparse(route.request.url);q=parse_qs(url.query);table=url.path.rsplit('/',1)[-1]
        if url.hostname!='univery-qa.invalid' or not url.path.startswith('/rest/v1/') or table not in ['merchant_businesses','products','product_categories','orders']:return super().handle(route)
        rows={'merchant_businesses':self.stores,'products':self.products,'product_categories':[{'id':'food','business_id':self.stores[0]['id'],'name':'Food','slug':'food','sort_order':1},{'id':'drinks','business_id':self.stores[0]['id'],'name':'Drinks','slug':'drinks','sort_order':2}],'orders':self.orders}[table]
        headers={'Access-Control-Allow-Origin':'*','Access-Control-Expose-Headers':'Content-Range','Access-Control-Allow-Headers':'*'}
        if route.request.method=='OPTIONS':return route.fulfill(status=204,headers=headers)
        if table=='orders':
            self.order_calls.append(q);terminal={'delivered','completed','cancelled','rejected'};status=q.get('status',[''])[0]
            if status.startswith('not.in.'):rows=[r for r in rows if r['status'] not in terminal]
            elif status.startswith('in.'):
                if self.fail_history:return route.fulfill(status=400,json={'message':'Synthetic order history unavailable'},headers=headers)
                rows=[r for r in rows if r['status'] in terminal]
            if 'id' in q:rows=[r for r in rows if r['id']==q['id'][0].removeprefix('eq.')]
            rows=sorted(rows,key=lambda r:(r['created_at'],r['id']),reverse=True)
        count=len(rows);offset=int(q.get('offset',[0])[0]);limit=int(q.get('limit',[1000])[0]);rows=rows[offset:offset+limit]
        headers['Content-Range']=f'{offset}-{offset+len(rows)-1}/{count}' if rows else f'*/{count}'
        return route.fulfill(json=rows,headers=headers)
class Dashboard(unittest.TestCase):
    @classmethod
    def setUpClass(cls):cls.pw=sync_playwright().start();cls.browser=cls.pw.chromium.launch(executable_path='/usr/lib/chromium/chromium',headless=True,args=['--no-sandbox'])
    @classmethod
    def tearDownClass(cls):cls.browser.close();cls.pw.stop()
    def page(self,width=1440,dark=False,api=None):
        c=self.browser.new_context(viewport={'width':width,'height':950},reduced_motion='reduce',color_scheme='dark' if dark else 'light',service_workers='block');self.addCleanup(c.close);api=api or DashboardApi();c.route('**/*',api.handle);p=c.new_page();p.set_default_timeout(12000);regression.BrowserRegression().login(p);expect(p.locator('.customer-location-choice strong')).to_have_text('QA test address');return p,api
    def capture(self,p,name):
        directory=os.getenv('QA_SCREENSHOTS')
        if directory:Path(directory).mkdir(exist_ok=True,parents=True);p.screenshot(path=str(Path(directory)/(name+'.jpg')),quality=82,animations='disabled')
    def test_responsive_dashboard_and_favicon(self):
        for width,dark in [(1440,False),(820,True),(390,False),(320,True)]:
            with self.subTest(width=width):
                p,api=self.page(width,dark);expect(p.get_by_role('heading',name='What do you need on campus today?')).to_be_visible();expect(p.locator('.customer-active-order')).to_contain_text('On the way');expect(p.locator('#campus-explore-map')).to_have_count(0)
                stores=p.locator('#campus-stores .merchant-card');expect(stores).to_have_count(6)
                for card in stores.all():self.assertTrue(card.is_visible())
                self.assertTrue(p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'));self.capture(p,'after-'+str(width)+('-dark' if dark else '-light'))
                self.assertEqual(p.locator('link[rel=icon]').get_attribute('href'),'/univery-favicon.png')
                self.assertEqual(p.evaluate('''async()=>{const i=new Image();i.src='/univery-favicon.png';await i.decode();return i.naturalWidth}'''),32)
                p.locator('.customer-location-choice').click();expect(p.get_by_role('dialog',name='Saved campus delivery locations')).to_be_visible();p.get_by_label('Close locations',exact=True).click()
    def test_catalogue_pages_sort_filter_focus_and_map(self):
        p,api=self.page(390);stores=p.locator('#campus-stores');items=p.locator('#campus-products')
        stores.get_by_role('button',name='Next page of stores').click();expect(stores).to_contain_text('7–12');expect(p.locator('#campus-stores-heading')).to_be_focused();expect(stores.get_by_role('button',name='Stores, page 2',exact=True)).to_have_attribute('aria-current','page');expect(stores.locator('.merchant-card')).to_have_count(6)
        if os.getenv('QA_SCREENSHOTS'):stores.locator('.customer-pagination').screenshot(path=str(Path(os.environ['QA_SCREENSHOTS'])/'store-pagination-mobile.png'))
        stores.get_by_role('button',name='Next page of stores').click();expect(stores.locator('.merchant-card')).to_have_count(5);expect(stores.get_by_role('button',name='Next page of stores')).to_be_disabled()
        p.get_by_label('Sort stores',exact=True).select_option('price');expect(stores.locator('.merchant-card h3').first).to_have_text('QA Store 17');expect(stores).to_contain_text('1–6')
        items.get_by_role('button',name='Items, page 5',exact=True).click();expect(items.locator('.product-card')).to_have_count(3)
        p.locator('#global-search-mobile').fill('QA Item 35');expect(items.locator('.product-card')).to_have_count(1);expect(items).to_contain_text('1–1');self.assertTrue(p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'))
        p.locator('#global-search-mobile').fill('no result fixture');expect(p.get_by_role('heading',name='No matching products')).to_be_visible();p.get_by_role('button',name='Clear search',exact=True).click();expect(items.locator('.product-card')).to_have_count(8)
        p.get_by_role('button',name='Open campus map',exact=True).click();expect(p.locator('#campus-explore-map')).to_have_count(1);expect(p.locator('#campus-map-heading')).to_be_focused();p.get_by_role('button',name='Hide campus map',exact=True).click();expect(p.locator('#campus-explore-map')).to_have_count(0)
    def test_menu_pages_and_return(self):
        p,api=self.page();p.locator('#campus-stores .merchant-card').first.click();menu=p.locator('#store-menu');expect(menu.locator('.product-card')).to_have_count(12)
        menu.get_by_role('button',name='Menu items, page 3',exact=True).click();expect(menu.locator('.product-card')).to_have_count(11);expect(p.locator('#store-menu-heading')).to_be_focused()
        menu.locator('.live-product-name').first.click();expect(p.locator('.live-product-page')).to_be_visible();p.evaluate('App.openMerchant('+repr(api.stores[0]['id'])+')');expect(menu).to_contain_text('25–35')
        p.get_by_label('Search this store').fill('QA Item 35');expect(menu.locator('.product-card')).to_have_count(1)
    def test_server_order_history_beyond_fifty_and_retry(self):
        p,api=self.page(390);p.evaluate("App.setPage('orders')");history=p.locator('#order-history');expect(history).to_contain_text('1–6');expect(p.locator('#active-orders')).to_contain_text('On the way');expect(history).to_contain_text('Rejected')
        history.get_by_role('button',name='Past orders, page 10',exact=True).click();expect(history).to_contain_text('55–60');expect(p.locator('#order-history-heading')).to_be_focused();self.assertTrue(any(q.get('offset')==['54'] for q in api.order_calls));expect(history.locator('.order-card')).to_have_count(6);self.assertTrue(p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'));self.capture(p,'orders-page-10-mobile')
        history.get_by_role('button',name='Track order').first.click();expect(p.locator('.order-detail-heading')).to_contain_text('Your order is complete.')
        p.evaluate("App.setPage('orders')");expect(history).to_contain_text('55–60');api.fail_history=True;history.get_by_role('button',name='Previous page of past orders').click();expect(p.get_by_text('Synthetic order history unavailable',exact=True)).to_be_visible();api.fail_history=False;p.get_by_role('button',name='Try again',exact=True).click();expect(history).to_contain_text('49–54')
if __name__=='__main__':unittest.main(verbosity=2)
