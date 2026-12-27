#!/usr/bin/env node
// Packs KanjiVG stroke paths for the curriculum's kanji into data/strokes.json,
// one line per kanji: char -> [path data, in stroke order]. Writing practice
// loads this single file, so the site needs no submodule and works offline.
//
//   git submodule update --init && node tools/build-strokes.js
//
// Kanji without a KanjiVG file are left out; the app then shows the plain glyph.
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SVG_DIR = path.join(ROOT, 'vendor', 'kanji-data', 'stroke-order', 'kanjivg');
if (!fs.existsSync(SVG_DIR)) {
  console.error('vendor/kanji-data is missing: run `git submodule update --init`');
  process.exit(1);
}

const kanji = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'kanji.json'), 'utf8'));
const lines = [];
const missing = [];
for (const { char } of kanji) {
  const file = path.join(SVG_DIR, char.codePointAt(0).toString(16).padStart(5, '0') + '.svg');
  const paths = fs.existsSync(file)
    ? [...fs.readFileSync(file, 'utf8').matchAll(/<path[^>]*\sd="([^"]+)"/g)].map(m => m[1].trim())
    : [];
  if (paths.length) lines.push(`${JSON.stringify(char)}:${JSON.stringify(paths)}`);
  else missing.push(char);
}

const licence = 'Stroke data from KanjiVG (http://kanjivg.tagaini.net), copyright Ulrich Apel, CC BY-SA 3.0';
fs.writeFileSync(path.join(ROOT, 'data', 'strokes.json'),
  `{"licence":${JSON.stringify(licence)},\n"strokes":{\n${lines.join(',\n')}\n}}\n`);
console.log(`stroke data: ${lines.length}/${kanji.length} kanji; none for ${missing.join('')}`);
