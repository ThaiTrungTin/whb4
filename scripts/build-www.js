const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const wwwDir = path.join(root, 'www');

// Chỉ đóng gói đúng các file cần thiết cho app nhỏ Warehouse (giảm >50% dung lượng www/ & APK)
const appFiles = [
  'in-tem.html',
  'in-tem.bundle.js',
  'in-tem.min.css',
  'qrcode.min.js',
  'manifest.json',
  'app-icon.svg',
  'app-icon.png',
  'version.json'
];

fs.rmSync(wwwDir, { recursive: true, force: true });
fs.mkdirSync(wwwDir, { recursive: true });

let totalBytes = 0;
for (const file of appFiles) {
  const src = path.join(root, file);
  if (!fs.existsSync(src)) {
    throw new Error(`Thiếu file bắt buộc khi build www/: ${file}`);
  }
  const dst = path.join(wwwDir, file);
  fs.copyFileSync(src, dst);
  totalBytes += fs.statSync(dst).size;
}

fs.copyFileSync(path.join(root, 'in-tem.html'), path.join(wwwDir, 'index.html'));
totalBytes += fs.statSync(path.join(wwwDir, 'index.html')).size;

console.log(`Built slim www/ (${appFiles.length + 1} files, ${(totalBytes / 1024).toFixed(1)} KB)`);
