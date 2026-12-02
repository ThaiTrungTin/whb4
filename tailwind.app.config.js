/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './index.html',
    './app.js',
    './tongquan.js',
    './sanpham.js',
    './tonkho.js',
    './don-hang.js',
    './chitiet.js',
    './caidat.js',
    './modals.html',
    './ton-kho.html',
    './san-pham.html',
    './don-hang.html',
    './chi-tiet.html',
    './cai-dat.html',
    './tongquan.html',
    './print.html',
    './print-pkl.html'
  ],
  safelist: [
    'hidden',
    'block',
    'flex',
    'inline-flex',
    'bg-blue-100',
    'bg-green-500',
    'bg-yellow-400',
    'bg-gray-300',
    'bg-red-500',
    'bg-teal-700',
    'text-red-600',
    'text-green-600',
    'text-amber-600',
    'text-emerald-600',
    'text-rose-600',
    'border-rose-500',
    'w-20',
    'w-64',
    'ml-20',
    'ml-64'
  ],
  theme: {
    extend: {}
  },
  plugins: []
};
