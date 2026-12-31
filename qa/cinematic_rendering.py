"""Local rendering checks. Isolates all remote requests, including providers.
Start Vite with synthetic QA configuration, then run this with Playwright.
Uses Chromium SwiftShader. This does not verify hardware GPU performance.
"""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
base=os.getenv('QA_BASE','http://127.0.0.1:4917')
output=Path(os.getenv('QA_RENDER_OUTPUT','/tmp/univery-cinematic'))
output.mkdir(parents=True,exist_ok=True)
# Instrument only the local caller to exercise costly effects under software
# WebGL. The production default keeps software devices on direct lighting.
detailed=os.getenv('QA_DETAILED_SOFTWARE')=='1'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('QA_CHROMIUM','/usr/bin/chromium'),
        args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
    for width,height in [(1440,900),(390,844)]:
        context=browser.new_context(viewport={'width':width,'height':height},service_workers='block')
        context.route('**/*',lambda route:route.continue_() if route.request.url.startswith(base+'/') else route.abort())
        if detailed:
            def instrument(route):
                response=route.fetch()
                text=response.text().replace('createAirdropThreeScene(sticky, {','createAirdropThreeScene(sticky, { allowSoftwareEffects:true,')
                route.fulfill(response=response,body=text)
            context.route(base+'/src/airdrop-hero.js*',instrument)
        page=context.new_page()
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.goto(base,wait_until='domcontentloaded')
        stage=page.locator('.univery-airdrop-sticky')
        expect(stage).to_have_attribute('data-airdrop-renderer','three',timeout=90000)
        canvas=page.locator('.univery-airdrop-three-canvas')
        expect(canvas).to_have_attribute('data-airdrop-lighting','detailed' if width>=900 and detailed else 'standard')
        expect(canvas).to_have_attribute('data-airdrop-shadows','true' if width>=900 and detailed else 'false')
        page.evaluate('document.fonts.ready')
        print(width,'actual frame rendered',canvas.get_attribute('data-airdrop-lighting'),flush=True)
        page.screenshot(path=str(output/f'flight-{width}.jpg'),quality=88,timeout=90000)
        for fraction,chapter in [(1,4),(.36,1),(0,0)]:
            stage.evaluate('(el,f)=>window.scrollTo({top:f*(el.parentElement.offsetHeight-el.clientHeight)+el.parentElement.getBoundingClientRect().top+scrollY,behavior:"instant"})',fraction)
            expect(stage).to_have_attribute('data-airdrop-stage',str(chapter),timeout=90000 if detailed else 5000)
        if width>=900:
            canvas.evaluate('(el)=>el.getContext("webgl2").getExtension("WEBGL_lose_context").loseContext()')
            expect(stage).to_have_attribute('data-airdrop-renderer','vector')
            page.locator('[data-airdrop-skip]').click()
            page.wait_for_function("document.activeElement.matches('h1,h2,h3')")
        else:
            page.emulate_media(reduced_motion='reduce')
            expect(stage).to_have_attribute('data-airdrop-stage','4')
            expect(canvas).to_have_attribute('data-airdrop-lighting','standard')
        assert not errors,errors
        context.close()
    browser.close()
print('Software WebGL frames, quality selection, reverse scroll, context loss, skip and reduced motion passed.')
