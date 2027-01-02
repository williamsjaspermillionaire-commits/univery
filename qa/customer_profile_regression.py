#!/usr/bin/env python3
"""Local-only customer profile visual regression, no real account or submissions.
Run the localhost synthetic Vite server described in qa/RELEASE-QA.md first.
"""
from pathlib import Path
import os, unittest
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
from browser_regression import BrowserRegression, FakeApi, U

class ProfileApi(FakeApi):
    def handle(self, route):
        req = route.request
        parsed = urlparse(req.url)
        if parsed.hostname == 'univery-qa.invalid' and parsed.path.endswith('/notification_preferences'):
            headers = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,OPTIONS','Access-Control-Expose-Headers':'Content-Range'}
            if req.method == 'OPTIONS': return route.fulfill(status=204, headers=headers)
            if req.method != 'GET': return route.fulfill(status=400, headers=headers, json={'message':'Read-only synthetic fixture'})
            record = dict(user_id=U,email_enabled=True,order_updates=True,delivery_updates=True,chat_messages=False,referrals=False,promotions=False,quiet_hours_start='22:00',quiet_hours_end='07:00')
            return route.fulfill(headers=headers,json=record if 'application/vnd.pgrst.object+json' in req.headers.get('accept','') else [record])
        return super().handle(route)

class CustomerProfile(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw=sync_playwright().start()
        engine=os.getenv('QA_ENGINE','chromium')
        args={'headless':True}
        if engine=='chromium':
            args['args']=['--no-sandbox']
            if os.getenv('QA_CHROMIUM'): args['executable_path']=os.environ['QA_CHROMIUM']
        cls.browser=getattr(cls.pw,engine).launch(**args)
    @classmethod
    def tearDownClass(cls): cls.browser.close(); cls.pw.stop()
    def check_geometry(self, p):
        self.assertTrue(p.evaluate('document.documentElement.scrollWidth <= innerWidth + 2'))
        profile=p.locator('.customer-profile-page')
        bounds=profile.locator('.profile-layout').bounding_box()
        for selector in ['.profile-card','.settings-list','.profile-secondary']:
            box=profile.locator(selector).bounding_box()
            self.assertGreater(box['width'],0)
            self.assertGreaterEqual(box['x'],bounds['x']-2)
            self.assertLessEqual(box['x']+box['width'],bounds['x']+bounds['width']+2)
        return profile
    def test_themes_geometry_and_controls(self):
        for width,theme in [(320,'light'),(390,'dark'),(820,'light'),(1024,'dark'),(1440,'light'),(1440,'dark'),(390,'system')]:
            with self.subTest(width=width,theme=theme):
                c=self.browser.new_context(viewport={'width':width,'height':900},color_scheme='dark' if theme=='system' else theme,reduced_motion='reduce',service_workers='block')
                self.addCleanup(c.close); api=ProfileApi();c.route('**/*',api.handle)
                p=c.new_page();p.set_default_timeout(12000);BrowserRegression().login(p)
                p.locator('button[onclick="App.setPage(\'profile\')"]:visible').first.click()
                expect(p.get_by_role('heading',name='Profile',exact=True)).to_be_visible()
                expect(p.get_by_text('QA Synthetic Customer',exact=True).last).to_be_visible()
                expect(p.locator('.notification-preferences')).to_be_visible()
                p.get_by_label('Appearance theme').select_option(theme)
                expect(p.locator('html')).to_have_attribute('data-theme',theme)
                profile=self.check_geometry(p)
                settings=profile.locator('.settings-list').bounding_box();secondary=profile.locator('.profile-secondary').bounding_box();identity=profile.locator('.profile-card').bounding_box()
                self.assertGreaterEqual(settings['y'],identity['y']+identity['height']-2)
                if width<=1050:self.assertGreaterEqual(secondary['y'],settings['y']+settings['height']-2)
                else:self.assertGreaterEqual(secondary['x'],settings['x']+settings['width']-2)
                expect(profile.get_by_label('Change profile photo')).to_be_enabled()
                profile.get_by_label('Change profile photo').focus()
                expect(profile.get_by_label('Change profile photo')).to_be_focused()
                self.assertGreaterEqual(profile.locator('.profile-photo-change').bounding_box()['height'],44)
                p.locator('.tech-learning-panel button').click();expect(p.get_by_role('dialog',name='What would you like to learn?')).to_be_visible()
                expect(p.get_by_label('Your name')).to_be_visible();expect(p.get_by_label('Choose a skill')).to_be_visible()
                p.get_by_role('button',name='Cancel',exact=True).click();expect(p.get_by_role('dialog',name='What would you like to learn?')).to_be_hidden()
                if os.getenv('QA_SCREENSHOTS'):
                    d=Path(os.environ['QA_SCREENSHOTS']);d.mkdir(parents=True,exist_ok=True);p.screenshot(path=str(d/f'profile-{width}-{theme}.png'),full_page=True,animations='disabled')
                c.close()
if __name__=='__main__': unittest.main(verbosity=2)
