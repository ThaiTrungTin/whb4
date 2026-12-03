// in-tem.entry.js - Điểm vào build in-tem.bundle.js (nhúng polyfills + Supabase + logic app)
import './in-tem.shims.js';
import * as warehouseApp from './in-tem.js';

if (typeof window !== 'undefined') {
    window.__warehouseBooted = true;
    window.WarehouseApp = warehouseApp;
}
