import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const styles = await readFile(new URL("../styles.css", import.meta.url), "utf8");
const app = await readFile(new URL("../app.js", import.meta.url), "utf8");

test("marketplace cards have tactile hover and active feedback", () => {
  assert.match(app, /class="merchant-card"/);
  assert.match(app, /class="product-card"/);
  assert.match(app, /class="order-card"/);
  assert.match(styles, /univery-card-sheen/);
  assert.match(styles, /merchant-card:hover/);
  assert.match(styles, /product-card:hover/);
  assert.match(styles, /order-card:hover/);
});

test("active orders and store availability have restrained motion cues", () => {
  assert.match(styles, /univery-order-ping/);
  assert.match(styles, /univery-availability-pulse/);
});

test("marketplace motion supports touch and reduced-motion preferences", () => {
  assert.match(styles, /@media\(max-width:760px\)/);
  assert.match(styles, /@media\(prefers-reduced-motion:reduce\)/);
});


test("cart and checkout interactions have clear, reduced-motion-safe feedback", () => {
  assert.match(styles, /univery-drawer-arrive/);
  assert.match(styles, /univery-cart-row-in/);
  assert.match(styles, /univery-quantity-pop/);
  assert.match(styles, /univery-count-pop/);
  assert.match(styles, /checkout-btn:hover/);
  assert.match(styles, /@media\(prefers-reduced-motion:reduce\)/);
  assert.match(app, /cart-trigger/);
  assert.match(app, /cart-item/);
});


test("order progress timeline animates only the actual current and completed statuses", () => {
  assert.match(styles, /\.timeline-step\.done/);
  assert.match(styles, /\.timeline-step\.current/);
  assert.match(styles, /univery-step-complete/);
  assert.match(styles, /univery-current-pulse/);
  assert.match(styles, /univery-current-ring/);
  assert.match(styles, /prefers-reduced-motion:reduce/);
});


test("product cards have restrained 3D hover depth and theme transitions respect reduced motion", () => {
  assert.match(styles, /perspective\(900px\)/);
  assert.match(styles, /univery-theme-reveal/);
  assert.match(styles, /::view-transition-new\(root\)/);
  assert.match(styles, /prefers-reduced-motion:reduce/);
});


test("SPA page, role and theme changes use the View Transitions API when motion is allowed", () => {
  assert.match(app, /function renderWithTransition\(\)/);
  assert.match(app, /document\.startViewTransition\(\(\) => render\(\)\)/);
  assert.match(app, /renderWithTransition\(\);/);
  assert.match(app, /prefers-reduced-motion: reduce/);
});
