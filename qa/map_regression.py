#!/usr/bin/env python3
"""Isolated map regressions. Public landmarks only, no account or GPS data."""
import os, unittest
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
BASE = os.getenv('QA_BASE', 'http://127.0.0.1:4917')
class MapRegression(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw=sync_playwright().start()
        cls.browser=cls.pw.chromium.launch(headless=True,executable_path=os.getenv('QA_CHROMIUM','/usr/lib/chromium/chromium'),args=['--no-sandbox','--disable-gpu'])
    @classmethod
    def tearDownClass(cls): cls.browser.close();cls.pw.stop()
    def page(self,width=1440,dark=False):
        c=self.browser.new_context(viewport={'width':width,'height':1000},color_scheme='dark' if dark else 'light',service_workers='block')
        self.addCleanup(c.close)
        c.add_init_script("window.gpsCalls=0; navigator.geolocation.getCurrentPosition=()=>{window.gpsCalls++};")
        c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(BASE) else r.abort())
        p=c.new_page();p.set_default_timeout(10000);return p
    def capture(self,p,name):
        directory=os.getenv('QA_SCREENSHOTS')
        if directory:
            Path(directory).mkdir(parents=True,exist_ok=True)
            p.screenshot(path=str(Path(directory)/(name+'.jpg')),full_page=True,quality=85)
    def test_directory_without_gpu_or_provider(self):
        for width,dark in [(1440,False),(390,True),(320,False),(820,True)]:
            with self.subTest(width=width,dark=dark):
                p=self.page(width,dark);p.goto(BASE+'/qa/map-review.html?renderer=streets')
                expect(p.locator('#campus-place-results')).to_contain_text('2 mapped places')
                expect(p.locator('.univery-basemap-note')).to_be_visible()
                self.assertTrue(p.evaluate('document.documentElement.scrollWidth <= innerWidth+1'))
                p.get_by_label('Search mapped places').fill('no such fixture')
                expect(p.locator('#campus-place-results')).to_contain_text('No mapped places')
                p.get_by_label('Search mapped places').fill('')
                p.locator('[data-place-category=library]').click()
                expect(p.locator('#campus-place-results')).to_contain_text('1 mapped place')
                p.get_by_role('button',name='Choose directions to Donald E. U. Ekong Library',exact=True).click()
                panel=p.get_by_label('Map directions',exact=True);expect(panel).to_be_visible()
                expect(panel.get_by_role('button',name='In-app routing unavailable')).to_be_disabled()
                self.assertEqual(p.evaluate('window.gpsCalls'),0)
                panel.get_by_label('Choose travel mode').select_option('bus')
                self.assertIn('travelmode=transit',panel.locator('a').get_attribute('href'))
                box=panel.bounding_box();mapbox=p.locator('#review-map').bounding_box()
                self.assertGreaterEqual(box['x'],mapbox['x']-1)
                self.assertLessEqual(box['x']+box['width'],mapbox['x']+mapbox['width']+1)
                self.capture(p,'map-'+str(width)+('-dark' if dark else '-light'))
                panel.get_by_role('button',name='Close directions').click();expect(panel).to_be_hidden()
                p.get_by_role('button',name='Recenter on campus').click()
    def test_coordinate_zoom_and_keyboard_pan(self):
        p=self.page();p.goto(BASE+'/qa/map-review.html')
        pins=p.locator('.univery-coordinate-map .campus-map-marker');expect(pins).to_have_count(2)
        def distance():
            return pins.evaluate_all('(els)=>Math.hypot(...["left","top"].map(k=>parseFloat(els[0].style[k])-parseFloat(els[1].style[k])))')
        before=distance();p.get_by_role('button',name='Zoom out',exact=True).click();after=distance()
        self.assertAlmostEqual(after/before,0.5,places=3)
        p.get_by_role('button',name='Zoom in',exact=True).click()
        self.assertAlmostEqual(distance()/after,2,places=3)
        old=pins.first.get_attribute('style')
        p.locator('.univery-coordinate-map').press('ArrowRight')
        self.assertNotEqual(old,pins.first.get_attribute('style'))
        pins.first.click();self.assertEqual(p.evaluate('window.gpsCalls'),0)
        self.capture(p,'map-coordinate-fallback')
if __name__=='__main__':unittest.main()
