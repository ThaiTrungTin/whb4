import { sb, currentUser, viewStates, showLoading, showToast } from './app.js';

const MONTH_ABBR = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const REPORT_TEMPLATE_BUCKET = 'pnk';
const REPORT_TEMPLATE_FILENAME = 'Template_Bao_Cao_Ton_Kho.xlsx';
const REPORT_LOCAL_TEMPLATE_URL = './templates/Template_Bao_Cao_Ton_Kho.xlsx';
const EXPORT_DIR_DB_NAME = 'whb4_export_dirs';
const EXPORT_DIR_STORE_NAME = 'dirs';
const EXPORT_DIR_KEY = 'bctk';
const EXPORT_ASK_SAVE_KEY = 'whb4_export_ask_save_bctk';

function isReportAskSaveEnabled() {
    try {
        return typeof localStorage !== 'undefined' && localStorage.getItem(EXPORT_ASK_SAVE_KEY) === '1';
    } catch (_) {
        return false;
    }
}

// =========================================================================
// Pure Helpers (also directly importable/testable in Node)
// =========================================================================

export function escapeXml(str) {
    return String(str ?? '')
        .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

export function unescapeXml(str) {
    return String(str ?? '')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&amp;/g, '&');
}

export function removeVietnameseAccents(str) {
    return String(str ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .replace(/\s+/g, ' ')
        .trim();
}

export function getMonthEndIsoDate(year, month) {
    const y = Number(year);
    const m = Number(month);
    if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) return '';
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
}

export function normalizeNganhList(nganhOrList) {
    const arr = Array.isArray(nganhOrList) ? nganhOrList : [nganhOrList];
    const seen = new Set();
    const out = [];
    for (const item of arr) {
        const val = String(item ?? '').trim();
        if (val && !seen.has(val)) {
            seen.add(val);
            out.push(val);
        }
    }
    return out;
}

export function buildDefaultReportFilename(nganhOrList, year, month, totalAvailableCount = 0) {
    const list = normalizeNganhList(nganhOrList);
    let ngPart = 'ALL';
    if (list.length === 1) {
        ngPart = list[0];
    } else if (list.length > 1) {
        if (totalAvailableCount > 1 && list.length >= totalAvailableCount) {
            ngPart = 'ALL';
        } else if (list.length <= 4) {
            ngPart = list.join('-');
        } else {
            ngPart = `${list.slice(0, 3).join('-')}-va-${list.length - 3}-nganh`;
        }
    }
    const y = Number(year);
    const m = Number(month);
    const abbr = MONTH_ABBR[(m >= 1 && m <= 12) ? (m - 1) : 0];
    return `${ngPart}-MKT-${abbr}${y}-TV-eFRM-15713NFHUDEMOSAMPLE-INVENTORY`;
}

export function buildAdminNoAccentText(phuTrachList) {
    const arr = Array.isArray(phuTrachList) ? phuTrachList : [phuTrachList];
    const seen = new Set();
    const cleaned = [];
    for (const item of arr) {
        const noAcc = removeVietnameseAccents(item);
        if (!noAcc) continue;
        const key = noAcc.toLowerCase();
        if (!seen.has(key)) {
            seen.add(key);
            cleaned.push(noAcc);
        }
    }
    return cleaned.length > 0 ? `Admin: ${cleaned.join(', ')}` : 'Admin: ';
}

export function sanitizeReportFilename(name) {
    const cleaned = String(name || '')
        .replace(/[\\/:*?"<>|]/g, '_')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/\.xlsx$/i, '');
    return `${cleaned || 'Bao_Cao_Ton_Kho'}.xlsx`;
}

export function parseDMYDate(val) {
    if (val === null || val === undefined || val === '') return null;
    if (val instanceof Date && !isNaN(val.getTime())) {
        const y = val.getFullYear();
        const m = val.getMonth() + 1;
        const d = val.getDate();
        return { year: y, month: m, day: d, utcMs: Date.UTC(y, m - 1, d) };
    }
    const s = String(val).trim();
    if (!s) return null;

    let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (m) {
        const y = parseInt(m[1], 10);
        const mo = parseInt(m[2], 10);
        const d = parseInt(m[3], 10);
        if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
            return { year: y, month: mo, day: d, utcMs: Date.UTC(y, mo - 1, d) };
        }
    }

    m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
    if (m) {
        const d = parseInt(m[1], 10);
        const mo = parseInt(m[2], 10);
        const y = parseInt(m[3], 10);
        if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
            return { year: y, month: mo, day: d, utcMs: Date.UTC(y, mo - 1, d) };
        }
    }
    return null;
}

export function formatDateDDMMYYYY(val) {
    const p = parseDMYDate(val);
    if (!p) {
        return String(val ?? '').trim();
    }
    return `${String(p.day).padStart(2, '0')}/${String(p.month).padStart(2, '0')}/${String(p.year).padStart(4, '0')}`;
}

export function buildExcelFormulaKey(maVt, lot, dateVal) {
    const code = String(maVt ?? '').trim();
    const lt = String(lot ?? '').trim();
    const dSlash = formatDateDDMMYYYY(dateVal);
    const dDot = dSlash ? dSlash.replace(/\//g, '.') : '';
    return `${code}${lt}${dDot}`;
}

export function classifyChiTietDirection(item) {
    const maNx = String(item?.ma_nx ?? '').trim();
    const nhapVal = Number(item?.nhap) || 0;
    const xuatVal = Number(item?.xuat) || 0;
    const loaiStr = String(item?.loai ?? '').trim().toLowerCase();

    let isNhap = false;
    if (/(?:^|[\s_-])RO(?:$|[\s_-]|\d)/i.test(maNx) || /^RO/i.test(maNx)) {
        isNhap = true;
    } else if (/(?:^|[\s_-])DO(?:$|[\s_-]|\d)/i.test(maNx) || /^DO/i.test(maNx)) {
        isNhap = false;
    } else if (nhapVal > 0 && xuatVal === 0) {
        isNhap = true;
    } else if (xuatVal > 0 && nhapVal === 0) {
        isNhap = false;
    } else if (loaiStr.includes('nhập') || loaiStr.includes('nhap')) {
        isNhap = true;
    } else {
        isNhap = false;
    }

    return {
        isNhap,
        maNhap: isNhap ? maNx : '',
        maXuat: !isNhap ? maNx : '',
        nhapQty: isNhap ? nhapVal : (nhapVal > 0 ? nhapVal : null),
        xuatQty: !isNhap ? xuatVal : (xuatVal > 0 ? xuatVal : null)
    };
}

export function sortChiTietAscending(rows) {
    return [...(rows || [])].sort((a, b) => {
        const da = String(a?.thoi_gian || '').slice(0, 10);
        const db = String(b?.thoi_gian || '').slice(0, 10);
        if (da !== db) return da.localeCompare(db);

        const ca = String(a?.created_at || '');
        const cb = String(b?.created_at || '');
        if (ca !== cb) return ca.localeCompare(cb);

        const mka = String(a?.ma_kho || '');
        const mkb = String(b?.ma_kho || '');
        if (mka !== mkb) return mka.localeCompare(mkb);

        const sa = Number(a?.stt) || 0;
        const sbNum = Number(b?.stt) || 0;
        if (sa !== sbNum) return sa - sbNum;

        return String(a?.id || '').localeCompare(String(b?.id || ''));
    });
}

export function computeReportStatus(item, cutoffIso, todayIso) {
    const rawStatus = String(item?.tinh_trang ?? '').trim();
    if (/hàng\s*hư|hang\s*hu/i.test(rawStatus)) {
        return 'Hàng hư';
    }

    const exp = parseDMYDate(item?.date);
    if (exp) {
        if (exp.year >= 9000) return 'Còn sử dụng';
        const effectiveToday = todayIso || new Date().toISOString().slice(0, 10);
        const refIso = (cutoffIso && cutoffIso.slice(0, 7) === effectiveToday.slice(0, 7))
            ? effectiveToday
            : (cutoffIso || effectiveToday);
        const ref = parseDMYDate(refIso);
        if (ref) {
            const daysLeft = Math.floor((exp.utcMs - ref.utcMs) / 86400000);
            if (daysLeft <= 0) return 'Hết hạn sử dụng';
            if (daysLeft <= 60) return 'Cận date';
            return 'Còn sử dụng';
        }
    }

    if (/hết\s*hạn|het\s*han/i.test(rawStatus)) return 'Hết hạn sử dụng';
    if (/cận\s*date|can\s*date|1-30|31-60/i.test(rawStatus)) return 'Cận date';
    return 'Còn sử dụng';
}

export function computeHistoricalInventoryRows(tonKhoRows, chiTietUpToCutoff, cutoffIso, todayIso, stockMode = 'gt0') {
    const sumByKey = new Map();
    for (const ct of (chiTietUpToCutoff || [])) {
        const fk = buildExcelFormulaKey(ct.ma_vt, ct.lot, ct.date);
        let acc = sumByKey.get(fk);
        if (!acc) {
            acc = { nhap: 0, xuat: 0 };
            sumByKey.set(fk, acc);
        }
        acc.nhap += Number(ct.nhap) || 0;
        acc.xuat += Number(ct.xuat) || 0;
    }

    const mode = ['gt0', 'lte0', 'all'].includes(stockMode) ? stockMode : 'gt0';
    const result = [];

    for (const item of (tonKhoRows || [])) {
        const tonDau = Number(item.ton_dau) || 0;
        const fk = buildExcelFormulaKey(item.ma_vt, item.lot, item.date);
        const sums = sumByKey.get(fk) || { nhap: 0, xuat: 0 };
        const tonDenNgay = tonDau + sums.nhap - sums.xuat;

        if (mode === 'gt0' && tonDenNgay <= 0) continue;
        if (mode === 'lte0' && tonDenNgay > 0) continue;

        result.push({
            ma_vach: item.ma_vach || fk,
            ma_vt: String(item.ma_vt ?? '').trim(),
            ten_vt: String(item.ten_vt ?? '').trim(),
            lot: String(item.lot ?? '').trim(),
            date: formatDateDDMMYYYY(item.date),
            ton_dau: tonDau,
            nhap_den_ngay: sums.nhap,
            xuat_den_ngay: sums.xuat,
            ton_den_ngay: tonDenNgay,
            report_status: computeReportStatus(item, cutoffIso, todayIso),
            formula_key: fk,
            tray: String(item.tray ?? '').trim(),
            phu_trach: String(item.phu_trach ?? '').trim()
        });
    }

    result.sort((a, b) => {
        const c1 = a.ma_vt.localeCompare(b.ma_vt, undefined, { numeric: true, sensitivity: 'base' });
        if (c1 !== 0) return c1;
        const c2 = a.lot.localeCompare(b.lot, undefined, { numeric: true, sensitivity: 'base' });
        if (c2 !== 0) return c2;
        const da = parseDMYDate(a.date)?.utcMs ?? 0;
        const db = parseDMYDate(b.date)?.utcMs ?? 0;
        if (da !== db) return da - db;
        return a.ma_vach.localeCompare(b.ma_vach);
    });

    return result;
}

// =========================================================================
// Pure OOXML Engine (Preserves 100% of other sheets, styles, pivotTables)
// =========================================================================

class SharedStringsTable {
    constructor(xml) {
        this.siList = [];
        this.plainMap = new Map();
        if (xml) {
            const matches = xml.match(/<si\b[^>]*>[\s\S]*?<\/si>/g) || [];
            for (let i = 0; i < matches.length; i++) {
                const si = matches[i];
                this.siList.push(si);
                const simple = si.match(/^<si(?:\s[^>]*)?><t(?:\s[^>]*)?>([\s\S]*?)<\/t><\/si>$/);
                if (simple) {
                    const text = unescapeXml(simple[1]);
                    if (!this.plainMap.has(text)) this.plainMap.set(text, i);
                }
            }
        }
    }

    add(text) {
        const str = String(text ?? '');
        if (this.plainMap.has(str)) return this.plainMap.get(str);
        const idx = this.siList.length;
        this.siList.push(`<si><t xml:space="preserve">${escapeXml(str)}</t></si>`);
        this.plainMap.set(str, idx);
        return idx;
    }

    toXml() {
        return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
            `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${this.siList.length}" uniqueCount="${this.siList.length}">` +
            this.siList.join('') +
            `</sst>`;
    }
}

function cleanColsXml(sheetXml, maxCol, options = {}) {
    const { minWidthByCol = {}, clearStyleCols = new Set(), fallbackStyle = '' } = options;
    return sheetXml.replace(/<cols>[\s\S]*?<\/cols>/, (block) => {
        const colTags = block.match(/<col\b[^>]*\/>/g) || [];
        const kept = [];
        for (const rawTag of colTags) {
            const mMin = rawTag.match(/\bmin="(\d+)"/);
            const mMax = rawTag.match(/\bmax="(\d+)"/);
            if (!mMin) continue;
            const mn = parseInt(mMin[1], 10);
            const mx = mMax ? parseInt(mMax[1], 10) : mn;
            if (mn > maxCol) continue;

            let tag = mx > maxCol ? rawTag.replace(/\bmax="\d+"/, () => `max="${maxCol}"`) : rawTag;
            const effMax = Math.min(mx, maxCol);

            if (mn === effMax && minWidthByCol[mn]) {
                const wM = tag.match(/\bwidth="([^"]+)"/);
                const curW = wM ? parseFloat(wM[1]) : 0;
                const targetW = Math.max(curW, minWidthByCol[mn]);
                if (wM) tag = tag.replace(/\bwidth="[^"]+"/, () => `width="${targetW}"`);
                else tag = tag.replace(/\/>$/, () => ` width="${targetW}"/>`);
                if (!/\bcustomWidth=/.test(tag)) {
                    tag = tag.replace(/\/>$/, () => ` customWidth="1"/>`);
                }
            }

            if (mn === effMax && clearStyleCols.has(mn)) {
                if (fallbackStyle) {
                    if (/\bstyle="\d+"/.test(tag)) {
                        tag = tag.replace(/\bstyle="\d+"/, () => `style="${fallbackStyle}"`);
                    }
                } else {
                    tag = tag.replace(/\s*\bstyle="\d+"/, '');
                }
            }

            kept.push(tag);
        }
        return `<cols>${kept.join('')}</cols>`;
    });
}

function extractRowsMap(sheetXml, maxRowNum) {
    const m = sheetXml.match(/<sheetData>([\s\S]*?)<\/sheetData>/);
    const map = new Map();
    if (!m) return map;
    const rowRegex = /<row\b([^/>]*)\/>|<row\b([^/>]*)>([\s\S]*?)<\/row>/g;
    let match;
    while ((match = rowRegex.exec(m[1])) !== null) {
        const attrs = match[1] || match[2] || '';
        const rMatch = attrs.match(/\br="(\d+)"/);
        if (!rMatch) continue;
        const rNum = parseInt(rMatch[1], 10);
        if (rNum <= maxRowNum) {
            map.set(rNum, match[0]);
        }
    }
    return map;
}

function getRowHeight(rowXml, fallback) {
    if (!rowXml) return fallback;
    const m = rowXml.match(/^<row\b[^>]*\bht="([^"]+)"/);
    return m ? m[1] : fallback;
}

function getCellStyle(rowXml, cellRef, fallback) {
    if (!rowXml) return fallback;
    const re = new RegExp(`<c\\b([^>]*)\\br="${cellRef}"([^/>]*)(?:\\/>|>)`);
    const m = rowXml.match(re);
    if (!m) return fallback;
    const all = `${m[1] || ''} ${m[2] || ''}`;
    const sm = all.match(/\bs="(\d+)"/);
    return sm ? sm[1] : fallback;
}

function getCellFormula(rowXml, cellRef) {
    if (!rowXml) return '';
    const re = new RegExp(`<c\\b[^>]*\\br="${cellRef}"[^/>]*>([\\s\\S]*?)<\\/c>`);
    const m = rowXml.match(re);
    if (!m) return '';
    const fm = m[1].match(/<f(?:\s[^>]*)?>([\s\S]*?)<\/f>/);
    return fm ? unescapeXml(fm[1]) : '';
}

function replaceCellInRowXml(rowXml, cellRef, newCellXml) {
    const re = new RegExp(`<c\\b[^>]*\\br="${cellRef}"[^/>]*(?:\\/>|>[\\s\\S]*?<\\/c>)`);
    if (re.test(rowXml)) {
        return rowXml.replace(re, () => newCellXml);
    }
    if (/\/>$/.test(rowXml)) {
        return rowXml.replace(/\/>$/, () => `>${newCellXml}</row>`);
    }
    return rowXml.replace(/<\/row>$/, () => `${newCellXml}</row>`);
}

function resolveSheetPaths(wbXml, wbRelsXml) {
    const relMap = new Map();
    const relRegex = /<Relationship\b[^>]*>/g;
    let m;
    while ((m = relRegex.exec(wbRelsXml)) !== null) {
        const idM = m[0].match(/\bId="([^"]+)"/);
        const tgtM = m[0].match(/\bTarget="([^"]+)"/);
        if (idM && tgtM) {
            const target = tgtM[1].replace(/^\/?xl\//, '').replace(/^\//, '');
            relMap.set(idM[1], `xl/${target}`);
        }
    }

    const sheets = [];
    const sheetRegex = /<sheet\b[^>]*>/g;
    let idx = 0;
    while ((m = sheetRegex.exec(wbXml)) !== null) {
        const nameM = m[0].match(/\bname="([^"]+)"/);
        const ridM = m[0].match(/\br:id="([^"]+)"/);
        if (nameM && ridM) {
            const name = unescapeXml(nameM[1]);
            sheets.push({ index: idx, name, path: relMap.get(ridM[1]) || '' });
            idx++;
        }
    }

    const inOut = sheets.find(s => s.name.trim().toLowerCase() === 'in - out')
        || sheets.find(s => /in\s*-\s*out/i.test(s.name))
        || sheets[0];
    const sumInv = sheets.find(s => s.name.trim().toLowerCase() === 'sum(inventory)')
        || sheets.find(s => /sum\s*\(\s*inventory\s*\)/i.test(s.name))
        || sheets[1];
    const productCode = sheets.find(s => /^product\s*code/i.test(s.name.trim()))
        || sheets[2]
        || null;

    return { inOut, sumInv, productCode, sheets };
}

export function sortProductRows(rows) {
    return [...(rows || [])].sort((a, b) => {
        const na = String(a?.nganh ?? '').trim();
        const nb = String(b?.nganh ?? '').trim();
        const c1 = na.localeCompare(nb, 'vi', { numeric: true, sensitivity: 'base' });
        if (c1 !== 0) return c1;
        const ma = String(a?.ma_vt ?? '').trim();
        const mb = String(b?.ma_vt ?? '').trim();
        return ma.localeCompare(mb, undefined, { numeric: true, sensitivity: 'base' });
    });
}

function shiftRowFormula(templateFormula, fromRow, toRow) {
    if (!templateFormula) return '';
    const parts = templateFormula.split(/("(?:""|[^"])*"|'(?:''|[^'])*')/g);
    const re = new RegExp(`(?<![A-Za-z0-9_])(\\$?[A-Z]{1,3})(${fromRow})(?!\\d)`, 'g');
    return parts.map((seg, idx) => (idx % 2 === 1 ? seg : seg.replace(re, (_, colPart) => `${colPart}${toRow}`))).join('');
}

function makeStringCell(ref, styleId, value, sst) {
    const sAttr = styleId !== '' && styleId !== null && styleId !== undefined ? ` s="${styleId}"` : '';
    const str = String(value ?? '');
    if (str === '') {
        return `<c r="${ref}"${sAttr}/>`;
    }
    return `<c r="${ref}"${sAttr} t="s"><v>${sst.add(str)}</v></c>`;
}

function makeNumberCell(ref, styleId, value) {
    const sAttr = styleId !== '' && styleId !== null && styleId !== undefined ? ` s="${styleId}"` : '';
    if (value === null || value === undefined || value === '' || !Number.isFinite(Number(value))) {
        return `<c r="${ref}"${sAttr}/>`;
    }
    return `<c r="${ref}"${sAttr}><v>${Number(value)}</v></c>`;
}

function updateSheetViewFocus(sheetXml, { firstDataRow, lastDataRow, activeCol = 'A', visibleTailRows = 15 }) {
    const safeLast = Math.max(firstDataRow, lastDataRow);
    const topRow = Math.max(firstDataRow, safeLast - visibleTailRows);
    const activeRef = `${activeCol}${safeLast}`;
    const topLeftRef = `A${topRow}`;

    return sheetXml.replace(/<sheetViews>[\s\S]*?<\/sheetViews>/, (block) => {
        let out = block;
        const hasFrozenPane = /<pane\b[^>]*state="frozen"[^>]*\/>/.test(out);
        if (hasFrozenPane) {
            out = out.replace(/<pane\b([^>]*)\/>/, (_, attrs) => {
                let next = /\btopLeftCell="[^"]*"/.test(attrs)
                    ? attrs.replace(/\btopLeftCell="[^"]*"/, () => `topLeftCell="${topLeftRef}"`)
                    : `${attrs} topLeftCell="${topLeftRef}"`;
                if (!/\bactivePane=/.test(next)) next += ' activePane="bottomLeft"';
                return `<pane${next}/>`;
            });
            out = out.replace(/<selection\b[^>]*\/>/g, '');
            out = out.replace(/<\/sheetView>/, () => `<selection pane="bottomLeft" activeCell="${activeRef}" sqref="${activeRef}"/></sheetView>`);
        } else {
            out = out.replace(/<selection\b[^>]*\/>/g, '');
            out = out.replace(/<\/sheetView>/, () => `<selection activeCell="${activeRef}" sqref="${activeRef}"/></sheetView>`);
        }
        return out;
    });
}

export async function buildInventoryReportBuffer({
    templateArrayBuffer,
    JSZipCtor,
    nganh,
    nganhs,
    phuTrachList,
    year,
    month,
    chiTietRows,
    inventoryRows,
    productRows
}) {
    const ZipLib = JSZipCtor || (typeof window !== 'undefined' ? window.JSZip : null);
    if (!ZipLib) {
        throw new Error('Thư viện JSZip chưa sẵn sàng.');
    }

    const zip = await ZipLib.loadAsync(templateArrayBuffer);
    const wbXmlOrig = await zip.file('xl/workbook.xml').async('string');
    const wbRelsOrig = await zip.file('xl/_rels/workbook.xml.rels').async('string');
    const { inOut, sumInv, productCode } = resolveSheetPaths(wbXmlOrig, wbRelsOrig);

    if (!inOut?.path || !sumInv?.path) {
        throw new Error('File mẫu thiếu sheet "in - out" hoặc "Sum(inventory)".');
    }

    const ssFile = zip.file('xl/sharedStrings.xml');
    const sst = new SharedStringsTable(ssFile ? await ssFile.async('string') : '');

    const mm = String(month).padStart(2, '0');
    const yyyy = String(year);
    const nganhArr = normalizeNganhList(nganhs && nganhs.length ? nganhs : nganh);
    const nganhText = nganhArr.join(', ');

    const inOutList = chiTietRows || [];
    const invList = inventoryRows || [];
    const lastInOutRow = Math.max(5, 4 + inOutList.length);
    const lastSumRow = Math.max(6, 5 + invList.length);

    // =====================================================================
    // 1. Sheet "in - out" (Data starts at Row 5)
    // =====================================================================
    let s1 = await zip.file(inOut.path).async('string');
    // Widen B & C to at least 26 so RO#/DO# and headers are never clipped; clear K col-level orange fill so rows below lastRow stay clean
    s1 = cleanColsXml(s1, 14, { minWidthByCol: { 2: 26, 3: 26 }, clearStyleCols: new Set([11]), fallbackStyle: '87' });
    const s1HeaderRows = extractRowsMap(s1, 5);

    const tplRow5 = s1HeaderRows.get(5) || '';
    const s1RowHeight = getRowHeight(tplRow5, '25');
    const s1Styles = {
        A: getCellStyle(tplRow5, 'A5', '57'),
        B: getCellStyle(tplRow5, 'B5', '61'),
        C: getCellStyle(tplRow5, 'C5', '61'),
        D: getCellStyle(tplRow5, 'D5', '59'),
        E: getCellStyle(tplRow5, 'E5', '186'),
        F: getCellStyle(tplRow5, 'F5', '130'),
        G: getCellStyle(tplRow5, 'G5', '61'),
        H: getCellStyle(tplRow5, 'H5', '69'),
        I: getCellStyle(tplRow5, 'I5', '61'),
        J: getCellStyle(tplRow5, 'J5', '100'),
        K: getCellStyle(tplRow5, 'K5', '91'),
        L: getCellStyle(tplRow5, 'L5', '166')
    };

    const tplK5Formula = getCellFormula(tplRow5, 'K5') || 'D5&E5&TEXT(F5,"dd.mm.yyyy")';
    const rawTplL5 = getCellFormula(tplRow5, 'L5') || `IFERROR(VLOOKUP(D5,'Sum(inventory)'!$B$5:$P$${lastSumRow},11,0)=K5,"INPUT")`;
    // Bound Sum(inventory) VLOOKUP end row strictly to lastSumRow (never 1048576)
    const tplL5Formula = rawTplL5.replace(/(\$B\$5:\$P\$)\d+/g, (_, prefix) => `${prefix}${lastSumRow}`);

    let totalInOutNhap = 0;
    let totalInOutXuat = 0;
    const s1DataRowsXml = [];

    if (inOutList.length === 0) {
        s1DataRowsXml.push(
            `<row r="5" spans="1:12" ht="${s1RowHeight}" customHeight="1">` +
            `<c r="A5" s="${s1Styles.A}"/>` +
            `<c r="B5" s="${s1Styles.B}"/>` +
            `<c r="C5" s="${s1Styles.C}"/>` +
            `<c r="D5" s="${s1Styles.D}"/>` +
            `<c r="E5" s="${s1Styles.E}"/>` +
            `<c r="F5" s="${s1Styles.F}"/>` +
            `<c r="G5" s="${s1Styles.G}"/>` +
            `<c r="H5" s="${s1Styles.H}"/>` +
            `<c r="I5" s="${s1Styles.I}"/>` +
            `<c r="J5" s="${s1Styles.J}"/>` +
            `<c r="K5" s="${s1Styles.K}" t="str"><f>${escapeXml(tplK5Formula)}</f><v></v></c>` +
            `<c r="L5" s="${s1Styles.L}"><f>${escapeXml(tplL5Formula)}</f></c>` +
            `</row>`
        );
    } else {
        for (let i = 0; i < inOutList.length; i++) {
            const item = inOutList[i];
            const r = 5 + i;
            const dir = classifyChiTietDirection(item);
            const thoiGianStr = formatDateDDMMYYYY(item.thoi_gian);
            const maVtStr = String(item.ma_vt ?? '').trim();
            const lotStr = String(item.lot ?? '').trim();
            const expStr = formatDateDDMMYYYY(item.date);
            const yeuCauStr = String(item.yeu_cau ?? '').trim();
            const mucDichStr = String(item.muc_dich ?? '').trim();

            if (dir.nhapQty !== null) totalInOutNhap += dir.nhapQty;
            if (dir.xuatQty !== null) totalInOutXuat += dir.xuatQty;

            const kFormula = shiftRowFormula(tplK5Formula, 5, r);
            const lFormula = shiftRowFormula(tplL5Formula, 5, r);
            const kCached = buildExcelFormulaKey(maVtStr, lotStr, expStr);

            s1DataRowsXml.push(
                `<row r="${r}" spans="1:12" ht="${s1RowHeight}" customHeight="1">` +
                makeStringCell(`A${r}`, s1Styles.A, thoiGianStr, sst) +
                makeStringCell(`B${r}`, s1Styles.B, dir.maNhap, sst) +
                makeStringCell(`C${r}`, s1Styles.C, dir.maXuat, sst) +
                makeStringCell(`D${r}`, s1Styles.D, maVtStr, sst) +
                makeStringCell(`E${r}`, s1Styles.E, lotStr, sst) +
                makeStringCell(`F${r}`, s1Styles.F, expStr, sst) +
                makeNumberCell(`G${r}`, s1Styles.G, dir.nhapQty) +
                makeNumberCell(`H${r}`, s1Styles.H, dir.xuatQty) +
                makeStringCell(`I${r}`, s1Styles.I, yeuCauStr, sst) +
                makeStringCell(`J${r}`, s1Styles.J, mucDichStr, sst) +
                `<c r="K${r}" s="${s1Styles.K}" t="str"><f>${escapeXml(kFormula)}</f><v>${escapeXml(kCached)}</v></c>` +
                `<c r="L${r}" s="${s1Styles.L}"><f>${escapeXml(lFormula)}</f></c>` +
                `</row>`
            );
        }
    }

    // Header Row 1 (A1 & D1) and Row 2 (G2 & H2 SUBTOTAL bounded to lastInOutRow)
    let r1 = s1HeaderRows.get(1) || '<row r="1" ht="39" customHeight="1"></row>';
    const s1A1Style = getCellStyle(r1, 'A1', '279');
    const s1D1Style = getCellStyle(r1, 'D1', '281');
    r1 = replaceCellInRowXml(r1, 'A1', makeStringCell('A1', s1A1Style, `NHẬP - XUẤT - HÀNG DEMO SAMPLE: ${mm}-${yyyy}`, sst));
    r1 = replaceCellInRowXml(r1, 'D1', makeStringCell('D1', s1D1Style, `NGÀNH HÀNG: ${nganhText}`, sst));

    let r2 = s1HeaderRows.get(2) || '<row r="2"></row>';
    const s1G2Style = getCellStyle(r2, 'G2', '70');
    const s1H2Style = getCellStyle(r2, 'H2', '70');
    r2 = replaceCellInRowXml(r2, 'G2', `<c r="G2" s="${s1G2Style}"><f>SUBTOTAL(9,G5:G${lastInOutRow})</f><v>${totalInOutNhap}</v></c>`);
    r2 = replaceCellInRowXml(r2, 'H2', `<c r="H2" s="${s1H2Style}"><f>SUBTOTAL(9,H5:H${lastInOutRow})</f><v>${totalInOutXuat}</v></c>`);

    const r3 = s1HeaderRows.get(3) || '';
    const r4 = s1HeaderRows.get(4) || '';

    s1 = s1.replace(/<dimension\b[^>]*\/>/, () => `<dimension ref="A1:L${lastInOutRow}"/>`);
    s1 = updateSheetViewFocus(s1, { firstDataRow: 5, lastDataRow: lastInOutRow, activeCol: 'A' });
    s1 = s1.replace(/<sheetData>[\s\S]*?<\/sheetData>/, () => `<sheetData>${r1}${r2}${r3}${r4}${s1DataRowsXml.join('')}</sheetData>`);
    s1 = s1.replace(/<protectedRanges\b[^>]*>[\s\S]*?<\/protectedRanges>/g, '');
    s1 = s1.replace(/<autoFilter\b[^>]*\/>|<autoFilter\b[^>]*>[\s\S]*?<\/autoFilter>/, () => `<autoFilter ref="A4:L${lastInOutRow}"/>`);
    s1 = s1.replace(/<conditionalFormatting\b[^>]*>[\s\S]*?<\/conditionalFormatting>/g, '');
    zip.file(inOut.path, s1);

    // =====================================================================
    // 2. Sheet "Sum(inventory)" (Data starts at Row 6)
    // =====================================================================
    let s2 = await zip.file(sumInv.path).async('string');
    // Clear col P col-level orange fill so rows below lastSumRow stay completely clean white
    s2 = cleanColsXml(s2, 20, { clearStyleCols: new Set([16]), fallbackStyle: '125' });
    const s2HeaderRows = extractRowsMap(s2, 6);

    const tplRow6 = s2HeaderRows.get(6) || '';
    const s2RowHeight = getRowHeight(tplRow6, '42.5');
    const s2Styles = {
        A: getCellStyle(tplRow6, 'A6', '64'),
        B: getCellStyle(tplRow6, 'B6', '59'),
        C: getCellStyle(tplRow6, 'C6', '194'),
        D: getCellStyle(tplRow6, 'D6', '64'),
        E: getCellStyle(tplRow6, 'E6', '131'),
        F: getCellStyle(tplRow6, 'F6', '64'),
        G: getCellStyle(tplRow6, 'G6', '63'),
        H: getCellStyle(tplRow6, 'H6', '63'),
        I: getCellStyle(tplRow6, 'I6', '61'),
        J: getCellStyle(tplRow6, 'J6', '61'),
        K: getCellStyle(tplRow6, 'K6', '61'),
        L: getCellStyle(tplRow6, 'L6', '61'),
        M: getCellStyle(tplRow6, 'M6', '61'),
        N: getCellStyle(tplRow6, 'N6', '61'),
        O: getCellStyle(tplRow6, 'O6', '187'),
        P: getCellStyle(tplRow6, 'P6', '238'),
        Q: getCellStyle(tplRow6, 'Q6', '61')
    };

    const tplP6Formula = getCellFormula(tplRow6, 'P6') || 'B6&D6&TEXT(E6,"dd.mm.yyyy")';
    const tplM6Formula = getCellFormula(tplRow6, 'M6') || 'J6+K6-L6';

    const inOutSheetRef = `'${inOut.name.replace(/'/g, "''")}'`;
    const sumInvSheetRef = `'${sumInv.name.replace(/'/g, "''")}'`;

    let totalTonDau = 0;
    let totalSumNhap = 0;
    let totalSumXuat = 0;
    let totalTonCuoi = 0;
    const s2DataRowsXml = [];

    if (invList.length === 0) {
        s2DataRowsXml.push(
            `<row r="6" spans="1:17" ht="${s2RowHeight}" customHeight="1">` +
            `<c r="A6" s="${s2Styles.A}"/>` +
            `<c r="B6" s="${s2Styles.B}"/>` +
            `<c r="C6" s="${s2Styles.C}"/>` +
            `<c r="D6" s="${s2Styles.D}"/>` +
            `<c r="E6" s="${s2Styles.E}"/>` +
            `<c r="F6" s="${s2Styles.F}"/>` +
            `<c r="G6" s="${s2Styles.G}"/>` +
            `<c r="H6" s="${s2Styles.H}"/>` +
            `<c r="I6" s="${s2Styles.I}"/>` +
            `<c r="J6" s="${s2Styles.J}"><v>0</v></c>` +
            `<c r="K6" s="${s2Styles.K}"><f>${escapeXml(`SUMIF(${inOutSheetRef}!$K$5:$K$${lastInOutRow},${sumInvSheetRef}!P6,${inOutSheetRef}!$G$5:$G$${lastInOutRow})`)}</f><v>0</v></c>` +
            `<c r="L6" s="${s2Styles.L}"><f>${escapeXml(`SUMIF(${inOutSheetRef}!$K$5:$K$${lastInOutRow},${sumInvSheetRef}!P6,${inOutSheetRef}!$H$5:$H$${lastInOutRow})`)}</f><v>0</v></c>` +
            `<c r="M6" s="${s2Styles.M}"><f>${escapeXml(tplM6Formula)}</f><v>0</v></c>` +
            `<c r="N6" s="${s2Styles.N}"/>` +
            `<c r="O6" s="${s2Styles.O}"/>` +
            `<c r="P6" s="${s2Styles.P}" t="str"><f>${escapeXml(tplP6Formula)}</f><v></v></c>` +
            `<c r="Q6" s="${s2Styles.Q}"/>` +
            `</row>`
        );
    } else {
        for (let i = 0; i < invList.length; i++) {
            const item = invList[i];
            const r = 6 + i;
            const tonDau = Number(item.ton_dau) || 0;
            const nhapVal = Number(item.nhap_den_ngay) || 0;
            const xuatVal = Number(item.xuat_den_ngay) || 0;
            const tonCuoi = Number(item.ton_den_ngay ?? (tonDau + nhapVal - xuatVal));

            totalTonDau += tonDau;
            totalSumNhap += nhapVal;
            totalSumXuat += xuatVal;
            totalTonCuoi += tonCuoi;

            const kFormula = `SUMIF(${inOutSheetRef}!$K$5:$K$${lastInOutRow},${sumInvSheetRef}!P${r},${inOutSheetRef}!$G$5:$G$${lastInOutRow})`;
            const lFormula = `SUMIF(${inOutSheetRef}!$K$5:$K$${lastInOutRow},${sumInvSheetRef}!P${r},${inOutSheetRef}!$H$5:$H$${lastInOutRow})`;
            const mFormula = shiftRowFormula(tplM6Formula, 6, r);
            const pFormula = shiftRowFormula(tplP6Formula, 6, r);
            const pCached = item.formula_key || buildExcelFormulaKey(item.ma_vt, item.lot, item.date);

            s2DataRowsXml.push(
                `<row r="${r}" spans="1:17" ht="${s2RowHeight}" customHeight="1">` +
                makeNumberCell(`A${r}`, s2Styles.A, i + 1) +
                makeStringCell(`B${r}`, s2Styles.B, item.ma_vt, sst) +
                makeStringCell(`C${r}`, s2Styles.C, item.ten_vt, sst) +
                makeStringCell(`D${r}`, s2Styles.D, item.lot, sst) +
                makeStringCell(`E${r}`, s2Styles.E, item.date, sst) +
                `<c r="F${r}" s="${s2Styles.F}"/>` +
                `<c r="G${r}" s="${s2Styles.G}"/>` +
                `<c r="H${r}" s="${s2Styles.H}"/>` +
                `<c r="I${r}" s="${s2Styles.I}"/>` +
                makeNumberCell(`J${r}`, s2Styles.J, tonDau) +
                `<c r="K${r}" s="${s2Styles.K}"><f>${escapeXml(kFormula)}</f><v>${nhapVal}</v></c>` +
                `<c r="L${r}" s="${s2Styles.L}"><f>${escapeXml(lFormula)}</f><v>${xuatVal}</v></c>` +
                `<c r="M${r}" s="${s2Styles.M}"><f>${escapeXml(mFormula)}</f><v>${tonCuoi}</v></c>` +
                `<c r="N${r}" s="${s2Styles.N}"/>` +
                makeStringCell(`O${r}`, s2Styles.O, item.report_status, sst) +
                `<c r="P${r}" s="${s2Styles.P}" t="str"><f>${escapeXml(pFormula)}</f><v>${escapeXml(pCached)}</v></c>` +
                makeStringCell(`Q${r}`, s2Styles.Q, item.tray, sst) +
                `</row>`
            );
        }
    }

    // Header Row 1 (A1, D1, E1), Row 2 (A2 = Admin: Phu Trach khong dau), Row 3 SUBTOTAL bounded strictly to lastSumRow
    let sr1 = s2HeaderRows.get(1) || '<row r="1" ht="30" customHeight="1"></row>';
    const s2A1Style = getCellStyle(sr1, 'A1', '212');
    const s2D1Style = getCellStyle(sr1, 'D1', '214');
    const s2E1Style = getCellStyle(sr1, 'E1', '214');
    sr1 = replaceCellInRowXml(sr1, 'A1', makeStringCell('A1', s2A1Style, `THEO DÕI TỒN KHO  - INVENTORY -${mm}/${yyyy}`, sst));
    sr1 = replaceCellInRowXml(sr1, 'D1', makeStringCell('D1', s2D1Style, `Ngành hàng: ${nganhText}`, sst));
    sr1 = replaceCellInRowXml(sr1, 'E1', `<c r="E1" s="${s2E1Style}"/>`);

    let sr2 = s2HeaderRows.get(2) || '<row r="2" ht="30" customHeight="1"></row>';
    const s2A2Style = getCellStyle(sr2, 'A2', '267');
    const fallbackPts = invList.map(r => r.phu_trach).filter(Boolean);
    const adminText = buildAdminNoAccentText((phuTrachList && phuTrachList.length) ? phuTrachList : fallbackPts);
    sr2 = replaceCellInRowXml(sr2, 'A2', makeStringCell('A2', s2A2Style, adminText, sst));
    for (const col of ['B', 'C', 'D', 'E']) {
        sr2 = replaceCellInRowXml(sr2, `${col}2`, `<c r="${col}2" s="${s2A2Style}"/>`);
    }

    // Ensure Admin cell style is left-aligned (not centered/clipped) even if an older template is uploaded
    const stylesFile = zip.file('xl/styles.xml');
    if (stylesFile && s2A2Style !== '') {
        const targetXfIdx = parseInt(s2A2Style, 10);
        if (Number.isFinite(targetXfIdx)) {
            let stylesXml = await stylesFile.async('string');
            stylesXml = stylesXml.replace(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/, (full, inner) => {
                let idx = 0;
                const updated = inner.replace(/<xf\b[^/>]*\/>|<xf\b[^>]*>[\s\S]*?<\/xf>/g, (xfTag) => {
                    const cur = idx++;
                    if (cur !== targetXfIdx) return xfTag;
                    if (/<alignment\b[^>]*\/>/.test(xfTag)) {
                        return xfTag.replace(/<alignment\b([^>]*)\/>/, (_, a) => {
                            const nextA = /\bhorizontal="[^"]*"/.test(a)
                                ? a.replace(/\bhorizontal="[^"]*"/, () => 'horizontal="left"')
                                : `${a} horizontal="left"`;
                            return `<alignment${nextA}/>`;
                        });
                    }
                    return xfTag;
                });
                return full.replace(inner, () => updated);
            });
            zip.file('xl/styles.xml', stylesXml);
        }
    }

    let sr3 = s2HeaderRows.get(3) || '<row r="3"></row>';
    const subtotalCached = { F: 0, G: 0, H: 0, I: 0, J: totalTonDau, K: totalSumNhap, L: totalSumXuat, M: totalTonCuoi };
    for (const col of ['F', 'G', 'H', 'I', 'J', 'K', 'L', 'M']) {
        const st = getCellStyle(sr3, `${col}3`, ['F', 'G', 'H', 'I'].includes(col) ? '117' : '182');
        sr3 = replaceCellInRowXml(sr3, `${col}3`, `<c r="${col}3" s="${st}"><f>SUBTOTAL(9,${col}6:${col}${lastSumRow})</f><v>${subtotalCached[col]}</v></c>`);
    }

    const sr4 = s2HeaderRows.get(4) || '';
    const sr5 = s2HeaderRows.get(5) || '';

    s2 = s2.replace(/<dimension\b[^>]*\/>/, () => `<dimension ref="A1:S${lastSumRow}"/>`);
    s2 = updateSheetViewFocus(s2, { firstDataRow: 6, lastDataRow: lastSumRow, activeCol: 'A' });
    s2 = s2.replace(/<sheetData>[\s\S]*?<\/sheetData>/, () => `<sheetData>${sr1}${sr2}${sr3}${sr4}${sr5}${s2DataRowsXml.join('')}</sheetData>`);
    s2 = s2.replace(/<mergeCell\s+ref="A2:B2"\s*\/>/, () => '<mergeCell ref="A2:E2"/>');
    s2 = s2.replace(/<mergeCell\s+ref="C2:M2"\s*\/>/, () => '<mergeCell ref="F2:M2"/>');
    s2 = s2.replace(/<protectedRanges\b[^>]*>[\s\S]*?<\/protectedRanges>/g, '');
    s2 = s2.replace(/<autoFilter\b[^>]*\/>|<autoFilter\b[^>]*>[\s\S]*?<\/autoFilter>/, () => `<autoFilter ref="A5:Q${lastSumRow}"/>`);

    // Bound Conditional Formatting sqref for O6:O... AND P6:P... strictly to lastSumRow, and drop legacy fragmented CF debris (>lastSumRow/1048576)
    s2 = s2.replace(/<conditionalFormatting\b([^>]*)sqref="([^"]*)"([^>]*)>[\s\S]*?<\/conditionalFormatting>/g, (full, pre, sqref, post) => {
        const trimmed = sqref.trim();
        if (/^O6:O\d+$/i.test(trimmed)) {
            return full.replace(/sqref="[^"]*"/, () => `sqref="O6:O${lastSumRow}"`);
        }
        if (/^P6:P\d+$/i.test(trimmed)) {
            return full.replace(/sqref="[^"]*"/, () => `sqref="P6:P${lastSumRow}"`);
        }
        if (trimmed.includes('1048576') || /\s/.test(trimmed)) {
            return '';
        }
        return full;
    });

    // Bound Data Validation sqref for O6:O... strictly to lastSumRow
    s2 = s2.replace(/<dataValidation\b([^>]*)sqref="O6:O\d+"([^>]*)>/gi, (_, pre, post) => {
        return `<dataValidation${pre}sqref="O6:O${lastSumRow}"${post}>`;
    });

    zip.file(sumInv.path, s2);

    // =====================================================================
    // 2b. Sheet "Product code" (renamed from "Product code ETH ", Row 4+ Cols B..E)
    // =====================================================================
    const PRODUCT_SHEET_NAME = 'Product code';
    let lastProdRow = 4;
    if (productCode?.path && zip.file(productCode.path)) {
        let s3 = await zip.file(productCode.path).async('string');
        const prodList = sortProductRows(productRows || []);
        lastProdRow = Math.max(4, 3 + prodList.length);

        // Ensure cols 2..5 (B, C, D, E) exist with clean widths (widen C>=18, add E=18)
        s3 = cleanColsXml(s3, 5, { minWidthByCol: { 3: 18, 5: 18 } });
        if (!/<col\b[^>]*\bmin="5"/.test(s3)) {
            s3 = s3.replace(/<\/cols>/, () => '<col min="5" max="5" width="18" style="34" customWidth="1"/></cols>');
        }

        const s3HeaderRows = extractRowsMap(s3, 4);
        const tplRow4 = s3HeaderRows.get(4) || '';
        const s3RowHeight = getRowHeight(tplRow4, '15.5');
        const s3Styles = {
            B: getCellStyle(tplRow4, 'B4', '2'),
            C: getCellStyle(tplRow4, 'C4', '42'),
            D: getCellStyle(tplRow4, 'D4', '49'),
            E: getCellStyle(tplRow4, 'E4', getCellStyle(tplRow4, 'C4', '42'))
        };

        const pr1 = s3HeaderRows.get(1) || '';
        const pr2 = s3HeaderRows.get(2) || '';
        let pr3 = s3HeaderRows.get(3) || '<row r="3" spans="2:5" ht="25" customHeight="1"></row>';
        const e3Style = getCellStyle(pr3, 'E3', getCellStyle(pr3, 'C3', '36'));
        pr3 = replaceCellInRowXml(pr3, 'E3', makeStringCell('E3', e3Style, 'FRANCHISE', sst));
        if (/\bspans="[^"]*"/.test(pr3)) {
            pr3 = pr3.replace(/\bspans="[^"]*"/, () => 'spans="2:5"');
        }

        const s3DataRowsXml = [];
        if (prodList.length === 0) {
            s3DataRowsXml.push(
                `<row r="4" spans="2:5" ht="${s3RowHeight}" customHeight="1">` +
                `<c r="B4" s="${s3Styles.B}"/>` +
                `<c r="C4" s="${s3Styles.C}"/>` +
                `<c r="D4" s="${s3Styles.D}"/>` +
                `<c r="E4" s="${s3Styles.E}"/>` +
                `</row>`
            );
        } else {
            for (let i = 0; i < prodList.length; i++) {
                const prod = prodList[i];
                const r = 4 + i;
                const maVt = String(prod?.ma_vt ?? '').trim();
                const tenVt = String(prod?.ten_vt ?? '').trim();
                const nganhVal = String(prod?.nganh ?? '').trim();
                s3DataRowsXml.push(
                    `<row r="${r}" spans="2:5" ht="${s3RowHeight}" customHeight="1">` +
                    makeNumberCell(`B${r}`, s3Styles.B, i + 1) +
                    makeStringCell(`C${r}`, s3Styles.C, maVt, sst) +
                    makeStringCell(`D${r}`, s3Styles.D, tenVt, sst) +
                    makeStringCell(`E${r}`, s3Styles.E, nganhVal, sst) +
                    `</row>`
                );
            }
        }

        s3 = s3.replace(/<dimension\b[^>]*\/>/, () => `<dimension ref="B1:E${lastProdRow}"/>`);
        s3 = updateSheetViewFocus(s3, { firstDataRow: 4, lastDataRow: lastProdRow, activeCol: 'B' });
        s3 = s3.replace(/<sheetData>[\s\S]*?<\/sheetData>/, () => `<sheetData>${pr1}${pr2}${pr3}${s3DataRowsXml.join('')}</sheetData>`);
        s3 = s3.replace(/<protectedRanges\b[^>]*>[\s\S]*?<\/protectedRanges>/g, '');
        s3 = s3.replace(/<autoFilter\b[^>]*\/>|<autoFilter\b[^>]*>[\s\S]*?<\/autoFilter>/, () => `<autoFilter ref="B3:E${lastProdRow}"/>`);
        s3 = s3.replace(/<conditionalFormatting\b[^>]*>[\s\S]*?<\/conditionalFormatting>/g, '');
        zip.file(productCode.path, s3);
    }

    // =====================================================================
    // 3. SharedStrings + Workbook definedNames + rename Product code + strip calcChain
    // =====================================================================
    zip.file('xl/sharedStrings.xml', sst.toXml());

    let wbXml = wbXmlOrig;
    const ioIdx = inOut.index;
    const siIdx = sumInv.index;
    if (productCode) {
        const oldNameEsc = escapeXml(productCode.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        wbXml = wbXml.replace(
            new RegExp(`(<sheet\\b[^>]*\\bname=")${oldNameEsc}(")`),
            (_, pre, post) => `${pre}${PRODUCT_SHEET_NAME}${post}`
        );
        const prodIdx = productCode.index;
        wbXml = wbXml.replace(
            new RegExp(`(<definedName name="_xlnm\\._FilterDatabase" localSheetId="${prodIdx}"[^>]*>)[^<]*(<\\/definedName>)`),
            (_, o, c) => `${o}'${PRODUCT_SHEET_NAME}'!$B$3:$E$${lastProdRow}${c}`
        );
        const appFile = zip.file('docProps/app.xml');
        if (appFile) {
            const appXml = (await appFile.async('string')).replace(
                new RegExp(`<vt:lpstr>${oldNameEsc}<\\/vt:lpstr>`, 'g'),
                () => `<vt:lpstr>${PRODUCT_SHEET_NAME}</vt:lpstr>`
            );
            zip.file('docProps/app.xml', appXml);
        }
    }
    wbXml = wbXml.replace(
        new RegExp(`(<definedName name="_xlnm\\._FilterDatabase" localSheetId="${ioIdx}"[^>]*>)[^<]*(<\\/definedName>)`),
        (_, o, c) => `${o}${inOutSheetRef}!$A$4:$L$${lastInOutRow}${c}`
    );
    wbXml = wbXml.replace(
        new RegExp(`(<definedName name="_xlnm\\._FilterDatabase" localSheetId="${siIdx}"[^>]*>)[^<]*(<\\/definedName>)`),
        (_, o, c) => `${o}${sumInvSheetRef}!$A$5:$Q$${lastSumRow}${c}`
    );
    wbXml = wbXml.replace(
        new RegExp(`(<definedName name="_xlnm\\.Print_Area" localSheetId="${ioIdx}"[^>]*>)[^<]*(<\\/definedName>)`),
        (_, o, c) => `${o}${inOutSheetRef}!$A$1:$J$${lastInOutRow}${c}`
    );
    wbXml = wbXml.replace(
        new RegExp(`(<definedName name="_xlnm\\.Print_Area" localSheetId="${siIdx}"[^>]*>)[^<]*(<\\/definedName>)`),
        (_, o, c) => `${o}${sumInvSheetRef}!$A$1:$Q$${lastSumRow}${c}`
    );
    if (/<calcPr\b[^>]*\/>/.test(wbXml)) {
        wbXml = wbXml.replace(/<calcPr\b([^>]*)\/>/, (m, attrs) => {
            if (/\bfullCalcOnLoad=/.test(attrs)) return m.replace(/fullCalcOnLoad="[^"]*"/, () => 'fullCalcOnLoad="1"');
            return `<calcPr${attrs} fullCalcOnLoad="1"/>`;
        });
    }
    zip.file('xl/workbook.xml', wbXml);

    zip.remove('xl/calcChain.xml');
    const ctFile = zip.file('[Content_Types].xml');
    if (ctFile) {
        const ctXml = (await ctFile.async('string'))
            .replace(/<Override\b[^>]*PartName="\/xl\/calcChain\.xml"[^>]*\/>/g, '');
        zip.file('[Content_Types].xml', ctXml);
    }
    const cleanedRels = wbRelsOrig.replace(/<Relationship\b[^>]*Target="calcChain\.xml"[^>]*\/>/g, '');
    zip.file('xl/_rels/workbook.xml.rels', cleanedRels);

    return await zip.generateAsync({
        type: 'uint8array',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 }
    });
}

// =========================================================================
// Pure Multi-File Batch Helpers (Exportable & Testable in Node)
// =========================================================================

export function groupNganhsByPhuTrach(nganhMetaList) {
    const groups = new Map();
    for (const meta of (nganhMetaList || [])) {
        const ng = String(meta?.nganh ?? '').trim();
        if (!ng) continue;
        const pts = Array.isArray(meta.phuTrach) ? meta.phuTrach.filter(Boolean) : [];
        const groupKey = pts.length > 0 ? removeVietnameseAccents(pts.join(', ')).toLowerCase() : '__khac__';
        if (!groups.has(groupKey)) {
            groups.set(groupKey, { label: pts.join(', ') || 'Khác', nganhs: [] });
        }
        groups.get(groupKey).nganhs.push(ng);
    }
    return Array.from(groups.values())
        .map(g => ({
            label: g.label,
            nganhs: normalizeNganhList(g.nganhs).sort((a, b) => a.localeCompare(b, 'vi'))
        }))
        .sort((a, b) => a.nganhs[0].localeCompare(b.nganhs[0], 'vi'));
}

export function validateBatchExportItems(items, year, month, totalAvailableCount = 0) {
    if (!Array.isArray(items) || items.length === 0) {
        return { ok: false, error: 'Vui lòng thêm ít nhất 1 file để xuất.' };
    }
    const seenNames = new Map();
    const resolved = [];
    for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const nganhs = normalizeNganhList(item?.nganhs || []);
        if (nganhs.length === 0) {
            return { ok: false, error: `File #${i + 1} chưa chọn ngành hàng nào.` };
        }
        const rawName = String(item?.filename ?? '').trim()
            || buildDefaultReportFilename(nganhs, year, month, totalAvailableCount);
        const fileName = sanitizeReportFilename(rawName);
        const lowerKey = fileName.toLowerCase();
        if (seenNames.has(lowerKey)) {
            const dupIdx = seenNames.get(lowerKey);
            return {
                ok: false,
                error: `File #${dupIdx + 1} và File #${i + 1} đang trùng tên "${fileName}". Vui lòng sửa lại tên file.`
            };
        }
        seenNames.set(lowerKey, i);
        resolved.push({ index: i, nganhs, fileName });
    }
    return { ok: true, resolved };
}

export async function buildBatchReportFiles({
    templateArrayBuffer,
    JSZipCtor,
    year,
    month,
    cutoffIso,
    todayIso,
    stockMode = 'gt0',
    allChiTietRows = [],
    allTonKhoRows = [],
    allSanPhamRows = [],
    nganhPhuTrachMap = null,
    batchItems = [],
    totalAvailableCount = 0,
    onProgress = null
}) {
    const check = validateBatchExportItems(batchItems, year, month, totalAvailableCount);
    if (!check.ok) {
        throw new Error(check.error);
    }

    const results = [];
    const total = check.resolved.length;
    for (let i = 0; i < total; i++) {
        const spec = check.resolved[i];
        const ngSet = new Set(spec.nganhs);

        if (typeof onProgress === 'function') {
            onProgress({ current: i + 1, total, fileName: spec.fileName, nganhs: spec.nganhs });
        }

        const ctForFile = sortChiTietAscending(
            allChiTietRows.filter(r => ngSet.has(String(r?.nganh ?? '').trim()))
        );
        const tkForFile = allTonKhoRows.filter(r => ngSet.has(String(r?.nganh ?? '').trim()));
        const spForFile = allSanPhamRows.filter(r => ngSet.has(String(r?.nganh ?? '').trim()));
        const invForFile = computeHistoricalInventoryRows(tkForFile, ctForFile, cutoffIso, todayIso, stockMode);

        const ptList = [];
        if (nganhPhuTrachMap instanceof Map) {
            for (const ng of spec.nganhs) {
                const pts = nganhPhuTrachMap.get(ng);
                if (Array.isArray(pts)) ptList.push(...pts);
            }
        }
        tkForFile.forEach(r => {
            if (r?.phu_trach) ptList.push(r.phu_trach);
        });

        const bytes = await buildInventoryReportBuffer({
            templateArrayBuffer,
            JSZipCtor,
            nganhs: spec.nganhs,
            phuTrachList: ptList,
            year,
            month,
            chiTietRows: ctForFile,
            inventoryRows: invForFile,
            productRows: spForFile
        });

        results.push({
            fileName: spec.fileName,
            nganhs: spec.nganhs,
            bytes,
            inOutCount: ctForFile.length,
            inventoryCount: invForFile.length,
            productCount: spForFile.length
        });
    }
    return results;
}

export async function buildBatchZipBuffer(generatedFiles, JSZipCtor) {
    const ZipLib = JSZipCtor || (typeof window !== 'undefined' ? window.JSZip : null);
    if (!ZipLib) throw new Error('Thư viện JSZip chưa sẵn sàng.');
    const zip = new ZipLib();
    for (const file of (generatedFiles || [])) {
        zip.file(file.fileName, file.bytes);
    }
    return await zip.generateAsync({
        type: 'uint8array',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 }
    });
}

// =========================================================================
// Browser Integration: Data Fetching, Storage Template, Directory Save, Modal
// =========================================================================

const BATCH_DIR_KEY = 'bctk_batch';
const BATCH_GROUPS_STORAGE_KEY = 'whb4_bctk_batch_groups';

async function fetchPaginatedRows(table, buildQueryFn) {
    const out = [];
    let from = 0;
    const step = 1000;
    while (true) {
        const { data, error } = await buildQueryFn(sb.from(table)).range(from, from + step - 1);
        if (error) throw error;
        if (!data || data.length === 0) break;
        out.push(...data);
        if (data.length < step) break;
        from += step;
    }
    return out;
}

async function fetchReportTemplateBuffer() {
    try {
        const { data: urlData } = sb.storage.from(REPORT_TEMPLATE_BUCKET).getPublicUrl(REPORT_TEMPLATE_FILENAME);
        if (urlData?.publicUrl) {
            const resp = await fetch(`${urlData.publicUrl}?t=${Date.now()}`, { cache: 'no-store' });
            if (resp.ok) {
                const buf = await resp.arrayBuffer();
                if (buf && buf.byteLength > 1000) return buf;
            }
        }
    } catch (err) {
        console.warn('Không tải được template báo cáo từ Storage, thử dùng file nội bộ:', err);
    }

    const fallbackResp = await fetch(`${REPORT_LOCAL_TEMPLATE_URL}?t=${Date.now()}`, { cache: 'no-store' });
    if (!fallbackResp.ok) {
        throw new Error('Không tìm thấy file template Báo Cáo Tồn Kho. Vui lòng tải lên trong Cài đặt → Quản lý Template.');
    }
    return await fallbackResp.arrayBuffer();
}

function openExportDirDb() {
    return new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') {
            reject(new Error('IndexedDB không khả dụng'));
            return;
        }
        const req = indexedDB.open(EXPORT_DIR_DB_NAME, 1);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(EXPORT_DIR_STORE_NAME)) {
                db.createObjectStore(EXPORT_DIR_STORE_NAME);
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function getSavedExportDirHandleByKey(key) {
    try {
        const db = await openExportDirDb();
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(EXPORT_DIR_STORE_NAME, 'readonly');
            const req = tx.objectStore(EXPORT_DIR_STORE_NAME).get(key);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => reject(req.error);
        });
    } catch (_) {
        return null;
    }
}

async function saveExportDirHandleByKey(key, handle) {
    try {
        const db = await openExportDirDb();
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(EXPORT_DIR_STORE_NAME, 'readwrite');
            tx.objectStore(EXPORT_DIR_STORE_NAME).put(handle, key);
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => reject(tx.error);
        });
    } catch (_) {
        return false;
    }
}

async function clearExportDirHandleByKey(key) {
    try {
        const db = await openExportDirDb();
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(EXPORT_DIR_STORE_NAME, 'readwrite');
            tx.objectStore(EXPORT_DIR_STORE_NAME).delete(key);
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => reject(tx.error);
        });
    } catch (_) {
        return false;
    }
}

async function getSavedReportDirHandle() {
    return await getSavedExportDirHandleByKey(EXPORT_DIR_KEY);
}

function triggerBrowserDownload(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
}

async function ensureDirReadWritePermission(dirHandle) {
    if (!dirHandle || typeof dirHandle.getFileHandle !== 'function') return false;
    let perm = 'granted';
    if (typeof dirHandle.queryPermission === 'function') {
        perm = await dirHandle.queryPermission({ mode: 'readwrite' });
    }
    if (perm !== 'granted' && typeof dirHandle.requestPermission === 'function') {
        perm = await dirHandle.requestPermission({ mode: 'readwrite' });
    }
    return perm === 'granted';
}

function buildSuffixedFilename(fileName, counter) {
    const m = String(fileName || '').match(/^(.*?)(\.[^.]+)$/);
    if (m) return `${m[1]} (${counter})${m[2]}`;
    return `${fileName} (${counter})`;
}

async function writeBlobToFileHandleWithRetry(fileHandle, blob) {
    let lastErr = null;
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            const writable = await fileHandle.createWritable();
            await writable.write(blob);
            await writable.close();
            return true;
        } catch (err) {
            lastErr = err;
            if (attempt === 0) {
                await new Promise(res => setTimeout(res, 180));
            }
        }
    }
    throw lastErr;
}

async function writeBlobToDirSafe(dirHandle, fileName, blob) {
    // 1. Try exact filename first (with retry for transient OneDrive/antivirus touch)
    try {
        const fileHandle = await dirHandle.getFileHandle(fileName, { create: true });
        await writeBlobToFileHandleWithRetry(fileHandle, blob);
        return { savedName: fileName, renamed: false, fallbackDownload: false };
    } catch (firstErr) {
        console.warn(`Không ghi đè được "${fileName}" (file có thể đang mở trong Excel hoặc bị OneDrive khóa):`, firstErr);
    }

    // 2. Auto-save with (1), (2), ... suffix in the SAME folder so batch never crashes
    for (let n = 1; n <= 10; n++) {
        const altName = buildSuffixedFilename(fileName, n);
        try {
            const altHandle = await dirHandle.getFileHandle(altName, { create: true });
            await writeBlobToFileHandleWithRetry(altHandle, blob);
            return { savedName: altName, renamed: true, fallbackDownload: false };
        } catch (_) {}
    }

    // 3. Final safety net: standard browser download so user never loses generated report
    triggerBrowserDownload(blob, fileName);
    return { savedName: fileName, renamed: false, fallbackDownload: true };
}

async function saveBlobToReportDirOrDownload(blob, fileName, prePickedFileHandle = null) {
    if (prePickedFileHandle && typeof prePickedFileHandle.createWritable === 'function') {
        try {
            await writeBlobToFileHandleWithRetry(prePickedFileHandle, blob);
            showToast(`Đã lưu báo cáo "${prePickedFileHandle.name || fileName}" thành công!`, 'success');
            return;
        } catch (err) {
            console.warn('Không ghi được vào tệp đã chọn (có thể file đang mở trong Excel), chuyển sang tải xuống:', err);
            triggerBrowserDownload(blob, fileName);
            showToast(`File cũ đang mở hoặc bị khóa — đã tự tải xuống "${fileName}"!`, 'info');
            return;
        }
    }

    try {
        const dirHandle = await getSavedReportDirHandle();
        if (await ensureDirReadWritePermission(dirHandle)) {
            const res = await writeBlobToDirSafe(dirHandle, fileName, blob);
            if (res.fallbackDownload) {
                showToast(`Thư mục đang bị khóa — đã tự tải xuống "${fileName}"!`, 'info');
            } else if (res.renamed) {
                showToast(`File cũ đang mở trong Excel — đã lưu thành "${dirHandle.name}/${res.savedName}"`, 'info');
            } else {
                showToast(`Đã lưu báo cáo vào thư mục "${dirHandle.name}/${res.savedName}"`, 'success');
            }
            return;
        }
    } catch (err) {
        console.warn('Không ghi được vào thư mục đã chọn, chuyển sang tải xuống trình duyệt:', err);
    }

    triggerBrowserDownload(blob, fileName);
    showToast(`Đã xuất báo cáo "${fileName}" thành công!`, 'success');
}

async function fetchAvailableReportNganhMeta() {
    const isAdmin = currentUser?.phan_quyen === 'Admin';
    const userNganhs = String(currentUser?.xem_data || '')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
    const allowedSet = (!isAdmin && userNganhs.length > 0) ? new Set(userNganhs) : null;

    const metaMap = new Map();
    const recordRow = (ngRaw, ptRaw) => {
        const ng = String(ngRaw || '').trim();
        if (!ng) return;
        if (allowedSet && !allowedSet.has(ng)) return;
        if (!metaMap.has(ng)) metaMap.set(ng, new Set());
        const pt = String(ptRaw || '').trim();
        if (pt) metaMap.get(ng).add(pt);
    };

    try {
        const rows = await fetchPaginatedRows('san_pham', q => q.select('nganh,phu_trach'));
        rows.forEach(r => recordRow(r.nganh, r.phu_trach));
    } catch (_) {}

    try {
        const tkRows = await fetchPaginatedRows('ton_kho_update', q => q.select('nganh,phu_trach'));
        tkRows.forEach(r => recordRow(r.nganh, r.phu_trach));
    } catch (_) {}

    if (allowedSet) {
        allowedSet.forEach(ng => {
            if (!metaMap.has(ng)) metaMap.set(ng, new Set());
        });
    }

    return Array.from(metaMap.entries())
        .map(([nganh, ptSet]) => ({ nganh, phuTrach: Array.from(ptSet) }))
        .sort((a, b) => a.nganh.localeCompare(b.nganh, 'vi'));
}

let reportModalInitialized = false;
let filenameManuallyEdited = false;
let currentStockMode = 'gt0';
let currentExportMode = 'single'; // 'single' | 'batch'
let cachedNganhMeta = [];
let batchRowsState = []; // Array<{ id, nganhs: string[], filename: string, manualName: boolean }>
let nextBatchRowId = 1;
let selectedBatchDirHandle = null;

function getActiveYearMonth() {
    const monthEl = document.getElementById('bctk-month');
    const monthVal = (monthEl?.value || '').trim();
    const [yStr, mStr] = monthVal.split('-');
    const now = new Date();
    const year = parseInt(yStr, 10) || now.getFullYear();
    const month = parseInt(mStr, 10) || (now.getMonth() + 1);
    return { year, month, monthVal };
}

function getSelectedNganhsFromModal() {
    const container = document.getElementById('bctk-nganh-list');
    if (!container) return [];
    return Array.from(container.querySelectorAll('input.bctk-nganh-cb:checked'))
        .map(cb => cb.value)
        .filter(Boolean);
}

function updateNganhSelectedCountUI() {
    const countEl = document.getElementById('bctk-nganh-count');
    if (!countEl) return;
    const selected = getSelectedNganhsFromModal();
    countEl.textContent = `${selected.length}/${cachedNganhMeta.length}`;
}

function updateStockModeButtonsUI() {
    document.querySelectorAll('.bctk-stock-mode-btn').forEach(btn => {
        const active = btn.dataset.mode === currentStockMode;
        btn.classList.toggle('bg-[#0a6ed1]', active);
        btn.classList.toggle('text-white', active);
        btn.classList.toggle('border-[#0854a0]', active);
        btn.classList.toggle('bg-white', !active);
        btn.classList.toggle('text-[#1d2d3e]', !active);
        btn.classList.toggle('border-[#89919a]', !active);
    });
}

function updateExportModeUI() {
    const singlePanel = document.getElementById('bctk-single-panel');
    const batchPanel = document.getElementById('bctk-batch-panel');
    const btnTextEl = document.getElementById('bctk-export-btn-text');

    document.querySelectorAll('.bctk-export-mode-btn').forEach(btn => {
        const active = btn.dataset.exportMode === currentExportMode;
        btn.classList.toggle('bg-[#0a6ed1]', active);
        btn.classList.toggle('text-white', active);
        btn.classList.toggle('bg-white', !active);
        btn.classList.toggle('text-[#1d2d3e]', !active);
    });

    if (singlePanel) singlePanel.classList.toggle('hidden', currentExportMode !== 'single');
    if (batchPanel) batchPanel.classList.toggle('hidden', currentExportMode !== 'batch');

    if (btnTextEl) {
        if (currentExportMode === 'batch') {
            const count = batchRowsState.length;
            const asZip = document.getElementById('bctk-batch-zip-cb')?.checked;
            btnTextEl.textContent = asZip ? `Xuất ${count} file (.ZIP)` : `Xuất ${count} file`;
        } else {
            btnTextEl.textContent = 'Xuất Excel';
        }
    }
}

function updateBatchDirStatusUI() {
    const statusEl = document.getElementById('bctk-batch-dir-status');
    const clearBtn = document.getElementById('bctk-batch-dir-clear-btn');
    const pickBtn = document.getElementById('bctk-batch-pick-dir-btn');
    const zipCb = document.getElementById('bctk-batch-zip-cb');
    if (!statusEl) return;

    const asZip = Boolean(zipCb?.checked);
    const dirSupported = typeof window.showDirectoryPicker === 'function';

    if (pickBtn) pickBtn.disabled = asZip || !dirSupported;

    if (asZip) {
        statusEl.textContent = 'Gom vào 1 file .ZIP (hỗ trợ lưu Desktop)';
        statusEl.className = 'text-xs text-[#0a6ed1] font-semibold';
        if (clearBtn) clearBtn.classList.add('hidden');
        return;
    }

    if (!dirSupported) {
        statusEl.textContent = 'Trình duyệt không hỗ trợ chọn thư mục (tự gói .ZIP)';
        statusEl.className = 'text-xs text-[#556b82] italic';
        if (clearBtn) clearBtn.classList.add('hidden');
        return;
    }

    if (selectedBatchDirHandle && selectedBatchDirHandle.name) {
        statusEl.textContent = `📁 ${selectedBatchDirHandle.name}`;
        statusEl.className = 'text-xs text-emerald-700 font-semibold';
        statusEl.title = `Lưu tất cả file vào thư mục: ${selectedBatchDirHandle.name}`;
        if (clearBtn) clearBtn.classList.remove('hidden');
    } else {
        statusEl.textContent = 'Chọn thư mục khi bấm xuất';
        statusEl.className = 'text-xs text-[#556b82] font-medium';
        statusEl.title = '';
        if (clearBtn) clearBtn.classList.add('hidden');
    }
}

function saveBatchGroupsToStorage() {
    try {
        const payload = batchRowsState
            .filter(r => r.nganhs && r.nganhs.length > 0)
            .map(r => ({ nganhs: r.nganhs }));
        if (payload.length > 0) {
            localStorage.setItem(BATCH_GROUPS_STORAGE_KEY, JSON.stringify(payload));
        }
    } catch (_) {}
}

function loadSavedBatchGroupsFromStorage(availableNames) {
    try {
        const raw = localStorage.getItem(BATCH_GROUPS_STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        const availSet = new Set(availableNames);
        return parsed
            .map(g => normalizeNganhList((g?.nganhs || []).filter(n => availSet.has(n))))
            .filter(arr => arr.length > 0);
    } catch (_) {
        return [];
    }
}

function createBatchRow(nganhs = []) {
    const { year, month } = getActiveYearMonth();
    const list = normalizeNganhList(nganhs);
    return {
        id: nextBatchRowId++,
        nganhs: list,
        filename: list.length > 0 ? buildDefaultReportFilename(list, year, month, cachedNganhMeta.length) : '',
        manualName: false
    };
}

function closeBatchNganhPopover() {
    const existing = document.getElementById('bctk-batch-nganh-popover');
    if (existing) existing.remove();
}

function refreshBatchDuplicateHighlight() {
    const { year, month } = getActiveYearMonth();
    const nameCounts = new Map();
    const resolvedNames = batchRowsState.map(row => {
        const raw = String(row.filename || '').trim()
            || (row.nganhs.length ? buildDefaultReportFilename(row.nganhs, year, month, cachedNganhMeta.length) : '');
        const key = raw ? sanitizeReportFilename(raw).toLowerCase() : '';
        if (key) nameCounts.set(key, (nameCounts.get(key) || 0) + 1);
        return key;
    });

    batchRowsState.forEach((row, idx) => {
        const input = document.querySelector(`.bctk-batch-filename-input[data-row-id="${row.id}"]`);
        if (!input) return;
        const key = resolvedNames[idx];
        const isDup = Boolean(key) && (nameCounts.get(key) || 0) > 1;
        input.classList.toggle('border-[#bb0000]', isDup);
        input.classList.toggle('bg-[#fff5f5]', isDup);
        input.classList.toggle('border-[#89919a]', !isDup);
        input.classList.toggle('bg-white', !isDup);
        input.title = isDup ? 'Tên tệp đang bị trùng với file khác trong danh sách!' : '';
    });
}

function renderBatchRows() {
    closeBatchNganhPopover();
    const container = document.getElementById('bctk-batch-rows');
    const countEl = document.getElementById('bctk-batch-count');
    if (!container) return;

    if (countEl) countEl.textContent = String(batchRowsState.length);

    if (batchRowsState.length === 0) {
        container.innerHTML = '<div class="text-center text-[#556b82] py-4 border border-dashed border-[#bfc7ce] rounded-[2px]">Chưa có file nào. Bấm "+ Thêm file" để bắt đầu.</div>';
        updateExportModeUI();
        return;
    }

    container.innerHTML = batchRowsState.map((row, idx) => {
        const chipsHtml = row.nganhs.length > 0
            ? row.nganhs.map(ng => `
                <span class="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#e8f2fc] text-[#0854a0] border border-[#b3d4f5] rounded-[2px] text-[11px] font-semibold">
                    <span>${escapeXml(ng)}</span>
                    <button type="button" class="bctk-batch-remove-chip text-[#556b82] hover:text-[#bb0000] leading-none" data-row-id="${row.id}" data-nganh="${escapeXml(ng)}" title="Bỏ ngành ${escapeXml(ng)}">&times;</button>
                </span>
            `).join('')
            : '<span class="text-[11px] text-[#bb0000] italic">Chưa chọn ngành</span>';

        return `
            <div class="bctk-batch-row p-2 bg-[#f9fafb] border border-[#bfc7ce] rounded-[2px] space-y-1.5" data-row-id="${row.id}">
                <div class="flex items-start justify-between gap-2">
                    <div class="flex items-center flex-wrap gap-1.5 flex-1 min-w-0">
                        <span class="inline-flex items-center justify-center min-w-[22px] h-5 px-1 bg-[#eff2f5] border border-[#bfc7ce] rounded-[2px] text-[11px] font-bold text-[#1d2d3e]">#${idx + 1}</span>
                        <button type="button" class="bctk-batch-pick-nganh-btn h-5 px-2 bg-white hover:bg-[#e8f2fc] text-[#0a6ed1] border border-[#89919a] hover:border-[#0a6ed1] rounded-[2px] text-[11px] font-semibold flex-shrink-0 transition-colors"
                            data-row-id="${row.id}">
                            Chọn ngành &#9662;
                        </button>
                        <div class="flex items-center flex-wrap gap-1">${chipsHtml}</div>
                    </div>
                    <button type="button" class="bctk-batch-delete-row text-[#556b82] hover:text-[#bb0000] px-1 text-sm font-bold leading-none flex-shrink-0"
                        data-row-id="${row.id}" title="Xóa file #${idx + 1}">&times;</button>
                </div>
                <div class="flex items-center">
                    <input type="text" class="bctk-batch-filename-input flex-1 h-7 px-2 bg-white border border-[#89919a] rounded-l-[2px] text-[11px] text-[#1d2d3e] font-mono focus:border-[#0a6ed1] focus:outline-none"
                        data-row-id="${row.id}"
                        value="${escapeXml(row.filename)}"
                        placeholder="Tên tệp cho file #${idx + 1}">
                    <span class="h-7 px-1.5 inline-flex items-center bg-[#eff2f5] border border-l-0 border-[#89919a] text-[11px] font-semibold text-[#556b82]">.xlsx</span>
                    <button type="button" class="bctk-batch-reset-name h-7 px-2 bg-white hover:bg-[#e8f2fc] text-[#0a6ed1] border border-l-0 border-[#89919a] rounded-r-[2px] text-[11px] font-semibold"
                        data-row-id="${row.id}" title="Đặt lại tên mặc định theo ngành và tháng">&#8634;</button>
                </div>
            </div>
        `;
    }).join('');

    refreshBatchDuplicateHighlight();
    updateExportModeUI();
}

function openBatchRowNganhPopover(rowId, anchorBtn) {
    closeBatchNganhPopover();
    const row = batchRowsState.find(r => r.id === rowId);
    if (!row || !anchorBtn) return;

    const popover = document.createElement('div');
    popover.id = 'bctk-batch-nganh-popover';
    popover.className = 'fixed z-[80] bg-white border border-[#89919a] rounded-[2px] shadow-xl p-2.5 w-[310px] text-xs sap-theme';

    const rect = anchorBtn.getBoundingClientRect();
    let top = rect.bottom + 4;
    let left = rect.left;
    if (left + 310 > window.innerWidth) left = Math.max(8, window.innerWidth - 320);
    if (top + 290 > window.innerHeight) top = Math.max(8, rect.top - 294);
    popover.style.top = `${top}px`;
    popover.style.left = `${left}px`;

    const selSet = new Set(row.nganhs);
    popover.innerHTML = `
        <div class="flex items-center justify-between pb-1.5 mb-1.5 border-b border-[#d5dce2]">
            <span class="font-bold text-[#1d2d3e]">Chọn ngành cho File</span>
            <div class="flex items-center gap-2 text-[11px]">
                <button type="button" id="bctk-pop-all" class="text-[#0a6ed1] hover:underline font-medium">Tất cả</button>
                <span class="text-[#bfc7ce]">|</span>
                <button type="button" id="bctk-pop-clear" class="text-[#556b82] hover:text-[#bb0000] font-medium">Bỏ chọn</button>
            </div>
        </div>
        <input type="text" id="bctk-pop-search"
            class="w-full h-7 px-2 mb-1.5 bg-white border border-[#89919a] rounded-[2px] text-xs focus:border-[#0a6ed1] focus:outline-none"
            placeholder="Tìm ngành hoặc phụ trách...">
        <div id="bctk-pop-items" class="max-h-48 overflow-y-auto space-y-0.5 border border-[#d5dce2] rounded-[2px] p-1 bg-[#f5f7f9]">
            ${cachedNganhMeta.map(({ nganh, phuTrach }) => {
                const ptStr = phuTrach.join(', ');
                const searchKey = removeVietnameseAccents(`${nganh} ${ptStr}`).toLowerCase();
                return `
                    <label class="bctk-pop-item flex items-center justify-between gap-2 px-1.5 py-1 hover:bg-[#e8f2fc] rounded-[2px] cursor-pointer select-none" data-search="${escapeXml(searchKey)}">
                        <span class="flex items-center gap-1.5 min-w-0">
                            <input type="checkbox" value="${escapeXml(nganh)}" class="bctk-pop-cb w-3.5 h-3.5 accent-[#0a6ed1] flex-shrink-0" ${selSet.has(nganh) ? 'checked' : ''}>
                            <span class="font-semibold text-[#1d2d3e] truncate">${escapeXml(nganh)}</span>
                        </span>
                        <span class="text-[10px] text-[#556b82] truncate max-w-[130px]">${escapeXml(ptStr)}</span>
                    </label>
                `;
            }).join('')}
        </div>
        <div class="mt-2 flex justify-end">
            <button type="button" id="bctk-pop-done" class="h-6 px-3 bg-[#0a6ed1] hover:bg-[#0854a0] text-white rounded-[2px] text-xs font-semibold">Xong</button>
        </div>
    `;

    document.body.appendChild(popover);

    const applySelection = () => {
        const chosen = Array.from(popover.querySelectorAll('.bctk-pop-cb:checked')).map(cb => cb.value);
        row.nganhs = normalizeNganhList(chosen);
        if (!row.manualName) {
            const { year, month } = getActiveYearMonth();
            row.filename = row.nganhs.length > 0
                ? buildDefaultReportFilename(row.nganhs, year, month, cachedNganhMeta.length)
                : '';
        }
        saveBatchGroupsToStorage();
    };

    const searchInput = popover.querySelector('#bctk-pop-search');
    searchInput.focus();
    searchInput.addEventListener('input', (e) => {
        const term = removeVietnameseAccents(e.target.value).toLowerCase();
        popover.querySelectorAll('.bctk-pop-item').forEach(el => {
            el.classList.toggle('hidden', Boolean(term) && !(el.dataset.search || '').includes(term));
        });
    });

    popover.querySelector('#bctk-pop-all').addEventListener('click', () => {
        popover.querySelectorAll('.bctk-pop-item:not(.hidden) .bctk-pop-cb').forEach(cb => { cb.checked = true; });
        applySelection();
    });

    popover.querySelector('#bctk-pop-clear').addEventListener('click', () => {
        popover.querySelectorAll('.bctk-pop-cb').forEach(cb => { cb.checked = false; });
        applySelection();
    });

    popover.querySelector('#bctk-pop-items').addEventListener('change', (e) => {
        if (e.target.classList.contains('bctk-pop-cb')) {
            applySelection();
        }
    });

    const finishAndClose = () => {
        document.removeEventListener('mousedown', outsideHandler);
        closeBatchNganhPopover();
        renderBatchRows();
    };

    popover.querySelector('#bctk-pop-done').addEventListener('click', finishAndClose);

    const outsideHandler = (e) => {
        if (!popover.contains(e.target) && !anchorBtn.contains(e.target)) {
            finishAndClose();
        }
    };
    setTimeout(() => document.addEventListener('mousedown', outsideHandler), 10);
}

function syncModalDefaultFilename(force = false) {
    const fileEl = document.getElementById('bctk-filename');
    const cutoffEl = document.getElementById('bctk-cutoff-preview');
    const { year, month } = getActiveYearMonth();

    const cutoffIso = getMonthEndIsoDate(year, month);
    if (cutoffEl && cutoffIso) {
        cutoffEl.textContent = formatDateDDMMYYYY(cutoffIso);
    }

    // 1. Update single-file default filename
    if (fileEl && (force || !filenameManuallyEdited)) {
        const selectedNganhs = getSelectedNganhsFromModal();
        fileEl.value = buildDefaultReportFilename(selectedNganhs, year, month, cachedNganhMeta.length);
        if (force) filenameManuallyEdited = false;
    }

    // 2. Update all non-manual batch filenames when shared month changes
    let batchChanged = false;
    batchRowsState.forEach(row => {
        if (!row.manualName && row.nganhs.length > 0) {
            row.filename = buildDefaultReportFilename(row.nganhs, year, month, cachedNganhMeta.length);
            batchChanged = true;
        }
    });
    if (batchChanged && currentExportMode === 'batch') {
        renderBatchRows();
    }
}

function renderNganhCheckboxes(preselectedList = []) {
    const container = document.getElementById('bctk-nganh-list');
    if (!container) return;
    if (cachedNganhMeta.length === 0) {
        container.innerHTML = '<div class="col-span-full text-center text-[#556b82] py-3">Không có dữ liệu ngành</div>';
        updateNganhSelectedCountUI();
        return;
    }
    const selSet = new Set(preselectedList);
    container.innerHTML = cachedNganhMeta.map(({ nganh, phuTrach }) => {
        const ptLabel = phuTrach.join(', ');
        const searchKey = removeVietnameseAccents(`${nganh} ${ptLabel}`).toLowerCase();
        return `
            <label class="bctk-nganh-item flex items-center gap-1.5 px-2 py-1 bg-white hover:bg-[#e8f2fc] border border-[#d5dce2] rounded-[2px] cursor-pointer select-none"
                data-search="${escapeXml(searchKey)}" title="${escapeXml(ptLabel ? `${nganh} — ${ptLabel}` : nganh)}">
                <input type="checkbox" value="${escapeXml(nganh)}" class="bctk-nganh-cb w-3.5 h-3.5 accent-[#0a6ed1] flex-shrink-0 cursor-pointer" ${selSet.has(nganh) ? 'checked' : ''}>
                <span class="font-semibold text-[#1d2d3e] truncate">${escapeXml(nganh)}</span>
            </label>
        `;
    }).join('');
    updateNganhSelectedCountUI();
}

function setProgressText(msg) {
    const el = document.getElementById('bctk-progress-text');
    if (el) el.textContent = msg || '';
}

async function executeBatchMonthlyInventoryExport() {
    const modal = document.getElementById('bao-cao-ton-kho-modal');
    const exportBtn = document.getElementById('bctk-export-btn');
    const zipCb = document.getElementById('bctk-batch-zip-cb');
    const { year, month, monthVal } = getActiveYearMonth();

    if (!/^\d{4}-\d{2}$/.test(monthVal)) {
        showToast('Vui lòng chọn tháng xuất hợp lệ.', 'error');
        return;
    }

    const validation = validateBatchExportItems(batchRowsState, year, month, cachedNganhMeta.length);
    if (!validation.ok) {
        showToast(validation.error, 'error');
        return;
    }

    const cutoffIso = getMonthEndIsoDate(year, month);
    const todayIso = new Date().toISOString().slice(0, 10);
    const dirSupported = typeof window.showDirectoryPicker === 'function';
    const wantZip = Boolean(zipCb?.checked) || !dirSupported;

    // Pick save destination IMMEDIATELY inside user-gesture BEFORE async Supabase fetches!
    let targetDirHandle = null;
    let targetZipFileHandle = null;
    const monthAbbr = MONTH_ABBR[(month >= 1 && month <= 12) ? (month - 1) : 0];
    const defaultZipName = `BaoCao_TonKho_${monthAbbr}${year}_${validation.resolved.length}files.zip`;

    if (wantZip) {
        if (typeof window.showSaveFilePicker === 'function') {
            try {
                targetZipFileHandle = await window.showSaveFilePicker({
                    id: 'whb4-save-bctk-zip',
                    startIn: 'desktop',
                    suggestedName: defaultZipName,
                    types: [{
                        description: 'ZIP Archive',
                        accept: { 'application/zip': ['.zip'] }
                    }]
                });
            } catch (pickErr) {
                if (pickErr && pickErr.name === 'AbortError') return;
                console.warn('Không mở được hộp thoại Save As .ZIP, chuyển sang tải xuống mặc định:', pickErr);
            }
        }
    } else {
        targetDirHandle = selectedBatchDirHandle;
        if (!targetDirHandle) {
            try {
                targetDirHandle = await window.showDirectoryPicker({
                    id: 'whb4-export-bctk-batch',
                    mode: 'readwrite'
                });
                selectedBatchDirHandle = targetDirHandle;
                await saveExportDirHandleByKey(BATCH_DIR_KEY, targetDirHandle);
                updateBatchDirStatusUI();
            } catch (pickErr) {
                if (pickErr && pickErr.name === 'AbortError') return;
                showToast('Không thể mở thư mục đã chọn (lưu ý Chrome/Edge chặn thư mục gốc Desktop — hãy chọn thư mục con trên Desktop hoặc tích "Nén 1 file .ZIP").', 'error');
                return;
            }
        } else {
            try {
                const granted = await ensureDirReadWritePermission(targetDirHandle);
                if (!granted) {
                    showToast('Cần cấp quyền ghi vào thư mục đã chọn để lưu các file.', 'error');
                    return;
                }
            } catch (permErr) {
                showToast(`Không có quyền ghi vào thư mục "${targetDirHandle.name}": ${permErr.message}`, 'error');
                return;
            }
        }
    }

    saveBatchGroupsToStorage();
    const unionNganhs = normalizeNganhList(validation.resolved.flatMap(item => item.nganhs));

    if (exportBtn) exportBtn.disabled = true;
    showLoading(true);
    setProgressText(`Đang tải dữ liệu ${unionNganhs.length} ngành...`);
    try {
        const [templateBuf, rawChiTiet, rawTonKho, rawSanPham] = await Promise.all([
            fetchReportTemplateBuffer(),
            fetchPaginatedRows('chi_tiet', q =>
                q.select('id,thoi_gian,created_at,ma_kho,ma_nx,ma_vach,ma_vt,ten_vt,lot,date,nhap,xuat,loai,yeu_cau,muc_dich,nganh,stt')
                    .in('nganh', unionNganhs)
                    .lte('thoi_gian', cutoffIso)
                    .order('thoi_gian', { ascending: true })
                    .order('created_at', { ascending: true })
                    .order('ma_kho', { ascending: true })
                    .order('stt', { ascending: true })
            ),
            fetchPaginatedRows('ton_kho_update', q =>
                q.select('ma_vach,ma_vt,ten_vt,lot,date,ton_dau,nhap,xuat,ton_cuoi,tinh_trang,nganh,tray,phu_trach')
                    .in('nganh', unionNganhs)
                    .order('ma_vach', { ascending: true })
            ),
            fetchPaginatedRows('san_pham', q =>
                q.select('ma_vt,ten_vt,nganh')
                    .in('nganh', unionNganhs)
                    .order('ma_vt', { ascending: true })
            )
        ]);

        const nganhPhuTrachMap = new Map();
        cachedNganhMeta.forEach(m => nganhPhuTrachMap.set(m.nganh, m.phuTrach || []));

        const generatedFiles = await buildBatchReportFiles({
            templateArrayBuffer: templateBuf,
            JSZipCtor: window.JSZip,
            year,
            month,
            cutoffIso,
            todayIso,
            stockMode: currentStockMode,
            allChiTietRows: rawChiTiet,
            allTonKhoRows: rawTonKho,
            allSanPhamRows: rawSanPham,
            nganhPhuTrachMap,
            batchItems: batchRowsState,
            totalAvailableCount: cachedNganhMeta.length,
            onProgress: ({ current, total, fileName }) => {
                setProgressText(`Đang tạo file ${current}/${total}: ${fileName}`);
            }
        });

        if (wantZip) {
            setProgressText(`Đang nén ${generatedFiles.length} file vào .ZIP...`);
            const zipBytes = await buildBatchZipBuffer(generatedFiles, window.JSZip);
            const zipBlob = new Blob([zipBytes], { type: 'application/zip' });
            if (targetZipFileHandle && typeof targetZipFileHandle.createWritable === 'function') {
                try {
                    await writeBlobToFileHandleWithRetry(targetZipFileHandle, zipBlob);
                    if (modal) modal.classList.add('hidden');
                    showToast(`Đã xuất ${generatedFiles.length} file vào "${targetZipFileHandle.name || defaultZipName}"!`, 'success');
                } catch (zipWriteErr) {
                    console.warn('Không ghi đè được file ZIP đã chọn, chuyển sang tải xuống:', zipWriteErr);
                    if (modal) modal.classList.add('hidden');
                    triggerBrowserDownload(zipBlob, defaultZipName);
                    showToast(`File ZIP cũ đang bị khóa — đã tự tải xuống "${defaultZipName}"!`, 'info');
                }
            } else {
                if (modal) modal.classList.add('hidden');
                triggerBrowserDownload(zipBlob, defaultZipName);
                showToast(`Đã xuất ${generatedFiles.length} file vào "${defaultZipName}"!`, 'success');
            }
        } else {
            const renamedFiles = [];
            let fallbackCount = 0;
            for (let i = 0; i < generatedFiles.length; i++) {
                const f = generatedFiles[i];
                setProgressText(`Đang lưu ${i + 1}/${generatedFiles.length}: ${f.fileName}`);
                const xlsxBlob = new Blob([f.bytes], {
                    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                });
                const res = await writeBlobToDirSafe(targetDirHandle, f.fileName, xlsxBlob);
                if (res.renamed) renamedFiles.push(res.savedName);
                if (res.fallbackDownload) fallbackCount++;
            }
            if (modal) modal.classList.add('hidden');
            if (fallbackCount > 0) {
                showToast(`Đã xuất ${generatedFiles.length} file (${fallbackCount} file chuyển sang tải xuống trình duyệt do thư mục bị khóa).`, 'info');
            } else if (renamedFiles.length > 0) {
                showToast(`Đã xuất ${generatedFiles.length} file vào "${targetDirHandle.name}" (${renamedFiles.length} file cũ đang mở trong Excel nên tự lưu tên có số thứ tự).`, 'info');
            } else {
                showToast(`Đã xuất thành công ${generatedFiles.length} file vào thư mục "${targetDirHandle.name}"!`, 'success');
            }
        }
    } catch (err) {
        console.error('Lỗi xuất hàng loạt báo cáo tồn kho:', err);
        showToast(`Lỗi xuất báo cáo: ${err.message}`, 'error');
    } finally {
        setProgressText('');
        if (exportBtn) exportBtn.disabled = false;
        showLoading(false);
    }
}

async function executeMonthlyInventoryExport() {
    if (currentExportMode === 'batch') {
        return await executeBatchMonthlyInventoryExport();
    }

    const modal = document.getElementById('bao-cao-ton-kho-modal');
    const fileEl = document.getElementById('bctk-filename');
    const exportBtn = document.getElementById('bctk-export-btn');
    const { year, month, monthVal } = getActiveYearMonth();

    const selectedNganhs = getSelectedNganhsFromModal();
    if (selectedNganhs.length === 0) {
        showToast('Vui lòng chọn ít nhất 1 ngành hàng để xuất báo cáo.', 'error');
        return;
    }
    if (!/^\d{4}-\d{2}$/.test(monthVal)) {
        showToast('Vui lòng chọn tháng xuất hợp lệ.', 'error');
        return;
    }

    const cutoffIso = getMonthEndIsoDate(year, month);
    const todayIso = new Date().toISOString().slice(0, 10);
    const rawFileName = (fileEl?.value || '').trim() || buildDefaultReportFilename(selectedNganhs, year, month, cachedNganhMeta.length);
    const finalFileName = sanitizeReportFilename(rawFileName);

    let prePickedFileHandle = null;
    if (isReportAskSaveEnabled() && typeof window.showSaveFilePicker === 'function') {
        try {
            prePickedFileHandle = await window.showSaveFilePicker({
                id: 'whb4-save-bctk',
                startIn: 'desktop',
                suggestedName: finalFileName,
                types: [{
                    description: 'Excel Workbook',
                    accept: { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'] }
                }]
            });
        } catch (pickErr) {
            if (pickErr && pickErr.name === 'AbortError') return;
            console.warn('Không mở được hộp thoại Save As, chuyển sang lưu mặc định:', pickErr);
        }
    }

    if (exportBtn) exportBtn.disabled = true;
    showLoading(true);
    try {
        const [templateBuf, rawChiTiet, rawTonKho, rawSanPham] = await Promise.all([
            fetchReportTemplateBuffer(),
            fetchPaginatedRows('chi_tiet', q =>
                q.select('id,thoi_gian,created_at,ma_kho,ma_nx,ma_vach,ma_vt,ten_vt,lot,date,nhap,xuat,loai,yeu_cau,muc_dich,nganh,stt')
                    .in('nganh', selectedNganhs)
                    .lte('thoi_gian', cutoffIso)
                    .order('thoi_gian', { ascending: true })
                    .order('created_at', { ascending: true })
                    .order('ma_kho', { ascending: true })
                    .order('stt', { ascending: true })
            ),
            fetchPaginatedRows('ton_kho_update', q =>
                q.select('ma_vach,ma_vt,ten_vt,lot,date,ton_dau,nhap,xuat,ton_cuoi,tinh_trang,nganh,tray,phu_trach')
                    .in('nganh', selectedNganhs)
                    .order('ma_vach', { ascending: true })
            ),
            fetchPaginatedRows('san_pham', q =>
                q.select('ma_vt,ten_vt,nganh')
                    .in('nganh', selectedNganhs)
                    .order('ma_vt', { ascending: true })
            )
        ]);

        const sortedChiTiet = sortChiTietAscending(rawChiTiet);
        const inventoryRows = computeHistoricalInventoryRows(rawTonKho, sortedChiTiet, cutoffIso, todayIso, currentStockMode);

        const metaPt = [];
        for (const ng of selectedNganhs) {
            const found = cachedNganhMeta.find(m => m.nganh === ng);
            if (found?.phuTrach?.length) metaPt.push(...found.phuTrach);
        }
        rawTonKho.forEach(r => {
            if (r.phu_trach) metaPt.push(r.phu_trach);
        });

        const outBytes = await buildInventoryReportBuffer({
            templateArrayBuffer: templateBuf,
            JSZipCtor: window.JSZip,
            nganhs: selectedNganhs,
            phuTrachList: metaPt,
            year,
            month,
            chiTietRows: sortedChiTiet,
            inventoryRows,
            productRows: rawSanPham
        });

        const blob = new Blob([outBytes], {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        });

        if (modal) modal.classList.add('hidden');
        await saveBlobToReportDirOrDownload(blob, finalFileName, prePickedFileHandle);
    } catch (err) {
        console.error('Lỗi xuất báo cáo tồn kho:', err);
        showToast(`Lỗi xuất báo cáo: ${err.message}`, 'error');
    } finally {
        if (exportBtn) exportBtn.disabled = false;
        showLoading(false);
    }
}

export async function openBaoCaoTonKhoModal(sourceView = 'ton-kho') {
    const modal = document.getElementById('bao-cao-ton-kho-modal');
    const listEl = document.getElementById('bctk-nganh-list');
    const searchEl = document.getElementById('bctk-nganh-search');
    const monthEl = document.getElementById('bctk-month');
    const fileEl = document.getElementById('bctk-filename');
    const batchRowsEl = document.getElementById('bctk-batch-rows');
    if (!modal || !listEl || !monthEl || !fileEl) return;

    if (!reportModalInitialized) {
        reportModalInitialized = true;

        // Export mode switch (single vs batch)
        document.querySelectorAll('.bctk-export-mode-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const nextMode = btn.dataset.exportMode || 'single';
                if (nextMode === currentExportMode) return;
                closeBatchNganhPopover();
                currentExportMode = nextMode;
                if (currentExportMode === 'batch' && batchRowsState.length === 0) {
                    const curSingle = getSelectedNganhsFromModal();
                    batchRowsState = [createBatchRow(curSingle)];
                }
                if (currentExportMode === 'batch') {
                    renderBatchRows();
                    updateBatchDirStatusUI();
                } else {
                    updateExportModeUI();
                }
            });
        });

        // Single-file ngành checkboxes
        listEl.addEventListener('change', (e) => {
            if (e.target.classList.contains('bctk-nganh-cb')) {
                updateNganhSelectedCountUI();
                syncModalDefaultFilename(false);
            }
        });

        if (searchEl) {
            searchEl.addEventListener('input', (e) => {
                const term = removeVietnameseAccents(e.target.value).toLowerCase();
                listEl.querySelectorAll('.bctk-nganh-item').forEach(el => {
                    const key = el.dataset.search || '';
                    el.classList.toggle('hidden', Boolean(term) && !key.includes(term));
                });
            });
        }

        document.getElementById('bctk-nganh-select-all')?.addEventListener('click', () => {
            listEl.querySelectorAll('.bctk-nganh-item:not(.hidden) .bctk-nganh-cb').forEach(cb => {
                cb.checked = true;
            });
            updateNganhSelectedCountUI();
            syncModalDefaultFilename(false);
        });

        document.getElementById('bctk-nganh-clear-all')?.addEventListener('click', () => {
            listEl.querySelectorAll('.bctk-nganh-cb').forEach(cb => {
                cb.checked = false;
            });
            updateNganhSelectedCountUI();
            syncModalDefaultFilename(false);
        });

        document.querySelectorAll('.bctk-stock-mode-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                currentStockMode = btn.dataset.mode || 'gt0';
                updateStockModeButtonsUI();
            });
        });

        monthEl.addEventListener('change', () => syncModalDefaultFilename(false));
        fileEl.addEventListener('input', () => {
            filenameManuallyEdited = true;
        });
        document.getElementById('bctk-filename-reset')?.addEventListener('click', () => {
            syncModalDefaultFilename(true);
            fileEl.focus();
        });

        // Batch directory & ZIP controls
        document.getElementById('bctk-batch-pick-dir-btn')?.addEventListener('click', async () => {
            if (typeof window.showDirectoryPicker !== 'function') {
                showToast('Trình duyệt hiện tại không hỗ trợ chọn thư mục lưu. Hãy tích "Nén 1 file .ZIP".', 'info');
                return;
            }
            try {
                const dirHandle = await window.showDirectoryPicker({
                    id: 'whb4-export-bctk-batch',
                    mode: 'readwrite'
                });
                selectedBatchDirHandle = dirHandle;
                await saveExportDirHandleByKey(BATCH_DIR_KEY, dirHandle);
                updateBatchDirStatusUI();
                showToast(`Đã chọn thư mục lưu chung: "${dirHandle.name}"`, 'success');
            } catch (err) {
                if (err && err.name === 'AbortError') return;
                showToast('Không thể chọn thư mục này (lưu ý: Chrome/Edge chặn thư mục gốc Desktop, hãy chọn thư mục con trên Desktop hoặc tích "Nén 1 file .ZIP").', 'error');
            }
        });

        document.getElementById('bctk-batch-dir-clear-btn')?.addEventListener('click', async () => {
            selectedBatchDirHandle = null;
            await clearExportDirHandleByKey(BATCH_DIR_KEY);
            updateBatchDirStatusUI();
        });

        document.getElementById('bctk-batch-zip-cb')?.addEventListener('change', () => {
            updateBatchDirStatusUI();
            updateExportModeUI();
        });

        // Batch toolbar actions
        document.getElementById('bctk-batch-add-btn')?.addEventListener('click', () => {
            batchRowsState.push(createBatchRow([]));
            renderBatchRows();
            if (batchRowsEl) batchRowsEl.scrollTop = batchRowsEl.scrollHeight;
        });

        document.getElementById('bctk-batch-by-pt-btn')?.addEventListener('click', () => {
            const groups = groupNganhsByPhuTrach(cachedNganhMeta);
            if (groups.length === 0) return;
            batchRowsState = groups.map(g => createBatchRow(g.nganhs));
            saveBatchGroupsToStorage();
            renderBatchRows();
        });

        document.getElementById('bctk-batch-by-nganh-btn')?.addEventListener('click', () => {
            if (cachedNganhMeta.length === 0) return;
            batchRowsState = cachedNganhMeta.map(m => createBatchRow([m.nganh]));
            saveBatchGroupsToStorage();
            renderBatchRows();
        });

        document.getElementById('bctk-batch-clear-btn')?.addEventListener('click', () => {
            batchRowsState = [createBatchRow([])];
            try { localStorage.removeItem(BATCH_GROUPS_STORAGE_KEY); } catch (_) {}
            renderBatchRows();
        });

        // Batch row delegated events
        if (batchRowsEl) {
            batchRowsEl.addEventListener('click', (e) => {
                const pickBtn = e.target.closest('.bctk-batch-pick-nganh-btn');
                if (pickBtn) {
                    openBatchRowNganhPopover(parseInt(pickBtn.dataset.rowId, 10), pickBtn);
                    return;
                }
                const rmChip = e.target.closest('.bctk-batch-remove-chip');
                if (rmChip) {
                    const rowId = parseInt(rmChip.dataset.rowId, 10);
                    const ng = rmChip.dataset.nganh;
                    const row = batchRowsState.find(r => r.id === rowId);
                    if (row) {
                        row.nganhs = row.nganhs.filter(x => x !== ng);
                        if (!row.manualName) {
                            const { year, month } = getActiveYearMonth();
                            row.filename = row.nganhs.length > 0
                                ? buildDefaultReportFilename(row.nganhs, year, month, cachedNganhMeta.length)
                                : '';
                        }
                        saveBatchGroupsToStorage();
                        renderBatchRows();
                    }
                    return;
                }
                const delBtn = e.target.closest('.bctk-batch-delete-row');
                if (delBtn) {
                    const rowId = parseInt(delBtn.dataset.rowId, 10);
                    batchRowsState = batchRowsState.filter(r => r.id !== rowId);
                    if (batchRowsState.length === 0) batchRowsState.push(createBatchRow([]));
                    saveBatchGroupsToStorage();
                    renderBatchRows();
                    return;
                }
                const resetBtn = e.target.closest('.bctk-batch-reset-name');
                if (resetBtn) {
                    const rowId = parseInt(resetBtn.dataset.rowId, 10);
                    const row = batchRowsState.find(r => r.id === rowId);
                    if (row) {
                        const { year, month } = getActiveYearMonth();
                        row.manualName = false;
                        row.filename = row.nganhs.length > 0
                            ? buildDefaultReportFilename(row.nganhs, year, month, cachedNganhMeta.length)
                            : '';
                        renderBatchRows();
                    }
                }
            });

            batchRowsEl.addEventListener('input', (e) => {
                if (e.target.classList.contains('bctk-batch-filename-input')) {
                    const rowId = parseInt(e.target.dataset.rowId, 10);
                    const row = batchRowsState.find(r => r.id === rowId);
                    if (row) {
                        row.filename = e.target.value;
                        row.manualName = true;
                        refreshBatchDuplicateHighlight();
                    }
                }
            });
        }

        const closeModal = () => {
            closeBatchNganhPopover();
            setProgressText('');
            modal.classList.add('hidden');
        };
        document.getElementById('bctk-cancel-btn')?.addEventListener('click', closeModal);
        document.getElementById('bctk-close-btn')?.addEventListener('click', closeModal);
        document.getElementById('bctk-export-btn')?.addEventListener('click', executeMonthlyInventoryExport);
    }

    closeBatchNganhPopover();
    setProgressText('');
    filenameManuallyEdited = false;
    currentStockMode = 'gt0';
    updateStockModeButtonsUI();
    if (searchEl) searchEl.value = '';

    const now = new Date();
    let defaultMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const tkDateTo = viewStates['view-ton-kho']?.dateTo;
    const ctToDate = viewStates['view-chi-tiet']?.filters?.to_date;
    if (sourceView === 'ton-kho' && tkDateTo && /^\d{4}-\d{2}/.test(tkDateTo)) {
        defaultMonthStr = tkDateTo.slice(0, 7);
    } else if (sourceView === 'chi-tiet' && ctToDate && /^\d{4}-\d{2}/.test(ctToDate)) {
        defaultMonthStr = ctToDate.slice(0, 7);
    }
    monthEl.value = defaultMonthStr;

    // Load saved batch dir handle (prefer bctk_batch, fallback to Settings bctk dir)
    if (!selectedBatchDirHandle) {
        selectedBatchDirHandle = (await getSavedExportDirHandleByKey(BATCH_DIR_KEY))
            || (await getSavedExportDirHandleByKey(EXPORT_DIR_KEY));
    }
    updateBatchDirStatusUI();

    listEl.innerHTML = '<div class="col-span-full text-center text-[#556b82] py-3">Đang tải danh sách ngành...</div>';
    modal.classList.remove('hidden');

    try {
        cachedNganhMeta = await fetchAvailableReportNganhMeta();
        const availableNames = cachedNganhMeta.map(m => m.nganh);
        const activeFilters = sourceView === 'chi-tiet'
            ? (viewStates['view-chi-tiet']?.filters?.nganh || [])
            : (viewStates['view-ton-kho']?.filters?.nganh || []);
        const validActive = activeFilters.filter(n => availableNames.includes(n));
        const preselected = validActive.length > 0
            ? validActive
            : (availableNames.includes('ESC') ? ['ESC'] : (availableNames.length > 0 ? [availableNames[0]] : []));
        renderNganhCheckboxes(preselected);

        // Hydrate batch rows from saved groups or preselected
        const savedGroups = loadSavedBatchGroupsFromStorage(availableNames);
        if (savedGroups.length > 0) {
            batchRowsState = savedGroups.map(ngs => createBatchRow(ngs));
        } else {
            batchRowsState = [createBatchRow(preselected)];
        }
        renderBatchRows();
    } catch (err) {
        console.error('Lỗi tải danh sách ngành cho báo cáo:', err);
        cachedNganhMeta = [];
        listEl.innerHTML = '<div class="col-span-full text-center text-red-600 py-3">Lỗi tải danh sách ngành</div>';
        updateNganhSelectedCountUI();
        batchRowsState = [createBatchRow([])];
        renderBatchRows();
    }

    syncModalDefaultFilename(true);
    updateExportModeUI();
}
