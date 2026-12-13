'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');

function findJavaScript(directory, results) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      findJavaScript(fullPath, results);
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      results.push(fullPath);
    }
  }
}

const files = [];
findJavaScript(ROOT, files);

let failed = 0;
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) {
    failed += 1;
    const relative = path.relative(ROOT, file);
    process.stderr.write(`Syntax error: ${relative}\n`);
    if (result.stderr) process.stderr.write(result.stderr);
  }
}

console.log(`JavaScript files checked: ${files.length}`);
console.log(`Syntax failures: ${failed}`);
process.exit(failed === 0 ? 0 : 1);
