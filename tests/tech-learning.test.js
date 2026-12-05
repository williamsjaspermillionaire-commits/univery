import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const styles = await readFile(new URL("../styles.css", import.meta.url), "utf8");

test("customer profile offers a tech skill learning request form", () => {
  assert.match(app, /Learn a tech skill/);
  assert.match(app, /Cybersecurity & ethical hacking/);
  assert.match(app, /Web development/);
  assert.match(app, /Networking & ICT/);
  assert.match(app, /Software development & programming/);
  assert.match(app, /onsubmit="App\.sendTechSkillRequest\(event\)"/);
});

test("learning request is prepared for the configured UNIVERY WhatsApp contact", () => {
  assert.match(app, /https:\/\/wa\.me\/2347077812780\?text=/);
  assert.match(app, /encodeURIComponent\(message\)/);
  assert.match(app, /Tap Send to submit your learning request/);
  assert.match(app, /Your details are shared with UNIVERY only when you choose to send/);
});

test("tech skill form has responsive and dark theme styling", () => {
  assert.match(styles, /\.tech-learning-dialog/);
  assert.match(styles, /@media\(max-width:560px\)\{\.tech-learning-panel/);
  assert.match(styles, /html\[data-theme="dark"\] \.tech-learning-dialog/);
});


test("WhatsApp learning requests use readable sections and real line breaks", () => {
  assert.match(app, /UNIVERY \\| TECH SKILL ENQUIRY/);
  assert.match(app, /APPLICANT DETAILS/);
  assert.match(app, /LEARNING PATH/);
  assert.match(app, /LEARNING GOAL/);
  assert.match(app, /Source: Customer profile/);
  assert.match(app, /Received: /);
  assert.match(app, /\\.join\("\\n"\)/);
  assert.doesNotMatch(app, /\\.join\("\\\\n"\)/);
  assert.match(app, /replace\(\/\[\\\\r\\\\n\]\+\/g, " "\)/);
});
