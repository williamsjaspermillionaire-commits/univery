#!/usr/bin/env python3
"""Render the original SVG share card at the exact social-preview dimensions."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True,executable_path='/usr/lib/chromium/chromium',args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1200,'height':630},device_scale_factor=1)
    page.route('**/*',lambda route:route.abort())
    page.set_content('<!doctype html><html><head><style>html,body{margin:0;width:1200px;height:630px;overflow:hidden}svg{display:block}</style></head><body>'+ (ROOT/'public/social-preview.svg').read_text()+'</body></html>')
    page.screenshot(path=str(ROOT/'public/social-preview.png'))
    browser.close()
