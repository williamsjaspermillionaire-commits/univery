#!/usr/bin/env python3
"""Compile the prepared lime logo to the exact favicon/PWA raster dimensions."""
import base64
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
source='data:image/png;base64,'+base64.b64encode((ROOT/'public/brand/univery-lime.png').read_bytes()).decode()
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/lib/chromium/chromium',headless=True,args=['--no-sandbox'])
    page=b.new_page();page.route('**/*',lambda route:route.abort())
    for size,name in [(32,'univery-favicon.png'),(180,'univery-apple-touch.png'),(192,'univery-app-192.png'),(512,'univery-app-512.png')]:
        encoded=page.evaluate('''async ({src,size})=>{const img=new Image();img.src=src;await img.decode();const c=document.createElement('canvas');c.width=c.height=size;const ctx=c.getContext('2d');ctx.drawImage(img,0,0,size,size);return c.toDataURL('image/png').split(',')[1];}''',{'src':source,'size':size})
        (ROOT/'public'/name).write_bytes(base64.b64decode(encoded))
    b.close()
