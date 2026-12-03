const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const root = path.resolve(__dirname, '..');
const entry = path.join(root, 'in-tem.entry.js');
const outfile = path.join(root, 'in-tem.bundle.js');

const result = esbuild.buildSync({
  entryPoints: [entry],
  outfile,
  bundle: true,
  format: 'iife',
  target: ['es2015'],
  charset: 'utf8',
  legalComments: 'none',
  minify: true,
  logLevel: 'info'
});

if (result.errors && result.errors.length > 0) {
  throw new Error('Build in-tem.bundle.js thất bại.');
}

const sizeKb = (fs.statSync(outfile).size / 1024).toFixed(1);
console.log(`Built in-tem.bundle.js (ES2015 compatible, ${sizeKb} KB)`);
