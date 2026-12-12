import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');

test('firestore.rules enforces all Eight Pillars and Dirty Dozen defenses', () => {
  assert.ok(fs.existsSync(rulesPath), 'firestore.rules must exist');
  const rules = fs.readFileSync(rulesPath, 'utf8');
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

  // 1. Rules version & global default-deny catch-all first
  assert.match(rules, /rules_version\s*=\s*'2';/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);

  // 2. Verified email requirement on writes
  assert.match(rules, /request\.auth\.token\.email_verified == true/);

  // 3. Path variable hardening
  assert.match(rules, /function isValidId\(id\)/);

  // 4. Validation helpers present for every blueprint entity
  for (const entity of Object.keys(blueprint.entities)) {
    assert.match(
      rules,
      new RegExp(`function isValid${entity}\\(`),
      `Missing validation helper isValid${entity}`
    );
  }

  // 5. Master Gate exists() on all user subcollections including examResults
  assert.match(rules, /exists\(\/databases\/\$\(database\)\/documents\/users\/\$\(userId\)\)/);
  assert.match(rules, /match \/examResults\/\{courseId\}[\s\S]*hasParentUser\(userId\)/);
  assert.match(rules, /data\.passed == \(data\.score >= 70\)/);

  // 6. Action-based update with affectedKeys().hasOnly()
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(/);

  // 7. Strict server timestamps
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);

  // 8. Secure list queries checking resource.data.ownerId
  assert.match(rules, /allow list:[\s\S]*resource\.data\.ownerId == request\.auth\.uid/);

  // 9. No blanket user collection list
  assert.doesNotMatch(rules, /match \/users\/\{userId\}[\s\S]{0,400}allow list:/);

  // 10. Founder-only admin protection on /signIns, /courseLessons, /enrollmentRequests, /enrollments
  assert.match(rules, /function isAdmin\(\)/);
  assert.match(rules, /request\.auth\.token\.email == 'nbylwadydyfyd@gmail\.com'/);
  assert.match(rules, /match \/signIns\/\{userId\}[\s\S]*allow list:\s*if isAdmin\(\);/);
  assert.match(rules, /data\.email == request\.auth\.token\.email/);

  // 11. Paid course payment & enrollment protections (200 EGP, pending-only student create, admin-only approve/grant)
  assert.match(rules, /data\.amountEgp == 200/);
  assert.match(rules, /incoming\(\)\.status == 'pending'/);
  assert.match(rules, /match \/enrollmentRequests\/\{requestId\}[\s\S]*allow update:\s*if isAdmin\(\)/);
  assert.match(rules, /match \/enrollments\/\{enrollmentId\}[\s\S]*allow create:\s*if isAdmin\(\)/);
  assert.match(rules, /match \/courseLessons\/\{lessonId\}[\s\S]*allow create:\s*if isAdmin\(\)/);
});
