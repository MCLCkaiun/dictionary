'use strict';

/**
 * data/terms.json を検証するスクリプト。Node 標準機能のみで動作する(外部パッケージ不要)。
 * GitHub Actions (.github/workflows/validate.yml) から実行される。
 */

const fs = require('fs');
const path = require('path');

const TERMS_PATH = path.join(__dirname, '..', 'data', 'terms.json');
const REQUIRED_FIELDS = ['id', 'term', 'reading', 'category', 'definition'];

const errors = [];

function fail(message) {
  errors.push(message);
}

let raw;
try {
  raw = fs.readFileSync(TERMS_PATH, 'utf8');
} catch (err) {
  console.error(`✗ terms.json を読み込めませんでした: ${err.message}`);
  process.exit(1);
}

let data;
try {
  data = JSON.parse(raw);
} catch (err) {
  console.error(`✗ terms.json が正しい JSON としてパースできません: ${err.message}`);
  process.exit(1);
}

const categories = Array.isArray(data.categories) ? data.categories : [];
const terms = Array.isArray(data.terms) ? data.terms : [];

if (categories.length === 0) {
  fail('categories が空、または存在しません。');
}

if (terms.length === 0) {
  fail('terms が空、または存在しません。');
}

const seenIds = new Set();

terms.forEach((term, index) => {
  const label = term && term.id ? term.id : `terms[${index}]`;

  REQUIRED_FIELDS.forEach((field) => {
    if (term[field] === undefined || term[field] === null || term[field] === '') {
      fail(`必須フィールド不足: "${label}" に "${field}" がありません。`);
    }
  });

  if (term.id) {
    if (seenIds.has(term.id)) {
      fail(`id の重複: "${term.id}" が複数回登場しています。`);
    }
    seenIds.add(term.id);
  }

  if (term.category && !categories.includes(term.category)) {
    fail(`不正な category: "${label}" の category "${term.category}" は categories リストに存在しません。`);
  }
});

terms.forEach((term) => {
  const label = term && term.id ? term.id : '(id不明)';
  const related = Array.isArray(term.related) ? term.related : [];
  related.forEach((relatedId) => {
    if (!seenIds.has(relatedId)) {
      fail(`related の参照エラー: "${label}" の related に存在しない id "${relatedId}" があります。`);
    }
  });
});

if (errors.length > 0) {
  console.error(`terms.json の検証に失敗しました (${errors.length} 件のエラー):\n`);
  errors.forEach((e) => console.error(`  ✗ ${e}`));
  process.exit(1);
}

console.log(`✓ terms.json の検証に成功しました (${terms.length} 件の用語, ${categories.length} カテゴリ)。`);
process.exit(0);
