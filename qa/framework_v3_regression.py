#!/usr/bin/env python3
"""Image lifecycle, resolution selection, metadata and semantic-theme regressions."""
import os,unittest
from pathlib import Path
from urllib.parse import urlparse,parse_qs
from playwright.sync_api import sync_playwright,expect
from browser_regression import FakeApi,BASE
ROOT=Path(__file__).resolve().parents[1]
class FrameworkV3(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw=sync_playwright().start();cls.browser=cls.pw.chromium.launch(executable_path=os.getenv('QA_CHROMIUM','/usr/lib/chromium/chromium'),headless=True,args=['--no-sandbox'])
    @classmethod
    def tearDownClass(cls):cls.browser.close();cls.pw.stop()
    def page(self,width=1440,dark=False,dpr=1):
        c=self.browser.new_context(viewport={'width':width,'height':1000},color_scheme='dark' if dark else 'light',device_scale_factor=dpr,reduced_motion='reduce',service_workers='block')
        self.addCleanup(c.close);api=FakeApi();c.route('**/*',api.handle);p=c.new_page();p.set_default_timeout(10000);return p,c
    def capture(self,p,name):
        directory=os.getenv('QA_SCREENSHOTS')
        if directory:
            Path(directory).mkdir(parents=True,exist_ok=True);p.screenshot(path=str(Path(directory)/(name+'.jpg')),full_page=True,quality=85,animations='disabled')
    def test_placeholder_to_loaded_preserves_layout(self):
        for width,no_canvas in [(1440,False),(390,False),(390,True)]:
            with self.subTest(width=width,no_canvas=no_canvas):
                p,c=self.page(width,dark=width==390);held=[]
                if no_canvas:c.add_init_script("HTMLCanvasElement.prototype.getContext=()=>null")
                c.route('**/uniport-campus-library.jpg',lambda route:held.append(route))
                p.goto(BASE+'/about',wait_until='domcontentloaded')
                frame=p.locator('.public-about-image');frame.scroll_into_view_if_needed()
                expect(frame).to_have_attribute('data-image-state','loading')
                if not no_canvas:
                    canvas=frame.locator('canvas');expect(canvas).to_have_count(1)
                    self.assertEqual(canvas.get_attribute('width'),'32');self.assertEqual(canvas.get_attribute('height'),'20')
                before=frame.bounding_box();self.capture(p,f'placeholder-{width}'+('-no-canvas' if no_canvas else ''))
                p.wait_for_function('document.querySelector(".public-about-image img").complete===false')
                self.assertEqual(len(held),1);held[0].fulfill(path=str(ROOT/'public/uniport-campus-library.jpg'),content_type='image/jpeg')
                expect(frame).to_have_attribute('data-image-state','ready')
                expect(frame.locator('.editorial-image-fallback')).to_be_hidden()
                after=frame.bounding_box()
                for key in ['x','y','width','height']:self.assertAlmostEqual(before[key],after[key],delta=1)
                self.assertTrue(p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'))
                self.capture(p,f'loaded-{width}'+('-no-canvas' if no_canvas else ''))
    def test_failure_has_accessible_copy_and_theme_tokens(self):
        for width in [390,1440]:
            with self.subTest(width=width):
                p,c=self.page(width);c.route('**/uniport-campus-library.jpg',lambda route:route.abort())
                p.goto(BASE+'/about',wait_until='domcontentloaded');frame=p.locator('.public-about-image');frame.scroll_into_view_if_needed()
                expect(frame).to_have_attribute('data-image-state','error')
                expect(frame.get_by_role('img',name='Donald E. U. Ekong Library at the University of Port Harcourt. Image unavailable.',exact=True)).to_be_visible()
                for theme in ['dark','light','system']:
                    p.get_by_label('Appearance',exact=True).select_option(theme)
                    palette=p.evaluate('''()=>{const s=getComputedStyle(document.documentElement);return {canvas:s.getPropertyValue('--surface-canvas').trim(),bg:s.getPropertyValue('--u-bg').trim(),text:s.getPropertyValue('--text-primary').trim(),ink:s.getPropertyValue('--u-text').trim()}}''')
                    self.assertEqual(palette['canvas'],palette['bg']);self.assertEqual(palette['text'],palette['ink'])
                p.get_by_label('Appearance',exact=True).select_option('dark');self.capture(p,'image-error-'+str(width))
    def test_responsive_candidates_and_route_metadata(self):
        for width,dpr in [(390,3),(1440,2)]:
            with self.subTest(width=width,dpr=dpr):
                p,c=self.page(width,dpr=dpr)
                c.route('https://images.unsplash.com/**',lambda route:route.fulfill(content_type='image/svg+xml',body='<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200"><rect width="1600" height="1200" fill="#dce8ce"/><text x="120" y="180" font-size="70">Synthetic image fixture</text></svg>'))
                p.goto(BASE+'/about',wait_until='domcontentloaded');photos=p.locator('.public-photo-card');photos.first.scroll_into_view_if_needed()
                for frame in photos.all():
                    frame.scroll_into_view_if_needed();expect(frame).to_have_attribute('data-image-state','ready')
                    img=frame.locator('img');self.assertEqual(len(img.get_attribute('srcset').split(',')),4)
                    chosen=img.evaluate('(el)=>el.currentSrc');self.assertIn(int(parse_qs(urlparse(chosen).query)['w'][0]),[480,800,1200,1600])
                self.assertTrue(p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'))
                expect(p).to_have_title('About UNIVERY')
                self.assertEqual(p.locator('meta[name="twitter:title"]').get_attribute('content'),'About UNIVERY')
                self.assertEqual(p.locator('meta[property="og:url"]').get_attribute('content'),'https://univery.vercel.app/about')
                self.assertEqual(p.locator('meta[property="og:image"]').get_attribute('content'),'https://univery.vercel.app/social-preview.png')
    def test_rapid_navigation_does_not_reject_skipped_animation(self):
        from browser_regression import BrowserRegression
        p,c=self.page();p.emulate_media(reduced_motion='no-preference')
        errors=[];p.on('pageerror',lambda error:errors.append(str(error)))
        helper=BrowserRegression();helper.login(p)
        p.evaluate("App.setPage('profile');App.setPage('home');App.setPage('profile');App.setPage('home')")
        p.wait_for_function("document.querySelector('.public-header')===null && document.body.innerText.includes('QA Test Kitchen')")
        p.evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))")
        self.assertFalse(any('AbortError' in error or 'Transition was skipped' in error for error in errors),errors)
if __name__=='__main__':unittest.main(verbosity=2)
