
import { sb, cache, viewStates, showLoading, showToast, showConfirm, debounce, renderPagination, sanitizeFileName, buildAttachmentStoredUrl, extractAttachmentDisplayName, buildAttachmentOpenHref, filterButtonDefaultTexts, currentUser, openAutocomplete, closeActiveAutocompletePopover, addJobToOfflineQueue, openPrintPreviewModal, formatMaNxHtml, initResizableTable, openTonKhoFilterPopover, updateFilterButtonTexts, PACKAGING_UNIT_PRESETS, getPackagingIconSvg, isDuplicatePackagingUnit, getDefaultInnerPackagingUnit } from './app.js';

function cleanDecimal(num, digits = 4) {
    const n = Number(num);
    if (!Number.isFinite(n)) return '';
    return Number(n.toFixed(digits));
}

function parseOptionalNumber(val) {
    if (val === null || val === undefined) return null;
    const s = String(val).trim();
    if (s === '') return null;
    const n = parseFloat(s);
    return Number.isFinite(n) ? n : null;
}

function parsePositiveNumber(val) {
    const n = parseOptionalNumber(val);
    return (n !== null && n > 0) ? n : null;
}

function computeBoxFromYc(yc, ea) {
    const ycNum = parseOptionalNumber(yc);
    const eaNum = parsePositiveNumber(ea);
    if (ycNum === null || ycNum < 0 || eaNum === null) return '';
    return cleanDecimal(ycNum / eaNum);
}

function computeYcFromBox(box, ea) {
    const boxNum = parseOptionalNumber(box);
    const eaNum = parsePositiveNumber(ea);
    if (boxNum === null || boxNum < 0 || eaNum === null) return '';
    return cleanDecimal(boxNum * eaNum);
}

function applyItemPackagingFromSp(item, sp) {
    if (!item) return;
    const dbEa = parsePositiveNumber(sp?.quy_cach);
    const dbDg = (sp?.dong_goi !== null && sp?.dong_goi !== undefined) ? String(sp.dong_goi).trim() : '';
    const dbEaNho = parsePositiveNumber(sp?.quy_cach_nho);
    const dbDgNho = (sp?.dong_goi_nho !== null && sp?.dong_goi_nho !== undefined) ? String(sp.dong_goi_nho).trim() : '';
    item._hadDbEa = dbEa !== null;
    item._dbEa = dbEa;
    item._dbDongGoi = dbDg;
    item._dbEaNho = dbEaNho;
    item._dbDongGoiNho = dbDgNho;
    if (!item._eaDirty) {
        item.quy_cach = dbEa !== null ? dbEa : '';
    }
    if (!item._dgDirty) {
        item.dong_goi = dbDg;
    }
    if (!item._eaNhoDirty) {
        item.quy_cach_nho = dbEaNho !== null ? dbEaNho : '';
    }
    if (!item._dgNhoDirty) {
        item.dong_goi_nho = dbDgNho;
    }
    const eaNum = parsePositiveNumber(item.quy_cach);
    const ycNum = parseOptionalNumber(item.yc_sl);
    const boxNum = parseOptionalNumber(item.box_qty);
    if (eaNum !== null) {
        if (ycNum !== null && ycNum > 0) {
            item.box_qty = computeBoxFromYc(ycNum, eaNum);
        } else if (boxNum !== null && boxNum > 0) {
            item.yc_sl = computeYcFromBox(boxNum, eaNum);
        } else if (ycNum === 0) {
            item.box_qty = 0;
        }
    }
}

function propagateEaToSameMaVtItems(sourceItem) {
    if (!sourceItem || !sourceItem.ma_vt) return;
    const key = String(sourceItem.ma_vt).trim().toUpperCase();
    const eaNum = parsePositiveNumber(sourceItem.quy_cach);
    const dgStr = String(sourceItem.dong_goi || '').trim();
    const eaNhoNum = parsePositiveNumber(sourceItem.quy_cach_nho);
    const dgNhoStr = String(sourceItem.dong_goi_nho || '').trim();
    chiTietItems.forEach(other => {
        if (!other || other === sourceItem || !other.ma_vt) return;
        if (String(other.ma_vt).trim().toUpperCase() !== key) return;
        other.quy_cach = eaNum !== null ? eaNum : '';
        other._eaDirty = true;
        if (dgStr && (!other.dong_goi || !other._dgDirty)) {
            other.dong_goi = dgStr;
        }
        if (sourceItem._eaNhoDirty) {
            other.quy_cach_nho = eaNhoNum !== null ? eaNhoNum : '';
            other._eaNhoDirty = true;
        }
        if (sourceItem._dgNhoDirty) {
            other.dong_goi_nho = dgNhoStr;
            other._dgNhoDirty = true;
        }
        const ycNum = parseOptionalNumber(other.yc_sl);
        const boxNum = parseOptionalNumber(other.box_qty);
        if (eaNum !== null) {
            if (ycNum !== null && ycNum > 0) {
                other.box_qty = computeBoxFromYc(ycNum, eaNum);
            } else if (boxNum !== null && boxNum > 0) {
                other.yc_sl = computeYcFromBox(boxNum, eaNum);
            }
        } else {
            other.box_qty = '';
        }
    });
}

async function saveUpdatedPackagingSpecsToSanPham(items, defaultNganh = '') {
    if (!Array.isArray(items) || items.length === 0) return 0;
    const pendingMap = new Map();
    items.forEach(item => {
        if (!item || !item.ma_vt) return;
        const maVt = String(item.ma_vt).trim();
        if (!maVt) return;
        const eaNum = parsePositiveNumber(item.quy_cach);
        const dgVal = String(item.dong_goi || '').trim();
        const eaNhoNum = parsePositiveNumber(item.quy_cach_nho);
        const dgNhoVal = String(item.dong_goi_nho || '').trim();
        const shouldSaveEa = eaNum !== null && (item._eaDirty || !item._hadDbEa || item._dbEa !== eaNum);
        const shouldSaveDg = Boolean(item._dgDirty && dgVal);
        const shouldSaveEaNho = (eaNhoNum !== null && item._dbEaNho !== eaNhoNum) || Boolean(item._eaNhoDirty && item._dbEaNho !== eaNhoNum);
        const shouldSaveDgNho = Boolean(item._dgNhoDirty && item._dbDongGoiNho !== dgNhoVal);
        if (!shouldSaveEa && !shouldSaveDg && !shouldSaveEaNho && !shouldSaveDgNho) return;
        const key = maVt.toUpperCase();
        pendingMap.set(key, {
            ma_vt: maVt,
            ten_vt: (item.ten_vt && item.ten_vt !== 'Không rõ') ? item.ten_vt : '',
            nganh: item.nganh || defaultNganh || '',
            phu_trach: item.phu_trach || '',
            quy_cach: eaNum,
            dong_goi: dgVal,
            dgDirty: Boolean(item._dgDirty),
            quy_cach_nho: eaNhoNum,
            dong_goi_nho: dgNhoVal,
            eaNhoDirty: Boolean(item._eaNhoDirty),
            dgNhoDirty: Boolean(item._dgNhoDirty)
        });
    });

    if (pendingMap.size === 0) return 0;
    const rawMaVts = Array.from(pendingMap.values()).map(v => v.ma_vt);
    const candidates = [...new Set([...rawMaVts, ...rawMaVts.map(v => v.toUpperCase())])];
    const existingMap = new Map();
    try {
        const { data: spRows } = await sb.from('san_pham')
            .select('ma_vt, quy_cach, dong_goi, quy_cach_nho, dong_goi_nho')
            .in('ma_vt', candidates);
        (spRows || []).forEach(r => {
            const k = String(r.ma_vt || '').trim().toUpperCase();
            if (k && !existingMap.has(k)) existingMap.set(k, r);
        });
        const missingKeys = Array.from(pendingMap.keys()).filter(k => !existingMap.has(k));
        if (missingKeys.length > 0) {
            const fbRes = await Promise.all(missingKeys.map(k =>
                sb.from('san_pham').select('ma_vt, quy_cach, dong_goi, quy_cach_nho, dong_goi_nho').ilike('ma_vt', pendingMap.get(k).ma_vt).limit(1)
            ));
            fbRes.forEach(res => {
                (res?.data || []).forEach(r => {
                    const k = String(r.ma_vt || '').trim().toUpperCase();
                    if (k && !existingMap.has(k)) existingMap.set(k, r);
                });
            });
        }
    } catch (e) {
        console.error('Lỗi kiểm tra san_pham trước khi lưu EA:', e);
        return 0;
    }

    const tasks = [];
    const newSpInserts = [];
    pendingMap.forEach((entry, key) => {
        const existing = existingMap.get(key);
        if (existing) {
            const patch = {};
            const existingEa = parsePositiveNumber(existing.quy_cach);
            const existingDg = String(existing.dong_goi || '').trim();
            const existingEaNho = parsePositiveNumber(existing.quy_cach_nho);
            const existingDgNho = String(existing.dong_goi_nho || '').trim();
            if (entry.quy_cach !== null && entry.quy_cach !== existingEa) {
                patch.quy_cach = entry.quy_cach;
            }
            if (entry.dgDirty && entry.dong_goi && entry.dong_goi !== existingDg) {
                patch.dong_goi = entry.dong_goi;
            } else if (patch.quy_cach !== undefined && !existingDg) {
                patch.dong_goi = entry.dong_goi || 'Hộp';
            }
            if ((entry.eaNhoDirty || (entry.quy_cach_nho !== null && existingEaNho === null)) && entry.quy_cach_nho !== existingEaNho) {
                patch.quy_cach_nho = entry.quy_cach_nho;
                const activeOuterDg = patch.dong_goi !== undefined ? patch.dong_goi : (existingDg || entry.dong_goi || 'Hộp');
                if (entry.quy_cach_nho !== null && !existingDgNho && !entry.dgNhoDirty) {
                    const candidateNho = entry.dong_goi_nho || getDefaultInnerPackagingUnit(activeOuterDg, entry.quy_cach_nho);
                    patch.dong_goi_nho = isDuplicatePackagingUnit(activeOuterDg, candidateNho) ? null : (candidateNho || null);
                } else if (entry.quy_cach_nho === null && !entry.dgNhoDirty) {
                    patch.dong_goi_nho = null;
                }
            }
            if (entry.dgNhoDirty && entry.dong_goi_nho !== existingDgNho) {
                const activeOuterDg = patch.dong_goi !== undefined ? patch.dong_goi : (existingDg || entry.dong_goi || '');
                if (!isDuplicatePackagingUnit(activeOuterDg, entry.dong_goi_nho)) {
                    patch.dong_goi_nho = entry.dong_goi_nho || null;
                }
            }
            if (Object.keys(patch).length > 0) {
                tasks.push(sb.from('san_pham').update(patch).eq('ma_vt', existing.ma_vt));
            }
        } else if (entry.quy_cach !== null) {
            const outerDgInsert = entry.dong_goi || 'Hộp';
            const insertObj = {
                ma_vt: entry.ma_vt,
                ten_vt: entry.ten_vt || entry.ma_vt,
                nganh: entry.nganh || '',
                phu_trach: entry.phu_trach || '',
                quy_cach: entry.quy_cach,
                dong_goi: outerDgInsert
            };
            if (entry.quy_cach_nho !== null) {
                insertObj.quy_cach_nho = entry.quy_cach_nho;
                const candDgNho = entry.dong_goi_nho || getDefaultInnerPackagingUnit(outerDgInsert, entry.quy_cach_nho);
                insertObj.dong_goi_nho = isDuplicatePackagingUnit(outerDgInsert, candDgNho) ? null : (candDgNho || null);
            }
            newSpInserts.push(insertObj);
        }
    });

    if (newSpInserts.length > 0) {
        tasks.push(sb.from('san_pham').upsert(newSpInserts, { onConflict: 'ma_vt', ignoreDuplicates: true }));
    }
    if (tasks.length === 0) return 0;
    const results = await Promise.all(tasks);
    results.forEach(r => {
        if (r && r.error) console.error('Lỗi cập nhật quy_cach/dong_goi vào san_pham:', r.error);
    });
    return tasks.length;
}

let selectedDonHangFiles = [];
let initialExistingFiles = [];
let currentExistingFiles = [];
let chiTietItems = [];
let initialChiTietItems = [];
let initialDonHangData = {};
let editingOrderCreatedAt = null;
let isChiTietGroupedView = false;
const tempOrderMergeViewMap = new Map(); // ma_kho -> boolean (nhớ tạm chế độ gộp để xem trong phiên, không lưu DB)
let chiTietSortable = null;
let activeLotPopover = null;
let saveDonHangBtn, saveAndPrintBtn;
let currentPrintChoiceMaKho = null;
export let isNhapTraMode = false;
let unreturnedMaNxCache = null;
let trayListCache = null;
let currentExportBlocks = [];

async function getTrayList() {
    if (trayListCache) return trayListCache;
    const { data } = await sb.from('ton_kho').select('tray').not('tray', 'is', null).neq('tray', '');
    const unique = [...new Set((data || []).map(r => r.tray).filter(Boolean))].sort();
    trayListCache = unique.map(t => ({ tray: t }));
    return trayListCache;
}

async function getUnreturnedMaNxList() {
    if (unreturnedMaNxCache) return unreturnedMaNxCache;
    showLoading(true);
    try {
        const { data: returnChiTietNotes } = await sb.from('chi_tiet').select('muc_dich').gt('nhap', 0);
        const { data: returnDonHangNotes } = await sb.from('don_hang').select('ghi_chu, muc_dich').ilike('ma_kho', 'IN.%');
        const allReturnStrings = [];
        (returnChiTietNotes || []).forEach(n => { if (n.muc_dich) allReturnStrings.push(n.muc_dich.toLowerCase()); });
        (returnDonHangNotes || []).forEach(n => {
            if (n.muc_dich) allReturnStrings.push(n.muc_dich.toLowerCase());
            if (n.ghi_chu) allReturnStrings.push(n.ghi_chu.toLowerCase());
        });

        const { data: displayExports } = await sb.from('chi_tiet')
            .select('ma_kho, ma_nx, muc_dich, yeu_cau, nganh, thoi_gian, created_at')
            .gt('xuat', 0)
            .eq('loai', 'Trưng Bày');

        const unreturnedItems = (displayExports || []).filter(exportItem => {
            if (!exportItem.ma_nx) return false;
            const maNxToSearch = exportItem.ma_nx.trim().toLowerCase();
            const isReturned = allReturnStrings.some(returnString => returnString.includes(maNxToSearch));
            return !isReturned;
        });

        const uniqueMap = new Map();
        unreturnedItems.forEach(item => {
            if (!uniqueMap.has(item.ma_nx)) {
                uniqueMap.set(item.ma_nx, {
                    ma_nx: item.ma_nx,
                    muc_dich: item.muc_dich,
                    yeu_cau: item.yeu_cau,
                    nganh: item.nganh,
                    ma_kho: item.ma_kho,
                    thoi_gian: item.thoi_gian,
                    created_at: item.created_at || null,
                    display_text: `${item.muc_dich || ''} - Yêu cầu: ${item.yeu_cau || ''}`
                });
            }
        });
        unreturnedMaNxCache = Array.from(uniqueMap.values());
        unreturnedMaNxCache.sort((a, b) => {
            const dDiff = new Date(b.thoi_gian || 0) - new Date(a.thoi_gian || 0);
            if (dDiff !== 0) return dDiff;
            return new Date(b.created_at || 0) - new Date(a.created_at || 0);
        });
        return unreturnedMaNxCache;
    } catch (e) {
        console.error("Error getUnreturnedMaNxList", e);
        return [];
    } finally {
        showLoading(false);
    }
}

// Helper function to safely get an element's value
const getElValue = (id, trim = false) => {
    const el = document.getElementById(id);
    if (!el) {
        console.error(`Lỗi nghiêm trọng: Không tìm thấy phần tử với ID "${id}".`);
        return `__MISSING_ELEMENT_${id}__`;
    }
    const value = el.value;
    return trim ? value.trim() : value;
};


function showPrintChoiceModal(ma_kho) {
    currentPrintChoiceMaKho = ma_kho;
    const modal = document.getElementById('print-choice-modal');
    modal.classList.remove('hidden');
}

function hidePrintChoiceModal() {
    currentPrintChoiceMaKho = null;
    const modal = document.getElementById('print-choice-modal');
    modal.classList.add('hidden');
}

/**
 * Lấy số lượng chờ nhập và chờ xuất của các mã vạch từ các đơn hàng "Đang xử lý" (Mã NX kết thúc bằng '-')
 * Loại trừ đơn hàng hiện tại đang được xử lý (currentMaKho)
 */
async function getPendingAmountsByMaVach(maVachList, currentMaKho) {
    const pendingMap = new Map(); // Key: ma_vach, Value: { nhap: 0, xuat: 0 }
    if (!maVachList || maVachList.length === 0) return pendingMap;

    // Khởi tạo map
    maVachList.forEach(mv => pendingMap.set(mv, { nhap: 0, xuat: 0 }));

    // Lấy danh sách ma_kho của các đơn hàng đang xử lý (trừ đơn hiện tại)
    let pendingOrdersQuery = sb.from('don_hang')
        .select('ma_kho')
        .like('ma_nx', '%-');

    if (currentMaKho) {
        pendingOrdersQuery = pendingOrdersQuery.neq('ma_kho', currentMaKho);
    }

    const { data: pendingOrders, error: ordersError } = await pendingOrdersQuery;
    if (ordersError || !pendingOrders || pendingOrders.length === 0) {
        return pendingMap;
    }

    const pendingMaKhoList = pendingOrders.map(o => o.ma_kho);

    // Lấy chi tiết của các đơn hàng đó
    const { data: pendingChiTiet, error: chiTietError } = await sb.from('chi_tiet')
        .select('ma_vach, nhap, xuat')
        .in('ma_kho', pendingMaKhoList)
        .in('ma_vach', maVachList);

    if (chiTietError) {
        console.error("Error fetching pending details:", chiTietError);
        return pendingMap;
    }

    (pendingChiTiet || []).forEach(item => {
        if (pendingMap.has(item.ma_vach)) {
            const current = pendingMap.get(item.ma_vach);
            current.nhap += (item.nhap || 0);
            current.xuat += (item.xuat || 0);
        }
    });

    return pendingMap;
}


const debouncedValidateMaKho = debounce(async (ma_kho) => {
    if (!saveDonHangBtn) saveDonHangBtn = document.getElementById('save-don-hang-btn');
    if (!saveAndPrintBtn) saveAndPrintBtn = document.getElementById('save-and-print-btn');
    const statusEl = document.getElementById('don-hang-modal-ma-kho-status');
    const inputEl = document.getElementById('don-hang-modal-ma-kho');
    const ma_kho_orig = document.getElementById('don-hang-edit-mode-ma-kho').value;

    if (!ma_kho) {
        statusEl.textContent = '';
        saveDonHangBtn.disabled = true;
        if (saveAndPrintBtn) saveAndPrintBtn.disabled = true;
        return;
    }

    let query = sb.from('don_hang').select('ma_kho', { count: 'exact', head: true }).eq('ma_kho', ma_kho);
    if (ma_kho_orig && ma_kho === ma_kho_orig) {
        statusEl.textContent = 'Hợp lệ';
        statusEl.className = 'text-xs mt-1 h-4 text-green-600';
        inputEl.classList.remove('text-red-600');
        inputEl.classList.add('text-green-600');
        saveDonHangBtn.disabled = false;
        if (saveAndPrintBtn) saveAndPrintBtn.disabled = false;
        return;
    }

    const { count, error } = await query;

    inputEl.classList.remove('text-red-600', 'text-green-600');
    if (error) {
        statusEl.textContent = 'Lỗi kiểm tra';
        statusEl.className = 'text-xs mt-1 h-4 text-red-600';
        saveDonHangBtn.disabled = true;
        if (saveAndPrintBtn) saveAndPrintBtn.disabled = true;
    } else if (count > 0) {
        statusEl.textContent = 'Mã Kho bị trùng';
        statusEl.className = 'text-xs mt-1 h-4 text-red-600';
        inputEl.classList.add('text-red-600');
        saveDonHangBtn.disabled = true;
        if (saveAndPrintBtn) saveAndPrintBtn.disabled = true;
    } else {
        statusEl.textContent = 'Hợp lệ';
        statusEl.className = 'text-xs mt-1 h-4 text-green-600';
        inputEl.classList.add('text-green-600');
        const isDisabled = document.getElementById('don-hang-modal-ma-nx').classList.contains('text-red-600');
        saveDonHangBtn.disabled = isDisabled;
        if (saveAndPrintBtn) saveAndPrintBtn.disabled = isDisabled;
    }
}, 500);

const debouncedValidateMaNx = debounce(async (ma_nx) => {
    if (!saveDonHangBtn) saveDonHangBtn = document.getElementById('save-don-hang-btn');
    if (!saveAndPrintBtn) saveAndPrintBtn = document.getElementById('save-and-print-btn');
    const statusEl = document.getElementById('don-hang-modal-ma-nx-status');
    const inputEl = document.getElementById('don-hang-modal-ma-nx');
    const ma_kho_orig = document.getElementById('don-hang-edit-mode-ma-kho').value;

    if (!ma_nx) {
        statusEl.textContent = '';
        inputEl.classList.remove('text-red-600', 'text-yellow-600', 'text-green-600');
        inputEl.dataset.suggestion = '';
        saveDonHangBtn.disabled = true;
        if (saveAndPrintBtn) saveAndPrintBtn.disabled = true;
        return;
    }

    inputEl.classList.remove('text-red-600', 'text-yellow-600', 'text-green-600');

    // Fetch suggestion for the current input structure
    const suggestion = await fetchNextMaNxSuggestion(ma_nx);
    inputEl.dataset.suggestion = suggestion || '';

    if (ma_nx.endsWith('-')) {
        statusEl.textContent = `Đang xử lý ${suggestion ? `- Gợi ý: ${suggestion}` : ''}`;
        statusEl.className = 'text-xs mt-1 h-4 text-orange-600 font-medium';
        inputEl.classList.add('text-yellow-600');
        const isDisabled = document.getElementById('don-hang-modal-ma-kho').classList.contains('text-red-600');
        saveDonHangBtn.disabled = isDisabled;
        if (saveAndPrintBtn) saveAndPrintBtn.disabled = isDisabled;
        return;
    }

    // Nếu không kết thúc bằng '-', tức là đã xử lý xong số thứ tự -> Kiểm tra tính duy nhất
    let query = sb.from('don_hang').select('ma_nx', { count: 'exact', head: true }).eq('ma_nx', ma_nx);
    if (ma_kho_orig) {
        query = query.neq('ma_kho', ma_kho_orig);
    }
    const { count, error } = await query;

    if (error) {
        statusEl.textContent = 'Lỗi kiểm tra';
        statusEl.className = 'text-xs mt-1 h-4 text-red-600';
        saveDonHangBtn.disabled = true;
        if (saveAndPrintBtn) saveAndPrintBtn.disabled = true;
    } else if (count > 0) {
        statusEl.textContent = 'Mã NX bị trùng';
        statusEl.className = 'text-xs mt-1 h-4 text-red-600';
        inputEl.classList.add('text-red-600');
        saveDonHangBtn.disabled = true;
        if (saveAndPrintBtn) saveAndPrintBtn.disabled = true;
    } else {
        // YÊU CẦU: Đã xử lý thì không hiện dòng gợi ý nữa
        statusEl.textContent = 'Đã xử lý';
        statusEl.className = 'text-xs mt-1 h-4 text-green-600';
        inputEl.classList.add('text-green-600');
        const isDisabled = document.getElementById('don-hang-modal-ma-kho').classList.contains('text-red-600');
        saveDonHangBtn.disabled = isDisabled;
        if (saveAndPrintBtn) saveAndPrintBtn.disabled = isDisabled;
    }
}, 500);


function formatDateToDDMMYYYY(dateString) {
    if (!dateString) return '';
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return '';

    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();

    return `${day}/${month}/${year}`;
}

function formatDateTimeTooltip(dateString, createdAtString) {
    const datePart = formatDateToDDMMYYYY(dateString);
    if (!createdAtString) return datePart;
    const ts = new Date(createdAtString);
    if (isNaN(ts.getTime())) return datePart;
    const hh = String(ts.getHours()).padStart(2, '0');
    const mi = String(ts.getMinutes()).padStart(2, '0');
    const ss = String(ts.getSeconds()).padStart(2, '0');
    return datePart ? `${datePart} ${hh}:${mi}:${ss}` : `${hh}:${mi}:${ss}`;
}

function parseFileArray(fileData) {
    if (Array.isArray(fileData)) return fileData;
    if (typeof fileData === 'string' && fileData.startsWith('[') && fileData.endsWith(']')) {
        try {
            const parsed = JSON.parse(fileData);
            return Array.isArray(parsed) ? parsed : [];
        } catch (e) {
            console.error("Failed to parse file data string:", fileData, e);
            return [];
        }
    }
    return [];
}

function getTinhTrangClass(tinh_trang) {
    if (!tinh_trang) return 'text-slate-400 font-normal';
    const tt = String(tinh_trang).trim();
    if (tt === 'Hết hạn sử dụng' || tt.toLowerCase().includes('hết hạn')) return 'text-red-600 font-bold';
    if (tt.includes('1-30')) return 'text-rose-600 font-bold';
    if (tt.includes('31-60')) return 'text-orange-600 font-bold';
    if (tt.includes('61-90')) return 'text-amber-600 font-semibold';
    if (tt.includes('91-120')) return 'text-amber-500 font-semibold';
    if (tt.includes('121-150')) return 'text-yellow-600 font-semibold';
    if (tt.includes('151-180')) return 'text-yellow-500 font-semibold';
    if (tt.includes('Trên 180') || tt.includes('Còn sử dụng')) return 'text-emerald-600 font-semibold';
    if (tt.includes('Cận date')) return 'text-rose-500 font-bold';
    if (tt === 'Không có date' || tt.toLowerCase().includes('không')) return 'text-slate-400 font-normal';
    if (tt === 'Hàng hư') return 'text-purple-600 font-semibold';
    return 'text-slate-700 font-medium';
}

function closeActiveLotPopover() {
    if (activeLotPopover) {
        activeLotPopover.element.remove();
        document.removeEventListener('click', activeLotPopover.closeHandler);
        activeLotPopover = null;
    }
}


export const DON_HANG_COLUMNS = [
    { key: 'ma_kho', label: 'Mã Kho', default: true },
    { key: 'thoi_gian', label: 'Thời Gian', default: true },
    { key: 'ma_nx', label: 'Mã NX', default: true },
    { key: 'yeu_cau', label: 'Yêu Cầu', default: true },
    { key: 'nganh', label: 'Ngành', default: true },
    { key: 'muc_dich', label: 'Mục Đích', default: true },
    { key: 'ghi_chu', label: 'Ghi Chú', default: true },
    { key: 'file', label: 'File', default: true }
];

export function getDonHangColumnOrder() {
    const userKey = currentUser?.gmail || currentUser?.ho_ten || 'default';
    try {
        const stored = localStorage.getItem('donHangColOrder_' + userKey);
        if (stored) {
            const parsed = JSON.parse(stored);
            if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
    } catch (e) {
        console.error("Error reading DonHang col order:", e);
    }
    return null;
}

export function saveDonHangColumnOrder(colOrder) {
    const userKey = currentUser?.gmail || currentUser?.ho_ten || 'default';
    try {
        localStorage.setItem('donHangColOrder_' + userKey, JSON.stringify(colOrder));
    } catch (e) {
        console.error("Error saving DonHang col order:", e);
    }
}

export function reorderDonHangTableBodyCells(table, colOrder) {
    if (!table || !colOrder || colOrder.length === 0) return;
    const tbody = table.querySelector('tbody');
    if (!tbody) return;

    tbody.querySelectorAll('tr').forEach(tr => {
        const cellsMap = {};
        tr.querySelectorAll('td').forEach(td => {
            if (td.dataset.col) {
                cellsMap[td.dataset.col] = td;
            }
        });

        // Cố định cột select ở đầu
        if (cellsMap['select']) {
            tr.appendChild(cellsMap['select']);
        }

        colOrder.forEach(colKey => {
            if (colKey !== 'select' && colKey !== 'file' && cellsMap[colKey]) {
                tr.appendChild(cellsMap[colKey]);
            }
        });

        // Cố định cột file ở cuối bên phải
        if (cellsMap['file']) {
            tr.appendChild(cellsMap['file']);
        }
    });
}

export function applyDonHangColumnOrder(table) {
    if (!table) table = document.getElementById('don-hang-table') || document.querySelector('#view-don-hang table');
    if (!table) return;

    const colOrder = getDonHangColumnOrder();
    if (!colOrder) return;

    const theadTr = table.querySelector('thead tr');
    if (theadTr) {
        const thsMap = {};
        theadTr.querySelectorAll('th').forEach(th => {
            if (th.dataset.col) thsMap[th.dataset.col] = th;
        });

        // Cố định cột select ở đầu
        if (thsMap['select']) {
            theadTr.appendChild(thsMap['select']);
        }

        colOrder.forEach(colKey => {
            if (colKey !== 'select' && colKey !== 'file' && thsMap[colKey]) {
                theadTr.appendChild(thsMap[colKey]);
            }
        });

        // Cố định cột file ở cuối bên phải
        if (thsMap['file']) {
            theadTr.appendChild(thsMap['file']);
        }
    }

    reorderDonHangTableBodyCells(table, colOrder);
}

export function initSortableDonHangColumns(table) {
    if (!table || typeof Sortable === 'undefined') return;
    const theadTr = table.querySelector('thead tr');
    if (!theadTr) return;

    if (theadTr._sortableInstance) {
        theadTr._sortableInstance.destroy();
    }

    theadTr._sortableInstance = Sortable.create(theadTr, {
        animation: 200,
        draggable: 'th:not(.no-drag)',
        filter: '.col-resizer, .filter-btn, .sort-btn, input, .no-drag, [data-col="select"], [data-col="file"]',
        preventOnFilter: false,
        ghostClass: 'sortable-ghost',
        chosenClass: 'sortable-chosen',
        dragClass: 'sortable-drag',
        onEnd: function () {
            const colOrder = Array.from(theadTr.querySelectorAll('th')).map(th => th.dataset.col).filter(Boolean);
            saveDonHangColumnOrder(colOrder);
            reorderDonHangTableBodyCells(table, colOrder);
            showToast('Đã lưu thứ tự cột Đơn Hàng', 'success');
        }
    });
}

export function getDonHangColumnVisibility() {
    try {
        const stored = localStorage.getItem('donHangColumnVisibility');
        if (stored) {
            const parsed = JSON.parse(stored);
            const visibility = {};
            DON_HANG_COLUMNS.forEach(col => {
                visibility[col.key] = parsed[col.key] !== undefined ? parsed[col.key] : col.default;
            });
            return visibility;
        }
    } catch (e) {
        console.error("Error reading DonHang column visibility:", e);
    }
    const defaultVis = {};
    DON_HANG_COLUMNS.forEach(col => {
        defaultVis[col.key] = col.default;
    });
    return defaultVis;
}

export function saveDonHangColumnVisibility(visibility) {
    try {
        localStorage.setItem('donHangColumnVisibility', JSON.stringify(visibility));
    } catch (e) {
        console.error("Error saving DonHang column visibility:", e);
    }
}

export function applyDonHangColumnState() {
    const table = document.getElementById('don-hang-table') || document.querySelector('#view-don-hang table');
    if (!table) return;

    const visibility = getDonHangColumnVisibility();

    DON_HANG_COLUMNS.forEach(col => {
        const isVisible = visibility[col.key] !== false;
        const thElements = table.querySelectorAll(`th[data-col="${col.key}"]`);
        const tdElements = table.querySelectorAll(`td[data-col="${col.key}"]`);

        thElements.forEach(el => el.classList.toggle('hidden', !isVisible));
        tdElements.forEach(el => el.classList.toggle('hidden', !isVisible));
    });
}

export function updateDonHangSortButtonUI() {
    const state = viewStates['view-don-hang'];
    if (!state) return;
    const currentSort = state.sortBy;
    const isAsc = state.sortAsc;

    const table = document.getElementById('don-hang-table') || document.querySelector('#view-don-hang table');
    if (!table) return;

    table.querySelectorAll('.sort-btn').forEach(btn => {
        const sortKey = btn.dataset.sortKey;
        if (sortKey === currentSort && (isAsc === true || isAsc === false)) {
            if (isAsc === true) {
                btn.classList.add('sort-asc');
                btn.classList.remove('sort-desc');
            } else {
                btn.classList.add('sort-desc');
                btn.classList.remove('sort-asc');
            }
        } else {
            btn.classList.remove('sort-asc', 'sort-desc');
        }
    });
}

export function initDonHangColumnsModal() {
    const modal = document.getElementById('don-hang-columns-modal');
    const openBtn = document.getElementById('don-hang-btn-columns');
    const closeBtn = document.getElementById('don-hang-columns-modal-close');
    const cancelBtn = document.getElementById('don-hang-columns-cancel-btn');
    const applyBtn = document.getElementById('don-hang-columns-apply-btn');
    const selectAllBtn = document.getElementById('don-hang-columns-select-all');
    const resetDefaultBtn = document.getElementById('don-hang-columns-reset-default');
    const listContainer = document.getElementById('don-hang-columns-checkbox-list');

    if (!modal || !openBtn) return;

    const renderCheckboxes = (visibility) => {
        if (!listContainer) return;
        listContainer.innerHTML = DON_HANG_COLUMNS.map(col => `
            <label class="flex items-center gap-2 p-2 rounded hover:bg-gray-100 cursor-pointer border border-transparent hover:border-gray-200 transition-all select-none">
                <input type="checkbox" data-col-key="${col.key}" ${visibility[col.key] !== false ? 'checked' : ''} class="w-4 h-4 text-indigo-600 rounded border-gray-300 focus:ring-indigo-500 cursor-pointer">
                <span class="font-medium text-gray-800">${col.label}</span>
            </label>
        `).join('');
    };

    openBtn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const currentVis = getDonHangColumnVisibility();
        renderCheckboxes(currentVis);
        modal.classList.remove('hidden');
    };

    const closeModal = () => modal.classList.add('hidden');
    if (closeBtn) closeBtn.onclick = closeModal;
    if (cancelBtn) cancelBtn.onclick = closeModal;

    if (selectAllBtn) {
        selectAllBtn.onclick = (e) => {
            e.preventDefault();
            listContainer.querySelectorAll('input[type="checkbox"]').forEach(cb => cb.checked = true);
        };
    }

    if (resetDefaultBtn) {
        resetDefaultBtn.onclick = (e) => {
            e.preventDefault();
            const defaults = {};
            DON_HANG_COLUMNS.forEach(c => defaults[c.key] = c.default);
            renderCheckboxes(defaults);
        };
    }

    if (applyBtn) {
        applyBtn.onclick = (e) => {
            e.preventDefault();
            const newVis = {};
            listContainer.querySelectorAll('input[type="checkbox"]').forEach(cb => {
                newVis[cb.dataset.colKey] = cb.checked;
            });
            saveDonHangColumnVisibility(newVis);
            applyDonHangColumnState();
            closeModal();
            showToast('Đã lưu cấu hình cột hiển thị!', 'success');
        };
    }
}

function buildDonHangQuery() {
    const state = viewStates['view-don-hang'];
    let query = sb.from('don_hang').select('*', { count: 'exact' });

    if (currentUser?.phan_quyen === 'View') {
        query = query.eq('yeu_cau', currentUser.ho_ten);
    }

    if (state.filters.from_date) query = query.gte('thoi_gian', state.filters.from_date);
    if (state.filters.to_date) query = query.lte('thoi_gian', state.filters.to_date + 'T23:59:59');

    if (state.filters.loai?.length === 1) {
        const loaiPrefix = state.filters.loai[0] === 'Nhập' ? 'IN.%' : 'OUT.%';
        query = query.ilike('ma_kho', loaiPrefix);
    }

    const trangThaiFilter = state.filters.trang_thai_xu_ly || [];
    if (trangThaiFilter.length === 1) {
        if (trangThaiFilter[0] === 'Đang xử lý') {
            query = query.like('ma_nx', '%-');
        } else if (trangThaiFilter[0] === 'Đã xử lý') {
            query = query.not('ma_nx', 'like', '%-').not('ma_nx', 'is', null);
        }
    }
    if (state.filters.ma_kho?.length > 0) query = query.in('ma_kho', state.filters.ma_kho);
    if (state.filters.thoi_gian?.length > 0) query = query.in('thoi_gian', state.filters.thoi_gian);
    if (state.filters.ma_nx?.length > 0) query = query.in('ma_nx', state.filters.ma_nx);
    if (state.filters.yeu_cau?.length > 0) query = query.in('yeu_cau', state.filters.yeu_cau);
    if (state.filters.nganh?.length > 0) query = query.in('nganh', state.filters.nganh);
    if (state.filters.muc_dich?.length > 0) query = query.in('muc_dich', state.filters.muc_dich);
    if (state.filters.ghi_chu?.length > 0) query = query.in('ghi_chu', state.filters.ghi_chu);

    if (state.searchTerm) {
        const st = `%${state.searchTerm}%`;
        query = query.or(`ma_kho.ilike.${st},ma_nx.ilike.${st},yeu_cau.ilike.${st},nganh.ilike.${st},muc_dich.ilike.${st},ghi_chu.ilike.${st}`);
    }

    return query;
}

export async function fetchDonHang(page = viewStates['view-don-hang'].currentPage, showLoader = true) {
    if (showLoader) showLoading(true);
    try {
        viewStates['view-don-hang'].currentPage = page;
        const state = viewStates['view-don-hang'];
        state.selected.clear();
        updateDonHangActionButtonsState();
        updateDonHangSelectionInfo();

        const { itemsPerPage } = state;
        const from = (page - 1) * itemsPerPage;
        const to = from + itemsPerPage - 1;

        const queryBuilder = buildDonHangQuery();
        if (!queryBuilder || typeof queryBuilder.order !== 'function') {
            console.error('Lỗi truy vấn đơn hàng. Đối tượng trả về không hợp lệ.', queryBuilder);
            showToast('Lỗi nghiêm trọng khi tạo truy vấn đơn hàng.', 'error');
            throw new Error('Invalid query builder');
        }

        const sortBy = state.sortBy || 'thoi_gian';
        const sortAsc = state.sortAsc !== undefined ? state.sortAsc : false;
        let orderedQuery = queryBuilder.order(sortBy, { ascending: sortAsc, nullsFirst: false });
        if (sortBy === 'thoi_gian') {
            orderedQuery = orderedQuery
                .order('created_at', { ascending: sortAsc, nullsFirst: false })
                .order('ma_kho', { ascending: sortAsc });
        } else {
            orderedQuery = orderedQuery
                .order('thoi_gian', { ascending: false, nullsFirst: false })
                .order('created_at', { ascending: false, nullsFirst: false });
        }
        const { data, error, count } = await orderedQuery.range(from, to);

        if (error) {
            console.error(error);
            showToast("Lỗi khi tải dữ liệu đơn hàng.", 'error');
        } else {
            state.totalFilteredCount = count;
            cache.donHangList = data;

            renderDonHangTable(data);
            renderPagination('don-hang', count, from, to);
            updateDonHangSelectionInfo();
            updateFilterButtonTexts('don-hang');
        }
    } catch (err) {
        console.error("Fetch Don Hang failed:", err);
    } finally {
        if (showLoader) showLoading(false);
    }
}

function renderDonHangTable(data) {
    const tableBody = document.getElementById('don-hang-table-body');
    if (!tableBody) return;
    const table = document.getElementById('don-hang-table') || document.querySelector('#view-don-hang table');

    if (data && data.length > 0) {
        tableBody.innerHTML = data.map(dh => {
            const isSelected = viewStates['view-don-hang'].selected.has(dh.ma_kho);
            const thoi_gian = formatDateToDDMMYYYY(dh.thoi_gian);
            const filesAsArray = parseFileArray(dh.file);
            const fileCount = filesAsArray.length;

            const fileIcon = fileCount > 0 ?
                `<div class="relative cursor-pointer w-8 h-8 mx-auto flex items-center justify-center">
                    <svg class="w-7 h-7 text-yellow-500 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20"><path d="M2 6a2 2 0 012-2h5l2 2h5a2 2 0 012 2v6a2 2 0 01-2 2H4a2 2 0 01-2-2V6z"></path></svg>
                    <span class="absolute -top-1 -right-1 bg-red-600 text-white text-[10px] font-bold rounded-full h-4 min-w-[16px] px-1 flex items-center justify-center leading-none shadow-sm">${fileCount}</span>
                 </div>` : '';

            let maKhoIcon = '';
            if (dh.ma_kho.includes('OUT')) {
                maKhoIcon = `<svg class="w-4 h-4 inline-block ml-1 text-red-600 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 10l7-7m0 0l7 7m-7-7v18"></path></svg>`;
            } else if (dh.ma_kho.includes('IN')) {
                maKhoIcon = `<svg class="w-4 h-4 inline-block ml-1 text-green-600 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 14l-7 7m0 0l-7-7m7 7V3"></path></svg>`;
            }
            const maKhoHtml = `<div class="flex items-center justify-center">
                <span class="text-blue-600 hover:underline font-semibold">${dh.ma_kho}</span>
                ${maKhoIcon}
            </div>`;

            return `
                <tr data-id="${dh.ma_kho}" class="hover:bg-gray-50 ${isSelected ? 'bg-blue-100' : ''}">
                    <td class="px-1 py-2 border border-gray-300 text-center select-none" data-col="select"><input type="checkbox" class="don-hang-select-row cursor-pointer" data-id="${dh.ma_kho}" ${isSelected ? 'checked' : ''}></td>
                    <td class="px-2 py-2 text-sm font-medium border border-gray-300 text-center cursor-pointer ma-kho-cell" data-col="ma_kho">${maKhoHtml}</td>
                    <td class="px-2 py-2 text-sm text-gray-600 border border-gray-300 text-center whitespace-nowrap" data-col="thoi_gian" title="${formatDateTimeTooltip(dh.thoi_gian, dh.created_at)}">${thoi_gian}</td>
                    <td class="px-2 py-2 text-sm border border-gray-300 text-center right-click-edit-cell" data-col="ma_nx" data-field="ma_nx">
                        <div class="cell-content cursor-help font-bold" title="Chuột phải để sửa">${formatMaNxHtml(dh.ma_nx)}</div>
                    </td>
                    <td class="px-2 py-2 text-sm text-gray-600 border border-gray-300 text-center" data-col="yeu_cau">${dh.yeu_cau || ''}</td>
                    <td class="px-2 py-2 text-sm text-gray-600 border border-gray-300 text-center" data-col="nganh">${dh.nganh || ''}</td>
                    <td class="px-2 py-2 text-sm text-gray-600 border border-gray-300 text-left" data-col="muc_dich" title="${(dh.muc_dich || '').replace(/"/g, '&quot;')}">
                        <div class="muc-dich-content line-clamp-2">${dh.muc_dich || ''}</div>
                    </td>
                    <td class="px-2 py-2 text-sm text-gray-600 border border-gray-300 text-left right-click-edit-cell" data-col="ghi_chu" data-field="ghi_chu" title="${(dh.ghi_chu || '').replace(/"/g, '&quot;')}">
                        <div class="note-container flex flex-col justify-center">
                            <div class="cell-content cursor-help" title="Chuột phải để sửa">${dh.ghi_chu || ''}</div>
                            <div class="note-footer flex items-center gap-2 mt-0.5">
                                ${calculateTotalKien(dh.ghi_chu) > 0 ? `<span class="font-black text-black text-xs">Tổng : ${calculateTotalKien(dh.ghi_chu)} Kiện</span>` : ''}
                                ${dh.ghi_chu ? `
                                    <button type="button" class="toggle-note-btn text-blue-600 font-bold hover:underline text-xs" onclick="event.stopPropagation(); window.toggleNote(this)">Xem thêm</button>
                                ` : ''}
                            </div>
                        </div>
                    </td>
                    <td class="px-2 py-2 border border-gray-300 text-center file-cell relative group dropzone-cell outline-none focus:ring-2 focus:ring-blue-300" data-col="file" tabindex="0">
                        <div class="inline-file-upload-overlay absolute inset-0 bg-blue-500 bg-opacity-5 hidden group-hover:flex items-center justify-center pointer-events-none">
                            <svg class="w-4 h-4 text-blue-500 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"></path></svg>
                        </div>
                        ${fileIcon}
                    </td>
                </tr>
            `;
        }).join('');

        if (table) {
            applyDonHangColumnOrder(table);
            applyDonHangColumnState();
            updateDonHangSortButtonUI();
            initResizableTable(table, 'don_hang_col_widths');
        }

        checkNotesOverflow();
        setTimeout(checkNotesOverflow, 100);
    } else {
        tableBody.innerHTML = '<tr><td colspan="9" class="text-center py-4 text-gray-500">Không có dữ liệu đơn hàng</td></tr>';
    }
}

function checkNotesOverflow() {
    const tableBody = document.getElementById('don-hang-table-body');
    if (!tableBody) return;
    const containers = tableBody.querySelectorAll('.note-container');
    containers.forEach(container => {
        const content = container.querySelector('.cell-content');
        const btn = container.querySelector('.toggle-note-btn');
        if (!btn || !content) return;

        if (container.classList.contains('expanded')) {
            btn.style.display = 'inline-block';
            return;
        }

        const isOverflowing = content.scrollHeight > content.clientHeight + 2 || (content.textContent && content.textContent.split('\n').length > 2);
        btn.style.display = isOverflowing ? 'inline-block' : 'none';
    });
}

function updateChiTietSummary() {
    const summaryEl = document.getElementById('don-hang-chi-tiet-summary');
    if (!summaryEl) return;

    const loaiDon = document.getElementById('don-hang-modal-loai-don').value;
    if (!loaiDon) {
        summaryEl.innerHTML = '';
        return;
    }

    const totalYCSL = chiTietItems.reduce((sum, item) => sum + (parseFloat(item?.yc_sl) || 0), 0);
    const totalSL = chiTietItems.reduce((sum, item) => sum + (parseFloat(item?.sl) || 0), 0);

    if (loaiDon === 'Xuat') {
        const totalTB = chiTietItems.reduce((sum, item) => sum + (parseFloat(item?.tb) || 0), 0);
        const totalTH = chiTietItems.reduce((sum, item) => sum + (parseFloat(item?.th) || 0), 0);
        summaryEl.innerHTML = `
            <span class="font-bold">Tổng cộng</span> Thực Xuất / YCSL: 
            <span class="font-bold text-green-600">${totalSL.toLocaleString()}</span> 
            (<span class="font-bold text-indigo-600">${totalTB.toLocaleString()} TB</span> / 
            <span class="font-bold text-amber-600">${totalTH.toLocaleString()} TH</span>) / 
            <span class="font-bold text-gray-800">${totalYCSL.toLocaleString()}</span>
        `;
    } else {
        const mucDichVal = (document.getElementById('don-hang-modal-muc-dich')?.value || '').toLowerCase();
        const isNhapMoi = loaiDon === 'Nhap' && !isNhapTraMode && !mucDichVal.includes('nhập trả');
        const totalBox = isNhapMoi ? cleanDecimal(chiTietItems.reduce((sum, item) => sum + (parseFloat(item?.box_qty) || 0), 0)) : 0;
        const totalBoxHtml = totalBox > 0 ? ` | Box: <span class="font-bold text-blue-700">${totalBox.toLocaleString()}</span>` : '';
        summaryEl.innerHTML = `
            <span class="font-bold">Tổng cộng</span> Thực Nhập / YCSL: 
            <span class="font-bold text-green-600">${totalSL.toLocaleString()}</span> / 
            <span class="font-bold text-gray-800">${totalYCSL.toLocaleString()}</span>${totalBoxHtml}
        `;
    }
}

async function fetchChiTietDonHang(ma_kho_don_hang) {
    showLoading(true);
    const { data, error } = await sb.from('chi_tiet').select('*').eq('ma_kho', ma_kho_don_hang).order('stt', { ascending: true });
    showLoading(false);
    if (error) {
        showToast("Lỗi khi tải chi tiết đơn hàng.", "error");
        return [];
    }
    return data || [];
}

function isDonHangModalNhapMoi() {
    const loaiDon = document.getElementById('don-hang-modal-loai-don')?.value;
    if (loaiDon !== 'Nhap' || isNhapTraMode) return false;
    const mucDich = (document.getElementById('don-hang-modal-muc-dich')?.value || '').toLowerCase();
    return !mucDich.includes('nhập trả');
}

function toggleDonHangModalColumns() {
    const loaiDon = document.getElementById('don-hang-modal-loai-don')?.value;
    const isNhap = loaiDon === 'Nhap';
    const showBoxEa = isDonHangModalNhapMoi();

    document.getElementById('don-hang-chi-tiet-tb-header')?.classList.toggle('hidden', isNhap);
    document.getElementById('don-hang-chi-tiet-th-header')?.classList.toggle('hidden', isNhap);
    document.querySelectorAll('.chi-tiet-tb-cell').forEach(cell => cell.classList.toggle('hidden', isNhap));
    document.querySelectorAll('.chi-tiet-th-cell').forEach(cell => cell.classList.toggle('hidden', isNhap));

    document.getElementById('don-hang-chi-tiet-ea-header')?.classList.toggle('hidden', !showBoxEa);
    document.getElementById('don-hang-chi-tiet-box-header')?.classList.toggle('hidden', !showBoxEa);
    document.querySelectorAll('.chi-tiet-ea-cell').forEach(cell => cell.classList.toggle('hidden', !showBoxEa));
    document.querySelectorAll('.chi-tiet-box-cell').forEach(cell => cell.classList.toggle('hidden', !showBoxEa));

    document.getElementById('don-hang-fill-sl-all-btn')?.classList.toggle('hidden', !isNhap);

    const slHeaderTextEl = document.getElementById('don-hang-sl-header-text');
    if (slHeaderTextEl) {
        slHeaderTextEl.textContent = isNhap ? 'Nhập' : 'SL';
    }

    const isViewMode = document.getElementById('save-don-hang-btn')?.classList.contains('hidden');
    const canEdit = !isViewMode && !isNhapTraMode && (currentUser.phan_quyen === 'Admin' || currentUser.phan_quyen === 'User');
    const batchLotBtn = document.getElementById('don-hang-nhap-lot-hang-loat-btn');
    if (batchLotBtn) {
        // Nút Nhập LOT mới hàng loạt CHỈ xuất hiện khi Loại đơn là Nhập
        batchLotBtn.classList.toggle('hidden', !canEdit || !isNhap);
    }
}


function getChiTietDuplicateLotDateKey(item) {
    if (!item) return '';
    const mv = String(item.ma_vt || '').trim().toUpperCase();
    if (!mv) return '';
    const lot = String(item.lot || '').trim().toUpperCase();
    const dt = String(item.date || '').trim();
    return `${mv}__${lot}__${dt}`;
}

function countDuplicateLotDateRows(items) {
    const counts = new Map();
    (items || []).forEach(it => {
        const key = getChiTietDuplicateLotDateKey(it);
        if (!key) return;
        counts.set(key, (counts.get(key) || 0) + 1);
    });
    let dupGroups = 0;
    let extraRows = 0;
    counts.forEach(cnt => {
        if (cnt > 1) {
            dupGroups++;
            extraRows += (cnt - 1);
        }
    });
    return { hasDuplicates: dupGroups > 0, dupGroups, extraRows };
}

function buildTemporaryGroupedChiTietItems(items, loaiDon) {
    const result = [];
    const groupMap = new Map();
    (items || []).filter(Boolean).forEach(item => {
        const key = getChiTietDuplicateLotDateKey(item);
        if (!key) {
            result.push({ ...item, _mergedCount: 1, _isTempMerged: false });
            return;
        }
        if (groupMap.has(key)) {
            const acc = groupMap.get(key);
            acc.yc_sl = cleanDecimal((parseFloat(acc.yc_sl) || 0) + (parseFloat(item.yc_sl) || 0), 4);
            acc.sl = cleanDecimal((parseFloat(acc.sl) || 0) + (parseFloat(item.sl) || 0), 4);
            if (loaiDon === 'Xuat') {
                acc.tb = cleanDecimal((parseFloat(acc.tb) || 0) + (parseFloat(item.tb) || 0), 4);
                acc.th = cleanDecimal((parseFloat(acc.th) || 0) + (parseFloat(item.th) || 0), 4);
            }
            const eaNum = parsePositiveNumber(acc.quy_cach) || parsePositiveNumber(item.quy_cach);
            if (eaNum !== null) {
                acc.quy_cach = eaNum;
                acc.box_qty = computeBoxFromYc(acc.yc_sl, eaNum);
            }
            acc._mergedCount = (acc._mergedCount || 1) + 1;
            acc._isTempMerged = true;
        } else {
            const clone = {
                ...item,
                yc_sl: (item.yc_sl === null || item.yc_sl === undefined || item.yc_sl === '') ? '' : (parseFloat(item.yc_sl) || 0),
                sl: (item.sl === null || item.sl === undefined || item.sl === '') ? 0 : (parseFloat(item.sl) || 0),
                tb: parseFloat(item.tb) || 0,
                th: parseFloat(item.th) || 0,
                _mergedCount: 1,
                _isTempMerged: false
            };
            groupMap.set(key, clone);
            result.push(clone);
        }
    });
    return result;
}

function updateChiTietMergeToggleUI() {
    const btn = document.getElementById('don-hang-toggle-merge-btn');
    const textEl = document.getElementById('don-hang-toggle-merge-text');
    const banner = document.getElementById('don-hang-merge-banner');
    const dupInfo = countDuplicateLotDateRows(chiTietItems);

    if (!dupInfo.hasDuplicates) {
        isChiTietGroupedView = false;
        if (btn) btn.classList.add('hidden');
        if (banner) banner.classList.add('hidden');
        if (chiTietSortable) chiTietSortable.option('disabled', false);
        return dupInfo;
    }

    if (btn) {
        btn.classList.remove('hidden');
        if (isChiTietGroupedView) {
            btn.className = 'bg-indigo-600 hover:bg-indigo-700 text-white border border-indigo-700 font-semibold py-1.5 px-2.5 rounded-lg text-xs flex items-center gap-1 shadow-sm transition-all whitespace-nowrap';
            btn.title = 'Đang gộp tạm để xem (không lưu vào đơn) — bấm để bỏ gộp';
            if (textEl) textEl.textContent = `Bỏ gộp (-${dupInfo.extraRows})`;
        } else {
            btn.className = 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-300 font-semibold py-1.5 px-2.5 rounded-lg text-xs flex items-center gap-1 shadow-sm transition-all whitespace-nowrap';
            btn.title = `Có ${dupInfo.dupGroups} nhóm trùng Mã VT + LOT + Date — bấm để gộp tạm xem (không lưu)`;
            if (textEl) textEl.textContent = `Gộp (${dupInfo.dupGroups})`;
        }
    }
    if (banner) banner.classList.toggle('hidden', !isChiTietGroupedView);
    if (chiTietSortable) chiTietSortable.option('disabled', isChiTietGroupedView);
    return dupInfo;
}

function renderChiTietTable() {
    const tbody = document.getElementById('don-hang-chi-tiet-body');
    const loaiDon = document.getElementById('don-hang-modal-loai-don').value;
    const isViewMode = document.getElementById('save-don-hang-btn').classList.contains('hidden');

    updateChiTietMergeToggleUI();
    const isTempMergedView = Boolean(isChiTietGroupedView);
    const effectiveReadOnly = isViewMode || isTempMergedView;
    const displayItems = isTempMergedView
        ? buildTemporaryGroupedChiTietItems(chiTietItems, loaiDon)
        : chiTietItems.filter(Boolean);

    const runningTotalsMap = new Map();
    const seenCountsMap = new Map();

    tbody.innerHTML = displayItems.map((item, index) => {
        const maVach = item.ma_vach;
        const actualStock = item.tonKhoData?.ton_cuoi || 0;

        const initialTotalForThisMaVach = initialChiTietItems
            .filter(initItem => initItem.ma_vach === maVach && maVach)
            .reduce((sum, initItem) => sum + (parseFloat(initItem.sl) || 0), 0);

        let stockBeforeThisOrder;
        if (loaiDon === 'Nhap') {
            stockBeforeThisOrder = actualStock - initialTotalForThisMaVach;
        } else {
            stockBeforeThisOrder = actualStock + initialTotalForThisMaVach;
        }

        const currentSlInput = isNaN(parseFloat(item.sl)) ? 0 : parseFloat(item.sl);
        const previousTotalInUI = runningTotalsMap.get(maVach) || 0;
        const newRunningTotalInUI = previousTotalInUI + currentSlInput;
        runningTotalsMap.set(maVach, newRunningTotalInUI);

        const currentSeenCount = (seenCountsMap.get(maVach) || 0) + 1;
        seenCountsMap.set(maVach, currentSeenCount);
        const isDuplicateRow = currentSeenCount > 1 && maVach;
        const star = isDuplicateRow ? '<span class="text-red-600 font-bold ml-0.5">*</span>' : '';

        let projectedStock;
        let projectedStockText;
        if (loaiDon === 'Nhap') {
            projectedStock = stockBeforeThisOrder + newRunningTotalInUI;
            projectedStockText = `Sau Nhập: <span class="font-bold text-green-600">${projectedStock.toLocaleString()}</span>${star}`;
        } else {
            projectedStock = stockBeforeThisOrder - newRunningTotalInUI;
            projectedStockText = `Sau Xuất: <span class="font-bold ${projectedStock < 0 ? 'text-red-600' : 'text-green-600'}">${projectedStock.toLocaleString()}</span>${star}`;
        }

        const pendingNhap = item.pendingData?.nhap || 0;
        const pendingXuat = item.pendingData?.xuat || 0;
        const pendingInfo = ` | <span class="text-yellow-600 font-bold">Chờ Nhập: ${pendingNhap.toLocaleString()}</span> | <span class="text-yellow-600 font-bold">Chờ Xuất: ${pendingXuat.toLocaleString()}</span>`;
        const tonKhoInfo = `Tồn: <span class="font-bold text-blue-600">${stockBeforeThisOrder.toLocaleString()}</span>`;

        const barcodeColorClass = item.ma_vach_valid === true ? 'text-green-600' : 'text-red-600';
        const generatedBarcode = item.ma_vach;

        let slColorClass = '';
        const slNum = parseFloat(item.sl);
        const ycs_Num = parseFloat(item.yc_sl);
        if (!isNaN(slNum) && !isNaN(ycs_Num)) {
            if (slNum === ycs_Num) {
                slColorClass = 'text-green-600 font-bold';
            } else {
                slColorClass = 'text-red-600 font-bold';
            }
        }

        let tbColorClass = 'text-red-600 font-bold';
        let thColorClass = 'text-red-600 font-bold';
        if (loaiDon === 'Xuat') {
            const tbVal = parseFloat(item.tb) || 0;
            const thVal = parseFloat(item.th) || 0;
            const slVal = parseFloat(item.sl) || 0;
            if (tbVal + thVal === slVal) {
                tbColorClass = 'text-blue-600 font-bold';
                thColorClass = 'text-yellow-600 font-bold';
            }
        }

        const isNhapMode = loaiDon === 'Nhap';
        const showBoxEa = isDonHangModalNhapMoi();
        const trayValue = item.tray !== undefined ? item.tray : (item.tonKhoData?.tray || '');
        const trayInfo = (isNhapMode && !effectiveReadOnly)
            ? `<label class="text-xs text-gray-500 mr-1">Tray:</label><input type="text" value="${trayValue}" placeholder="Nhập tray..." class="chi-tiet-tray-input border rounded px-1 py-0.5 text-xs w-20 text-indigo-700 font-bold" data-id="${item.id}">`
            : `Tray: <span class="font-bold text-indigo-600">${trayValue || '?'}</span>`;

        const eaNum = parsePositiveNumber(item.quy_cach);
        const eaDisplay = eaNum !== null ? eaNum : '';
        const ycDisplay = (item.yc_sl === null || item.yc_sl === undefined || item.yc_sl === '') ? '' : item.yc_sl;
        const computedBox = (item.box_qty !== undefined && item.box_qty !== null && item.box_qty !== '')
            ? item.box_qty
            : (eaNum !== null && ycDisplay !== '' ? computeBoxFromYc(ycDisplay, eaNum) : '');
        const boxDisplay = (computedBox === null || computedBox === undefined || computedBox === '') ? '' : computedBox;
        const dgValue = String(item.dong_goi || '').trim();
        const eaNhoNum = parsePositiveNumber(item.quy_cach_nho);
        const eaNhoDisplay = eaNhoNum !== null ? eaNhoNum : '';
        const dgNhoValue = String(item.dong_goi_nho || '').trim();
        const innerCountText = (eaNhoNum !== null && ycDisplay !== '' && Number(ycDisplay) > 0)
            ? `<span class="text-[11px] font-semibold text-teal-700">(= ${cleanDecimal(Number(ycDisplay) / eaNhoNum, 2)} ${dgNhoValue || 'Hộp'})</span>`
            : '';
        const isMissingEa = Boolean(item.ma_vt && eaNum === null);
        const eaInputClass = isMissingEa
            ? 'border-amber-400 bg-amber-50 text-amber-900 font-semibold'
            : 'font-semibold text-slate-700';
        const dgInfo = showBoxEa
            ? (!effectiveReadOnly
                ? `<label class="text-xs text-gray-500 mr-0.5" title="Đơn vị đóng gói cấp ngoài (lưu bảng Sản phẩm)">ĐG:</label><input type="text" value="${dgValue}" placeholder="Hộp" class="chi-tiet-dong-goi-input border rounded px-1 py-0.5 text-xs w-16 text-emerald-700 font-semibold" data-id="${item.id}" autocomplete="off"><span class="text-slate-300 mx-0.5">|</span><label class="text-xs text-gray-500 mr-0.5" title="Quy cách nhỏ cấp trong (vd Hộp trong Thùng; để trống nếu không có)">QC nhỏ:</label><input type="number" step="any" min="0" value="${eaNhoDisplay}" placeholder="Trống" class="chi-tiet-qc-nho-input border rounded px-1 py-0.5 text-xs w-14 text-center text-teal-700 font-semibold" data-id="${item.id}" autocomplete="off"><label class="text-xs text-gray-500 mr-0.5" title="Đơn vị đóng gói cấp nhỏ (vd Hộp, Gói, Vỉ)">ĐG nhỏ:</label><input type="text" value="${dgNhoValue}" placeholder="Hộp" class="chi-tiet-dong-goi-nho-input border rounded px-1 py-0.5 text-xs w-14 text-teal-700 font-semibold" data-id="${item.id}" autocomplete="off">${innerCountText}`
                : [
                    dgValue ? `ĐG: <span class="font-bold text-emerald-700">${dgValue}</span>` : '',
                    eaNhoNum !== null ? `Trong: <span class="font-bold text-teal-700">${eaNhoNum}/${dgNhoValue || 'Hộp'}</span> ${innerCountText}` : ''
                ].filter(Boolean).join(' · '))
            : '';

        const isNewLot = !!item.isNewLot;
        const hasLot = !!item.lot;
        let lotBadge = '';
        let lotInputClasses = 'w-full p-1 border rounded chi-tiet-lot-input';
        let infoRowBgClass = 'bg-blue-50';
        let infoRowBorderClass = 'border-blue-200';
        let lotTagInInfo = '';

        if (hasLot) {
            if (isNewLot) {
                // LOT MỚI: Chỉ vàng 1 khung đựng LOT thôi, không vàng cả dòng thông tin bên dưới
                lotBadge = '';
                lotInputClasses = 'w-full p-1 pr-7 border-2 border-amber-500 bg-amber-50 text-amber-950 font-bold rounded chi-tiet-lot-input';
                infoRowBgClass = 'bg-blue-50';
                infoRowBorderClass = 'border-blue-200';
                lotTagInInfo = '';
            } else {
                // LOT CŨ: Tô viền xanh, dòng thông tin màu xanh
                lotBadge = '';
                lotInputClasses = 'w-full p-1 pr-7 border-2 border-blue-400 bg-white text-slate-800 font-bold rounded chi-tiet-lot-input focus:border-blue-500';
                infoRowBgClass = 'bg-blue-50';
                infoRowBorderClass = 'border-blue-200';
                lotTagInInfo = '';
            }
        }

        const mergedCountBadge = (isTempMergedView && item._mergedCount > 1)
            ? `<div class="mt-0.5"><span class="inline-block px-1 py-0 text-[10px] font-bold bg-indigo-100 text-indigo-700 rounded border border-indigo-200" title="Đang gộp tạm ${item._mergedCount} dòng trùng Mã VT + LOT + Date">×${item._mergedCount}</span></div>`
            : '';

        return `
            <tr data-id="${item.id}" class="chi-tiet-row group ${isTempMergedView && item._mergedCount > 1 ? 'bg-indigo-50/40' : ''}">
                <td class="p-1 border text-center align-top ${effectiveReadOnly || isNhapTraMode ? '' : 'drag-handle cursor-move'}">${index + 1}${mergedCountBadge}</td>
                <td class="p-1 border align-top relative">
                    <input type="text" value="${item.ma_vt || ''}" class="w-full p-1 border rounded chi-tiet-input" data-field="ma_vt" data-col="ma_vt" autocomplete="off" ${effectiveReadOnly || isNhapTraMode ? 'disabled' : ''}>
                </td>
                <td class="p-1 border align-top break-words chi-tiet-ten-vt-cell">
                    <div class="relative flex items-start gap-1 justify-between">
                        <div class="name-text line-clamp-2 text-xs text-gray-700 leading-normal flex-1">
                            ${item.ten_vt || ''}
                        </div>
                        ${item.ten_vt && item.ten_vt.length > 20 ? `
                        <button type="button" class="toggle-name-btn p-0.5 text-gray-400 hover:text-gray-600 focus:outline-none flex-shrink-0" title="Xem thêm/Ẩn bớt">
                            <svg class="w-4 h-4 eye-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path>
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path>
                            </svg>
                            <svg class="w-4 h-4 eye-off-icon hidden" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.542-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18"></path>
                            </svg>
                        </button>
                        ` : ''}
                    </div>
                </td>
                <td class="p-1 border align-top">
                    <div class="relative">
                        <input type="text" value="${item.lot || ''}" class="${lotInputClasses}" data-col="lot" readonly placeholder="Chọn LOT..." ${effectiveReadOnly || isNhapTraMode ? 'disabled' : ''}>
                        ${lotBadge}
                        <div class="absolute inset-y-0 right-0 flex items-center pr-2 pointer-events-none">
                            <svg class="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg>
                        </div>
                    </div>
                </td>
                <td class="p-1 border align-top text-center">${item.date || ''}</td>
                <td class="p-1 border align-top">
                    <input type="number" step="any" value="${ycDisplay}" min="0" placeholder="Y/c" class="w-full p-1 border rounded chi-tiet-input text-center" data-field="yc_sl" data-col="yc_sl" ${effectiveReadOnly || isNhapTraMode ? 'disabled' : ''}>
                </td>
                <td class="p-1 border align-top">
                    <input type="number" step="any" value="${(item.sl === null || item.sl === undefined) ? '' : item.sl}" min="0" class="w-full p-1 border rounded chi-tiet-input text-center ${slColorClass}" data-field="sl" data-col="sl" ${effectiveReadOnly ? 'disabled' : ''}>
                </td>
                <td class="p-1 border align-top chi-tiet-tb-cell">
                    <input type="number" step="any" value="${(item.tb === null || item.tb === undefined) ? '' : item.tb}" min="0" class="w-full p-1 border rounded chi-tiet-input text-center ${tbColorClass}" data-field="tb" data-col="tb" ${effectiveReadOnly ? 'disabled' : ''}>
                </td>
                <td class="p-1 border align-top chi-tiet-th-cell">
                    <input type="number" step="any" value="${(item.th === null || item.th === undefined) ? '' : item.th}" min="0" class="w-full p-1 border rounded chi-tiet-input text-center ${thColorClass}" data-field="th" data-col="th" ${effectiveReadOnly ? 'disabled' : ''}>
                </td>
                <td class="p-1 border align-top chi-tiet-ea-cell ${showBoxEa ? '' : 'hidden'}">
                    <input type="number" step="any" value="${eaDisplay}" min="0" placeholder="EA" title="${isMissingEa ? 'Chưa có quy cách (EA) — nhập để tự lưu vào bảng Sản phẩm (mặc định Hộp)' : `Quy cách: ${eaDisplay} EA / ${dgValue || 'Hộp'}`}" class="w-full p-1 border rounded text-center chi-tiet-input ${eaInputClass}" data-field="quy_cach" data-col="quy_cach" ${effectiveReadOnly || isNhapTraMode ? 'disabled' : ''}>
                </td>
                <td class="p-1 border align-top chi-tiet-box-cell ${showBoxEa ? '' : 'hidden'}">
                    <input type="number" step="any" value="${boxDisplay}" min="0" placeholder="Box" title="Số lượng ${dgValue || 'Hộp'} (= Y/c ÷ EA). Nhập Box khi đã có EA để tự điền Y/c" class="w-full p-1 border rounded text-center chi-tiet-input font-semibold text-blue-700" data-field="box_qty" data-col="box_qty" ${effectiveReadOnly || isNhapTraMode ? 'disabled' : ''}>
                </td>
                <td class="p-1 border align-top text-center font-mono ${barcodeColorClass}">${generatedBarcode || ''}</td>
                <td class="p-1 border text-center align-top">
                    ${!effectiveReadOnly && (!isNhapTraMode || (isNhapTraMode && (parseFloat(item.yc_sl) || 0) === 0)) ? `<button type="button" class="text-red-500 hover:text-red-700 chi-tiet-delete-btn text-xl font-bold">&times;</button>` : ''}
                </td>
            </tr>
            <tr data-info-id="${item.id}" class="${infoRowBgClass}">
                 <td colspan="13" class="px-2 py-1.5 text-xs text-gray-800 border border-t-0 ${infoRowBorderClass}">
                    <div class="flex justify-between items-center gap-2 flex-wrap">
                        <div>
                            ${lotTagInInfo}<span class="font-semibold">${tonKhoInfo}</span>${pendingInfo} | <span class="font-semibold">${projectedStockText}</span>
                        </div>
                        <div class="flex items-center gap-2">
                            ${dgInfo ? `<div class="flex items-center gap-1">${dgInfo}</div>` : ''}
                            <div class="flex items-center gap-1">${trayInfo}</div>
                        </div>
                    </div>
                </td>
            </tr>
        `;
    }).join('');

    toggleDonHangModalColumns();
    updateChiTietSummary();
}

/**
 * Điều hướng thông minh:
 * 1. Nhấn Tab/Enter khi có gợi ý: Chọn cái đầu tiên.
 * 2. Nhấn Tab để dịch chuyển qua các ô có thể sửa được trong cùng dòng, hết dòng sẽ xuống dòng tiếp theo.
 * 3. Nhấn Enter để di chuyển xuống ô cùng cột ở dòng tiếp theo.
 */
function getEditableInputs() {
    const container = document.getElementById('don-hang-chi-tiet-body');
    if (!container) return [];

    return Array.from(container.querySelectorAll('input')).filter(input => {
        return !input.disabled && (input.offsetWidth > 0 || input.offsetHeight > 0);
    });
}

function focusNextHorizontalInput(currentInput, isShift = false) {
    const allInputs = getEditableInputs();
    if (allInputs.length === 0) return;

    const index = allInputs.indexOf(currentInput);
    if (index === -1) return;

    if (isShift) {
        if (index > 0) {
            allInputs[index - 1].focus();
            if (allInputs[index - 1].select) allInputs[index - 1].select();
        }
    } else {
        if (index < allInputs.length - 1) {
            allInputs[index + 1].focus();
            if (allInputs[index + 1].select) allInputs[index + 1].select();
        } else {
            document.getElementById('don-hang-them-vat-tu-btn').focus();
        }
    }
}

function focusNextRowInput(currentInput) {
    let currentCol = currentInput.dataset.col;
    let currentRow = currentInput.closest('tr.chi-tiet-row');

    if (currentInput.classList.contains('chi-tiet-tray-input')) {
        currentCol = 'tray';
        const infoRow = currentInput.closest('tr');
        currentRow = infoRow ? infoRow.previousElementSibling : null;
    }

    if (!currentRow) return;

    const nextRow = currentRow.nextElementSibling?.nextElementSibling;
    if (nextRow && nextRow.classList.contains('chi-tiet-row')) {
        let nextInput;
        if (currentCol === 'tray') {
            const nextInfoRow = nextRow.nextElementSibling;
            nextInput = nextInfoRow?.querySelector('.chi-tiet-tray-input');
        } else {
            nextInput = nextRow.querySelector(`[data-col="${currentCol}"]`);
        }
        if (nextInput) {
            nextInput.focus();
            if (nextInput.select) nextInput.select();
        }
    } else {
        document.getElementById('don-hang-them-vat-tu-btn').focus();
    }
}

function focusNextFormField(currentInput) {
    const focusable = Array.from(document.querySelectorAll('#don-hang-form input, #don-hang-form select, #don-hang-form textarea'))
        .filter(el => !el.disabled && el.tabIndex !== -1 && el.offsetParent !== null);
    const index = focusable.indexOf(currentInput);
    if (index > -1 && index < focusable.length - 1) {
        focusable[index + 1].focus();
    }
}

function handleSmartTabNavigation(event) {
    if (event.key !== 'Tab' && event.key !== 'Enter') return;

    const input = event.target;
    const isShift = event.shiftKey;

    const lotPopover = document.getElementById('lot-selector-popover');
    const autocompletePopover = document.querySelector('.absolute.z-40.bg-white.border');

    if (lotPopover) {
        if (!input.value.trim()) {
            const firstOption = lotPopover.querySelector('.lot-option');
            if (firstOption) {
                event.preventDefault();
                firstOption.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));

                setTimeout(() => {
                    if (event.key === 'Enter') {
                        focusNextRowInput(input);
                    } else {
                        focusNextHorizontalInput(input, isShift);
                    }
                }, 50);
                return;
            }
        } else {
            closeActiveLotPopover();
            if (event.key === 'Tab') {
                event.preventDefault();
                focusNextHorizontalInput(input, isShift);
            } else if (event.key === 'Enter') {
                event.preventDefault();
                focusNextRowInput(input);
            }
            return;
        }
    }

    if (autocompletePopover) {
        const firstOption = autocompletePopover.querySelector('.autocomplete-option');
        if (firstOption) {
            event.preventDefault();
            firstOption.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));

            setTimeout(() => {
                const isDetailRow = input.classList.contains('chi-tiet-input') || input.classList.contains('chi-tiet-tray-input') || input.classList.contains('chi-tiet-lot-input');
                if (event.key === 'Enter') {
                    if (isDetailRow || input.dataset.col) {
                        focusNextRowInput(input);
                    } else {
                        focusNextFormField(input);
                    }
                } else {
                    if (isDetailRow) {
                        focusNextHorizontalInput(input, isShift);
                    } else {
                        focusNextFormField(input);
                    }
                }
            }, 50);
            return;
        }
    }

    const isDetailRow = input.classList.contains('chi-tiet-input') || input.classList.contains('chi-tiet-tray-input') || input.classList.contains('chi-tiet-lot-input');
    if (isDetailRow) {
        if (event.key === 'Tab') {
            event.preventDefault();
            focusNextHorizontalInput(input, isShift);
        } else if (event.key === 'Enter') {
            event.preventDefault();
            focusNextRowInput(input);
        }
    }
}

function parseDateDDMMYYYY(dateString) {
    if (!dateString || !/^\d{2}\/\d{2}\/\d{4}$/.test(dateString)) return null;
    const parts = dateString.split('/');
    const day = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10);
    const year = parseInt(parts[2], 10);
    if (year < 1000 || year > 9999 || month === 0 || month > 12) return null;
    const monthLength = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (year % 400 === 0 || (year % 100 !== 0 && year % 4 === 0)) {
        monthLength[1] = 29;
    }
    if (day <= 0 || day > monthLength[month - 1]) return null;
    const date = new Date(year, month - 1, day);
    return isNaN(date.getTime()) ? null : date;
}

function calculateTinhTrangFromDate(dateStr) {
    const dateValue = parseDateDDMMYYYY(dateStr);
    if (!dateValue) return 'Còn sử dụng';
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const threeMonthsFromNow = new Date();
    threeMonthsFromNow.setMonth(threeMonthsFromNow.getMonth() + 3);
    if (dateValue <= today) {
        return 'Hết hạn sử dụng';
    } else if (dateValue > today && dateValue <= threeMonthsFromNow) {
        return 'Cận date';
    }
    return 'Còn sử dụng';
}

function openLotSelectorPopover(inputElement, item) {
    closeActiveLotPopover();

    const popoverTemplate = document.getElementById('autocomplete-popover-template');
    if (!popoverTemplate) return;

    const popoverContent = popoverTemplate.content.cloneNode(true);
    const popover = popoverContent.querySelector('div');
    popover.id = 'lot-selector-popover';
    popover.style.width = `390px`;
    popover.classList.remove('max-h-60');

    const rect = inputElement.getBoundingClientRect();
    popover.style.left = `${rect.left}px`;
    popover.style.top = `${rect.bottom + window.scrollY}px`;
    document.body.appendChild(popover);

    const searchWrapper = document.createElement('div');
    searchWrapper.className = 'p-2 border-b bg-gray-50 sticky top-0 z-20';
    searchWrapper.innerHTML = `
        <div class="relative">
            <input type="text" class="lot-search-input w-full p-2 pr-8 text-sm border rounded shadow-sm focus:ring-2 focus:ring-blue-400 outline-none" placeholder="Tìm LOT hoặc Date (dd/mm/yyyy)...">
            <div class="absolute inset-y-0 right-0 flex items-center pr-2 text-gray-400">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path></svg>
            </div>
        </div>
    `;
    popover.prepend(searchWrapper);

    const searchInput = searchWrapper.querySelector('.lot-search-input');
    const optionsList = popover.querySelector('.autocomplete-options-list');
    optionsList.classList.add('max-h-60', 'overflow-y-auto');

    // Chỉ hiển thị phần thêm LOT & Date mới khi Loại đơn là Nhập
    const loaiDon = document.getElementById('don-hang-modal-loai-don')?.value;
    if (loaiDon === 'Nhap') {
        const addSection = document.createElement('div');
        addSection.className = 'p-2.5 border-t border-slate-200 bg-slate-50 sticky bottom-0 z-20 rounded-b-lg';
        addSection.innerHTML = `
            <div id="lot-add-toggle-container">
                <button type="button" id="lot-show-add-form-btn" class="w-full py-2 px-3 text-xs font-semibold text-blue-600 hover:text-blue-800 bg-blue-50/80 hover:bg-blue-100/80 rounded-lg border border-blue-200/80 flex items-center justify-center gap-1.5 shadow-sm transition-all active:scale-[0.98]">
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"></path></svg>
                    Thêm LOT &amp; Date mới
                </button>
            </div>
            <div id="lot-add-form" class="hidden space-y-2.5 pt-1">
                <div class="text-xs font-bold text-slate-700 flex justify-between items-center">
                    <span>Nhập LOT &amp; Hạn dùng mới:</span>
                    <button type="button" id="lot-hide-add-form-btn" class="text-slate-400 hover:text-slate-600 text-sm font-bold px-1 rounded hover:bg-slate-200 transition-colors">&times;</button>
                </div>
                <div class="grid grid-cols-2 gap-2">
                    <div>
                        <label class="block text-[10px] font-semibold text-slate-600 mb-0.5">LOT <span class="text-rose-500">*</span></label>
                        <input type="text" id="new-lot-val-input" placeholder="VD: LOT123" class="w-full p-2 text-xs border border-slate-300 rounded-lg uppercase font-medium focus:ring-2 focus:ring-blue-400 outline-none">
                    </div>
                    <div>
                        <label class="block text-[10px] font-semibold text-slate-600 mb-0.5">Date <span class="text-rose-500">*</span> (dd/mm/yyyy)</label>
                        <input type="text" id="new-date-val-input" placeholder="dd/mm/yyyy" maxlength="10" class="w-full p-2 text-xs border border-slate-300 rounded-lg font-medium focus:ring-2 focus:ring-blue-400 outline-none">
                    </div>
                </div>
                <button type="button" id="new-lot-confirm-btn" class="w-full py-2 px-3 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-300 text-xs font-semibold rounded-lg shadow-sm hover:shadow flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]">
                    <svg class="w-3.5 h-3.5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg>
                    Xác nhận dùng LOT mới này
                </button>
            </div>
        `;
        popover.appendChild(addSection);

        const showAddFormBtn = addSection.querySelector('#lot-show-add-form-btn');
        const hideAddFormBtn = addSection.querySelector('#lot-hide-add-form-btn');
        const addFormEl = addSection.querySelector('#lot-add-form');
        const toggleContainer = addSection.querySelector('#lot-add-toggle-container');
        const newLotInput = addSection.querySelector('#new-lot-val-input');
        const newDateInput = addSection.querySelector('#new-date-val-input');
        const newLotConfirmBtn = addSection.querySelector('#new-lot-confirm-btn');

        const toggleNewLotForm = (show) => {
            if (show) {
                toggleContainer.classList.add('hidden');
                addFormEl.classList.remove('hidden');
                if (searchInput.value.trim() && !newLotInput.value.trim()) {
                    newLotInput.value = searchInput.value.trim().toUpperCase();
                }
                setTimeout(() => newLotInput.focus(), 50);
            } else {
                toggleContainer.classList.remove('hidden');
                addFormEl.classList.add('hidden');
            }
        };

        showAddFormBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleNewLotForm(true);
        });

        hideAddFormBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleNewLotForm(false);
        });

        // Validation khi thay đổi ngày giống hệt ở Tồn Kho
        newDateInput.addEventListener('change', (e) => {
            const input = e.target;
            const val = input.value.trim();
            const dateValue = parseDateDDMMYYYY(val);
            if (val && !dateValue) {
                showToast('Ngày không hợp lệ. Vui lòng nhập đúng dd/mm/yyyy.', 'error');
                input.classList.add('border-red-500');
            } else {
                input.classList.remove('border-red-500');
            }
        });

        const handleConfirmNewLot = async () => {
            const lotVal = (newLotInput.value || '').trim().toUpperCase();
            const dateVal = (newDateInput.value || '').trim();

            if (!item.ma_vt) {
                showToast('Vui lòng nhập Mã VT trước khi thêm LOT.', 'error');
                return;
            }

            if (!lotVal) {
                showToast('Vui lòng nhập LOT.', 'error');
                newLotInput.focus();
                return;
            }

            // Kiểm tra xem LOT này đã có sẵn trong danh sách tồn kho hay chưa
            const existingOpt = (item.lotOptions || []).find(opt => (opt.lot || '').trim().toUpperCase() === lotVal && !opt.isNewLot);
            if (existingOpt) {
                onSelect(existingOpt.ma_vach);
                showToast(`LOT "${lotVal}" đã có trong tồn kho, hệ thống đã tự động chọn LOT này!`, 'info');
                return;
            }

            const parsedDate = parseDateDDMMYYYY(dateVal);
            if (!parsedDate) {
                showToast('Ngày hết hạn không hợp lệ. Vui lòng nhập định dạng dd/mm/yyyy (ví dụ: 31/12/2026).', 'error');
                newDateInput.focus();
                return;
            }

            const dateParts = dateVal.split('/');
            const formattedDate = `${dateParts[0]}.${dateParts[1]}.${dateParts[2]}`;
            const newMaVach = [item.ma_vt, lotVal, formattedDate].join('');

            // Lấy ngành đang chọn trong form
            const currentNganh = document.getElementById('don-hang-modal-nganh')?.value?.trim() || '';

            // Đối chiếu view sản phẩm để lấy tên người phụ trách và tên vật tư
            let phuTrach = item.phu_trach || '';
            let tenVt = item.ten_vt || '';

            try {
                let spQuery = sb.from('san_pham').select('ten_vt, phu_trach, nganh').eq('ma_vt', item.ma_vt);
                if (currentNganh) {
                    spQuery = spQuery.eq('nganh', currentNganh);
                }
                const { data: spList } = await spQuery.limit(1);
                if (spList && spList.length > 0) {
                    phuTrach = spList[0].phu_trach || '';
                    tenVt = spList[0].ten_vt || tenVt;
                } else {
                    const { data: fallbackSp } = await sb.from('san_pham').select('ten_vt, phu_trach, nganh').eq('ma_vt', item.ma_vt).limit(1);
                    if (fallbackSp && fallbackSp.length > 0) {
                        phuTrach = fallbackSp[0].phu_trach || '';
                        tenVt = fallbackSp[0].ten_vt || tenVt;
                    }
                }
            } catch (err) {
                console.error("Lỗi tra cứu san_pham cho LOT mới:", err);
            }

            const tinhTrang = calculateTinhTrangFromDate(dateVal);

            const newLotOptionData = {
                ma_vach: newMaVach,
                ma_vt: item.ma_vt,
                lot: lotVal,
                date: dateVal,
                ten_vt: tenVt,
                tinh_trang: tinhTrang,
                ton_cuoi: 0,
                ton_dau: 0,
                nhap: 0,
                xuat: 0,
                tray: '',
                nganh: currentNganh,
                phu_trach: phuTrach,
                pendingData: { nhap: 0, xuat: 0 },
                isNewLot: true
            };

            if (!item.lotOptions) item.lotOptions = [];
            if (!item.lotOptions.some(o => o.ma_vach === newMaVach)) {
                item.lotOptions.unshift(newLotOptionData);
            }

            item.ma_vach = newMaVach;
            item.date = dateVal;
            item.lot = lotVal;
            item.ten_vt = tenVt;
            item.nganh = currentNganh;
            item.phu_trach = phuTrach;
            item.tonKhoData = newLotOptionData;
            item.pendingData = { nhap: 0, xuat: 0 };
            item.ma_vach_valid = true;
            item.isNewLot = true;

            const requestedQty = parseFloat(item.yc_sl) || 0;
            const isTbChecked = document.getElementById('don-hang-chi-tiet-tb-checkbox')?.checked;
            const isThChecked = document.getElementById('don-hang-chi-tiet-th-checkbox')?.checked;

            item.sl = requestedQty;
            if (isTbChecked) item.tb = requestedQty;
            if (isThChecked) item.th = requestedQty;

            closeActiveLotPopover();
            renderChiTietTable();
            showToast(`Đã áp dụng LOT mới: ${lotVal} (${dateVal})`, 'success');
        };

        newLotConfirmBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            handleConfirmNewLot();
        });

        [newLotInput, newDateInput].forEach(inp => {
            inp.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    e.stopPropagation();
                    handleConfirmNewLot();
                }
            });
        });
    }

    const renderOptions = (searchTerm = '') => {
        const lowerSearch = searchTerm.toLowerCase();
        const filteredOptions = (item.lotOptions || []).filter(opt =>
            (opt.lot || '').toLowerCase().includes(lowerSearch) ||
            (opt.date || '').toLowerCase().includes(lowerSearch)
        );

        if (filteredOptions.length > 0) {
            filteredOptions.sort((a, b) => {
                // 1. Ưu tiên có tồn kho lên trước
                const aHasStock = a.ton_cuoi > 0 ? 1 : 0;
                const bHasStock = b.ton_cuoi > 0 ? 1 : 0;
                if (aHasStock !== bHasStock) return bHasStock - aHasStock;

                // 2. Ưu tiên Date gần lên trước (FEFO)
                const parseDateStr = (d) => {
                    if (!d) return "99999999";
                    const p = d.split('/');
                    if (p.length !== 3) return d;
                    return p[2] + p[1].padStart(2, '0') + p[0].padStart(2, '0');
                };
                const dateA = parseDateStr(a.date);
                const dateB = parseDateStr(b.date);
                if (dateA !== dateB) return dateA < dateB ? -1 : 1;

                // 3. Nếu trùng date, ưu tiên SL xuất lớn hơn
                return (b.xuat || 0) - (a.xuat || 0);
            });

            optionsList.innerHTML = filteredOptions.map(opt => {
                const tonKhoClass = opt.ton_cuoi > 0 ? 'text-green-600' : 'text-red-600';
                const tinhTrangClass = getTinhTrangClass(opt.tinh_trang);

                return `
                    <div class="px-3 py-2 cursor-pointer hover:bg-gray-100 border-b last:border-b-0 lot-option" data-ma-vach="${opt.ma_vach}">
                        <div class="flex justify-between items-center text-sm font-medium gap-2">
                            <span class="flex-1 text-left font-semibold">LOT: ${opt.lot || 'Chưa có LOT'}</span>
                            <div class="flex-1 flex justify-center items-center gap-2">
                                <span class="text-green-600 font-semibold" title="Tổng Nhập">N:${opt.nhap || 0}</span>
                                <span class="text-red-600 font-semibold" title="Tổng Xuất">X:${opt.xuat || 0}</span>
                            </div>
                            <span class="flex-1 text-right ${tonKhoClass} font-bold">Tồn:${opt.ton_cuoi}</span>
                        </div>
                        <div class="flex justify-between items-center text-xs text-gray-500 mt-1">
                            <span>${opt.date || 'No Date'}</span>
                            <span class="${tinhTrangClass}">${opt.tinh_trang || 'N/A'}</span>
                            <span>Tray: ${opt.tray || '?'}</span>
                        </div>
                    </div>
                `;
            }).join('');
        } else {
            optionsList.innerHTML = `
                <div class="p-4 text-center text-sm text-gray-500">
                    <p class="italic mb-2">Không tìm thấy LOT nào phù hợp.</p>
                    <button type="button" class="lot-quick-add-btn text-xs font-semibold text-blue-600 bg-blue-50 border border-blue-200 px-3 py-1.5 rounded hover:bg-blue-100 inline-flex items-center gap-1 transition-colors">
                        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"></path></svg>
                        Thêm LOT &amp; Date mới
                    </button>
                </div>
            `;
            const quickBtn = optionsList.querySelector('.lot-quick-add-btn');
            if (quickBtn) {
                quickBtn.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    toggleNewLotForm(true);
                });
            }
        }
    };

    renderOptions('');

    searchInput.addEventListener('input', (e) => renderOptions(e.target.value));

    searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Tab') {
            const firstOption = optionsList.querySelector('.lot-option');
            if (firstOption) {
                e.preventDefault();
                firstOption.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
                focusNextRowInput(inputElement);
            }
        }
    });

    setTimeout(() => searchInput.focus(), 50);

    const onSelect = (selectedMaVach) => {
        const selectedOptionData = item.lotOptions.find(opt => opt.ma_vach === selectedMaVach);
        if (selectedOptionData) {
            item.ma_vach = selectedOptionData.ma_vach;
            item.date = selectedOptionData.date;
            item.lot = selectedOptionData.lot;
            item.tonKhoData = selectedOptionData;
            item.ten_vt = selectedOptionData.ten_vt;
            item.nganh = selectedOptionData.nganh;
            item.phu_trach = selectedOptionData.phu_trach;
            item.pendingData = selectedOptionData.pendingData;
            item.ma_vach_valid = true;
            item.isNewLot = !!selectedOptionData.isNewLot;

            const loaiDon = document.getElementById('don-hang-modal-loai-don').value;
            if (loaiDon === 'Xuat') {
                const availableStock = item.tonKhoData?.ton_cuoi || 0;
                const requestedQty = parseFloat(item.yc_sl) || 0;

                const isTbChecked = document.getElementById('don-hang-chi-tiet-tb-checkbox')?.checked;
                const isThChecked = document.getElementById('don-hang-chi-tiet-th-checkbox')?.checked;

                const actualSl = Math.min(availableStock, requestedQty);
                item.sl = actualSl;

                if (isTbChecked) {
                    item.tb = actualSl;
                }
                if (isThChecked) {
                    item.th = actualSl;
                }
            }
        }
        closeActiveLotPopover();
        renderChiTietTable();
    };

    optionsList.addEventListener('mousedown', (e) => {
        const optionEl = e.target.closest('.lot-option');
        if (optionEl) {
            e.preventDefault();
            onSelect(optionEl.dataset.maVach);
        }
    });

    const closeHandler = (e) => {
        if (!inputElement.contains(e.target) && !popover.contains(e.target)) {
            closeActiveLotPopover();
        }
    };

    setTimeout(() => document.addEventListener('click', closeHandler), 0);

    activeLotPopover = { element: popover, closeHandler: closeHandler };
}

// ========================================================
// --- BẢNG NHẬP LOT & DATE HÀNG LOẠT (DẠNG EXCEL) ---
// ========================================================

function normalizeDateStr(val) {
    if (!val) return '';
    val = String(val).trim();
    // Excel serial number (e.g. 40000 - 60000)
    if (/^\d{5}$/.test(val)) {
        const num = parseInt(val, 10);
        const excelEpoch = new Date(1899, 11, 30);
        const targetDate = new Date(excelEpoch.getTime() + num * 86400000);
        if (!isNaN(targetDate.getTime())) {
            const d = String(targetDate.getDate()).padStart(2, '0');
            const m = String(targetDate.getMonth() + 1).padStart(2, '0');
            const y = targetDate.getFullYear();
            return `${d}/${m}/${y}`;
        }
    }
    // yyyy-mm-dd or yyyy/mm/dd or yyyy.mm.dd
    const ymd = val.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
    if (ymd) {
        const y = ymd[1];
        const m = String(ymd[2]).padStart(2, '0');
        const d = String(ymd[3]).padStart(2, '0');
        return `${d}/${m}/${y}`;
    }
    // dd-mm-yyyy or dd/mm/yyyy or dd.mm.yyyy
    const dmy = val.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
    if (dmy) {
        const d = String(dmy[1]).padStart(2, '0');
        const m = String(dmy[2]).padStart(2, '0');
        const y = dmy[3];
        return `${d}/${m}/${y}`;
    }
    return val;
}

const batchLotDateCache = new Map();
const batchLotFetchedMaVts = new Set();

function makeBatchLotKey(maVt, lot) {
    const m = String(maVt || '').trim().toUpperCase();
    const l = String(lot || '').trim().toUpperCase();
    return (m && l) ? `${m}__${l}` : '';
}

function seedBatchLotDateCacheFromChiTiet() {
    batchLotDateCache.clear();
    batchLotFetchedMaVts.clear();
    (chiTietItems || []).forEach(item => {
        if (!item) return;
        const m = String(item.ma_vt || '').trim();
        const l = String(item.lot || '').trim();
        const d = normalizeDateStr(item.date || '');
        const key = makeBatchLotKey(m, l);
        if (key && d) {
            batchLotDateCache.set(key, { date: d, isExistingInDb: !item.isNewLot });
        }
        (item.lotOptions || []).forEach(opt => {
            if (!opt) return;
            const ok = makeBatchLotKey(opt.ma_vt || m, opt.lot);
            const od = normalizeDateStr(opt.date || '');
            if (ok && od) {
                batchLotDateCache.set(ok, { date: od, isExistingInDb: !opt.isNewLot });
            }
        });
    });
}

function applyBatchLotKnownDatesToRows(targetRows = null) {
    const tbody = document.getElementById('batch-lot-table-body');
    if (!tbody) return 0;
    const allRows = Array.from(tbody.querySelectorAll('tr.batch-lot-row'));
    const rowsToFill = targetRows ? Array.from(targetRows) : allRows;

    // 1. Thu thập các cặp (Mã VT, LOT) -> Date đã điền sẵn trên chính bảng hiện tại
    const tablePairDateMap = new Map();
    const tableLotOnlyMap = new Map(); // lot -> Set(dates) dùng khi dòng dán chưa có Mã VT
    allRows.forEach(r => {
        const m = (r.querySelector('input[data-field="ma_vt"]')?.value || '').trim();
        const l = (r.querySelector('input[data-field="lot"]')?.value || '').trim().toUpperCase();
        const dRaw = (r.querySelector('input[data-field="date"]')?.value || '').trim();
        const d = normalizeDateStr(dRaw);
        if (!l || !d) return;
        const pairKey = makeBatchLotKey(m, l);
        if (pairKey && !tablePairDateMap.has(pairKey)) {
            tablePairDateMap.set(pairKey, d);
        }
        if (!tableLotOnlyMap.has(l)) tableLotOnlyMap.set(l, new Set());
        tableLotOnlyMap.get(l).add(d);
    });

    let filledCount = 0;
    rowsToFill.forEach(r => {
        if (!r) return;
        const m = (r.querySelector('input[data-field="ma_vt"]')?.value || '').trim();
        const l = (r.querySelector('input[data-field="lot"]')?.value || '').trim().toUpperCase();
        const dateInp = r.querySelector('input[data-field="date"]');
        if (!l || !dateInp) return;

        const pairKey = makeBatchLotKey(m, l);
        const cached = pairKey ? batchLotDateCache.get(pairKey) : null;

        if (!dateInp.value.trim()) {
            let matchedDate = '';
            if (pairKey && tablePairDateMap.has(pairKey)) {
                matchedDate = tablePairDateMap.get(pairKey);
            } else if (cached && cached.date) {
                matchedDate = cached.date;
            } else if (!m && tableLotOnlyMap.has(l) && tableLotOnlyMap.get(l).size === 1) {
                matchedDate = Array.from(tableLotOnlyMap.get(l))[0];
            }
            if (matchedDate) {
                dateInp.value = matchedDate;
                filledCount++;
            }
        }

        if (cached && cached.isExistingInDb && r.dataset.isNew !== 'false') {
            r.dataset.initialLot = l;
            r.dataset.initialIsNew = 'false';
            r.dataset.isNew = 'false';
            updateBatchLotRowStatus(r);
        }
    });

    return filledCount;
}

async function lookupBatchLotDatesFromDb(targetRows = null) {
    const tbody = document.getElementById('batch-lot-table-body');
    if (!tbody) return;
    const rows = targetRows ? Array.from(targetRows) : Array.from(tbody.querySelectorAll('tr.batch-lot-row'));
    const maVtsToFetch = new Set();

    rows.forEach(r => {
        const m = (r.querySelector('input[data-field="ma_vt"]')?.value || '').trim();
        const l = (r.querySelector('input[data-field="lot"]')?.value || '').trim();
        if (!m || !l) return;
        const upperM = m.toUpperCase();
        if (!batchLotFetchedMaVts.has(upperM)) {
            maVtsToFetch.add(m);
        }
    });

    if (maVtsToFetch.size === 0) {
        applyBatchLotKnownDatesToRows(rows);
        return;
    }

    const rawList = Array.from(maVtsToFetch);
    rawList.forEach(m => batchLotFetchedMaVts.add(m.toUpperCase()));
    const candidates = [...new Set([...rawList, ...rawList.map(v => v.toUpperCase())])];
    try {
        const { data: initialLots } = await sb
            .from('ton_kho_update')
            .select('ma_vt, lot, date')
            .in('ma_vt', candidates);
        let allLots = initialLots || [];
        const matchedKeys = new Set(allLots.map(x => String(x.ma_vt || '').trim().toUpperCase()));
        const unmatched = rawList.filter(m => !matchedKeys.has(m.toUpperCase()));
        if (unmatched.length > 0) {
            const fbRes = await Promise.all(unmatched.map(raw =>
                sb.from('ton_kho_update').select('ma_vt, lot, date').ilike('ma_vt', raw)
            ));
            fbRes.forEach(res => {
                if (res?.data?.length) allLots = allLots.concat(res.data);
            });
        }
        allLots.forEach(item => {
            const key = makeBatchLotKey(item.ma_vt, item.lot);
            const d = normalizeDateStr(item.date || '');
            if (key && d) {
                batchLotDateCache.set(key, { date: d, isExistingInDb: true });
            }
        });
        applyBatchLotKnownDatesToRows();
    } catch (err) {
        console.warn('Lỗi tra cứu Date theo LOT từ tồn kho:', err);
    }
}

function openBatchLotPackagingDropdown(inputEl, { filterByInput = false } = {}) {
    if (!inputEl) return;
    const tr = inputEl.closest('tr.batch-lot-row');
    const field = inputEl.dataset.field;
    if (!tr || (field !== 'dong_goi' && field !== 'dong_goi_nho')) return;

    const oppositeField = field === 'dong_goi' ? 'dong_goi_nho' : 'dong_goi';
    const oppositeVal = (tr.querySelector(`input[data-field="${oppositeField}"]`)?.value || '').trim().toLowerCase();
    const query = filterByInput ? (inputEl.value || '').trim().toLowerCase() : '';

    const suggestions = PACKAGING_UNIT_PRESETS
        .filter(u => {
            const ul = u.toLowerCase();
            if (oppositeVal && ul === oppositeVal) return false;
            if (query && !ul.includes(query)) return false;
            return true;
        })
        .map(u => ({ value: u }));

    if (suggestions.length === 0) {
        closeActiveAutocompletePopover();
        return;
    }

    openAutocomplete(inputEl, suggestions, {
        fixed: true,
        valueKey: 'value',
        minWidth: Math.max(inputEl.offsetWidth || 0, 145),
        maxWidth: 220,
        customStyles: { maxHeight: '210px', overflowY: 'auto' },
        customHtml: (item) => `<div class="flex items-center gap-2 pointer-events-none"><span class="inline-flex items-center text-[#0a6ed1]">${getPackagingIconSvg(item.value, 'w-3.5 h-3.5')}</span><span class="text-xs font-medium text-slate-800">${item.value}</span></div>`,
        onSelect: (val) => {
            inputEl.value = val;
            syncBatchLotRowCalc(tr, field);
        }
    });
}

async function openBatchLotModal() {
    const loaiDon = document.getElementById('don-hang-modal-loai-don')?.value;
    if (loaiDon !== 'Nhap') {
        showToast('Tính năng nhập LOT mới hàng loạt chỉ khả dụng cho đơn Nhập.', 'info');
        return;
    }

    const modal = document.getElementById('don-hang-batch-lot-modal');
    if (!modal) return;

    // Reset lại vị trí của modal content về giữa màn hình
    const contentEl = modal.querySelector('.batch-lot-modal-content');
    const headerEl = modal.querySelector('#batch-lot-header');
    if (contentEl) {
        contentEl.style.position = '';
        contentEl.style.margin = '';
        contentEl.style.left = '';
        contentEl.style.top = '';
        contentEl.style.transform = '';
        if (headerEl) {
            makeBatchLotModalDraggable(contentEl, headerEl);
        }
    }

    // Lấy danh sách các vật tư hiện có trong đơn hàng
    const currentItems = chiTietItems.filter(i => i && (i.ma_vt || i.lot));
    let rowsData = [];

    if (currentItems.length > 0) {
        rowsData = currentItems.map(item => {
            const eaNum = parsePositiveNumber(item.quy_cach);
            const eaNhoNum = parsePositiveNumber(item.quy_cach_nho);
            const ycVal = (item.yc_sl !== undefined && item.yc_sl !== null && item.yc_sl !== '') ? item.yc_sl : '';
            const boxVal = (item.box_qty !== undefined && item.box_qty !== null && item.box_qty !== '')
                ? item.box_qty
                : (eaNum !== null && ycVal !== '' ? computeBoxFromYc(ycVal, eaNum) : '');
            return {
                itemId: item.id,
                ma_vt: item.ma_vt || '',
                ten_vt: item.ten_vt || '',
                lot: item.lot || '',
                date: item.date || '',
                yc_sl: ycVal,
                quy_cach: eaNum !== null ? eaNum : '',
                box_qty: boxVal,
                dong_goi: item.dong_goi || '',
                quy_cach_nho: eaNhoNum !== null ? eaNhoNum : '',
                dong_goi_nho: item.dong_goi_nho || '',
                hadDbEa: Boolean(item._hadDbEa),
                eaDirty: Boolean(item._eaDirty),
                dgDirty: Boolean(item._dgDirty),
                eaNhoDirty: Boolean(item._eaNhoDirty),
                dgNhoDirty: Boolean(item._dgNhoDirty),
                dbEa: item._dbEa ?? null,
                dbDongGoi: item._dbDongGoi || '',
                dbEaNho: item._dbEaNho ?? null,
                dbDongGoiNho: item._dbDongGoiNho || '',
                isNewLot: !!item.isNewLot,
                initialLot: item.lot || '',
                initialDate: item.date || ''
            };
        });
    } else {
        // Nếu chưa có vật tư nào, tạo 5 dòng trống cho người dùng dán hoặc nhập
        for (let i = 0; i < 5; i++) {
            rowsData.push({
                itemId: '',
                ma_vt: '',
                ten_vt: '',
                lot: '',
                date: '',
                yc_sl: '',
                quy_cach: '',
                box_qty: '',
                dong_goi: '',
                quy_cach_nho: '',
                dong_goi_nho: '',
                hadDbEa: false,
                eaDirty: false,
                dgDirty: false,
                eaNhoDirty: false,
                dgNhoDirty: false,
                dbEa: null,
                dbDongGoi: '',
                dbEaNho: null,
                dbDongGoiNho: '',
                isNewLot: false,
                initialLot: '',
                initialDate: ''
            });
        }
    }

    seedBatchLotDateCacheFromChiTiet();
    renderBatchLotTable(rowsData);
    modal.classList.remove('hidden');

    // Tự động tìm nạp tên vật tư & quy cách (EA) nếu có mã VT bị thiếu
    const missingMaVts = [...new Set(rowsData.filter(r => r.ma_vt && (!r.ten_vt || r.ten_vt === 'Đang tải...' || !r.quy_cach)).map(r => r.ma_vt))];
    if (missingMaVts.length > 0) {
        lookupBatchTenVt(missingMaVts);
    }
    applyBatchLotKnownDatesToRows();
    lookupBatchLotDatesFromDb();

    // Tự động focus vào ô thích hợp
    setTimeout(() => {
        const firstRow = modal.querySelector('tbody tr:first-child');
        if (!firstRow) return;
        const lotInput = firstRow.querySelector('input[data-field="lot"]');
        const maVtInput = firstRow.querySelector('input[data-field="ma_vt"]');
        if (maVtInput && maVtInput.value.trim() && lotInput) {
            lotInput.focus();
            lotInput.select?.();
        } else if (maVtInput) {
            maVtInput.focus();
            maVtInput.select?.();
        }
    }, 100);
}

function closeBatchLotModal() {
    closeActiveAutocompletePopover();
    const modal = document.getElementById('don-hang-batch-lot-modal');
    if (modal) modal.classList.add('hidden');
}

function makeBatchLotModalDraggable(modalContentEl, handleEl) {
    if (!modalContentEl || !handleEl || handleEl._isDraggableInit) return;
    handleEl._isDraggableInit = true;

    let isDragging = false;
    let startX = 0, startY = 0;
    let initialLeft = 0, initialTop = 0;

    handleEl.addEventListener('mousedown', (e) => {
        if (e.target.closest('button') || e.target.closest('input')) return;

        isDragging = true;
        startX = e.clientX;
        startY = e.clientY;

        const rect = modalContentEl.getBoundingClientRect();
        initialLeft = rect.left;
        initialTop = rect.top;

        modalContentEl.style.position = 'fixed';
        modalContentEl.style.margin = '0';
        modalContentEl.style.left = `${initialLeft}px`;
        modalContentEl.style.top = `${initialTop}px`;
        modalContentEl.style.transform = 'none';

        const onMouseMove = (moveEvent) => {
            if (!isDragging) return;
            const deltaX = moveEvent.clientX - startX;
            const deltaY = moveEvent.clientY - startY;

            let newLeft = initialLeft + deltaX;
            let newTop = initialTop + deltaY;

            const maxLeft = Math.max(10, window.innerWidth - modalContentEl.offsetWidth - 10);
            const maxTop = Math.max(10, window.innerHeight - modalContentEl.offsetHeight - 10);
            newLeft = Math.max(10, Math.min(newLeft, maxLeft));
            newTop = Math.max(10, Math.min(newTop, maxTop));

            modalContentEl.style.left = `${newLeft}px`;
            modalContentEl.style.top = `${newTop}px`;
        };

        const onMouseUp = () => {
            isDragging = false;
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);
        };

        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
    });
}

function getBatchLotBadgeInfo(lot, isNew, initialLot, initialIsNew) {
    const cleanLot = (lot || '').trim().toUpperCase();
    if (!cleanLot) {
        return {
            text: '',
            badgeClass: 'hidden',
            isNew: false,
            inputClass: 'border-slate-300 bg-white text-slate-800'
        };
    }
    const isActuallyNew = isNew || (initialLot && cleanLot !== initialLot) || (!initialLot && cleanLot) || initialIsNew;
    if (isActuallyNew) {
        return {
            text: '',
            badgeClass: 'hidden',
            isNew: true,
            inputClass: 'border-2 border-amber-500 bg-amber-50 text-amber-950 font-bold'
        };
    } else {
        return {
            text: '',
            badgeClass: 'hidden',
            isNew: false,
            inputClass: 'border-blue-400 bg-white text-slate-800 font-semibold'
        };
    }
}

function updateBatchLotRowStatus(tr) {
    if (!tr) return;
    const lotInput = tr.querySelector('input[data-field="lot"]');
    const badgeEl = tr.querySelector('.batch-lot-badge');
    if (!lotInput || !badgeEl) return;

    const lotVal = (lotInput.value || '').trim().toUpperCase();
    const initialLot = (tr.dataset.initialLot || '').trim().toUpperCase();
    const initialIsNew = tr.dataset.initialIsNew === 'true';
    const isNew = tr.dataset.isNew === 'true';

    const info = getBatchLotBadgeInfo(lotVal, isNew, initialLot, initialIsNew);
    tr.dataset.isNew = info.isNew ? 'true' : 'false';

    badgeEl.textContent = info.text;
    badgeEl.className = `batch-lot-badge absolute right-1 px-1 py-0.5 text-[9px] font-black rounded uppercase pointer-events-none select-none ${info.badgeClass}`;

    lotInput.className = `batch-lot-input batch-lot-lot-input w-full p-1 border rounded focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none font-mono uppercase text-xs transition-all pr-16 ${info.inputClass}`;

    updateBatchLotCount();
}

function renderBatchLotTable(rowsData) {
    const tbody = document.getElementById('batch-lot-table-body');
    if (!tbody) return;

    tbody.innerHTML = rowsData.map((row, index) => createBatchLotRowHtml(row, index)).join('');
    updateBatchLotCount();
}

function createBatchLotRowHtml(row, index) {
    const badgeInfo = getBatchLotBadgeInfo(row.lot, row.isNewLot, row.initialLot, row.isNewLot);
    const escAttr = (v) => String(v ?? '').replace(/"/g, '&quot;');
    const eaNum = parsePositiveNumber(row.quy_cach);
    const eaVal = eaNum !== null ? eaNum : '';
    const dgVal = String(row.dong_goi || '').trim();
    const eaNhoNum = parsePositiveNumber(row.quy_cach_nho);
    const eaNhoVal = eaNhoNum !== null ? eaNhoNum : '';
    const dgNhoVal = String(row.dong_goi_nho || '').trim();
    const ycVal = (row.yc_sl !== undefined && row.yc_sl !== null && row.yc_sl !== '') ? row.yc_sl : '';
    const boxVal = (row.box_qty !== undefined && row.box_qty !== null && row.box_qty !== '')
        ? row.box_qty
        : (eaNum !== null && ycVal !== '' ? computeBoxFromYc(ycVal, eaNum) : '');
    const isMissingEa = Boolean(row.ma_vt && eaNum === null);
    const isInvalidEaNho = Boolean(eaNhoNum !== null && (eaNum === null || eaNhoNum >= eaNum));
    const isDupDg = isDuplicatePackagingUnit(dgVal, dgNhoVal);
    const eaInputCls = isMissingEa
        ? 'border-amber-400 bg-amber-50 text-amber-900 font-semibold'
        : 'border-slate-300 text-slate-800 font-semibold';
    const eaNhoInputCls = isInvalidEaNho
        ? 'border-rose-400 bg-rose-50 text-rose-700 font-semibold'
        : 'border-teal-200 bg-teal-50/40 text-teal-800 font-semibold';
    const dgNhoInputCls = isDupDg
        ? 'border-rose-400 bg-rose-50 text-rose-700 font-semibold'
        : 'border-teal-200 bg-teal-50/40 text-teal-800 font-medium';
    const innerHint = (eaNhoNum !== null && ycVal !== '' && Number(ycVal) > 0)
        ? ` (= ${computeBoxFromYc(Number(ycVal), eaNhoNum)} ${dgNhoVal || 'Hộp'})`
        : '';
    return `
        <tr data-item-id="${escAttr(row.itemId || '')}" 
            data-index="${index}" 
            data-initial-lot="${escAttr(row.initialLot || '')}" 
            data-initial-is-new="${row.isNewLot ? 'true' : 'false'}" 
            data-is-new="${badgeInfo.isNew ? 'true' : 'false'}" 
            data-dong-goi="${escAttr(dgVal)}"
            data-had-db-ea="${row.hadDbEa ? 'true' : 'false'}"
            data-ea-dirty="${row.eaDirty ? 'true' : 'false'}"
            data-dg-dirty="${row.dgDirty ? 'true' : 'false'}"
            data-ea-nho-dirty="${row.eaNhoDirty ? 'true' : 'false'}"
            data-dg-nho-dirty="${row.dgNhoDirty ? 'true' : 'false'}"
            data-db-ea="${row.dbEa !== null && row.dbEa !== undefined ? row.dbEa : ''}"
            data-db-dong-goi="${escAttr(row.dbDongGoi || '')}"
            data-db-ea-nho="${row.dbEaNho !== null && row.dbEaNho !== undefined ? row.dbEaNho : ''}"
            data-db-dong-goi-nho="${escAttr(row.dbDongGoiNho || '')}"
            class="batch-lot-row hover:bg-slate-50/80 transition-colors">
            <td class="p-1 border border-slate-200 text-center font-semibold text-slate-500 bg-slate-50/50 batch-lot-stt select-none text-xs">${index + 1}</td>
            <td class="p-1 border border-slate-200">
                <input type="text" data-field="ma_vt" value="${escAttr(row.ma_vt || '')}" placeholder="Mã VT" 
                    class="batch-lot-input w-full p-1 border border-slate-300 rounded focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none font-mono font-semibold text-slate-800 text-xs transition-all">
            </td>
            <td class="p-1 border border-slate-200 text-slate-700 font-medium text-xs break-words batch-lot-ten-vt" title="${escAttr(row.ten_vt || '')}">
                <div class="line-clamp-2">${row.ten_vt || '—'}</div>
            </td>
            <td class="p-1 border border-slate-200">
                <div class="relative flex items-center">
                    <input type="text" data-field="lot" value="${escAttr(row.lot || '')}" placeholder="LOT..." 
                        class="batch-lot-input batch-lot-lot-input w-full p-1 border rounded focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none font-mono uppercase text-xs transition-all pr-16 ${badgeInfo.inputClass}">
                    <span class="batch-lot-badge absolute right-1 px-1 py-0.5 text-[9px] font-black rounded uppercase pointer-events-none select-none ${badgeInfo.badgeClass}">${badgeInfo.text}</span>
                </div>
            </td>
            <td class="p-1 border border-slate-200">
                <input type="text" data-field="date" value="${escAttr(row.date || '')}" placeholder="dd/mm/yyyy" maxlength="10" 
                    class="batch-lot-input w-full p-1 border border-slate-300 rounded focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none font-medium text-slate-800 text-xs transition-all">
            </td>
            <td class="p-1 border border-slate-200">
                <input type="number" step="any" data-field="yc_sl" min="0" value="${ycVal}" placeholder="Y/c"
                    class="batch-lot-input w-full p-1 border border-slate-300 rounded focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none text-center font-bold text-slate-800 text-xs transition-all">
            </td>
            <td class="p-1 border border-slate-200">
                <input type="number" step="any" data-field="quy_cach" min="0" value="${eaVal}" placeholder="EA" title="${isMissingEa ? 'Chưa có EA — nhập để lưu vào bảng Sản phẩm (mặc định Hộp)' : `Quy cách ngoài (EA/${dgVal || 'Hộp'})`}"
                    class="batch-lot-input batch-lot-ea-input w-full p-1 border rounded focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none text-center text-xs transition-all ${eaInputCls}">
            </td>
            <td class="p-1 border border-slate-200">
                <input type="number" step="any" data-field="box_qty" min="0" value="${boxVal}" placeholder="Box" title="${escAttr(`Số lượng ${dgVal || 'Hộp'} (= Y/c ÷ EA)${innerHint}`)}"
                    class="batch-lot-input w-full p-1 border border-slate-300 rounded focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none text-center font-semibold text-blue-700 text-xs transition-all">
            </td>
            <td class="p-1 border border-slate-200">
                <input type="text" data-field="dong_goi" autocomplete="off" value="${escAttr(dgVal)}" placeholder="Hộp/Thùng" title="Đơn vị đóng gói ngoài (Thùng, Hộp, Gói...)"
                    class="batch-lot-input batch-lot-dg-input w-full p-1 border border-slate-300 rounded focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none text-center font-medium text-slate-700 text-xs transition-all">
            </td>
            <td class="p-1 border border-slate-200 bg-teal-50/20">
                <input type="number" step="any" data-field="quy_cach_nho" min="0" value="${eaNhoVal}" placeholder="—" title="${isInvalidEaNho ? 'QC nhỏ phải nhỏ hơn EA ngoài' : `Quy cách cấp nhỏ bên trong (để trống nếu chỉ 1 cấp)${innerHint}`}"
                    class="batch-lot-input batch-lot-ea-nho-input w-full p-1 border rounded focus:border-teal-500 focus:ring-1 focus:ring-teal-500 outline-none text-center text-xs transition-all ${eaNhoInputCls}">
            </td>
            <td class="p-1 border border-slate-200 bg-teal-50/20">
                <input type="text" data-field="dong_goi_nho" autocomplete="off" value="${escAttr(dgNhoVal)}" placeholder="—" title="${isDupDg ? `ĐG nhỏ ("${dgNhoVal}") không được trùng với ĐG ngoài ("${dgVal}")` : 'Đơn vị cấp nhỏ (Hộp, Gói, Vỉ... — không được trùng ĐG ngoài)'}"
                    class="batch-lot-input batch-lot-dg-nho-input w-full p-1 border rounded focus:border-teal-500 focus:ring-1 focus:ring-teal-500 outline-none text-center text-xs transition-all ${dgNhoInputCls}">
            </td>
            <td class="p-1 border border-slate-200 text-center">
                <button type="button" class="batch-lot-del-row-btn text-slate-400 hover:text-rose-600 p-0.5 rounded hover:bg-rose-50 text-sm font-bold transition-colors" title="Xóa dòng">&times;</button>
            </td>
        </tr>
    `;
}

function updateBatchLotCount() {
    const tbody = document.getElementById('batch-lot-table-body');
    const badge = document.getElementById('batch-lot-count');
    const statsEl = document.getElementById('batch-lot-stats');
    if (!tbody || !badge) return;
    const rows = tbody.querySelectorAll('tr.batch-lot-row');
    badge.textContent = rows.length;

    let newCount = 0;
    rows.forEach((r, idx) => {
        r.dataset.index = idx;
        const sttCell = r.querySelector('.batch-lot-stt');
        if (sttCell) sttCell.textContent = idx + 1;
        const lotVal = (r.querySelector('input[data-field="lot"]')?.value || '').trim();
        if (lotVal && r.dataset.isNew === 'true') {
            newCount++;
        }
    });

    if (statsEl) {
        if (rows.length > 0 && newCount > 0) {
            statsEl.innerHTML = `(<span class="text-amber-600 font-bold">${newCount} LOT mới</span>)`;
        } else {
            statsEl.innerHTML = '';
        }
    }
}

function addBatchLotRow(data = {}) {
    const tbody = document.getElementById('batch-lot-table-body');
    if (!tbody) return null;
    const currentRows = tbody.querySelectorAll('tr.batch-lot-row');
    const index = currentRows.length;
    const rowObj = {
        itemId: data.itemId || '',
        ma_vt: data.ma_vt || '',
        ten_vt: data.ten_vt || '',
        lot: data.lot || '',
        date: data.date || '',
        yc_sl: (data.yc_sl !== undefined && data.yc_sl !== null) ? data.yc_sl : '',
        quy_cach: (data.quy_cach !== undefined && data.quy_cach !== null) ? data.quy_cach : '',
        box_qty: (data.box_qty !== undefined && data.box_qty !== null) ? data.box_qty : '',
        dong_goi: data.dong_goi || '',
        quy_cach_nho: (data.quy_cach_nho !== undefined && data.quy_cach_nho !== null) ? data.quy_cach_nho : '',
        dong_goi_nho: data.dong_goi_nho || '',
        hadDbEa: Boolean(data.hadDbEa),
        eaDirty: Boolean(data.eaDirty),
        dgDirty: Boolean(data.dgDirty),
        eaNhoDirty: Boolean(data.eaNhoDirty),
        dgNhoDirty: Boolean(data.dgNhoDirty),
        dbEa: data.dbEa ?? null,
        dbDongGoi: data.dbDongGoi || '',
        dbEaNho: data.dbEaNho ?? null,
        dbDongGoiNho: data.dbDongGoiNho || '',
        isNewLot: !!data.isNewLot,
        initialLot: data.initialLot || data.lot || ''
    };
    const tempWrap = document.createElement('tbody');
    tempWrap.innerHTML = createBatchLotRowHtml(rowObj, index).trim();
    const tr = tempWrap.firstElementChild;
    tbody.appendChild(tr);
    updateBatchLotCount();
    return tr;
}

function updateBatchLotEaHighlight(tr) {
    if (!tr) return;
    const maVtVal = (tr.querySelector('input[data-field="ma_vt"]')?.value || '').trim();
    const eaInp = tr.querySelector('input[data-field="quy_cach"]');
    const boxInp = tr.querySelector('input[data-field="box_qty"]');
    const ycInp = tr.querySelector('input[data-field="yc_sl"]');
    const dgInp = tr.querySelector('input[data-field="dong_goi"]');
    const eaNhoInp = tr.querySelector('input[data-field="quy_cach_nho"]');
    const dgNhoInp = tr.querySelector('input[data-field="dong_goi_nho"]');
    if (!eaInp) return;

    const eaNum = parsePositiveNumber(eaInp.value);
    const eaNhoNum = eaNhoInp ? parsePositiveNumber(eaNhoInp.value) : null;
    const dgVal = (dgInp ? dgInp.value : (tr.dataset.dongGoi || '')).trim();
    const dgNhoVal = (dgNhoInp ? dgNhoInp.value : '').trim();
    const ycNum = ycInp ? parseOptionalNumber(ycInp.value) : null;
    tr.dataset.dongGoi = dgVal;

    const isMissingEa = Boolean(maVtVal && eaNum === null);
    eaInp.className = `batch-lot-input batch-lot-ea-input w-full p-1 border rounded focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none text-center text-xs transition-all ${isMissingEa ? 'border-amber-400 bg-amber-50 text-amber-900 font-semibold' : 'border-slate-300 text-slate-800 font-semibold'}`;
    eaInp.title = isMissingEa
        ? 'Chưa có EA — nhập để lưu vào bảng Sản phẩm (mặc định Hộp)'
        : `Quy cách ngoài (EA/${dgVal || 'Hộp'})`;

    const innerHint = (eaNhoNum !== null && ycNum !== null && ycNum > 0)
        ? ` (= ${computeBoxFromYc(ycNum, eaNhoNum)} ${dgNhoVal || 'Hộp'})`
        : '';
    if (boxInp) {
        boxInp.title = `Số lượng ${dgVal || 'Hộp'} (= Y/c ÷ EA)${innerHint}`;
    }
    if (eaNhoInp) {
        const isInvalidEaNho = Boolean(eaNhoNum !== null && (eaNum === null || eaNhoNum >= eaNum));
        eaNhoInp.className = `batch-lot-input batch-lot-ea-nho-input w-full p-1 border rounded focus:border-teal-500 focus:ring-1 focus:ring-teal-500 outline-none text-center text-xs transition-all ${isInvalidEaNho ? 'border-rose-400 bg-rose-50 text-rose-700 font-semibold' : 'border-teal-200 bg-teal-50/40 text-teal-800 font-semibold'}`;
        eaNhoInp.title = isInvalidEaNho
            ? 'QC nhỏ phải nhỏ hơn EA ngoài'
            : `Quy cách cấp nhỏ bên trong (để trống nếu chỉ 1 cấp)${innerHint}`;
    }
    if (dgNhoInp) {
        const isDupDg = isDuplicatePackagingUnit(dgVal, dgNhoVal);
        dgNhoInp.className = `batch-lot-input batch-lot-dg-nho-input w-full p-1 border rounded focus:border-teal-500 focus:ring-1 focus:ring-teal-500 outline-none text-center text-xs transition-all ${isDupDg ? 'border-rose-400 bg-rose-50 text-rose-700 font-semibold' : 'border-teal-200 bg-teal-50/40 text-teal-800 font-medium'}`;
        dgNhoInp.title = isDupDg
            ? `ĐG nhỏ ("${dgNhoVal}") không được trùng với ĐG ngoài ("${dgVal}")`
            : 'Đơn vị cấp nhỏ (Hộp, Gói, Vỉ... — không được trùng ĐG ngoài)';
    }
}

function syncBatchLotRowCalc(tr, changedField) {
    if (!tr) return;
    const ycInp = tr.querySelector('input[data-field="yc_sl"]');
    const eaInp = tr.querySelector('input[data-field="quy_cach"]');
    const boxInp = tr.querySelector('input[data-field="box_qty"]');
    const dgInp = tr.querySelector('input[data-field="dong_goi"]');
    const eaNhoInp = tr.querySelector('input[data-field="quy_cach_nho"]');
    const dgNhoInp = tr.querySelector('input[data-field="dong_goi_nho"]');
    if (!ycInp || !eaInp || !boxInp) return;

    const ycNum = parseOptionalNumber(ycInp.value);
    const eaNum = parsePositiveNumber(eaInp.value);
    const boxNum = parseOptionalNumber(boxInp.value);
    const dgVal = (dgInp ? dgInp.value : (tr.dataset.dongGoi || '')).trim();
    const eaNhoNum = eaNhoInp ? parsePositiveNumber(eaNhoInp.value) : null;
    const dgNhoVal = (dgNhoInp ? dgNhoInp.value : '').trim();

    const propagateToSameMaVt = (updater) => {
        const maVtKey = (tr.querySelector('input[data-field="ma_vt"]')?.value || '').trim().toUpperCase();
        const tbody = tr.parentElement;
        if (!maVtKey || !tbody) return;
        tbody.querySelectorAll('tr.batch-lot-row').forEach(otherTr => {
            if (otherTr === tr) return;
            const otherKey = (otherTr.querySelector('input[data-field="ma_vt"]')?.value || '').trim().toUpperCase();
            if (otherKey !== maVtKey) return;
            updater(otherTr);
            updateBatchLotEaHighlight(otherTr);
        });
    };

    if (changedField === 'yc_sl') {
        if (ycNum === null) {
            boxInp.value = '';
        } else if (eaNum !== null) {
            boxInp.value = computeBoxFromYc(ycNum, eaNum);
        }
        updateBatchLotEaHighlight(tr);
    } else if (changedField === 'box_qty') {
        if (boxNum !== null && eaNum !== null) {
            ycInp.value = computeYcFromBox(boxNum, eaNum);
        }
        updateBatchLotEaHighlight(tr);
    } else if (changedField === 'quy_cach') {
        tr.dataset.eaDirty = 'true';
        if (eaNum !== null && !dgVal) {
            tr.dataset.dongGoi = 'Hộp';
            if (dgInp) dgInp.value = 'Hộp';
        }
        updateBatchLotEaHighlight(tr);
        if (eaNum !== null) {
            if (ycNum !== null && ycNum > 0) {
                boxInp.value = computeBoxFromYc(ycNum, eaNum);
            } else if (boxNum !== null && boxNum > 0) {
                ycInp.value = computeYcFromBox(boxNum, eaNum);
            }
        } else {
            boxInp.value = '';
        }
        const activeDg = (dgInp ? dgInp.value : tr.dataset.dongGoi || '').trim();
        propagateToSameMaVt(otherTr => {
            const otherEa = otherTr.querySelector('input[data-field="quy_cach"]');
            const otherYc = otherTr.querySelector('input[data-field="yc_sl"]');
            const otherBox = otherTr.querySelector('input[data-field="box_qty"]');
            const otherDg = otherTr.querySelector('input[data-field="dong_goi"]');
            if (!otherEa || !otherYc || !otherBox) return;
            otherEa.value = eaNum !== null ? eaNum : '';
            otherTr.dataset.eaDirty = 'true';
            if (eaNum !== null && activeDg && (!otherDg || !otherDg.value.trim())) {
                otherTr.dataset.dongGoi = activeDg;
                if (otherDg) otherDg.value = activeDg;
            }
            const oYc = parseOptionalNumber(otherYc.value);
            const oBox = parseOptionalNumber(otherBox.value);
            if (eaNum !== null) {
                if (oYc !== null && oYc > 0) otherBox.value = computeBoxFromYc(oYc, eaNum);
                else if (oBox !== null && oBox > 0) otherYc.value = computeYcFromBox(oBox, eaNum);
            } else {
                otherBox.value = '';
            }
        });
    } else if (changedField === 'dong_goi') {
        tr.dataset.dgDirty = 'true';
        tr.dataset.dongGoi = dgVal;
        updateBatchLotEaHighlight(tr);
        if (isDuplicatePackagingUnit(dgVal, dgNhoVal)) {
            showToast(`ĐG ngoài ("${dgVal}") không được trùng với ĐG nhỏ ("${dgNhoVal}").`, 'error');
        }
        propagateToSameMaVt(otherTr => {
            const otherDg = otherTr.querySelector('input[data-field="dong_goi"]');
            if (otherDg) otherDg.value = dgVal;
            otherTr.dataset.dongGoi = dgVal;
            otherTr.dataset.dgDirty = 'true';
        });
    } else if (changedField === 'quy_cach_nho') {
        tr.dataset.eaNhoDirty = 'true';
        let syncedDgNho = dgNhoVal;
        if (eaNhoNum !== null && !syncedDgNho && dgNhoInp) {
            syncedDgNho = getDefaultInnerPackagingUnit(dgVal, eaNhoNum);
            if (syncedDgNho) dgNhoInp.value = syncedDgNho;
        } else if (eaNhoNum === null && tr.dataset.dgNhoDirty !== 'true' && dgNhoInp) {
            syncedDgNho = '';
            dgNhoInp.value = '';
        }
        updateBatchLotEaHighlight(tr);
        propagateToSameMaVt(otherTr => {
            const otherEaNho = otherTr.querySelector('input[data-field="quy_cach_nho"]');
            const otherDgNho = otherTr.querySelector('input[data-field="dong_goi_nho"]');
            if (otherEaNho) otherEaNho.value = eaNhoNum !== null ? eaNhoNum : '';
            otherTr.dataset.eaNhoDirty = 'true';
            if (otherDgNho) {
                if (eaNhoNum !== null && !otherDgNho.value.trim() && syncedDgNho) otherDgNho.value = syncedDgNho;
                else if (eaNhoNum === null && otherTr.dataset.dgNhoDirty !== 'true') otherDgNho.value = '';
            }
        });
    } else if (changedField === 'dong_goi_nho') {
        tr.dataset.dgNhoDirty = 'true';
        updateBatchLotEaHighlight(tr);
        if (isDuplicatePackagingUnit(dgVal, dgNhoVal)) {
            showToast(`ĐG nhỏ ("${dgNhoVal}") không được trùng với ĐG ngoài ("${dgVal}").`, 'error');
        }
        propagateToSameMaVt(otherTr => {
            const otherDgNho = otherTr.querySelector('input[data-field="dong_goi_nho"]');
            if (otherDgNho) otherDgNho.value = dgNhoVal;
            otherTr.dataset.dgNhoDirty = 'true';
        });
    }
}

async function lookupBatchTenVt(maVtList) {
    if (!maVtList || maVtList.length === 0) return;
    try {
        const uniqueRaws = [...new Set(maVtList.map(v => (v || '').trim()).filter(Boolean))];
        if (uniqueRaws.length === 0) return;
        const candidates = [...new Set([...uniqueRaws, ...uniqueRaws.map(v => v.toUpperCase())])];
        const { data: initialList } = await sb.from('san_pham').select('ma_vt, ten_vt, phu_trach, nganh, quy_cach, dong_goi, quy_cach_nho, dong_goi_nho').in('ma_vt', candidates);
        let spList = initialList || [];
        const matchedKeys = new Set(spList.map(s => (s.ma_vt || '').trim().toUpperCase()));
        const unmatched = uniqueRaws.filter(raw => !matchedKeys.has(raw.toUpperCase()));
        if (unmatched.length > 0) {
            const fbRes = await Promise.all(unmatched.map(raw =>
                sb.from('san_pham').select('ma_vt, ten_vt, phu_trach, nganh, quy_cach, dong_goi, quy_cach_nho, dong_goi_nho').ilike('ma_vt', raw)
            ));
            fbRes.forEach(res => {
                if (res?.data?.length) spList = spList.concat(res.data);
            });
        }
        const map = new Map();
        spList.forEach(s => {
            const k = (s.ma_vt || '').trim().toUpperCase();
            if (!map.has(k)) map.set(k, s);
        });
        const tbody = document.getElementById('batch-lot-table-body');
        if (!tbody) return;
        tbody.querySelectorAll('tr.batch-lot-row').forEach(row => {
            const maVtInput = row.querySelector('input[data-field="ma_vt"]');
            const tenVtDiv = row.querySelector('.batch-lot-ten-vt div');
            const eaInp = row.querySelector('input[data-field="quy_cach"]');
            const ycInp = row.querySelector('input[data-field="yc_sl"]');
            const boxInp = row.querySelector('input[data-field="box_qty"]');
            const dgInp = row.querySelector('input[data-field="dong_goi"]');
            const eaNhoInp = row.querySelector('input[data-field="quy_cach_nho"]');
            const dgNhoInp = row.querySelector('input[data-field="dong_goi_nho"]');
            if (!maVtInput) return;
            const key = maVtInput.value.trim().toUpperCase();
            if (!key) return;
            if (map.has(key)) {
                const matchedSp = map.get(key);
                maVtInput.value = matchedSp.ma_vt;
                if (tenVtDiv) {
                    tenVtDiv.textContent = matchedSp.ten_vt;
                    row.querySelector('.batch-lot-ten-vt').title = matchedSp.ten_vt;
                }
                const dbEa = parsePositiveNumber(matchedSp.quy_cach);
                const dbDg = (matchedSp.dong_goi !== null && matchedSp.dong_goi !== undefined) ? String(matchedSp.dong_goi).trim() : '';
                const dbEaNho = parsePositiveNumber(matchedSp.quy_cach_nho);
                const dbDgNho = (matchedSp.dong_goi_nho !== null && matchedSp.dong_goi_nho !== undefined) ? String(matchedSp.dong_goi_nho).trim() : '';
                row.dataset.hadDbEa = dbEa !== null ? 'true' : 'false';
                row.dataset.dbEa = dbEa !== null ? String(dbEa) : '';
                row.dataset.dbDongGoi = dbDg;
                row.dataset.dbEaNho = dbEaNho !== null ? String(dbEaNho) : '';
                row.dataset.dbDongGoiNho = dbDgNho;
                if (row.dataset.dgDirty !== 'true') {
                    if (dbDg) {
                        row.dataset.dongGoi = dbDg;
                        if (dgInp) dgInp.value = dbDg;
                    }
                }
                if (eaInp && row.dataset.eaDirty !== 'true') {
                    eaInp.value = dbEa !== null ? dbEa : '';
                }
                if (eaNhoInp && row.dataset.eaNhoDirty !== 'true') {
                    eaNhoInp.value = dbEaNho !== null ? dbEaNho : '';
                }
                if (dgNhoInp && row.dataset.dgNhoDirty !== 'true') {
                    dgNhoInp.value = dbDgNho;
                }
                const activeEa = parsePositiveNumber(eaInp?.value);
                if (activeEa !== null && ycInp && boxInp) {
                    const ycNum = parseOptionalNumber(ycInp.value);
                    const boxNum = parseOptionalNumber(boxInp.value);
                    if (ycNum !== null && ycNum > 0) {
                        boxInp.value = computeBoxFromYc(ycNum, activeEa);
                    } else if (boxNum !== null && boxNum > 0) {
                        ycInp.value = computeYcFromBox(boxNum, activeEa);
                    }
                }
            }
            updateBatchLotEaHighlight(row);
        });
    } catch (e) {
        console.error("Lỗi tra cứu tên vật tư hàng loạt:", e);
    }
}

async function handleBatchLotPaste(e) {
    const targetInput = e.target;
    if (!targetInput || !targetInput.classList.contains('batch-lot-input')) return;

    e.preventDefault();
    const pasteData = e.clipboardData.getData('text');
    let lines = pasteData.split(/\r?\n/).map(l => l.trimEnd());
    if (lines.length > 0 && lines[lines.length - 1].trim() === '') {
        lines.pop();
    }
    if (lines.length === 0) return;

    const tbody = document.getElementById('batch-lot-table-body');
    let rows = Array.from(tbody.querySelectorAll('tr.batch-lot-row'));
    const startRow = targetInput.closest('tr.batch-lot-row');
    const startRowIndex = rows.indexOf(startRow);
    const startField = targetInput.dataset.field; // 'ma_vt', 'lot', 'date', 'yc_sl', 'quy_cach', 'box_qty', 'dong_goi', 'quy_cach_nho', 'dong_goi_nho'

    const fieldsMap = ['ma_vt', 'lot', 'date', 'yc_sl', 'quy_cach', 'box_qty', 'dong_goi', 'quy_cach_nho', 'dong_goi_nho'];
    let startColIndex = fieldsMap.indexOf(startField);
    if (startColIndex === -1) startColIndex = 1; // Default to lot

    const sampleCells = lines[0].split('\t');
    let isFullExcelPaste = false;

    // Nếu dán vào ô Mã VT và có >= 5 cột: [Mã VT, Tên VT, LOT, Date, Y/c(SL), (EA?), (Box?), (ĐG?), (QC nhỏ?), (ĐG nhỏ?)]
    if (startField === 'ma_vt' && sampleCells.length >= 5) {
        isFullExcelPaste = true;
    }

    const newMaVtsToCheck = [];

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!line.trim()) continue;
        const targetIndex = startRowIndex + i;

        if (targetIndex >= rows.length) {
            const newTr = addBatchLotRow();
            rows.push(newTr);
        }

        const currentRow = rows[targetIndex];
        const cells = line.split('\t').map(c => c.trim());

        if (isFullExcelPaste) {
            const maVtInp = currentRow.querySelector('input[data-field="ma_vt"]');
            const tenVtDiv = currentRow.querySelector('.batch-lot-ten-vt div');
            const lotInp = currentRow.querySelector('input[data-field="lot"]');
            const dateInp = currentRow.querySelector('input[data-field="date"]');
            const slInp = currentRow.querySelector('input[data-field="yc_sl"]');
            const eaInp = currentRow.querySelector('input[data-field="quy_cach"]');
            const boxInp = currentRow.querySelector('input[data-field="box_qty"]');
            const dgInp = currentRow.querySelector('input[data-field="dong_goi"]');
            const eaNhoInp = currentRow.querySelector('input[data-field="quy_cach_nho"]');
            const dgNhoInp = currentRow.querySelector('input[data-field="dong_goi_nho"]');

            if (maVtInp && cells[0]) {
                maVtInp.value = cells[0];
                newMaVtsToCheck.push(cells[0]);
            }
            if (tenVtDiv && cells[1]) tenVtDiv.textContent = cells[1];
            if (lotInp && cells[2]) {
                lotInp.value = cells[2].toUpperCase();
                currentRow.dataset.isNew = 'true';
            }
            if (dateInp && cells[3]) dateInp.value = normalizeDateStr(cells[3]);
            if (slInp && cells[4] !== undefined && cells[4] !== '') {
                const slNum = parseFloat(cells[4]);
                slInp.value = (!isNaN(slNum) && slNum >= 0) ? cleanDecimal(slNum) : '';
            }
            if (eaInp && cells[5] !== undefined && cells[5] !== '') {
                const eaNum = parsePositiveNumber(cells[5]);
                if (eaNum !== null) {
                    eaInp.value = eaNum;
                    currentRow.dataset.eaDirty = 'true';
                    if (!currentRow.dataset.dongGoi && !(dgInp && dgInp.value.trim())) {
                        currentRow.dataset.dongGoi = 'Hộp';
                        if (dgInp) dgInp.value = 'Hộp';
                    }
                }
            }
            if (boxInp && cells[6] !== undefined && cells[6] !== '') {
                const boxNum = parseOptionalNumber(cells[6]);
                if (boxNum !== null && boxNum >= 0) boxInp.value = cleanDecimal(boxNum);
            }
            if (dgInp && cells[7] !== undefined && cells[7] !== '') {
                dgInp.value = cells[7];
                currentRow.dataset.dongGoi = cells[7];
                currentRow.dataset.dgDirty = 'true';
            }
            if (eaNhoInp && cells[8] !== undefined && cells[8] !== '') {
                const eaNhoNum = parsePositiveNumber(cells[8]);
                if (eaNhoNum !== null) {
                    eaNhoInp.value = eaNhoNum;
                    currentRow.dataset.eaNhoDirty = 'true';
                    const activeOuter = (dgInp?.value || currentRow.dataset.dongGoi || '').trim();
                    if (dgNhoInp && !dgNhoInp.value.trim() && !(cells[9] || '').trim()) {
                        const defNho = getDefaultInnerPackagingUnit(activeOuter, eaNhoNum);
                        if (defNho) dgNhoInp.value = defNho;
                    }
                }
            }
            if (dgNhoInp && cells[9] !== undefined && cells[9] !== '') {
                dgNhoInp.value = cells[9];
                currentRow.dataset.dgNhoDirty = 'true';
            }
            syncBatchLotRowCalc(currentRow, (cells[4] !== undefined && cells[4] !== '') ? 'yc_sl' : 'box_qty');
        } else {
            let lastCalcField = null;
            for (let c = 0; c < cells.length; c++) {
                const colIdx = startColIndex + c;
                if (colIdx >= fieldsMap.length) break;
                const fieldName = fieldsMap[colIdx];
                const input = currentRow.querySelector(`input[data-field="${fieldName}"]`);
                if (!input) continue;

                let val = cells[c];
                if (fieldName === 'lot') {
                    val = val.toUpperCase();
                    currentRow.dataset.isNew = 'true';
                } else if (fieldName === 'date') {
                    val = normalizeDateStr(val);
                } else if (fieldName === 'yc_sl' || fieldName === 'box_qty') {
                    const num = parseOptionalNumber(val);
                    val = (num !== null && num >= 0) ? cleanDecimal(num) : '';
                    lastCalcField = fieldName;
                } else if (fieldName === 'quy_cach') {
                    const eaNum = parsePositiveNumber(val);
                    val = eaNum !== null ? eaNum : '';
                    if (eaNum !== null) {
                        currentRow.dataset.eaDirty = 'true';
                        const dgInp = currentRow.querySelector('input[data-field="dong_goi"]');
                        if (!currentRow.dataset.dongGoi && !(dgInp && dgInp.value.trim())) {
                            currentRow.dataset.dongGoi = 'Hộp';
                            if (dgInp) dgInp.value = 'Hộp';
                        }
                    }
                    lastCalcField = 'quy_cach';
                } else if (fieldName === 'dong_goi') {
                    currentRow.dataset.dongGoi = val;
                    currentRow.dataset.dgDirty = 'true';
                    lastCalcField = 'dong_goi';
                } else if (fieldName === 'quy_cach_nho') {
                    const eaNhoNum = parsePositiveNumber(val);
                    val = eaNhoNum !== null ? eaNhoNum : '';
                    currentRow.dataset.eaNhoDirty = 'true';
                    lastCalcField = 'quy_cach_nho';
                } else if (fieldName === 'dong_goi_nho') {
                    currentRow.dataset.dgNhoDirty = 'true';
                    lastCalcField = 'dong_goi_nho';
                } else if (fieldName === 'ma_vt') {
                    newMaVtsToCheck.push(val);
                }
                input.value = val;
            }
            if (lastCalcField) syncBatchLotRowCalc(currentRow, lastCalcField);
        }

        updateBatchLotRowStatus(currentRow);
        updateBatchLotEaHighlight(currentRow);
    }

    if (newMaVtsToCheck.length > 0) {
        await lookupBatchTenVt(newMaVtsToCheck);
    }

    // Tự động điền Date cho các LOT đã tồn tại trên bảng hoặc trong tồn kho
    applyBatchLotKnownDatesToRows();
    await lookupBatchLotDatesFromDb();

    showToast(`Đã dán dữ liệu cho ${lines.length} dòng thành công!`, 'success');
}

function handleBatchLotKeydown(e) {
    const targetInput = e.target;
    if (!targetInput || !targetInput.classList.contains('batch-lot-input')) return;

    const row = targetInput.closest('tr.batch-lot-row');
    if (!row) return;

    const tbody = document.getElementById('batch-lot-table-body');
    const rows = Array.from(tbody.querySelectorAll('tr.batch-lot-row'));
    const rowIndex = rows.indexOf(row);
    const field = targetInput.dataset.field;

    if (e.key === 'Enter' || e.key === 'ArrowDown') {
        if (e.key === 'Enter') e.preventDefault();
        if (rowIndex < rows.length - 1) {
            const nextInput = rows[rowIndex + 1].querySelector(`input[data-field="${field}"]`);
            if (nextInput) {
                nextInput.focus();
                nextInput.select?.();
            }
        } else if (e.key === 'Enter') {
            const newTr = addBatchLotRow();
            const newInput = newTr.querySelector(`input[data-field="${field}"]`);
            if (newInput) {
                newInput.focus();
                newInput.select?.();
            }
        }
    } else if (e.key === 'ArrowUp') {
        if (rowIndex > 0) {
            const prevInput = rows[rowIndex - 1].querySelector(`input[data-field="${field}"]`);
            if (prevInput) {
                prevInput.focus();
                prevInput.select?.();
            }
        }
    }
}

async function applyBatchLots() {
    const tbody = document.getElementById('batch-lot-table-body');
    if (!tbody) return;

    const rowEls = Array.from(tbody.querySelectorAll('tr.batch-lot-row'));
    const rowsData = [];

    for (let i = 0; i < rowEls.length; i++) {
        const tr = rowEls[i];
        const maVt = (tr.querySelector('input[data-field="ma_vt"]')?.value || '').trim();
        const tenVt = (tr.querySelector('.batch-lot-ten-vt div')?.textContent || '').trim();
        const lot = (tr.querySelector('input[data-field="lot"]')?.value || '').trim().toUpperCase();
        const rawDate = (tr.querySelector('input[data-field="date"]')?.value || '').trim();
        const date = normalizeDateStr(rawDate);
        const rawYc = parseOptionalNumber(tr.querySelector('input[data-field="yc_sl"]')?.value);
        const eaVal = parsePositiveNumber(tr.querySelector('input[data-field="quy_cach"]')?.value);
        const boxVal = parseOptionalNumber(tr.querySelector('input[data-field="box_qty"]')?.value);
        const dgInputVal = (tr.querySelector('input[data-field="dong_goi"]')?.value || tr.dataset.dongGoi || '').trim();
        const eaNhoVal = parsePositiveNumber(tr.querySelector('input[data-field="quy_cach_nho"]')?.value);
        const dgNhoInputVal = (tr.querySelector('input[data-field="dong_goi_nho"]')?.value || '').trim();
        let slVal = rawYc;
        if ((slVal === null || slVal <= 0) && boxVal !== null && boxVal > 0 && eaVal !== null) {
            slVal = computeYcFromBox(boxVal, eaVal);
        }
        if (slVal === null || slVal <= 0) slVal = 1;
        const finalBoxVal = (eaVal !== null)
            ? computeBoxFromYc(slVal, eaVal)
            : (boxVal !== null && boxVal >= 0 ? cleanDecimal(boxVal) : '');
        const itemId = tr.dataset.itemId || '';
        const initialLot = (tr.dataset.initialLot || '').trim().toUpperCase();
        const initialIsNew = tr.dataset.initialIsNew === 'true';
        const isNew = tr.dataset.isNew === 'true' || !initialLot || (lot && lot !== initialLot) || initialIsNew;
        const hadDbEa = tr.dataset.hadDbEa === 'true';
        const eaDirty = tr.dataset.eaDirty === 'true';
        const dgDirty = tr.dataset.dgDirty === 'true';
        const eaNhoDirty = tr.dataset.eaNhoDirty === 'true';
        const dgNhoDirty = tr.dataset.dgNhoDirty === 'true';

        // Bỏ qua dòng hoàn toàn trống
        if (!maVt && !lot && !date) continue;

        rowsData.push({
            stt: i + 1,
            trEl: tr,
            itemId,
            ma_vt: maVt,
            ten_vt: tenVt === '—' ? '' : tenVt,
            lot,
            date,
            sl: slVal,
            quy_cach: eaVal !== null ? eaVal : '',
            box_qty: finalBoxVal,
            dong_goi: dgInputVal || (eaVal !== null && eaDirty ? 'Hộp' : ''),
            quy_cach_nho: eaNhoVal !== null ? eaNhoVal : '',
            dong_goi_nho: dgNhoInputVal || (eaNhoVal !== null ? getDefaultInnerPackagingUnit(dgInputVal || (eaVal !== null && eaDirty ? 'Hộp' : ''), eaNhoVal) : ''),
            hadDbEa,
            eaDirty,
            dgDirty,
            eaNhoDirty,
            dgNhoDirty,
            isNewLot: isNew,
            initialLot
        });
    }

    if (rowsData.length === 0) {
        showToast('Không có dữ liệu vật tư để thêm.', 'error');
        return;
    }

    // Kiểm tra tính hợp lệ của từng dòng
    for (const r of rowsData) {
        if (!r.ma_vt) {
            showToast(`Dòng ${r.stt}: Vui lòng nhập Mã VT.`, 'error');
            r.trEl.querySelector('input[data-field="ma_vt"]')?.focus();
            return;
        }
        if (!r.lot) {
            showToast(`Dòng ${r.stt} (${r.ma_vt}): Vui lòng nhập LOT.`, 'error');
            r.trEl.querySelector('input[data-field="lot"]')?.focus();
            return;
        }
        if (!r.date) {
            showToast(`Dòng ${r.stt} (${r.ma_vt}): Vui lòng nhập Date (dd/mm/yyyy).`, 'error');
            r.trEl.querySelector('input[data-field="date"]')?.focus();
            return;
        }
        const parsed = parseDateDDMMYYYY(r.date);
        if (!parsed) {
            showToast(`Dòng ${r.stt} (${r.ma_vt}): Ngày "${r.date}" không hợp lệ. Vui lòng nhập định dạng dd/mm/yyyy (VD: 31/12/2026).`, 'error');
            r.trEl.querySelector('input[data-field="date"]')?.focus();
            return;
        }
        const checkEa = parsePositiveNumber(r.quy_cach);
        const checkEaNho = parsePositiveNumber(r.quy_cach_nho);
        if (checkEaNho !== null && (checkEa === null || checkEaNho >= checkEa)) {
            showToast(`Dòng ${r.stt} (${r.ma_vt}): QC nhỏ (${checkEaNho}) phải nhỏ hơn EA ngoài (${checkEa ?? 'trống'}).`, 'error');
            r.trEl.querySelector('input[data-field="quy_cach_nho"]')?.focus();
            return;
        }
        if (isDuplicatePackagingUnit(r.dong_goi, r.dong_goi_nho)) {
            showToast(`Dòng ${r.stt} (${r.ma_vt}): ĐG nhỏ ("${r.dong_goi_nho}") không được trùng với ĐG ngoài ("${r.dong_goi}").`, 'error');
            r.trEl.querySelector('input[data-field="dong_goi_nho"]')?.focus();
            return;
        }
    }

    showLoading(true);
    try {
        const currentNganh = document.getElementById('don-hang-modal-nganh')?.value?.trim() || '';
        const loaiDon = document.getElementById('don-hang-modal-loai-don')?.value || 'Nhap';
        const isTbChecked = document.getElementById('don-hang-chi-tiet-tb-checkbox')?.checked;
        const isThChecked = document.getElementById('don-hang-chi-tiet-th-checkbox')?.checked;

        // Tra cứu sản phẩm cho tất cả các Mã VT (hỗ trợ cả hoa/thường lẫn mã hỗn hợp)
        const uniqueMaVts = [...new Set(rowsData.map(r => (r.ma_vt || '').trim()).filter(Boolean))];
        const queryCandidates = [...new Set([...uniqueMaVts, ...uniqueMaVts.map(v => v.toUpperCase())])];
        let spMap = new Map();
        try {
            let spQuery = sb.from('san_pham').select('ma_vt, ten_vt, phu_trach, nganh, quy_cach, dong_goi, quy_cach_nho, dong_goi_nho').in('ma_vt', queryCandidates);
            if (currentNganh) spQuery = spQuery.eq('nganh', currentNganh);
            const { data: spList } = await spQuery;
            if (spList) {
                spList.forEach(s => spMap.set((s.ma_vt || '').trim().toUpperCase(), s));
            }
            const remaining = uniqueMaVts.filter(m => !spMap.has(m.toUpperCase()));
            if (remaining.length > 0) {
                const remainingCandidates = [...new Set([...remaining, ...remaining.map(v => v.toUpperCase())])];
                const { data: fallbackList } = await sb.from('san_pham').select('ma_vt, ten_vt, phu_trach, nganh, quy_cach, dong_goi, quy_cach_nho, dong_goi_nho').in('ma_vt', remainingCandidates);
                if (fallbackList) {
                    fallbackList.forEach(s => {
                        const k = (s.ma_vt || '').trim().toUpperCase();
                        if (!spMap.has(k)) spMap.set(k, s);
                    });
                }
            }
            const stillMissingSp = uniqueMaVts.filter(m => !spMap.has(m.toUpperCase()));
            if (stillMissingSp.length > 0) {
                const ilikeRes = await Promise.all(stillMissingSp.map(raw =>
                    sb.from('san_pham').select('ma_vt, ten_vt, phu_trach, nganh, quy_cach, dong_goi, quy_cach_nho, dong_goi_nho').ilike('ma_vt', raw)
                ));
                ilikeRes.forEach(res => {
                    (res?.data || []).forEach(s => {
                        const k = (s.ma_vt || '').trim().toUpperCase();
                        if (!spMap.has(k) || (currentNganh && s.nganh === currentNganh)) spMap.set(k, s);
                    });
                });
            }
        } catch (e) {
            console.error("Lỗi lấy thông tin san_pham:", e);
        }

        // Tra cứu LOT trong tồn kho (ton_kho_update) để phân biệt chính xác LOT CŨ vs LOT MỚI
        let dbLotMap = new Map();
        try {
            const lotQueryCandidates = [...new Set([
                ...queryCandidates,
                ...[...spMap.values()].map(s => s.ma_vt).filter(Boolean)
            ])];
            const { data: initialLotData } = await sb.from('ton_kho_update')
                .select('ma_vach, ma_vt, lot, date, ten_vt, tinh_trang, ton_cuoi, nganh, phu_trach, tray, nhap, xuat')
                .in('ma_vt', lotQueryCandidates);
            let dbLotData = initialLotData || [];
            const matchedLotMaVtKeys = new Set(dbLotData.map(l => (l.ma_vt || '').trim().toUpperCase()));
            const unmatchedLotMaVts = uniqueMaVts.filter(m => !matchedLotMaVtKeys.has(m.toUpperCase()));
            if (unmatchedLotMaVts.length > 0) {
                const fbLotRes = await Promise.all(unmatchedLotMaVts.map(raw =>
                    sb.from('ton_kho_update')
                        .select('ma_vach, ma_vt, lot, date, ten_vt, tinh_trang, ton_cuoi, nganh, phu_trach, tray, nhap, xuat')
                        .ilike('ma_vt', raw)
                ));
                fbLotRes.forEach(res => {
                    if (res?.data?.length) dbLotData = dbLotData.concat(res.data);
                });
            }

            const maKhoOrig = document.getElementById('don-hang-edit-mode-ma-kho')?.value || '';
            let pendingAmounts = new Map();
            if (dbLotData.length > 0) {
                const allMaVachs = [...new Set(dbLotData.map(l => l.ma_vach).filter(Boolean))];
                pendingAmounts = await getPendingAmountsByMaVach(allMaVachs, maKhoOrig);
            }

            if (dbLotData.length > 0) {
                dbLotData.forEach(l => {
                    const key = `${(l.ma_vt || '').trim().toUpperCase()}__${(l.lot || '').trim().toUpperCase()}`;
                    const pending = pendingAmounts.get(l.ma_vach) || { nhap: 0, xuat: 0 };
                    dbLotMap.set(key, { ...l, pendingData: pending });
                });
            }
        } catch (e) {
            console.error("Lỗi tra cứu ton_kho_update:", e);
        }

        let appliedCount = 0;
        let newLotCount = 0;

        rowsData.forEach(r => {
            const spInfo = spMap.get((r.ma_vt || '').trim().toUpperCase());
            const lookupKey = `${(r.ma_vt || '').trim().toUpperCase()}__${(r.lot || '').trim().toUpperCase()}`;
            const matchedTonKhoLot = dbLotMap.get(lookupKey);

            // Dùng Mã VT chuẩn hoa/thường từ DB nếu có
            r.ma_vt = matchedTonKhoLot?.ma_vt || spInfo?.ma_vt || r.ma_vt;

            const dateParts = r.date.split('/');
            const formattedDate = `${dateParts[0]}.${dateParts[1]}.${dateParts[2]}`;
            const newMaVach = [r.ma_vt, r.lot, formattedDate].join('');
            const tinhTrang = calculateTinhTrangFromDate(r.date);

            const tenVt = r.ten_vt || spInfo?.ten_vt || '';
            const phuTrach = spInfo?.phu_trach || '';
            const nganh = spInfo?.nganh || currentNganh;

            let isActuallyNewLot = false;
            let lotDataToUse = null;

            if (matchedTonKhoLot) {
                // LOT ĐÃ CÓ SẴN TRONG TỒN KHO -> ĐÂY LÀ LOT CŨ!
                isActuallyNewLot = false;
                lotDataToUse = {
                    ...matchedTonKhoLot,
                    isNewLot: false
                };
            } else {
                // LOT CHƯA TỪNG CÓ TRONG TỒN KHO -> ĐÂY LÀ LOT MỚI!
                isActuallyNewLot = true;
                newLotCount++;
                lotDataToUse = {
                    ma_vach: newMaVach,
                    ma_vt: r.ma_vt,
                    lot: r.lot,
                    date: r.date,
                    ten_vt: tenVt,
                    tinh_trang: tinhTrang,
                    ton_cuoi: 0,
                    ton_dau: 0,
                    nhap: 0,
                    xuat: 0,
                    tray: '',
                    nganh: nganh,
                    phu_trach: phuTrach,
                    pendingData: { nhap: 0, xuat: 0 },
                    isNewLot: true
                };
            }

            let existingItem = null;
            if (r.itemId) {
                existingItem = chiTietItems.find(item => item && item.id == r.itemId);
            }

            const dbEa = parsePositiveNumber(spInfo?.quy_cach);
            const dbDg = (spInfo?.dong_goi !== null && spInfo?.dong_goi !== undefined) ? String(spInfo.dong_goi).trim() : '';
            const dbEaNho = parsePositiveNumber(spInfo?.quy_cach_nho);
            const dbDgNho = (spInfo?.dong_goi_nho !== null && spInfo?.dong_goi_nho !== undefined) ? String(spInfo.dong_goi_nho).trim() : '';
            const finalEa = r.eaDirty
                ? (parsePositiveNumber(r.quy_cach) ?? '')
                : (parsePositiveNumber(r.quy_cach) ?? (dbEa !== null ? dbEa : ''));
            const finalDg = r.dgDirty
                ? (r.dong_goi || '')
                : (r.dong_goi || dbDg || (finalEa !== '' && (r.eaDirty || dbEa === null) ? 'Hộp' : ''));
            const finalEaNho = r.eaNhoDirty
                ? (parsePositiveNumber(r.quy_cach_nho) ?? '')
                : (parsePositiveNumber(r.quy_cach_nho) ?? (dbEaNho !== null ? dbEaNho : ''));
            const finalDgNho = r.dgNhoDirty
                ? (r.dong_goi_nho || '')
                : (finalEaNho !== '' ? (r.dong_goi_nho || dbDgNho || 'Hộp') : '');
            const finalBox = (parsePositiveNumber(finalEa) !== null)
                ? computeBoxFromYc(r.sl, finalEa)
                : r.box_qty;

            if (existingItem) {
                if (!existingItem.lotOptions) existingItem.lotOptions = [];
                if (!existingItem.lotOptions.some(o => o.ma_vach === lotDataToUse.ma_vach)) {
                    existingItem.lotOptions.unshift(lotDataToUse);
                }
                existingItem.ma_vt = r.ma_vt;
                existingItem.ma_vach = lotDataToUse.ma_vach;
                existingItem.lot = lotDataToUse.lot;
                existingItem.date = lotDataToUse.date || r.date;
                existingItem.ten_vt = lotDataToUse.ten_vt || tenVt;
                existingItem.nganh = lotDataToUse.nganh || nganh;
                existingItem.phu_trach = lotDataToUse.phu_trach || phuTrach;
                existingItem.tonKhoData = lotDataToUse;
                existingItem.pendingData = lotDataToUse.pendingData || { nhap: 0, xuat: 0 };
                existingItem.ma_vach_valid = true;
                existingItem.isNewLot = isActuallyNewLot;
                existingItem.yc_sl = r.sl;
                existingItem.sl = r.sl;
                existingItem.quy_cach = finalEa;
                existingItem.dong_goi = finalDg;
                existingItem.quy_cach_nho = finalEaNho;
                existingItem.dong_goi_nho = finalDgNho;
                existingItem.box_qty = finalBox;
                existingItem._hadDbEa = dbEa !== null;
                existingItem._dbEa = dbEa;
                existingItem._dbDongGoi = dbDg;
                existingItem._dbEaNho = dbEaNho;
                existingItem._dbDongGoiNho = dbDgNho;
                existingItem._eaDirty = Boolean(r.eaDirty || (dbEa === null && parsePositiveNumber(finalEa) !== null));
                existingItem._dgDirty = Boolean(r.dgDirty || (finalDg && finalDg !== dbDg));
                existingItem._eaNhoDirty = Boolean(r.eaNhoDirty || (parsePositiveNumber(finalEaNho) !== dbEaNho));
                existingItem._dgNhoDirty = Boolean(r.dgNhoDirty || (finalDgNho !== dbDgNho));
                if (loaiDon === 'Xuat') {
                    if (isTbChecked) existingItem.tb = r.sl;
                    if (isThChecked) existingItem.th = r.sl;
                }
            } else {
                const newItem = {
                    id: `new-${Date.now()}-${Math.random()}`,
                    ma_vt: r.ma_vt,
                    ma_vach: lotDataToUse.ma_vach,
                    lot: lotDataToUse.lot,
                    date: lotDataToUse.date || r.date,
                    ten_vt: lotDataToUse.ten_vt || tenVt,
                    nganh: lotDataToUse.nganh || nganh,
                    phu_trach: lotDataToUse.phu_trach || phuTrach,
                    tonKhoData: lotDataToUse,
                    lotOptions: [lotDataToUse],
                    pendingData: lotDataToUse.pendingData || { nhap: 0, xuat: 0 },
                    ma_vach_valid: true,
                    isNewLot: isActuallyNewLot,
                    yc_sl: r.sl,
                    sl: r.sl,
                    quy_cach: finalEa,
                    dong_goi: finalDg,
                    quy_cach_nho: finalEaNho,
                    dong_goi_nho: finalDgNho,
                    box_qty: finalBox,
                    _hadDbEa: dbEa !== null,
                    _dbEa: dbEa,
                    _dbDongGoi: dbDg,
                    _dbEaNho: dbEaNho,
                    _dbDongGoiNho: dbDgNho,
                    _eaDirty: Boolean(r.eaDirty || (dbEa === null && parsePositiveNumber(finalEa) !== null)),
                    _dgDirty: Boolean(r.dgDirty || (finalDg && finalDg !== dbDg)),
                    _eaNhoDirty: Boolean(r.eaNhoDirty || (parsePositiveNumber(finalEaNho) !== dbEaNho)),
                    _dgNhoDirty: Boolean(r.dgNhoDirty || (finalDgNho !== dbDgNho)),
                    tb: (loaiDon === 'Xuat' && isTbChecked) ? r.sl : 0,
                    th: (loaiDon === 'Xuat' && isThChecked) ? r.sl : 0
                };
                chiTietItems.push(newItem);
            }
            appliedCount++;
        });

        // Lọc bỏ những dòng hoàn toàn rỗng nếu có
        chiTietItems = chiTietItems.filter(item => item && (item.ma_vt || item.lot || item.sl > 0));

        renderChiTietTable();
        closeBatchLotModal();

        if (newLotCount > 0) {
            showToast(`Đã cập nhật ${appliedCount} vật tư (${newLotCount} LOT mới) vào đơn hàng thành công!`, 'success');
        } else {
            showToast(`Đã cập nhật ${appliedCount} vật tư vào đơn hàng thành công!`, 'success');
        }
    } catch (err) {
        showToast(`Lỗi khi thêm LOT mới hàng loạt: ${err.message}`, 'error');
        console.error(err);
    } finally {
        showLoading(false);
    }
}

function updateDonHangSelectionInfo() {
    const selectionInfoEl = document.getElementById('don-hang-selection-info');
    if (!selectionInfoEl) return;
    const state = viewStates['view-don-hang'];
    const selectedCount = state.selected.size;
    const totalCount = state.totalFilteredCount;
    selectionInfoEl.textContent = `${selectedCount} / ${totalCount} hàng được chọn`;
}

function updateDonHangActionButtonsState() {
    const state = viewStates['view-don-hang'];
    const selectedIds = Array.from(state.selected);
    const selectedCount = selectedIds.length;
    const editBtn = document.getElementById('don-hang-btn-edit');
    const deleteBtn = document.getElementById('don-hang-btn-delete');
    const printBtn = document.getElementById('don-hang-btn-print');
    const msgBtn = document.getElementById('don-hang-btn-msg');
    const shipBtn = document.getElementById('don-hang-btn-shipping');

    // Kiểm tra xem có đơn nào đã hoàn thành trong số các đơn đã chọn không
    const selectedOrders = cache.donHangList.filter(dh => selectedIds.includes(dh.ma_kho));
    const hasCompletedOrder = selectedOrders.some(dh => dh.ma_nx && !dh.ma_nx.endsWith('-'));

    if (editBtn) editBtn.disabled = selectedCount !== 1;
    if (deleteBtn) deleteBtn.disabled = selectedCount === 0 || hasCompletedOrder;
    if (msgBtn) msgBtn.disabled = selectedCount === 0;
    if (shipBtn) shipBtn.disabled = selectedCount === 0;

    const isPrintDisabled = selectedCount !== 1;
    if (printBtn) printBtn.disabled = isPrintDisabled;

    if (!isPrintDisabled && currentUser.phan_quyen === 'View') {
        const selectedId = selectedIds[0];
        const selectedOrder = cache.donHangList.find(dh => dh.ma_kho === selectedId);
        const isDisabledForView = !selectedOrder || selectedOrder.yeu_cau !== currentUser.ho_ten;
        if (printBtn) printBtn.disabled = isDisabledForView;
    }
}

async function handleExportMessage() {
    const state = viewStates['view-don-hang'];
    const selectedIds = Array.from(state.selected);
    if (selectedIds.length === 0) return;

    const selectedOrders = cache.donHangList.filter(dh => selectedIds.includes(dh.ma_kho));

    currentExportBlocks = [];
    let counter = 1;

    selectedOrders.forEach(order => {
        const nganh = order.nganh || '';
        const yeu_cau = order.yeu_cau || '';
        const ghi_chu = order.ghi_chu || '';
        const ma_nx = order.ma_nx || order.ma_kho || '';
        const muc_dich = order.muc_dich || '';

        const parts = ghi_chu.split(/_{5,}/).map(p => p.trim()).filter(p => p.length > 0);
        if (parts.length === 0 && ghi_chu.trim().length > 0) parts.push(ghi_chu.trim());

        parts.forEach(part => {
            const slRegex = /Số Lượng\s*:\s*([\d\s\u2026\.]+)\s*Kiện/i;
            const slMatch = part.match(slRegex);

            let slText = '... Kiện';
            let guiText = part;

            if (slMatch) {
                slText = slMatch[1].trim() + ' Kiện';
                guiText = part.replace(slMatch[0], '').trim();
                guiText = guiText.replace(/^[\s\-\n\r:]+|[\s\-\n\r:]+$/g, '');
            }

            currentExportBlocks.push({
                checked: true,
                ma_nx,
                team: `${nganh} - ${removeVietnameseTones(yeu_cau)}`,
                nganh,
                yeu_cau,
                muc_dich,
                guiText,
                slText,
                isEditing: false
            });
        });
    });

    if (currentExportBlocks.length === 0) {
        showToast('Không có nội dung ghi chú nào để xuất.', 'info');
        return;
    }

    renderExportBlocks();
    document.getElementById('msg-export-select-all').checked = true;
    document.getElementById('msg-export-modal').classList.remove('hidden');
}

function renderExportBlocks() {
    const listContainer = document.getElementById('msg-export-list');
    if (!listContainer) return;

    let displayCounter = 1;
    listContainer.innerHTML = currentExportBlocks.map((block, index) => {
        const currentDisplayIndex = block.checked ? displayCounter++ : '-';
        const isEditing = block.isEditing || false;

        if (isEditing) {
            return `
                <div class="bg-blue-50 p-3 rounded-md shadow-sm border border-blue-400 mb-3 flex gap-3 items-start" onclick="event.stopPropagation()">
                    <div class="flex-grow space-y-2">
                        <div class="flex justify-between items-center mb-1">
                            <span class="font-bold text-blue-700 text-xs">Đang sửa #${index + 1}</span>
                            <div class="flex gap-1">
                                <button type="button" class="text-green-600 hover:text-green-800 p-1 bg-green-50 rounded" title="Lưu" onclick="saveExportBlock(${index})">
                                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg>
                                </button>
                                <button type="button" class="text-gray-400 hover:text-gray-600 p-1 bg-gray-100 rounded" title="Hủy" onclick="cancelEditExportBlock(${index})">
                                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                                </button>
                            </div>
                        </div>
                        <div class="space-y-2">
                            <div class="grid grid-cols-[80px_1fr] items-center gap-2">
                                <span class="text-[10px] font-bold text-gray-500 uppercase">Mã NX:</span>
                                <input type="text" id="edit-ma-nx-${index}" class="w-full p-1 text-xs border rounded focus:ring-1 focus:ring-blue-400 outline-none" value="${block.ma_nx || ''}">
                            </div>
                            ${block.ma_nx === 'CUSTOM' ? `
                            <div class="grid grid-cols-[80px_1fr] items-center gap-2">
                                <span class="text-[10px] font-bold text-gray-500 uppercase">Team:</span>
                                <input type="text" id="edit-team-${index}" class="w-full p-1 text-xs border rounded focus:ring-1 focus:ring-blue-400 outline-none" value="${block.team || ''}" placeholder="Nhập Team (nếu có)">
                            </div>
                            ` : `<input type="hidden" id="edit-team-${index}" value="${block.team || ''}">`}
                            <div class="grid grid-cols-[80px_1fr] items-start gap-2">
                                <span class="text-[10px] font-bold text-gray-500 uppercase mt-1">Nội dung:</span>
                                <textarea id="edit-muc-dich-${index}" class="w-full p-1 text-xs border rounded h-16 focus:ring-1 focus:ring-blue-400 outline-none" placeholder="Nội dung">${block.muc_dich || ''}</textarea>
                            </div>
                            <div class="grid grid-cols-[80px_1fr] items-start gap-2">
                                <span class="text-[10px] font-bold text-gray-500 uppercase mt-1">Địa chỉ:</span>
                                <textarea id="edit-guiText-${index}" class="w-full p-1 text-xs border rounded h-16 focus:ring-1 focus:ring-blue-400 outline-none" placeholder="Địa chỉ">${block.guiText || ''}</textarea>
                            </div>
                            <div class="grid grid-cols-[80px_1fr] items-center gap-2">
                                <span class="text-[10px] font-bold text-gray-500 uppercase">Số lượng:</span>
                                <input type="text" id="edit-slText-${index}" class="w-full p-1 text-xs border rounded focus:ring-1 focus:ring-blue-400 outline-none" 
                                    placeholder="Số lượng" 
                                    value="${(block.slText || '').replace(/\D/g, '')}" 
                                    onfocus="this.select()"
                                    oninput="this.value = this.value.replace(/[^0-9.]/g, '')">
                            </div>
                        </div>
                    </div>
                </div>
            `;
        }

        return `
            <div class="bg-white p-3 rounded-md shadow-sm border mb-3 flex gap-3 items-start cursor-pointer transition-all hover:shadow-md ${block.checked ? 'border-blue-300 hover:bg-blue-50' : 'opacity-60 grayscale hover:opacity-100'}" onclick="toggleExportBlock(${index})">
                <input type="checkbox" class="msg-block-cb mt-1 w-5 h-5 cursor-pointer accent-blue-600" data-index="${index}" ${block.checked ? 'checked' : ''} onclick="event.stopPropagation(); toggleExportBlock(${index})">
                <div class="flex-grow">
                    <div class="flex justify-between items-start mb-1">
                        <span class="font-bold text-blue-700">
                            ${block.checked ? `(${currentDisplayIndex})` : '(Bỏ)'} ${block.ma_nx}
                        </span>
                        <div class="flex items-center gap-0.5">
                            <button type="button" class="text-blue-400 hover:text-blue-600 p-1 rounded hover:bg-blue-100 transition-colors" title="Sửa tem này" onclick="event.stopPropagation(); startEditExportBlock(${index})">
                                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
                            </button>
                            <button type="button" class="text-gray-400 hover:text-red-500 p-1 rounded hover:bg-red-50 transition-colors" title="Xóa tem này" onclick="event.stopPropagation(); removeExportBlock(${index})">
                                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                            </button>
                        </div>
                    </div>
                    <div class="text-[11px] text-gray-700 space-y-0.5 select-none" ondblclick="event.stopPropagation(); startEditExportBlock(${index})">
                        ${block.ma_nx === 'CUSTOM' && block.team ? `<p><strong>Team:</strong> ${block.team}</p>` : ''}
                        <p><strong>Nội dung:</strong> ${block.muc_dich || '...'}</p>
                        <p><strong>Gửi:</strong> ${block.guiText || '...'}</p>
                        <p><strong>Số lượng:</strong> ${block.slText || '...'}</p>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    updateExportTextarea();
}

window.startEditExportBlock = function (index) {
    currentExportBlocks[index].isEditing = true;
    renderExportBlocks();
};

window.cancelEditExportBlock = function (index) {
    currentExportBlocks[index].isEditing = false;
    renderExportBlocks();
};

window.saveExportBlock = function (index) {
    const ma_nx = document.getElementById(`edit-ma-nx-${index}`).value.trim();
    const team = document.getElementById(`edit-team-${index}`).value.trim();
    const muc_dich = document.getElementById(`edit-muc-dich-${index}`).value.trim();
    const guiText = document.getElementById(`edit-guiText-${index}`).value.trim();
    let slRaw = document.getElementById(`edit-slText-${index}`).value.trim();

    // Tự động thêm "Kiện" nếu là số
    let slText = slRaw;
    if (slRaw && !isNaN(slRaw)) {
        slText = slRaw + ' Kiện';
    } else if (!slRaw) {
        slText = '1 Kiện';
    }

    currentExportBlocks[index] = {
        ...currentExportBlocks[index],
        ma_nx,
        team,
        muc_dich,
        guiText,
        slText,
        isEditing: false
    };
    renderExportBlocks();
};

window.removeExportBlock = function (index) {
    currentExportBlocks.splice(index, 1);
    renderExportBlocks();
};

window.addExportBlock = function () {
    currentExportBlocks.push({
        checked: true,
        isEditing: true, // Mở chế độ sửa ngay lập tức
        ma_nx: 'CUSTOM',
        team: '', // Mặc định trống
        nganh: 'WHB4',
        yeu_cau: currentUser.ho_ten || 'Admin',
        muc_dich: '',
        guiText: '',
        slText: '1 Kiện'
    });
    renderExportBlocks();
    const listContainer = document.getElementById('msg-export-list');
    setTimeout(() => listContainer.scrollTop = listContainer.scrollHeight, 50);
};

window.toggleExportBlock = function (index) {
    currentExportBlocks[index].checked = !currentExportBlocks[index].checked;
    renderExportBlocks();

    // Cập nhật trạng thái nút "Chọn tất cả"
    const allChecked = currentExportBlocks.every(b => b.checked);
    document.getElementById('msg-export-select-all').checked = allChecked;
};

function updateExportTextarea() {
    const contentArea = document.getElementById('msg-export-content');
    const checkedBlocks = currentExportBlocks.filter(b => b.checked);

    let counter = 1;
    const text = checkedBlocks.map(block => {
        let cleanGuiText = (block.guiText || '').trim();
        cleanGuiText = cleanGuiText.replace(/^(Gửi\s*:\s*)+/i, '').trim();

        let lines = [];
        lines.push(`(${counter}) ${block.ma_nx} | WHB4 - ${block.nganh} - ${block.yeu_cau}`);
        if (block.muc_dich) lines.push(`Nội dung:${block.muc_dich.trim()}`);
        lines.push(`Gửi:${cleanGuiText}`);
        lines.push(`Số Lượng:${block.slText.trim()}`);

        let blockText = lines.join('\n') + '\n-------\n\n';
        counter++;
        return blockText;
    }).join('');

    contentArea.value = text.trim();
}


function calculateTotalKien(text) {
    if (!text) return 0;
    // Regex tìm kiếm tất cả các cụm "Số Lượng : [số] Kiện" (không phân biệt hoa thường)
    const slRegex = /Số Lượng\s*:\s*([\d\s\u2026\.,]+)\s*Kiện/gi;
    let total = 0;
    let match;
    while ((match = slRegex.exec(text)) !== null) {
        const numStr = match[1].trim().replace(/\s/g, '').replace(',', '.');
        const num = parseFloat(numStr);
        if (!isNaN(num)) {
            total += num;
        }
    }
    return total;
}

function removeVietnameseTones(str) {
    if (!str) return '';
    str = str.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    str = str.replace(/đ/g, "d").replace(/Đ/g, "D");
    return str;
}

function generateMaKho(loai) {
    const prefix = loai === 'Nhap' ? 'IN' : 'OUT';
    const randomNum = Math.floor(100000 + Math.random() * 900000);
    return `${prefix}.JNJ.${randomNum}`;
}

/**
 * Tạo tiền tố Mã NX bao gồm: RO/DO - Năm hiện tại - Tên ngành đầy đủ -
 * Ví dụ: RO-2026-GM-ESC-
 */
function generateMaNx(loai, nganh) {
    if (!loai) return '';
    const prefix = loai === 'Nhap' ? 'RO' : 'DO';
    const year = new Date().getFullYear();
    const nganhPart = nganh ? `${nganh}-` : '';
    return `${prefix}-${year}-${nganhPart}`;
}

/**
 * Tìm số thứ tự tiếp theo cho một cấu trúc Mã NX cụ thể
 */
async function fetchNextMaNxSuggestion(prefixPattern) {
    if (!prefixPattern || prefixPattern.length < 5) return null;

    // Tìm mã lớn nhất bắt đầu bằng prefixPattern (không tính mã đang xử lý có gạch ngang cuối cùng nếu pattern không chứa gạch đó)
    const { data, error } = await sb
        .from('don_hang')
        .select('ma_nx')
        .like('ma_nx', `${prefixPattern}%`)
        .not('ma_nx', 'like', '%-')
        .order('ma_nx', { ascending: false })
        .limit(1);

    if (error) {
        console.error("Lỗi fetch suggestion:", error);
        return null;
    }

    if (!data || data.length === 0) return `${prefixPattern}001`;

    const lastCode = data[0].ma_nx;
    // Tách phần số cuối cùng
    const parts = lastCode.split('-');
    const lastPart = parts[parts.length - 1];
    const lastNum = parseInt(lastPart, 10);

    if (isNaN(lastNum)) return `${prefixPattern}001`;

    const nextNumStr = String(lastNum + 1).padStart(3, '0');
    return `${prefixPattern}${nextNumStr}`;
}


async function generateUniqueMaKho(loai) {
    const maKhoInput = document.getElementById('don-hang-modal-ma-kho');
    const statusEl = document.getElementById('don-hang-modal-ma-kho-status');
    let isUnique = false;
    let generatedMaKho;
    let attempts = 0;

    statusEl.textContent = 'Đang tạo mã kho...';
    statusEl.className = 'text-xs mt-1 h-4 text-gray-500';

    while (!isUnique && attempts < 10) {
        generatedMaKho = generateMaKho(loai);
        const { count, error } = await sb.from('don_hang').select('ma_kho', { count: 'exact', head: true }).eq('ma_kho', generatedMaKho);

        if (error) {
            statusEl.textContent = 'Lỗi kiểm tra';
            statusEl.className = 'text-xs mt-1 h-4 text-red-600';
            maKhoInput.classList.add('text-red-600');
            return;
        }
        isUnique = count === 0;
        attempts++;
    }

    maKhoInput.value = generatedMaKho;
    maKhoInput.classList.remove('text-red-600', 'bg-gray-200');
    maKhoInput.classList.add('text-green-600');
    if (isUnique) {
        statusEl.textContent = 'Hợp lệ';
        statusEl.className = 'text-xs mt-1 h-4 text-green-600';
        maKhoInput.classList.add('text-green-600');
    } else {
        statusEl.textContent = 'Không thể tạo mã duy nhất!';
        statusEl.className = 'text-xs mt-1 h-4 text-red-600';
        maKhoInput.classList.add('text-red-600');
    }
    debouncedValidateMaKho(generatedMaKho);
}

function updateGeneratedCodes() {
    const loai = document.getElementById('don-hang-modal-loai-don').value;
    const nganh = document.getElementById('don-hang-modal-nganh').value;
    const maNxInput = document.getElementById('don-hang-modal-ma-nx');

    if (!document.getElementById('don-hang-edit-mode-ma-kho').value) {
        if (loai) {
            generateUniqueMaKho(loai);
        }
    }

    const newMaNx = generateMaNx(loai, nganh);
    if (maNxInput.value !== newMaNx) {
        maNxInput.value = newMaNx;
        debouncedValidateMaNx(newMaNx);
    }
}

function escapeAttachmentHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function renderFileList() {
    const fileListContainer = document.getElementById('don-hang-file-list');
    const isViewMode = document.getElementById('save-don-hang-btn').classList.contains('hidden');

    fileListContainer.innerHTML = '';

    currentExistingFiles.forEach(url => {
        const fileName = extractAttachmentDisplayName(url);
        const openHref = buildAttachmentOpenHref(url);
        fileListContainer.innerHTML += `
            <div class="flex items-center justify-between bg-gray-100 p-2 rounded-md text-sm">
                <a href="${escapeAttachmentHtml(openHref)}" target="_blank" download="${escapeAttachmentHtml(fileName)}" title="${escapeAttachmentHtml(fileName)}" class="truncate hover:underline text-blue-600">${escapeAttachmentHtml(fileName)}</a>
                ${isViewMode ? '' : `<button type="button" data-url="${escapeAttachmentHtml(url)}" class="remove-file-btn text-red-500 hover:text-red-700 font-bold text-lg px-2">&times;</button>`}
            </div>
        `;
    });

    selectedDonHangFiles.forEach((file, index) => {
        fileListContainer.innerHTML += `
             <div class="flex items-center justify-between bg-blue-50 p-2 rounded-md text-sm">
                <span class="truncate" title="${escapeAttachmentHtml(file.name)}">${escapeAttachmentHtml(file.name)}</span>
                ${isViewMode ? '' : `<button type="button" data-index="${index}" class="remove-file-btn text-red-500 hover:text-red-700 font-bold text-lg px-2">&times;</button>`}
            </div>
        `;
    });
}

function handleFileSelection(files) {
    if (!files || files.length === 0) return;
    selectedDonHangFiles.push(...Array.from(files));
    renderFileList();
}

export async function openDonHangModal(dh = null, mode = 'add') {
    isNhapTraMode = mode === 'nhap-tra';
    const modal = document.getElementById('don-hang-modal');
    const form = document.getElementById('don-hang-form');
    form.reset();
    selectedDonHangFiles = [];
    initialExistingFiles = [];
    currentExistingFiles = [];
    chiTietItems = [];
    initialChiTietItems = [];
    initialDonHangData = {};
    editingOrderCreatedAt = (dh && dh.created_at) ? dh.created_at : null;
    isChiTietGroupedView = (mode === 'view' && dh && dh.ma_kho)
        ? Boolean(tempOrderMergeViewMap.get(dh.ma_kho))
        : false;

    const maKhoInput = document.getElementById('don-hang-modal-ma-kho');
    const maNxInput = document.getElementById('don-hang-modal-ma-nx');
    [maKhoInput, maNxInput].forEach(el => el.classList.remove('text-red-600', 'text-green-600', 'text-yellow-600'));
    document.getElementById('don-hang-modal-ma-kho-status').textContent = '';
    document.getElementById('don-hang-modal-ma-nx-status').textContent = '';


    const isViewMode = mode === 'view';
    const isEditOrAdd = !isViewMode;

    form.querySelectorAll('input, select, textarea').forEach(el => el.disabled = isViewMode);
    maNxInput.disabled = false;

    const quickSearchInput = document.getElementById('don-hang-quick-search-stock');
    if (quickSearchInput) {
        quickSearchInput.value = '';
        quickSearchInput.disabled = isViewMode;
    }
    document.getElementById('don-hang-quick-search-clear')?.classList.add('hidden');
    document.getElementById('don-hang-quick-search-dropdown')?.classList.add('hidden');

    document.getElementById('don-hang-file-drop-area').style.display = isViewMode ? 'none' : 'flex';
    const canEditMaterials = !isViewMode && !isNhapTraMode && (currentUser.phan_quyen === 'Admin' || currentUser.phan_quyen === 'User');
    document.getElementById('don-hang-them-vat-tu-btn').classList.toggle('hidden', !canEditMaterials);
    const batchLotBtn = document.getElementById('don-hang-nhap-lot-hang-loat-btn');
    const loaiDonInit = document.getElementById('don-hang-modal-loai-don')?.value;
    if (batchLotBtn) batchLotBtn.classList.toggle('hidden', !canEditMaterials || loaiDonInit !== 'Nhap');

    saveDonHangBtn = document.getElementById('save-don-hang-btn');
    saveAndPrintBtn = document.getElementById('save-and-print-btn');
    const printViewBtn = document.getElementById('print-don-hang-view-btn');

    saveDonHangBtn.classList.toggle('hidden', isViewMode);
    if (saveAndPrintBtn) saveAndPrintBtn.classList.toggle('hidden', isViewMode);
    if (printViewBtn) printViewBtn.classList.toggle('hidden', !isViewMode);

    saveDonHangBtn.disabled = true;
    if (saveAndPrintBtn) saveAndPrintBtn.disabled = true;

    document.getElementById('cancel-don-hang-btn').classList.toggle('hidden', isViewMode);
    document.getElementById('close-don-hang-view-btn').classList.toggle('hidden', !isViewMode);

    let uniqueNganhList = [];
    let uniqueYeuCauList = [];

    const [nganhRes, yeuCauRes] = await Promise.all([
        sb.from('san_pham').select('nganh, phu_trach').neq('nganh', null).neq('nganh', ''),
        sb.from('don_hang').select('yeu_cau').neq('yeu_cau', null).neq('yeu_cau', '')
    ]);

    if (!nganhRes.error && nganhRes.data) {
        const nganhMap = new Map();
        nganhRes.data.forEach(item => {
            if (!nganhMap.has(item.nganh)) {
                nganhMap.set(item.nganh, item.phu_trach || '');
            }
        });
        uniqueNganhList = Array.from(nganhMap, ([nganh, phu_trach]) => ({ nganh, phu_trach })).sort((a, b) => a.nganh.localeCompare(b.nganh));
    }

    if (!yeuCauRes.error && yeuCauRes.data) {
        uniqueYeuCauList = [...new Set(yeuCauRes.data.map(item => item.yeu_cau))].sort().map(name => ({ yeu_cau: name }));
    }

    const nganhInput = document.getElementById('don-hang-modal-nganh');
    const handleNganhAutocomplete = () => {
        const inputValue = nganhInput.value.toLowerCase();
        const suggestions = uniqueNganhList.filter(item =>
            item.nganh.toLowerCase().includes(inputValue) ||
            (item.phu_trach && item.phu_trach.toLowerCase().includes(inputValue))
        );
        openAutocomplete(nganhInput, suggestions, {
            valueKey: 'nganh',
            primaryTextKey: 'nganh',
            secondaryTextKey: 'phu_trach',
            width: `${nganhInput.offsetWidth}px`,
            onSelect: (selectedValue) => {
                nganhInput.value = selectedValue;
                updateGeneratedCodes();
            }
        });
    };
    nganhInput.addEventListener('focus', handleNganhAutocomplete);
    nganhInput.addEventListener('input', debounce(handleNganhAutocomplete, 200));

    nganhInput.addEventListener('input', (e) => {
        let val = e.target.value;
        val = val.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        val = val.replace(/đ/g, "d").replace(/Đ/g, "D");
        e.target.value = val.toUpperCase();
    });

    nganhInput.addEventListener('keydown', handleSmartTabNavigation);

    const yeuCauInput = document.getElementById('don-hang-modal-yeu-cau');
    const handleYeuCauAutocomplete = () => {
        const inputValue = yeuCauInput.value.toLowerCase();
        const suggestions = uniqueYeuCauList.filter(item =>
            item.yeu_cau.toLowerCase().includes(inputValue)
        );
        openAutocomplete(yeuCauInput, suggestions, {
            valueKey: 'yeu_cau',
            primaryTextKey: 'yeu_cau',
            onSelect: (selectedValue) => {
                yeuCauInput.value = selectedValue;
            }
        });
    };
    yeuCauInput.addEventListener('focus', handleYeuCauAutocomplete);
    yeuCauInput.addEventListener('input', debounce(handleYeuCauAutocomplete, 200));
    yeuCauInput.addEventListener('keydown', handleSmartTabNavigation);

    if (mode === 'add' || isNhapTraMode) {
        document.getElementById('don-hang-modal-title').textContent = isNhapTraMode ? 'Nhập Trả Hàng Trưng Bày' : 'Thêm Đơn Hàng Mới';
        document.getElementById('don-hang-edit-mode-ma-kho').value = '';
        maKhoInput.readOnly = true;

        const today = new Date();
        document.getElementById('don-hang-modal-thoi-gian').valueAsDate = today;
        document.getElementById('don-hang-modal-loai-don').value = isNhapTraMode ? 'Nhap' : '';
        if (isNhapTraMode) document.getElementById('don-hang-modal-loai-don').disabled = true;
        updateGeneratedCodes();

        initialDonHangData = {
            thoi_gian: today.toISOString().split('T')[0],
            loai_don: document.getElementById('don-hang-modal-loai-don').value,
            yeu_cau: document.getElementById('don-hang-modal-yeu-cau').value,
            nganh: document.getElementById('don-hang-modal-nganh').value,
            ma_nx: document.getElementById('don-hang-modal-ma-nx').value,
            muc_dich: document.getElementById('don-hang-modal-muc-dich').value,
            ghi_chu: getElValue('don-hang-modal-ghi-chu'),
        };
        initialChiTietItems = [];

        // UI changes for Nhập Trả Mode
        const loaiDonLabel = document.getElementById('don-hang-modal-loai-don-label');
        const loaiDonSelect = document.getElementById('don-hang-modal-loai-don');
        const maNxOldInput = document.getElementById('don-hang-modal-ma-nx-old');

        if (maNxOldInput._nhapTraFocus) {
            maNxOldInput.removeEventListener('focus', maNxOldInput._nhapTraFocus);
            maNxOldInput.removeEventListener('input', maNxOldInput._nhapTraInput);
        }

        if (isNhapTraMode) {
            loaiDonLabel.innerHTML = 'Mã Xuất Cũ <span class="text-red-500 font-bold">*</span>';
            loaiDonSelect.classList.add('hidden');
            maNxOldInput.classList.remove('hidden');
            maNxOldInput.value = '';
            maNxOldInput.disabled = false;
            maNxInput.placeholder = ""; // Normal ma_nx input

            unreturnedMaNxCache = null; // force refresh
            const handleMaNxAutocomplete = async () => {
                const inputValue = maNxOldInput.value.trim().toLowerCase();
                if (!inputValue) {
                    document.getElementById('don-hang-modal-yeu-cau').value = '';
                    document.getElementById('don-hang-modal-nganh').value = '';
                    document.getElementById('don-hang-modal-muc-dich').value = '';
                    chiTietItems = [];
                    renderChiTietTable();
                    updateGeneratedCodes();
                }

                const list = await getUnreturnedMaNxList();
                const suggestions = list.filter(i => i.ma_nx.toLowerCase().includes(inputValue) || (i.muc_dich || '').toLowerCase().includes(inputValue) || (i.yeu_cau || '').toLowerCase().includes(inputValue));

                openAutocomplete(maNxOldInput, suggestions, {
                    valueKey: 'ma_nx',
                    customHtml: (item) => `
                        <div class="flex flex-col pointer-events-none">
                            <p class="text-sm font-medium text-gray-900">${item.ma_nx}</p>
                            <p class="text-xs text-gray-500 mt-1">${item.muc_dich || ''}</p>
                            <p class="text-xs text-blue-600 mt-0.5 italic">Yêu cầu: ${item.yeu_cau || ''} - ${formatDateToDDMMYYYY(item.thoi_gian)}</p>
                        </div>
                    `,
                    width: `350px`,
                    onSelect: async (selectedValue) => {
                        const selectedItem = list.find(i => i.ma_nx === selectedValue);
                        if (selectedItem) {
                            maNxOldInput.value = selectedItem.ma_nx; // fill visually
                            document.getElementById('don-hang-modal-yeu-cau').value = selectedItem.yeu_cau || '';
                            document.getElementById('don-hang-modal-nganh').value = selectedItem.nganh || '';
                            document.getElementById('don-hang-modal-muc-dich').value = `Nhập trả từ ${selectedItem.ma_nx} - ${selectedItem.muc_dich || ''}`;

                            showLoading(true);
                            try {
                                const { data: ctData } = await sb.from('chi_tiet').select('*').eq('ma_kho', selectedItem.ma_kho).eq('loai', 'Trưng Bày').order('stt', { ascending: true });
                                chiTietItems = [];

                                const ntMaVts = [...new Set((ctData || []).map(c => c.ma_vt).filter(Boolean))];
                                const ntSpMap = new Map();
                                if (ntMaVts.length > 0) {
                                    const { data: ntSpData } = await sb.from('san_pham').select('ma_vt, quy_cach, dong_goi, quy_cach_nho, dong_goi_nho').in('ma_vt', ntMaVts);
                                    (ntSpData || []).forEach(sp => {
                                        const k = String(sp.ma_vt || '').trim().toUpperCase();
                                        if (k && !ntSpMap.has(k)) ntSpMap.set(k, sp);
                                    });
                                }

                                for (const ct of (ctData || [])) {
                                    const newItem = {
                                        id: `new-${Date.now()}-${Math.random()}`,
                                        ma_vt: ct.ma_vt,
                                        ten_vt: ct.ten_vt,
                                        ma_vach: ct.ma_vach,
                                        lot: ct.lot,
                                        date: ct.date,
                                        yc_sl: ct.xuat,
                                        sl: 0,
                                        loai: 'Trưng Bày',
                                        pendingData: { nhap: 0, xuat: 0 },
                                        ma_vach_valid: true
                                    };
                                    applyItemPackagingFromSp(newItem, ntSpMap.get(String(ct.ma_vt || '').trim().toUpperCase()));
                                    const { data: tonKhoData } = await sb.from('ton_kho_update').select('*').eq('ma_vach', ct.ma_vach).single();
                                    if (tonKhoData) {
                                        newItem.tonKhoData = tonKhoData;
                                        newItem.lotOptions = [tonKhoData];
                                        newItem.nganh = tonKhoData.nganh;
                                        newItem.phu_trach = tonKhoData.phu_trach;
                                    }
                                    chiTietItems.push(newItem);
                                }
                                updateGeneratedCodes();
                                renderChiTietTable();
                            } finally {
                                showLoading(false);
                            }
                        }
                    }
                });
            };
            maNxOldInput._nhapTraFocus = handleMaNxAutocomplete;
            maNxOldInput._nhapTraInput = debounce(handleMaNxAutocomplete, 200);
            maNxOldInput.addEventListener('focus', maNxOldInput._nhapTraFocus);
            maNxOldInput.addEventListener('keydown', handleSmartTabNavigation);
            maNxOldInput.addEventListener('input', (e) => {
                if (!e.target.value.trim()) {
                    document.getElementById('don-hang-modal-yeu-cau').value = '';
                    document.getElementById('don-hang-modal-nganh').value = '';
                    document.getElementById('don-hang-modal-muc-dich').value = '';
                    chiTietItems = [];
                    renderChiTietTable();
                    updateGeneratedCodes();
                }
                maNxOldInput._nhapTraInput(e);
            });
        } else {
            loaiDonLabel.innerHTML = 'Loại Đơn <span class="text-red-500 font-bold">*</span>';
            loaiDonSelect.classList.remove('hidden');
            maNxOldInput.classList.add('hidden');
            maNxInput.placeholder = "";
        }

    } else {
        document.getElementById('don-hang-modal-title').textContent = isViewMode ? 'Xem Chi Tiết Đơn Hàng' : 'Sửa Đơn Hàng';
        document.getElementById('don-hang-edit-mode-ma-kho').value = dh.ma_kho;
        maKhoInput.readOnly = true;

        const loaiDonLabel = document.getElementById('don-hang-modal-loai-don-label');
        const loaiDonSelect = document.getElementById('don-hang-modal-loai-don');
        const maNxOldInput = document.getElementById('don-hang-modal-ma-nx-old');
        loaiDonLabel.innerHTML = 'Loại Đơn <span class="text-red-500 font-bold">*</span>';
        loaiDonSelect.classList.remove('hidden');
        maNxOldInput.classList.add('hidden');
        maNxInput.placeholder = "";

        Object.keys(dh).forEach(key => {
            const input = document.getElementById(`don-hang-modal-${key.replace(/_/g, '-')}`);
            if (input) {
                if (key === 'thoi_gian' && dh[key]) {
                    input.value = new Date(dh[key]).toISOString().split('T')[0];
                } else if (key !== 'file') {
                    input.value = dh[key] || '';
                }
            }
        });
        document.getElementById('don-hang-modal-loai-don').value = dh.ma_kho.startsWith('IN') ? 'Nhap' : 'Xuat';

        debouncedValidateMaKho(dh.ma_kho);
        debouncedValidateMaNx(dh.ma_nx);

        initialDonHangData = {
            thoi_gian: dh.thoi_gian ? new Date(dh.thoi_gian).toISOString().split('T')[0] : '',
            loai_don: dh.ma_kho.startsWith('IN') ? 'Nhap' : 'Xuat',
            yeu_cau: dh.yeu_cau || '',
            nganh: dh.nganh || '',
            ma_nx: dh.ma_nx || '',
            muc_dich: dh.muc_dich || '',
            ghi_chu: dh.ghi_chu || ''
        };

        const filesFromDB = parseFileArray(dh.file);
        initialExistingFiles = [...filesFromDB];
        currentExistingFiles = [...filesFromDB];

        const fetchedChiTiet = await fetchChiTietDonHang(dh.ma_kho);

        const maVtsInOrder = [...new Set(fetchedChiTiet.map(item => item.ma_vt).filter(Boolean))];
        let allMaVachsInOrder = [];
        const editSpMap = new Map();
        if (maVtsInOrder.length > 0) {
            const [{ data: vachData }, { data: spEditData }] = await Promise.all([
                sb.from('ton_kho_update').select('ma_vach').in('ma_vt', maVtsInOrder),
                sb.from('san_pham').select('ma_vt, quy_cach, dong_goi, quy_cach_nho, dong_goi_nho').in('ma_vt', maVtsInOrder)
            ]);
            if (vachData) {
                allMaVachsInOrder = vachData.map(v => v.ma_vach);
            }
            (spEditData || []).forEach(sp => {
                const k = String(sp.ma_vt || '').trim().toUpperCase();
                if (k && !editSpMap.has(k)) editSpMap.set(k, sp);
            });
        }

        const pendingAmounts = await getPendingAmountsByMaVach(allMaVachsInOrder, dh.ma_kho);

        const chiTietPromises = fetchedChiTiet.map(async (item) => {
            let lotOptions = [];
            let tonKhoData = null;
            let currentPending = pendingAmounts.get(item.ma_vach) || { nhap: 0, xuat: 0 };

            if (item.ma_vt) {
                const { data: lotData, error: lotError } = await sb.from('ton_kho_update')
                    .select('ma_vach, lot, date, ten_vt, tinh_trang, ton_cuoi, nganh, phu_trach, tray, nhap, xuat')
                    .eq('ma_vt', item.ma_vt);

                if (!lotError && lotData) {
                    const adjustedLotData = lotData.map(lot => {
                        return { ...lot, pendingData: pendingAmounts.get(lot.ma_vach) || { nhap: 0, xuat: 0 } };
                    });

                    lotOptions = adjustedLotData;
                    tonKhoData = adjustedLotData.find(opt => opt.ma_vach === item.ma_vach);
                }
            }
            const mappedItem = {
                ...item,
                sl: item.nhap || item.xuat,
                originalQty: item.nhap || item.xuat,
                ma_vach_valid: true,
                lotOptions: lotOptions,
                tonKhoData: tonKhoData,
                pendingData: currentPending
            };
            applyItemPackagingFromSp(mappedItem, editSpMap.get(String(item.ma_vt || '').trim().toUpperCase()));
            return mappedItem;
        });

        chiTietItems = await Promise.all(chiTietPromises);

        // Giữ nguyên từng dòng chi tiết (KHÔNG tự động gộp cộng dồn khi mở xem/sửa đơn!)
        // Người dùng có thể bấm nút "Gộp" chủ động để xem tạm (không lưu gộp vào DB)
        const loaiDon = dh.ma_kho.startsWith('IN') ? 'Nhap' : 'Xuat';
        if (loaiDon === 'Xuat') {
            chiTietItems = chiTietItems.filter(Boolean).map(item => {
                const newItem = { ...item };
                const isTB = item.loai === 'Trưng Bày';
                const isTH = item.loai === 'Tiêu Hao';
                newItem.tb = isTB ? (item.xuat || 0) : 0;
                newItem.th = isTH ? (item.xuat || 0) : 0;
                newItem.tbId = isTB ? item.id : null;
                newItem.thId = isTH ? item.id : null;
                newItem.sl = item.xuat || 0;
                // Bỏ thuộc tính loai để tránh nhầm lẫn trên UI
                delete newItem.loai;
                return newItem;
            });
        } else {
            // Đối với đơn Nhập
            chiTietItems.forEach(item => {
                if (item) {
                    item.tb = 0;
                    item.th = 0;
                    item.sl = item.nhap || 0;
                }
            });
        }

        initialChiTietItems = JSON.parse(JSON.stringify(chiTietItems));
    }

    renderFileList();
    renderChiTietTable();
    modal.classList.remove('hidden');
}

async function syncChiTietDonHang(ma_kho_don_hang, donHangInfo) {
    const itemsToAdd = [];
    const itemsToUpdate = [];

    // Lấy danh sách ID các dòng hiện đang có trong DB của đơn hàng này
    const { data: existingRows, error: fetchError } = await sb
        .from('chi_tiet')
        .select('id')
        .eq('ma_kho', ma_kho_don_hang);
    if (fetchError) throw fetchError;
    const dbRowIds = (existingRows || []).map(r => r.id);

    for (const item of chiTietItems) {
        if (!item) continue;
        if (!item.nganh && item.tonKhoData) item.nganh = item.tonKhoData.nganh;
        if (!item.phu_trach && item.tonKhoData) item.phu_trach = item.tonKhoData.phu_trach;
    }

    let currentStt = 1;
    chiTietItems.forEach((item) => {
        if (!item) return;

        const createRowData = (loaiVal, slVal, ycVal, rowId) => {
            const finalRowId = (rowId && !rowId.toString().startsWith('new-'))
                ? rowId
                : crypto.randomUUID();

            const rowObj = {
                stt: currentStt++,
                id: finalRowId,
                ma_kho: ma_kho_don_hang,
                thoi_gian: donHangInfo.thoi_gian,
                ma_nx: donHangInfo.ma_nx,
                ma_vt: item.ma_vt,
                ma_vach: item.ma_vach,
                ten_vt: item.ten_vt,
                lot: item.lot,
                date: item.date,
                yc_sl: ycVal,
                nhap: donHangInfo.loai_don === 'Nhap' ? slVal : 0,
                xuat: donHangInfo.loai_don === 'Xuat' ? slVal : 0,
                loai: loaiVal,
                yeu_cau: donHangInfo.yeu_cau,
                muc_dich: donHangInfo.muc_dich,
                nganh: item.nganh,
                phu_trach: item.phu_trach,
            };
            if (donHangInfo.created_at) {
                rowObj.created_at = donHangInfo.created_at;
            }
            return rowObj;
        };

        if (donHangInfo.loai_don === 'Xuat') {
            const tbVal = parseFloat(item.tb) || 0;
            const thVal = parseFloat(item.th) || 0;
            const ycVal = parseFloat(item.yc_sl) || 0;

            if (tbVal > 0 && thVal > 0) {
                let yc_th = thVal;
                let yc_tb = ycVal - yc_th;
                if (yc_tb < tbVal) {
                    yc_tb = tbVal;
                    yc_th = ycVal - yc_tb;
                }

                const tbRowId = item.tbId || null;
                const thRowId = (item.thId && item.thId !== tbRowId) ? item.thId : null;
                const rowTB = createRowData('Trưng Bày', tbVal, yc_tb, tbRowId);
                const rowTH = createRowData('Tiêu Hao', thVal, yc_th, thRowId);

                if (tbRowId && !tbRowId.toString().startsWith('new-')) {
                    itemsToUpdate.push(rowTB);
                } else {
                    itemsToAdd.push(rowTB);
                }

                if (thRowId && !thRowId.toString().startsWith('new-')) {
                    itemsToUpdate.push(rowTH);
                } else {
                    itemsToAdd.push(rowTH);
                }
            } else if (tbVal > 0) {
                const targetTbId = item.tbId || item.thId || item.id;
                const rowTB = createRowData('Trưng Bày', tbVal, ycVal, targetTbId);
                if (targetTbId && !targetTbId.toString().startsWith('new-')) {
                    itemsToUpdate.push(rowTB);
                } else {
                    itemsToAdd.push(rowTB);
                }
            } else if (thVal > 0) {
                const targetThId = item.thId || item.tbId || item.id;
                const rowTH = createRowData('Tiêu Hao', thVal, ycVal, targetThId);
                if (targetThId && !targetThId.toString().startsWith('new-')) {
                    itemsToUpdate.push(rowTH);
                } else {
                    itemsToAdd.push(rowTH);
                }
            } else {
                const defaultId = item.thId || item.tbId || item.id;
                const rowDefault = createRowData('Tiêu Hao', 0, ycVal, defaultId);
                if (defaultId && !defaultId.toString().startsWith('new-')) {
                    itemsToUpdate.push(rowDefault);
                } else {
                    itemsToAdd.push(rowDefault);
                }
            }
        } else {
            const rowNhap = createRowData(null, parseFloat(item.sl) || 0, parseFloat(item.yc_sl) || 0, item.id);
            if (item.id && !item.id.toString().startsWith('new-')) {
                itemsToUpdate.push(rowNhap);
            } else {
                itemsToAdd.push(rowNhap);
            }
        }
    });

    const currentIds = new Set();
    itemsToUpdate.forEach(row => currentIds.add(row.id));
    itemsToAdd.forEach(row => currentIds.add(row.id));

    const idsToDelete = dbRowIds.filter(id => !currentIds.has(id));

    const promises = [];
    if (idsToDelete.length > 0) {
        promises.push(sb.from('chi_tiet').delete().in('id', idsToDelete));
    }
    if (itemsToUpdate.length > 0) {
        promises.push(sb.from('chi_tiet').upsert(itemsToUpdate));
    }
    if (itemsToAdd.length > 0) {
        promises.push(sb.from('chi_tiet').insert(itemsToAdd));
    }

    const results = await Promise.all(promises);
    for (const result of results) {
        if (result.error) throw result.error;
    }
}

const fileToBase64 = file => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result);
    reader.onerror = error => reject(error);
});

async function saveOrderForOfflineSync() {
    showLoading(true);
    try {
        const ma_kho_orig = document.getElementById('don-hang-edit-mode-ma-kho').value;
        const isEdit = !!ma_kho_orig;

        const donHangData = {
            ma_kho: getElValue('don-hang-modal-ma-kho', true),
            thoi_gian: getElValue('don-hang-modal-thoi-gian'),
            ma_nx: getElValue('don-hang-modal-ma-nx', true),
            yeu_cau: getElValue('don-hang-modal-yeu-cau', true),
            nganh: getElValue('don-hang-modal-nganh', true),
            muc_dich: getElValue('don-hang-modal-muc-dich', true),
            ghi_chu: getElValue('don-hang-modal-ghi-chu', true),
            file: []
        };
        if (!isEdit) {
            donHangData.created_at = new Date().toISOString();
        }

        const newFilesPromises = selectedDonHangFiles.map(async file => ({
            name: file.name,
            type: file.type,
            base64: await fileToBase64(file)
        }));
        const newFiles = await Promise.all(newFilesPromises);

        const jobPayload = {
            isEdit,
            ma_kho_orig,
            donHangData,
            chiTietItems: JSON.parse(JSON.stringify(chiTietItems)),
            initialChiTietItems: JSON.parse(JSON.stringify(initialChiTietItems)),
            newFiles,
            initialExistingFiles,
            currentExistingFiles
        };

        addJobToOfflineQueue({
            type: 'save-don-hang',
            payload: jobPayload
        });

        showToast('Mất kết nối. Đơn hàng đã được lưu tạm và sẽ tự động đồng bộ.', 'info');
        forceCloseDonHangModal();
    } catch (error) {
        showToast(`Lỗi khi lưu offline: ${error.message}`, 'error');
    } finally {
        showLoading(false);
    }
}


async function handleSaveDonHang(e, printAction = null) {
    e.preventDefault();

    const requiredFields = {
        'don-hang-modal-thoi-gian': "Thời Gian",
        'don-hang-modal-yeu-cau': "Yêu Cầu",
        'don-hang-modal-nganh': "Ngành",
        'don-hang-modal-ma-nx': "Mã NX",
        'don-hang-modal-muc-dich': "Mục Đích"
    };

    for (const [id, name] of Object.entries(requiredFields)) {
        const el = document.getElementById(id);
        if (!el) {
            showToast(`Lỗi cấu hình: Thiếu trường "${name}" (id: ${id}).`, 'error');
            return;
        }
        if (!el.value) {
            showToast(`Trường "${name}" là bắt buộc.`, 'error');
            return;
        }
    }

    if (chiTietItems.filter(Boolean).length === 0) {
        showToast('Phải có ít nhất một vật tư trong đơn hàng.', 'error');
        return;
    }

    if (isNhapTraMode) {
        const hasMismatch = chiTietItems.some(item => parseFloat(item.sl) !== parseFloat(item.yc_sl));
        if (hasMismatch) {
            showToast('Số lượng thực nhập (SL) phải bằng Yêu Cầu (Y/c) đối với đơn Nhập Trả.', 'error');
            return;
        }
    }

    for (const item of chiTietItems) {
        if (!item) continue;
        const eaOut = parsePositiveNumber(item.quy_cach);
        const eaIn = parsePositiveNumber(item.quy_cach_nho);
        if (eaIn !== null && (eaOut === null || eaIn >= eaOut)) {
            showToast(`Mã ${item.ma_vt || ''}: QC nhỏ (${eaIn}) phải nhỏ hơn EA ngoài (${eaOut ?? 'trống'}).`, 'error');
            return;
        }
        if (isDuplicatePackagingUnit(item.dong_goi, item.dong_goi_nho)) {
            showToast(`Mã ${item.ma_vt || ''}: ĐG nhỏ ("${item.dong_goi_nho}") không được trùng với ĐG ngoài ("${item.dong_goi}").`, 'error');
            return;
        }
    }

    const loai_don = document.getElementById('don-hang-modal-loai-don').value;
    if (loai_don === 'Xuat') {
        for (let i = 0; i < chiTietItems.length; i++) {
            const item = chiTietItems[i];
            if (!item) continue;
            const tbVal = parseFloat(item.tb) || 0;
            const thVal = parseFloat(item.th) || 0;
            const slVal = parseFloat(item.sl) || 0;
            if (tbVal + thVal !== slVal) {
                showToast(`Dòng ${i + 1} (${item.ten_vt || item.ma_vt || ''}): Tổng TB (${tbVal}) và TH (${thVal}) phải bằng SL xuất (${slVal}).`, 'error');
                return;
            }
        }
    }

    if (!navigator.onLine) {
        await saveOrderForOfflineSync();
        return;
    }

    if (document.getElementById('save-don-hang-btn').disabled) {
        showToast('Mã Kho hoặc Mã NX không hợp lệ hoặc đang được kiểm tra.', 'error');
        return;
    }

    showLoading(true);
    try {
        const ma_kho_orig = getElValue('don-hang-edit-mode-ma-kho');
        const isEdit = !!ma_kho_orig;

        const orderCreatedAt = isEdit ? (editingOrderCreatedAt || null) : new Date().toISOString();
        const donHangData = {
            ma_kho: getElValue('don-hang-modal-ma-kho', true),
            thoi_gian: getElValue('don-hang-modal-thoi-gian'),
            ma_nx: getElValue('don-hang-modal-ma-nx', true),
            yeu_cau: getElValue('don-hang-modal-yeu-cau', true),
            nganh: getElValue('don-hang-modal-nganh', true),
            muc_dich: getElValue('don-hang-modal-muc-dich', true),
            ghi_chu: getElValue('don-hang-modal-ghi-chu', true),
        };
        if (!isEdit && orderCreatedAt) {
            donHangData.created_at = orderCreatedAt;
        }

        // Kiểm tra số lượng kiện trống trong ghi chú nếu Mã NX đã hoàn tất (không có dấu gạch ngang cuối)
        if (donHangData.ma_nx && !donHangData.ma_nx.endsWith('-')) {
            if (donHangData.ghi_chu.includes("... Kiện") || donHangData.ghi_chu.includes("...Kiện")) {
                showToast('Mã NX đã xử lý xong, vui lòng điền số lượng kiện vào phần Ghi Chú.', 'error');
                const ghiChuEl = document.getElementById('don-hang-modal-ghi-chu');
                ghiChuEl.focus();
                return;
            }
        }

        for (const key in donHangData) {
            if (typeof donHangData[key] === 'string' && donHangData[key].startsWith('__MISSING_ELEMENT_')) {
                throw new Error(`Không thể lưu: Thiếu phần tử DOM cho trường ${key}.`);
            }
        }

        const loai_don = getElValue('don-hang-modal-loai-don');

        const filesToRemove = initialExistingFiles.filter(url => !currentExistingFiles.includes(url));
        if (filesToRemove.length > 0) {
            const filePathsToRemove = filesToRemove.map(url => {
                try {
                    const path = new URL(url).pathname.split('/file_don_hang/')[1];
                    return path ? decodeURIComponent(path) : null;
                } catch (e) { console.error("Invalid URL for file deletion:", url, e); return null; }
            }).filter(Boolean);
            if (filePathsToRemove.length > 0) await sb.storage.from('file_don_hang').remove(filePathsToRemove);
        }

        let uploadedFileUrls = [];
        if (selectedDonHangFiles.length > 0) {
            const baseTs = Date.now();
            const uploadPromises = selectedDonHangFiles.map(async (file, idx) => {
                const safeFileName = sanitizeFileName(file.name);
                const filePath = `${donHangData.ma_kho}/${baseTs + idx}-${safeFileName}`;
                const res = await sb.storage.from('file_don_hang').upload(filePath, file);
                return { res, originalName: file.name };
            });
            const uploadResults = await Promise.all(uploadPromises);
            for (const { res, originalName } of uploadResults) {
                if (res.error) throw new Error(`Lỗi tải file: ${res.error.message}`);
                const { data: urlData } = sb.storage.from('file_don_hang').getPublicUrl(res.data.path);
                uploadedFileUrls.push(buildAttachmentStoredUrl(urlData.publicUrl, originalName));
            }
        }
        donHangData.file = [...currentExistingFiles, ...uploadedFileUrls];

        const { error: donHangError } = isEdit
            ? await sb.from('don_hang').update(donHangData).eq('ma_kho', ma_kho_orig)
            : await sb.from('don_hang').insert(donHangData);
        if (donHangError) throw donHangError;

        // Tự động kiểm tra và lưu các LOT mới vào bảng tồn kho (ton_kho) nếu chưa tồn tại
        const allMaVachs = [...new Set(chiTietItems.filter(i => i && i.ma_vach).map(i => i.ma_vach))];
        if (allMaVachs.length > 0) {
            const { data: existingRows } = await sb.from('ton_kho').select('ma_vach').in('ma_vach', allMaVachs);
            const existingMaVachSet = new Set((existingRows || []).map(r => r.ma_vach));

            const newTonKhoToInsert = [];
            for (const item of chiTietItems) {
                if (!item || !item.ma_vach || existingMaVachSet.has(item.ma_vach)) continue;

                existingMaVachSet.add(item.ma_vach);

                let phuTrach = item.phu_trach || '';
                let tenVt = item.ten_vt || '';
                let nganh = item.nganh || donHangData.nganh || '';

                if (!phuTrach || !tenVt) {
                    let spQuery = sb.from('san_pham').select('ten_vt, phu_trach, nganh').eq('ma_vt', item.ma_vt);
                    if (nganh) {
                        spQuery = spQuery.eq('nganh', nganh);
                    }
                    const { data: spData } = await spQuery.limit(1);
                    if (spData && spData.length > 0) {
                        if (!phuTrach) phuTrach = spData[0].phu_trach || '';
                        if (!tenVt) tenVt = spData[0].ten_vt || '';
                        if (!nganh) nganh = spData[0].nganh || '';
                    } else {
                        const { data: fallbackSp } = await sb.from('san_pham').select('ten_vt, phu_trach, nganh').eq('ma_vt', item.ma_vt).limit(1);
                        if (fallbackSp && fallbackSp.length > 0) {
                            if (!phuTrach) phuTrach = fallbackSp[0].phu_trach || '';
                            if (!tenVt) tenVt = fallbackSp[0].ten_vt || '';
                            if (!nganh) nganh = fallbackSp[0].nganh || '';
                        }
                    }
                }

                const tinhTrang = calculateTinhTrangFromDate(item.date);

                newTonKhoToInsert.push({
                    ma_vach: item.ma_vach,
                    ma_vt: item.ma_vt,
                    ten_vt: tenVt,
                    lot: item.lot,
                    date: item.date,
                    ton_dau: 0,
                    nhap: 0,
                    xuat: 0,
                    ton_cuoi: 0,
                    tinh_trang: tinhTrang,
                    tray: item.tray || '',
                    nganh: nganh,
                    phu_trach: phuTrach,
                    note: ''
                });
            }

            if (newTonKhoToInsert.length > 0) {
                const { error: insertTonKhoError } = await sb.from('ton_kho').upsert(newTonKhoToInsert, { onConflict: 'ma_vach', ignoreDuplicates: true });
                if (insertTonKhoError) {
                    console.error("Lỗi khi lưu LOT mới vào tồn kho:", insertTonKhoError);
                }
            }
        }

        await syncChiTietDonHang(donHangData.ma_kho, { ...donHangData, loai_don, created_at: orderCreatedAt });

        // Đồng bộ quy cách (EA) và đóng gói (mặc định Hộp) vào bảng san_pham cho Đơn Nhập mới nếu có bổ sung/chỉnh sửa
        const updatedSpecCount = (loai_don === 'Nhap' && !isNhapTraMode)
            ? await saveUpdatedPackagingSpecsToSanPham(chiTietItems, donHangData.nganh)
            : 0;

        // Nếu là đơn Nhập/Nhập Trả: cập nhật Tray vào tồn kho theo ma_vach
        // Đọc thẳng từ DOM để lấy cả giá trị tray đã có sẵn (không chỉ những ô người dùng vừa đổi)
        if (loai_don === 'Nhap') {
            const trayInputEls = document.querySelectorAll('.chi-tiet-tray-input');
            const trayMap = new Map();
            trayInputEls.forEach(el => {
                const itemId = el.dataset.id;
                const trayVal = el.value.trim();
                if (trayVal) trayMap.set(itemId, trayVal);
            });

            if (trayMap.size > 0) {
                const trayPromises = [];
                chiTietItems.forEach(item => {
                    if (!item || !item.ma_vach) return;
                    const trayVal = trayMap.get(String(item.id));
                    if (trayVal !== undefined) {
                        // Lưu vào bảng thật ton_kho theo ma_vach (Code + Lot + EXP)
                        trayPromises.push(
                            sb.from('ton_kho').update({ tray: trayVal }).eq('ma_vach', item.ma_vach)
                        );
                    }
                });
                if (trayPromises.length > 0) await Promise.all(trayPromises);
            }
        }

        showToast(updatedSpecCount > 0 ? `Lưu đơn hàng & cập nhật quy cách (EA) cho ${updatedSpecCount} vật tư!` : 'Lưu đơn hàng thành công!', 'success');

        if (printAction === 'print') {
            const isXuat = donHangData.ma_kho.startsWith('OUT');
            if (isXuat) {
                showPrintChoiceModal(donHangData.ma_kho);
            } else {
                openPrintPreviewModal(`print.html?ma_kho=${donHangData.ma_kho}`, `Phiếu Nhập Kho - ${donHangData.ma_kho}`);
            }
        }

        forceCloseDonHangModal();
        const pageToFetch = isEdit ? viewStates['view-don-hang'].currentPage : 1;
        fetchDonHang(pageToFetch, false);
    } catch (error) {
        if (error.code === '23505') showToast(`Mã kho "${getElValue('don-hang-modal-ma-kho')}" đã tồn tại.`, 'error');
        else showToast(`Lỗi: ${error.message}`, 'error');
        console.error("Save error:", error);
    } finally {
        if (!printAction) showLoading(false);
    }
}

// --- DELETE VERIFICATION MODAL ---
async function showDeleteVerifyModal() {
    return new Promise(resolve => {
        const modal = document.getElementById('delete-verify-modal');
        if (!modal) {
            console.error("delete-verify-modal not found");
            resolve(false);
            return;
        }

        const emailInput = document.getElementById('delete-verify-email');
        const passwordInput = document.getElementById('delete-verify-password');
        const confirmBtn = document.getElementById('delete-verify-confirm-btn');
        const cancelBtn1 = document.getElementById('delete-verify-cancel-btn');
        const cancelBtn2 = document.getElementById('delete-verify-cancel-btn-2');

        // Reset inputs
        emailInput.value = '';
        passwordInput.value = '';

        const cleanup = (result) => {
            modal.classList.add('hidden');
            confirmBtn.onclick = null;
            cancelBtn1.onclick = null;
            cancelBtn2.onclick = null;
            passwordInput.onkeydown = null;
            resolve(result);
        };

        const handleConfirm = async () => {
            const email = emailInput.value.trim();
            const password = passwordInput.value;

            if (!email || !password) {
                showToast("Vui lòng nhập đầy đủ thông tin.", "error");
                return;
            }

            // Kiểm tra xem có đúng là user hiện tại không
            if (email !== currentUser.gmail) {
                showToast("Tên đăng nhập không đúng với tài khoản hiện tại.", "error");
                return;
            }

            showLoading(true);
            try {
                // Kiểm tra mật khẩu trực tiếp từ bảng user để tránh làm mới session_id gây đăng xuất
                const { data: userFromDb, error } = await sb
                    .from('user')
                    .select('mat_khau')
                    .eq('gmail', email)
                    .single();

                if (error || !userFromDb || userFromDb.mat_khau !== password) {
                    showToast("Xác thực thất bại: Mật khẩu không chính xác.", "error");
                    return;
                }

                // Thành công
                cleanup(true);
            } catch (err) {
                showToast("Lỗi xác thực: " + err.message, "error");
            } finally {
                showLoading(false);
            }
        };

        cancelBtn1.onclick = () => cleanup(false);
        cancelBtn2.onclick = () => cleanup(false);
        confirmBtn.onclick = handleConfirm;

        passwordInput.onkeydown = (e) => {
            if (e.key === 'Enter') handleConfirm();
        };

        modal.classList.remove('hidden');
        passwordInput.focus();
    });
}

async function handleDeleteMultipleDonHang() {
    const selectedIds = [...viewStates['view-don-hang'].selected];
    if (selectedIds.length === 0) return;

    // Kiểm tra bảo mật: Không cho phép xóa đơn đã hoàn thành
    const selectedOrders = cache.donHangList.filter(dh => selectedIds.includes(dh.ma_kho));
    const hasCompletedOrder = selectedOrders.some(dh => dh.ma_nx && !dh.ma_nx.endsWith('-'));

    if (hasCompletedOrder) {
        showToast("Không thể xóa đơn hàng đã hoàn thành.", "error");
        return;
    }

    // Yêu cầu xác thực mật khẩu trước khi xóa
    const verified = await showDeleteVerifyModal();
    if (!verified) return;

    showLoading(true);
    try {
        await sb.from('chi_tiet').delete().in('ma_kho', selectedIds);
        for (const ma_kho of selectedIds) {
            const { data: list, error } = await sb.storage.from('file_don_hang').list(ma_kho);
            if (list && list.length > 0) {
                const filesToRemove = list.map(x => `${ma_kho}/${x.name}`);
                await sb.storage.from('file_don_hang').remove(filesToRemove);
            }
        }
        const { error: deleteError } = await sb.from('don_hang').delete().in('ma_kho', selectedIds);
        if (deleteError) throw deleteError;

        showToast(`Đã xóa ${selectedIds.length} đơn hàng.`, 'success');
        fetchDonHang(1, false);
    } catch (error) {
        showToast(`Lỗi khi xóa: ${error.message}`, 'error');
    } finally {
        showLoading(false);
    }
}

async function batchUpdateItemsFromMaVt(itemsWithMaVt) {
    if (!itemsWithMaVt || itemsWithMaVt.length === 0) return;

    // Giữ nguyên hoa/thường gốc khi tra cứu (VD: "2200J (Mega Vac)"), đồng thời kèm bản chữ hoa để hỗ trợ gõ thường các mã in hoa (VD: "gen11" -> "GEN11")
    const uniqueRawMaVts = [...new Set(itemsWithMaVt.map(x => (x.ma_vt || '').trim()).filter(Boolean))];
    if (uniqueRawMaVts.length === 0) return;
    const queryCandidates = [...new Set([...uniqueRawMaVts, ...uniqueRawMaVts.map(v => v.toUpperCase())])];

    const currentNganh = document.getElementById('don-hang-modal-nganh')?.value || '';
    const ma_kho_orig = document.getElementById('don-hang-edit-mode-ma-kho')?.value || '';

    // 1. Chạy song song query ton_kho_update và query san_pham bằng 1 lượt Promise.all
    const [lotRes, spRes] = await Promise.all([
        sb.from('ton_kho_update')
            .select('ma_vach, ma_vt, lot, date, ten_vt, tinh_trang, ton_cuoi, nganh, phu_trach, tray, nhap, xuat')
            .in('ma_vt', queryCandidates),
        sb.from('san_pham')
            .select('ma_vt, ten_vt, phu_trach, nganh, quy_cach, dong_goi, quy_cach_nho, dong_goi_nho')
            .in('ma_vt', queryCandidates)
    ]);

    let lotData = lotRes.data || [];
    let spData = spRes.data || [];

    // 1b. Fallback tìm không phân biệt hoa/thường cho các mã hỗn hợp hoa-thường khi người dùng dán toàn chữ thường (VD: "2200j (mega vac)")
    const matchedKeys = new Set([
        ...lotData.map(l => (l.ma_vt || '').trim().toUpperCase()),
        ...spData.map(s => (s.ma_vt || '').trim().toUpperCase())
    ]);
    const unmatchedRaws = uniqueRawMaVts.filter(raw => !matchedKeys.has(raw.toUpperCase()));
    if (unmatchedRaws.length > 0) {
        const fallbackResults = await Promise.all(unmatchedRaws.map(raw =>
            Promise.all([
                sb.from('ton_kho_update')
                    .select('ma_vach, ma_vt, lot, date, ten_vt, tinh_trang, ton_cuoi, nganh, phu_trach, tray, nhap, xuat')
                    .ilike('ma_vt', raw),
                sb.from('san_pham')
                    .select('ma_vt, ten_vt, phu_trach, nganh, quy_cach, dong_goi, quy_cach_nho, dong_goi_nho')
                    .ilike('ma_vt', raw)
            ])
        ));
        fallbackResults.forEach(([fLot, fSp]) => {
            if (fLot?.data?.length) lotData = lotData.concat(fLot.data);
            if (fSp?.data?.length) spData = spData.concat(fSp.data);
        });
    }

    // Map sản phẩm theo ma_vt (không phân biệt hoa/thường)
    const spMap = new Map();
    spData.forEach(sp => {
        const key = (sp.ma_vt || '').trim().toUpperCase();
        if (!spMap.has(key) || (currentNganh && sp.nganh === currentNganh)) {
            spMap.set(key, sp);
        }
    });

    // 2. Lấy pending amounts cho tất cả mã vạch của các LOT trong 1 lần gọi duy nhất
    let pendingAmounts = new Map();
    if (lotData.length > 0) {
        const allMaVachs = [...new Set(lotData.map(l => l.ma_vach).filter(Boolean))];
        pendingAmounts = await getPendingAmountsByMaVach(allMaVachs, ma_kho_orig);
    }

    // Map danh sách lot options theo ma_vt (không phân biệt hoa/thường)
    const lotOptionsMap = new Map();
    lotData.forEach(lot => {
        const key = (lot.ma_vt || '').trim().toUpperCase();
        if (!lotOptionsMap.has(key)) {
            lotOptionsMap.set(key, []);
        }
        lotOptionsMap.get(key).push({
            ...lot,
            pendingData: pendingAmounts.get(lot.ma_vach) || { nhap: 0, xuat: 0 }
        });
    });

    // 3. Cập nhật tức thì vào từng item trong bộ nhớ (giữ nguyên hoa/thường chuẩn từ DB hoặc dữ liệu dán)
    itemsWithMaVt.forEach(({ item, ma_vt }) => {
        const rawMaVt = (ma_vt || '').trim();
        const lookupKey = rawMaVt.toUpperCase();
        const lots = lotOptionsMap.get(lookupKey) || [];
        const sp = spMap.get(lookupKey);

        item.ma_vt = lots[0]?.ma_vt || sp?.ma_vt || rawMaVt;
        item.tonKhoData = null;
        item.pendingData = { nhap: 0, xuat: 0 };
        item.ma_vach_valid = false;
        item.isNewLot = false;

        if (lots.length > 0) {
            item.lotOptions = lots;
            item.ten_vt = lots[0]?.ten_vt || sp?.ten_vt || '';
            item.nganh = lots[0]?.nganh || sp?.nganh || currentNganh;
            item.phu_trach = lots[0]?.phu_trach || sp?.phu_trach || '';

            // Nếu item đã có sẵn lot từ dữ liệu dán, kiểm tra xem có khớp lot trong tồn kho không
            if (item.lot) {
                const matched = lots.find(l => (l.lot || '').trim().toUpperCase() === item.lot.trim().toUpperCase());
                if (matched) {
                    item.ma_vach = matched.ma_vach;
                    item.date = matched.date || item.date;
                    item.tonKhoData = matched;
                    item.pendingData = matched.pendingData;
                    item.ma_vach_valid = true;
                    item.isNewLot = false;
                }
            } else {
                item.lot = null;
                item.date = null;
                item.ma_vach = null;
            }
        } else {
            item.lotOptions = [];
            item.lot = item.lot || null;
            item.date = item.date || null;
            item.ma_vach = item.ma_vach || null;
            item.ten_vt = sp?.ten_vt || 'Không rõ';
            item.nganh = sp?.nganh || currentNganh;
            item.phu_trach = sp?.phu_trach || '';
        }

        // Áp dụng EA (quy_cach) & đóng gói từ bảng san_pham và tự tính Box / Y/c
        applyItemPackagingFromSp(item, sp);
    });
}

async function updateItemFromMaVt(item, ma_vt) {
    if (!item || !ma_vt) return item;
    await batchUpdateItemsFromMaVt([{ item, ma_vt }]);
    return item;
}

async function handleMaVtAutocomplete(input) {
    const row = input.closest('tr');
    const id = row.dataset.id;
    const item = chiTietItems.find(i => i && i.id == id);
    const nganh = document.getElementById('don-hang-modal-nganh').value;
    if (!item || !nganh) {
        if (!nganh) showToast('Vui lòng chọn Ngành trong Thông Tin Chung trước.', 'info');
        return;
    }

    item.ma_vt = input.value;
    const escapedSearch = (input.value || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    const { data, error } = await sb.from('san_pham')
        .select('ma_vt, ten_vt')
        .eq('nganh', nganh)
        .or(`ma_vt.ilike."%${escapedSearch}%",ten_vt.ilike."%${escapedSearch}%"`)
        .limit(10);

    if (error) { console.error(error); return; }

    openAutocomplete(input, data || [], {
        valueKey: 'ma_vt',
        primaryTextKey: 'ma_vt',
        secondaryTextKey: 'ten_vt',
        width: '350px',
        onSelect: async (selectedValue) => {
            input.value = selectedValue;
            await updateItemFromMaVt(item, selectedValue);
            renderChiTietTable();
        }
    });
}

function hasDonHangChanges() {
    const currentData = {
        thoi_gian: getElValue('don-hang-modal-thoi-gian'),
        loai_don: getElValue('don-hang-modal-loai-don'),
        yeu_cau: getElValue('don-hang-modal-yeu-cau', true),
        nganh: getElValue('don-hang-modal-nganh', true),
        ma_nx: getElValue('don-hang-modal-ma-nx', true),
        muc_dich: getElValue('don-hang-modal-muc-dich', true),
        ghi_chu: getElValue('don-hang-modal-ghi-chu', true),
    };

    for (const key in initialDonHangData) {
        if (initialDonHangData[key] !== currentData[key] && !String(currentData[key]).startsWith('__MISSING_ELEMENT_')) {
            return true;
        }
    }

    if (selectedDonHangFiles.length > 0) return true;
    if (initialExistingFiles.length !== currentExistingFiles.length) return true;

    if (chiTietItems.length !== initialChiTietItems.length) return true;

    const getComparableItem = ({ ma_vt, lot, date, yc_sl, sl, tb, th, loai, quy_cach, dong_goi, quy_cach_nho, dong_goi_nho }) => ({
        ma_vt, lot, date, yc_sl, sl, tb, th, loai, quy_cach, dong_goi, quy_cach_nho, dong_goi_nho
    });
    try {
        const initialChiTietItemsFiltered = initialChiTietItems.map(getComparableItem);
        const currentChiTietItemsFiltered = chiTietItems.map(getComparableItem);
        if (JSON.stringify(initialChiTietItemsFiltered) !== JSON.stringify(currentChiTietItemsFiltered)) return true;
    } catch (e) {
        console.error("Error comparing chi tiet items:", e);
        return true;
    }

    return false;
}

function forceCloseDonHangModal() {
    document.getElementById('don-hang-modal').classList.add('hidden');
}

async function closeDonHangModalWithConfirm() {
    if (document.getElementById('save-don-hang-btn').classList.contains('hidden')) {
        forceCloseDonHangModal();
        return;
    }
    if (!hasDonHangChanges()) {
        forceCloseDonHangModal();
        return;
    }

    const confirmed = await showConfirm('Bạn có chắc muốn đóng? Mọi thay đổi chưa lưu sẽ bị mất.');
    if (confirmed) {
        forceCloseDonHangModal();
    }
}

export function initDonHangView() {
    const viewContainer = document.getElementById('view-don-hang');
    const role = currentUser?.phan_quyen;
    const isAdminOrUser = role === 'Admin' || role === 'User';
    if (viewContainer) {
        viewContainer.querySelectorAll('.dh-admin-only').forEach(el => el.classList.toggle('hidden', !isAdminOrUser));
    }

    initDonHangQuickStockSearch();

    const table = document.getElementById('don-hang-table') || document.querySelector('#view-don-hang table');
    if (table) {
        applyDonHangColumnOrder(table);
        initDonHangColumnsModal();
        applyDonHangColumnState();
        updateDonHangSortButtonUI();
        initResizableTable(table, 'don_hang_col_widths');
        initSortableDonHangColumns(table);
    }

    const triggerFetch = debounce(() => fetchDonHang(1), 500);

    const searchInput = document.getElementById('don-hang-search');
    if (searchInput) {
        searchInput.addEventListener('input', e => {
            viewStates['view-don-hang'].searchTerm = e.target.value;
            updateFilterButtonTexts('don-hang');
            triggerFetch();
        });
    }

    const fromDateInput = document.getElementById('don-hang-filter-from-date');
    if (fromDateInput) {
        fromDateInput.addEventListener('change', e => {
            viewStates['view-don-hang'].filters.from_date = e.target.value;
            updateFilterButtonTexts('don-hang');
            fetchDonHang(1);
        });
    }

    const toDateInput = document.getElementById('don-hang-filter-to-date');
    if (toDateInput) {
        toDateInput.addEventListener('change', e => {
            viewStates['view-don-hang'].filters.to_date = e.target.value;
            updateFilterButtonTexts('don-hang');
            fetchDonHang(1);
        });
    }

    if (viewContainer) {
        viewContainer.addEventListener('click', e => {
            const filterBtn = e.target.closest('.filter-btn');
            if (filterBtn) {
                e.stopPropagation();
                openTonKhoFilterPopover(filterBtn, 'view-don-hang');
                return;
            }

            const sortBtn = e.target.closest('.sort-btn');
            if (sortBtn) {
                e.stopPropagation();
                const sortKey = sortBtn.dataset.sortKey;
                if (!sortKey) return;

                const state = viewStates['view-don-hang'];
                if (state.sortBy === sortKey) {
                    if (state.sortAsc === true) {
                        state.sortAsc = false;
                    } else {
                        state.sortBy = 'thoi_gian';
                        state.sortAsc = false;
                    }
                } else {
                    state.sortBy = sortKey;
                    state.sortAsc = true;
                }
                updateDonHangSortButtonUI();
                fetchDonHang(1);
                return;
            }
        });
    }

    const resetFiltersBtn = document.getElementById('don-hang-reset-filters');
    if (resetFiltersBtn) {
        resetFiltersBtn.addEventListener('click', () => {
            const state = viewStates['view-don-hang'];
            if (searchInput) searchInput.value = '';
            if (fromDateInput) fromDateInput.value = '';
            if (toDateInput) toDateInput.value = '';
            state.searchTerm = '';
            state.filters = {
                from_date: '',
                to_date: '',
                loai: [],
                trang_thai_xu_ly: [],
                ma_kho: [],
                thoi_gian: [],
                ma_nx: [],
                yeu_cau: [],
                nganh: [],
                muc_dich: [],
                ghi_chu: []
            };
            state.sortBy = 'thoi_gian';
            state.sortAsc = false;
            updateDonHangSortButtonUI();
            updateFilterButtonTexts('don-hang');
            fetchDonHang(1);
        });
    }

    document.getElementById('don-hang-table-body').addEventListener('click', async e => {
        const row = e.target.closest('tr'); if (!row || !row.dataset.id) return;
        const id = row.dataset.id;

        if (e.target.closest('.ma-kho-cell')) {
            const optimisticData = cache.donHangList.find(dh => dh.ma_kho === id);
            if (!optimisticData) return;

            if (currentUser.phan_quyen === 'View' && currentUser.ho_ten !== optimisticData.yeu_cau) {
                showToast("Bạn không có quyền xem chi tiết đơn hàng này.", 'error');
                return;
            }

            openDonHangModal(optimisticData, 'view');

            sb.from('don_hang').select('*').eq('ma_kho', id).single().then(({ data: freshData }) => {
                if (freshData && document.getElementById('don-hang-edit-mode-ma-kho').value === id) {
                    openDonHangModal(freshData, 'view');
                }
            });
            return;
        }

        const checkbox = row.querySelector('.don-hang-select-row');
        if (e.target !== checkbox) checkbox.checked = !checkbox.checked;
        viewStates['view-don-hang'].selected[checkbox.checked ? 'add' : 'delete'](id);
        row.classList.toggle('bg-blue-100', checkbox.checked);
        updateDonHangActionButtonsState();
        updateDonHangSelectionInfo();
    });

    document.getElementById('don-hang-select-all').addEventListener('click', e => {
        const isChecked = e.target.checked;
        document.querySelectorAll('.don-hang-select-row').forEach(cb => {
            const row = cb.closest('tr');
            if (row && cb.checked !== isChecked) {
                cb.checked = isChecked;
                const id = row.dataset.id;
                viewStates['view-don-hang'].selected[isChecked ? 'add' : 'delete'](id);
                row.classList.toggle('bg-blue-100', isChecked);
            }
        });
        updateDonHangActionButtonsState();
        updateDonHangSelectionInfo();
    });

    document.getElementById('don-hang-btn-add').addEventListener('click', () => openDonHangModal(null, 'add'));
    document.getElementById('don-hang-btn-nhap-tra').addEventListener('click', () => openDonHangModal(null, 'nhap-tra'));
    document.getElementById('don-hang-btn-edit').addEventListener('click', () => {
        const ma_kho = [...viewStates['view-don-hang'].selected][0];
        const optimisticData = cache.donHangList.find(dh => dh.ma_kho === ma_kho);
        if (optimisticData) {
            openDonHangModal(optimisticData, 'edit');
        }
    });
    document.getElementById('don-hang-btn-delete').addEventListener('click', handleDeleteMultipleDonHang);

    document.getElementById('don-hang-btn-print').addEventListener('click', () => {
        const selectedIds = [...viewStates['view-don-hang'].selected];
        if (selectedIds.length === 1) {
            const ma_kho = selectedIds[0];
            if (ma_kho.startsWith('IN')) {
                openPrintPreviewModal(`print.html?ma_kho=${ma_kho}`, `Phiếu Nhập Kho - ${ma_kho}`);
            } else {
                showPrintChoiceModal(ma_kho);
            }
        }
    });

    const printViewBtn = document.getElementById('print-don-hang-view-btn');
    if (printViewBtn) {
        printViewBtn.addEventListener('click', () => {
            const ma_kho = document.getElementById('don-hang-edit-mode-ma-kho').value;
            if (ma_kho) {
                if (ma_kho.startsWith('IN')) {
                    openPrintPreviewModal(`print.html?ma_kho=${ma_kho}`, `Phiếu Nhập Kho - ${ma_kho}`);
                } else {
                    showPrintChoiceModal(ma_kho);
                }
            }
        });
    }

    document.getElementById('print-choice-do-btn').addEventListener('click', () => {
        if (currentPrintChoiceMaKho) {
            openPrintPreviewModal(`print.html?ma_kho=${currentPrintChoiceMaKho}`, `Phiếu Xuất Kho - ${currentPrintChoiceMaKho}`);
            hidePrintChoiceModal();
        }
    });

    document.getElementById('print-choice-pkl-btn').addEventListener('click', () => {
        if (currentPrintChoiceMaKho) {
            openPrintPreviewModal(`print-pkl.html?ma_kho=${currentPrintChoiceMaKho}`, `Phiếu Lấy Hàng - ${currentPrintChoiceMaKho}`);
            hidePrintChoiceModal();
        }
    });

    document.getElementById('print-choice-cancel-btn').addEventListener('click', hidePrintChoiceModal);


    document.getElementById('cancel-don-hang-btn').addEventListener('click', closeDonHangModalWithConfirm);
    document.getElementById('close-don-hang-view-btn').addEventListener('click', closeDonHangModalWithConfirm);

    document.getElementById('save-don-hang-btn').addEventListener('click', (e) => handleSaveDonHang(e, null));
    document.getElementById('save-and-print-btn').addEventListener('click', (e) => handleSaveDonHang(e, 'print'));

    const maNxInput = document.getElementById('don-hang-modal-ma-nx');
    maNxInput.addEventListener('input', (e) => {
        debouncedValidateMaNx(e.target.value);
    });

    // YÊU CẦU: Nhấn Enter để tự điền mã gợi ý
    maNxInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            const suggestion = e.target.dataset.suggestion;
            if (suggestion) {
                e.preventDefault();
                e.target.value = suggestion;
                // Gọi lại validation ngay lập tức để cập nhật trạng thái
                debouncedValidateMaNx(suggestion);
            }
        }
    });

    // Chức năng cho cột Ghi Chú: Tự động điền 'Số Lượng : ' và thông minh hóa việc điền
    const ghiChuInput = document.getElementById('don-hang-modal-ghi-chu');
    if (ghiChuInput) {
        ghiChuInput.addEventListener('focus', function () {
            const loaiDon = document.getElementById('don-hang-modal-loai-don').value;
            if (loaiDon === 'Nhap') return;
            if (!this.value.trim()) {
                this.value = 'Số Lượng : ';
                const pos = this.value.length;
                setTimeout(() => this.setSelectionRange(pos, pos), 0);
            }
        });

        ghiChuInput.addEventListener('keydown', function (e) {
            const loaiDon = document.getElementById('don-hang-modal-loai-don').value;
            if (loaiDon === 'Nhap') return;

            if (e.key === 'Enter' && !e.shiftKey) {
                const start = this.selectionStart;
                const text = this.value;
                const lastLineStart = text.lastIndexOf('\n', start - 1) + 1;
                const currentLine = text.substring(lastLineStart, start);

                if (currentLine.startsWith('Số Lượng :')) {
                    e.preventDefault();
                    let slRaw = currentLine.replace('Số Lượng :', '').trim();
                    let slText = slRaw || '1';
                    if (slRaw && !isNaN(slRaw.replace(',', '.'))) {
                        slText = slRaw + ' Kiện';
                    } else if (slRaw && !slRaw.endsWith('Kiện')) {
                        slText = slRaw + ' Kiện';
                    } else if (!slRaw) {
                        slText = '1 Kiện';
                    }

                    const before = text.substring(0, lastLineStart);
                    const after = text.substring(start);
                    const newLine = `Số Lượng : ${slText}\nGửi : `;
                    this.value = before + newLine + after;

                    const newPos = before.length + newLine.length;
                    this.setSelectionRange(newPos, newPos);
                }
            } else if (e.key === 'Enter' && e.shiftKey) {
                e.preventDefault();
                const start = this.selectionStart;
                const text = this.value;
                const before = text.substring(0, start);
                const after = text.substring(this.selectionEnd);
                const separator = '\n_____________\nSố Lượng : ';
                this.value = before + separator + after;
                const newPos = before.length + separator.length;
                this.setSelectionRange(newPos, newPos);
            }
        });

        ghiChuInput.addEventListener('input', function () {
            const loaiDon = document.getElementById('don-hang-modal-loai-don').value;
            if (loaiDon === 'Nhap') return;

            const start = this.selectionStart;
            const text = this.value;
            const lastLineStart = text.lastIndexOf('\n', start - 1) + 1;
            const currentLine = text.substring(lastLineStart, start);

            if (currentLine.startsWith('Số Lượng :')) {
                const slPart = currentLine.replace('Số Lượng :', '').trim();
                // Nếu người dùng "lì" - gõ ký tự không phải số/dấu phẩy/chấm sau Số Lượng
                if (slPart.length > 0 && !/^[0-9.,]*$/.test(slPart) && !slPart.endsWith('Kiện')) {
                    const lastChar = slPart.slice(-1);
                    const slNum = slPart.slice(0, -1).trim() || '1';

                    const before = text.substring(0, lastLineStart);
                    const after = text.substring(start);
                    const newLine = `Số Lượng : ${slNum} Kiện\nGửi : ${lastChar}`;
                    this.value = before + newLine + after;
                    const newPos = before.length + newLine.length;
                    this.setSelectionRange(newPos, newPos);
                }
            }
        });
    }

    // Logic cho Modal Xuất Tin Nhắn
    const msgBtn = document.getElementById('don-hang-btn-msg');
    if (msgBtn) {
        msgBtn.addEventListener('click', handleExportMessage);
    }

    const shipBtn = document.getElementById('don-hang-btn-shipping');
    if (shipBtn) {
        shipBtn.addEventListener('click', () => {
            const selectedIds = [...viewStates['view-don-hang'].selected];
            if (selectedIds.length > 0) {
                const ma_kho_list = selectedIds.join(',');
                // Nạp URL vào iframe ẩn để hiện hộp thoại in mà không cần mở tab mới
                const printIframe = document.getElementById('print-iframe');
                if (printIframe) {
                    printIframe.src = `print-pkl.html?ma_kho=${ma_kho_list}&mode=shipping&t=${Date.now()}`;
                }
            }
        });
    }

    const closeMsgBtn = document.getElementById('close-msg-modal-btn');
    const cancelMsgBtn = document.getElementById('cancel-msg-modal-btn');
    const msgModal = document.getElementById('msg-export-modal');
    [closeMsgBtn, cancelMsgBtn].forEach(btn => {
        if (btn) btn.addEventListener('click', () => msgModal.classList.add('hidden'));
    });

    const copyMsgBtn = document.getElementById('copy-msg-btn');
    if (copyMsgBtn) {
        copyMsgBtn.addEventListener('click', () => {
            const checkedBlocks = currentExportBlocks.filter(b => b.checked);
            if (checkedBlocks.length === 0) {
                showToast('Vui lòng chọn ít nhất một địa chỉ để copy.', 'info');
                return;
            }

            let counter = 1;
            const copyText = checkedBlocks.map(block => {
                const cleanGuiText = (block.guiText || '').trim().replace(/^(Gửi\s*:\s*)+/i, '').trim();
                const sender = ['WHB4', (block.nganh && block.nganh !== 'WHB4') ? block.nganh : '', block.yeu_cau].filter(Boolean).join(' - ');
                const maNx = (block.ma_nx || '').trim();
                const header = maNx ? `(${counter}) ${maNx} | ${sender}` : `(${counter}) ${sender}`;
                let blockText = `${header}\n`;
                // KHÔNG bao gồm Nội dung khi copy theo yêu cầu người dùng
                blockText += `Gửi : ${cleanGuiText}\n`;
                blockText += `Số Lượng : ${(block.slText || '').trim()}\n`;
                blockText += `-------\n\n`;
                counter++;
                return blockText;
            }).join('').trim();

            navigator.clipboard.writeText(copyText).then(() => {
                showToast('Đã copy tin nhắn !', 'success');
            }).catch(err => {
                showToast('Lỗi khi copy: ' + err, 'error');
            });
        });
    }

    const modalPrintBtn = document.getElementById('don-hang-modal-print-btn');
    if (modalPrintBtn) {
        modalPrintBtn.addEventListener('click', () => {
            const contentArea = document.getElementById('msg-export-content');
            if (!contentArea.value) return;

            sessionStorage.setItem('custom_shipping_info_text', contentArea.value);

            // Nạp URL vào iframe ẩn để hiện hộp thoại in mà không cần mở tab mới
            const printIframe = document.getElementById('print-iframe');
            if (printIframe) {
                printIframe.src = `print-pkl.html?mode=custom_shipping&t=${Date.now()}`;
            }
        });
    }

    const msgSelectAllCb = document.getElementById('msg-export-select-all');
    if (msgSelectAllCb) {
        msgSelectAllCb.addEventListener('change', (e) => {
            const isChecked = e.target.checked;
            currentExportBlocks.forEach(b => b.checked = isChecked);
            renderExportBlocks();
        });
    }

    const msgAddBtn = document.getElementById('msg-export-add-btn');
    if (msgAddBtn) {
        msgAddBtn.addEventListener('click', window.addExportBlock);
    }

    document.getElementById('don-hang-modal-loai-don').addEventListener('change', () => {
        updateGeneratedCodes();
        toggleDonHangModalColumns();
        chiTietItems.forEach(item => {
            if (item) item.sl = 0;
        });
        renderChiTietTable();
    });
    document.getElementById('don-hang-modal-nganh').addEventListener('input', debounce(updateGeneratedCodes, 300));

    const tbCheckbox = document.getElementById('don-hang-chi-tiet-tb-checkbox');
    const thCheckbox = document.getElementById('don-hang-chi-tiet-th-checkbox');
    if (tbCheckbox && thCheckbox) {
        tbCheckbox.addEventListener('change', () => {
            if (tbCheckbox.checked) {
                thCheckbox.checked = false;
            }
        });
        thCheckbox.addEventListener('change', () => {
            if (thCheckbox.checked) {
                tbCheckbox.checked = false;
            }
        });
    }

    const dropArea = document.getElementById('don-hang-file-drop-area');
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(ev => dropArea.addEventListener(ev, e => { e.preventDefault(); e.stopPropagation(); }));
    ['dragenter', 'dragover'].forEach(ev => dropArea.addEventListener(ev, () => dropArea.classList.add('border-indigo-500', 'bg-gray-100')));
    ['dragleave', 'drop'].forEach(ev => dropArea.addEventListener(ev, () => dropArea.classList.remove('border-indigo-500', 'bg-gray-100')));
    dropArea.addEventListener('drop', e => handleFileSelection(e.dataTransfer.files));
    dropArea.addEventListener('paste', e => handleFileSelection(e.clipboardData.files));
    document.getElementById('don-hang-file-upload').addEventListener('change', e => handleFileSelection(e.target.files));
    document.getElementById('don-hang-file-list').addEventListener('click', e => {
        const button = e.target.closest('.remove-file-btn');
        if (button) {
            if (button.dataset.url) {
                currentExistingFiles = currentExistingFiles.filter(url => url !== button.dataset.url);
            } else if (button.dataset.index) {
                selectedDonHangFiles.splice(parseInt(button.dataset.index, 10), 1);
            }
            renderFileList();
        }
    });

    const mergeToggleBtn = document.getElementById('don-hang-toggle-merge-btn');
    if (mergeToggleBtn) {
        mergeToggleBtn.addEventListener('click', () => {
            isChiTietGroupedView = !isChiTietGroupedView;
            const currentMaKho = document.getElementById('don-hang-edit-mode-ma-kho')?.value
                || document.getElementById('don-hang-modal-ma-kho')?.value;
            const isViewModeNow = document.getElementById('save-don-hang-btn')?.classList.contains('hidden');
            if (isViewModeNow && currentMaKho) {
                tempOrderMergeViewMap.set(currentMaKho, isChiTietGroupedView);
            }
            renderChiTietTable();
        });
    }

    const chiTietBody = document.getElementById('don-hang-chi-tiet-body');
    if (chiTietBody) {
        if (chiTietSortable) chiTietSortable.destroy();
        chiTietSortable = new Sortable(chiTietBody, {
            animation: 150,
            handle: '.drag-handle',
            ghostClass: 'sortable-ghost',
            dragClass: 'sortable-drag',
            forceFallback: true,
            onEnd: (evt) => {
                const { oldIndex: domOldIndex, newIndex: domNewIndex } = evt;
                if (domOldIndex === domNewIndex) return;

                const arrayOldIndex = Math.floor(domOldIndex / 2);
                const arrayNewIndex = Math.floor(domNewIndex / 2);

                if (arrayOldIndex === arrayNewIndex) return;

                const movedItem = chiTietItems.splice(arrayOldIndex, 1)[0];
                if (movedItem) {
                    chiTietItems.splice(arrayNewIndex, 0, movedItem);
                }
                renderChiTietTable();
            }
        });

        chiTietBody.addEventListener('paste', async (e) => {
            const targetInput = e.target;
            if (!targetInput || !targetInput.closest('tr.chi-tiet-row') || !targetInput.dataset.field) {
                return;
            }

            e.preventDefault();
            const pasteData = e.clipboardData.getData('text');
            let pastedValues = pasteData.split(/\r?\n/);
            if (pastedValues.length > 0 && pastedValues[pastedValues.length - 1].trim() === '') {
                pastedValues.pop();
            }
            if (pastedValues.length === 0) return;

            const targetRow = targetInput.closest('tr.chi-tiet-row');
            const targetId = targetRow.dataset.id;
            const targetField = targetInput.dataset.field;

            const startIndex = chiTietItems.findIndex(item => item && item.id == targetId);
            if (startIndex === -1) {
                return;
            }

            showLoading(true);
            showToast(`Đang dán ${pastedValues.length} dòng...`, 'info');

            try {
                const itemsToFetch = [];
                const fieldsOrder = isDonHangModalNhapMoi()
                    ? ['ma_vt', 'ten_vt', 'lot', 'date', 'yc_sl', 'sl', 'quy_cach', 'box_qty']
                    : ['ma_vt', 'ten_vt', 'lot', 'date', 'yc_sl', 'sl', 'tb', 'th'];

                for (let i = 0; i < pastedValues.length; i++) {
                    const targetIndex = startIndex + i;
                    const line = pastedValues[i];
                    const cells = line.split('\t');

                    let currentItem = chiTietItems[targetIndex];
                    if (!currentItem) {
                        currentItem = { id: `new-${Date.now()}-${Math.random()}`, tb: 0, th: 0, sl: 0, yc_sl: '', quy_cach: '', box_qty: '', dong_goi: '', pendingData: { nhap: 0, xuat: 0 } };
                        chiTietItems.push(currentItem);
                    }

                    const startFieldIndex = fieldsOrder.indexOf(targetField);

                    for (let c = 0; c < cells.length; c++) {
                        const cellVal = cells[c].trim();
                        const fieldIndex = startFieldIndex + c;
                        if (fieldIndex >= fieldsOrder.length) break;

                        const currentField = fieldsOrder[fieldIndex];

                        if (currentField === 'yc_sl' || currentField === 'sl' || currentField === 'tb' || currentField === 'th') {
                            const numValue = parseFloat(cellVal);
                            currentItem[currentField] = isNaN(numValue) ? (currentField === 'yc_sl' ? '' : 0) : cleanDecimal(numValue);
                            if (currentField === 'yc_sl' && parsePositiveNumber(currentItem.quy_cach) !== null) {
                                currentItem.box_qty = currentItem.yc_sl === '' ? '' : computeBoxFromYc(currentItem.yc_sl, currentItem.quy_cach);
                            }
                        } else if (currentField === 'quy_cach') {
                            const eaNum = parsePositiveNumber(cellVal);
                            currentItem.quy_cach = eaNum !== null ? eaNum : '';
                            if (eaNum !== null) {
                                currentItem._eaDirty = true;
                                if (!currentItem.dong_goi) currentItem.dong_goi = 'Hộp';
                                if (parseOptionalNumber(currentItem.yc_sl) !== null) {
                                    currentItem.box_qty = computeBoxFromYc(currentItem.yc_sl, eaNum);
                                } else if (parseOptionalNumber(currentItem.box_qty) !== null) {
                                    currentItem.yc_sl = computeYcFromBox(currentItem.box_qty, eaNum);
                                }
                            }
                        } else if (currentField === 'box_qty') {
                            const boxNum = parseOptionalNumber(cellVal);
                            currentItem.box_qty = (boxNum !== null && boxNum >= 0) ? cleanDecimal(boxNum) : '';
                            const eaNum = parsePositiveNumber(currentItem.quy_cach);
                            if (boxNum !== null && boxNum >= 0 && eaNum !== null) {
                                currentItem.yc_sl = computeYcFromBox(boxNum, eaNum);
                            }
                        } else {
                            currentItem[currentField] = cellVal;
                        }

                        if (currentField === 'ma_vt' && cellVal) {
                            itemsToFetch.push({ item: currentItem, ma_vt: cellVal });
                        }
                    }
                }

                if (itemsToFetch.length > 0) {
                    await batchUpdateItemsFromMaVt(itemsToFetch);
                }

                renderChiTietTable();
                const missingLots = chiTietItems.filter(i => i && i.ma_vt && !i.lot).length;
                if (missingLots > 0) {
                    showToast(`Đã dán ${pastedValues.length} dòng. Có ${missingLots} vật tư chưa có LOT, bạn có thể nhấn "Nhập Excel" để thêm nhanh!`, 'info');
                } else {
                    showToast(`Đã dán thành công!`, 'success');
                }

            } catch (err) {
                showToast(`Lỗi khi dán: ${err.message}`, 'error');
                console.error("Paste error:", err);
            } finally {
                showLoading(false);
            }
        });
    }

    document.getElementById('don-hang-them-vat-tu-btn').addEventListener('click', () => {
        chiTietItems.push({ id: `new-${Date.now()}-${Math.random()}`, tb: 0, th: 0, sl: 0, yc_sl: '', quy_cach: '', box_qty: '', dong_goi: '', pendingData: { nhap: 0, xuat: 0 } });
        renderChiTietTable();
    });

    // Các sự kiện cho Bảng Nhập LOT Hàng Loạt (Dạng Excel)
    const batchLotModalBtn = document.getElementById('don-hang-nhap-lot-hang-loat-btn');
    if (batchLotModalBtn) {
        batchLotModalBtn.addEventListener('click', openBatchLotModal);
    }

    const batchLotCloseBtn = document.getElementById('batch-lot-close-btn');
    if (batchLotCloseBtn) batchLotCloseBtn.addEventListener('click', closeBatchLotModal);

    const batchLotCancelBtn = document.getElementById('batch-lot-cancel-btn');
    if (batchLotCancelBtn) batchLotCancelBtn.addEventListener('click', closeBatchLotModal);

    const batchLotAddRowBtn = document.getElementById('batch-lot-add-row-btn');
    if (batchLotAddRowBtn) {
        batchLotAddRowBtn.addEventListener('click', () => {
            const tr = addBatchLotRow();
            if (tr) tr.querySelector('input[data-field="ma_vt"]')?.focus();
        });
    }

    const batchLotClearBtn = document.getElementById('batch-lot-clear-btn');
    if (batchLotClearBtn) {
        batchLotClearBtn.addEventListener('click', () => {
            const tbody = document.getElementById('batch-lot-table-body');
            if (tbody) {
                tbody.querySelectorAll('tr.batch-lot-row').forEach(tr => {
                    const lotInp = tr.querySelector('input[data-field="lot"]');
                    const dateInp = tr.querySelector('input[data-field="date"]');
                    if (lotInp) lotInp.value = '';
                    if (dateInp) dateInp.value = '';
                    tr.dataset.isNew = 'false';
                    updateBatchLotRowStatus(tr);
                });
                showToast('Đã xóa trắng LOT và Date trên bảng.', 'info');
            }
        });
    }

    const batchLotApplyBtn = document.getElementById('batch-lot-apply-btn');
    if (batchLotApplyBtn) batchLotApplyBtn.addEventListener('click', applyBatchLots);

    const batchLotTableBody = document.getElementById('batch-lot-table-body');
    if (batchLotTableBody) {
        batchLotTableBody.addEventListener('paste', handleBatchLotPaste);
        batchLotTableBody.addEventListener('keydown', handleBatchLotKeydown);
        batchLotTableBody.addEventListener('mousedown', (e) => {
            const inp = e.target;
            if (inp && inp.classList?.contains('batch-lot-input') && (inp.dataset.field === 'dong_goi' || inp.dataset.field === 'dong_goi_nho')) {
                e.stopPropagation();
                openBatchLotPackagingDropdown(inp, { filterByInput: false });
            }
        });
        batchLotTableBody.addEventListener('focusin', (e) => {
            const inp = e.target;
            if (inp && inp.classList?.contains('batch-lot-input') && (inp.dataset.field === 'dong_goi' || inp.dataset.field === 'dong_goi_nho')) {
                openBatchLotPackagingDropdown(inp, { filterByInput: false });
            }
        });
        batchLotTableBody.addEventListener('input', (e) => {
            const inp = e.target;
            const tr = inp.closest('tr.batch-lot-row');
            if (!tr) return;
            const f = inp.dataset.field;
            if (f === 'lot') {
                updateBatchLotRowStatus(tr);
                applyBatchLotKnownDatesToRows([tr]);
            } else if (f === 'dong_goi' || f === 'dong_goi_nho') {
                syncBatchLotRowCalc(tr, f);
                openBatchLotPackagingDropdown(inp, { filterByInput: true });
            } else if (f === 'yc_sl' || f === 'quy_cach' || f === 'box_qty' || f === 'quy_cach_nho') {
                syncBatchLotRowCalc(tr, f);
            }
        });
        batchLotTableBody.addEventListener('change', async (e) => {
            const inp = e.target;
            const tr = inp.closest('tr.batch-lot-row');
            const f = inp.dataset.field;
            if (f === 'date') {
                inp.value = normalizeDateStr(inp.value);
                if (tr) applyBatchLotKnownDatesToRows();
            } else if (f === 'lot') {
                if (tr) {
                    applyBatchLotKnownDatesToRows([tr]);
                    await lookupBatchLotDatesFromDb([tr]);
                }
            } else if (f === 'ma_vt') {
                const val = inp.value.trim();
                if (tr) {
                    tr.dataset.eaDirty = 'false';
                    tr.dataset.dgDirty = 'false';
                    tr.dataset.eaNhoDirty = 'false';
                    tr.dataset.dgNhoDirty = 'false';
                    tr.dataset.dongGoi = '';
                    const dgI = tr.querySelector('input[data-field="dong_goi"]');
                    const eaNhoI = tr.querySelector('input[data-field="quy_cach_nho"]');
                    const dgNhoI = tr.querySelector('input[data-field="dong_goi_nho"]');
                    if (dgI) dgI.value = '';
                    if (eaNhoI) eaNhoI.value = '';
                    if (dgNhoI) dgNhoI.value = '';
                }
                if (val) {
                    await lookupBatchTenVt([val]);
                    if (tr) {
                        applyBatchLotKnownDatesToRows([tr]);
                        await lookupBatchLotDatesFromDb([tr]);
                    }
                } else if (tr) {
                    updateBatchLotEaHighlight(tr);
                }
            } else if (tr && (f === 'yc_sl' || f === 'quy_cach' || f === 'box_qty' || f === 'dong_goi' || f === 'quy_cach_nho' || f === 'dong_goi_nho')) {
                syncBatchLotRowCalc(tr, f);
            }
        });
        batchLotTableBody.addEventListener('click', (e) => {
            const delBtn = e.target.closest('.batch-lot-del-row-btn');
            if (delBtn) {
                const tr = delBtn.closest('tr.batch-lot-row');
                if (tr) {
                    tr.remove();
                    updateBatchLotCount();
                }
            }
        });
    }

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            const batchModal = document.getElementById('don-hang-batch-lot-modal');
            if (batchModal && !batchModal.classList.contains('hidden')) {
                e.preventDefault();
                e.stopPropagation();
                closeBatchLotModal();
            }
        }
    }, true);

    document.getElementById('don-hang-fill-sl-all-btn').addEventListener('click', () => {
        const loaiDon = document.getElementById('don-hang-modal-loai-don').value;
        if (loaiDon !== 'Nhap' || chiTietItems.length === 0) return;

        chiTietItems.forEach(item => {
            if (item) {
                item.sl = item.yc_sl || 0;
            }
        });
        renderChiTietTable();
        showToast('Đã điền tất cả số lượng Nhập bằng Yêu cầu.', 'success');
    });

    chiTietBody.addEventListener('click', (e) => {
        const toggleNameBtn = e.target.closest('.toggle-name-btn');
        if (toggleNameBtn) {
            const cell = toggleNameBtn.closest('.chi-tiet-ten-vt-cell');
            if (cell) {
                cell.classList.toggle('expanded');
                const eyeIcon = toggleNameBtn.querySelector('.eye-icon');
                const eyeOffIcon = toggleNameBtn.querySelector('.eye-off-icon');
                if (eyeIcon && eyeOffIcon) {
                    eyeIcon.classList.toggle('hidden');
                    eyeOffIcon.classList.toggle('hidden');
                }
            }
            return;
        }

        const deleteBtn = e.target.closest('.chi-tiet-delete-btn');
        if (deleteBtn) {
            const row = e.target.closest('tr');
            const id = row.dataset.id;
            chiTietItems = chiTietItems.filter(item => item && item.id != id);
            renderChiTietTable();
            return;
        }

        const lotInput = e.target.closest('.chi-tiet-lot-input');
        if (lotInput) {
            const row = lotInput.closest('tr');
            const id = row.dataset.id;
            const item = chiTietItems.find(i => i && i.id == id);
            if (item) {
                openLotSelectorPopover(lotInput, item);
            }
        }
    });

    chiTietBody.addEventListener('change', (e) => {
        const input = e.target;
        if (input.classList.contains('chi-tiet-dong-goi-input')) {
            const itemId = input.dataset.id;
            const item = chiTietItems.find(i => i && String(i.id) === String(itemId));
            if (item) {
                const dgVal = input.value.trim();
                if (isDuplicatePackagingUnit(dgVal, item.dong_goi_nho)) {
                    showToast(`ĐG ngoài ("${dgVal}") không được trùng với ĐG nhỏ ("${item.dong_goi_nho}").`, 'error');
                    renderChiTietTable();
                    return;
                }
                item.dong_goi = dgVal;
                item._dgDirty = true;
                if (item.ma_vt) {
                    const key = String(item.ma_vt).trim().toUpperCase();
                    chiTietItems.forEach(other => {
                        if (other && other !== item && other.ma_vt && String(other.ma_vt).trim().toUpperCase() === key && !other._dgDirty) {
                            other.dong_goi = dgVal;
                        }
                    });
                }
                renderChiTietTable();
            }
            return;
        }
        if (input.classList.contains('chi-tiet-qc-nho-input')) {
            const itemId = input.dataset.id;
            const item = chiTietItems.find(i => i && String(i.id) === String(itemId));
            if (item) {
                const raw = String(input.value || '').trim();
                if (raw === '') {
                    item.quy_cach_nho = '';
                    item._eaNhoDirty = true;
                } else {
                    const n = parseFloat(raw);
                    const outerEa = parsePositiveNumber(item.quy_cach);
                    if (isNaN(n) || n <= 0) {
                        showToast('QC nhỏ phải lớn hơn 0.', 'error');
                        renderChiTietTable();
                        return;
                    }
                    if (outerEa !== null && n >= outerEa) {
                        showToast('QC nhỏ phải nhỏ hơn EA (cấp ngoài).', 'error');
                        renderChiTietTable();
                        return;
                    }
                    item.quy_cach_nho = cleanDecimal(n);
                    item._eaNhoDirty = true;
                    if (!item.dong_goi_nho) {
                        const defNho = getDefaultInnerPackagingUnit(item.dong_goi, n);
                        if (defNho) {
                            item.dong_goi_nho = defNho;
                            item._dgNhoDirty = true;
                        }
                    }
                }
                propagateEaToSameMaVtItems(item);
                renderChiTietTable();
            }
            return;
        }
        if (input.classList.contains('chi-tiet-dong-goi-nho-input')) {
            const itemId = input.dataset.id;
            const item = chiTietItems.find(i => i && String(i.id) === String(itemId));
            if (item) {
                const nextNho = input.value.trim();
                if (isDuplicatePackagingUnit(item.dong_goi, nextNho)) {
                    showToast(`ĐG nhỏ ("${nextNho}") không được trùng với ĐG ngoài ("${item.dong_goi}").`, 'error');
                    renderChiTietTable();
                    return;
                }
                item.dong_goi_nho = nextNho;
                item._dgNhoDirty = true;
                propagateEaToSameMaVtItems(item);
                renderChiTietTable();
            }
            return;
        }
        if (!input.classList.contains('chi-tiet-input')) return;

        const row = input.closest('tr');
        if (!row) return;
        const id = row.dataset.id;
        const field = input.dataset.field;
        const rawStr = String(input.value || '').trim();
        let value = input.type === 'number' ? parseFloat(rawStr) : input.value;
        const isBlankNumeric = input.type === 'number' && rawStr === '';
        if (input.type === 'number' && !isBlankNumeric && isNaN(value)) {
            value = 0;
        }
        const item = chiTietItems.find(i => i && i.id == id);

        if (item) {
            const oldValue = item[field];

            if (field === 'yc_sl') {
                if (isBlankNumeric) {
                    item.yc_sl = '';
                    item.box_qty = '';
                } else if (value < 0) {
                    showToast('Yêu cầu (Y/c) không được âm.', 'error');
                    item.yc_sl = oldValue ?? '';
                } else {
                    item.yc_sl = cleanDecimal(value);
                    const eaNum = parsePositiveNumber(item.quy_cach);
                    if (eaNum !== null) {
                        item.box_qty = computeBoxFromYc(item.yc_sl, eaNum);
                    }
                }
            } else if (field === 'quy_cach') {
                if (isBlankNumeric) {
                    item.quy_cach = '';
                    item.box_qty = '';
                    item._eaDirty = true;
                    propagateEaToSameMaVtItems(item);
                } else if (value <= 0) {
                    showToast('EA (quy cách) phải lớn hơn 0.', 'error');
                    item.quy_cach = oldValue ?? '';
                } else {
                    const eaClean = cleanDecimal(value);
                    item.quy_cach = eaClean;
                    item._eaDirty = true;
                    if (!item.dong_goi) item.dong_goi = 'Hộp';
                    const ycNum = parseOptionalNumber(item.yc_sl);
                    const boxNum = parseOptionalNumber(item.box_qty);
                    if (ycNum !== null && ycNum > 0) {
                        item.box_qty = computeBoxFromYc(ycNum, eaClean);
                    } else if (boxNum !== null && boxNum > 0) {
                        item.yc_sl = computeYcFromBox(boxNum, eaClean);
                    }
                    propagateEaToSameMaVtItems(item);
                }
            } else if (field === 'box_qty') {
                if (isBlankNumeric) {
                    item.box_qty = '';
                } else if (value < 0) {
                    showToast('Số lượng Box không được âm.', 'error');
                    item.box_qty = oldValue ?? '';
                } else {
                    const boxClean = cleanDecimal(value);
                    item.box_qty = boxClean;
                    const eaNum = parsePositiveNumber(item.quy_cach);
                    if (eaNum !== null) {
                        item.yc_sl = computeYcFromBox(boxClean, eaNum);
                    } else {
                        showToast('Vui lòng nhập EA (quy cách) để tự tính Y/c theo Box.', 'info');
                    }
                }
            } else if (field === 'sl') {
                item[field] = isBlankNumeric ? 0 : value;
                const loaiDon = document.getElementById('don-hang-modal-loai-don').value;
                const actualStock = item.tonKhoData?.ton_cuoi || 0;

                const initialTotalForThisMaVach = initialChiTietItems
                    .filter(initItem => initItem.ma_vach === item.ma_vach && item.ma_vach)
                    .reduce((sum, initItem) => sum + (parseFloat(initItem.sl) || 0), 0);

                let stockBeforeThisOrder;
                if (loaiDon === 'Nhap') {
                    stockBeforeThisOrder = actualStock - initialTotalForThisMaVach;
                } else {
                    stockBeforeThisOrder = actualStock + initialTotalForThisMaVach;
                }

                const currentTotalInUI = chiTietItems
                    .filter(i => i && i.ma_vach === item.ma_vach && item.ma_vach)
                    .reduce((sum, i) => sum + (parseFloat(i.sl) || 0), 0);

                if (item.sl < 0) {
                    showToast('Số lượng (SL) không được âm.', 'error');
                    item.sl = oldValue || 0;
                } else if (item.yc_sl && item.sl > item.yc_sl) {
                    showToast('Số lượng (SL) không được lớn hơn Yêu cầu (Y/c).', 'error');
                    item.sl = oldValue || item.yc_sl;
                } else if (loaiDon === 'Xuat' && !item.isNewLot && currentTotalInUI > stockBeforeThisOrder) {
                    showToast(`Tổng số lượng xuất (${currentTotalInUI}) vượt quá tồn kho (${stockBeforeThisOrder}).`, 'error');
                    item.sl = oldValue !== undefined ? oldValue : 0;
                }
            } else if (field === 'tb' || field === 'th') {
                const numVal = isBlankNumeric ? 0 : value;
                item[field] = numVal;
                if (numVal < 0) {
                    showToast('Số lượng không được âm.', 'error');
                    item[field] = oldValue || 0;
                } else {
                    const loaiDon = document.getElementById('don-hang-modal-loai-don').value;
                    if (loaiDon === 'Xuat') {
                        const tbVal = field === 'tb' ? numVal : (item.tb || 0);
                        const thVal = field === 'th' ? numVal : (item.th || 0);
                        const rowTotal = tbVal + thVal;
                        if (item.yc_sl && rowTotal > item.yc_sl) {
                            showToast('Tổng TB và TH không được lớn hơn Yêu cầu (Y/c).', 'warning');
                        }
                    }
                }
            } else {
                item[field] = value;
            }
            renderChiTietTable();
        }
    });

    // Đồng bộ tức thì 2 chiều Y/c <-> EA <-> Box ngay khi đang gõ (không mất con trỏ)
    chiTietBody.addEventListener('input', (e) => {
        const input = e.target;
        if (!input.classList.contains('chi-tiet-input')) return;
        const field = input.dataset.field;
        if (field !== 'yc_sl' && field !== 'quy_cach' && field !== 'box_qty') return;
        const row = input.closest('tr.chi-tiet-row');
        if (!row) return;
        const item = chiTietItems.find(i => i && String(i.id) === String(row.dataset.id));
        if (!item) return;

        const ycInp = row.querySelector('input[data-field="yc_sl"]');
        const eaInp = row.querySelector('input[data-field="quy_cach"]');
        const boxInp = row.querySelector('input[data-field="box_qty"]');
        const rawStr = String(input.value || '').trim();
        const numVal = parseOptionalNumber(rawStr);

        if (field === 'yc_sl') {
            item.yc_sl = (numVal !== null && numVal >= 0) ? cleanDecimal(numVal) : '';
            const eaNum = parsePositiveNumber(item.quy_cach);
            if (eaNum !== null && boxInp) {
                const newBox = item.yc_sl === '' ? '' : computeBoxFromYc(item.yc_sl, eaNum);
                item.box_qty = newBox;
                boxInp.value = newBox;
            }
            updateChiTietSummary();
        } else if (field === 'box_qty') {
            item.box_qty = (numVal !== null && numVal >= 0) ? cleanDecimal(numVal) : '';
            const eaNum = parsePositiveNumber(item.quy_cach);
            if (eaNum !== null && ycInp && item.box_qty !== '') {
                const newYc = computeYcFromBox(item.box_qty, eaNum);
                item.yc_sl = newYc;
                ycInp.value = newYc;
            }
            updateChiTietSummary();
        } else if (field === 'quy_cach') {
            const eaNum = parsePositiveNumber(rawStr);
            item.quy_cach = eaNum !== null ? cleanDecimal(eaNum) : '';
            item._eaDirty = true;
            if (eaNum !== null && !item.dong_goi) item.dong_goi = 'Hộp';
            const ycNum = parseOptionalNumber(item.yc_sl);
            const boxNum = parseOptionalNumber(item.box_qty);
            if (eaNum !== null) {
                if (ycNum !== null && ycNum > 0 && boxInp) {
                    const newBox = computeBoxFromYc(ycNum, eaNum);
                    item.box_qty = newBox;
                    boxInp.value = newBox;
                } else if (boxNum !== null && boxNum > 0 && ycInp) {
                    const newYc = computeYcFromBox(boxNum, eaNum);
                    item.yc_sl = newYc;
                    ycInp.value = newYc;
                }
            } else if (boxInp) {
                item.box_qty = '';
                boxInp.value = '';
            }
            updateChiTietSummary();
        }
    });

    chiTietBody.addEventListener('input', debounce(async (e) => {
        const input = e.target;
        if (input.classList.contains('chi-tiet-input') && input.dataset.field === 'ma_vt') {
            await handleMaVtAutocomplete(input);
        }
    }, 300));

    const openChiTietPackagingDropdown = (input, { filterByInput = false } = {}) => {
        const isNho = input.classList.contains('chi-tiet-dong-goi-nho-input');
        const itemId = input.dataset.id;
        const item = chiTietItems.find(i => i && String(i.id) === String(itemId));
        const oppositeVal = item
            ? String(isNho ? (item.dong_goi || '') : (item.dong_goi_nho || '')).trim().toLowerCase()
            : '';
        const query = filterByInput ? input.value.trim().toLowerCase() : '';
        const suggestions = PACKAGING_UNIT_PRESETS
            .filter(u => {
                const ul = u.toLowerCase();
                if (oppositeVal && ul === oppositeVal) return false;
                if (query && !ul.includes(query)) return false;
                return true;
            })
            .map(u => ({ unit: u }));
        if (suggestions.length === 0) {
            closeActiveAutocompletePopover();
            return;
        }
        openAutocomplete(input, suggestions, {
            fixed: true,
            valueKey: 'unit',
            minWidth: Math.max(input.offsetWidth, 140),
            maxWidth: 220,
            customStyles: { maxHeight: '210px', overflowY: 'auto' },
            customHtml: (s) => `<div class="flex items-center gap-2 pointer-events-none"><span class="inline-flex items-center text-[#0a6ed1]">${getPackagingIconSvg(s.unit, 'w-3.5 h-3.5')}</span><span class="text-xs font-medium text-slate-800">${s.unit}</span></div>`,
            onSelect: (val) => {
                input.value = val;
                if (item) {
                    if (isNho) {
                        if (isDuplicatePackagingUnit(item.dong_goi, val)) {
                            showToast(`ĐG nhỏ ("${val}") không được trùng với ĐG ngoài ("${item.dong_goi}").`, 'error');
                            renderChiTietTable();
                            return;
                        }
                        item.dong_goi_nho = val;
                        item._dgNhoDirty = true;
                        propagateEaToSameMaVtItems(item);
                    } else {
                        if (isDuplicatePackagingUnit(val, item.dong_goi_nho)) {
                            showToast(`ĐG ngoài ("${val}") không được trùng với ĐG nhỏ ("${item.dong_goi_nho}").`, 'error');
                            renderChiTietTable();
                            return;
                        }
                        item.dong_goi = val;
                        item._dgDirty = true;
                    }
                    renderChiTietTable();
                }
            }
        });
    };

    chiTietBody.addEventListener('mousedown', async (e) => {
        const input = e.target;
        if (input.classList.contains('chi-tiet-dong-goi-input') || input.classList.contains('chi-tiet-dong-goi-nho-input')) {
            e.stopPropagation();
            openChiTietPackagingDropdown(input, { filterByInput: false });
        }
        if (input.classList.contains('chi-tiet-tray-input')) {
            // Ngăn chặn sự kiện click lan lên document làm đóng popover vừa mở
            e.stopPropagation();

            const list = await getTrayList();
            const inputVal = input.value.toLowerCase();
            const suggestions = list.filter(t => t.tray.toLowerCase().includes(inputVal));

            if (suggestions.length) {
                openAutocomplete(input, suggestions, {
                    valueKey: 'tray',
                    primaryTextKey: 'tray',
                    width: `${Math.max(input.offsetWidth, 150)}px`,
                    // Thiết lập chiều cao để hiển thị tầm 5 mục và cho phép cuộn
                    customStyles: {
                        maxHeight: '180px',
                        overflowY: 'auto'
                    },
                    onSelect: (val) => {
                        input.value = val;
                        const itemId = input.dataset.id;
                        const item = chiTietItems.find(i => i && String(i.id) === String(itemId));
                        if (item) item.tray = val;
                    }
                });
            }
        }
    });

    chiTietBody.addEventListener('focusin', async (e) => {
        const input = e.target;
        if (input.classList.contains('chi-tiet-input') && input.dataset.field === 'ma_vt') {
            await handleMaVtAutocomplete(input);
        }

        if (input.classList.contains('chi-tiet-lot-input')) {
            const row = input.closest('tr');
            if (row) {
                const id = row.dataset.id;
                const item = chiTietItems.find(i => i && i.id == id);
                if (item && !input.value.trim()) {
                    openLotSelectorPopover(input, item);
                }
            }
        }
        // Chúng ta đã dùng mousedown cho tray để nhạy hơn, nhưng vẫn giữ focusin đề phòng dùng phím Tab
        if (input.classList.contains('chi-tiet-dong-goi-input') || input.classList.contains('chi-tiet-dong-goi-nho-input')) {
            e.stopPropagation();
            openChiTietPackagingDropdown(input, { filterByInput: false });
        }
        if (input.classList.contains('chi-tiet-tray-input')) {
            const list = await getTrayList();
            const inputVal = input.value.toLowerCase();
            const suggestions = list.filter(t => t.tray.toLowerCase().includes(inputVal));
            if (suggestions.length) {
                openAutocomplete(input, suggestions, {
                    valueKey: 'tray',
                    primaryTextKey: 'tray',
                    width: `${Math.max(input.offsetWidth, 150)}px`,
                    customStyles: { maxHeight: '180px', overflowY: 'auto' },
                    onSelect: (val) => {
                        input.value = val;
                        const itemId = input.dataset.id;
                        const item = chiTietItems.find(i => i && String(i.id) === String(itemId));
                        if (item) item.tray = val;
                    }
                });
            }
        }
    });

    chiTietBody.addEventListener('input', debounce(async (e) => {
        const input = e.target;
        if (input.classList.contains('chi-tiet-dong-goi-input') || input.classList.contains('chi-tiet-dong-goi-nho-input')) {
            e.stopPropagation();
            openChiTietPackagingDropdown(input, { filterByInput: true });
        }
        if (input.classList.contains('chi-tiet-tray-input')) {
            const list = await getTrayList();
            const inputVal = input.value.toLowerCase();
            const suggestions = list.filter(t => t.tray.toLowerCase().includes(inputVal));
            openAutocomplete(input, suggestions, {
                valueKey: 'tray',
                primaryTextKey: 'tray',
                width: `${Math.max(input.offsetWidth, 150)}px`,
                customStyles: { maxHeight: '180px', overflowY: 'auto' },
                onSelect: (val) => {
                    input.value = val;
                    const itemId = input.dataset.id;
                    const item = chiTietItems.find(i => i && String(i.id) === String(itemId));
                    if (item) item.tray = val;
                }
            });
        }
        if (input.classList.contains('chi-tiet-input') && input.dataset.field === 'ma_vt') {
            await handleMaVtAutocomplete(input);
        }
    }, 250));

    chiTietBody.addEventListener('keydown', handleSmartTabNavigation);

    document.getElementById('don-hang-items-per-page').addEventListener('change', (e) => {
        viewStates['view-don-hang'].itemsPerPage = parseInt(e.target.value, 10); fetchDonHang(1);
    });
    document.getElementById('don-hang-prev-page').addEventListener('click', () => fetchDonHang(viewStates['view-don-hang'].currentPage - 1));
    document.getElementById('don-hang-next-page').addEventListener('click', () => fetchDonHang(viewStates['view-don-hang'].currentPage + 1));
    const pageInput = document.getElementById('don-hang-page-input');
    const handlePageJump = () => {
        const state = viewStates['view-don-hang'];
        const totalPages = Math.ceil(state.totalFilteredCount / state.itemsPerPage) || 1;
        let targetPage = parseInt(pageInput.value, 10);
        if (isNaN(targetPage) || targetPage < 1) targetPage = 1;
        else if (targetPage > totalPages) targetPage = totalPages;
        pageInput.value = targetPage;
        if (targetPage !== state.currentPage) fetchDonHang(targetPage);
    };
    pageInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); handlePageJump(); e.target.blur(); } });
    pageInput.addEventListener('change', handlePageJump);

    attachDonHangTableListeners();
}

export async function executeSaveOrderJob(payload) {
    const { isEdit, ma_kho_orig, donHangData, newFiles, initialExistingFiles, currentExistingFiles } = payload;

    chiTietItems = payload.chiTietItems;
    initialChiTietItems = payload.initialChiTietItems;

    const filesToRemove = initialExistingFiles.filter(url => !currentExistingFiles.includes(url));
    if (filesToRemove.length > 0) {
        const filePathsToRemove = filesToRemove.map(url => {
            try {
                const path = new URL(url).pathname.split('/file_don_hang/')[1];
                return path ? decodeURIComponent(path) : null;
            } catch (e) { console.error("Invalid URL for file deletion:", url, e); return null; }
        }).filter(Boolean);
        if (filePathsToRemove.length > 0) await sb.storage.from('file_don_hang').remove(filePathsToRemove);
    }

    let uploadedFileUrls = [];
    if (newFiles.length > 0) {
        const baseTs = Date.now();
        const uploadPromises = newFiles.map(async (fileData, idx) => {
            const response = await fetch(fileData.base64);
            const blob = await response.blob();
            const file = new File([blob], fileData.name, { type: fileData.type });

            const safeFileName = sanitizeFileName(file.name);
            const filePath = `${donHangData.ma_kho}/${baseTs + idx}-${safeFileName}`;
            const res = await sb.storage.from('file_don_hang').upload(filePath, file);
            return { res, originalName: file.name };
        });
        const uploadResults = await Promise.all(uploadPromises);
        for (const { res, originalName } of uploadResults) {
            if (res.error) throw new Error(`Lỗi tải file: ${res.error.message}`);
            const { data: urlData } = sb.storage.from('file_don_hang').getPublicUrl(res.data.path);
            uploadedFileUrls.push(buildAttachmentStoredUrl(urlData.publicUrl, originalName));
        }
    }
    donHangData.file = [...currentExistingFiles, ...uploadedFileUrls];

    const { error: donHangError } = isEdit
        ? await sb.from('don_hang').update(donHangData).eq('ma_kho', ma_kho_orig)
        : await sb.from('don_hang').insert(donHangData);
    if (donHangError) throw donHangError;

    const loai_don = donHangData.ma_kho.startsWith('IN') ? 'Nhap' : 'Xuat';
    await syncChiTietDonHang(donHangData.ma_kho, { ...donHangData, loai_don });
    await saveUpdatedPackagingSpecsToSanPham(chiTietItems, donHangData.nganh);
} async function updateDonHangField(ma_kho, field, value) {
    const dh = cache.donHangList.find(item => item.ma_kho === ma_kho);
    if (!dh || dh[field] === value) {
        renderDonHangTable(cache.donHangList);
        return;
    }

    showLoading(true);
    try {
        const { error } = await sb.from('don_hang').update({ [field]: value }).eq('ma_kho', ma_kho);
        if (error) throw error;

        if (field === 'ma_nx') {
            const { error: chiTietError } = await sb.from('chi_tiet').update({ ma_nx: value }).eq('ma_kho', ma_kho);
            if (chiTietError) console.error("Lỗi cập nhật mã nx trong chi tiết:", chiTietError);
        }

        dh[field] = value;
        showToast(`Đã cập nhật ${field === 'ma_nx' ? 'Mã NX' : 'Ghi chú'} cho đơn ${ma_kho}`, 'success');
        renderDonHangTable(cache.donHangList);
    } catch (error) {
        showToast(`Lỗi cập nhật: ${error.message}`, 'error');
        fetchDonHang(viewStates['view-don-hang'].currentPage, false);
    } finally {
        showLoading(false);
    }
}

function enterInlineEditMode(cell) {
    const field = cell.dataset.field;
    const ma_kho = cell.closest('tr').dataset.id;
    const dh = cache.donHangList.find(item => item.ma_kho === ma_kho);
    const currentValue = dh ? dh[field] : '';

    cell.classList.add('bg-blue-50', 'z-10');

    let inputHtml = '';
    if (field === 'ma_nx') {
        inputHtml = `
            <input type="text" class="w-full p-2 border-2 border-blue-400 rounded text-center font-bold text-sm inline-ma-nx-input" value="${currentValue || ''}">
            <div class="inline-ma-nx-status text-xs mt-1 h-4 font-medium text-center"></div>
        `;
    } else {
        inputHtml = `<textarea class="w-full p-2 border-2 border-blue-400 rounded text-sm" rows="4">${currentValue || ''}</textarea>`;
    }

    cell.innerHTML = `
        <div class="flex flex-col gap-2 p-1 min-w-[200px]">
            ${inputHtml}
            <div class="flex justify-end gap-2">
                <button class="cancel-inline-btn bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-300 px-3 py-1.5 rounded-lg text-xs font-semibold shadow-sm hover:shadow flex items-center gap-1 transition-all active:scale-[0.98]" title="Hủy">
                    <svg class="w-3.5 h-3.5 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                    <span>Hủy</span>
                </button>
                <button class="save-inline-btn bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 px-3 py-1.5 rounded-lg text-xs font-semibold shadow-sm hover:shadow flex items-center gap-1 transition-all active:scale-[0.98]" title="Lưu và Khóa">
                    <svg class="w-3.5 h-3.5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg>
                    <span>Xác nhận</span>
                </button>
            </div>
        </div>
    `;

    const input = cell.querySelector('input, textarea');

    // NÂNG CẤP: Logic thông minh cho Ghi chú (giống trong form)
    if (field === 'ghi_chu') {
        input.addEventListener('focus', function () {
            if (dh && dh.loai_don === 'Nhap') return;
            if (!this.value.trim()) {
                this.value = 'Số Lượng : ';
                const pos = this.value.length;
                setTimeout(() => this.setSelectionRange(pos, pos), 0);
            }
        });

        input.addEventListener('keydown', function (e) {
            if (dh && dh.loai_don === 'Nhap') return;
            if (e.key === 'Enter' && !e.shiftKey) {
                const start = this.selectionStart;
                const text = this.value;
                const lastLineStart = text.lastIndexOf('\n', start - 1) + 1;
                const currentLine = text.substring(lastLineStart, start);

                if (currentLine.startsWith('Số Lượng :')) {
                    e.preventDefault();
                    let slRaw = currentLine.replace('Số Lượng :', '').trim();
                    let slText = slRaw || '1';
                    if (slRaw && !isNaN(slRaw.replace(',', '.'))) slText = slRaw + ' Kiện';
                    else if (slRaw && !slRaw.endsWith('Kiện')) slText = slRaw + ' Kiện';
                    else if (!slRaw) slText = '1 Kiện';

                    const before = text.substring(0, lastLineStart);
                    const after = text.substring(start);
                    const newLine = `Số Lượng : ${slText}\nGửi : `;
                    this.value = before + newLine + after;
                    const newPos = before.length + newLine.length;
                    this.setSelectionRange(newPos, newPos);
                }
            } else if (e.key === 'Enter' && e.shiftKey) {
                e.preventDefault();
                const start = this.selectionStart;
                const text = this.value;
                const before = text.substring(0, start);
                const after = text.substring(this.selectionEnd);
                const separator = '\n_____________\nSố Lượng : ';
                this.value = before + separator + after;
                const newPos = before.length + separator.length;
                this.setSelectionRange(newPos, newPos);
            }
        });

        input.addEventListener('input', function () {
            if (dh && dh.loai_don === 'Nhap') return;
            const start = this.selectionStart;
            const text = this.value;
            const lastLineStart = text.lastIndexOf('\n', start - 1) + 1;
            const currentLine = text.substring(lastLineStart, start);

            if (currentLine.startsWith('Số Lượng :')) {
                const slPart = currentLine.replace('Số Lượng :', '').trim();
                if (slPart.length > 0 && !/^[0-9.,]*$/.test(slPart) && !slPart.endsWith('Kiện')) {
                    const lastChar = slPart.slice(-1);
                    const slNum = slPart.slice(0, -1).trim() || '1';
                    const before = text.substring(0, lastLineStart);
                    const after = text.substring(start);
                    const newLine = `Số Lượng : ${slNum} Kiện\nGửi : ${lastChar}`;
                    this.value = before + newLine + after;
                    const newPos = before.length + newLine.length;
                    this.setSelectionRange(newPos, newPos);
                }
            }
        });
    } else if (field === 'ma_nx') {
        const statusEl = cell.querySelector('.inline-ma-nx-status');

        const fetchSuggestion = debounce(async (val) => {
            if (!val || !val.endsWith('-')) {
                statusEl.textContent = '';
                input.dataset.suggestion = '';
                return;
            }
            statusEl.textContent = 'Đang tìm gợi ý...';
            statusEl.className = 'inline-ma-nx-status text-xs mt-1 h-4 font-medium text-center text-gray-500';
            const suggestion = await fetchNextMaNxSuggestion(val);
            input.dataset.suggestion = suggestion || '';
            if (suggestion) {
                statusEl.textContent = `Gợi ý: ${suggestion} (Enter để điền)`;
                statusEl.className = 'inline-ma-nx-status text-xs mt-1 h-4 font-medium text-center text-orange-600';
            } else {
                statusEl.textContent = '';
            }
        }, 300);

        input.addEventListener('input', (e) => {
            fetchSuggestion(e.target.value);
        });

        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                const suggestion = e.target.dataset.suggestion;
                if (suggestion && e.target.value.endsWith('-')) {
                    e.preventDefault();
                    e.target.value = suggestion;
                    statusEl.textContent = 'Đã điền gợi ý';
                    statusEl.className = 'inline-ma-nx-status text-xs mt-1 h-4 font-medium text-center text-green-600';
                    input.dataset.suggestion = '';
                } else if (!e.shiftKey) {
                    e.preventDefault();
                    cell.querySelector('.save-inline-btn').click();
                }
            }
        });

        fetchSuggestion(input.value);
    }

    input.focus();
    if (input.select && field !== 'ghi_chu') input.select(); // Không select hết nếu là ghi chú để focus vào đúng chỗ ...

    cell.querySelector('.save-inline-btn').onclick = (e) => {
        e.stopPropagation();
        const newValue = input.value.trim();
        updateDonHangField(ma_kho, field, newValue);
    };

    cell.querySelector('.cancel-inline-btn').onclick = (e) => {
        e.stopPropagation();
        renderDonHangTable(cache.donHangList);
    };

    // Chặn sự kiện click để không bị chọn dòng khi đang sửa
    cell.onclick = (e) => e.stopPropagation();
}

async function handleInlineFileDrop(files, ma_kho) {
    if (!files || files.length === 0) return;

    showLoading(true);
    try {
        const { data: currentDh, error: fetchError } = await sb.from('don_hang').select('file').eq('ma_kho', ma_kho).single();
        if (fetchError) throw fetchError;

        const existingFiles = parseFileArray(currentDh.file);
        const uploadedUrls = [];

        for (const file of Array.from(files)) {
            const safeFileName = sanitizeFileName(file.name);
            const filePath = `${ma_kho}/${Date.now()}-${safeFileName}`;
            const { data, error: uploadError } = await sb.storage.from('file_don_hang').upload(filePath, file);
            if (uploadError) throw uploadError;

            const { data: urlData } = sb.storage.from('file_don_hang').getPublicUrl(data.path);
            uploadedUrls.push(buildAttachmentStoredUrl(urlData.publicUrl, file.name));
        }

        const newFiles = [...existingFiles, ...uploadedUrls];
        const { error: updateError } = await sb.from('don_hang').update({ file: newFiles }).eq('ma_kho', ma_kho);
        if (updateError) throw updateError;

        showToast(`Đã tải lên ${files.length} file cho đơn ${ma_kho}`, 'success');

        const dh = cache.donHangList.find(item => item.ma_kho === ma_kho);
        if (dh) dh.file = newFiles;

        renderDonHangTable(cache.donHangList);
    } catch (error) {
        showToast(`Lỗi tải file: ${error.message}`, 'error');
        console.error("Drop upload error:", error);
    } finally {
        showLoading(false);
    }
}

// Gán sự kiện cho bảng để hỗ trợ sửa nhanh và kéo thả
export function attachDonHangTableListeners() {
    const tableBody = document.getElementById('don-hang-table-body');
    if (!tableBody) return;

    // Chuột phải để sửa
    tableBody.oncontextmenu = (e) => {
        const cell = e.target.closest('.right-click-edit-cell');
        if (cell) {
            e.preventDefault();
            e.stopPropagation();
            enterInlineEditMode(cell);
        }
    };

    // Kéo thả file trực tiếp vào dòng
    tableBody.ondragenter = (e) => {
        const cell = e.target.closest('.dropzone-cell');
        if (cell) cell.classList.add('bg-blue-100');
    };

    tableBody.ondragover = (e) => {
        const cell = e.target.closest('.dropzone-cell');
        if (cell) {
            e.preventDefault();
            e.stopPropagation();
        }
    };

    tableBody.ondragleave = (e) => {
        const cell = e.target.closest('.dropzone-cell');
        if (cell) cell.classList.remove('bg-blue-100');
    };

    tableBody.ondrop = (e) => {
        const cell = e.target.closest('.dropzone-cell');
        if (cell) {
            e.preventDefault();
            e.stopPropagation();
            cell.classList.remove('bg-blue-100');

            const ma_kho = cell.closest('tr').dataset.id;
            const files = e.dataTransfer.files;
            handleInlineFileDrop(files, ma_kho);
        }
    };

    // Paste file trực tiếp vào ô
    tableBody.onpaste = (e) => {
        const cell = e.target.closest('.dropzone-cell');
        if (cell && e.clipboardData.files.length > 0) {
            e.preventDefault();
            const ma_kho = cell.closest('tr').dataset.id;
            handleInlineFileDrop(e.clipboardData.files, ma_kho);
        }
    };
}

// Tự động gọi khi load module
setTimeout(attachDonHangTableListeners, 500);

window.toggleNote = function (btn) {
    const container = btn.closest('.note-container');
    const tr = btn.closest('tr');
    if (!container) return;
    const isExpanded = container.classList.toggle('expanded');
    if (tr) {
        tr.classList.toggle('row-expanded', isExpanded);
    }
    btn.textContent = isExpanded ? 'Ẩn bớt' : 'Xem thêm';

    // Nếu thu gọn lại, cuộn dòng đó lên đầu tầm mắt nếu cần
    if (!isExpanded && tr) {
        tr.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
};

let allStockForQuickSearch = null;
let isFetchingQuickStock = false;

export async function fetchAllStockForQuickSearch(forceRefresh = false) {
    if (allStockForQuickSearch && !forceRefresh) return allStockForQuickSearch;
    if (isFetchingQuickStock) return allStockForQuickSearch || [];
    isFetchingQuickStock = true;
    try {
        const { data, error } = await sb.from('ton_kho_update')
            .select('ma_vach, ma_vt, ten_vt, lot, date, ton_cuoi, nganh, phu_trach, tray, tinh_trang, nhap, xuat')
            .order('ton_cuoi', { ascending: false })
            .limit(3000);
        if (!error && data) {
            allStockForQuickSearch = data;
        }
    } catch (err) {
        console.error("Lỗi tải tồn kho cho tìm kiếm nhanh:", err);
    } finally {
        isFetchingQuickStock = false;
    }
    return allStockForQuickSearch || [];
}

export function initDonHangQuickStockSearch() {
    const searchInput = document.getElementById('don-hang-quick-search-stock');
    const clearBtn = document.getElementById('don-hang-quick-search-clear');
    const dropdown = document.getElementById('don-hang-quick-search-dropdown');
    const resultsContainer = document.getElementById('don-hang-quick-search-results');
    const countEl = document.getElementById('don-hang-quick-search-count');

    if (!searchInput || !dropdown || !resultsContainer) return;

    if (searchInput.dataset.initialized) return;
    searchInput.dataset.initialized = 'true';

    const closeDropdown = () => {
        dropdown.classList.add('hidden');
    };

    const openDropdown = () => {
        dropdown.classList.remove('hidden');
    };

    if (clearBtn) {
        clearBtn.addEventListener('click', () => {
            searchInput.value = '';
            clearBtn.classList.add('hidden');
            closeDropdown();
            searchInput.focus();
        });
    }

    const clearAndCloseQuickSearch = (e) => {
        if (e) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
        }
        searchInput.value = '';
        if (clearBtn) clearBtn.classList.add('hidden');
        closeDropdown();
    };

    searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            clearAndCloseQuickSearch(e);
        }
    });

    // Capture phase on document to intercept Escape before global modal handler
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            const isDropdownOpen = !dropdown.classList.contains('hidden');
            const hasInputValue = searchInput.value.trim().length > 0;
            const isFocused = document.activeElement === searchInput;

            if (isDropdownOpen || hasInputValue || isFocused) {
                clearAndCloseQuickSearch(e);
            }
        }
    }, true);

    document.addEventListener('click', (e) => {
        if (!searchInput.contains(e.target) && !dropdown.contains(e.target)) {
            closeDropdown();
        }
    });

    const renderSearchResults = (groupedList, currentOrderNganh, totalLotCount) => {
        if (!groupedList || groupedList.length === 0) {
            countEl.innerHTML = `<span class="text-red-500 font-bold">Không tìm thấy vật tư phù hợp</span>`;
            resultsContainer.innerHTML = `
                <div class="p-6 text-center text-slate-400">
                    <p class="mb-1 font-medium text-slate-600">Không tìm thấy sản phẩm tồn kho nào khớp với từ khóa.</p>
                    <p class="text-[11px] text-slate-400">Thử tìm theo Mã VT, Tên viết tắt không dấu, số LOT hoặc Ngành.</p>
                </div>
            `;
            openDropdown();
            return;
        }

        countEl.innerHTML = `
            <span class="text-slate-700">
                Tìm thấy <strong class="text-blue-600 font-bold">${groupedList.length}</strong> loại vật tư 
                <span class="text-slate-400 font-normal">(${totalLotCount} LOT)</span>
                ${currentOrderNganh ? `<span class="ml-1 text-[11px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">⭐ Ưu tiên: <strong>${currentOrderNganh}</strong></span>` : ''}
            </span>
        `;

        let html = '';
        let globalLotIndex = 0;
        const allLotsFlattened = [];

        const getTinhTrangTextColor = (tinhTrang) => {
            if (!tinhTrang) return 'text-slate-400';
            const tt = tinhTrang.trim();
            if (tt === 'Hết hạn sử dụng' || tt.toLowerCase().includes('hết hạn')) {
                return 'text-red-600 font-bold';
            }
            if (tt.includes('1-30')) {
                return 'text-rose-600 font-bold';
            }
            if (tt.includes('31-60')) {
                return 'text-orange-600 font-bold';
            }
            if (tt.includes('61-90')) {
                return 'text-amber-600 font-semibold';
            }
            if (tt.includes('91-120')) {
                return 'text-amber-500 font-semibold';
            }
            if (tt.includes('121-150')) {
                return 'text-yellow-600 font-semibold';
            }
            if (tt.includes('151-180')) {
                return 'text-yellow-500 font-semibold';
            }
            if (tt.includes('Trên 180') || tt.includes('Còn sử dụng')) {
                return 'text-emerald-600 font-semibold';
            }
            if (tt.includes('Cận date')) {
                return 'text-rose-500 font-bold';
            }
            if (tt === 'Không có date' || tt.toLowerCase().includes('không')) {
                return 'text-slate-400 font-normal';
            }
            return 'text-slate-600 font-medium';
        };

        groupedList.slice(0, 40).forEach((group, grpIdx) => {
            const isSameNganh = currentOrderNganh && group.nganh && group.nganh.toLowerCase() === currentOrderNganh.toLowerCase();
            const groupTon = group.tong_ton || 0;
            const groupHasStock = groupTon > 0;

            html += `
                <div class="product-group-section border-b border-slate-200 last:border-b-0">
                    <!-- Tiêu đề Sản phẩm (Mã VT / Tên VT bên trái mở rộng tối đa, Ngành + Tồn bên phải) -->
                    <div class="px-3.5 py-2 ${isSameNganh ? 'bg-amber-50/70 border-l-4 border-l-amber-500' : 'bg-slate-50/80 border-l-4 border-l-blue-500'} border-b border-slate-100 flex items-center justify-between gap-3">
                        <div class="flex items-center gap-2 flex-grow min-w-0">
                            <span class="font-mono font-bold ${isSameNganh ? 'text-amber-800' : 'text-blue-700'} text-xs md:text-sm flex-shrink-0">${group.ma_vt || 'N/A'}</span>
                            <span class="text-slate-300 font-light flex-shrink-0">|</span>
                            <span class="font-bold text-slate-800 text-xs md:text-sm truncate" title="${group.ten_vt || ''}">${group.ten_vt || 'Chưa có tên'}</span>
                        </div>
                        <div class="flex items-center gap-2.5 flex-shrink-0">
                            ${group.nganh ? `<span class="text-[11px] font-semibold ${isSameNganh ? 'text-amber-700 bg-amber-100/80 border border-amber-200 px-1.5 py-0.5 rounded' : 'text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded'}">${group.nganh}</span>` : ''}
                            <span class="text-xs font-semibold text-slate-600">
                                Tổng tồn: <strong class="${groupHasStock ? 'text-emerald-600' : 'text-rose-600'} font-bold">${groupTon.toLocaleString()}</strong>
                            </span>
                            <span class="text-[11px] text-slate-400 font-normal">(${group.lots.length} LOT)</span>
                        </div>
                    </div>

                    <!-- Header các cột thông tin LOT (thụt lề sang phải) -->
                    <div class="pl-7 pr-3 py-1.5 bg-slate-100/90 border-b border-slate-300 text-[11px] font-bold text-slate-900 flex items-center select-none">
                        <span class="w-5 pl-1 flex-shrink-0 text-center text-slate-500 font-bold">#</span>
                        <span class="w-32 flex-shrink-0 text-left pl-1">LOT</span>
                        <span class="w-20 flex-shrink-0 text-center">Date</span>
                        <span class="w-44 flex-shrink-0 text-center">Tình trạng</span>
                        <span class="w-36 flex-shrink-0 text-left pl-2">Phụ trách</span>
                        <span class="w-16 flex-shrink-0 text-center">Tray</span>
                        <span class="w-16 flex-shrink-0 text-right pr-2">Tồn</span>
                        <span class="w-10 flex-shrink-0 text-center pr-2 ml-auto">Thêm</span>
                    </div>

                    <!-- Danh sách các LOT theo dạng cột thẳng hàng không khung màu (thụt lề sang phải) -->
                    <div class="bg-white divide-y divide-slate-100 py-0.5">
            `;

            group.lots.forEach((stock, lotIdx) => {
                const isLast = lotIdx === group.lots.length - 1;
                const branchSymbol = isLast ? '└──' : '├──';
                const hasStock = (stock.ton_cuoi || 0) > 0;

                const lotId = globalLotIndex++;
                allLotsFlattened.push(stock);

                html += `
                    <div class="pl-7 pr-3 py-1.5 hover:bg-blue-50/70 transition-colors flex items-center group cursor-pointer quick-stock-lot-row border-b border-slate-50 last:border-b-0" data-lot-id="${lotId}">
                        <!-- 1. Nhánh -->
                        <span class="w-5 font-mono text-slate-400 font-bold text-xs select-none pl-1 flex-shrink-0 text-center">${branchSymbol}</span>
                        
                        <!-- 2. LOT -->
                        <div class="w-32 flex-shrink-0 pl-1 truncate" title="${stock.lot || ''}">
                            <span class="font-mono font-bold text-slate-800 text-xs">${stock.lot || '-'}</span>
                        </div>

                        <!-- 3. Date -->
                        <div class="w-20 flex-shrink-0 text-center truncate">
                            <span class="font-mono text-slate-600 text-xs">${stock.date || '-'}</span>
                        </div>

                        <!-- 4. Tình trạng -->
                        <div class="w-44 flex-shrink-0 text-center truncate" title="${stock.tinh_trang || ''}">
                            <span class="text-xs ${getTinhTrangTextColor(stock.tinh_trang)}">${stock.tinh_trang || '-'}</span>
                        </div>

                        <!-- 5. Phụ trách -->
                        <div class="w-36 flex-shrink-0 pl-2 truncate" title="${stock.phu_trach || ''}">
                            <span class="text-xs text-slate-600">${stock.phu_trach || '-'}</span>
                        </div>

                        <!-- 6. Tray -->
                        <div class="w-16 flex-shrink-0 text-center truncate" title="${stock.tray || ''}">
                            <span class="text-xs font-semibold ${stock.tray ? 'text-indigo-600' : 'text-slate-400'}">${stock.tray || '-'}</span>
                        </div>

                        <!-- 7. Số tồn -->
                        <div class="w-16 flex-shrink-0 text-right pr-2">
                            <span class="text-xs font-bold ${hasStock ? 'text-emerald-600' : 'text-rose-500'}">
                                ${(stock.ton_cuoi || 0).toLocaleString()}
                            </span>
                        </div>

                        <!-- 8. Thêm (+) sát bên phải -->
                        <div class="w-10 flex-shrink-0 text-center pr-2 ml-auto">
                            <button type="button" title="Thêm vào đơn hàng" class="quick-add-lot-btn w-6 h-6 bg-blue-600 hover:bg-blue-700 active:scale-90 text-white rounded-md shadow-xs transition-all flex items-center justify-center mx-auto">
                                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M12 4v16m8-8H4"></path></svg>
                            </button>
                        </div>
                    </div>
                `;
            });

            html += `
                    </div>
                </div>
            `;
        });

        resultsContainer.innerHTML = html;
        openDropdown();

        // Gán sự kiện click thêm cho từng LOT
        resultsContainer.querySelectorAll('.quick-stock-lot-row').forEach((rowEl) => {
            const lotId = parseInt(rowEl.dataset.lotId, 10);
            const stock = allLotsFlattened[lotId];
            if (!stock) return;

            const addBtn = rowEl.querySelector('.quick-add-lot-btn');

            const handleAdd = async (e) => {
                e.stopPropagation();

                const loaiDon = document.getElementById('don-hang-modal-loai-don')?.value || '';
                const requestedQty = 1;
                const availableStock = stock.ton_cuoi || 0;
                let actualSl = 0;
                if (loaiDon === 'Nhap') {
                    actualSl = requestedQty;
                } else if (loaiDon === 'Xuat') {
                    actualSl = Math.min(availableStock, requestedQty);
                }

                const isTbChecked = document.getElementById('don-hang-chi-tiet-tb-checkbox')?.checked;
                const isThChecked = document.getElementById('don-hang-chi-tiet-th-checkbox')?.checked;

                const newItem = {
                    id: `new-${Date.now()}-${Math.random().toString(36).substr(2, 7)}`,
                    ma_vt: stock.ma_vt,
                    ten_vt: stock.ten_vt,
                    lot: stock.lot || '',
                    date: stock.date || '',
                    ma_vach: stock.ma_vach || '',
                    tray: stock.tray || '',
                    nganh: stock.nganh || '',
                    phu_trach: stock.phu_trach || '',
                    yc_sl: requestedQty,
                    sl: actualSl,
                    tb: (loaiDon === 'Xuat' && isTbChecked) ? actualSl : 0,
                    th: (loaiDon === 'Xuat' && isThChecked) ? actualSl : 0,
                    pendingData: { nhap: 0, xuat: 0 },
                    tonKhoData: stock,
                    lotOptions: [stock],
                    ma_vach_valid: true
                };

                // Nếu có dòng rỗng chưa nhập gì ở bảng chi tiết thì thay thế, nếu không thì push vào
                const emptyRowIndex = chiTietItems.findIndex(item => item && !item.ma_vt && (!item.lot || item.lot === '') && (!item.yc_sl || item.yc_sl === 1) && (!item.sl || item.sl === 0));
                if (emptyRowIndex !== -1) {
                    chiTietItems[emptyRowIndex] = newItem;
                } else {
                    chiTietItems.push(newItem);
                }

                renderChiTietTable();

                // Fetch full LOT options + quy_cach/dong_goi từ san_pham cho mã VT này
                try {
                    const ma_kho_orig = document.getElementById('don-hang-edit-mode-ma-kho')?.value || '';
                    const [{ data: lotData }, { data: spMatchList }] = await Promise.all([
                        sb.from('ton_kho_update')
                            .select('ma_vach, lot, date, ten_vt, tinh_trang, ton_cuoi, nganh, phu_trach, tray, nhap, xuat')
                            .eq('ma_vt', stock.ma_vt),
                        sb.from('san_pham')
                            .select('ma_vt, quy_cach, dong_goi, quy_cach_nho, dong_goi_nho')
                            .eq('ma_vt', stock.ma_vt)
                            .limit(1)
                    ]);
                    if (spMatchList && spMatchList.length > 0) {
                        applyItemPackagingFromSp(newItem, spMatchList[0]);
                    }
                    if (lotData && lotData.length > 0) {
                        const allMaVachs = lotData.map(l => l.ma_vach);
                        const pendingAmounts = await getPendingAmountsByMaVach(allMaVachs, ma_kho_orig);
                        newItem.lotOptions = lotData.map(l => ({
                            ...l,
                            pendingData: pendingAmounts.get(l.ma_vach) || { nhap: 0, xuat: 0 }
                        }));
                        const found = newItem.lotOptions.find(opt => opt.ma_vach === newItem.ma_vach);
                        if (found) {
                            newItem.tonKhoData = found;
                            newItem.pendingData = found.pendingData;
                        }
                    }
                    renderChiTietTable();
                } catch (err) { }

                // Hiệu ứng nút đã thêm
                if (addBtn) {
                    addBtn.className = 'w-6 h-6 bg-emerald-600 text-white rounded-md shadow-xs transition-all flex items-center justify-center pointer-events-none';
                    addBtn.innerHTML = `<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"></path></svg>`;
                    setTimeout(() => {
                        addBtn.className = 'quick-add-lot-btn w-6 h-6 bg-blue-600 hover:bg-blue-700 active:scale-90 text-white rounded-md shadow-xs transition-all flex items-center justify-center';
                        addBtn.innerHTML = `<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M12 4v16m8-8H4"></path></svg>`;
                    }, 1500);
                }

                showToast(`Đã thêm ${stock.ma_vt} (${stock.lot || 'No LOT'}) vào đơn hàng`, 'success');
                searchInput.focus();
            };

            rowEl.addEventListener('click', handleAdd);
        });
    };

    const handleSearch = async () => {
        const query = searchInput.value.trim();
        if (!query) {
            if (clearBtn) clearBtn.classList.add('hidden');
            closeDropdown();
            return;
        }

        if (clearBtn) clearBtn.classList.remove('hidden');
        resultsContainer.innerHTML = `<div class="p-6 text-center text-slate-400">Đang tìm kiếm tồn kho...</div>`;
        openDropdown();

        const currentNganh = document.getElementById('don-hang-modal-nganh')?.value?.trim() || '';

        // Tải hoặc lấy từ cache
        const allStock = await fetchAllStockForQuickSearch();
        const tokens = removeVietnameseTones(query.toLowerCase()).split(/\s+/).filter(Boolean);

        const filtered = allStock.filter(item => {
            const searchable = removeVietnameseTones(`${item.ma_vt || ''} ${item.ten_vt || ''} ${item.lot || ''} ${item.date || ''} ${item.nganh || ''} ${item.tray || ''} ${item.tinh_trang || ''} ${item.phu_trach || ''} ${item.ma_vach || ''}`.toLowerCase());
            return tokens.every(token => searchable.includes(token));
        });

        // Gom nhóm theo Mã VT để hiển thị dạng cây (Tree)
        const groupMap = new Map();
        filtered.forEach(item => {
            const key = (item.ma_vt || 'KHONG_MA').toUpperCase();
            if (!groupMap.has(key)) {
                groupMap.set(key, {
                    ma_vt: item.ma_vt,
                    ten_vt: item.ten_vt,
                    nganh: item.nganh,
                    phu_trach: item.phu_trach,
                    tong_ton: 0,
                    lots: []
                });
            }
            const grp = groupMap.get(key);
            grp.lots.push(item);
            grp.tong_ton += (Number(item.ton_cuoi) || 0);
        });

        const groupedList = Array.from(groupMap.values());

        // Sắp xếp các nhóm: ƯU TIÊN NGÀNH CỦA ĐƠN HÀNG LÊN TRƯỚC
        const qUpper = query.toUpperCase();
        groupedList.sort((a, b) => {
            const aIsSameNganh = currentNganh && a.nganh && a.nganh.toLowerCase() === currentNganh.toLowerCase() ? 1 : 0;
            const bIsSameNganh = currentNganh && b.nganh && b.nganh.toLowerCase() === currentNganh.toLowerCase() ? 1 : 0;

            const aHasStock = a.tong_ton > 0 ? 1 : 0;
            const bHasStock = b.tong_ton > 0 ? 1 : 0;

            // 1. Trùng ngành và có tồn kho lên đầu tiên
            const aRank = (aIsSameNganh * 2) + aHasStock;
            const bRank = (bIsSameNganh * 2) + bHasStock;
            if (bRank !== aRank) return bRank - aRank;

            // 2. Khớp chính xác mã VT
            const aExact = (a.ma_vt || '').toUpperCase() === qUpper ? 1 : 0;
            const bExact = (b.ma_vt || '').toUpperCase() === qUpper ? 1 : 0;
            if (bExact !== aExact) return bExact - aExact;

            // 3. Bắt đầu bằng mã VT
            const aStarts = (a.ma_vt || '').toUpperCase().startsWith(qUpper) ? 1 : 0;
            const bStarts = (b.ma_vt || '').toUpperCase().startsWith(qUpper) ? 1 : 0;
            if (bStarts !== aStarts) return bStarts - aStarts;

            // 4. Tổng tồn cao hơn
            if (b.tong_ton !== a.tong_ton) return b.tong_ton - a.tong_ton;

            // 5. Thứ tự mã VT
            return (a.ma_vt || '').localeCompare(b.ma_vt || '');
        });

        // Sắp xếp các LOT trong từng nhóm: LOT còn tồn trước, sau đó theo date/lot
        groupedList.forEach(grp => {
            grp.lots.sort((la, lb) => {
                const laHas = (la.ton_cuoi || 0) > 0 ? 1 : 0;
                const lbHas = (lb.ton_cuoi || 0) > 0 ? 1 : 0;
                if (lbHas !== laHas) return lbHas - laHas;
                return (lb.ton_cuoi || 0) - (la.ton_cuoi || 0);
            });
        });

        renderSearchResults(groupedList, currentNganh, filtered.length);
    };

    searchInput.addEventListener('input', debounce(handleSearch, 200));
    searchInput.addEventListener('focus', () => {
        if (searchInput.value.trim()) {
            handleSearch();
        } else {
            fetchAllStockForQuickSearch(); // Preload data
        }
    });
}

setTimeout(initDonHangQuickStockSearch, 600);
