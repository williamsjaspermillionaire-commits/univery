#!/usr/bin/env python3
"""Admin campaign layout with a synthetic staff session and intercepted APIs."""
import os, unittest
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from browser_regression import FakeApi, BASE, USER, FAKE
class AdminApi(FakeApi):
    roles=('admin',)
    def handle(self,route):
        url=route.request.url
        if url.startswith('https://'+FAKE+'/rest/v1/admin_staff_permissions'):
            return route.fulfill(json=[{'permission':'*'}],headers={'Access-Control-Allow-Origin':'*'})
        if url.startswith('https://'+FAKE+'/rest/v1/rpc/admin_list_ambassador_campaigns'):
            return route.fulfill(json=[],headers={'Access-Control-Allow-Origin':'*'})
        return super().handle(route)
class AdminLayout(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw=sync_playwright().start()
        cls.browser=cls.pw.chromium.launch(executable_path=os.getenv('QA_CHROMIUM','/usr/lib/chromium/chromium'),headless=True,args=['--no-sandbox'])
    @classmethod
    def tearDownClass(cls):cls.browser.close();cls.pw.stop()
    def open(self,width=1440,dark=True):
        c=self.browser.new_context(viewport={'width':width,'height':900},color_scheme='dark' if dark else 'light',service_workers='block',reduced_motion='reduce')
        self.addCleanup(c.close);api=AdminApi();c.route('**/*',api.handle);p=c.new_page();p.set_default_timeout(10000)
        p.goto(BASE+'/admin/campaigns');expect(p.locator('#login')).to_be_visible()
        p.locator('[name=identity]').fill(USER['email']);p.locator('[name=password]').fill('Synthetic-test-password7!');p.locator('#login button').click()
        expect(p.locator('.admin-main')).to_be_visible(timeout=15000)
        p.goto(BASE+'/admin/campaigns');expect(p.locator('#campaign-form')).to_be_visible(timeout=15000)
        return p,api
    def capture(self,p,name):
        directory=os.getenv('QA_SCREENSHOTS')
        if directory:
            Path(directory).mkdir(parents=True,exist_ok=True)
            p.screenshot(path=str(Path(directory)/(name+'.jpg')),full_page=True,quality=85,animations="disabled")
    def test_desktop_collapse_keeps_content_clear(self):
        for width,dark in [(1440,True),(1240,False),(1024,True),(901,False)]:
            with self.subTest(width=width,dark=dark):
                p,api=self.open(width,dark)
                self.capture(p,f'expanded-{width}')
                sidebar=p.locator('.admin-sidebar');main=p.locator('.admin-main')
                self.assertGreaterEqual(main.bounding_box()['x'],sidebar.bounding_box()['width']-1)
                p.get_by_label('Campaign name',exact=True).fill('Unsaved synthetic campaign')
                for collapsed in [True,False,True]:
                    p.locator('#adminSidebarToggle').click()
                    expect(p.locator('#adminSidebarToggle')).to_have_attribute('aria-expanded',str(not collapsed).lower())
                    expect(sidebar).to_have_css('width','76px' if collapsed else '248px')
                    expect(p.locator('.admin-sidebar-header')).to_have_css('flex-direction','column' if collapsed else 'row')
                    p.wait_for_function('''()=>{const side=document.querySelector('.admin-sidebar').getBoundingClientRect(),toggle=document.querySelector('#adminSidebarToggle').getBoundingClientRect();return toggle.right<=side.right+1}''')
                    side=sidebar.bounding_box();body=main.bounding_box()
                    self.capture(p,('collapsed-' if collapsed else 'expanded-')+str(width))
                    self.assertLessEqual(side['width'],80 if collapsed else 260)
                    self.assertGreaterEqual(body['x'],side['x']+side['width']-1)
                    self.assertLessEqual(body['x']+body['width'],width+1)
                    expect(p.locator('#campaign-form [name=name]')).to_have_value('Unsaved synthetic campaign')
                    toggle=p.locator('#adminSidebarToggle').bounding_box()
                    self.assertLessEqual(toggle['x']+toggle['width'],side['x']+side['width'])
                self.assertTrue(p.evaluate('document.documentElement.scrollWidth <= innerWidth+1'))
                self.assertFalse(any(call[0].endswith('admin_save_ambassador_campaign') for call in api.calls))
    def test_mobile_drawer_preserves_full_labels(self):
        for width in [320,390,820,900]:
            with self.subTest(width=width):
                p,api=self.open(width)
                expect(p.locator('.admin-sidebar')).to_be_hidden()
                p.locator('#adminMenuToggle').click()
                drawer=p.locator('.admin-menu-drawer');expect(drawer).to_be_visible()
                expect(p.locator('#adminMenuClose')).to_be_focused()
                box=drawer.bounding_box();self.assertEqual(box['y'],0);self.assertLessEqual(box['x']+box['width'],width)
                overlay=p.locator('#adminMenuOverlay').bounding_box();self.assertEqual(overlay['height'],900)
                drawer.get_by_role('button',name='Log out',exact=True).focus();p.keyboard.press('Tab');expect(p.locator('#adminMenuClose')).to_be_focused()
                link=drawer.locator('a[href="/admin/campaigns"]');expect(link.locator('.nav-label')).to_be_visible()
                expect(link.locator('.nav-short')).to_be_hidden()
                self.capture(p,f'mobile-menu-{width}')
                p.keyboard.press('Escape');expect(p.locator('#adminMenuOverlay')).to_be_hidden()
                expect(p.locator('#adminMenuToggle')).to_be_focused()
                self.assertTrue(p.evaluate('document.documentElement.scrollWidth <= innerWidth+1'))
                form=p.locator('#campaign-form').bounding_box()
                self.assertGreaterEqual(form['x'],0);self.assertLessEqual(form['x']+form['width'],width+1)
                self.capture(p,f'mobile-form-{width}')
    def test_resize_from_collapsed_rail_to_drawer(self):
        p,api=self.open()
        p.locator('#adminSidebarToggle').click()
        p.set_viewport_size({'width':820,'height':900})
        p.locator('#adminMenuToggle').click()
        drawer=p.locator('.admin-menu-drawer')
        expect(drawer.locator('a[href="/admin/campaigns"] .nav-label')).to_be_visible()
        expect(drawer.locator('.nav-short').first).to_be_hidden()
        p.set_viewport_size({'width':1440,'height':900})
        expect(p.locator('#adminMenuOverlay')).to_be_hidden()
        self.assertFalse(p.locator('.admin-main').evaluate('(el)=>el.inert'))
        self.assertEqual(p.locator('.admin-sidebar').bounding_box()['width'],76)
        p.locator('#adminSidebarToggle').click()
        expect(p.locator('.admin-sidebar a[href="/admin/campaigns"] .nav-label')).to_be_visible()
    def test_live_map_needs_no_key_and_omits_stale_locations(self):
        from datetime import datetime,timezone
        p,api=self.open()
        requested=[]
        p.on('request',lambda req:requested.append(req.url))
        p.context.route('https://tile.openstreetmap.org/**',lambda r:r.fulfill(content_type='image/svg+xml',body='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#e8ece2"/></svg>'))
        now=datetime.now(timezone.utc).isoformat()
        rows=[{'user_id':'qa-fresh','latitude':4.899,'longitude':6.918,'availability':'available','updated_at':now},
              {'user_id':'qa-stale','latitude':4.9,'longitude':6.92,'availability':'available','updated_at':'2000-01-01T00:00:00Z'}]
        p.context.route('**/rest/v1/rider_live_locations*',lambda r:r.fulfill(json=rows,headers={'Access-Control-Allow-Origin':'*'}))
        p.goto(BASE+'/admin/live')
        expect(p.locator('#admin-live-map')).to_have_attribute('data-basemap-state','ready')
        expect(p.locator('#admin-live-map path.leaflet-interactive')).to_have_count(1)
        expect(p.locator('#admin-live-map .leaflet-control-attribution')).to_contain_text('OpenStreetMap contributors')
        self.assertFalse(any('geoapify.com' in url for url in requested))
    def test_navigation_logout_ends_session(self):
        for width,collapsed in [(1440,False),(1440,True),(390,False)]:
            with self.subTest(width=width,collapsed=collapsed):
                p,api=self.open(width)
                if width<=900:
                    p.locator('#adminMenuToggle').click()
                    container=p.locator('.admin-menu-drawer')
                else:
                    container=p.locator('.admin-sidebar')
                    if collapsed:p.locator('#adminSidebarToggle').click()
                button=container.get_by_role('button',name='Log out',exact=True)
                expect(button).to_be_visible();box=button.bounding_box()
                self.assertGreaterEqual(box['width'],44);self.assertGreaterEqual(box['height'],44)
                self.assertGreaterEqual(box['y'],0);self.assertLessEqual(box['y']+box['height'],900)
                layout='mobile' if width<=900 else 'collapsed' if collapsed else 'expanded'
                self.capture(p,'logout-'+layout)
                if os.getenv('QA_SCREENSHOTS'):
                    button.screenshot(path=str(Path(os.environ['QA_SCREENSHOTS'])/('button-'+layout+'.png')),animations='disabled')
                button.click()
                expect(p).to_have_url(BASE+'/admin/login')
                expect(p.locator('#login')).to_be_visible()
                self.assertTrue(any(call[0]=='/auth/v1/logout' and call[1]=='POST' for call in api.calls))
                expect(p.locator('.admin-sidebar')).to_have_count(0)
if __name__=='__main__':unittest.main(verbosity=2)
