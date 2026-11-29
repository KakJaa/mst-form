#!/usr/bin/env node
'use strict';
/**
 * Regenerates clinical-demo/ClinicalFixture.gs from fixtures/synthetic_cases.json.
 * Apps Script cannot read repository JSON files at runtime, so the synthetic
 * fixture is embedded in a .gs file. tests/fixture.test.js fails if they drift.
 * Usage: node clinical-demo/tools/build-fixture.js
 */
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..');
const data = JSON.parse(fs.readFileSync(path.join(DIR, 'fixtures', 'synthetic_cases.json'), 'utf8'));
if (data.synthetic !== true) throw new Error('Refusing to embed a fixture that is not marked synthetic:true');
const out = [
  '/**',
  ' * NutriFollow (SYNTHETIC DEMO) — ClinicalFixture.gs',
  ' * GENERATED from fixtures/synthetic_cases.json by tools/build-fixture.js. Do not edit by hand.',
  ' * Entirely fictional synthetic cases. Not for clinical use.',
  ' */',
  '',
  '/** Returns a fresh copy of the bundled synthetic fixture. */',
  'function syntheticFixture_() {',
  '  return ' + JSON.stringify(data, null, 2).split('\n').join('\n  ') + ';',
  '}',
  ''
].join('\n');
fs.writeFileSync(path.join(DIR, 'ClinicalFixture.gs'), out);
console.log('Wrote ClinicalFixture.gs');
