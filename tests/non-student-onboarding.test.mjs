import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const auth = fs.readFileSync(path.join(root, "src/auth.js"), "utf8");
const styles = fs.readFileSync(path.join(root, "styles.css"), "utf8");
const identity = fs.readFileSync(path.join(root, "src/services/identity.js"), "utf8");

test("first-time onboarding requires an explicit student or non-student choice", () => {
  assert.match(auth, /Are you a student\?/);
  assert.match(auth, /name="account_type" value="student"/);
  assert.match(auth, /name="account_type" value="non_student"/);
  assert.match(auth, /affiliationType: identity\.profile\.affiliation_type \|\| ""/);
  assert.match(auth, /Choose whether you are a student/);
  assert.match(auth, /Continue without a matric number/);
});

test("matric and academic details are rendered only on the student path", () => {
  assert.match(auth, /const isNonStudent = \["staff","visitor","other"\]\.includes\(onboarding\.affiliationType\)/);
  assert.match(auth, /: isStudent \? regularField\(\{name:"matric_number"[\s\S]*?required:true/);
  assert.match(auth, /name="faculty"[\s\S]*?required/);
  assert.match(auth, /name="academic_level"[\s\S]*?required/);
  assert.match(auth, /Enter your matric number as shown on your student ID/);
});

test("non-students keep their affiliation and save without a matric number", () => {
  assert.match(auth, /name="nonstudent_affiliation"/);
  assert.match(auth, /state\.onboarding\.affiliationType = target\.value === "student" \? "student" : "visitor"/);
  assert.match(identity, /p_matric_number: matricNumber/);
  assert.match(identity, /p_affiliation_type: affiliationType/);
  assert.match(styles, /\.auth-choice-card\.is-selected/);
});
