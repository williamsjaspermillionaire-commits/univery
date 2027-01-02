#!/usr/bin/env python3
"""Presentation-only checks on the local app, with the existing synthetic fixture."""
import unittest
from playwright.sync_api import expect
from browser_regression import BASE, BrowserRegression

class AccountLayoutRegression(unittest.TestCase):
    setUpClass = classmethod(BrowserRegression.setUpClass.__func__)
    tearDownClass = classmethod(BrowserRegression.tearDownClass.__func__)
    context = BrowserRegression.context
    open_home = BrowserRegression.open_home
    visible_auth = BrowserRegression.visible_auth

    def test_form_layout_and_controls(self):
        for width, height in ((320,568), (390,844), (768,1024), (1440,900)):
            for theme in ("light", "dark", "system"):
                with self.subTest(width=width, theme=theme):
                    c, p, _ = self.context(viewport={"width":width,"height":height},color_scheme="dark" if theme=="system" else theme)
                    self.open_home(p)
                    self.visible_auth(p, "login")
                    p.get_by_label("Appearance",exact=True).select_option(theme)
                    for mode in ("login","register"):
                        if mode == "register":
                            p.get_by_role("tab", name="Create account", exact=True).click()
                        expect(p.locator(f'.auth-shell[data-auth-screen="{mode}"]')).to_be_visible()
                        expect(p.locator(".auth-visual")).to_be_hidden()
                        expect(p.locator("#field-email")).to_be_visible()
                        expect(p.get_by_role("button",name="Continue with Google")).to_be_visible()
                        result=p.evaluate('''()=>{let card=document.querySelector('.auth-card'),shell=document.querySelector('.auth-shell'),email=document.querySelector('#field-email'),submit=document.querySelector('.auth-submit'),brand=document.querySelector('.auth-brand').getBoundingClientRect(),theme=document.querySelector('.auth-appearance').getBoundingClientRect();return {overflow:document.documentElement.scrollWidth>innerWidth+1,cardScroll:getComputedStyle(card).overflowY,shellScroll:getComputedStyle(shell).overflowY,emailFont:getComputedStyle(email).fontSize,buttonHeight:submit.getBoundingClientRect().height,headerOverlap:brand.right>theme.left+1}}''')
                        self.assertFalse(result["overflow"])
                        self.assertFalse(result["headerOverlap"])
                        self.assertEqual(result["cardScroll"],"visible")
                        self.assertEqual(result["shellScroll"],"visible")
                        self.assertEqual(result["emailFont"],"16px")
                        self.assertGreaterEqual(result["buttonHeight"],48)
                        if mode == "register":
                            expect(p.locator("#field-full_name")).to_be_visible()
                            expect(p.locator("#field-confirm_password")).to_be_visible()
                            expect(p.locator('[name="accept_policies"]')).to_be_attached()
                    c.close()

    def test_direct_registration_visual_entry(self):
        c,p,_=self.context(viewport={"width":390,"height":844})
        p.goto(BASE+"/register?ref=TESTCAMPUS&role=merchant")
        expect(p.locator('.auth-shell[data-auth-screen="register"]')).to_be_visible()
        expect(p.get_by_role("tab",name="Create account",exact=True)).to_have_attribute("aria-selected","true")
        p.get_by_role("tab",name="Sign in",exact=True).click()
        expect(p.locator('.auth-shell[data-auth-screen="login"]')).to_be_visible()
        p.get_by_role("tab",name="Create account",exact=True).click()
        expect(p.locator('.auth-shell[data-auth-screen="register"]')).to_be_visible()
        c.close()

if __name__ == "__main__":
    unittest.main()
