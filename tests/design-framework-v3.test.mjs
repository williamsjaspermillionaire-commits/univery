import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { decodeImagePlaceholder } from '../src/editorial-images.mjs';

test('invalid or missing BlurHash metadata safely leaves the semantic placeholder', () => {
  for (const value of [null, undefined, '', 'bad', 'invalid-placeholder-metadata']) assert.equal(decodeImagePlaceholder(value), null);
});
test('a real library-photo hash decodes into a bounded, opaque placeholder', () => {
  const result=decodeImagePlaceholder('LLG8[LSibckCxN%LxukDxbo#kXxu');
  assert.equal(result.width,32);assert.equal(result.height,20);
  assert.equal(result.pixels.length,32*20*4);
  for(let i=3;i<result.pixels.length;i+=4)assert.equal(result.pixels[i],255);
});
test('social crawlers get an existing branded PNG with matching dimensions and alternative text', async () => {
  const html=await fs.readFile(new URL('../index.html',import.meta.url),'utf8');
  const png=await fs.readFile(new URL('../public/social-preview.png',import.meta.url));
  assert.equal(png.subarray(1,4).toString(),'PNG');
  assert.equal(png.readUInt32BE(16),1200);assert.equal(png.readUInt32BE(20),630);
  for(const name of ['og:image','twitter:image'])assert.ok(html.includes(`"${name}" content="https://univery.vercel.app/social-preview.png"`));
  assert.match(html,/og:image:width" content="1200/);assert.match(html,/og:image:height" content="630/);
  assert.match(html,/og:image:alt/);assert.match(html,/twitter:image:alt/);
});
