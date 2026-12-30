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

    let sr3 = s2HeaderRows.get(3) || '<row r="3"></row>';
    const subtotalCached = { F: 0, G: 0, H: 0, I: 0, J: totalTonDau, K: totalSumNhap, L: totalSumXuat, M: totalTonCuoi };
    for (const col of ['F', 'G', 'H', 'I', 'J', 'K', 'L', 'M']) {
        const st = getCellStyle(sr3, `${col}3`, ['F', 'G', 'H', 'I'].includes(col) ? '117' : '182');
        sr3 = replaceCellInRowXml(sr3, `${col}3`, `<c r="${col}3" s="${st}"><f>SUBTOTAL(9,${col}6:${col}${lastSumRow})</f><v>${subtotalCached[col]}</v></c>`);
    }

    const sr4 = s2HeaderRows.get(4) || '';
    const sr5 = s2HeaderRows.get(5) || '';

    s2 = s2.replace(/<dimension\b[^>]*\/>/, () => `<dimension ref="A1:S${lastSumRow}"/>`);
    s2 = s2.replace(/<sheetData>[\s\S]*?<\/sheetData>/, () => `<sheetData>${sr1}${sr2}${sr3}${sr4}${sr5}${s2DataRowsXml.join('')}</sheetData>`);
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
// Browser Integration: Data Fetching, Storage Template, Directory Save, Modal
// =========================================================================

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

async function getSavedReportDirHandle() {
    try {
        const db = await openExportDirDb();
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(EXPORT_DIR_STORE_NAME, 'readonly');
            const req = tx.objectStore(EXPORT_DIR_STORE_NAME).get(EXPORT_DIR_KEY);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => reject(req.error);
        });
    } catch (_) {
        return null;
    }
}

async function saveBlobToReportDirOrDownload(blob, fileName, prePickedFileHandle = null) {
    if (prePickedFileHandle && typeof prePickedFileHandle.createWritable === 'function') {
        try {
            const writable = await prePickedFileHandle.createWritable();
            await writable.write(blob);
            await writable.close();
            showToast(`Đã lưu báo cáo "${prePickedFileHandle.name || fileName}" thành công!`, 'success');
            return;
        } catch (err) {
            console.warn('Không ghi được vào tệp đã chọn, chuyển sang tải xuống trình duyệt:', err);
        }
    }

    try {
        const dirHandle = await getSavedReportDirHandle();
        if (dirHandle && typeof dirHandle.getFileHandle === 'function') {
            let perm = 'granted';
            if (typeof dirHandle.queryPermission === 'function') {
                perm = await dirHandle.queryPermission({ mode: 'readwrite' });
            }
            if (perm !== 'granted' && typeof dirHandle.requestPermission === 'function') {
                perm = await dirHandle.requestPermission({ mode: 'readwrite' });
            }
            if (perm === 'granted') {
                const fileHandle = await dirHandle.getFileHandle(fileName, { create: true });
                const writable = await fileHandle.createWritable();
                await writable.write(blob);
                await writable.close();
                showToast(`Đã lưu báo cáo vào thư mục "${dirHandle.name}/${fileName}"`, 'success');
                return;
            }
        }
    } catch (err) {
        console.warn('Không ghi được vào thư mục đã chọn, chuyển sang tải xuống trình duyệt:', err);
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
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
let cachedNganhMeta = [];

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

function syncModalDefaultFilename(force = false) {
    const monthEl = document.getElementById('bctk-month');
    const fileEl = document.getElementById('bctk-filename');
    const cutoffEl = document.getElementById('bctk-cutoff-preview');
    if (!monthEl || !fileEl) return;

    const selectedNganhs = getSelectedNganhsFromModal();
    const monthVal = monthEl.value || '';
    const [yStr, mStr] = monthVal.split('-');
    const year = parseInt(yStr, 10) || new Date().getFullYear();
    const month = parseInt(mStr, 10) || (new Date().getMonth() + 1);

    const cutoffIso = getMonthEndIsoDate(year, month);
    if (cutoffEl && cutoffIso) {
        cutoffEl.textContent = formatDateDDMMYYYY(cutoffIso);
    }

    if (force || !filenameManuallyEdited) {
        fileEl.value = buildDefaultReportFilename(selectedNganhs, year, month, cachedNganhMeta.length);
        if (force) filenameManuallyEdited = false;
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

async function executeMonthlyInventoryExport() {
    const modal = document.getElementById('bao-cao-ton-kho-modal');
    const monthEl = document.getElementById('bctk-month');
    const fileEl = document.getElementById('bctk-filename');
    const exportBtn = document.getElementById('bctk-export-btn');

    const selectedNganhs = getSelectedNganhsFromModal();
    const monthVal = (monthEl?.value || '').trim();
    if (selectedNganhs.length === 0) {
        showToast('Vui lòng chọn ít nhất 1 ngành hàng để xuất báo cáo.', 'error');
        return;
    }
    if (!/^\d{4}-\d{2}$/.test(monthVal)) {
        showToast('Vui lòng chọn tháng xuất hợp lệ.', 'error');
        return;
    }

    const [yStr, mStr] = monthVal.split('-');
    const year = parseInt(yStr, 10);
    const month = parseInt(mStr, 10);
    const cutoffIso = getMonthEndIsoDate(year, month);
    const todayIso = new Date().toISOString().slice(0, 10);
    const rawFileName = (fileEl?.value || '').trim() || buildDefaultReportFilename(selectedNganhs, year, month, cachedNganhMeta.length);
    const finalFileName = sanitizeReportFilename(rawFileName);

    // Nếu bật "Hỏi nơi lưu (Desktop)", mở hộp thoại Save As ngay trong user-gesture trước khi fetch dữ liệu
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

        // Collect Phu Trach from selected nganhs metadata + live ton_kho_update rows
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
    if (!modal || !listEl || !monthEl || !fileEl) return;

    if (!reportModalInitialized) {
        reportModalInitialized = true;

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
        document.getElementById('bctk-cancel-btn')?.addEventListener('click', () => modal.classList.add('hidden'));
        document.getElementById('bctk-close-btn')?.addEventListener('click', () => modal.classList.add('hidden'));
        document.getElementById('bctk-export-btn')?.addEventListener('click', executeMonthlyInventoryExport);
    }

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
    } catch (err) {
        console.error('Lỗi tải danh sách ngành cho báo cáo:', err);
        cachedNganhMeta = [];
        listEl.innerHTML = '<div class="col-span-full text-center text-red-600 py-3">Lỗi tải danh sách ngành</div>';
        updateNganhSelectedCountUI();
    }

    syncModalDefaultFilename(true);
}
