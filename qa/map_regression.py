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
    def page(self,width=1440,dark=False,tiles=False):
        c=self.browser.new_context(viewport={'width':width,'height':1000},color_scheme='dark' if dark else 'light',service_workers='block',reduced_motion='reduce')
        self.addCleanup(c.close)
        c.add_init_script("window.webglCalls=0; const original=HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext=function(kind,...args){if(kind.startsWith('webgl')){window.webglCalls++;return null;}return original.call(this,kind,...args)}; window.gpsCalls=0; navigator.geolocation.getCurrentPosition=()=>{window.gpsCalls++};")
        def request(route):
            if route.request.url.startswith(BASE): return route.continue_()
            if tiles and route.request.url.startswith('https://tile.openstreetmap.org/'):
                return route.fulfill(content_type='image/svg+xml',body='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#e8ece2"/><path d="M0 128H256M128 0V256" stroke="white" stroke-width="12"/><text x="15" y="30" font-size="15">QA tile fixture</text></svg>')
            return route.abort()
        c.route('**/*',request)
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
        old_left=pins.first.evaluate('(el)=>parseFloat(el.style.left)')
        p.locator('.univery-coordinate-map').press('ArrowRight')
        self.assertNotEqual(old,pins.first.get_attribute('style'))
        p.get_by_role('button',name='Recenter on campus').click()
        self.assertAlmostEqual(pins.first.evaluate('(el)=>parseFloat(el.style.left)'),old_left,places=3)
        pins.first.click();self.assertEqual(p.evaluate('window.gpsCalls'),0)
        self.capture(p,'map-coordinate-fallback')
    def test_keyless_tiles_render_without_webgl(self):
        for width in [1440,390]:
            with self.subTest(width=width):
                p=self.page(width,tiles=True)
                p.goto(BASE+'/qa/map-review.html?renderer=streets')
                p.wait_for_function('''()=>{const tiles=[...document.querySelectorAll('.leaflet-tile')];return tiles.length>0&&tiles.every(el=>el.complete&&el.naturalWidth===256)}''')
                expect(p.locator('.univery-basemap-note')).to_be_hidden()
                self.assertEqual(p.evaluate('window.webglCalls'),0)
                self.assertEqual(p.evaluate('window.gpsCalls'),0)
                expect(p.locator('.leaflet-control-attribution')).to_contain_text('OpenStreetMap contributors')
                self.assertTrue(all('/15/' in src for src in p.locator('.leaflet-tile').evaluate_all('(els)=>els.map(el=>el.src)')))
                p.get_by_role('button',name='Zoom in',exact=True).click()
                p.wait_for_function('''()=>[...document.querySelectorAll('.leaflet-tile')].some(el=>el.src.includes('/16/'))''')
                p.get_by_role('button',name='Recenter on campus').click()
                p.wait_for_function('''()=>[...document.querySelectorAll('.leaflet-tile')].every(el=>el.src.includes('/15/'))''')
                self.capture(p,'mock-tiles-'+str(width))
    def test_order_map_keeps_uncertain_location_notice(self):
        p=self.page(tiles=True);p.goto(BASE+'/qa/map-review.html?renderer=order')
        expect(p.locator('#review-map')).to_have_attribute('data-basemap-state','ready')
        expect(p.locator('#review-map-summary')).to_contain_text('Exact pickup or hostel location could not be confirmed')
        self.assertEqual(p.evaluate('window.webglCalls'),0)
if __name__=='__main__' :unittest.main()
