// in-tem.shims.js - Polyfills & Supabase client nhúng sẵn cho mọi WebView / Chrome đời cũ (Chrome 49+ / Android 5+)
import { createClient } from '@supabase/supabase-js';

(function installLegacyWebViewShims() {
    var g = typeof globalThis !== 'undefined'
        ? globalThis
        : (typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : {}));

    if (typeof g.globalThis === 'undefined') {
        try { g.globalThis = g; } catch (_) { }
    }
    if (typeof window !== 'undefined' && typeof window.globalThis === 'undefined') {
        window.globalThis = window;
    }

    if (typeof Object.hasOwn !== 'function') {
        Object.hasOwn = function (obj, prop) {
            if (obj == null) throw new TypeError('Cannot convert undefined or null to object');
            return Object.prototype.hasOwnProperty.call(Object(obj), prop);
        };
    }

    if (typeof Object.entries !== 'function') {
        Object.entries = function (obj) {
            var keys = Object.keys(obj);
            var res = new Array(keys.length);
            for (var i = 0; i < keys.length; i++) {
                res[i] = [keys[i], obj[keys[i]]];
            }
            return res;
        };
    }

    if (typeof Object.values !== 'function') {
        Object.values = function (obj) {
            var keys = Object.keys(obj);
            var res = new Array(keys.length);
            for (var i = 0; i < keys.length; i++) {
                res[i] = obj[keys[i]];
            }
            return res;
        };
    }

    if (typeof Object.fromEntries !== 'function') {
        Object.fromEntries = function (iterable) {
            var res = {};
            if (!iterable) return res;
            var arr = Array.from(iterable);
            for (var i = 0; i < arr.length; i++) {
                var entry = arr[i];
                if (entry && typeof entry === 'object') {
                    res[entry[0]] = entry[1];
                }
            }
            return res;
        };
    }

    if (typeof Promise !== 'undefined' && typeof Promise.prototype.finally !== 'function') {
        Promise.prototype.finally = function (callback) {
            var P = this.constructor || Promise;
            if (typeof callback !== 'function') {
                return this.then(callback, callback);
            }
            return this.then(
                function (value) { return P.resolve(callback()).then(function () { return value; }); },
                function (reason) { return P.resolve(callback()).then(function () { throw reason; }); }
            );
        };
    }

    if (typeof Promise !== 'undefined' && typeof Promise.allSettled !== 'function') {
        Promise.allSettled = function (promises) {
            return Promise.all(Array.from(promises || []).map(function (p) {
                return Promise.resolve(p).then(
                    function (value) { return { status: 'fulfilled', value: value }; },
                    function (reason) { return { status: 'rejected', reason: reason }; }
                );
            }));
        };
    }

    if (typeof Array.prototype.flat !== 'function') {
        Array.prototype.flat = function (depth) {
            var d = depth === undefined ? 1 : Number(depth);
            var flatten = function (arr, curDepth) {
                var out = [];
                for (var i = 0; i < arr.length; i++) {
                    if (!(i in arr)) continue;
                    var item = arr[i];
                    if (Array.isArray(item) && curDepth > 0) {
                        out.push.apply(out, flatten(item, curDepth - 1));
                    } else {
                        out.push(item);
                    }
                }
                return out;
            };
            return flatten(this, isNaN(d) ? 1 : d);
        };
    }

    if (typeof Array.prototype.flatMap !== 'function') {
        Array.prototype.flatMap = function (cb, thisArg) {
            return this.map(cb, thisArg).flat(1);
        };
    }

    if (typeof Array.prototype.at !== 'function') {
        Array.prototype.at = function (n) {
            var idx = Math.trunc(n) || 0;
            if (idx < 0) idx += this.length;
            if (idx < 0 || idx >= this.length) return undefined;
            return this[idx];
        };
    }

    if (typeof String.prototype.at !== 'function') {
        String.prototype.at = function (n) {
            var idx = Math.trunc(n) || 0;
            if (idx < 0) idx += this.length;
            if (idx < 0 || idx >= this.length) return undefined;
            return this.charAt(idx);
        };
    }

    if (typeof String.prototype.trimStart !== 'function') {
        String.prototype.trimStart = function () {
            return String(this).replace(/^[\s\uFEFF\xA0]+/, '');
        };
    }

    if (typeof String.prototype.trimEnd !== 'function') {
        String.prototype.trimEnd = function () {
            return String(this).replace(/[\s\uFEFF\xA0]+$/, '');
        };
    }

    if (typeof String.prototype.padStart !== 'function') {
        String.prototype.padStart = function (targetLength, padString) {
            var str = String(this);
            var len = targetLength >> 0;
            if (str.length >= len) return str;
            var pad = String(typeof padString !== 'undefined' ? padString : ' ');
            if (!pad) return str;
            var needed = len - str.length;
            while (pad.length < needed) pad += pad;
            return pad.slice(0, needed) + str;
        };
    }

    if (typeof String.prototype.padEnd !== 'function') {
        String.prototype.padEnd = function (targetLength, padString) {
            var str = String(this);
            var len = targetLength >> 0;
            if (str.length >= len) return str;
            var pad = String(typeof padString !== 'undefined' ? padString : ' ');
            if (!pad) return str;
            var needed = len - str.length;
            while (pad.length < needed) pad += pad;
            return str + pad.slice(0, needed);
        };
    }

    if (typeof String.prototype.replaceAll !== 'function') {
        String.prototype.replaceAll = function (search, replacement) {
            var str = String(this);
            if (search instanceof RegExp) {
                if (!search.global) throw new TypeError('replaceAll must be called with a global RegExp');
                return str.replace(search, replacement);
            }
            var needle = String(search);
            if (needle === '') {
                return typeof replacement === 'function'
                    ? str.replace(/(?:)/g, replacement)
                    : String(replacement) + str.split('').join(String(replacement)) + String(replacement);
            }
            if (typeof replacement === 'function') {
                var escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                return str.replace(new RegExp(escaped, 'g'), replacement);
            }
            return str.split(needle).join(String(replacement));
        };
    }

    if (typeof g.queueMicrotask !== 'function') {
        g.queueMicrotask = function (cb) {
            Promise.resolve().then(cb).catch(function (err) {
                setTimeout(function () { throw err; }, 0);
            });
        };
    }

    if (typeof window !== 'undefined' && typeof NodeList !== 'undefined' && !NodeList.prototype.forEach) {
        NodeList.prototype.forEach = Array.prototype.forEach;
    }

    if (typeof Element !== 'undefined') {
        if (!Element.prototype.matches) {
            Element.prototype.matches = Element.prototype.msMatchesSelector || Element.prototype.webkitMatchesSelector;
        }
        if (!Element.prototype.closest) {
            Element.prototype.closest = function (s) {
                var el = this;
                do {
                    if (el && el.nodeType === 1 && el.matches(s)) return el;
                    el = el.parentElement || el.parentNode;
                } while (el !== null && el.nodeType === 1);
                return null;
            };
        }
        if (!Element.prototype.replaceChildren) {
            Element.prototype.replaceChildren = function () {
                while (this.firstChild) this.removeChild(this.firstChild);
                for (var i = 0; i < arguments.length; i++) {
                    var node = arguments[i];
                    this.appendChild(typeof node === 'string' ? document.createTextNode(node) : node);
                }
            };
        }
    }

    // Fallback crypto.randomUUID cho Chrome < 92 hoặc HTTP
    var randomUuidFallback = function () {
        if (typeof g.crypto !== 'undefined' && typeof g.crypto.getRandomValues === 'function') {
            var bytes = new Uint8Array(16);
            g.crypto.getRandomValues(bytes);
            bytes[6] = (bytes[6] & 0x0f) | 0x40;
            bytes[8] = (bytes[8] & 0x3f) | 0x80;
            var hex = [];
            for (var i = 0; i < 16; i++) {
                hex.push((bytes[i] + 0x100).toString(16).slice(1));
            }
            return hex.slice(0, 4).join('') + '-' + hex.slice(4, 6).join('') + '-' + hex.slice(6, 8).join('') + '-' + hex.slice(8, 10).join('') + '-' + hex.slice(10, 16).join('');
        }
        return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
            var r = Math.random() * 16 | 0;
            var v = c === 'x' ? r : (r & 0x3 | 0x8);
            return v.toString(16);
        });
    };

    try {
        if (typeof g.crypto === 'undefined') {
            g.crypto = { randomUUID: randomUuidFallback };
        } else if (typeof g.crypto.randomUUID !== 'function') {
            g.crypto.randomUUID = randomUuidFallback;
        }
    } catch (_) {
        g.__warehouseRandomUUID = randomUuidFallback;
    }

    // Polyfill AbortController + tích hợp fetch signal cho Chrome < 66
    if (typeof g.AbortController === 'undefined') {
        var PolyfillAbortSignal = function () {
            this.aborted = false;
            this.reason = undefined;
            this.onabort = null;
            this._listeners = [];
        };
        PolyfillAbortSignal.prototype.addEventListener = function (type, fn) {
            if (type === 'abort' && typeof fn === 'function' && this._listeners.indexOf(fn) === -1) {
                this._listeners.push(fn);
            }
        };
        PolyfillAbortSignal.prototype.removeEventListener = function (type, fn) {
            if (type === 'abort') {
                this._listeners = this._listeners.filter(function (f) { return f !== fn; });
            }
        };
        PolyfillAbortSignal.prototype.dispatchEvent = function (ev) {
            if (typeof this.onabort === 'function') {
                try { this.onabort.call(this, ev); } catch (_) { }
            }
            var list = this._listeners.slice();
            for (var i = 0; i < list.length; i++) {
                try { list[i].call(this, ev); } catch (_) { }
            }
            return true;
        };

        var PolyfillAbortController = function () {
            this.signal = new PolyfillAbortSignal();
        };
        PolyfillAbortController.prototype.abort = function (reason) {
            if (this.signal.aborted) return;
            this.signal.aborted = true;
            this.signal.reason = reason !== undefined ? reason : new Error('Aborted');
            this.signal.dispatchEvent({ type: 'abort', target: this.signal });
        };

        g.AbortSignal = PolyfillAbortSignal;
        g.AbortController = PolyfillAbortController;

        if (typeof g.fetch === 'function') {
            var nativeFetch = g.fetch;
            g.fetch = function (input, init) {
                var sig = init && init.signal;
                if (!sig) return nativeFetch.apply(this, arguments);
                var abortErr = function () {
                    var err = new Error('The operation was aborted.');
                    err.name = 'AbortError';
                    return err;
                };
                if (sig.aborted) return Promise.reject(abortErr());
                var cleanInit = {};
                for (var k in init) {
                    if (Object.prototype.hasOwnProperty.call(init, k) && k !== 'signal') {
                        cleanInit[k] = init[k];
                    }
                }
                return new Promise(function (resolve, reject) {
                    var onAbort = function () {
                        sig.removeEventListener('abort', onAbort);
                        reject(abortErr());
                    };
                    sig.addEventListener('abort', onAbort);
                    nativeFetch.call(g, input, cleanInit).then(
                        function (res) { sig.removeEventListener('abort', onAbort); resolve(res); },
                        function (err) { sig.removeEventListener('abort', onAbort); reject(err); }
                    );
                });
            };
        }
    }

    // Nhúng Supabase local khỏi phụ thuộc cdn.jsdelivr.net
    g.supabase = g.supabase || {};
    g.supabase.createClient = createClient;

    // Kiểm tra hỗ trợ Flexbox gap (Chrome < 84 không hỗ trợ gap trong display:flex)
    if (typeof document !== 'undefined') {
        var checkFlexGap = function () {
            try {
                if (!document.body || !document.documentElement) return;
                var flex = document.createElement('div');
                flex.style.display = 'flex';
                flex.style.flexDirection = 'column';
                flex.style.rowGap = '1px';
                flex.style.position = 'absolute';
                flex.style.visibility = 'hidden';
                flex.appendChild(document.createElement('div'));
                flex.appendChild(document.createElement('div'));
                document.body.appendChild(flex);
                var supported = flex.scrollHeight === 1;
                document.body.removeChild(flex);
                if (!supported) {
                    document.documentElement.classList.add('no-flex-gap');
                }
            } catch (_) { }
        };
        if (document.body) checkFlexGap();
        else if (document.addEventListener) document.addEventListener('DOMContentLoaded', checkFlexGap);

        // Bẫy lỗi toàn cục tránh chết im lặng trên máy PDA bất thường
        var showFatalBanner = function (msg) {
            try {
                if (!document.body || document.getElementById('legacy-runtime-error-banner')) return;
                var bar = document.createElement('div');
                bar.id = 'legacy-runtime-error-banner';
                bar.style.cssText = 'position:fixed;bottom:8px;left:8px;right:8px;z-index:99999;background:#9e1c1c;color:#fff;padding:8px 10px;border-radius:2px;font:600 11px/1.35 sans-serif;border:1px solid #5c0c0c;box-shadow:0 4px 12px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:space-between;gap:8px;';
                var span = document.createElement('span');
                span.textContent = 'Lỗi hệ thống: ' + String(msg || 'Không xác định');
                var btn = document.createElement('button');
                btn.type = 'button';
                btn.textContent = 'Tải lại';
                btn.style.cssText = 'background:#fff;color:#9e1c1c;border:none;padding:3px 8px;border-radius:2px;font-weight:700;font-size:11px;flex-shrink:0;';
                btn.onclick = function () { window.location.reload(); };
                bar.appendChild(span);
                bar.appendChild(btn);
                document.body.appendChild(bar);
            } catch (_) { }
        };

        window.addEventListener('error', function (ev) {
            if (ev && ev.message && !window.__warehouseBooted) {
                showFatalBanner(ev.message);
            }
        });
    }
})();
