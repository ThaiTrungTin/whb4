// in-tem.js - Hệ thống quản lý & in tem chuyên dụng cho di động (Android / Web)
const { createClient } = window.supabase;
const SUPABASE_URL = "https://uefydnefprcannlviimp.supabase.co";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVlZnlkbmVmcHJjYW5ubHZpaW1wIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjEwNTcwMDUsImV4cCI6MjA3NjYzMzAwNX0.X274J_1_crUknJEOT1WWUD1h0HM9WdYScDW2eWWsiLk";
export const sb = createClient(SUPABASE_URL, SUPABASE_KEY);

// Phiên bản ứng dụng (Hiển thị ngày cập nhật mới nhất ở cuối Trang Chủ)
export const PRINT_MODULE_VERSION = 'v2026.12.28.129';
export const APP_UPDATED_DATE = '07/12/2026';

// Tự động chuyển giá trị ô nhập vị trí / khay sang IN HOA thật (khắc phục lỗi WebView Android 9 nhảy con trỏ về đầu dòng)
function enforceUppercaseInputValue(el) {
    if (!el || typeof el.value !== 'string') return '';
    const upper = el.value.toUpperCase();
    const prevLen = Number((el.dataset && el.dataset._prevUpperLen) || 0);
    if (el.dataset) el.dataset._prevUpperLen = String(upper.length);
    if (el.value !== upper) {
        const start = el.selectionStart;
        const end = el.selectionEnd;
        el.value = upper;
        try {
            if (start === 0 && end === 0 && upper.length > 0 && upper.length >= prevLen) {
                el.setSelectionRange(upper.length, upper.length);
            } else if (start !== null && end !== null) {
                el.setSelectionRange(start, end);
            }
        } catch (_) { }
    }
    return upper;
}

// Đưa con trỏ về cuối giá trị ô nhập (tránh Android 9 WebView đặt con trỏ về 0 khiến chữ quét mới bị ngược/dồn đầu)
function moveCaretToEnd(el) {
    if (!el || typeof el.value !== 'string') return;
    try {
        const len = el.value.length;
        if (typeof el.setSelectionRange === 'function') {
            el.setSelectionRange(len, len);
        }
    } catch (_) { }
}

// Gắn cơ chế tự thay thế mã quét cũ khi quét mã mới + giữ con trỏ cuối dòng trên WebView Android 9 cho mọi ô quét
function attachPdaScanReplaceBehavior(inputEl, opts = {}) {
    if (!inputEl) return null;
    if (inputEl._pdaScanCtrl) return inputEl._pdaScanCtrl;
    const uppercase = Boolean(opts && opts.uppercase);
    const preserveTapFocus = Boolean(opts && opts.preserveTapFocus);
    let armed = false;
    let snapshot = '';
    let lastVal = inputEl.value || '';

    const ctrl = {
        arm(val) {
            const s = (val === undefined || val === null) ? (inputEl.value || '') : String(val);
            snapshot = s;
            armed = Boolean(s.trim());
            lastVal = s;
        },
        clear() {
            armed = false;
            snapshot = '';
        },
        isArmed() {
            return armed;
        }
    };
    inputEl._pdaScanCtrl = ctrl;

    inputEl.addEventListener('pointerdown', () => {
        inputEl.setAttribute('inputmode', 'text');
        if (!preserveTapFocus || (typeof document !== 'undefined' && document.activeElement === inputEl)) {
            ctrl.clear();
        }
    });

    inputEl.addEventListener('paste', (e) => {
        const pasted = (e.clipboardData && e.clipboardData.getData('text')) || '';
        if (armed && pasted.trim()) {
            e.preventDefault();
            ctrl.clear();
            const next = uppercase ? pasted.trim().toUpperCase() : pasted.trim();
            inputEl.value = next;
            lastVal = next;
            moveCaretToEnd(inputEl);
            inputEl.dispatchEvent(new Event('input'));
        }
    });

    inputEl.addEventListener('input', () => {
        const prevLen = lastVal.length;
        let curVal = inputEl.value || '';
        if (armed && snapshot) {
            const curCmp = uppercase ? curVal.toUpperCase() : curVal;
            const oldCmp = uppercase ? snapshot.toUpperCase() : snapshot;
            if (curCmp !== oldCmp) {
                const oldVal = snapshot;
                ctrl.clear();
                if (curVal.length > oldVal.length) {
                    if (curCmp.startsWith(oldCmp)) {
                        curVal = curVal.slice(oldVal.length).trim();
                        inputEl.value = curVal;
                        moveCaretToEnd(inputEl);
                    } else if (curCmp.endsWith(oldCmp)) {
                        curVal = curVal.slice(0, curVal.length - oldVal.length).trim();
                        inputEl.value = curVal;
                        moveCaretToEnd(inputEl);
                    }
                }
            }
        }
        if (uppercase) {
            enforceUppercaseInputValue(inputEl);
        } else if ((inputEl.value || '').length > prevLen && inputEl.selectionStart === 0 && inputEl.selectionEnd === 0) {
            moveCaretToEnd(inputEl);
        }
        if ((inputEl.value || '').length > 0 && inputEl.dataset && inputEl.dataset._wrongPlaceholderActive === '1') {
            clearWrongScanFeedback(inputEl);
        }
        lastVal = inputEl.value || '';
    });

    inputEl.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace' || e.key === 'Delete' || e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End' || e.key === 'Escape') {
            ctrl.clear();
        } else if (armed && e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
            const selStart = inputEl.selectionStart;
            const selEnd = inputEl.selectionEnd;
            const curLen = (inputEl.value || '').length;
            const allSelected = (selStart === 0 && selEnd === curLen);
            if (!allSelected) {
                inputEl.value = '';
                lastVal = '';
            }
            ctrl.clear();
        }
    });

    return ctrl;
}

function armPdaScanReplace(el, val) {
    if (!el) return;
    if (el._pdaScanCtrl) {
        el._pdaScanCtrl.arm(val !== undefined ? val : el.value);
    }
    moveCaretToEnd(el);
}

function clearPdaScanReplace(el) {
    if (el && el._pdaScanCtrl) {
        el._pdaScanCtrl.clear();
    }
}

// Xóa trạng thái cảnh báo đỏ & khôi phục placeholder gốc khi người dùng quét/nhập lại
function clearWrongScanFeedback(inputEl) {
    if (!inputEl) return;
    if (inputEl._wrongFlashTimer) {
        clearTimeout(inputEl._wrongFlashTimer);
        inputEl._wrongFlashTimer = null;
    }
    if (inputEl.classList) {
        inputEl.classList.remove('border-[#bb0000]', 'ring-1', 'ring-[#bb0000]');
    }
    if (inputEl.dataset && inputEl.dataset._wrongPlaceholderActive === '1') {
        inputEl.placeholder = inputEl.dataset._origPlaceholder || '';
        delete inputEl.dataset._wrongPlaceholderActive;
    }
}

// Xử lý ô quét khi mã trả về sai theo cài đặt 2 nhóm:
// - 'continuous': Chi tiết đơn, Tạo đơn (DS VT), Kiểm kho, Transfer QR -> 'smart' (mặc định) & 'clear' xóa trống + nháy đỏ + hiện mã sai trong placeholder
// - 'form': Transfer Location, Droplist/Form -> 'smart' & 'keep' giữ nguyên mã sai + đưa trỏ cuối + kích hoạt tự thay thế
function applyWrongScanFeedback(inputEl, wrongCode, group = 'continuous') {
    const mode = (typeof state !== 'undefined' && state.settings && state.settings.wrongScanMode) || 'smart';
    const shouldClear = (mode === 'clear') || (mode === 'smart' && group === 'continuous');
    if (!inputEl) return shouldClear;

    clearWrongScanFeedback(inputEl);
    if (inputEl.classList) {
        inputEl.classList.add('border-[#bb0000]', 'ring-1', 'ring-[#bb0000]');
        inputEl._wrongFlashTimer = setTimeout(() => {
            inputEl._wrongFlashTimer = null;
            if (inputEl.classList) {
                inputEl.classList.remove('border-[#bb0000]', 'ring-1', 'ring-[#bb0000]');
            }
        }, 1000);
    }

    const raw = String(wrongCode || '').trim();
    if (shouldClear) {
        if (inputEl.dataset && inputEl.dataset._wrongPlaceholderActive !== '1') {
            inputEl.dataset._origPlaceholder = inputEl.placeholder || '';
        }
        inputEl.value = '';
        clearPdaScanReplace(inputEl);
        if (inputEl.dataset) inputEl.dataset._wrongPlaceholderActive = '1';
        const shortCode = raw.length > 26 ? raw.slice(0, 26) + '…' : raw;
        inputEl.placeholder = shortCode ? `Sai: ${shortCode} — quét lại` : 'Sai mã — quét lại';
    } else {
        inputEl.value = raw;
        armPdaScanReplace(inputEl, raw);
        moveCaretToEnd(inputEl);
    }
    return shouldClear;
}

// Khớp chính xác chuỗi quét với danh sách lựa chọn droplist (không phân biệt hoa/thường & dấu tiếng Việt)
function matchDroplistOption(rawText, options, getLabelFn = (x) => x) {
    const raw = String(rawText || '').trim();
    if (!raw || !Array.isArray(options) || options.length === 0) return null;
    const rawLower = raw.toLowerCase();
    const normRaw = typeof normalizeSearchText === 'function' ? normalizeSearchText(raw) : rawLower;
    const normCompact = normRaw.replace(/\s+/g, '');

    for (let i = 0; i < options.length; i++) {
        const label = String(getLabelFn(options[i]) || '').trim();
        if (label && label.toLowerCase() === rawLower) return options[i];
    }
    for (let i = 0; i < options.length; i++) {
        const label = String(getLabelFn(options[i]) || '').trim();
        if (!label) continue;
        const normLabel = typeof normalizeSearchText === 'function' ? normalizeSearchText(label) : label.toLowerCase();
        if (normLabel === normRaw) return options[i];
    }
    if (normCompact.length >= 2) {
        for (let i = 0; i < options.length; i++) {
            const label = String(getLabelFn(options[i]) || '').trim();
            if (!label) continue;
            const normLabel = typeof normalizeSearchText === 'function' ? normalizeSearchText(label) : label.toLowerCase();
            if (normLabel.replace(/\s+/g, '') === normCompact) return options[i];
        }
    }
    return null;
}

// Đưa con trỏ sang ô form tiếp theo (hoặc giữ nguyên ô hiện tại) kèm đặt con trỏ về cuối & ẩn phím ảo nếu bật
function focusFormFieldEnd(el) {
    if (!el) return;
    if (typeof getScannerInputMode === 'function' && typeof el.setAttribute === 'function') {
        el.setAttribute('inputmode', getScannerInputMode(false));
    }
    try {
        el.focus({ preventScroll: true });
    } catch (_) {
        try { el.focus(); } catch (__) { }
    }
    moveCaretToEnd(el);
    if (typeof state !== 'undefined' && state.settings && state.settings.scanDeviceMode === 'scanner' && state.settings.hideSoftKeyboard) {
        if (typeof nativeHideKeyboardSoon === 'function') nativeHideKeyboardSoon();
    }
}

function loadStoredNumber(key, defaultVal) {
    const val = localStorage.getItem(key);
    if (val === null || val === undefined || val === '' || val === 'null' || val === 'undefined') return defaultVal;
    const num = parseFloat(val);
    return isNaN(num) ? defaultVal : num;
}

function loadStoredPreview(specificKey) {
    const v = localStorage.getItem(specificKey);
    if (v !== null && v !== undefined && v !== '') return v !== 'false';
    const legacy = localStorage.getItem('printer_show_preview');
    return legacy !== null && legacy !== undefined && legacy !== '' ? legacy !== 'false' : true;
}

// State quản lý
const state = {
    currentView: 'home', // 'home' | 'ton-kho' | 'don-hang' | 'new-order' | 'quick-print' | 'users' | 'settings'
    isSettingsOverlayOpen: false, // true khi mở Cài Đặt dạng cửa sổ popup đè lên view con
    viewScrollY: {}, // Lưu vị trí cuộn của từng view con khi quay về Trang Chủ
    activeTab: 'ton-kho', // 'ton-kho' | 'don-hang'
    isViewingOrderDetail: false,
    isViewingUsers: false,
    isOrderHeaderCollapsed: true,
    activeOrderDh: null, // Đơn hàng đang mở trong view chi tiết (không bị ghi đè khi in tồn kho)
    shippingPreviewItems: [], // Danh sách phiếu VC trong modal xem trước (có selected: true/false)
    tonKhoList: [],
    donHangList: [],
    orderCounts: {}, // ma_kho -> { total: 0, printed: 0 }
    filteredTonKho: [],
    filteredDonHang: [],
    pageSize: 50, // 50 thẻ mỗi trang theo yêu cầu của người dùng
    tonKhoPage: 1,
    donHangPage: 1,
    tonKhoSearchQuery: '',
    tonKhoFilters: { nganh: '', phu_trach: '', tinh_trang: '' },
    editingTonKhoItem: null,
    isEditTonKhoMode: false,
    isEditTonKhoDirty: false,
    donHangSearchQuery: '',
    detailSearchQuery: '',
    orderStatusFilter: 'all', // 'all' | 'pending' (Đang xử lý) | 'done' (Đã xử lý)
    orderTypeFilter: 'all', // 'all' | 'xuat' | 'nhap' | 'nhap-tra' (Return)
    detailStatusFilter: 'all', // 'all' | 'unprinted' | 'printed'
    detailTraySort: 'default', // 'default' | 'asc' | 'desc' (Chỉ sắp xếp hiển thị, giữ nguyên STT gốc)
    detailSmartSort: false, // Đẩy mã đã xong (trên nhóm SL=0) & nhóm SL=0 xuống cuối
    detailMergeDuplicates: false, // Gộp tạm các dòng trùng Mã VT + LOT + Date (in lấy số liệu sau gộp)
    orderDetailMergeMap: {}, // ma_kho -> boolean (nhớ tạm trong phiên, không lưu DB)
    _hadPendingDetailItems: false,
    selectedOrderIds: new Set(),
    isSelectionModeDh: false,
    selectedTonKhoIds: new Set(),
    isSelectionModeTk: false,
    isSelectionModeDetail: false,
    orderScanCounts: {}, // `${ma_kho}::${itemId}` -> count scanned in 'single' mode
    currentShippingDh: null,
    selectedItem: null,
    selectedDh: null,
    printTemplateOverride: null, // null | 'small' | 'large' | 'code' (chọn nhanh ngay trong xem trước trước khi in)
    printPackLevel: null, // null | 'outer' | 'inner' | 'unit' (chọn cấp quy cách: Thùng | Hộp | Lẻ trước khi chọn Tem nhỏ/lớn)
    printSampleUserOverridden: false,
    isRelabel: false,
    printQty: 1,
    printQtyUserEdited: false,
    orderPrintQtyMode: null, // null | 'box' | 'one' | 'sl' (Xuất mặc định 'one', Nhập 'box', Return 'sl')
    orderPrintQtyUserChanged: false,
    batchPrintItems: null, // Array khi xem trước in hàng loạt; null khi in từng tem
    batchPreviewIndex: 0,
    settings: {
        // Cài đặt chung (Thiết bị quét, Camera động, Chế độ quét, In tem tồn kho, Hiển thị quy cách, Tồn & Date)
        scanDeviceMode: localStorage.getItem('app_scan_device_mode') || 'scanner', // 'camera' | 'scanner'
        hideSoftKeyboard: localStorage.getItem('app_hide_soft_keyboard') === 'true', // Mặc định Tắt để máy Seuic Android 9 (chế độ Focus) nhận mã quét bình thường
        soundVolume: localStorage.getItem('app_sound_volume') || 'max', // 'off' | 'medium' | 'loud' | 'max'
        wrongScanMode: localStorage.getItem('app_wrong_scan_mode') || 'smart', // 'smart' (2 nhóm) | 'clear' | 'keep'
        orderAutoPrint: localStorage.getItem('app_order_auto_print') !== 'false', // Mặc định true: đủ SL tự in
        inboundPrintByBox: true, // Mặc định true: Đơn Nhập Mới mặc định in theo Box (SL ÷ EA)
        floatingCameraEnabled: localStorage.getItem('app_floating_camera') === 'true', // Mặc định: Tắt
        scanCountMode: localStorage.getItem('app_scan_count_mode') || 'full', // 'full' (Quét đủ) | 'single' (Quét 1)
        tonKhoPrintMode: localStorage.getItem('app_tonkho_print_mode') || 'ton', // 'ton' (In tồn) | 'quy-cach' (In quy cách)
        labelTemplateType: localStorage.getItem('app_label_template_type') || 'small', // 'small' (Mẫu nhỏ 50x50) | 'large' (Mẫu lớn 74x100) | 'code' (Tem Code 50x30)
        specDisplayMode: localStorage.getItem('app_spec_display_mode') || 'icon', // 'text' (Tên) | 'icon' (Icon)
        tonKhoStockMode: localStorage.getItem('app_tonkho_stock_mode') || 'all', // 'all' | 'gt0'
        tonKhoDateMode: localStorage.getItem('app_tonkho_date_mode') || 'all', // 'all' | 'valid'
        showQuickTabs: localStorage.getItem('app_quick_tabs_enabled') !== 'false', // Mặc định: Hiện 2 view nhanh
        quickView1: localStorage.getItem('app_quick_view_1') || 'ton-kho',
        quickView2: localStorage.getItem('app_quick_view_2') || 'don-hang',
        // Cài đặt máy in
        name: localStorage.getItem('printer_name') || '',
        connected: localStorage.getItem('printer_connected') === 'true',
        ip: (localStorage.getItem('printer_ip') === '192.168.1.200' ? '192.168.1.211' : (localStorage.getItem('printer_ip') || '192.168.1.211')),
        port: parseInt(localStorage.getItem('printer_port') || '9100', 10),
        showPreviewSmall: loadStoredPreview('printer_show_preview_small'),
        showPreviewLarge: loadStoredPreview('printer_show_preview_large'),
        showPreviewCode: loadStoredPreview('printer_show_preview_code'),
        showPreviewVc: loadStoredPreview('printer_show_preview_vc'),
        // Tem Sản Phẩm Mẫu Nhỏ (Mặc định 50x50 mm)
        width: parseFloat(localStorage.getItem('label_width') || '50') || 50,
        height: parseFloat(localStorage.getItem('label_height') || '50') || 50,
        mode: localStorage.getItem('print_mode') || 'direct',
        marginTop: loadStoredNumber('printer_margin_top', 0),
        marginBottom: loadStoredNumber('printer_margin_bottom', 0),
        marginLeft: loadStoredNumber('printer_margin_left', 0),
        marginRight: loadStoredNumber('printer_margin_right', 0),
        // Tem Sản Phẩm Mẫu Lớn (Mặc định 74x100 mm - Tồn Kho & Đơn Nhập)
        largeWidth: parseFloat(localStorage.getItem('large_label_width') || '74') || 74,
        largeHeight: parseFloat(localStorage.getItem('large_label_height') || '100') || 100,
        largeMarginTop: loadStoredNumber('large_margin_top', 0),
        largeMarginBottom: loadStoredNumber('large_margin_bottom', 0),
        largeMarginLeft: loadStoredNumber('large_margin_left', 0),
        largeMarginRight: loadStoredNumber('large_margin_right', 0),
        // Tem Code (Mặc định 50x30 mm - Chỉ in Mã VT)
        codeWidth: parseFloat(localStorage.getItem('code_label_width') || '50') || 50,
        codeHeight: parseFloat(localStorage.getItem('code_label_height') || '30') || 30,
        codeMarginTop: loadStoredNumber('code_margin_top', 0),
        codeMarginBottom: loadStoredNumber('code_margin_bottom', 0),
        codeMarginLeft: loadStoredNumber('code_margin_left', 0),
        codeMarginRight: loadStoredNumber('code_margin_right', 0),
        // Phiếu Vận Chuyển (Riêng biệt)
        vcWidth: parseInt(localStorage.getItem('vc_label_width') || '74', 10),
        vcHeight: parseInt(localStorage.getItem('vc_label_height') || '104', 10),
        vcMarginTop: loadStoredNumber('vc_margin_top', 0),
        vcMarginBottom: loadStoredNumber('vc_margin_bottom', 0),
        vcMarginLeft: loadStoredNumber('vc_margin_left', 0),
        vcMarginRight: loadStoredNumber('vc_margin_right', 0)
    }
};

// Danh mục các view chính (dùng cho Trang Chủ, Tiêu đề Shell & Thanh 2 View Nhanh)
const APP_VIEW_META = {
    'ton-kho': {
        id: 'ton-kho',
        label: 'Tồn Kho',
        fullLabel: 'Tồn Kho',
        icon: `<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"></path></svg>`
    },
    'don-hang': {
        id: 'don-hang',
        label: 'Đơn Hàng',
        fullLabel: 'Đơn Hàng',
        icon: `<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"></path></svg>`
    },
    'new-order': {
        id: 'new-order',
        label: 'Tạo Đơn',
        fullLabel: 'Tạo Đơn Mới',
        icon: `<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.4" d="M12 4v16m8-8H4"></path></svg>`
    },
    'quick-print': {
        id: 'quick-print',
        label: 'In Nhanh',
        fullLabel: 'In Nhanh',
        icon: `<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"></path></svg>`
    },
    'transfer': {
        id: 'transfer',
        label: 'Transfer',
        fullLabel: 'Transfer',
        icon: `<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.1" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"></path></svg>`
    },
    'stocktake': {
        id: 'stocktake',
        label: 'Kiểm Kho',
        fullLabel: 'Kiểm Kho',
        icon: `<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"></path></svg>`
    },
    'users': {
        id: 'users',
        label: 'Nhân Sự',
        fullLabel: 'Nhân Sự',
        icon: `<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"></path></svg>`
    },
    'settings': {
        id: 'settings',
        label: 'Cài Đặt',
        fullLabel: 'Cài Đặt',
        icon: `<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path></svg>`
    }
};
const APP_VIEW_OPTIONS = ['ton-kho', 'don-hang', 'new-order', 'quick-print', 'transfer', 'stocktake', 'users', 'settings'];

// Xác định khổ tem & quy tắc hiển thị hiệu lực theo từng nguồn in:
// - Chỉ Tồn Kho & Đơn Nhập áp dụng thiết lập Kiểu label (Mẫu nhỏ / Mẫu lớn / Code), In tồn/quy cách và Icon/Tên
// - Đơn Xuất luôn cố định dùng Mẫu nhỏ + YC/SL
// - In Nhanh giữ nguyên chế độ tem nhanh riêng
function getEffectiveLabelSpec(item, dh = null) {
    const forcedType = (item && (item._forceTemplateType === 'large' || item._forceTemplateType === 'small' || item._forceTemplateType === 'code'))
        ? item._forceTemplateType
        : null;
    const isQuick = Boolean(item && item._isQuickPrint);
    const isXuat = !isQuick && (dh
        ? (String(dh.ma_kho || '').trim().toUpperCase().startsWith('OUT') || dh.loai_don === 'Xuat')
        : (item && item.ma_kho ? String(item.ma_kho).trim().toUpperCase().startsWith('OUT') : false));
    const isEligibleForNewSettings = !isQuick && !isXuat;
    const savedTpl = (state.settings && state.settings.labelTemplateType) || 'small';
    const templateType = forcedType
        ? forcedType
        : (isEligibleForNewSettings && (savedTpl === 'large' || savedTpl === 'code')
            ? savedTpl
            : 'small');

    const smallW = (state.settings && Number(state.settings.width)) ? Number(state.settings.width) : 50;
    const smallH = (state.settings && Number(state.settings.height)) ? Number(state.settings.height) : 50;
    const largeW = (state.settings && Number(state.settings.largeWidth)) ? Number(state.settings.largeWidth) : 74;
    const largeH = (state.settings && Number(state.settings.largeHeight)) ? Number(state.settings.largeHeight) : 100;
    const codeW = (state.settings && Number(state.settings.codeWidth)) ? Number(state.settings.codeWidth) : 50;
    const codeH = (state.settings && Number(state.settings.codeHeight)) ? Number(state.settings.codeHeight) : 30;

    return {
        isQuick,
        isXuat,
        isEligibleForNewSettings,
        templateType,
        widthMm: templateType === 'large' ? largeW : (templateType === 'code' ? codeW : smallW),
        heightMm: templateType === 'large' ? largeH : (templateType === 'code' ? codeH : smallH)
    };
}

// Xác định số SL hiển thị trên tem theo đúng nguồn (Tồn Kho luôn lấy ton_cuoi, không lấy nhầm cột nhap của bảng ton_kho_update)
function getLabelDisplaySl(item, dh = null, isXuat = false, customSl = null) {
    if (customSl !== null && customSl !== undefined) return Number(customSl);
    if (!item) return 0;
    if (!dh && !item._isQuickPrint && item.ton_cuoi !== undefined && item.ton_cuoi !== null) {
        return Number(item.ton_cuoi);
    }
    if (isXuat) {
        if (item.xuat !== undefined && item.xuat !== null) return Number(item.xuat);
        if (item.sl !== undefined && item.sl !== null) return Number(item.sl);
        return 0;
    }
    if (dh && item.nhap !== undefined && item.nhap !== null) {
        return Number(item.nhap);
    }
    if (item.sl !== undefined && item.sl !== null) return Number(item.sl);
    if (item.nhap !== undefined && item.nhap !== null) return Number(item.nhap);
    if (item.ton_cuoi !== undefined && item.ton_cuoi !== null) return Number(item.ton_cuoi);
    return 1;
}

// Đồng bộ nút chọn [Tem nhỏ | Tem lớn | Code] ngay trên giao diện Xem trước
function syncPreviewTemplateButtons(smallBtn, largeBtn, codeBtn, activeTpl) {
    if (typeof codeBtn === 'string' && activeTpl === undefined) {
        activeTpl = codeBtn;
        codeBtn = null;
    }
    const tpl = (activeTpl === 'large' || activeTpl === 'code') ? activeTpl : 'small';
    const activeCls = 'px-2 py-0.5 font-bold bg-[#0a6ed1] text-white transition-colors';
    const idleCls = 'px-2 py-0.5 font-semibold text-[#354a5f] hover:bg-white transition-colors';
    if (smallBtn) smallBtn.className = tpl === 'small' ? activeCls : idleCls;
    if (largeBtn) largeBtn.className = `${tpl === 'large' ? activeCls : idleCls} border-l border-[#c1c8d0]`;
    if (codeBtn) codeBtn.className = `${tpl === 'code' ? activeCls : idleCls} border-l border-[#c1c8d0]`;
}

// Kiểm tra một quy cách có chỉ là đơn vị lẻ (VD: Cái 1, Dây 1, hoặc trống) thay vì cấp đóng gói (Thùng / Hộp / Gói / Vỉ) hay không
function isSingleUnitOnlyPackaging(dongGoi, quyCach) {
    const qc = Number(quyCach) || 0;
    const dg = String(dongGoi || '').trim();
    if (qc <= 0) return true;
    if (qc > 1) return false;
    const key = typeof getPackagingTypeKey === 'function' ? getPackagingTypeKey(dg) : '';
    return !(key === 'crate' || key === 'box' || key === 'pouch' || key === 'blister');
}

// Danh sách các cấp quy cách in hợp lệ cho 1 sản phẩm theo 4 luồng chuẩn:
// 1. Thùng + Hộp + Lẻ (hoặc ĐG ngoài + ĐG nhỏ + Lẻ) -> ['outer', 'inner', 'unit']
// 2. Chỉ có Hộp + Lẻ -> ['outer', 'unit']
// 3. Chỉ có Thùng + Lẻ -> ['outer', 'unit']
// 4. Không có quy cách đóng gói (hoặc chỉ Cái = 1) -> ['unit']
function getItemPackagingLevels(item) {
    const spec = enrichItemPackagingSpec(item);
    const qcOuter = Number(spec.quy_cach) > 0 ? Number(spec.quy_cach) : 0;
    const dgOuter = (spec.dong_goi || '').trim();
    const qcInner = Number(spec.quy_cach_nho) > 0 ? Number(spec.quy_cach_nho) : 0;
    const dgInner = (spec.dong_goi_nho || '').trim();

    if (qcOuter > 0 && qcInner > 0) {
        return [
            { key: 'outer', label: dgOuter || 'Thùng', ea: qcOuter, dong_goi: dgOuter || 'Thùng' },
            { key: 'inner', label: dgInner || 'Hộp', ea: qcInner, dong_goi: dgInner || 'Hộp' },
            { key: 'unit', label: 'Lẻ', ea: 1, dong_goi: '' }
        ];
    }
    if (qcOuter > 0 && !isSingleUnitOnlyPackaging(dgOuter, qcOuter)) {
        return [
            { key: 'outer', label: dgOuter || 'Hộp', ea: qcOuter, dong_goi: dgOuter || 'Hộp' },
            { key: 'unit', label: 'Lẻ', ea: 1, dong_goi: '' }
        ];
    }
    return [
        { key: 'unit', label: 'Lẻ', ea: 1, dong_goi: dgOuter || '' }
    ];
}

// Danh sách cấp quy cách in cho 1 lô nhiều sản phẩm (tự gom theo các cấp có thực trong đơn)
function getBatchPackagingLevels(items) {
    if (!Array.isArray(items) || items.length === 0) {
        return [{ key: 'unit', label: 'Lẻ', ea: 1, dong_goi: '' }];
    }
    if (items.length === 1) {
        return getItemPackagingLevels(items[0]);
    }
    const outerLabels = [];
    const innerLabels = [];
    const pushUnique = (arr, v) => {
        const s = String(v || '').trim();
        if (s && !arr.some(x => x.toLowerCase() === s.toLowerCase())) arr.push(s);
    };
    items.forEach(it => {
        const lvls = getItemPackagingLevels(it);
        lvls.forEach(l => {
            if (l.key === 'outer') pushUnique(outerLabels, l.label);
            if (l.key === 'inner') pushUnique(innerLabels, l.label);
        });
    });

    if (outerLabels.length > 0 && innerLabels.length > 0) {
        const outerLbl = outerLabels.length === 1
            ? outerLabels[0]
            : (outerLabels.some(l => typeof getPackagingTypeKey === 'function' && getPackagingTypeKey(l) === 'crate') ? 'Thùng' : outerLabels[0]);
        const innerLbl = innerLabels.length === 1 ? innerLabels[0] : 'Hộp';
        return [
            { key: 'outer', label: outerLbl, ea: null, dong_goi: outerLbl },
            { key: 'inner', label: innerLbl, ea: null, dong_goi: innerLbl },
            { key: 'unit', label: 'Lẻ', ea: 1, dong_goi: '' }
        ];
    }
    if (outerLabels.length > 0) {
        const outerLbl = outerLabels.length === 1 ? outerLabels[0] : 'Hộp/Thùng';
        return [
            { key: 'outer', label: outerLbl, ea: null, dong_goi: outerLbl },
            { key: 'unit', label: 'Lẻ', ea: 1, dong_goi: '' }
        ];
    }
    return [{ key: 'unit', label: 'Lẻ', ea: 1, dong_goi: '' }];
}

// Giải quyết quy cách hiệu lực của 1 item ứng với cấp in đã chọn ('outer' | 'inner' | 'unit')
function resolveItemPackagingForLevel(item, packLevel) {
    const spec = enrichItemPackagingSpec(item);
    const qcOuter = Number(spec.quy_cach) > 0 ? Number(spec.quy_cach) : 0;
    const dgOuter = (spec.dong_goi || '').trim();
    const qcInner = Number(spec.quy_cach_nho) > 0 ? Number(spec.quy_cach_nho) : 0;
    const dgInner = (spec.dong_goi_nho || '').trim();

    if (packLevel === 'inner') {
        if (qcInner > 0) {
            return { level: 'inner', isUnit: false, ea: qcInner, dong_goi: dgInner || 'Hộp', hasSpec: true };
        }
        return { level: 'inner', isUnit: false, ea: 0, dong_goi: '', hasSpec: false };
    }
    if (packLevel === 'unit') {
        return { level: 'unit', isUnit: true, ea: 1, dong_goi: '', hasSpec: false };
    }
    if (qcOuter > 0) {
        return { level: 'outer', isUnit: false, ea: qcOuter, dong_goi: dgOuter || 'Hộp', hasSpec: true };
    }
    return { level: 'outer', isUnit: false, ea: 1, dong_goi: dgOuter || 'Hộp', hasSpec: false };
}

// Chọn cấp quy cách mặc định khi mở Popup In Tem (Đơn Nhập Box -> 'outer', Xuất/Return -> 'unit', Tồn Kho -> theo chế độ quy cách/mẫu lớn)
function getDefaultPrintPackLevel(itemsOrItem, dh = null, templateType = null) {
    const levels = Array.isArray(itemsOrItem)
        ? getBatchPackagingLevels(itemsOrItem)
        : getItemPackagingLevels(itemsOrItem);
    const hasOuter = levels.some(l => l.key === 'outer');
    if (!hasOuter) return 'unit';
    if (dh) {
        const qtyMode = typeof getEffectiveOrderPrintQtyMode === 'function'
            ? getEffectiveOrderPrintQtyMode(dh)
            : 'one';
        return qtyMode === 'box' ? 'outer' : 'unit';
    }
    const tpl = templateType || ((state.settings && state.settings.labelTemplateType) || 'small');
    const isQcMode = tpl === 'large' || (state.settings && state.settings.tonKhoPrintMode === 'quy-cach');
    return isQcMode ? 'outer' : 'unit';
}

// Gắn thông tin cấp quy cách ('outer' | 'inner' | 'unit') lên bản sao nhẹ của item để render tem & in thật chính xác
function applyPackLevelToItem(item, packLevel) {
    if (!item || (packLevel !== 'outer' && packLevel !== 'inner' && packLevel !== 'unit')) return item;
    if (packLevel === 'unit') {
        return Object.assign({}, item, {
            _packLevel: 'unit',
            _forceUnitLabel: true,
            _forceQuyCach: false
        });
    }
    const resolved = resolveItemPackagingForLevel(item, packLevel);
    if (!resolved.hasSpec && packLevel === 'inner') {
        return Object.assign({}, item, { _packLevel: 'inner' });
    }
    return Object.assign({}, item, {
        _packLevel: packLevel,
        _forceQuyCach: true,
        _forceUnitLabel: false,
        quy_cach: resolved.ea,
        dong_goi: resolved.dong_goi
    });
}

// Tạo bản sao nhẹ mang _forceTemplateType & cấp quy cách đang chọn trong dialog Xem trước (không làm bẩn dữ liệu gốc)
function getPrintModalEffectiveItem(item = state.selectedItem) {
    if (!item) return null;
    let out = item;
    if (state.printPackLevel === 'outer' || state.printPackLevel === 'inner' || state.printPackLevel === 'unit') {
        out = applyPackLevelToItem(out, state.printPackLevel);
    }
    if (state.printTemplateOverride === 'large' || state.printTemplateOverride === 'small' || state.printTemplateOverride === 'code') {
        out = (out === item)
            ? Object.assign({}, out, { _forceTemplateType: state.printTemplateOverride })
            : Object.assign(out, { _forceTemplateType: state.printTemplateOverride });
    }
    return out;
}

// Bổ sung thông tin quy cách & đóng gói (cả cấp ngoài + cấp nhỏ) từ bộ nhớ (tonKhoList / sanPhamList) nếu dòng item chưa có
function enrichItemPackagingSpec(item) {
    if (!item) return { quy_cach: '', dong_goi: '', quy_cach_nho: '', dong_goi_nho: '' };
    let rawQc = (item.quy_cach !== undefined && item.quy_cach !== null) ? String(item.quy_cach).trim() : '';
    let rawDg = (item.dong_goi !== undefined && item.dong_goi !== null) ? String(item.dong_goi).trim() : '';
    let rawQcNho = (item.quy_cach_nho !== undefined && item.quy_cach_nho !== null) ? String(item.quy_cach_nho).trim() : '';
    let rawDgNho = (item.dong_goi_nho !== undefined && item.dong_goi_nho !== null) ? String(item.dong_goi_nho).trim() : '';
    if ((!rawQc || !rawDg || !rawQcNho || !rawDgNho) && item.ma_vt) {
        const key = String(item.ma_vt).trim().toUpperCase();
        const hasAnySpec = (o) => (
            (o.quy_cach !== null && o.quy_cach !== undefined && String(o.quy_cach).trim() !== '') ||
            (o.dong_goi !== null && o.dong_goi !== undefined && String(o.dong_goi).trim() !== '') ||
            (o.quy_cach_nho !== null && o.quy_cach_nho !== undefined && String(o.quy_cach_nho).trim() !== '') ||
            (o.dong_goi_nho !== null && o.dong_goi_nho !== undefined && String(o.dong_goi_nho).trim() !== '')
        );
        const tkMatch = (state.tonKhoList || []).find(t =>
            String(t.ma_vt || '').trim().toUpperCase() === key && hasAnySpec(t)
        );
        const spList = (typeof newOrderState !== 'undefined' && Array.isArray(newOrderState.sanPhamList))
            ? newOrderState.sanPhamList
            : [];
        const spMatch = spList.length > 0
            ? spList.find(sp => String(sp.ma_vt || '').trim().toUpperCase() === key && hasAnySpec(sp))
            : null;
        [tkMatch, spMatch].forEach(src => {
            if (!src) return;
            if (!rawQc && src.quy_cach !== null && src.quy_cach !== undefined && String(src.quy_cach).trim() !== '') {
                rawQc = String(src.quy_cach).trim();
                item.quy_cach = src.quy_cach;
            }
            if (!rawDg && src.dong_goi !== null && src.dong_goi !== undefined && String(src.dong_goi).trim() !== '') {
                rawDg = String(src.dong_goi).trim();
                item.dong_goi = src.dong_goi;
            }
            if (!rawQcNho && src.quy_cach_nho !== null && src.quy_cach_nho !== undefined && String(src.quy_cach_nho).trim() !== '') {
                rawQcNho = String(src.quy_cach_nho).trim();
                item.quy_cach_nho = src.quy_cach_nho;
            }
            if (!rawDgNho && src.dong_goi_nho !== null && src.dong_goi_nho !== undefined && String(src.dong_goi_nho).trim() !== '') {
                rawDgNho = String(src.dong_goi_nho).trim();
                item.dong_goi_nho = src.dong_goi_nho;
            }
        });
    }
    return { quy_cach: rawQc, dong_goi: rawDg, quy_cach_nho: rawQcNho, dong_goi_nho: rawDgNho };
}

// Bổ sung bất đồng bộ quy cách (cấp ngoài + cấp nhỏ) từ bảng san_pham khi in/xem đơn hàng
async function hydrateItemsPackagingFromSupabase(items) {
    if (!Array.isArray(items) || items.length === 0) return false;
    items.forEach(enrichItemPackagingSpec);
    const missingMaVts = Array.from(new Set(
        items
            .filter(i => i && i.ma_vt && !i._pkgHydrated && (
                (i.quy_cach === undefined || i.quy_cach === null || String(i.quy_cach).trim() === '') ||
                (i.dong_goi === undefined || i.dong_goi === null || String(i.dong_goi).trim() === '') ||
                (i.quy_cach_nho === undefined)
            ))
            .map(i => String(i.ma_vt).trim())
            .filter(Boolean)
    ));
    if (missingMaVts.length === 0) return false;
    try {
        const spMap = new Map();
        const chunkSize = 150;
        for (let idx = 0; idx < missingMaVts.length; idx += chunkSize) {
            const chunk = missingMaVts.slice(idx, idx + chunkSize);
            const { data, error } = await sb.from('san_pham').select('ma_vt, dong_goi, quy_cach, dong_goi_nho, quy_cach_nho').in('ma_vt', chunk);
            if (!error && Array.isArray(data)) {
                data.forEach(sp => {
                    const key = String(sp.ma_vt || '').trim().toUpperCase();
                    if (key) spMap.set(key, sp);
                });
            }
        }
        let changed = false;
        items.forEach(i => {
            if (!i || !i.ma_vt) return;
            i._pkgHydrated = true;
            const sp = spMap.get(String(i.ma_vt).trim().toUpperCase());
            if (!sp) return;
            if ((i.quy_cach === undefined || i.quy_cach === null || String(i.quy_cach).trim() === '') && sp.quy_cach !== null && sp.quy_cach !== undefined && String(sp.quy_cach).trim() !== '') {
                i.quy_cach = sp.quy_cach;
                changed = true;
            }
            if ((i.dong_goi === undefined || i.dong_goi === null || String(i.dong_goi).trim() === '') && sp.dong_goi !== null && sp.dong_goi !== undefined && String(sp.dong_goi).trim() !== '') {
                i.dong_goi = sp.dong_goi;
                changed = true;
            }
            if ((i.quy_cach_nho === undefined || i.quy_cach_nho === null || String(i.quy_cach_nho).trim() === '') && sp.quy_cach_nho !== null && sp.quy_cach_nho !== undefined && String(sp.quy_cach_nho).trim() !== '') {
                i.quy_cach_nho = sp.quy_cach_nho;
                changed = true;
            }
            if ((i.dong_goi_nho === undefined || i.dong_goi_nho === null || String(i.dong_goi_nho).trim() === '') && sp.dong_goi_nho !== null && sp.dong_goi_nho !== undefined && String(sp.dong_goi_nho).trim() !== '') {
                i.dong_goi_nho = sp.dong_goi_nho;
                changed = true;
            }
        });
        return changed;
    } catch (e) {
        return false;
    }
}

// Căn lề in tem & phiếu vận chuyển động qua CSS variables
function applyPrinterMargins(overrideWidthMm = null, overrideHeightMm = null, templateOrUseLarge = false) {
    const s = state.settings;
    const tpl = templateOrUseLarge === 'code'
        ? 'code'
        : ((templateOrUseLarge === true || templateOrUseLarge === 'large') ? 'large' : 'small');
    const top = Number(tpl === 'code' ? s.codeMarginTop : (tpl === 'large' ? s.largeMarginTop : s.marginTop)) || 0;
    const bottom = Number(tpl === 'code' ? s.codeMarginBottom : (tpl === 'large' ? s.largeMarginBottom : s.marginBottom)) || 0;
    const left = Number(tpl === 'code' ? s.codeMarginLeft : (tpl === 'large' ? s.largeMarginLeft : s.marginLeft)) || 0;
    const right = Number(tpl === 'code' ? s.codeMarginRight : (tpl === 'large' ? s.largeMarginRight : s.marginRight)) || 0;
    const topNext = top + 3; // Bù trừ lề cho các tem kế tiếp trên cuộn giấy

    // Kích thước & Căn lề Tem vật tư
    const defaultW = tpl === 'code' ? (Number(s.codeWidth) || 50) : (tpl === 'large' ? (Number(s.largeWidth) || 74) : (Number(s.width) || 50));
    const defaultH = tpl === 'code' ? (Number(s.codeHeight) || 30) : (tpl === 'large' ? (Number(s.largeHeight) || 100) : (Number(s.height) || 50));
    const effW = Number(overrideWidthMm) || defaultW;
    const effH = Number(overrideHeightMm) || defaultH;
    document.documentElement.style.setProperty('--label-width', `${effW}mm`);
    document.documentElement.style.setProperty('--label-height', `${effH}mm`);
    document.documentElement.style.setProperty('--label-margin-top', `${top}mm`);
    document.documentElement.style.setProperty('--label-margin-bottom', `${bottom}mm`);
    document.documentElement.style.setProperty('--label-margin-left', `${left}mm`);
    document.documentElement.style.setProperty('--label-margin-right', `${right}mm`);
    document.documentElement.style.setProperty('--label-margin-top-next', `${topNext}mm`);

    // Kích thước & Căn lề Phiếu vận chuyển riêng biệt
    const vcTop = Number(s.vcMarginTop) || 0;
    const vcBottom = Number(s.vcMarginBottom) || 0;
    const vcLeft = Number(s.vcMarginLeft) || 0;
    const vcRight = Number(s.vcMarginRight) || 0;

    document.documentElement.style.setProperty('--vc-width', `${s.vcWidth || 74}mm`);
    document.documentElement.style.setProperty('--vc-height', `${s.vcHeight || 104}mm`);
    document.documentElement.style.setProperty('--vc-margin-top', `${vcTop}mm`);
    document.documentElement.style.setProperty('--vc-margin-bottom', `${vcBottom}mm`);
    document.documentElement.style.setProperty('--vc-margin-left', `${vcLeft}mm`);
    document.documentElement.style.setProperty('--vc-margin-right', `${vcRight}mm`);
}

// Thiết lập kích thước trang in động (@page) cho trình duyệt và máy in
export function setPrintPageSize(width, height) {
    let style = document.getElementById('dynamic-print-size');
    if (!style) {
        style = document.createElement('style');
        style.id = 'dynamic-print-size';
        document.head.appendChild(style);
    }
    style.innerHTML = `@page { size: ${width} ${height} portrait !important; margin: 0 !important; }`;
}

// Rút gọn hiển thị số LOT: ưu tiên hiển thị 5 số cuối, các số đầu là '...' nếu quá dài
function formatLotDisplay(lot, maxLen = 5) {
    if (!lot) return '—';
    const s = String(lot).trim();
    if (s.length <= maxLen) return s;
    return '...' + s.slice(-maxLen);
}

// Khởi tạo modal Tải App cho điện thoại
function initDownloadModal() {
    const dlModal = document.getElementById('modal-download-app');
    const openDlBtn = document.getElementById('btn-open-download-modal');
    const closeDlBtn = document.getElementById('btn-close-download-modal');
    const copyLinkBtn = document.getElementById('btn-copy-apk-link');
    const apkDownloadUrl = 'https://github.com/ThaiTrungTin/whb4/releases/download/v1.0/Warehouse.apk';

    if (openDlBtn && dlModal) {
        openDlBtn.addEventListener('click', () => dlModal.classList.remove('hidden'));
    }
    if (closeDlBtn && dlModal) {
        closeDlBtn.addEventListener('click', () => dlModal.classList.add('hidden'));
    }

    if (copyLinkBtn) {
        copyLinkBtn.addEventListener('click', async () => {
            const textSpan = document.getElementById('copy-btn-text');
            try {
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    await navigator.clipboard.writeText(apkDownloadUrl);
                } else {
                    const tmpInput = document.createElement('input');
                    tmpInput.value = apkDownloadUrl;
                    document.body.appendChild(tmpInput);
                    tmpInput.select();
                    document.execCommand('copy');
                    document.body.removeChild(tmpInput);
                }
                if (textSpan) textSpan.textContent = '✓ Đã sao chép link!';
                showToast('Đã sao chép link tải APK vào bộ nhớ tạm!');
                setTimeout(() => {
                    if (textSpan) textSpan.textContent = 'Sao Chép Link Tải';
                }, 2500);
            } catch (err) {
                console.warn('Copy failed:', err);
                showToast('Không thể sao chép tự động, link: ' + apkDownloadUrl, true);
            }
        });
    }
}

// Lệnh khởi chạy app đặt ở cuối file (sau khi toàn bộ biến/state ở top-level đã khởi tạo)

// Tự động kết nối lại Realtime khi mạng online trở lại (tránh cắt socket đang nối)
window.addEventListener('online', () => {
    if (!realtimeChannel || realtimeChannel.state !== 'joined') {
        initRealtimeSubscription();
    }
    fetchDonHangData();
    fetchTonKhoData();
});

// Đóng gọn channel khi rời/tải lại trang để tránh cảnh báo WebSocket closed before established
window.addEventListener('pagehide', () => {
    if (realtimeChannel) {
        try { sb.removeChannel(realtimeChannel); } catch (_) { }
        realtimeChannel = null;
    }
});

document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
        if (navigator.onLine && (!realtimeChannel || realtimeChannel.state !== 'joined')) {
            initRealtimeSubscription();
        }
        fetchDonHangData();
        fetchTonKhoData();
        if (Date.now() - appUpdateState.lastCheckedAt > 180000) {
            checkAppUpdates(false);
        }
        if (state.currentView === 'don-hang' && state.isViewingOrderDetail && state.activeOrderDh) {
            refreshActiveOrderDetail(state.activeOrderDh.ma_kho);
            setTimeout(focusOrderScanInput, 150);
        } else {
            setTimeout(() => focusActiveViewInput(), 150);
        }
    }
});

// =========================================================================
// HỆ THỐNG SUPABASE REALTIME ĐỒNG BỘ DỮ LIỆU TỨC THÌ (REALTIME SYNC)
// =========================================================================
let realtimeChannel = null;
let realtimeErrorCount = 0;

function initRealtimeSubscription() {
    if (!navigator.onLine) return;
    if (realtimeChannel) {
        if (realtimeChannel.state === 'joining' || realtimeChannel.state === 'joined') return;
        try {
            sb.removeChannel(realtimeChannel);
        } catch (_) { }
        realtimeChannel = null;
    }

    let debounceDhTimer = null;
    let debounceCtTimer = null;
    let debounceTkTimer = null;

    realtimeChannel = sb.channel('in-tem-realtime-sync')
        // 1. Theo dõi Đơn Hàng (thêm mới, sửa ghi chú, đổi mã NX, xóa đơn...)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'don_hang' }, (payload) => {
            clearTimeout(debounceDhTimer);
            debounceDhTimer = setTimeout(() => {
                fetchDonHangData();
                if (state.isViewingOrderDetail && state.activeOrderDh) {
                    if (!payload.new || !payload.new.ma_kho || payload.new.ma_kho === state.activeOrderDh.ma_kho) {
                        refreshActiveOrderDetail(state.activeOrderDh.ma_kho);
                    }
                }
            }, 200);
            if (payload.eventType === 'DELETE') {
                clearTimeout(debounceTkTimer);
                debounceTkTimer = setTimeout(() => fetchTonKhoData(), 350);
            }
        })
        // 2. Theo dõi Chi Tiết Đơn Hàng (xuất/nhập, đã in tem, đổi SL...) -> tự động cập nhật Tồn Kho realtime
        .on('postgres_changes', { event: '*', schema: 'public', table: 'chi_tiet' }, (payload) => {
            clearTimeout(debounceCtTimer);
            debounceCtTimer = setTimeout(() => {
                loadOrderCounts();
                if (state.isViewingOrderDetail && state.activeOrderDh) {
                    if (!payload.new || !payload.new.ma_kho || payload.new.ma_kho === state.activeOrderDh.ma_kho) {
                        refreshActiveOrderDetail(state.activeOrderDh.ma_kho);
                    }
                }
            }, 200);
            clearTimeout(debounceTkTimer);
            debounceTkTimer = setTimeout(() => {
                fetchTonKhoData();
            }, 300);
        })
        // 3. Theo dõi Tồn Kho & Sản Phẩm (chỉ lắng nghe bảng thật, bỏ View ton_kho_update vì Realtime không hỗ trợ View)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'ton_kho' }, () => {
            clearTimeout(debounceTkTimer);
            debounceTkTimer = setTimeout(() => {
                fetchTonKhoData();
            }, 300);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'san_pham' }, () => {
            clearTimeout(debounceTkTimer);
            debounceTkTimer = setTimeout(() => {
                fetchTonKhoData();
            }, 300);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'user' }, () => {
            if (state.isViewingUsers) {
                fetchInTemUsers();
            }
        })
        // 4. Theo dõi Kiểm Kho theo phiên (đồng bộ trực tiếp nhiều máy PDA cùng kiểm)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'kiem_kho_phien' }, () => {
            if (typeof handleStocktakeRealtimeEvent === 'function') {
                handleStocktakeRealtimeEvent('phien');
            }
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'kiem_kho_chi_tiet' }, (payload) => {
            if (typeof handleStocktakeRealtimeEvent === 'function') {
                handleStocktakeRealtimeEvent('chi_tiet', payload);
            }
        })
        .subscribe((status, err) => {
            const rtBadge = document.getElementById('realtime-status-badge');
            if (status === 'SUBSCRIBED') {
                realtimeErrorCount = 0;
                console.log('✓ Đã kết nối Supabase Realtime cho app In Tem thành công.');
                if (rtBadge) {
                    rtBadge.classList.remove('hidden');
                    rtBadge.className = "inline-flex items-center gap-1 text-[10px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 font-semibold shadow-2xs";
                    rtBadge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span><span>Live</span>`;
                }
            } else if (status === 'CHANNEL_ERROR') {
                realtimeErrorCount += 1;
                if (realtimeErrorCount >= 3) {
                    console.warn('Realtime đang kết nối lại:', err?.message || err);
                }
                if (rtBadge) {
                    rtBadge.className = "inline-flex items-center gap-1 text-[10px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200 font-semibold";
                    rtBadge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span><span>Kết nối lại</span>`;
                }
            } else if (status === 'TIMED_OUT') {
                setTimeout(initRealtimeSubscription, 3000);
            }
        });
}

// Cập nhật trạng thái chấm kết nối & IP máy in ở Header (module-scope để mọi nơi đều gọi an toàn)
function updateHeaderStatus() {
    const connDot = document.getElementById('printer-conn-dot');
    const nameText = document.getElementById('printer-name-display');

    if (state.settings.connected && state.settings.ip) {
        if (connDot) connDot.className = "w-2.5 h-2.5 rounded-[1px] bg-[#2ecc71] inline-block shrink-0 border border-black/25";
        if (nameText) {
            nameText.textContent = state.settings.ip;
            nameText.className = "font-mono text-[11px] font-semibold text-white truncate";
        }
    } else {
        if (connDot) connDot.className = "w-2.5 h-2.5 rounded-[1px] bg-[#95a5a6] inline-block shrink-0 border border-black/25";
        if (nameText) {
            nameText.textContent = state.settings.ip || "Chưa kết nối";
            nameText.className = "font-mono text-[11px] font-medium text-[#b5c7d9] truncate";
        }
    }
}

// =========================================================================
// LỚP GIAO TIẾP MÁY IN BẤT ĐỒNG BỘ (KHÔNG BAO GIỜ TREO/ĐƠ GIAO DIỆN)
// =========================================================================
function formatPrinterError(err, ip = '') {
    const raw = String(err?.message || err || '').trim();
    const ipLabel = ip || state.settings.ip || '';
    if (/failed to connect|ETIMEDOUT|ECONNREFUSED|ENETUNREACH|EHOSTUNREACH|timeout|SocketTimeout/i.test(raw)) {
        return ipLabel ? `Không kết nối máy in (${ipLabel})` : 'Không kết nối được máy in';
    }
    if (/UnknownHost|gaierror/i.test(raw)) {
        return `Sai địa chỉ IP máy in (${ipLabel})`;
    }
    const cleaned = raw
        .replace(/^(Lỗi máy in:\s*)+/i, '')
        .replace(/^(Lỗi in máy 365B:\s*)+/i, '')
        .trim();
    return cleaned ? `Lỗi máy in: ${cleaned.slice(0, 90)}` : 'Không kết nối được máy in';
}

function hasNativeDirectPrinter() {
    return Boolean(
        window.Capacitor?.Plugins?.DirectPrinter?.printRaw ||
        window.AndroidPrinter?.printRaw
    );
}

// Gửi lệnh in chạy hoàn toàn trên luồng nền (ưu tiên Capacitor DirectPrinter -> 0ms đơ UI)
async function sendToPrinterAsync(ip, port, data) {
    const cleanIp = String(ip || state.settings.ip || '').trim();
    const cleanPort = parseInt(port || state.settings.port || 9100, 10) || 9100;
    if (!cleanIp) throw new Error('Chưa nhập địa chỉ IP máy in');

    if (window.Capacitor?.Plugins?.DirectPrinter?.printRaw) {
        await window.Capacitor.Plugins.DirectPrinter.printRaw({
            ip: cleanIp,
            port: cleanPort,
            data
        });
        return 'OK';
    }
    if (window.AndroidPrinter?.printRaw) {
        await new Promise(r => requestAnimationFrame(() => setTimeout(r, 25)));
        const res = window.AndroidPrinter.printRaw(cleanIp, cleanPort, data);
        if (res && String(res).startsWith('Lỗi')) {
            throw new Error(res);
        }
        return res || 'OK';
    }
    throw new Error('NO_NATIVE_PRINTER');
}

async function checkPrinterConnectionAsync(ip, port = 9100) {
    const cleanIp = String(ip || state.settings.ip || '').trim();
    const cleanPort = parseInt(port || state.settings.port || 9100, 10) || 9100;
    if (!cleanIp) throw new Error('Chưa nhập địa chỉ IP máy in');

    if (window.Capacitor?.Plugins?.DirectPrinter?.checkConnection) {
        await window.Capacitor.Plugins.DirectPrinter.checkConnection({ ip: cleanIp, port: cleanPort });
        return 'OK';
    }
    return sendToPrinterAsync(cleanIp, cleanPort, "\r\n");
}

async function scanPrintersAsync(port = 9100) {
    const cleanPort = parseInt(port || 9100, 10) || 9100;
    if (window.Capacitor?.Plugins?.DirectPrinter?.scanPrinters) {
        const res = await window.Capacitor.Plugins.DirectPrinter.scanPrinters({ port: cleanPort });
        return Array.isArray(res?.printers) ? res.printers : [];
    }
    if (window.AndroidPrinter?.scanPrinters) {
        // Nhường 2 frame cho nút gạt & vòng xoay hiển thị mượt trước khi gọi fallback APK cũ
        await new Promise(r => requestAnimationFrame(() => setTimeout(r, 90)));
        const jsonStr = window.AndroidPrinter.scanPrinters(cleanPort);
        const parsed = JSON.parse(jsonStr || '[]');
        return Array.isArray(parsed) ? parsed : [];
    }
    return null;
}

// Ẩn Toast tức thì (dùng khi hết giờ hoặc khi người dùng vuốt tay)
function hideToast(direction = 'up') {
    const toast = document.getElementById('toast');
    if (!toast) return;
    if (window._toastTimer) {
        clearTimeout(window._toastTimer);
        window._toastTimer = null;
    }
    toast.dataset.visible = 'false';
    toast.style.transition = 'transform 180ms ease-out, opacity 180ms ease-out';
    if (direction === 'left') {
        toast.style.transform = 'translate(-120%, 0)';
    } else if (direction === 'right') {
        toast.style.transform = 'translate(120%, 0)';
    } else {
        toast.style.transform = 'translate(0, -140%)';
    }
    toast.style.opacity = '0';
    toast.style.pointerEvents = 'none';
}

// Khởi tạo vuốt tay (trái / phải / lên) hoặc chạm để ẩn nhanh thông báo Toast
function initSwipeableToast() {
    const toast = document.getElementById('toast');
    if (!toast || toast.dataset.swipeBound === 'true') return;
    toast.dataset.swipeBound = 'true';

    let startX = 0;
    let startY = 0;
    let dx = 0;
    let dy = 0;
    let dragging = false;

    const onStart = (x, y) => {
        if (toast.dataset.visible !== 'true') return;
        dragging = true;
        startX = x;
        startY = y;
        dx = 0;
        dy = 0;
        toast.style.transition = 'none';
        if (window._toastTimer) {
            clearTimeout(window._toastTimer);
            window._toastTimer = null;
        }
    };

    const onMove = (x, y) => {
        if (!dragging) return;
        dx = x - startX;
        dy = y - startY;
        const clampedY = Math.min(20, dy);
        toast.style.transform = `translate(${dx}px, ${clampedY}px)`;
        const progress = Math.min(1, (Math.abs(dx) / 110) + (Math.max(0, -dy) / 55));
        toast.style.opacity = String(Math.max(0.15, 1 - progress * 0.85));
    };

    const onEnd = () => {
        if (!dragging) return;
        dragging = false;
        if (dy < -18) {
            hideToast('up');
        } else if (dx > 38) {
            hideToast('right');
        } else if (dx < -38) {
            hideToast('left');
        } else if (Math.abs(dx) < 8 && Math.abs(dy) < 8) {
            // Chạm nhẹ vào thông báo cũng ẩn nhanh
            hideToast('up');
        } else {
            // Trả về vị trí ban đầu và đặt lại timer tự ẩn
            toast.style.transition = 'transform 160ms ease-out, opacity 160ms ease-out';
            toast.style.transform = 'translate(0, 0)';
            toast.style.opacity = '1';
            window._toastTimer = setTimeout(() => hideToast('up'), 2200);
        }
    };

    toast.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) return;
        e.stopPropagation();
        onStart(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });

    toast.addEventListener('touchmove', (e) => {
        if (!dragging || e.touches.length !== 1) return;
        e.stopPropagation();
        onMove(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });

    toast.addEventListener('touchend', (e) => {
        if (!dragging) return;
        e.stopPropagation();
        onEnd();
    }, { passive: true });

    toast.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch') return;
        e.stopPropagation();
        onStart(e.clientX, e.clientY);
        try { toast.setPointerCapture(e.pointerId); } catch (_) { }
    });

    toast.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch' || !dragging) return;
        onMove(e.clientX, e.clientY);
    });

    toast.addEventListener('pointerup', (e) => {
        if (e.pointerType === 'touch' || !dragging) return;
        onEnd();
    });
}

// Toast thông báo trượt từ phía trên bên phải (SAP Message Strip — hỗ trợ vuốt tay để ẩn nhanh)
function showToast(msg, isError = false) {
    const toast = document.getElementById('toast');
    const msgEl = document.getElementById('toast-msg');
    if (!toast || !msgEl) return;
    msgEl.textContent = msg;

    toast.className = `fixed top-2.5 right-2.5 z-[75] max-w-[88vw] sm:max-w-sm text-xs font-semibold px-3 py-2 rounded-[2px] shadow-lg select-none cursor-grab flex items-center gap-2 border border-l-4 ${
        isError ? 'bg-[#9e1c1c] text-white border-[#7a1212] border-l-[#ff9999]' : 'bg-[#253647] text-white border-[#1a2633] border-l-[#0a6ed1]'
    }`;
    toast.dataset.visible = 'true';
    toast.style.transition = 'transform 180ms ease-out, opacity 180ms ease-out';
    toast.style.transform = 'translate(0, 0)';
    toast.style.opacity = '1';
    toast.style.pointerEvents = 'auto';

    if (window._toastTimer) clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(() => hideToast('up'), isError ? 3600 : 2300);
}

// Đồng bộ chiều cao header & viewport thật (--app-vh) để mọi view toàn màn hình (kể cả Android 9 không hỗ trợ dvh) luôn ghim hàng nút xuống sát đáy màn hình
function syncWorkspaceViewportHeight() {
    const header = document.getElementById('app-top-header');
    if (header) {
        const h = Math.ceil(header.getBoundingClientRect().height || 44);
        document.documentElement.style.setProperty('--app-header-h', `${h}px`);
    }
    const vh = Math.floor(
        (window.visualViewport && window.visualViewport.height) ||
        window.innerHeight ||
        document.documentElement.clientHeight ||
        0
    );
    if (vh > 0) {
        document.documentElement.style.setProperty('--app-vh', `${vh}px`);
    }
}

// =========================================================================
// HỆ THỐNG TỰ ĐỘNG PHÁT HIỆN & CẬP NHẬT TRONG APP (WEB 1 CHẠM + ANDROID APK)
// =========================================================================
const appUpdateState = {
    lastCheckedAt: 0,
    isChecking: false,
    isUpdating: false,
    updateType: null, // null | 'web' | 'apk' | 'apk-legacy'
    remoteInfo: null,
    installedApkCode: null,
    progressListenerBound: false
};

function isRunningInAndroidApk() {
    return Boolean(
        window.Capacitor?.isNativePlatform?.() ||
        window.Capacitor?.Plugins?.AppUpdater ||
        window.Capacitor?.Plugins?.DirectPrinter ||
        window.AndroidPrinter
    );
}

function renderUpdateBannerUI() {
    const banner = document.getElementById('home-update-banner');
    const titleEl = document.getElementById('home-update-title');
    const descEl = document.getElementById('home-update-desc');
    const applyBtn = document.getElementById('btn-apply-app-update');
    if (!banner) return;

    const info = appUpdateState.remoteInfo;
    if (!appUpdateState.updateType || !info) {
        banner.classList.add('hidden');
        return;
    }

    if (appUpdateState.updateType === 'apk' || appUpdateState.updateType === 'apk-legacy') {
        if (titleEl) {
            titleEl.textContent = `Có bản cập nhật ứng dụng mới${info.apkVersionName ? ` (${info.apkVersionName})` : ''}`;
        }
        if (descEl) {
            const parts = [];
            if (info.updatedDate) parts.push(info.updatedDate);
            if (info.notes) parts.push(info.notes);
            descEl.textContent = parts.join(' · ') || 'Cập nhật gói Android mới nhất';
        }
    } else {
        if (titleEl) {
            titleEl.textContent = `Có bản cập nhật mới (${info.updatedDate || info.webVersion})`;
        }
        if (descEl) {
            descEl.textContent = info.notes || 'Nhấn Cập nhật để tải giao diện mới nhất';
        }
    }

    if (applyBtn && !appUpdateState.isUpdating) {
        applyBtn.disabled = false;
        applyBtn.textContent = 'Cập nhật';
    }
    banner.classList.remove('hidden');
}

async function checkAppUpdates(manual = false) {
    if (appUpdateState.isChecking || appUpdateState.isUpdating) return;
    if (!navigator.onLine) {
        if (manual) showToast('Không có kết nối mạng', true);
        return;
    }
    appUpdateState.isChecking = true;
    appUpdateState.lastCheckedAt = Date.now();
    const checkBtn = document.getElementById('btn-check-app-update');
    if (manual && checkBtn) {
        checkBtn.textContent = 'Đang kiểm tra...';
        checkBtn.disabled = true;
    }

    try {
        const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const remote = await res.json();
        appUpdateState.remoteInfo = remote;

        let detectedType = null;

        // 1. Ưu tiên kiểm tra bản APK mới nếu đang chạy trên App Android
        if (isRunningInAndroidApk() && remote.apkVersionCode) {
            const updater = window.Capacitor?.Plugins?.AppUpdater;
            if (updater && typeof updater.getAppInfo === 'function') {
                try {
                    const info = await updater.getAppInfo();
                    appUpdateState.installedApkCode = Number(info?.versionCode || 1);
                    if (Number(remote.apkVersionCode) > appUpdateState.installedApkCode) {
                        detectedType = 'apk';
                    }
                } catch (e) {
                    console.warn('Không đọc được versionCode APK:', e);
                }
            } else if (Number(remote.apkVersionCode) >= 2) {
                // Đang chạy trên bản APK đời cũ (chưa có AppUpdater plugin) -> báo cập nhật lên APK mới
                detectedType = 'apk-legacy';
            }
        }

        // 2. Nếu không cần cập nhật APK, kiểm tra bản Web (HTML/JS) mới hơn
        if (!detectedType && remote.webVersion && remote.webVersion !== PRINT_MODULE_VERSION) {
            detectedType = 'web';
        }

        appUpdateState.updateType = detectedType;
        renderUpdateBannerUI();

        if (manual) {
            if (detectedType === 'apk' || detectedType === 'apk-legacy') {
                showToast(`Có bản APK mới (${remote.apkVersionName || 'mới nhất'})`);
            } else if (detectedType === 'web') {
                showToast(`Có bản cập nhật mới (${remote.updatedDate || remote.webVersion})`);
            } else {
                showToast('Đang ở phiên bản mới nhất');
            }
        }
    } catch (err) {
        console.warn('Kiểm tra cập nhật lỗi:', err);
        if (manual) showToast('Không kiểm tra được bản cập nhật', true);
    } finally {
        appUpdateState.isChecking = false;
        if (checkBtn) {
            checkBtn.textContent = 'Kiểm tra';
            checkBtn.disabled = false;
        }
    }
}

async function applyAppUpdate() {
    if (appUpdateState.isUpdating) return;
    const type = appUpdateState.updateType;
    const info = appUpdateState.remoteInfo;
    if (!type || !info) return;

    const applyBtn = document.getElementById('btn-apply-app-update');
    const progWrap = document.getElementById('home-update-progress-wrap');
    const progBar = document.getElementById('home-update-progress-bar');
    const progText = document.getElementById('home-update-progress-text');

    // TRƯỜNG HỢP 1: CẬP NHẬT WEB 1 CHẠM (NHANH ~1s, KHÔNG CẦN TẢI APK)
    if (type === 'web') {
        appUpdateState.isUpdating = true;
        if (applyBtn) {
            applyBtn.disabled = true;
            applyBtn.textContent = 'Đang nạp...';
        }
        showToast('Đang cập nhật phiên bản mới...');
        try {
            if ('caches' in window) {
                const keys = await caches.keys();
                await Promise.all(keys.map(k => caches.delete(k)));
            }
        } catch (_) { }
        const cleanBase = window.location.href.split('?')[0].split('#')[0];
        window.location.replace(`${cleanBase}?u=${Date.now()}`);
        return;
    }

    // TRƯỜNG HỢP 2: CẬP NHẬT APK NGAY TRONG APP (TẢI NGẦM + TỰ BẬT TRÌNH CÀI ĐẶT ANDROID)
    const apkUrl = info.apkUrl || 'https://github.com/ThaiTrungTin/whb4/releases/download/v1.0/Warehouse.apk';
    const updater = window.Capacitor?.Plugins?.AppUpdater;

    if (type === 'apk' && updater && typeof updater.downloadAndInstall === 'function') {
        appUpdateState.isUpdating = true;
        if (applyBtn) {
            applyBtn.disabled = true;
            applyBtn.textContent = 'Đang tải...';
        }
        if (progWrap) progWrap.classList.remove('hidden');
        if (progBar) progBar.style.width = '5%';
        if (progText) progText.textContent = 'Đang tải bản cập nhật...';

        if (!appUpdateState.progressListenerBound && typeof updater.addListener === 'function') {
            appUpdateState.progressListenerBound = true;
            updater.addListener('downloadProgress', (ev) => {
                const pct = Math.max(0, Math.min(100, Number(ev?.percent) || 0));
                if (progBar) progBar.style.width = `${pct}%`;
                if (progText) {
                    progText.textContent = pct >= 100
                        ? 'Tải xong — Đang mở trình cài đặt...'
                        : `Đang tải bản cập nhật: ${pct}%`;
                }
            });
        }

        try {
            const res = await updater.downloadAndInstall({ url: `${apkUrl}?t=${Date.now()}` });
            if (res && res.needsPermission) {
                showToast('Bật "Cho phép cài từ Warehouse" rồi bấm Cập nhật lại', false);
                if (progWrap) progWrap.classList.add('hidden');
                if (applyBtn) {
                    applyBtn.disabled = false;
                    applyBtn.textContent = 'Cập nhật';
                }
                appUpdateState.isUpdating = false;
                return;
            }
            showToast('Đang mở trình cài đặt cập nhật...');
            setTimeout(() => {
                appUpdateState.isUpdating = false;
                if (applyBtn) {
                    applyBtn.disabled = false;
                    applyBtn.textContent = 'Cập nhật';
                }
            }, 2500);
        } catch (err) {
            console.error('Lỗi cập nhật APK trong app:', err);
            showToast('Lỗi tải APK: ' + (err?.message || err), true);
            if (progWrap) progWrap.classList.add('hidden');
            if (applyBtn) {
                applyBtn.disabled = false;
                applyBtn.textContent = 'Cập nhật';
            }
            appUpdateState.isUpdating = false;
        }
        return;
    }

    // TRƯỜNG HỢP 3: APK ĐỜI CŨ CHƯA CÓ AppUpdater -> MỞ TẢI TRỰC TIẾP Warehouse.apk
    showToast('Đang tải file Warehouse.apk mới...');
    window.open(apkUrl, '_blank') || (window.location.href = apkUrl);
}

async function openUpdateChangelogModal() {
    const modal = document.getElementById('modal-update-changelog');
    if (!modal) return;
    modal.classList.remove('hidden');

    const curVerEl = document.getElementById('cl-current-ver');
    const latestVerEl = document.getElementById('cl-latest-ver');
    const dateEl = document.getElementById('cl-updated-date');
    const apkInfoEl = document.getElementById('cl-apk-info');
    const badgeEl = document.getElementById('cl-status-badge');
    const listEl = document.getElementById('cl-notes-list');
    const applyModalBtn = document.getElementById('btn-modal-apply-update');

    if (curVerEl) curVerEl.textContent = PRINT_MODULE_VERSION;
    if (!appUpdateState.remoteInfo) {
        if (listEl) listEl.innerHTML = '<li class="text-[#556b82] italic">Đang tải thông tin bản cập nhật...</li>';
        await checkAppUpdates(false);
    }

    const info = appUpdateState.remoteInfo;
    if (latestVerEl) latestVerEl.textContent = info?.webVersion || PRINT_MODULE_VERSION;
    if (dateEl) dateEl.textContent = info?.updatedDate || APP_UPDATED_DATE;

    if (apkInfoEl) {
        if (isRunningInAndroidApk()) {
            const installed = appUpdateState.installedApkCode ? `build ${appUpdateState.installedApkCode}` : 'APK cũ';
            const nativeScan = hasNativeKeyboardHider() ? ' · Quét nền ✓' : ' · Quét nền ✗ (cần cài APK mới)';
            apkInfoEl.textContent = `Android: ${installed} / mới nhất ${info?.apkVersionName || '1.1.0'} (build ${info?.apkVersionCode || 2})${nativeScan}`;
        } else {
            apkInfoEl.textContent = `Phiên bản Web · APK mới nhất: ${info?.apkVersionName || '1.1.0'}`;
        }
    }

    const hasUpdate = Boolean(appUpdateState.updateType);
    if (badgeEl) {
        if (hasUpdate) {
            badgeEl.textContent = appUpdateState.updateType === 'web' ? 'Có bản Web mới' : 'Có bản APK mới';
            badgeEl.className = 'text-[10.5px] font-bold px-1.5 py-0.5 rounded-[2px] bg-[#eaf3fc] text-[#0854a0] border border-[#b9d6f4]';
        } else {
            badgeEl.textContent = '✓ Đang mới nhất';
            badgeEl.className = 'text-[10.5px] font-bold px-1.5 py-0.5 rounded-[2px] bg-[#eaf6ee] text-[#107e3e] border border-[#b7dfc5]';
        }
    }

    if (applyModalBtn) {
        applyModalBtn.classList.toggle('hidden', !hasUpdate);
    }

    if (listEl) {
        const items = Array.isArray(info?.changelog) && info.changelog.length > 0
            ? info.changelog
            : (info?.notes ? [info.notes] : ['Cập nhật tối ưu hiệu năng và sửa lỗi']);
        listEl.innerHTML = items.map(line =>
            `<li class="flex items-start gap-1.5"><span class="text-[#0a6ed1] font-bold mt-0.5 shrink-0">•</span><span>${escapeHtmlAttr(line)}</span></li>`
        ).join('');
    }
}

function closeUpdateChangelogModal() {
    const modal = document.getElementById('modal-update-changelog');
    if (modal) modal.classList.add('hidden');
}

function initAppAutoUpdater() {
    const checkBtn = document.getElementById('btn-check-app-update');
    const applyBtn = document.getElementById('btn-apply-app-update');
    const detailBtn = document.getElementById('btn-view-update-detail');
    const openChangelogBtn = document.getElementById('btn-open-update-changelog');
    const closeClBtn = document.getElementById('btn-close-update-changelog');
    const dismissClBtn = document.getElementById('btn-dismiss-update-changelog');
    const modalApplyBtn = document.getElementById('btn-modal-apply-update');
    const clModal = document.getElementById('modal-update-changelog');

    if (checkBtn) checkBtn.addEventListener('click', () => checkAppUpdates(true));
    if (applyBtn) applyBtn.addEventListener('click', () => applyAppUpdate());
    if (detailBtn) detailBtn.addEventListener('click', () => openUpdateChangelogModal());
    if (openChangelogBtn) openChangelogBtn.addEventListener('click', () => openUpdateChangelogModal());
    if (closeClBtn) closeClBtn.addEventListener('click', closeUpdateChangelogModal);
    if (dismissClBtn) dismissClBtn.addEventListener('click', closeUpdateChangelogModal);
    if (modalApplyBtn) {
        modalApplyBtn.addEventListener('click', () => {
            closeUpdateChangelogModal();
            applyAppUpdate();
        });
    }
    if (clModal) {
        clModal.addEventListener('click', (e) => {
            if (e.target === clModal) closeUpdateChangelogModal();
        });
    }

    // Tự kiểm tra ngầm sau khi mở app 1.5s
    setTimeout(() => checkAppUpdates(false), 1500);
}

// =========================================================================
// BIỂU TƯỢNG WI-FI THỂ HIỆN TỐC ĐỘ & ĐỘ TRỄ MẠNG TRÊN THANH HEADER
// =========================================================================
let networkSpeedTimer = null;
let lastNetworkInfo = { online: true, pingMs: null, downlink: null, level: 3 };

function renderNetworkWifiUI(info) {
    const arc1 = document.getElementById('wifi-arc-1');
    const arc2 = document.getElementById('wifi-arc-2');
    const arc3 = document.getElementById('wifi-arc-3');
    const dot = document.getElementById('wifi-dot');
    const slash = document.getElementById('wifi-slash');
    const speedText = document.getElementById('network-speed-text');
    const btn = document.getElementById('btn-network-status');
    if (!arc1 || !speedText) return;

    const dimCls = 'text-[#63788d] opacity-40';
    let colorCls = 'text-[#2ecc71]';
    let textColorCls = 'text-[#86efac]';
    let level = info.level;

    if (!info.online || level === 0) {
        colorCls = 'text-[#95a5a6]';
        textColorCls = 'text-[#fca5a5]';
        arc1.setAttribute('class', dimCls);
        arc2.setAttribute('class', dimCls);
        arc3.setAttribute('class', dimCls);
        if (dot) dot.setAttribute('class', dimCls);
        if (slash) slash.classList.remove('hidden');
        speedText.textContent = 'Off';
        speedText.className = `font-mono text-[8.5px] font-bold leading-none tracking-tight mt-[1px] ${textColorCls}`;
        if (btn) btn.title = 'Mất kết nối mạng';
        return;
    }

    if (slash) slash.classList.add('hidden');
    if (level === 3) {
        colorCls = 'text-[#2ecc71]';
        textColorCls = 'text-[#86efac]';
    } else if (level === 2) {
        colorCls = 'text-[#f59e0b]';
        textColorCls = 'text-[#fcd34d]';
    } else {
        colorCls = 'text-[#ef4444]';
        textColorCls = 'text-[#fca5a5]';
    }

    if (dot) dot.setAttribute('class', colorCls);
    arc1.setAttribute('class', level >= 1 ? colorCls : dimCls);
    arc2.setAttribute('class', level >= 2 ? colorCls : dimCls);
    arc3.setAttribute('class', level >= 3 ? colorCls : dimCls);

    let label = '...';
    if (info.pingMs !== null && info.pingMs !== undefined) {
        label = `${info.pingMs}ms`;
    } else if (info.downlink && info.downlink > 0) {
        const dl = info.downlink >= 10 ? Math.round(info.downlink) : Number(info.downlink.toFixed(1));
        label = `${dl}Mb`;
    }
    speedText.textContent = label;
    speedText.className = `font-mono text-[8.5px] font-bold leading-none tracking-tight mt-[1px] ${textColorCls}`;

    if (btn) {
        const statusStr = level === 3 ? 'Mạng mạnh' : (level === 2 ? 'Mạng trung bình' : 'Mạng yếu');
        const detailParts = [];
        if (info.pingMs !== null && info.pingMs !== undefined) detailParts.push(`${info.pingMs}ms`);
        if (info.downlink && info.downlink > 0) detailParts.push(`${info.downlink} Mbps`);
        btn.title = `${statusStr}${detailParts.length ? ' · ' + detailParts.join(' · ') : ''} — Chạm để đồng bộ ngầm`;
    }
}

let _isNetworkSilentSyncing = false;

async function silentBackgroundSyncData() {
    if (!navigator.onLine) return { ok: false, offline: true };
    if (navigator.onLine && (!realtimeChannel || realtimeChannel.state !== 'joined')) {
        try { initRealtimeSubscription(); } catch (_) { }
    }
    const tasks = [fetchTonKhoData(), fetchDonHangData()];
    if (state.currentView === 'don-hang' && state.isViewingOrderDetail && state.activeOrderDh) {
        tasks.push(refreshActiveOrderDetail(state.activeOrderDh.ma_kho));
    } else if (state.currentView === 'users') {
        tasks.push(fetchInTemUsers());
    }
    try {
        await Promise.allSettled(tasks);
        return { ok: true };
    } catch (_) {
        return { ok: false };
    }
}

async function checkNetworkSpeed(showFeedbackToast = false) {
    if (!navigator.onLine) {
        lastNetworkInfo = { online: false, pingMs: null, downlink: 0, level: 0 };
        renderNetworkWifiUI(lastNetworkInfo);
        if (showFeedbackToast) showToast('Đang mất kết nối mạng', true);
        return lastNetworkInfo;
    }

    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    const downlink = conn && typeof conn.downlink === 'number' && !isNaN(conn.downlink) ? conn.downlink : null;

    let pingMs = null;
    let fetchOk = false;
    let timeoutId = null;
    try {
        const hasAbort = typeof AbortController !== 'undefined';
        const controller = hasAbort ? new AbortController() : null;
        const pingUrl = `${SUPABASE_URL}/rest/v1/don_hang?select=ma_kho&limit=1&apikey=${encodeURIComponent(SUPABASE_KEY)}`;
        const t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        const fetchPromise = fetch(pingUrl, {
            method: 'GET',
            cache: 'no-store',
            ...(controller ? { signal: controller.signal } : {})
        });
        const timeoutPromise = new Promise((_, reject) => {
            timeoutId = setTimeout(() => {
                if (controller) {
                    try { controller.abort(); } catch (_) { }
                }
                reject(new Error('Network ping timeout'));
            }, 4500);
        });
        const res = await Promise.race([fetchPromise, timeoutPromise]);
        if (timeoutId) clearTimeout(timeoutId);
        const t1 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        pingMs = Math.max(1, Math.round(t1 - t0));
        fetchOk = Boolean(res && res.ok);
    } catch (e) {
        if (timeoutId) clearTimeout(timeoutId);
        if (!navigator.onLine) {
            lastNetworkInfo = { online: false, pingMs: null, downlink: 0, level: 0 };
            renderNetworkWifiUI(lastNetworkInfo);
            if (showFeedbackToast) showToast('Đang mất kết nối mạng', true);
            return lastNetworkInfo;
        }
        if (conn && typeof conn.rtt === 'number' && conn.rtt > 0) {
            pingMs = Math.round(conn.rtt);
            fetchOk = pingMs <= 1400;
        } else {
            pingMs = 1500;
            fetchOk = false;
        }
    }

    let level = 1;
    if (fetchOk && pingMs !== null && pingMs <= 600) {
        level = 3;
    } else if (fetchOk && pingMs !== null && pingMs <= 1400) {
        level = 2;
    } else if (!fetchOk && conn && typeof conn.rtt === 'number' && conn.rtt > 0 && conn.rtt <= 600) {
        level = 2;
    }

    lastNetworkInfo = { online: true, pingMs, downlink, level };
    renderNetworkWifiUI(lastNetworkInfo);

    if (showFeedbackToast) {
        const statusStr = level === 3 ? 'Mạng mạnh' : (level === 2 ? 'Mạng trung bình' : 'Mạng yếu');
        const parts = [];
        if (pingMs !== null) parts.push(`${pingMs}ms`);
        if (downlink && downlink > 0) parts.push(`${downlink} Mbps`);
        showToast(`${statusStr}${parts.length ? ' · ' + parts.join(' · ') : ''}`, level === 1);
    }
    return lastNetworkInfo;
}

function initNetworkSpeedIndicator() {
    const btn = document.getElementById('btn-network-status');
    if (btn) {
        btn.addEventListener('click', async () => {
            if (_isNetworkSilentSyncing) return;
            _isNetworkSilentSyncing = true;
            const wifiSvg = document.getElementById('network-wifi-svg');
            const speedText = document.getElementById('network-speed-text');
            if (wifiSvg) wifiSvg.classList.add('animate-pulse');
            if (speedText) speedText.textContent = '...';
            try {
                const [netInfo] = await Promise.all([
                    checkNetworkSpeed(false),
                    silentBackgroundSyncData()
                ]);
                if (!netInfo || !netInfo.online) {
                    showToast('Đang mất kết nối mạng', true);
                } else {
                    const statusStr = netInfo.level === 3 ? 'Mạng mạnh' : (netInfo.level === 2 ? 'Mạng trung bình' : 'Mạng yếu');
                    const parts = [];
                    if (netInfo.pingMs !== null && netInfo.pingMs !== undefined) parts.push(`${netInfo.pingMs}ms`);
                    if (netInfo.downlink && netInfo.downlink > 0) parts.push(`${netInfo.downlink} Mbps`);
                    showToast(`${statusStr}${parts.length ? ' · ' + parts.join(' · ') : ''} · Đã đồng bộ`, netInfo.level === 1);
                }
            } finally {
                if (wifiSvg) wifiSvg.classList.remove('animate-pulse');
                _isNetworkSilentSyncing = false;
            }
        });
    }
    window.addEventListener('online', () => checkNetworkSpeed(false));
    window.addEventListener('offline', () => checkNetworkSpeed(false));
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (conn && typeof conn.addEventListener === 'function') {
        conn.addEventListener('change', () => checkNetworkSpeed(false));
    }
    checkNetworkSpeed(false);
    if (networkSpeedTimer) clearInterval(networkSpeedTimer);
    networkSpeedTimer = setInterval(() => {
        if (document.visibilityState === 'visible') {
            checkNetworkSpeed(false);
        }
    }, 15000);
}

// Kiểm tra xem một view có đang làm dở (nhập liệu, mở chi tiết, lọc/chọn...) để hiển thị chấm trạng thái trên icon/tab
function hasViewPendingWork(viewId) {
    if (!viewId) return false;
    if (viewId === 'new-order') {
        if (typeof newOrderState === 'undefined' || !newOrderState.initialized) return false;
        return Boolean(
            (Array.isArray(newOrderState.items) && newOrderState.items.length > 0) ||
            (Array.isArray(newOrderState.files) && newOrderState.files.length > 0) ||
            (document.getElementById('new-dh-nganh')?.value || '').trim() ||
            (document.getElementById('new-dh-yeu-cau')?.value || '').trim() ||
            (document.getElementById('new-dh-muc-dich')?.value || '').trim() ||
            (document.getElementById('new-dh-ghi-chu')?.value || '').trim() ||
            (document.getElementById('new-dh-ma-nx-old')?.value || '').trim()
        );
    }
    if (viewId === 'quick-print') {
        return Boolean(
            (document.getElementById('qp-ma-vt')?.value || '').trim() ||
            (document.getElementById('qp-ten-vt')?.value || '').trim() ||
            (document.getElementById('qp-lot')?.value || '').trim() ||
            (document.getElementById('qp-tray')?.value || '').trim() ||
            (document.getElementById('qp-vc-receiver')?.value || '').trim() ||
            (document.getElementById('qp-vc-manx')?.value || '').trim() ||
            (document.getElementById('qp-vc-mucdich')?.value || '').trim() ||
            (document.getElementById('qp-loc-shelf')?.value || '').trim() ||
            (document.getElementById('qp-loc-from')?.value || '').trim() ||
            (document.getElementById('qp-loc-to')?.value || '').trim()
        );
    }
    if (viewId === 'don-hang') {
        return Boolean(
            (state.isViewingOrderDetail && state.activeOrderDh) ||
            (state.donHangSearchQuery || '').trim() ||
            (state.orderStatusFilter && state.orderStatusFilter !== 'all') ||
            (state.orderTypeFilter && state.orderTypeFilter !== 'all') ||
            (state.isSelectionModeDh && state.selectedOrderIds && state.selectedOrderIds.size > 0)
        );
    }
    if (viewId === 'ton-kho') {
        return Boolean(
            (state.tonKhoSearchQuery || '').trim() ||
            state.tonKhoFilters?.nganh ||
            state.tonKhoFilters?.phu_trach ||
            state.tonKhoFilters?.tinh_trang ||
            (state.isSelectionModeTk && state.selectedTonKhoIds && state.selectedTonKhoIds.size > 0)
        );
    }
    if (viewId === 'transfer') {
        return Boolean(
            (typeof transferState !== 'undefined' && (transferState.selectedItem || (transferState.locItems && transferState.locItems.length > 0))) ||
            (document.getElementById('tf-item-qr')?.value || '').trim() ||
            (document.getElementById('tf-item-new-loc')?.value || '').trim() ||
            (document.getElementById('tf-loc-src')?.value || '').trim() ||
            (document.getElementById('tf-loc-dst')?.value || '').trim()
        );
    }
    if (viewId === 'stocktake') {
        return typeof stocktakeState !== 'undefined' && Boolean(
            stocktakeState.activeSession &&
            stocktakeState.activeSession.trang_thai === 'dang_kiem' &&
            stocktakeState.countsByQr &&
            stocktakeState.countsByQr.size > 0
        );
    }
    if (viewId === 'users') {
        return typeof inTemUserState !== 'undefined' && Boolean((inTemUserState.searchQuery || '').trim());
    }
    return false;
}

// Render dãy icon các view ở thanh Header trên cùng khi KHÔNG ở Trang Chủ (chỉ icon, không chữ)
function renderHeaderViewIcons() {
    const iconsWrap = document.getElementById('header-view-icons');
    const printerStatusBtn = document.getElementById('btn-header-printer-status');
    const brandBadge = document.getElementById('shell-brand-badge');
    const isHome = state.currentView === 'home';

    if (printerStatusBtn) {
        printerStatusBtn.classList.toggle('hidden', !isHome);
    }
    if (brandBadge) {
        brandBadge.className = isHome
            ? 'w-6 h-6 rounded-[3px] shrink-0'
            : 'hidden sm:block w-5 h-5 rounded-[3px] shrink-0';
    }
    if (!iconsWrap) return;

    if (isHome) {
        iconsWrap.classList.add('hidden');
        return;
    }

    const hiddenByQuickTabs = new Set();
    if (state.settings.showQuickTabs) {
        if (state.settings.quickView1) hiddenByQuickTabs.add(state.settings.quickView1);
        if (state.settings.quickView2) hiddenByQuickTabs.add(state.settings.quickView2);
    }

    const order = ['ton-kho', 'don-hang', 'transfer', 'stocktake', 'quick-print', 'new-order', 'users', 'settings'];
    const visibleViews = order.filter(id => !hiddenByQuickTabs.has(id));

    const activeCls = 'relative w-8 h-7 rounded-[2px] border border-[#3a8ee6] bg-[#0a6ed1] hover:bg-[#085caf] text-white flex items-center justify-center shrink-0';
    const idleCls = 'relative w-8 h-7 rounded-[2px] border border-[#5b7590] bg-[#2a3c4e] hover:bg-[#445c75] text-[#e5eff8] flex items-center justify-center shrink-0';

    iconsWrap.innerHTML = visibleViews.map(id => {
        const meta = APP_VIEW_META[id];
        if (!meta) return '';
        const isActive = state.currentView === id || (id === 'settings' && state.isSettingsOverlayOpen);
        const isPending = !isActive && hasViewPendingWork(id);
        const dotHtml = isPending
            ? `<span class="absolute -top-1 -right-1 flex h-2.5 w-2.5 pointer-events-none" aria-hidden="true"><span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#fbbf24] opacity-75"></span><span class="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#f59e0b] border border-[#253647]"></span></span>`
            : '';
        const titleTxt = isPending ? `${meta.fullLabel || meta.label} (Đang làm dở)` : (meta.fullLabel || meta.label);
        return `<button type="button" data-header-view="${id}" class="${isActive ? activeCls : idleCls}" title="${titleTxt}">${meta.icon}${dotHtml}</button>`;
    }).join('');
    iconsWrap.classList.remove('hidden');

    iconsWrap.querySelectorAll('button[data-header-view]').forEach(btn => {
        btn.addEventListener('click', () => {
            const vid = btn.dataset.headerView;
            if (!vid) return;
            if (vid === 'settings') {
                navigateToView('settings', { subTab: 'general' });
            } else {
                navigateToView(vid);
            }
        });
    });
}

// Cập nhật tiêu đề SAP Shell Header & Thanh 2 View Nhanh
function updateShellHeaderUI() {
    const menuBtn = document.getElementById('btn-home-menu');
    const titleEl = document.getElementById('shell-view-title');
    if (menuBtn) {
        menuBtn.classList.toggle('hidden', state.currentView === 'home');
    }
    if (titleEl) {
        if (state.currentView === 'home') {
            titleEl.textContent = 'Warehouse';
            titleEl.classList.remove('font-mono');
        } else if (state.currentView === 'don-hang' && state.isViewingOrderDetail && state.activeOrderDh) {
            const maNx = state.activeOrderDh.ma_nx || state.activeOrderDh.ma_don || state.activeOrderDh.ma_kho || 'Đơn Hàng';
            titleEl.textContent = maNx;
            titleEl.classList.add('font-mono');
        } else {
            const meta = APP_VIEW_META[state.currentView];
            titleEl.textContent = meta ? (meta.fullLabel || meta.label) : 'Warehouse';
            titleEl.classList.remove('font-mono');
        }
    }
    renderHeaderViewIcons();
}

// Cập nhật các ô KPI & trạng thái đang soạn trên Trang Chủ
function updateHomeTilesUI() {
    const tkKpi = document.getElementById('home-kpi-tonkho');
    const tkSub = document.getElementById('home-sub-tonkho');
    const dhKpi = document.getElementById('home-kpi-donhang');
    const dhSub = document.getElementById('home-sub-donhang');
    const newKpi = document.getElementById('home-kpi-neworder');
    const newSub = document.getElementById('home-sub-neworder');
    const qpKpi = document.getElementById('home-kpi-quickprint');
    const qpSub = document.getElementById('home-sub-quickprint');
    const usrKpi = document.getElementById('home-kpi-users');
    const setSub = document.getElementById('home-sub-settings');
    const verTag = document.getElementById('home-version-tag');

    if (tkKpi) tkKpi.textContent = String((state.tonKhoList || []).length);
    if (tkSub) {
        const hasTkFilter = Boolean(
            (state.tonKhoSearchQuery || '').trim() ||
            state.tonKhoFilters?.nganh ||
            state.tonKhoFilters?.phu_trach ||
            state.tonKhoFilters?.tinh_trang
        );
        if (hasTkFilter) {
            const parts = [];
            if (state.tonKhoFilters?.nganh) parts.push(state.tonKhoFilters.nganh);
            if (state.tonKhoFilters?.phu_trach) parts.push(state.tonKhoFilters.phu_trach);
            if (state.tonKhoFilters?.tinh_trang) parts.push(state.tonKhoFilters.tinh_trang);
            if ((state.tonKhoSearchQuery || '').trim()) parts.push(`"${state.tonKhoSearchQuery.trim()}"`);
            tkSub.textContent = `Đang lọc: ${parts.join(' · ')}`;
            tkSub.className = 'text-[11px] text-[#0a6ed1] font-semibold truncate mt-0.5';
        } else {
            tkSub.textContent = 'Danh sách vật tư';
            tkSub.className = 'text-[11px] text-[#556b82] truncate mt-0.5';
        }
    }

    if (dhKpi) dhKpi.textContent = String((state.donHangList || []).length);
    if (dhSub) {
        if (state.isViewingOrderDetail && state.activeOrderDh) {
            const maNx = state.activeOrderDh.ma_nx || state.activeOrderDh.ma_don || state.activeOrderDh.ma_kho || '';
            dhSub.textContent = `Đang mở: ${maNx}`;
            dhSub.className = 'text-[11px] text-[#0a6ed1] font-mono font-bold truncate mt-0.5';
        } else {
            const counts = state.orderCounts || {};
            let unprinted = 0;
            (state.donHangList || []).forEach(dh => {
                const c = counts[dh.ma_kho];
                if (c && c.total > 0 && c.printed < c.total) unprinted++;
            });
            dhSub.textContent = unprinted > 0 ? `Chưa in: ${unprinted} đơn` : 'Xuất / Nhập kho';
            dhSub.className = unprinted > 0
                ? 'text-[11px] text-[#b45309] font-semibold truncate mt-0.5'
                : 'text-[11px] text-[#556b82] truncate mt-0.5';
        }
    }

    if (newKpi && newSub) {
        const hasNewDraft = typeof newOrderState !== 'undefined' && newOrderState.initialized && (
            (newOrderState.items && newOrderState.items.length > 0) ||
            Boolean((document.getElementById('new-dh-nganh')?.value || '').trim()) ||
            Boolean((document.getElementById('new-dh-yeu-cau')?.value || '').trim()) ||
            Boolean((document.getElementById('new-dh-muc-dich')?.value || '').trim())
        );
        if (hasNewDraft) {
            const cnt = (newOrderState.items || []).length;
            newKpi.textContent = cnt > 0 ? `${cnt} VT` : 'Đang soạn';
            newKpi.classList.remove('hidden');
            const maNxVal = (document.getElementById('new-dh-ma-nx')?.value || '').trim();
            newSub.textContent = maNxVal ? `Đang soạn: ${maNxVal}` : `Đang soạn (${cnt} VT)`;
            newSub.className = 'text-[11px] text-[#107e3e] font-semibold truncate mt-0.5';
        } else {
            newKpi.classList.add('hidden');
            newSub.textContent = 'Lập phiếu & quét VT';
            newSub.className = 'text-[11px] text-[#556b82] truncate mt-0.5';
        }
    }

    if (qpKpi && qpSub) {
        const qpMaVt = (document.getElementById('qp-ma-vt')?.value || '').trim();
        const qpReceiver = (document.getElementById('qp-vc-receiver')?.value || '').trim();
        if (qpMaVt || qpReceiver) {
            qpKpi.classList.remove('hidden');
            qpSub.textContent = qpMaVt ? `Tem: ${qpMaVt}` : `VC: ${qpReceiver}`;
            qpSub.className = 'text-[11px] text-[#0854a0] font-semibold truncate mt-0.5';
        } else {
            qpKpi.classList.add('hidden');
            qpSub.textContent = 'Tem VT · Phiếu VC';
            qpSub.className = 'text-[11px] text-[#556b82] truncate mt-0.5';
        }
    }

    const tfKpi = document.getElementById('home-kpi-transfer');
    const tfSub = document.getElementById('home-sub-transfer');
    if (tfKpi && tfSub) {
        const tfItem = typeof transferState !== 'undefined' ? transferState.selectedItem : null;
        const tfSrc = (document.getElementById('tf-loc-src')?.value || '').trim();
        if (tfItem || tfSrc) {
            tfKpi.classList.remove('hidden');
            tfSub.textContent = tfItem ? `Mã: ${tfItem.ma_vt}` : `Vị trí: ${tfSrc}`;
            tfSub.className = 'text-[11px] text-[#0f766e] font-semibold truncate mt-0.5';
        } else {
            tfKpi.classList.add('hidden');
            tfSub.textContent = 'Chuyển vị trí · Tray';
            tfSub.className = 'text-[11px] text-[#556b82] truncate mt-0.5';
        }
    }

    const stKpi = document.getElementById('home-kpi-stocktake');
    const stSub = document.getElementById('home-sub-stocktake');
    if (stKpi && stSub) {
        if (typeof getStocktakeHomeSummary === 'function') {
            const stSum = getStocktakeHomeSummary();
            if (stSum && stSum.active) {
                stKpi.textContent = `${stSum.completedLocs}/${stSum.totalLocs}`;
                stKpi.classList.remove('hidden');
                stSub.textContent = stSum.subtitle;
                stSub.className = 'text-[11px] text-[#4338ca] font-semibold truncate mt-0.5';
            } else {
                stKpi.classList.add('hidden');
                stSub.textContent = 'Đối chiếu tồn thực tế';
                stSub.className = 'text-[11px] text-[#556b82] truncate mt-0.5';
            }
        } else {
            stKpi.classList.add('hidden');
            stSub.textContent = 'Đối chiếu tồn thực tế';
            stSub.className = 'text-[11px] text-[#556b82] truncate mt-0.5';
        }
    }

    if (usrKpi) {
        const cnt = (typeof inTemUserState !== 'undefined' && Array.isArray(inTemUserState.users) && inTemUserState.users.length > 0)
            ? inTemUserState.users.length
            : '—';
        usrKpi.textContent = String(cnt);
    }

    const latestVerEl = document.getElementById('home-latest-version');
    if (latestVerEl) {
        latestVerEl.textContent = `${APP_UPDATED_DATE} (${PRINT_MODULE_VERSION})`;
    }

    if (setSub) {
        if (state.settings.showQuickTabs) {
            const v1 = APP_VIEW_META[state.settings.quickView1]?.label || 'Tồn Kho';
            const v2 = APP_VIEW_META[state.settings.quickView2]?.label || 'Đơn Hàng';
            setSub.textContent = `Nhanh: ${v1} · ${v2}`;
        } else {
            setSub.textContent = '2 view nhanh: Đang ẩn';
        }
    }
}

// Render thanh 2 View Nhanh (hiện trên các view con nếu được bật trong Cài Đặt Chung)
function renderQuickViewsStrip() {
    const strip = document.getElementById('quick-views-strip');
    if (!strip) return;

    const shouldShow = state.settings.showQuickTabs && state.currentView !== 'home';
    strip.classList.toggle('hidden', !shouldShow);
    renderHeaderViewIcons();
    if (!shouldShow) {
        syncWorkspaceViewportHeight();
        return;
    }

    const activeCls = "flex-1 py-1.5 px-2 text-center bg-white text-[#0a6ed1] font-bold border-t-2 border-t-[#0a6ed1] border-x border-x-[#b5bec7] -mb-px rounded-t-[2px] flex items-center justify-center gap-1.5 min-w-0";
    const idleCls = "flex-1 py-1.5 px-2 text-center bg-[#e8ecef] text-[#495c70] hover:bg-[#f2f4f6] font-semibold border-t-2 border-t-transparent border-x border-x-[#c5ccd3] rounded-t-[2px] flex items-center justify-center gap-1.5 min-w-0";

    const slots = [
        { btn: document.getElementById('quick-tab-1'), viewId: state.settings.quickView1 || 'ton-kho' },
        { btn: document.getElementById('quick-tab-2'), viewId: state.settings.quickView2 || 'don-hang' }
    ];

    slots.forEach(({ btn, viewId }) => {
        if (!btn) return;
        const meta = APP_VIEW_META[viewId] || APP_VIEW_META['ton-kho'];
        const isActive = state.currentView === meta.id;
        btn.dataset.targetView = meta.id;
        btn.className = isActive ? activeCls : idleCls;

        let labelText = meta.label;
        let extraCls = '';
        let badgeHtml = '';

        if (meta.id === 'ton-kho') {
            badgeHtml = `<span class="font-mono text-[11px] text-[#556b82] shrink-0">(${(state.tonKhoList || []).length})</span>`;
        } else if (meta.id === 'don-hang') {
            if (state.isViewingOrderDetail && state.activeOrderDh) {
                labelText = state.activeOrderDh.ma_nx || state.activeOrderDh.ma_don || state.activeOrderDh.ma_kho || 'Đơn Hàng';
                extraCls = 'font-mono';
            } else {
                badgeHtml = `<span class="font-mono text-[11px] text-[#556b82] shrink-0">(${(state.donHangList || []).length})</span>`;
            }
        } else if (meta.id === 'new-order') {
            const cnt = (typeof newOrderState !== 'undefined' && Array.isArray(newOrderState.items)) ? newOrderState.items.length : 0;
            if (cnt > 0) badgeHtml = `<span class="font-mono text-[11px] text-[#107e3e] shrink-0">(${cnt})</span>`;
        } else if (meta.id === 'users') {
            const cnt = (typeof inTemUserState !== 'undefined' && Array.isArray(inTemUserState.users)) ? inTemUserState.users.length : 0;
            if (cnt > 0) badgeHtml = `<span class="font-mono text-[11px] text-[#556b82] shrink-0">(${cnt})</span>`;
        }

        const isPending = !isActive && hasViewPendingWork(meta.id);
        const pendingDotHtml = isPending
            ? `<span class="relative flex h-2 w-2 shrink-0" title="Đang làm dở"><span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#fbbf24] opacity-75"></span><span class="relative inline-flex rounded-full h-2 w-2 bg-[#f59e0b]"></span></span>`
            : '';

        btn.innerHTML = `${pendingDotHtml}${meta.icon}<span class="truncate ${extraCls}">${labelText}</span>${badgeHtml}`;
    });
    syncWorkspaceViewportHeight();
}

// Chuyển đổi hình thức hiển thị Cài Đặt: dạng cửa sổ popup (khi đang ở view con) hoặc dạng view toàn trang (khi mở từ Trang Chủ)
function setSettingsDisplayMode(asOverlay) {
    const modal = document.getElementById('modal-printer-settings');
    const shell = document.getElementById('settings-card-shell');
    const header = document.getElementById('settings-card-header');
    const badge = document.getElementById('printer-version-badge');
    const closeBtn = document.getElementById('btn-close-settings');
    if (!modal) return;

    state.isSettingsOverlayOpen = Boolean(asOverlay);
    if (asOverlay) {
        modal.className = 'fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-2.5 overflow-y-auto';
        if (shell) {
            shell.className = 'erp-dialog w-full max-w-sm h-[585px] max-h-[90vh] flex flex-col overflow-hidden my-auto';
            shell.style.maxHeight = 'calc(var(--app-vh, 100vh) - 24px)';
        }
        if (header) header.className = 'px-3 py-2 bg-[#354a5f] text-white border-b border-[#1f2d3d] flex items-center justify-between shrink-0';
        if (closeBtn) closeBtn.classList.remove('hidden');
    } else {
        modal.className = 'max-w-4xl mx-auto p-2 pb-4';
        if (shell) {
            shell.className = 'erp-panel w-full max-w-md mx-auto h-[585px] max-h-[88vh] flex flex-col overflow-hidden';
            shell.style.maxHeight = 'calc(var(--app-vh, 100vh) - var(--app-header-h, 44px) - 16px)';
        }
        if (header) header.className = 'px-3 py-2 bg-[#eff2f5] text-[#1d2d3e] border-b border-[#c1c8d0] flex items-center justify-between shrink-0';
        if (closeBtn) closeBtn.classList.add('hidden');
    }
    renderHeaderViewIcons();
}

function openSettingsOverlay(subTab = null) {
    if (typeof closeSapInlineDroplist === 'function') closeSapInlineDroplist();
    if (typeof window._syncSettingsUI === 'function') {
        window._syncSettingsUI(subTab);
    }
    setSettingsDisplayMode(true);
}

function closeSettingsOverlay() {
    if (!state.isSettingsOverlayOpen) return;
    if (typeof closeSapInlineDroplist === 'function') closeSapInlineDroplist();
    const modal = document.getElementById('modal-printer-settings');
    state.isSettingsOverlayOpen = false;
    if (modal) modal.classList.add('hidden');
    renderHeaderViewIcons();
    setTimeout(() => focusActiveViewInput(), 80);
}

// Điều hướng tập trung giữa Trang Chủ và 6 View con (GIỮ NGUYÊN toàn bộ state bên trong các view con!)
function navigateToView(viewId, opts = {}) {
    const target = (viewId === 'home' || APP_VIEW_META[viewId]) ? viewId : 'home';

    // Nếu đang sử dụng view con khác (không ở Trang Chủ) mà mở Cài Đặt -> hiển thị cửa sổ popup như trước!
    if (target === 'settings' && state.currentView !== 'home' && state.currentView !== 'settings') {
        openSettingsOverlay(opts.subTab || null);
        return;
    }

    // Đóng popup Cài Đặt nếu đang mở trước khi chuyển view
    if (state.isSettingsOverlayOpen) {
        state.isSettingsOverlayOpen = false;
    }

    // Đóng các droplist/popover tạm (không xóa state của view con)
    if (typeof closeSapInlineDroplist === 'function') closeSapInlineDroplist();
    const tkPop = document.getElementById('tonkho-filter-popover');
    if (tkPop) tkPop.classList.add('hidden');
    const dhPop = document.getElementById('filter-dropdown-menu');
    if (dhPop) dhPop.classList.add('hidden');
    if (typeof closeAllNewOrderInfoDropdowns === 'function') closeAllNewOrderInfoDropdowns();

    // Lưu vị trí cuộn của view hiện tại
    if (state.currentView) {
        state.viewScrollY[state.currentView] = window.scrollY || 0;
    }

    state.currentView = target;
    state.isViewingUsers = (target === 'users');

    // Ẩn toàn bộ các workspace view (không reset DOM input hay state!)
    const hideIds = [
        'view-home',
        'loading-state',
        'container-ton-kho',
        'container-don-hang',
        'view-order-detail',
        'view-users',
        'modal-new-order',
        'modal-quick-print',
        'modal-transfer',
        'modal-stocktake',
        'modal-printer-settings',
        'main-erp-toolbar',
        'pagination-bar',
        'empty-state',
        'tonkho-selection-bar',
        'order-selection-bar'
    ];
    hideIds.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.add('hidden');
    });

    const mainContainer = document.getElementById('app-main-container');
    const usesMainContainer = (target === 'home' || target === 'ton-kho' || target === 'don-hang' || target === 'users');
    if (mainContainer) mainContainer.classList.toggle('hidden', !usesMainContainer);

    // Khóa cuộn html + body & bỏ pb-16 trên các view toàn màn hình (dùng .app-viewport-locked hỗ trợ cả Android 9 WebView)
    const lockViewportBody = (target === 'home' || target === 'new-order' || target === 'quick-print' || target === 'transfer' || target === 'stocktake' || target === 'settings');
    document.body.classList.toggle('pb-16', !lockViewportBody);
    document.body.classList.toggle('app-viewport-locked', lockViewportBody);
    document.documentElement.classList.toggle('app-viewport-locked', lockViewportBody);
    if (lockViewportBody) {
        window.scrollTo(0, 0);
    }

    const toolbar = document.getElementById('main-erp-toolbar');
    const containerTk = document.getElementById('container-ton-kho');
    const containerDh = document.getElementById('container-don-hang');
    const detailView = document.getElementById('view-order-detail');
    const viewHome = document.getElementById('view-home');
    const viewUsers = document.getElementById('view-users');
    const viewNewOrder = document.getElementById('modal-new-order');
    const viewQuickPrint = document.getElementById('modal-quick-print');
    const viewTransfer = document.getElementById('modal-transfer');
    const viewStocktake = document.getElementById('modal-stocktake');
    const viewSettings = document.getElementById('modal-printer-settings');

    if (target === 'home') {
        if (viewHome) viewHome.classList.remove('hidden');
        updateHomeTilesUI();
    } else if (target === 'ton-kho') {
        state.activeTab = 'ton-kho';
        if (toolbar) toolbar.classList.remove('hidden');
        if (containerTk) containerTk.classList.remove('hidden');
        syncToolbarForCurrentView();
        filterData();
    } else if (target === 'don-hang') {
        state.activeTab = 'don-hang';
        if (toolbar) toolbar.classList.remove('hidden');
        if (state.isViewingOrderDetail && state.activeOrderDh) {
            if (detailView) detailView.classList.remove('hidden');
            syncToolbarForCurrentView();
            renderOrderDetailItems(state.activeOrderDh, state.currentOrderItems || []);
        } else {
            if (containerDh) containerDh.classList.remove('hidden');
            syncToolbarForCurrentView();
            filterData();
        }
    } else if (target === 'new-order') {
        if (viewNewOrder) viewNewOrder.classList.remove('hidden');
        if (typeof openNewOrderModal === 'function') {
            openNewOrderModal(opts.forceReset === true);
        }
    } else if (target === 'quick-print') {
        if (viewQuickPrint) viewQuickPrint.classList.remove('hidden');
        if (typeof openQuickPrintModal === 'function') {
            openQuickPrintModal();
        }
    } else if (target === 'transfer') {
        if (viewTransfer) viewTransfer.classList.remove('hidden');
        if (typeof openTransferView === 'function') {
            openTransferView();
        }
    } else if (target === 'stocktake') {
        if (viewStocktake) viewStocktake.classList.remove('hidden');
        if (typeof openStocktakeView === 'function') {
            openStocktakeView();
        }
    } else if (target === 'users') {
        if (viewUsers) viewUsers.classList.remove('hidden');
        if (typeof inTemUserState !== 'undefined' && inTemUserState.users.length > 0) {
            renderInTemUserList();
        } else if (typeof fetchInTemUsers === 'function') {
            fetchInTemUsers();
        }
    } else if (target === 'settings') {
        setSettingsDisplayMode(false);
        if (viewSettings) viewSettings.classList.remove('hidden');
        if (typeof window._syncSettingsUI === 'function') {
            window._syncSettingsUI(opts.subTab || null);
        }
    }

    updateShellHeaderUI();
    renderQuickViewsStrip();
    syncWorkspaceViewportHeight();
    requestAnimationFrame(syncWorkspaceViewportHeight);

    const savedY = state.viewScrollY[target] || 0;
    window.scrollTo({ top: savedY, behavior: 'auto' });

    if (target === 'ton-kho' || target === 'don-hang' || target === 'new-order') {
        setTimeout(() => focusActiveViewInput(), 80);
    }
}

// Cập nhật tiêu đề Tab Đơn Hàng & Shell Header khi mở/đóng chi tiết đơn
function updateDonHangTabLabel() {
    updateShellHeaderUI();
    renderQuickViewsStrip();
    syncWorkspaceViewportHeight();
    requestAnimationFrame(syncWorkspaceViewportHeight);
    updateHomeTilesUI();
}

// Kiểm tra đơn hàng đang xử lý (giống App chính: Mã NX trống hoặc kết thúc bằng dấu '-')
function isOrderPending(dh) {
    const maNx = String(dh?.ma_nx || '').trim();
    return !maNx || maNx.endsWith('-');
}

// Định dạng hiển thị Mã NX trên giao diện (đơn đang xử lý luôn thêm dấu '...' sau dấu '-')
function formatOrderMaNxDisplay(dh) {
    const raw = String(dh?.ma_nx || dh?.ma_don || '').trim();
    if (!raw) return 'Chưa có mã NX';
    return raw.endsWith('-') ? `${raw}...` : raw;
}

// Kiểm tra 1 đơn hàng có khớp từ khóa tìm kiếm hay không (dùng chung cho lọc danh sách & đếm phụ thuộc)
function matchesOrderSearchKeyword(item, kw) {
    if (!kw) return true;
    return matchesFullTextSearch([
        item.ma_kho,
        item.ma_don,
        item.ma_nx,
        item.yeu_cau,
        item.muc_dich,
        item.nganh,
        item.ghi_chu,
        item.thoi_gian,
        item.loai_don
    ], kw);
}

// Tính số lượng phụ thuộc lẫn nhau giữa bộ lọc Trạng thái và bộ lọc Loại đơn
function refreshOrderFilterDependentCounts() {
    const listPanel = document.getElementById('dh-list-filter-panel');
    if (!listPanel) return;

    const kw = (state.donHangSearchQuery || '').trim();
    const curStatus = state.orderStatusFilter || 'all';
    const curType = state.orderTypeFilter || 'all';
    const baseList = (state.donHangList || []).filter(item => matchesOrderSearchKeyword(item, kw));

    // Nhóm Trạng thái phụ thuộc vào Loại đơn đang chọn
    const statusPool = curType === 'all'
        ? baseList
        : baseList.filter(item => getOrderTypeMeta(item).key === curType);
    const statusCounts = {
        all: statusPool.length,
        pending: statusPool.filter(isOrderPending).length,
        done: statusPool.filter(item => !isOrderPending(item)).length
    };

    // Nhóm Loại đơn phụ thuộc vào Trạng thái đang chọn
    const typePool = curStatus === 'all'
        ? baseList
        : baseList.filter(item => curStatus === 'pending' ? isOrderPending(item) : !isOrderPending(item));
    const typeCounts = { all: typePool.length, xuat: 0, nhap: 0, 'nhap-tra': 0 };
    typePool.forEach(item => {
        const k = getOrderTypeMeta(item).key;
        if (typeCounts[k] !== undefined) typeCounts[k]++;
    });

    listPanel.querySelectorAll('.dh-status-opt-btn').forEach(btn => {
        const key = btn.dataset.orderStatus || 'all';
        const cnt = statusCounts[key] ?? 0;
        const isSelected = key === curStatus;
        const cntEl = btn.querySelector('.dh-opt-count');
        if (cntEl) cntEl.textContent = `(${cnt})`;
        btn.className = isSelected
            ? 'dh-status-opt-btn px-1 py-1 text-center text-[10.5px] font-bold rounded-[2px] border border-[#0a6ed1] bg-[#0a6ed1] text-white transition-colors leading-tight'
            : `dh-status-opt-btn px-1 py-1 text-center text-[10.5px] font-semibold rounded-[2px] border border-[#bfc7ce] bg-white text-[#1d2d3e] hover:bg-[#eaf3fc] transition-colors leading-tight${cnt === 0 ? ' opacity-45' : ''}`;
        if (cntEl) cntEl.className = isSelected ? 'dh-opt-count block text-[9px] font-mono opacity-90' : 'dh-opt-count block text-[9px] font-mono text-[#556b82]';
    });

    const typeColorMap = {
        all: 'text-[#1d2d3e]',
        xuat: 'text-[#c2410c]',
        nhap: 'text-[#107e3e]',
        'nhap-tra': 'text-[#7c3aed]'
    };
    listPanel.querySelectorAll('.dh-type-opt-btn').forEach(btn => {
        const key = btn.dataset.orderType || 'all';
        const cnt = typeCounts[key] ?? 0;
        const isSelected = key === curType;
        const cntEl = btn.querySelector('.dh-opt-count');
        if (cntEl) cntEl.textContent = `(${cnt})`;
        btn.className = isSelected
            ? 'dh-type-opt-btn px-1.5 py-1 text-left text-[10.5px] font-bold rounded-[2px] border border-[#0a6ed1] bg-[#0a6ed1] text-white flex items-center justify-between gap-1 transition-colors'
            : `dh-type-opt-btn px-1.5 py-1 text-left text-[10.5px] font-semibold rounded-[2px] border border-[#bfc7ce] bg-white ${typeColorMap[key] || 'text-[#1d2d3e]'} hover:bg-[#eaf3fc] flex items-center justify-between gap-1 transition-colors${cnt === 0 ? ' opacity-45' : ''}`;
        if (cntEl) cntEl.className = isSelected ? 'dh-opt-count text-[9.5px] font-mono opacity-90' : 'dh-opt-count text-[9.5px] font-mono text-[#556b82]';
    });
}

// Kiểm tra Đơn Hàng / Chi Tiết Đơn có đang lọc trạng thái, loại đơn hoặc đang gõ tìm kiếm hay không
function isOrderFilterOrSearchActive() {
    if (state.activeTab === 'don-hang' && state.isViewingOrderDetail) {
        return Boolean((state.detailStatusFilter && state.detailStatusFilter !== 'all') || (state.detailSearchQuery || '').trim());
    }
    return Boolean(
        (state.orderStatusFilter && state.orderStatusFilter !== 'all') ||
        (state.orderTypeFilter && state.orderTypeFilter !== 'all') ||
        (state.donHangSearchQuery || '').trim()
    );
}

// Xóa toàn bộ lọc trạng thái, loại đơn & từ khóa tìm kiếm của Đơn Hàng / Chi Tiết Đơn trong 1 chạm
function clearOrderFiltersAndSearch(showMsg = true) {
    const searchInput = document.getElementById('input-search');
    const clearBtn = document.getElementById('btn-clear-search');
    const menu = document.getElementById('filter-dropdown-menu');

    if (state.activeTab === 'don-hang' && state.isViewingOrderDetail) {
        state.detailStatusFilter = 'all';
        state.detailSearchQuery = '';
    } else {
        state.orderStatusFilter = 'all';
        state.orderTypeFilter = 'all';
        state.donHangSearchQuery = '';
        state.donHangPage = 1;
    }

    if (searchInput) searchInput.value = '';
    if (clearBtn) clearBtn.classList.add('hidden');
    if (menu) menu.classList.add('hidden');

    setFilterDropdownUI('all');
    filterData();
    if (showMsg) showToast('Đã xóa lọc');
}

// Đồng bộ hiển thị bộ lọc (Danh sách Đơn Hàng: Trạng thái + Loại đơn phụ thuộc | Chi Tiết Đơn: Đã in / Chưa in) & dấu gạch chéo đỏ
function setFilterDropdownUI(status = null) {
    const btn = document.getElementById('btn-filter-dropdown');
    const menu = document.getElementById('filter-dropdown-menu');
    const listPanel = document.getElementById('dh-list-filter-panel');
    const detailPanel = document.getElementById('dh-detail-filter-panel');
    const slash = document.getElementById('dh-filter-slash');
    const slashBg = document.getElementById('dh-filter-slash-bg');
    const options = document.querySelectorAll('.filter-opt-btn');

    const isDetail = state.activeTab === 'don-hang' && state.isViewingOrderDetail;
    if (listPanel) listPanel.classList.toggle('hidden', isDetail);
    if (detailPanel) detailPanel.classList.toggle('hidden', !isDetail);
    if (menu) {
        menu.classList.toggle('w-56', !isDetail);
        menu.classList.toggle('w-28', isDetail);
    }

    if (isDetail) {
        const labelMap = { all: 'Tất cả', printed: 'Đã in', unprinted: 'Chưa in' };
        const effectiveStatus = status || state.detailStatusFilter || 'all';
        const hasSearch = Boolean((state.detailSearchQuery || '').trim());
        const isActive = (effectiveStatus && effectiveStatus !== 'all') || hasSearch;

        if (btn) {
            btn.className = isActive
                ? 'bg-[#fef2f2] hover:bg-[#fee2e2] border border-[#dc2626] text-[#354a5f] rounded-[2px] w-8 h-8 flex items-center justify-center p-0 select-none'
                : 'erp-btn w-8 h-8 flex items-center justify-center p-0 select-none text-[#354a5f]';
            btn.title = isActive
                ? `Đang lọc (${labelMap[effectiveStatus] || 'Tìm kiếm'}) — Ấn để xóa lọc`
                : `Lọc trạng thái in: ${labelMap[effectiveStatus] || 'Tất cả'}`;
        }
        if (slash) slash.classList.toggle('hidden', !isActive);
        if (slashBg) slashBg.classList.toggle('hidden', !isActive);

        options.forEach(o => {
            const isSelected = o.dataset.status === effectiveStatus;
            const checkIcon = o.querySelector('.opt-check');
            if (checkIcon) checkIcon.classList.toggle('hidden', !isSelected);
            o.classList.toggle('text-[#0a6ed1]', isSelected);
            o.classList.toggle('bg-[#eaf3fc]', isSelected);
            o.classList.toggle('font-semibold', isSelected);
        });
    } else {
        const statusLabels = { all: 'Tất cả', pending: 'Đang xử lý', done: 'Đã xử lý' };
        const typeLabels = { all: 'Tất cả', xuat: 'Xuất', nhap: 'Nhập', 'nhap-tra': 'Return' };
        const curStatus = state.orderStatusFilter || 'all';
        const curType = state.orderTypeFilter || 'all';
        const hasSearch = Boolean((state.donHangSearchQuery || '').trim());
        const activeParts = [];
        if (curStatus !== 'all') activeParts.push(statusLabels[curStatus] || curStatus);
        if (curType !== 'all') activeParts.push(typeLabels[curType] || curType);
        const isActive = activeParts.length > 0 || hasSearch;

        if (btn) {
            btn.className = isActive
                ? 'bg-[#fef2f2] hover:bg-[#fee2e2] border border-[#dc2626] text-[#354a5f] rounded-[2px] w-8 h-8 flex items-center justify-center p-0 select-none'
                : 'erp-btn w-8 h-8 flex items-center justify-center p-0 select-none text-[#354a5f]';
            btn.title = isActive
                ? `Đang lọc (${activeParts.length > 0 ? activeParts.join(' · ') : 'Tìm kiếm'}) — Ấn để xóa lọc`
                : 'Lọc Trạng thái & Loại đơn';
        }
        if (slash) slash.classList.toggle('hidden', !isActive);
        if (slashBg) slashBg.classList.toggle('hidden', !isActive);
        refreshOrderFilterDependentCounts();
    }
}

// Cập nhật nút Chọn / Hủy dạng chỉ Icon (đồng nhất trên Tồn Kho, Đơn Hàng & Chi Tiết Đơn)
function renderSelectModeButtonUI(isActive, count = 0) {
    const selectModeBtn = document.getElementById('btn-toggle-select-mode');
    const iconOn = document.getElementById('icon-select-mode-on');
    const iconCancel = document.getElementById('icon-select-mode-cancel');
    const badge = document.getElementById('badge-select-mode-count');

    if (selectModeBtn) {
        selectModeBtn.className = isActive
            ? 'bg-[#fef2f2] hover:bg-[#fee2e2] border border-[#dc2626] text-[#dc2626] rounded-[2px] relative shrink-0 w-8 h-8 flex items-center justify-center p-0 select-none'
            : 'erp-btn relative shrink-0 w-8 h-8 flex items-center justify-center p-0 select-none text-[#354a5f]';
        selectModeBtn.title = isActive ? (count > 0 ? `Hủy chọn (${count})` : 'Hủy chọn') : 'Chọn nhiều dòng';
    }
    if (iconOn) iconOn.classList.toggle('hidden', Boolean(isActive));
    if (iconCancel) iconCancel.classList.toggle('hidden', !isActive);
    if (badge) {
        if (isActive && count > 0) {
            badge.textContent = String(count);
            badge.classList.remove('hidden');
        } else {
            badge.classList.add('hidden');
        }
    }
}

// Cập nhật nút Chọn trên thanh công cụ khi đang trong view Chi Tiết Đơn Hàng
function updateDetailSelectionUI() {
    if (state.activeTab !== 'don-hang' || !state.isViewingOrderDetail) return;
    const selectAllWrap = document.getElementById('order-select-all-wrap');

    const count = state.selectedDetailItemIds ? state.selectedDetailItemIds.size : 0;
    renderSelectModeButtonUI(Boolean(state.isSelectionModeDetail), count);
    if (state.isSelectionModeDetail) {
        if (selectAllWrap) selectAllWrap.classList.remove('hidden');
    } else {
        if (selectAllWrap) selectAllWrap.classList.add('hidden');
    }
}

// Chuẩn hóa chuỗi tìm kiếm (bỏ dấu tiếng Việt + chữ thường)
function normalizeSearchText(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .toLowerCase()
        .replace(/đ/g, 'd')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
}

// Tìm kiếm toàn diện trên tất cả trường (hỗ trợ nhiều từ khóa cách nhau bởi dấu cách, có hoặc không dấu)
function matchesFullTextSearch(fields, rawQuery) {
    const q = (rawQuery || '').trim();
    if (!q) return true;
    const rawCombined = fields.map(f => (f === null || f === undefined ? '' : String(f).toLowerCase())).join(' ');
    const normCombined = normalizeSearchText(rawCombined);
    const tokens = q.split(/\s+/).filter(Boolean);
    return tokens.every(tok => {
        const lowerTok = tok.toLowerCase();
        const normTok = normalizeSearchText(lowerTok);
        return rawCombined.includes(lowerTok) || (normTok && normCombined.includes(normTok));
    });
}

function escapeHtmlAttr(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// Kiểm tra view Tồn Kho có đang lọc hoặc đang có từ khóa tìm kiếm hay không
function isTonKhoFilterOrSearchActive() {
    const f = state.tonKhoFilters || {};
    return Boolean(f.nganh || f.phu_trach || f.tinh_trang || (state.tonKhoSearchQuery || '').trim());
}

// Đồng bộ trạng thái gạch chéo đỏ / bình thường cho nút Lọc Tồn Kho (chỉ icon) & các nhãn droplist bên trong
function updateTonKhoFilterButtonUI() {
    const btn = document.getElementById('btn-tonkho-filter');
    const slash = document.getElementById('tk-filter-slash');
    const slashBg = document.getElementById('tk-filter-slash-bg');
    const f = state.tonKhoFilters || {};
    const activeFilterCount = [f.nganh, f.phu_trach, f.tinh_trang].filter(Boolean).length;
    const isActive = activeFilterCount > 0 || Boolean((state.tonKhoSearchQuery || '').trim());

    if (btn) {
        if (isActive) {
            btn.className = "bg-[#fef2f2] hover:bg-[#fee2e2] border border-[#dc2626] text-[#354a5f] rounded-[2px] w-8 h-8 flex items-center justify-center p-0 select-none";
            btn.title = activeFilterCount > 0 ? `Đang lọc (${activeFilterCount}) — Ấn để xóa lọc` : "Đang tìm kiếm — Ấn để xóa lọc";
        } else {
            btn.className = "erp-btn w-8 h-8 flex items-center justify-center p-0 select-none text-[#354a5f]";
            btn.title = "Lọc tồn kho";
        }
    }
    if (slash) slash.classList.toggle('hidden', !isActive);
    if (slashBg) slashBg.classList.toggle('hidden', !isActive);

    const syncLabel = (id, val) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.textContent = val || 'Tất cả';
        el.className = val ? 'truncate font-bold text-[#0854a0]' : 'truncate text-[#1d2d3e]';
    };
    syncLabel('lbl-tk-filter-nganh', f.nganh);
    syncLabel('lbl-tk-filter-phutrach', f.phu_trach);
    syncLabel('lbl-tk-filter-tinhtrang', f.tinh_trang);
}

// Xóa toàn bộ lọc & từ khóa tìm kiếm của Tồn Kho trong 1 chạm
function clearTonKhoFiltersAndSearch(showMsg = true) {
    state.tonKhoFilters = { nganh: '', phu_trach: '', tinh_trang: '' };
    state.tonKhoSearchQuery = '';
    state.tonKhoPage = 1;

    const searchInput = document.getElementById('input-search');
    const clearBtn = document.getElementById('btn-clear-search');
    const popover = document.getElementById('tonkho-filter-popover');
    if (state.activeTab === 'ton-kho' && searchInput) searchInput.value = '';
    if (state.activeTab === 'ton-kho' && clearBtn) clearBtn.classList.add('hidden');
    if (popover) popover.classList.add('hidden');
    closeAllTonKhoFilterSubmenus();

    updateTonKhoFilterButtonUI();
    filterData();
    if (showMsg) showToast('Đã xóa lọc');
}

function closeAllTonKhoFilterSubmenus() {
    ['menu-tk-filter-nganh', 'menu-tk-filter-phutrach', 'menu-tk-filter-tinhtrang'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.add('hidden');
    });
}

// Đồng bộ toàn bộ thanh công cụ trên đầu (Tìm kiếm, Bộ lọc, Chọn) theo view hiện tại
function syncToolbarForCurrentView() {
    const searchInput = document.getElementById('input-search');
    const clearBtn = document.getElementById('btn-clear-search');
    const filterStatusEl = document.getElementById('filter-order-status');
    const filterTonKhoWrap = document.getElementById('filter-tonkho-wrap');
    const addTonKhoBtn = document.getElementById('btn-open-add-tonkho');
    const tonKhoPopover = document.getElementById('tonkho-filter-popover');
    const selectModeBtn = document.getElementById('btn-toggle-select-mode');

    if (selectModeBtn) selectModeBtn.classList.remove('hidden');

    if (state.activeTab === 'ton-kho') {
        if (filterStatusEl) filterStatusEl.classList.add('hidden');
        if (filterTonKhoWrap) filterTonKhoWrap.classList.remove('hidden');
        if (addTonKhoBtn) addTonKhoBtn.classList.remove('hidden');
        if (searchInput) {
            searchInput.value = state.tonKhoSearchQuery || '';
            searchInput.placeholder = 'Tìm kiếm';
        }
        if (clearBtn) clearBtn.classList.toggle('hidden', !(state.tonKhoSearchQuery || '').trim());
        updateTonKhoFilterButtonUI();
        updateTonKhoSelectionUI();
    } else if (state.isViewingOrderDetail) {
        if (filterTonKhoWrap) filterTonKhoWrap.classList.add('hidden');
        if (addTonKhoBtn) addTonKhoBtn.classList.add('hidden');
        if (tonKhoPopover) tonKhoPopover.classList.add('hidden');
        if (filterStatusEl) filterStatusEl.classList.remove('hidden');
        setFilterDropdownUI(state.detailStatusFilter || 'all');
        if (searchInput) {
            searchInput.value = state.detailSearchQuery || '';
            searchInput.placeholder = 'Tìm kiếm';
        }
        if (clearBtn) clearBtn.classList.toggle('hidden', !(state.detailSearchQuery || '').trim());
        updateDetailSelectionUI();
    } else {
        if (filterTonKhoWrap) filterTonKhoWrap.classList.add('hidden');
        if (addTonKhoBtn) addTonKhoBtn.classList.add('hidden');
        if (tonKhoPopover) tonKhoPopover.classList.add('hidden');
        if (filterStatusEl) filterStatusEl.classList.remove('hidden');
        setFilterDropdownUI(state.orderStatusFilter || 'all');
        if (searchInput) {
            searchInput.value = state.donHangSearchQuery || '';
            searchInput.placeholder = 'Tìm kiếm';
        }
        if (clearBtn) clearBtn.classList.toggle('hidden', !(state.donHangSearchQuery || '').trim());
        updateOrderSelectionBar();
    }
}

// Cập nhật giao diện nút chế độ +1 / +Box (quy cách) / Đủ / -1 trong chi tiết đơn hàng
function updateOrderScanModeUI() {
    const btn = document.getElementById('btn-order-scan-mode-toggle');
    if (btn) {
        const mode = state.settings.scanCountMode || 'full';
        if (mode === 'single') {
            btn.innerHTML = `<span class="font-mono">+1</span>`;
            btn.title = 'Chế độ: +1 (chạm để đổi +Hộp)';
            btn.className = 'erp-btn shrink-0 h-7 min-w-[34px] px-1.5 text-[11px] font-bold text-[#0854a0] border-[#8cb9e5] bg-[#eaf3fc] flex items-center justify-center gap-0.5';
        } else if (mode === 'box') {
            btn.innerHTML = `<span class="font-mono">+</span><svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/></svg>`;
            btn.title = 'Chế độ: +Hộp (theo quy cách, không có QC cộng +1 — chạm để đổi Đủ)';
            btn.className = 'erp-btn shrink-0 h-7 min-w-[34px] px-1.5 text-[11px] font-bold text-[#9e5600] border-[#e6b373] bg-[#fff7ed] flex items-center justify-center gap-0.5';
        } else if (mode === 'minus1') {
            btn.innerHTML = `<span class="font-mono">-1</span>`;
            btn.title = 'Chế độ: Trừ -1 (chạm để đổi +1)';
            btn.className = 'erp-btn shrink-0 h-7 min-w-[34px] px-1.5 text-[11px] font-bold text-[#bb0000] border-[#e8a8a8] bg-[#fdecec] flex items-center justify-center gap-0.5';
        } else {
            btn.innerHTML = `<span>Đủ</span>`;
            btn.title = 'Chế độ: Quét đủ (chạm để đổi -1)';
            btn.className = 'erp-btn shrink-0 h-7 min-w-[34px] px-1.5 text-[11px] font-bold text-[#107e3e] border-[#9fd4b5] bg-[#f1faf4] flex items-center justify-center gap-0.5';
        }
    }
    const scanInput = document.getElementById('input-order-scan');
    if (scanInput) {
        scanInput.placeholder = '';
    }
}

// Kiểm tra xem có modal hoặc popover bộ lọc nào đang mở không
function hasAnyBlockingOverlayOpen() {
    const bootLoader = document.getElementById('app-boot-loader');
    if (bootLoader && !bootLoader.classList.contains('hidden')) return true;
    if (state.isSettingsOverlayOpen) return true;
    const modals = [
        'modal-print-bottom-sheet',
        'modal-shipping-preview',
        'msg-export-modal',
        'modal-download-app',
        'modal-camera-scanner',
        'modal-image-lightbox',
        'modal-edit-tonkho',
        'modal-add-tonkho',
        'modal-sap-user-action',
        'modal-update-changelog'
    ];
    if (document.getElementById('sap-inline-droplist')) return true;
    for (const mId of modals) {
        const m = document.getElementById(mId);
        if (m && !m.classList.contains('hidden')) return true;
    }
    const tkPop = document.getElementById('tonkho-filter-popover');
    if (tkPop && !tkPop.classList.contains('hidden')) return true;
    const dhPop = document.getElementById('filter-dropdown-menu');
    if (dhPop && !dhPop.classList.contains('hidden')) return true;
    return false;
}

// APK >= 1.2.0 có cầu nối ẩn bàn phím native (giữ nguyên kênh nhập để Seuic Focus vẫn đổ mã vào ô)
function hasNativeKeyboardHider() {
    try {
        return Boolean(window.AndroidPrinter && typeof window.AndroidPrinter.hideKeyboard === 'function');
    } catch (_) {
        return false;
    }
}

// Trả về inputmode cho ô quét:
// - Nếu đã nhận sóng Broadcast native (hoặc bản Web thuần bật Ẩn phím ảo): trả 'none' để tuyệt đối không nháy phím ảo
// - Nếu chạy APK có hideKeyboard() và đang dùng Focus mode: giữ 'text' để Android 9 không ngắt InputConnection, đồng thời gọi hideKeyboard() native
function getScannerInputMode(forceKeyboard = false) {
    if (!forceKeyboard && state.settings && state.settings.scanDeviceMode === 'scanner' && state.settings.hideSoftKeyboard) {
        if (window._receivedNativeBroadcast || !hasNativeKeyboardHider()) {
            return 'none';
        }
    }
    return 'text';
}

let _userKeyboardTapAt = 0;

function nativeHideKeyboardSoon() {
    if (!hasNativeKeyboardHider()) return;
    if (!state.settings || state.settings.scanDeviceMode !== 'scanner' || !state.settings.hideSoftKeyboard) return;
    [0, 40, 120, 260, 450].forEach(delay => {
        setTimeout(() => {
            // Người dùng vừa chủ động chạm vào ô để gõ -> không ẩn
            if (Date.now() - _userKeyboardTapAt < 900) return;
            try { window.AndroidPrinter.hideKeyboard(); } catch (_) { }
        }, delay);
    });
}

// Tự ẩn bàn phím ảo mỗi khi app tự đưa con trỏ vào ô (chế độ Máy quét + Ẩn phím ảo = Mở)
if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('pointerdown', (e) => {
        const t = e.target;
        if (t && t.matches && t.matches('input, textarea')) {
            _userKeyboardTapAt = Date.now();
        }
    }, true);
    document.addEventListener('focusin', (e) => {
        const t = e.target;
        if (!t || !t.matches) return;
        if (!t.matches('input:not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="date"]), textarea')) return;
        if (!state.settings || state.settings.scanDeviceMode !== 'scanner' || !state.settings.hideSoftKeyboard) return;
        if (Date.now() - _userKeyboardTapAt < 900) return;
        nativeHideKeyboardSoon();
    }, true);
}

// Đưa con trỏ nháy về đúng ô mặc định của màn hình hiện tại:
// - Tồn Kho / Danh sách Đơn Hàng: ô Tìm kiếm (#input-search)
// - Chi tiết Đơn Hàng: ô Quét mã (#input-order-scan)
// - Tạo Đơn Mới (tab Danh Sách VT): ô Quét mã (#input-new-order-scan)
function focusActiveViewInput(forceKeyboard = false) {
    if (hasAnyBlockingOverlayOpen()) return;

    // 1. Tạo Đơn Mới ở tab Danh Sách VT -> giữ con trỏ ở ô quét mã thêm đơn
    if (state.currentView === 'new-order') {
        const panelItems = document.getElementById('panel-new-order-items');
        if (panelItems && !panelItems.classList.contains('hidden') && typeof focusNewOrderScanInput === 'function') {
            focusNewOrderScanInput(forceKeyboard);
        }
        return;
    }

    if (state.currentView === 'transfer') {
        if (typeof focusTransferActiveInput === 'function') {
            focusTransferActiveInput(forceKeyboard);
        }
        return;
    }

    if (state.currentView === 'stocktake') {
        if (typeof focusStocktakeActiveInput === 'function') {
            focusStocktakeActiveInput(forceKeyboard);
        }
        return;
    }

    // 2. Trang Chủ / Nhân Sự / Cài Đặt / In Nhanh -> không cướp focus sang thanh tìm kiếm chính
    if (state.currentView !== 'ton-kho' && state.currentView !== 'don-hang') {
        return;
    }

    // 3. Chi Tiết Đơn Hàng -> focus ô quét mã trong đơn hàng
    if (state.currentView === 'don-hang' && state.isViewingOrderDetail) {
        focusOrderScanInput(forceKeyboard);
        return;
    }

    // 4. Tồn Kho hoặc Danh Sách Đơn Hàng -> con trỏ luôn nằm trên thanh tìm kiếm
    const searchInput = document.getElementById('input-search');
    if (!searchInput) return;

    const activeEl = document.activeElement;
    if (activeEl && activeEl !== searchInput && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT')) {
        return;
    }

    searchInput.setAttribute('inputmode', getScannerInputMode(forceKeyboard));

    try {
        searchInput.focus({ preventScroll: true });
    } catch (e) {
        searchInput.focus();
    }
    moveCaretToEnd(searchInput);
    if (typeof window._armSearchInputReplace === 'function' && searchInput.value.trim()) {
        window._armSearchInputReplace(searchInput.value);
    }
    if (!forceKeyboard) nativeHideKeyboardSoon();
}

// Giữ con trỏ luôn nằm tại ô nhập quét mã trong Chi Tiết Đơn Hàng (hoặc trả về ô tìm kiếm khi ở màn hình chính)
function focusOrderScanInput(forceKeyboard = false) {
    if (state.currentView !== 'don-hang' || !state.isViewingOrderDetail) {
        focusActiveViewInput(forceKeyboard);
        return;
    }
    const scanInput = document.getElementById('input-order-scan');
    const detailView = document.getElementById('view-order-detail');
    if (!scanInput || !detailView || detailView.classList.contains('hidden')) return;

    if (hasAnyBlockingOverlayOpen()) return;

    // Không cướp focus nếu đang gõ trong ô tìm kiếm hoặc form sửa thông tin đơn hàng
    const activeEl = document.activeElement;
    if (activeEl && activeEl !== scanInput && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT')) {
        return;
    }

    // Chỉ đặt inputmode='none' khi bật "Ẩn phím ảo" (tránh Android 9 WebView chặn chế độ Focus của máy Seuic)
    scanInput.setAttribute('inputmode', getScannerInputMode(forceKeyboard));

    try {
        scanInput.focus({ preventScroll: true });
    } catch (e) {
        scanInput.focus();
    }
    moveCaretToEnd(scanInput);
    if (!forceKeyboard) nativeHideKeyboardSoon();
}

// Khởi tạo các sự kiện UI
function initUI() {
    window.switchToTonKhoTab = function () {
        navigateToView('ton-kho');
    };

    window.switchToDonHangTab = function () {
        navigateToView('don-hang');
    };

    // Nút Menu (☰) góc trái về Trang Chủ — giữ nguyên mọi tác vụ bên trong view con
    const homeMenuBtn = document.getElementById('btn-home-menu');
    if (homeMenuBtn) {
        homeMenuBtn.addEventListener('click', () => {
            navigateToView('home');
        });
    }

    // Click vào trạng thái máy in góc phải Header -> mở ngay tab Cài Đặt Máy In (cửa sổ popup nếu đang ở view con)
    const headerPrinterBtn = document.getElementById('btn-header-printer-status');
    if (headerPrinterBtn) {
        headerPrinterBtn.addEventListener('click', () => {
            if (state.currentView === 'settings') {
                if (typeof window._syncSettingsUI === 'function') window._syncSettingsUI('printer');
            } else {
                navigateToView('settings', { subTab: 'printer' });
            }
        });
    }

    // Click các ô chức năng trên Trang Chủ
    document.querySelectorAll('.home-tile[data-home-view]').forEach(tile => {
        tile.addEventListener('click', () => {
            const viewId = tile.dataset.homeView;
            if (viewId) navigateToView(viewId);
        });
    });

    // Nút sắp xếp theo Tray trong Chi Tiết Đơn Hàng (Mặc định -> Tăng dần -> Giảm dần -> Mặc định)
    const sortTrayBtn = document.getElementById('btn-order-sort-tray');
    if (sortTrayBtn) {
        sortTrayBtn.addEventListener('click', () => {
            if (state.detailTraySort === 'default') state.detailTraySort = 'asc';
            else if (state.detailTraySort === 'asc') state.detailTraySort = 'desc';
            else state.detailTraySort = 'default';
            updateOrderTraySortButtonUI();
            if (state.activeOrderDh && state.currentOrderItems) {
                renderOrderDetailItems(state.activeOrderDh, state.currentOrderItems);
            }
        });
    }

    // Nút bật/tắt tự động in tem khi quét đủ SL trong Chi Tiết Đơn Hàng
    const autoPrintBtn = document.getElementById('btn-order-auto-print');
    if (autoPrintBtn) {
        autoPrintBtn.addEventListener('click', () => {
            const cur = !(state.settings && state.settings.orderAutoPrint === false);
            const next = !cur;
            state.settings.orderAutoPrint = next;
            localStorage.setItem('app_order_auto_print', next ? 'true' : 'false');
            updateOrderAutoPrintButtonUI();
            showToast(next ? 'Đủ hàng: Tự động in tem' : 'Đủ hàng: Chỉ xác nhận (không in)');
            setTimeout(() => focusOrderScanInput(), 40);
        });
    }

    // Nút đẩy mã đã xong (trên SL=0) & mã SL=0 xuống cuối danh sách
    const smartSortBtn = document.getElementById('btn-order-smart-sort');
    if (smartSortBtn) {
        smartSortBtn.addEventListener('click', () => {
            state.detailSmartSort = !state.detailSmartSort;
            updateOrderSmartSortButtonUI(false);
            if (state.activeOrderDh && state.currentOrderItems) {
                renderOrderDetailItems(state.activeOrderDh, state.currentOrderItems);
            }
            showToast(state.detailSmartSort ? 'Đẩy mã đã xong & SL=0 xuống cuối' : 'Hiển thị theo thứ tự mặc định');
            setTimeout(() => focusOrderScanInput(), 40);
        });
    }

    // Nút chuyển chế độ số lượng tem in (Box -> 1 -> SL) cho cả 3 loại đơn (áp dụng cho cả in từng tem và in đồng loạt)
    const inboundBoxPrintBtn = document.getElementById('btn-order-print-by-box');
    if (inboundBoxPrintBtn) {
        inboundBoxPrintBtn.addEventListener('click', () => {
            const dh = state.activeOrderDh;
            const cur = getEffectiveOrderPrintQtyMode(dh);
            const next = cur === 'box' ? 'one' : (cur === 'one' ? 'sl' : 'box');
            state.orderPrintQtyMode = next;
            state.orderPrintQtyUserChanged = true;
            if (dh && state.currentOrderItems) {
                renderOrderDetailItems(dh, state.currentOrderItems);
            } else {
                updateOrderInboundBoxPrintButtonUI(dh);
            }
            const toastText = next === 'box'
                ? 'Chế độ in: Box (theo số hộp SL ÷ EA)'
                : (next === 'sl' ? 'Chế độ in: SL (in theo đúng số lượng)' : 'Chế độ in: 1 (mỗi mã 1 tem)');
            showToast(toastText);
            setTimeout(() => focusOrderScanInput(), 40);
        });
    }

    // Nút gộp chủ động các dòng trùng Mã VT + LOT + Date trong Chi Tiết Đơn Hàng (in lấy số liệu sau gộp)
    const mergeDupsBtn = document.getElementById('btn-order-merge-dups');
    if (mergeDupsBtn) {
        mergeDupsBtn.addEventListener('click', () => {
            const dh = state.activeOrderDh;
            state.detailMergeDuplicates = !state.detailMergeDuplicates;
            if (dh && dh.ma_kho) {
                if (!state.orderDetailMergeMap) state.orderDetailMergeMap = {};
                state.orderDetailMergeMap[dh.ma_kho] = state.detailMergeDuplicates;
            }
            state.selectedDetailItemIds = null;
            if (dh && state.currentOrderItems) {
                renderOrderDetailItems(dh, state.currentOrderItems);
            } else {
                if (typeof updateOrderMergeDupsButtonUI === 'function') updateOrderMergeDupsButtonUI([]);
            }
            showToast(state.detailMergeDuplicates
                ? 'Đã gộp mã trùng LOT & Date (in lấy số liệu sau gộp)'
                : 'Đã bỏ gộp — hiển thị từng dòng gốc');
            setTimeout(() => focusOrderScanInput(), 40);
        });
    }
    updateOrderAutoPrintButtonUI();

    // Cập nhật chiều cao header & viewport thật khi xoay/co giãn màn hình, mở bàn phím hoặc bật/tắt thanh công cụ
    window.addEventListener('resize', syncWorkspaceViewportHeight);
    window.addEventListener('orientationchange', () => setTimeout(syncWorkspaceViewportHeight, 120));
    window.addEventListener('load', syncWorkspaceViewportHeight);
    if (window.visualViewport && typeof window.visualViewport.addEventListener === 'function') {
        window.visualViewport.addEventListener('resize', syncWorkspaceViewportHeight);
    }
    if (typeof ResizeObserver !== 'undefined') {
        const topHeaderEl = document.getElementById('app-top-header');
        if (topHeaderEl) {
            new ResizeObserver(() => syncWorkspaceViewportHeight()).observe(topHeaderEl);
        }
    }

    // Click Thanh 2 View Nhanh
    ['quick-tab-1', 'quick-tab-2'].forEach(id => {
        const btn = document.getElementById(id);
        if (btn) {
            btn.addEventListener('click', () => {
                const target = btn.dataset.targetView;
                if (target) navigateToView(target);
            });
        }
    });

    // Search bar (Áp dụng riêng cho Tồn Kho, Danh sách Đơn Hàng, và Chi Tiết Đơn Hàng)
    const searchInput = document.getElementById('input-search');
    const clearBtn = document.getElementById('btn-clear-search');
    let searchReplaceOnNextScan = false;
    let searchSnapshotVal = '';
    let lastSearchVal = '';

    const clearSearchReplaceGuard = () => {
        searchReplaceOnNextScan = false;
        searchSnapshotVal = '';
    };
    window._armSearchInputReplace = (val) => {
        const s = String(val || '');
        searchSnapshotVal = s;
        searchReplaceOnNextScan = Boolean(s.trim());
        lastSearchVal = s;
    };

    searchInput.addEventListener('pointerdown', () => {
        searchInput.setAttribute('inputmode', 'text');
        clearSearchReplaceGuard();
    });
    searchInput.addEventListener('paste', (e) => {
        const pasted = (e.clipboardData && e.clipboardData.getData('text')) || '';
        if (searchReplaceOnNextScan && pasted.trim()) {
            e.preventDefault();
            clearSearchReplaceGuard();
            searchInput.value = pasted.trim();
            lastSearchVal = searchInput.value;
            moveCaretToEnd(searchInput);
            searchInput.dispatchEvent(new Event('input'));
        }
    });
    searchInput.addEventListener('input', () => {
        const prevLen = lastSearchVal.length;
        let curVal = searchInput.value || '';
        // Xử lý máy quét Seuic (Focus commitText / Direct-Fill) chèn mã B nối tiếp mã A khi đã tìm xong mã A
        if (searchReplaceOnNextScan && searchSnapshotVal) {
            const oldVal = searchSnapshotVal;
            clearSearchReplaceGuard();
            if (curVal.length > oldVal.length) {
                if (curVal.startsWith(oldVal)) {
                    curVal = curVal.slice(oldVal.length).trim();
                    searchInput.value = curVal;
                    moveCaretToEnd(searchInput);
                } else if (curVal.endsWith(oldVal)) {
                    curVal = curVal.slice(0, curVal.length - oldVal.length).trim();
                    searchInput.value = curVal;
                    moveCaretToEnd(searchInput);
                }
            }
        } else if (lastSearchVal && (curVal.length - lastSearchVal.length) >= 6) {
            // Dự phòng quét mã B liên tiếp không có Enter ở giữa
            let added = '';
            if (curVal.startsWith(lastSearchVal)) added = curVal.slice(lastSearchVal.length).trim();
            else if (curVal.endsWith(lastSearchVal)) added = curVal.slice(0, curVal.length - lastSearchVal.length).trim();
            if (added) {
                const addedNorm = added.toUpperCase().replace(/\s+/g, '');
                const isKnownQr = Boolean(resolveScannedMaVtFromTonKhoQuery(added))
                    || (state.tonKhoList || []).some(t => String(t.ma_vach || '').trim().toUpperCase().replace(/\s+/g, '') === addedNorm);
                if (isKnownQr) {
                    curVal = added;
                    searchInput.value = curVal;
                    moveCaretToEnd(searchInput);
                }
            }
        }
        if ((searchInput.value || '').length > prevLen && searchInput.selectionStart === 0 && searchInput.selectionEnd === 0) {
            moveCaretToEnd(searchInput);
        }
        lastSearchVal = searchInput.value || '';
        const val = lastSearchVal;
        clearBtn.classList.toggle('hidden', !val.trim());
        if (state.activeTab === 'ton-kho') {
            state.tonKhoSearchQuery = val;
            state.tonKhoPage = 1;
            updateTonKhoFilterButtonUI();
        } else if (state.isViewingOrderDetail) {
            state.detailSearchQuery = val;
            setFilterDropdownUI();
        } else {
            state.donHangSearchQuery = val;
            state.donHangPage = 1;
            setFilterDropdownUI();
        }
        filterData();
    });
    searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            const rawVal = (searchInput.value || '').trim();
            if (searchInput.value !== rawVal) searchInput.value = rawVal;
            if (state.activeTab === 'ton-kho') {
                state.tonKhoSearchQuery = rawVal;
                state.tonKhoPage = 1;
                clearBtn.classList.toggle('hidden', !rawVal);
                updateTonKhoFilterButtonUI();
                filterData();
                const resolvedMaVt = resolveScannedMaVtFromTonKhoQuery(rawVal);
                if (resolvedMaVt) {
                    showToast(`Tìm: ${resolvedMaVt} (đủ LOT)`);
                }
            } else if (state.isViewingOrderDetail) {
                state.detailSearchQuery = rawVal;
                setFilterDropdownUI();
                filterData();
            } else {
                state.donHangSearchQuery = rawVal;
                state.donHangPage = 1;
                setFilterDropdownUI();
                filterData();
            }
            window._armSearchInputReplace(rawVal);
            moveCaretToEnd(searchInput);
            nativeHideKeyboardSoon();
        } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End' || e.key === 'Escape') {
            clearSearchReplaceGuard();
        } else if (searchReplaceOnNextScan && e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
            const selStart = searchInput.selectionStart;
            const selEnd = searchInput.selectionEnd;
            const allSelected = (selStart === 0 && selEnd === (searchInput.value || '').length);
            if (!allSelected) {
                searchInput.value = '';
                lastSearchVal = '';
            }
            clearSearchReplaceGuard();
        }
    });
    clearBtn.addEventListener('click', () => {
        clearSearchReplaceGuard();
        lastSearchVal = '';
        searchInput.value = '';
        clearBtn.classList.add('hidden');
        if (state.activeTab === 'ton-kho') {
            state.tonKhoSearchQuery = '';
            state.tonKhoPage = 1;
            updateTonKhoFilterButtonUI();
        } else if (state.isViewingOrderDetail) {
            state.detailSearchQuery = '';
            setFilterDropdownUI();
        } else {
            state.donHangSearchQuery = '';
            state.donHangPage = 1;
            setFilterDropdownUI();
        }
        filterData();
    });

    // Nút Camera trong thanh tìm kiếm
    const searchCameraBtn = document.getElementById('btn-search-camera');
    if (searchCameraBtn) {
        searchCameraBtn.addEventListener('click', () => {
            openCameraScanner('search');
        });
    }

    // Lightbox xem ảnh sản phẩm phóng to
    const imgLightbox = document.getElementById('modal-image-lightbox');
    const closeImgLightboxBtn = document.getElementById('btn-close-image-lightbox');
    if (imgLightbox) {
        imgLightbox.addEventListener('click', (e) => {
            if (e.target === imgLightbox) imgLightbox.classList.add('hidden');
        });
    }
    if (closeImgLightboxBtn && imgLightbox) {
        closeImgLightboxBtn.addEventListener('click', () => imgLightbox.classList.add('hidden'));
    }

    // Khởi tạo phân trang, bộ lọc nhanh, chọn nhiều, quét mã đơn hàng, camera, thêm đơn mới, sửa tồn kho & xem trước phiếu VC
    initPagination();
    initTonKhoFilterEvents();
    initOrderStatusFilter();
    initOrderSelectionEvents();
    initTonKhoSelectionEvents();
    initEditTonKhoModal();
    initAddTonKhoModal();
    initQuickPrintModal();
    initTransferView();
    initStocktakeView();
    initMsgExportModalEvents();
    initShippingPreviewModalEvents();
    initOrderScannerEvents();
    initCameraScannerEvents();
    initNewOrderModal();
    syncToolbarForCurrentView();
    setTimeout(() => focusActiveViewInput(), 150);

    // Giữ con trỏ nháy luôn nằm sẵn trên ô tìm kiếm (hoặc ô quét mã khi ở chi tiết / thêm đơn) khi không thao tác vào ô nhập khác
    document.addEventListener('click', (e) => {
        if (e.target && e.target.closest('input, textarea, select, button, a, label, #tonkho-filter-popover, #filter-dropdown-menu')) {
            return;
        }
        setTimeout(() => focusActiveViewInput(), 30);
    });

    // Modal in tem & Số lượng
    const modal = document.getElementById('modal-print-bottom-sheet');
    const closeBtn = document.getElementById('btn-close-print-modal');
    const cancelBtn = document.getElementById('btn-cancel-print');
    const qtyInput = document.getElementById('input-print-qty');
    const minusBtn = document.getElementById('btn-qty-minus');
    const plusBtn = document.getElementById('btn-qty-plus');
    const sampleChk = document.getElementById('chk-is-sample');
    const tplSmallBtn = document.getElementById('btn-print-tpl-small');
    const tplLargeBtn = document.getElementById('btn-print-tpl-large');
    const tplCodeBtn = document.getElementById('btn-print-tpl-code');
    const batchModeBoxBtn = document.getElementById('btn-batch-mode-box');
    const batchModeOneBtn = document.getElementById('btn-batch-mode-one');
    const batchModeSlBtn = document.getElementById('btn-batch-mode-sl');
    const batchPrevBtn = document.getElementById('btn-batch-preview-prev');
    const batchNextBtn = document.getElementById('btn-batch-preview-next');
    const execPrintBtn = document.getElementById('btn-execute-print');

    const closeModal = () => {
        state.printTemplateOverride = null;
        state.printPackLevel = null;
        state.printSampleUserOverridden = false;
        state.printQtyUserEdited = false;
        state.batchPrintItems = null;
        state.batchPreviewIndex = 0;
        modal.classList.add('hidden');
        setTimeout(() => focusActiveViewInput(), 80);
    };
    closeBtn.addEventListener('click', closeModal);
    cancelBtn.addEventListener('click', closeModal);

    const packLevelGroup = document.getElementById('print-modal-pack-level-group');
    const handleSelectModalPackLevel = (nextLevel) => {
        if (!state.selectedItem) return;
        if (nextLevel !== 'outer' && nextLevel !== 'inner' && nextLevel !== 'unit') return;
        state.printPackLevel = nextLevel;
        const dh = state.selectedDh;
        if (isBatchPrintModalOpen()) {
            const curMode = getEffectiveOrderPrintQtyMode(dh);
            if (nextLevel === 'outer' || nextLevel === 'inner') {
                if (curMode === 'sl') {
                    state.orderPrintQtyMode = 'box';
                    state.orderPrintQtyUserChanged = true;
                }
                const effMode = getEffectiveOrderPrintQtyMode(dh);
                if (getOrderItemBatchPrintCopies(state.selectedItem, dh, effMode, nextLevel) <= 0) {
                    const firstValidIdx = state.batchPrintItems.findIndex(it => getOrderItemBatchPrintCopies(it, dh, effMode, nextLevel) > 0);
                    if (firstValidIdx >= 0) {
                        state.batchPreviewIndex = firstValidIdx;
                        state.selectedItem = state.batchPrintItems[firstValidIdx];
                    }
                }
            } else if (nextLevel === 'unit') {
                if (curMode === 'box') {
                    const dhKey = dh ? getOrderTypeMeta(dh).key : 'xuat';
                    state.orderPrintQtyMode = dhKey === 'xuat' ? 'one' : 'sl';
                    state.orderPrintQtyUserChanged = true;
                }
            }
            if (state.activeOrderDh && state.currentOrderItems && dh && state.activeOrderDh.ma_kho === dh.ma_kho) {
                renderOrderDetailItems(state.activeOrderDh, state.currentOrderItems);
            }
        } else if (dh) {
            const targetMode = nextLevel === 'unit'
                ? (getOrderTypeMeta(dh).key === 'xuat' ? 'one' : 'sl')
                : 'box';
            const nextQty = Math.max(1, getOrderItemBatchPrintCopies(state.selectedItem, dh, targetMode, nextLevel));
            state.printQty = nextQty;
            state.printQtyUserEdited = false;
            if (qtyInput) qtyInput.value = nextQty;
        }
        refreshPrintModalMeta();
        updateLivePreview();
    };
    if (packLevelGroup) {
        packLevelGroup.addEventListener('click', (e) => {
            const btn = e.target && e.target.closest ? e.target.closest('[data-pack-level]') : null;
            if (!btn) return;
            handleSelectModalPackLevel(btn.dataset.packLevel);
        });
    }

    const handleSwitchModalTemplate = (nextTpl) => {
        if (!state.selectedItem) return;
        const tpl = (nextTpl === 'large' || nextTpl === 'code') ? nextTpl : 'small';
        state.printTemplateOverride = tpl;
        if (!state.printSampleUserOverridden && tpl !== 'code') {
            const isFromInventory = !state.selectedDh || state.activeTab === 'ton-kho';
            state.isRelabel = isFromInventory || (tpl === 'large');
            if (sampleChk) sampleChk.checked = state.isRelabel;
        }
        refreshPrintModalMeta();
        updateLivePreview();
    };
    if (tplSmallBtn) tplSmallBtn.addEventListener('click', () => handleSwitchModalTemplate('small'));
    if (tplLargeBtn) tplLargeBtn.addEventListener('click', () => handleSwitchModalTemplate('large'));
    if (tplCodeBtn) tplCodeBtn.addEventListener('click', () => handleSwitchModalTemplate('code'));

    const handleSwitchBatchQtyMode = (nextMode) => {
        if (!isBatchPrintModalOpen()) return;
        if (nextMode !== 'box' && nextMode !== 'one' && nextMode !== 'sl') return;
        state.orderPrintQtyMode = nextMode;
        state.orderPrintQtyUserChanged = true;
        if (nextMode === 'box' && state.printPackLevel === 'unit') {
            const lvls = getBatchPackagingLevels(state.batchPrintItems);
            if (lvls.some(l => l.key === 'outer')) state.printPackLevel = 'outer';
        }
        refreshPrintModalMeta();
        updateLivePreview();
        if (state.activeOrderDh && state.currentOrderItems && state.selectedDh && state.activeOrderDh.ma_kho === state.selectedDh.ma_kho) {
            renderOrderDetailItems(state.activeOrderDh, state.currentOrderItems);
        }
    };
    if (batchModeBoxBtn) batchModeBoxBtn.addEventListener('click', () => handleSwitchBatchQtyMode('box'));
    if (batchModeOneBtn) batchModeOneBtn.addEventListener('click', () => handleSwitchBatchQtyMode('one'));
    if (batchModeSlBtn) batchModeSlBtn.addEventListener('click', () => handleSwitchBatchQtyMode('sl'));

    const stepBatchPreview = (delta) => {
        if (!isBatchPrintModalOpen()) return;
        const len = state.batchPrintItems.length;
        if (len <= 1) return;
        state.batchPreviewIndex = (state.batchPreviewIndex + delta + len) % len;
        state.selectedItem = state.batchPrintItems[state.batchPreviewIndex];
        refreshPrintModalMeta();
        updateLivePreview();
    };
    if (batchPrevBtn) batchPrevBtn.addEventListener('click', () => stepBatchPreview(-1));
    if (batchNextBtn) batchNextBtn.addEventListener('click', () => stepBatchPreview(1));

    minusBtn.addEventListener('click', () => {
        let val = parseInt(qtyInput.value, 10) || 1;
        if (val > 1) qtyInput.value = val - 1;
        state.printQty = parseInt(qtyInput.value, 10);
        state.printQtyUserEdited = true;
        updateLivePreview();
    });

    plusBtn.addEventListener('click', () => {
        let val = parseInt(qtyInput.value, 10) || 1;
        qtyInput.value = val + 1;
        state.printQty = parseInt(qtyInput.value, 10);
        state.printQtyUserEdited = true;
        updateLivePreview();
    });

    qtyInput.addEventListener('input', () => {
        let val = parseInt(qtyInput.value, 10) || 1;
        if (val < 1) val = 1;
        state.printQty = val;
        state.printQtyUserEdited = true;
        updateLivePreview();
    });

    sampleChk.addEventListener('change', (e) => {
        state.printSampleUserOverridden = true;
        state.isRelabel = e.target.checked;
        updateLivePreview();
    });

    execPrintBtn.addEventListener('click', () => {
        if (isBatchPrintModalOpen()) {
            const batchItems = state.batchPrintItems.slice();
            const batchDh = state.selectedDh;
            const qtyMode = getEffectiveOrderPrintQtyMode(batchDh);
            const packLevel = state.printPackLevel || null;
            const jobs = buildOrderBatchPrintJobs(batchItems, batchDh, qtyMode, packLevel);
            if (jobs.length === 0) {
                showToast("Không có vật tư phù hợp (SL > 0) để in!", true);
                return;
            }
            const printOptions = {
                templateOverride: state.printTemplateOverride || null,
                isRelabel: Boolean(state.isRelabel),
                qtyMode,
                packLevel
            };
            closeModal();
            doPrintAllOrderItems(batchItems, batchDh, printOptions);
            return;
        }
        doPrintItem();
    });
}

// Khởi tạo cài đặt máy in
function initSettings() {
    const modal = document.getElementById('modal-printer-settings');
    const openBtn = document.getElementById('btn-open-printer-settings');
    const closeBtn = document.getElementById('btn-close-settings');
    const testPrintBtns = document.querySelectorAll('.btn-test-print-action');
    const legacyTestPrintBtn = document.getElementById('btn-test-print');
    const checkConnBtn = document.getElementById('btn-check-connection');

    const ipInput = document.getElementById('setting-printer-ip');
    const portInput = document.getElementById('setting-printer-port');
    const togglePreviewSmall = document.getElementById('toggle-show-preview-small');
    const togglePreviewLarge = document.getElementById('toggle-show-preview-large');
    const togglePreviewCode = document.getElementById('toggle-show-preview-code');
    const togglePreviewVc = document.getElementById('toggle-show-preview-vc');

    // 2 Tab chính: Cài Đặt Chung & Cài Đặt Máy In
    const tabGeneralBtn = document.getElementById('tab-settings-general');
    const tabPrinterBtn = document.getElementById('tab-settings-printer');
    const panelGeneral = document.getElementById('panel-settings-general');
    const panelPrinter = document.getElementById('panel-settings-printer');
    const toggleScanDevice = document.getElementById('toggle-scan-device');
    const rowFloatingCamera = document.getElementById('row-floating-camera-setting');
    const toggleFloatingCamera = document.getElementById('toggle-floating-camera');
    const lblFloatingCamOff = document.getElementById('lbl-floating-cam-off');
    const lblFloatingCamOn = document.getElementById('lbl-floating-cam-on');
    const rowHideSoftKb = document.getElementById('row-hide-soft-keyboard-setting');
    const toggleHideSoftKb = document.getElementById('toggle-hide-soft-keyboard');
    const lblHideKbOff = document.getElementById('lbl-hide-kb-off');
    const lblHideKbOn = document.getElementById('lbl-hide-kb-on');
    const toggleScanCountMode = document.getElementById('toggle-scan-count-mode');
    const labelTplSettingBtns = Array.from(document.querySelectorAll('.btn-label-tpl-setting'));
    const togglePrintTkMode = document.getElementById('toggle-print-tk-mode');
    const toggleSpecDisplayMode = document.getElementById('toggle-spec-display-mode');
    const toggleTkStockOnly = document.getElementById('toggle-tk-stock-only');
    const toggleTkDateValid = document.getElementById('toggle-tk-date-valid');
    const toggleQuickTabs = document.getElementById('toggle-quick-tabs');
    const quickViewsPickerRow = document.getElementById('quick-views-picker-row');
    const btnQuickView1 = document.getElementById('btn-quick-view-1');
    const lblQuickView1 = document.getElementById('lbl-quick-view-1');
    const btnQuickView2 = document.getElementById('btn-quick-view-2');
    const lblQuickView2 = document.getElementById('lbl-quick-view-2');
    const lblScanCamera = document.getElementById('lbl-scan-camera');
    const lblScanScanner = document.getElementById('lbl-scan-scanner');
    const lblScanFull = document.getElementById('lbl-scan-full');
    const lblScanSingle = document.getElementById('lbl-scan-single');
    const lblPrintTkTon = document.getElementById('lbl-print-tk-ton');
    const lblPrintTkQc = document.getElementById('lbl-print-tk-qc');
    const lblSpecText = document.getElementById('lbl-spec-display-text');
    const lblSpecIcon = document.getElementById('lbl-spec-display-icon');
    const lblTkStockAll = document.getElementById('lbl-tk-stock-all');
    const lblTkStockPos = document.getElementById('lbl-tk-stock-pos');
    const lblTkDateAll = document.getElementById('lbl-tk-date-all');
    const lblTkDateValid = document.getElementById('lbl-tk-date-valid');
    const lblQuickTabsOff = document.getElementById('lbl-quick-tabs-off');
    const lblQuickTabsOn = document.getElementById('lbl-quick-tabs-on');
    const soundVolBtns = Array.from(document.querySelectorAll('.btn-sound-vol'));
    const wrongScanModeBtns = Array.from(document.querySelectorAll('.btn-wrong-scan-mode'));

    const updateSoundVolumeUI = () => {
        const curVol = (state.settings && state.settings.soundVolume) || 'max';
        soundVolBtns.forEach(btn => {
            const isSel = btn.dataset.vol === curVol;
            btn.className = isSel
                ? 'btn-sound-vol px-2 py-0.5 font-bold bg-[#0a6ed1] text-white transition-colors'
                : 'btn-sound-vol px-2 py-0.5 font-semibold bg-white text-[#556b82] hover:bg-[#f2f6fa] transition-colors';
        });
    };
    soundVolBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const vol = btn.dataset.vol || 'max';
            state.settings.soundVolume = vol;
            localStorage.setItem('app_sound_volume', vol);
            updateSoundVolumeUI();
            if (vol !== 'off') playSuccessSoundAndVibrate();
        });
    });

    const updateWrongScanModeUI = () => {
        const curMode = (state.settings && state.settings.wrongScanMode) || 'smart';
        wrongScanModeBtns.forEach(btn => {
            const isSel = btn.dataset.wrongMode === curMode;
            btn.className = isSel
                ? 'btn-wrong-scan-mode px-2 py-0.5 font-bold bg-[#0a6ed1] text-white transition-colors'
                : 'btn-wrong-scan-mode px-2 py-0.5 font-semibold bg-white text-[#556b82] hover:bg-[#f2f6fa] transition-colors';
        });
    };
    wrongScanModeBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const mode = btn.dataset.wrongMode || 'smart';
            state.settings.wrongScanMode = mode;
            localStorage.setItem('app_wrong_scan_mode', mode);
            updateWrongScanModeUI();
            const label = mode === 'clear' ? 'Xóa ô ngay khi sai' : (mode === 'keep' ? 'Giữ mã sai để xem/thay' : 'Tự động (2 nhóm)');
            showToast(`Khi quét sai: ${label}`);
        });
    });

    const updateLabelTplSettingUI = () => {
        const curTpl = (state.settings && state.settings.labelTemplateType) || 'small';
        labelTplSettingBtns.forEach(btn => {
            const isSel = btn.dataset.labelTpl === curTpl;
            btn.className = isSel
                ? 'btn-label-tpl-setting px-2 py-0.5 font-bold bg-[#0a6ed1] text-white transition-colors'
                : 'btn-label-tpl-setting px-2 py-0.5 font-semibold bg-white text-[#556b82] hover:bg-[#f2f6fa] transition-colors';
        });
    };
    labelTplSettingBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const nextTpl = btn.dataset.labelTpl || 'small';
            state.settings.labelTemplateType = (nextTpl === 'large' || nextTpl === 'code') ? nextTpl : 'small';
            localStorage.setItem('app_label_template_type', state.settings.labelTemplateType);
            updateLabelTplSettingUI();
            applyPrinterMargins(null, null, state.settings.labelTemplateType);
            const lbl = nextTpl === 'large' ? 'Mẫu lớn' : (nextTpl === 'code' ? 'Tem Code' : 'Mẫu nhỏ');
            showToast(`Kiểu label: ${lbl}`);
        });
    });

    const updateQuickViewLabels = () => {
        const v1 = APP_VIEW_META[state.settings.quickView1] || APP_VIEW_META['ton-kho'];
        const v2 = APP_VIEW_META[state.settings.quickView2] || APP_VIEW_META['don-hang'];
        if (lblQuickView1) lblQuickView1.textContent = v1.fullLabel || v1.label;
        if (lblQuickView2) lblQuickView2.textContent = v2.fullLabel || v2.label;
        if (quickViewsPickerRow) {
            const show = toggleQuickTabs ? toggleQuickTabs.checked : (state.settings.showQuickTabs !== false);
            quickViewsPickerRow.classList.toggle('hidden', !show);
        }
    };

    const updateGeneralToggleLabels = () => {
        const isScanner = toggleScanDevice ? toggleScanDevice.checked : (state.settings.scanDeviceMode !== 'camera');
        const isHideKbOn = toggleHideSoftKb ? toggleHideSoftKb.checked : Boolean(state.settings.hideSoftKeyboard);
        const isFloatingOn = toggleFloatingCamera ? toggleFloatingCamera.checked : Boolean(state.settings.floatingCameraEnabled);
        const isSingle = toggleScanCountMode ? toggleScanCountMode.checked : (state.settings.scanCountMode === 'single');
        const isTkQc = togglePrintTkMode ? togglePrintTkMode.checked : (state.settings.tonKhoPrintMode === 'quy-cach');
        const isSpecIcon = toggleSpecDisplayMode ? toggleSpecDisplayMode.checked : (state.settings.specDisplayMode !== 'text');
        const isStockGt0 = toggleTkStockOnly ? toggleTkStockOnly.checked : (state.settings.tonKhoStockMode === 'gt0');
        const isDateValid = toggleTkDateValid ? toggleTkDateValid.checked : (state.settings.tonKhoDateMode === 'valid');
        const isQuickOn = toggleQuickTabs ? toggleQuickTabs.checked : (state.settings.showQuickTabs !== false);
        if (lblScanCamera) lblScanCamera.className = !isScanner ? 'font-bold text-[#0854a0]' : 'font-semibold text-[#556b82]';
        if (lblScanScanner) lblScanScanner.className = isScanner ? 'font-bold text-[#0854a0]' : 'font-semibold text-[#556b82]';
        if (rowFloatingCamera) rowFloatingCamera.classList.toggle('hidden', isScanner);
        if (lblFloatingCamOff) lblFloatingCamOff.className = !isFloatingOn ? 'font-bold text-[#0854a0]' : 'font-semibold text-[#556b82]';
        if (lblFloatingCamOn) lblFloatingCamOn.className = isFloatingOn ? 'font-bold text-[#0854a0]' : 'font-semibold text-[#556b82]';
        if (rowHideSoftKb) rowHideSoftKb.classList.toggle('hidden', !isScanner);
        if (lblHideKbOff) lblHideKbOff.className = !isHideKbOn ? 'font-bold text-[#0854a0]' : 'font-semibold text-[#556b82]';
        if (lblHideKbOn) lblHideKbOn.className = isHideKbOn ? 'font-bold text-[#0854a0]' : 'font-semibold text-[#556b82]';
        const nativeStatusEl = document.getElementById('scanner-native-status');
        if (nativeStatusEl) {
            if (hasNativeKeyboardHider()) {
                nativeStatusEl.className = 'col-span-4 text-[10px] font-semibold text-[#107e3e] leading-tight';
                nativeStatusEl.textContent = window._receivedNativeBroadcast
                    ? '✓ Đang nhận sóng Broadcast (không cần phím ảo)'
                    : '✓ APK hỗ trợ quét nền Broadcast & ẩn phím Focus';
            } else {
                nativeStatusEl.className = 'col-span-4 text-[10px] font-semibold text-[#9e5600] leading-tight';
                nativeStatusEl.textContent = '⚠ Cần cài Warehouse.apk 1.2.1 để ẩn phím & nhận sóng Broadcast';
            }
        }
        if (lblScanFull) lblScanFull.className = !isSingle ? 'font-bold text-[#0854a0]' : 'font-semibold text-[#556b82]';
        if (lblScanSingle) lblScanSingle.className = isSingle ? 'font-bold text-[#0854a0]' : 'font-semibold text-[#556b82]';
        if (lblPrintTkTon) lblPrintTkTon.className = !isTkQc ? 'font-bold text-[#0854a0]' : 'font-semibold text-[#556b82]';
        if (lblPrintTkQc) lblPrintTkQc.className = isTkQc ? 'font-bold text-[#0854a0]' : 'font-semibold text-[#556b82]';
        if (lblSpecText) lblSpecText.className = !isSpecIcon ? 'font-bold text-[#0854a0]' : 'font-semibold text-[#556b82]';
        if (lblSpecIcon) lblSpecIcon.className = isSpecIcon ? 'font-bold text-[#0854a0]' : 'font-semibold text-[#556b82]';
        if (lblTkStockAll) lblTkStockAll.className = !isStockGt0 ? 'font-bold text-[#0854a0]' : 'font-semibold text-[#556b82]';
        if (lblTkStockPos) lblTkStockPos.className = isStockGt0 ? 'font-bold text-[#0854a0]' : 'font-semibold text-[#556b82]';
        if (lblTkDateAll) lblTkDateAll.className = !isDateValid ? 'font-bold text-[#0854a0]' : 'font-semibold text-[#556b82]';
        if (lblTkDateValid) lblTkDateValid.className = isDateValid ? 'font-bold text-[#0854a0]' : 'font-semibold text-[#556b82]';
        if (lblQuickTabsOff) lblQuickTabsOff.className = !isQuickOn ? 'font-bold text-[#0854a0]' : 'font-semibold text-[#556b82]';
        if (lblQuickTabsOn) lblQuickTabsOn.className = isQuickOn ? 'font-bold text-[#0854a0]' : 'font-semibold text-[#556b82]';
        updateQuickViewLabels();
    };

    // 4 Tab chuyển đổi Tem Nhỏ, Tem Lớn, Tem Code & Phiếu Vận Chuyển
    const tabTemBtn = document.getElementById('tab-btn-setting-tem');
    const tabTemLargeBtn = document.getElementById('tab-btn-setting-tem-large');
    const tabTemCodeBtn = document.getElementById('tab-btn-setting-tem-code');
    const tabVcBtn = document.getElementById('tab-btn-setting-vc');
    const secTem = document.getElementById('section-setting-tem');
    const secTemLarge = document.getElementById('section-setting-tem-large');
    const secTemCode = document.getElementById('section-setting-tem-code');
    const secVc = document.getElementById('section-setting-vc');

    // Cài đặt Tem Vật Tư Mẫu Nhỏ
    const widthInput = document.getElementById('setting-label-width');
    const heightInput = document.getElementById('setting-label-height');
    const modeSelect = document.getElementById('setting-print-mode');
    const marginTopInput = document.getElementById('setting-margin-top');
    const marginBottomInput = document.getElementById('setting-margin-bottom');
    const marginLeftInput = document.getElementById('setting-margin-left');
    const marginRightInput = document.getElementById('setting-margin-right');

    // Cài đặt Tem Vật Tư Mẫu Lớn (74x100)
    const largeWidthInput = document.getElementById('setting-large-width');
    const largeHeightInput = document.getElementById('setting-large-height');
    const largeMarginTopInput = document.getElementById('setting-large-margin-top');
    const largeMarginBottomInput = document.getElementById('setting-large-margin-bottom');
    const largeMarginLeftInput = document.getElementById('setting-large-margin-left');
    const largeMarginRightInput = document.getElementById('setting-large-margin-right');

    // Cài đặt Tem Code (50x30)
    const codeWidthInput = document.getElementById('setting-code-width');
    const codeHeightInput = document.getElementById('setting-code-height');
    const codeMarginTopInput = document.getElementById('setting-code-margin-top');
    const codeMarginBottomInput = document.getElementById('setting-code-margin-bottom');
    const codeMarginLeftInput = document.getElementById('setting-code-margin-left');
    const codeMarginRightInput = document.getElementById('setting-code-margin-right');

    // Cài đặt Phiếu Vận Chuyển riêng biệt
    const vcWidthInput = document.getElementById('setting-vc-width');
    const vcHeightInput = document.getElementById('setting-vc-height');
    const vcMarginTopInput = document.getElementById('setting-vc-margin-top');
    const vcMarginBottomInput = document.getElementById('setting-vc-margin-bottom');
    const vcMarginLeftInput = document.getElementById('setting-vc-margin-left');
    const vcMarginRightInput = document.getElementById('setting-vc-margin-right');

    const switchSettingsTab = (which) => {
        const activeCls = "flex-1 py-1.5 px-2 text-center bg-white text-[#0a6ed1] font-bold border-t-2 border-t-[#0a6ed1] border-x border-x-[#b5bec7] -mb-px rounded-t-[2px] truncate";
        const idleCls = "flex-1 py-1.5 px-2 text-center bg-[#e8ecef] text-[#495c70] hover:bg-[#f2f4f6] font-semibold border-t-2 border-t-transparent border-x border-x-[#c5ccd3] rounded-t-[2px] truncate";

        if (panelGeneral) panelGeneral.classList.toggle('hidden', which !== 'general');
        if (panelPrinter) panelPrinter.classList.toggle('hidden', which !== 'printer');

        if (tabGeneralBtn) tabGeneralBtn.className = which === 'general' ? activeCls : idleCls;
        if (tabPrinterBtn) tabPrinterBtn.className = which === 'printer' ? activeCls : idleCls;
    };

    if (tabGeneralBtn) tabGeneralBtn.addEventListener('click', () => switchSettingsTab('general'));
    if (tabPrinterBtn) tabPrinterBtn.addEventListener('click', () => switchSettingsTab('printer'));
    initInTemUserManagement();

    function saveAllSettingsFromUI(silent = true, sourceEl = null) {
        // Lưu Cài Đặt Chung (Nút gạt thiết bị, chế độ quét, in tem tồn kho, hiển thị quy cách, tồn & date)
        const prevSpecMode = state.settings.specDisplayMode;
        const prevStockMode = state.settings.tonKhoStockMode;
        const prevDateMode = state.settings.tonKhoDateMode;
        if (toggleScanDevice) state.settings.scanDeviceMode = toggleScanDevice.checked ? 'scanner' : 'camera';
        if (toggleHideSoftKb) state.settings.hideSoftKeyboard = toggleHideSoftKb.checked;
        if (toggleFloatingCamera) state.settings.floatingCameraEnabled = toggleFloatingCamera.checked;
        if (toggleScanCountMode && (!sourceEl || sourceEl === toggleScanCountMode)) {
            if (sourceEl === toggleScanCountMode || state.settings.scanCountMode === 'single' || state.settings.scanCountMode === 'full') {
                state.settings.scanCountMode = toggleScanCountMode.checked ? 'single' : 'full';
            }
        }
        if (togglePrintTkMode) state.settings.tonKhoPrintMode = togglePrintTkMode.checked ? 'quy-cach' : 'ton';
        if (toggleSpecDisplayMode) state.settings.specDisplayMode = toggleSpecDisplayMode.checked ? 'icon' : 'text';
        if (toggleTkStockOnly) state.settings.tonKhoStockMode = toggleTkStockOnly.checked ? 'gt0' : 'all';
        if (toggleTkDateValid) state.settings.tonKhoDateMode = toggleTkDateValid.checked ? 'valid' : 'all';
        if (toggleQuickTabs) state.settings.showQuickTabs = toggleQuickTabs.checked;
        updateGeneralToggleLabels();

        localStorage.setItem('app_scan_device_mode', state.settings.scanDeviceMode);
        localStorage.setItem('app_hide_soft_keyboard', state.settings.hideSoftKeyboard ? 'true' : 'false');
        localStorage.setItem('app_floating_camera', state.settings.floatingCameraEnabled ? 'true' : 'false');
        localStorage.setItem('app_scan_count_mode', state.settings.scanCountMode);
        localStorage.setItem('app_label_template_type', state.settings.labelTemplateType);
        localStorage.setItem('app_tonkho_print_mode', state.settings.tonKhoPrintMode);
        localStorage.setItem('app_spec_display_mode', state.settings.specDisplayMode);
        localStorage.setItem('app_tonkho_stock_mode', state.settings.tonKhoStockMode);
        localStorage.setItem('app_tonkho_date_mode', state.settings.tonKhoDateMode);
        localStorage.setItem('app_quick_tabs_enabled', state.settings.showQuickTabs ? 'true' : 'false');
        localStorage.setItem('app_quick_view_1', state.settings.quickView1 || 'ton-kho');
        localStorage.setItem('app_quick_view_2', state.settings.quickView2 || 'don-hang');
        updateOrderScanModeUI();
        updateFloatingCameraVisibility();
        renderQuickViewsStrip();
        updateHomeTilesUI();
        if (state.currentView === 'ton-kho') {
            if (prevStockMode !== state.settings.tonKhoStockMode || prevDateMode !== state.settings.tonKhoDateMode) {
                state.tonKhoPage = 1;
                filterData();
            } else if (prevSpecMode !== state.settings.specDisplayMode) {
                renderTonKhoCards();
            }
        } else if (state.currentView === 'quick-print' && prevSpecMode !== state.settings.specDisplayMode) {
            updateQuickPrintPreview();
        }

        if (ipInput) state.settings.ip = ipInput.value.trim();
        if (portInput) state.settings.port = parseInt(portInput.value, 10) || 9100;
        if (togglePreviewSmall) state.settings.showPreviewSmall = togglePreviewSmall.checked;
        if (togglePreviewLarge) state.settings.showPreviewLarge = togglePreviewLarge.checked;
        if (togglePreviewCode) state.settings.showPreviewCode = togglePreviewCode.checked;
        if (togglePreviewVc) state.settings.showPreviewVc = togglePreviewVc.checked;

        // Lưu Cài đặt Tem Nhỏ
        if (widthInput) state.settings.width = parseFloat(widthInput.value) || 50;
        if (heightInput) state.settings.height = parseFloat(heightInput.value) || 50;
        if (modeSelect) state.settings.mode = modeSelect.value;
        if (marginTopInput) state.settings.marginTop = parseFloat(marginTopInput.value) || 0;
        if (marginBottomInput) state.settings.marginBottom = parseFloat(marginBottomInput.value) || 0;
        if (marginLeftInput) state.settings.marginLeft = parseFloat(marginLeftInput.value) || 0;
        if (marginRightInput) state.settings.marginRight = parseFloat(marginRightInput.value) || 0;

        // Lưu Cài đặt Tem Lớn
        if (largeWidthInput) state.settings.largeWidth = parseFloat(largeWidthInput.value) || 74;
        if (largeHeightInput) state.settings.largeHeight = parseFloat(largeHeightInput.value) || 100;
        if (largeMarginTopInput) state.settings.largeMarginTop = parseFloat(largeMarginTopInput.value) || 0;
        if (largeMarginBottomInput) state.settings.largeMarginBottom = parseFloat(largeMarginBottomInput.value) || 0;
        if (largeMarginLeftInput) state.settings.largeMarginLeft = parseFloat(largeMarginLeftInput.value) || 0;
        if (largeMarginRightInput) state.settings.largeMarginRight = parseFloat(largeMarginRightInput.value) || 0;

        // Lưu Cài đặt Tem Code
        if (codeWidthInput) state.settings.codeWidth = parseFloat(codeWidthInput.value) || 50;
        if (codeHeightInput) state.settings.codeHeight = parseFloat(codeHeightInput.value) || 30;
        if (codeMarginTopInput) state.settings.codeMarginTop = parseFloat(codeMarginTopInput.value) || 0;
        if (codeMarginBottomInput) state.settings.codeMarginBottom = parseFloat(codeMarginBottomInput.value) || 0;
        if (codeMarginLeftInput) state.settings.codeMarginLeft = parseFloat(codeMarginLeftInput.value) || 0;
        if (codeMarginRightInput) state.settings.codeMarginRight = parseFloat(codeMarginRightInput.value) || 0;

        // Lưu Cài đặt Phiếu VC
        if (vcWidthInput) state.settings.vcWidth = parseInt(vcWidthInput.value, 10) || 74;
        if (vcHeightInput) state.settings.vcHeight = parseInt(vcHeightInput.value, 10) || 104;
        if (vcMarginTopInput) state.settings.vcMarginTop = parseFloat(vcMarginTopInput.value) || 0;
        if (vcMarginBottomInput) state.settings.vcMarginBottom = parseFloat(vcMarginBottomInput.value) || 0;
        if (vcMarginLeftInput) state.settings.vcMarginLeft = parseFloat(vcMarginLeftInput.value) || 0;
        if (vcMarginRightInput) state.settings.vcMarginRight = parseFloat(vcMarginRightInput.value) || 0;

        localStorage.setItem('printer_ip', state.settings.ip || '');
        localStorage.setItem('printer_port', state.settings.port || 9100);
        localStorage.setItem('printer_show_preview_small', state.settings.showPreviewSmall ? 'true' : 'false');
        localStorage.setItem('printer_show_preview_large', state.settings.showPreviewLarge ? 'true' : 'false');
        localStorage.setItem('printer_show_preview_code', state.settings.showPreviewCode ? 'true' : 'false');
        localStorage.setItem('printer_show_preview_vc', state.settings.showPreviewVc ? 'true' : 'false');

        // Tem Nhỏ
        localStorage.setItem('label_width', state.settings.width || 50);
        localStorage.setItem('label_height', state.settings.height || 50);
        localStorage.setItem('print_mode', state.settings.mode || 'direct');
        localStorage.setItem('printer_margin_top', state.settings.marginTop ?? 0);
        localStorage.setItem('printer_margin_bottom', state.settings.marginBottom ?? 0);
        localStorage.setItem('printer_margin_left', state.settings.marginLeft ?? 0);
        localStorage.setItem('printer_margin_right', state.settings.marginRight ?? 0);

        // Tem Lớn
        localStorage.setItem('large_label_width', state.settings.largeWidth || 74);
        localStorage.setItem('large_label_height', state.settings.largeHeight || 100);
        localStorage.setItem('large_margin_top', state.settings.largeMarginTop ?? 0);
        localStorage.setItem('large_margin_bottom', state.settings.largeMarginBottom ?? 0);
        localStorage.setItem('large_margin_left', state.settings.largeMarginLeft ?? 0);
        localStorage.setItem('large_margin_right', state.settings.largeMarginRight ?? 0);

        // Tem Code
        localStorage.setItem('code_label_width', state.settings.codeWidth || 50);
        localStorage.setItem('code_label_height', state.settings.codeHeight || 30);
        localStorage.setItem('code_margin_top', state.settings.codeMarginTop ?? 0);
        localStorage.setItem('code_margin_bottom', state.settings.codeMarginBottom ?? 0);
        localStorage.setItem('code_margin_left', state.settings.codeMarginLeft ?? 0);
        localStorage.setItem('code_margin_right', state.settings.codeMarginRight ?? 0);

        // Phiếu VC
        localStorage.setItem('vc_label_width', state.settings.vcWidth || 74);
        localStorage.setItem('vc_label_height', state.settings.vcHeight || 104);
        localStorage.setItem('vc_margin_top', state.settings.vcMarginTop ?? 0);
        localStorage.setItem('vc_margin_bottom', state.settings.vcMarginBottom ?? 0);
        localStorage.setItem('vc_margin_left', state.settings.vcMarginLeft ?? 0);
        localStorage.setItem('vc_margin_right', state.settings.vcMarginRight ?? 0);

        applyPrinterMargins(null, null, state.settings.labelTemplateType);
        updateHeaderStatus();
        if (!silent) {
            showToast("Đã lưu cài đặt");
        }
    }

    // Tự động lưu tức thì vào máy ngay khi người dùng gõ / chỉnh bất kỳ ô nào
    [toggleScanDevice, toggleHideSoftKb, toggleFloatingCamera, toggleScanCountMode, togglePrintTkMode, toggleSpecDisplayMode, toggleTkStockOnly, toggleTkDateValid, toggleQuickTabs, ipInput, portInput, togglePreviewSmall, togglePreviewLarge, togglePreviewCode, togglePreviewVc, widthInput, heightInput, modeSelect, marginTopInput, marginBottomInput, marginLeftInput, marginRightInput, largeWidthInput, largeHeightInput, largeMarginTopInput, largeMarginBottomInput, largeMarginLeftInput, largeMarginRightInput, codeWidthInput, codeHeightInput, codeMarginTopInput, codeMarginBottomInput, codeMarginLeftInput, codeMarginRightInput, vcWidthInput, vcHeightInput, vcMarginTopInput, vcMarginBottomInput, vcMarginLeftInput, vcMarginRightInput].forEach(el => {
        if (el) {
            el.addEventListener('input', () => saveAllSettingsFromUI(true, el));
            el.addEventListener('change', () => saveAllSettingsFromUI(true, el));
        }
    });

    // Chọn 2 view nhanh qua Custom App Droplist (không dùng select gốc của thiết bị)
    const openQuickViewPicker = (slot, anchorEl) => {
        const currentVal = slot === 1 ? state.settings.quickView1 : state.settings.quickView2;
        const options = APP_VIEW_OPTIONS.map(id => {
            const meta = APP_VIEW_META[id];
            return { id, label: meta.fullLabel || meta.label };
        });
        if (typeof openSapChecklistDroplist === 'function') {
            openSapChecklistDroplist(anchorEl, {
                options,
                selected: [currentVal],
                multi: false,
                onApply: (vals) => {
                    const chosen = vals && vals[0];
                    if (!chosen || !APP_VIEW_META[chosen]) return;
                    if (slot === 1) {
                        state.settings.quickView1 = chosen;
                        localStorage.setItem('app_quick_view_1', chosen);
                    } else {
                        state.settings.quickView2 = chosen;
                        localStorage.setItem('app_quick_view_2', chosen);
                    }
                    updateQuickViewLabels();
                    renderQuickViewsStrip();
                    updateHomeTilesUI();
                    showToast(`Đã chọn View nhanh ${slot}: ${APP_VIEW_META[chosen].fullLabel || APP_VIEW_META[chosen].label}`);
                }
            });
        }
    };
    if (btnQuickView1) btnQuickView1.addEventListener('click', (e) => { e.stopPropagation(); openQuickViewPicker(1, btnQuickView1); });
    if (btnQuickView2) btnQuickView2.addEventListener('click', (e) => { e.stopPropagation(); openQuickViewPicker(2, btnQuickView2); });

    // Chuyển đổi qua lại giữa 4 tab Tem Nhỏ, Tem Lớn, Tem Code & Phiếu VC
    const switchPaperSettingTab = (which) => {
        const activeCls = "flex-1 py-1.5 px-1 font-bold bg-white text-[#0a6ed1] border-t-2 border-t-[#0a6ed1] border-x border-x-[#c1c8d0] truncate";
        const idleCls = "flex-1 py-1.5 px-1 font-semibold bg-[#e5e9ec] text-[#556b82] hover:bg-[#eff2f5] border-t-2 border-t-transparent border-x border-x-transparent truncate";
        if (secTem) secTem.classList.toggle('hidden', which !== 'tem');
        if (secTemLarge) secTemLarge.classList.toggle('hidden', which !== 'tem-large');
        if (secTemCode) secTemCode.classList.toggle('hidden', which !== 'tem-code');
        if (secVc) secVc.classList.toggle('hidden', which !== 'vc');
        if (tabTemBtn) tabTemBtn.className = which === 'tem' ? activeCls : idleCls;
        if (tabTemLargeBtn) tabTemLargeBtn.className = which === 'tem-large' ? activeCls : idleCls;
        if (tabTemCodeBtn) tabTemCodeBtn.className = which === 'tem-code' ? activeCls : idleCls;
        if (tabVcBtn) tabVcBtn.className = which === 'vc' ? activeCls : idleCls;
    };
    if (tabTemBtn) tabTemBtn.addEventListener('click', () => switchPaperSettingTab('tem'));
    if (tabTemLargeBtn) tabTemLargeBtn.addEventListener('click', () => switchPaperSettingTab('tem-large'));
    if (tabTemCodeBtn) tabTemCodeBtn.addEventListener('click', () => switchPaperSettingTab('tem-code'));
    if (tabVcBtn) tabVcBtn.addEventListener('click', () => switchPaperSettingTab('vc'));


    // Nút tự động đo và hiệu chuẩn khe tem (GAPDETECT) — chạy ngầm không đơ UI
    const calibrateBtn = document.getElementById('btn-calibrate-printer');
    if (calibrateBtn) {
        calibrateBtn.addEventListener('click', () => {
            const ip = (ipInput ? ipInput.value.trim() : '') || state.settings.ip;
            const port = parseInt((portInput ? portInput.value.trim() : '') || state.settings.port || '9100', 10);
            if (!ip) {
                showToast("Vui lòng nhập địa chỉ IP máy in trước!", true);
                return;
            }
            if (!hasNativeDirectPrinter()) {
                showToast("Chỉ hỗ trợ trên App Android", true);
                return;
            }
            showToast("Đang gửi lệnh đo khổ tem...");
            sendToPrinterAsync(ip, port, "GAPDETECT\r\n")
                .then(() => {
                    state.settings.connected = true;
                    localStorage.setItem('printer_connected', 'true');
                    updateHeaderStatus();
                    showToast("✓ Đã gửi lệnh đo khổ tem");
                })
                .catch(e => {
                    state.settings.connected = false;
                    localStorage.setItem('printer_connected', 'false');
                    updateHeaderStatus();
                    showToast(formatPrinterError(e, ip), true);
                });
        });
    }

    // Hiển thị phiên bản in vào popup cài đặt máy in
    const versionBadge = document.getElementById('printer-version-badge');
    if (versionBadge) versionBadge.textContent = PRINT_MODULE_VERSION;
    const versionDetail = document.getElementById('printer-settings-version');
    if (versionDetail) versionDetail.textContent = PRINT_MODULE_VERSION;

    const setPrintModeUI = (mode) => {
        if (modeSelect) modeSelect.value = mode || 'direct';
    };

    const syncSettingsUIFromState = (subTab = null) => {
        // Cài Đặt Chung (Nút gạt & 2 View Nhanh)
        if (toggleScanDevice) toggleScanDevice.checked = state.settings.scanDeviceMode !== 'camera';
        if (toggleHideSoftKb) toggleHideSoftKb.checked = Boolean(state.settings.hideSoftKeyboard);
        if (toggleFloatingCamera) toggleFloatingCamera.checked = Boolean(state.settings.floatingCameraEnabled);
        if (toggleScanCountMode) toggleScanCountMode.checked = state.settings.scanCountMode === 'single';
        if (togglePrintTkMode) togglePrintTkMode.checked = state.settings.tonKhoPrintMode === 'quy-cach';
        if (toggleSpecDisplayMode) toggleSpecDisplayMode.checked = state.settings.specDisplayMode !== 'text';
        if (toggleTkStockOnly) toggleTkStockOnly.checked = state.settings.tonKhoStockMode === 'gt0';
        if (toggleTkDateValid) toggleTkDateValid.checked = state.settings.tonKhoDateMode === 'valid';
        if (toggleQuickTabs) toggleQuickTabs.checked = state.settings.showQuickTabs !== false;
        updateGeneralToggleLabels();
        updateLabelTplSettingUI();
        updateSoundVolumeUI();
        updateWrongScanModeUI();

        if (ipInput) ipInput.value = state.settings.ip || '';
        if (portInput) portInput.value = state.settings.port || 9100;
        if (togglePreviewSmall) togglePreviewSmall.checked = state.settings.showPreviewSmall !== false;
        if (togglePreviewLarge) togglePreviewLarge.checked = state.settings.showPreviewLarge !== false;
        if (togglePreviewCode) togglePreviewCode.checked = state.settings.showPreviewCode !== false;
        if (togglePreviewVc) togglePreviewVc.checked = state.settings.showPreviewVc !== false;
        // Tem Vật Tư Mẫu Nhỏ
        if (widthInput) widthInput.value = state.settings.width || 50;
        if (heightInput) heightInput.value = state.settings.height || 50;
        setPrintModeUI(state.settings.mode || 'direct');
        if (marginTopInput) marginTopInput.value = state.settings.marginTop ?? 0;
        if (marginBottomInput) marginBottomInput.value = state.settings.marginBottom ?? 0;
        if (marginLeftInput) marginLeftInput.value = state.settings.marginLeft ?? 0;
        if (marginRightInput) marginRightInput.value = state.settings.marginRight ?? 0;
        // Tem Vật Tư Mẫu Lớn
        if (largeWidthInput) largeWidthInput.value = state.settings.largeWidth || 74;
        if (largeHeightInput) largeHeightInput.value = state.settings.largeHeight || 100;
        if (largeMarginTopInput) largeMarginTopInput.value = state.settings.largeMarginTop ?? 0;
        if (largeMarginBottomInput) largeMarginBottomInput.value = state.settings.largeMarginBottom ?? 0;
        if (largeMarginLeftInput) largeMarginLeftInput.value = state.settings.largeMarginLeft ?? 0;
        if (largeMarginRightInput) largeMarginRightInput.value = state.settings.largeMarginRight ?? 0;
        // Tem Code
        if (codeWidthInput) codeWidthInput.value = state.settings.codeWidth || 50;
        if (codeHeightInput) codeHeightInput.value = state.settings.codeHeight || 30;
        if (codeMarginTopInput) codeMarginTopInput.value = state.settings.codeMarginTop ?? 0;
        if (codeMarginBottomInput) codeMarginBottomInput.value = state.settings.codeMarginBottom ?? 0;
        if (codeMarginLeftInput) codeMarginLeftInput.value = state.settings.codeMarginLeft ?? 0;
        if (codeMarginRightInput) codeMarginRightInput.value = state.settings.codeMarginRight ?? 0;
        // Phiếu Vận Chuyển
        if (vcWidthInput) vcWidthInput.value = state.settings.vcWidth || 74;
        if (vcHeightInput) vcHeightInput.value = state.settings.vcHeight || 104;
        if (vcMarginTopInput) vcMarginTopInput.value = state.settings.vcMarginTop ?? 0;
        if (vcMarginBottomInput) vcMarginBottomInput.value = state.settings.vcMarginBottom ?? 0;
        if (vcMarginLeftInput) vcMarginLeftInput.value = state.settings.vcMarginLeft ?? 0;
        if (vcMarginRightInput) vcMarginRightInput.value = state.settings.vcMarginRight ?? 0;

        if (subTab === 'general' || subTab === 'printer') {
            switchSettingsTab(subTab);
        }
    };
    window._syncSettingsUI = syncSettingsUIFromState;

    if (openBtn) {
        openBtn.addEventListener('click', () => navigateToView('settings', { subTab: 'general' }));
    }

    if (closeBtn) {
        closeBtn.addEventListener('click', () => {
            if (state.isSettingsOverlayOpen) {
                closeSettingsOverlay();
            } else {
                navigateToView('home');
            }
        });
    }

    // Nhấn vùng tối nền ngoài cửa sổ Cài Đặt (khi mở dạng popup) -> đóng popup
    if (modal) {
        modal.addEventListener('click', (e) => {
            if (state.isSettingsOverlayOpen && e.target === modal) {
                closeSettingsOverlay();
            }
        });
    }

    // Công tắc gạt Tìm kiếm máy in kiểu danh sách Wi-Fi
    const toggleScan = document.getElementById('toggle-scan-printer');
    const scanContainer = document.getElementById('scan-wifi-container');
    const scanList = document.getElementById('scan-printers-list');
    const scanLoading = document.getElementById('scan-loading-indicator');
    const scanSubtitle = document.getElementById('scan-status-subtitle');

    const renderPrinterList = (printers) => {
        if (!scanList) return;
        scanList.innerHTML = '';
        if (!printers || printers.length === 0) {
            scanList.innerHTML = `
                <div class="text-[11px] text-[#556b82] py-2.5 text-center bg-[#f5f7f9] rounded-[2px] border border-dashed border-[#bfc7ce]">
                    Không tìm thấy máy in nào trên mạng LAN.<br>
                    <span class="text-[10px] text-[#7b8b9c]">Kiểm tra nguồn máy in và kết nối cùng lớp mạng.</span>
                </div>`;
            return;
        }

        printers.forEach(ip => {
            const isSelected = state.settings.ip === ip && state.settings.connected;
            const item = document.createElement('div');
            item.className = `flex items-center justify-between px-2.5 py-1.5 rounded-[2px] border cursor-pointer ${isSelected
                ? 'border-[#0a6ed1] bg-[#eaf3fc] text-[#1d2d3e]'
                : 'border-[#c1c8d0] bg-white hover:bg-[#f5f7f9] text-[#1d2d3e]'
                }`;

            item.innerHTML = `
                <div>
                    <div class="text-xs font-bold font-mono">${ip}</div>
                    <div class="text-[10px] text-[#556b82]">Port 9100 — Máy in LAN</div>
                </div>
                <div class="text-[11px] font-bold ${isSelected ? 'text-[#107e3e]' : 'text-[#0a6ed1]'}">
                    ${isSelected ? '✓ Đã kết nối' : 'Kết nối'}
                </div>
            `;

            item.addEventListener('click', () => {
                ipInput.value = ip;
                state.settings.ip = ip;
                state.settings.connected = true;
                localStorage.setItem('printer_ip', ip);
                localStorage.setItem('printer_connected', 'true');
                updateHeaderStatus();
                renderPrinterList(printers);
                showToast(`Đã kết nối với máy in ${ip}!`);
            });

            scanList.appendChild(item);
        });
    };

    let printerScanSeq = 0;

    if (toggleScan) {
        toggleScan.addEventListener('change', () => {
            const mySeq = ++printerScanSeq;
            if (!toggleScan.checked) {
                if (scanLoading) scanLoading.classList.add('hidden');
                if (scanContainer) scanContainer.classList.add('hidden');
                if (scanSubtitle) scanSubtitle.textContent = 'Gạt để quét máy in trong mạng Wi-Fi';
                return;
            }

            // Gạt qua liền & hiện vòng xoay mượt ngay phía dưới — chạy hoàn toàn ngầm, không khóa chuyển view!
            if (scanContainer) scanContainer.classList.remove('hidden');
            if (scanLoading) scanLoading.classList.remove('hidden');
            if (scanSubtitle) scanSubtitle.textContent = 'Đang tìm kiếm máy in trong mạng Wi-Fi...';
            if (scanList) {
                scanList.innerHTML = `
                    <div class="py-3 px-2 flex flex-col items-center justify-center gap-1.5 bg-[#f5f7f9] rounded-[2px] border border-[#d5dbe1]">
                        <div class="w-5 h-5 border-2 border-[#0a6ed1] border-t-transparent rounded-full animate-spin"></div>
                        <span class="text-[11px] font-semibold text-[#354a5f]">Đang tìm máy in trên mạng LAN...</span>
                    </div>`;
            }

            const port = parseInt(portInput.value, 10) || 9100;

            (async () => {
                let found = [];
                try {
                    const scanned = await scanPrintersAsync(port);
                    if (Array.isArray(scanned)) {
                        found = [...scanned];
                    }
                } catch (e) {
                    console.warn('Lỗi quét máy in:', e);
                }

                if (mySeq !== printerScanSeq || !toggleScan.checked) return;

                // Kiểm tra song song IP máy in đã lưu / 192.168.1.211 (không khóa UI)
                const candidateIps = ['192.168.1.211'];
                const savedIp = (ipInput?.value || localStorage.getItem('printer_ip') || '').trim();
                if (savedIp && savedIp !== '192.168.1.200' && !candidateIps.includes(savedIp)) {
                    candidateIps.push(savedIp);
                }

                const missingCandidates = candidateIps.filter(c => !found.includes(c));
                if (missingCandidates.length > 0 && hasNativeDirectPrinter()) {
                    await Promise.all(missingCandidates.map(async (testIp) => {
                        try {
                            await checkPrinterConnectionAsync(testIp, port);
                            if (!found.includes(testIp)) found.unshift(testIp);
                        } catch (_) { }
                    }));
                } else if (missingCandidates.length > 0 && !hasNativeDirectPrinter()) {
                    // Môi trường Web máy tính (không có socket native): hiển thị sẵn IP cấu hình để test UI
                    missingCandidates.forEach(c => { if (!found.includes(c)) found.push(c); });
                }

                if (mySeq !== printerScanSeq || !toggleScan.checked) return;
                if (scanLoading) scanLoading.classList.add('hidden');

                if (found.length > 0) {
                    if (scanSubtitle) scanSubtitle.textContent = `Tìm thấy ${found.length} máy in khả dụng`;
                    if (ipInput) ipInput.value = found[0];
                    state.settings.ip = found[0];
                    state.settings.connected = true;
                    localStorage.setItem('printer_ip', found[0]);
                    localStorage.setItem('printer_connected', 'true');
                    updateHeaderStatus();
                    renderPrinterList(found);
                } else {
                    if (scanSubtitle) scanSubtitle.textContent = 'Không tìm thấy máy in nào';
                    renderPrinterList([]);
                }
            })();
        });
    }

    if (checkConnBtn) {
        checkConnBtn.addEventListener('click', () => {
            const ip = ipInput.value.trim();
            const port = parseInt(portInput.value, 10) || 9100;
            if (!ip) {
                showToast("Vui lòng nhập địa chỉ IP máy in để kiểm tra!", true);
                return;
            }
            if (!hasNativeDirectPrinter()) {
                showToast("Kiểm tra kết nối LAN hoạt động trên App Android.", false);
                return;
            }

            showToast(`Đang kiểm tra ${ip}:${port}...`);
            checkPrinterConnectionAsync(ip, port)
                .then(() => {
                    state.settings.connected = true;
                    localStorage.setItem('printer_connected', 'true');
                    updateHeaderStatus();
                    showToast(`✓ Đã kết nối máy in ${ip}:${port}`);
                })
                .catch(e => {
                    state.settings.connected = false;
                    localStorage.setItem('printer_connected', 'false');
                    updateHeaderStatus();
                    showToast(formatPrinterError(e, ip), true);
                });
        });
    }

    const runTestPrint = (tabKind = null) => {
        saveAllSettingsFromUI(true);
        const ip = ipInput.value.trim() || state.settings.ip || localStorage.getItem('printer_ip');
        const port = parseInt(portInput.value.trim() || state.settings.port || '9100', 10);
        if (!ip) {
            showToast("Vui lòng nhập địa chỉ IP máy in!", true);
            return;
        }

        const isVcTab = tabKind ? (tabKind === 'vc') : Boolean(secVc && !secVc.classList.contains('hidden'));

        if (isVcTab) {
            const testBlock = {
                ma_nx: "DO-2026-TEST-001",
                nganh: "TEST",
                yeu_cau: "Nguyễn Văn Test",
                muc_dich: "In thử kiểm tra phiếu vận chuyển máy in",
                guiText: "Kho WHB4 - Kiểm tra mẫu phiếu vận chuyển",
                slText: "1 Kiện"
            };

            if (hasNativeDirectPrinter()) {
                showToast(`Đang gửi in thử Phiếu VC (${ip})...`);
                const parts = generateShippingTsplParts(testBlock, 1, 1);
                const tspl = assembleTsplPayload(parts);
                sendToPrinterAsync(ip, port, tspl)
                    .then(() => {
                        state.settings.connected = true;
                        localStorage.setItem('printer_connected', 'true');
                        updateHeaderStatus();
                        showToast(`✓ Đã in thử Phiếu VC (${ip})`);
                        playSuccessSoundAndVibrate();
                    })
                    .catch(err => {
                        state.settings.connected = false;
                        localStorage.setItem('printer_connected', 'false');
                        updateHeaderStatus();
                        showToast(formatPrinterError(err, ip), true);
                    });
                return;
            }

            const labelArea = document.getElementById('label-area');
            if (labelArea) {
                setPrintPageSize(`${state.settings.vcWidth || 74}mm`, `${state.settings.vcHeight || 104}mm`);
                applyPrinterMargins();
                labelArea.innerHTML = generateSingleShippingLabelHtml(testBlock);
                document.body.classList.add('printing-labels', 'printing-shipping');
                setTimeout(() => {
                    window.print();
                    document.body.classList.remove('printing-labels', 'printing-shipping');
                    labelArea.innerHTML = '';
                    playSuccessSoundAndVibrate();
                    showToast("Đã mở lệnh in thử Phiếu Vận Chuyển!");
                }, 200);
            }
            return;
        }

        const isLargeTemTab = tabKind ? (tabKind === 'large') : Boolean(secTemLarge && !secTemLarge.classList.contains('hidden'));
        const isCodeTemTab = tabKind ? (tabKind === 'code') : Boolean(secTemCode && !secTemCode.classList.contains('hidden'));
        const testItem = {
            _forceTemplateType: isCodeTemTab ? 'code' : (isLargeTemTab ? 'large' : 'small'),
            ma_vt: "TEST-365B",
            ten_vt: "Vật tư in thử kiểm tra máy in 365B",
            lot: "LOT-TEST-202612",
            date: "31/12/2026",
            tray: "K01",
            ton_cuoi: 10,
            quy_cach: 6,
            dong_goi: "Hộp"
        };

        if (hasNativeDirectPrinter()) {
            showToast(`Đang gửi in thử Tem (${ip})...`);
            const tspl = generateTsplCommand(testItem, null, true, 1);
            sendToPrinterAsync(ip, port, tspl)
                .then(() => {
                    state.settings.connected = true;
                    localStorage.setItem('printer_connected', 'true');
                    updateHeaderStatus();
                    showToast(`✓ Đã in thử Tem (${ip})`);
                    playSuccessSoundAndVibrate();
                })
                .catch(err => {
                    state.settings.connected = false;
                    localStorage.setItem('printer_connected', 'false');
                    updateHeaderStatus();
                    showToast(formatPrinterError(err, ip), true);
                });
            return;
        }

        const labelArea = document.getElementById('label-area');
        if (labelArea) {
            const testSpec = getEffectiveLabelSpec(testItem, null);
            setPrintPageSize(`${testSpec.widthMm}mm`, `${testSpec.heightMm}mm`);
            applyPrinterMargins(testSpec.widthMm, testSpec.heightMm, testSpec.templateType);
            labelArea.innerHTML = generateLabelHTML(testItem, null, true);
            document.body.classList.add('printing-labels');
            setTimeout(() => {
                window.print();
                document.body.classList.remove('printing-labels');
                labelArea.innerHTML = '';
                playSuccessSoundAndVibrate();
                showToast("Đã mở lệnh in thử Tem Vật Tư!");
            }, 200);
        }
    };

    if (testPrintBtns && testPrintBtns.length > 0) {
        testPrintBtns.forEach(btn => {
            btn.addEventListener('click', () => runTestPrint(btn.dataset.testTab || null));
        });
    }
    if (legacyTestPrintBtn) {
        legacyTestPrintBtn.addEventListener('click', () => runTestPrint(null));
    }

    updateHeaderStatus();
}

// Định dạng hiển thị Tồn Kho theo quy cách 2 cấp (cấp ngoài + cấp nhỏ nếu có) từ bảng san_pham
function formatTonKhoDisplay(tonCuoi, dongGoi, quyCach, dongGoiNho = null, quyCachNho = null) {
    const ton = Number(tonCuoi) || 0;
    const dg = String(dongGoi || '').trim();
    if (!dg || ton <= 0) return `${ton}`;

    const qcNum = (quyCach === null || quyCach === undefined || String(quyCach).trim() === '')
        ? 1
        : Number(quyCach);
    const qc = (!isNaN(qcNum) && qcNum > 0) ? qcNum : 1;

    // Quy cách trống hoặc <= 1: hiển thị thẳng "10 Hộp"
    if (qc <= 1) {
        return `${ton} ${dg}`;
    }

    const dgNho = String(dongGoiNho || '').trim() || 'Hộp';
    const qcNhoNum = (quyCachNho === null || quyCachNho === undefined || String(quyCachNho).trim() === '') ? 0 : Number(quyCachNho);
    const hasInner = !isNaN(qcNhoNum) && qcNhoNum > 0 && qcNhoNum < qc;

    const fullOuter = Math.floor(ton / qc);
    let rem = Number((ton - fullOuter * qc).toFixed(4));
    let fullInner = 0;
    if (hasInner && rem > 0) {
        fullInner = Math.floor(rem / qcNhoNum);
        rem = Number((rem - fullInner * qcNhoNum).toFixed(4));
    }

    const parts = [];
    if (fullOuter > 0) parts.push(`${fullOuter} ${dg}`);
    if (fullInner > 0) parts.push(`${fullInner} ${dgNho}`);
    if (rem > 0 && parts.length > 0) parts.push(`${rem}`);
    if (parts.length > 0) {
        return `${ton} (${parts.join(' + ')})`;
    }
    return `${ton}`;
}

// Định dạng HTML Tồn Kho theo cài đặt chung: Tên (2 Thùng + 1 Hộp + 5) hoặc Icon (2 [thùng] + 1 [hộp] + 5)
function formatTonKhoDisplayHtml(tonCuoi, dongGoi, quyCach, dongGoiNho = null, quyCachNho = null) {
    if (state.settings && state.settings.specDisplayMode === 'text') {
        return escapeHtmlAttr(formatTonKhoDisplay(tonCuoi, dongGoi, quyCach, dongGoiNho, quyCachNho));
    }
    const ton = Number(tonCuoi) || 0;
    const dg = String(dongGoi || '').trim();
    if (!dg || ton <= 0) return `${ton}`;

    const qcNum = (quyCach === null || quyCach === undefined || String(quyCach).trim() === '')
        ? 1
        : Number(quyCach);
    const qc = (!isNaN(qcNum) && qcNum > 0) ? qcNum : 1;
    const iconHtml = `<span class="inline-flex items-center align-middle mx-0.5" title="${escapeHtmlAttr(dg)}">${getPackagingIconSvg(dg, 'w-3.5 h-3.5')}</span>`;

    if (qc <= 1) {
        return `<span class="inline-flex items-center">${ton}${iconHtml}</span>`;
    }

    const dgNho = String(dongGoiNho || '').trim() || 'Hộp';
    const qcNhoNum = (quyCachNho === null || quyCachNho === undefined || String(quyCachNho).trim() === '') ? 0 : Number(quyCachNho);
    const hasInner = !isNaN(qcNhoNum) && qcNhoNum > 0 && qcNhoNum < qc;

    const fullOuter = Math.floor(ton / qc);
    let rem = Number((ton - fullOuter * qc).toFixed(4));
    let fullInner = 0;
    if (hasInner && rem > 0) {
        fullInner = Math.floor(rem / qcNhoNum);
        rem = Number((rem - fullInner * qcNhoNum).toFixed(4));
    }

    const parts = [];
    if (fullOuter > 0) parts.push(`${fullOuter}${iconHtml}`);
    if (fullInner > 0) {
        const innerIconHtml = `<span class="inline-flex items-center align-middle mx-0.5 text-[#107e3e]" title="${escapeHtmlAttr(dgNho)}">${getPackagingIconSvg(dgNho, 'w-3.5 h-3.5')}</span>`;
        parts.push(`${fullInner}${innerIconHtml}`);
    }
    if (rem > 0 && parts.length > 0) parts.push(`${rem}`);
    if (parts.length > 0) {
        return `<span class="inline-flex items-center">${ton}&nbsp;(${parts.join('+&nbsp;')})</span>`;
    }
    return `${ton}`;
}

// Tải dữ liệu Tồn Kho từ Supabase (kèm nối 100% dong_goi, quy_cach từ bảng san_pham theo đúng danh sách ma_vt - không bị cắt giới hạn 1000 dòng của Supabase!)
async function fetchTonKhoData() {
    try {
        // 1. Tải đầy đủ ton_kho_update (tự động phân trang nếu vượt 1000 dòng)
        let tkRows = [];
        let from = 0;
        const pageStep = 1000;
        while (true) {
            const { data, error } = await sb
                .from('ton_kho_update')
                .select('*')
                .order('ma_vt', { ascending: true })
                .range(from, from + pageStep - 1);
            if (error) throw error;
            if (!data || data.length === 0) break;
            tkRows = tkRows.concat(data);
            if (data.length < pageStep) break;
            from += pageStep;
        }

        // 2. Gom toàn bộ ma_vt duy nhất có trong Tồn Kho và truy vấn chính xác theo .in('ma_vt', ...)
        //    Tránh hoàn toàn lỗi Supabase giới hạn 1000 dòng/request khiến các mã phía sau (vd 1961) bị thiếu dong_goi/quy_cach!
        const uniqueMaVts = Array.from(new Set(
            tkRows.map(r => String(r.ma_vt || '').trim()).filter(Boolean)
        ));

        const specMap = new Map();
        if (uniqueMaVts.length > 0) {
            const chunkSize = 150;
            const chunks = [];
            for (let i = 0; i < uniqueMaVts.length; i += chunkSize) {
                chunks.push(uniqueMaVts.slice(i, i + chunkSize));
            }
            const spResults = await Promise.all(
                chunks.map(chunk =>
                    sb.from('san_pham')
                        .select('ma_vt, ten_vt, nganh, phu_trach, dong_goi, quy_cach, dong_goi_nho, quy_cach_nho, url_hinh_anh')
                        .in('ma_vt', chunk)
                )
            );
            spResults.forEach(res => {
                if (!res.error && Array.isArray(res.data)) {
                    res.data.forEach(sp => {
                        const key = String(sp.ma_vt || '').trim().toUpperCase();
                        if (key) {
                            specMap.set(key, {
                                dong_goi: (sp.dong_goi !== null && sp.dong_goi !== undefined && String(sp.dong_goi).trim() !== '') ? String(sp.dong_goi).trim() : null,
                                quy_cach: (sp.quy_cach !== null && sp.quy_cach !== undefined && String(sp.quy_cach).trim() !== '') ? Number(sp.quy_cach) : null,
                                dong_goi_nho: (sp.dong_goi_nho !== null && sp.dong_goi_nho !== undefined && String(sp.dong_goi_nho).trim() !== '') ? String(sp.dong_goi_nho).trim() : null,
                                quy_cach_nho: (sp.quy_cach_nho !== null && sp.quy_cach_nho !== undefined && String(sp.quy_cach_nho).trim() !== '') ? Number(sp.quy_cach_nho) : null,
                                phu_trach: (sp.phu_trach !== null && sp.phu_trach !== undefined && String(sp.phu_trach).trim() !== '') ? String(sp.phu_trach).trim() : null,
                                nganh: (sp.nganh !== null && sp.nganh !== undefined && String(sp.nganh).trim() !== '') ? String(sp.nganh).trim() : null,
                                url_hinh_anh: (sp.url_hinh_anh !== null && sp.url_hinh_anh !== undefined && String(sp.url_hinh_anh).trim() !== '') ? String(sp.url_hinh_anh).trim() : null
                            });
                        }
                    });
                }
            });
        }

        state.tonKhoList = tkRows.map(row => {
            const key = String(row.ma_vt || '').trim().toUpperCase();
            const spec = specMap.get(key);
            const rowDg = (row.dong_goi !== null && row.dong_goi !== undefined && String(row.dong_goi).trim() !== '') ? String(row.dong_goi).trim() : null;
            const rowQc = (row.quy_cach !== null && row.quy_cach !== undefined && String(row.quy_cach).trim() !== '') ? Number(row.quy_cach) : null;
            const rowPt = (row.phu_trach !== null && row.phu_trach !== undefined && String(row.phu_trach).trim() !== '') ? String(row.phu_trach).trim() : null;
            const rowNg = (row.nganh !== null && row.nganh !== undefined && String(row.nganh).trim() !== '') ? String(row.nganh).trim() : null;
            return {
                ...row,
                dong_goi: spec ? spec.dong_goi : rowDg,
                quy_cach: spec ? spec.quy_cach : rowQc,
                dong_goi_nho: spec ? spec.dong_goi_nho : (row.dong_goi_nho || null),
                quy_cach_nho: spec ? spec.quy_cach_nho : (row.quy_cach_nho ?? null),
                phu_trach: rowPt || (spec ? spec.phu_trach : '') || '',
                nganh: rowNg || (spec ? spec.nganh : '') || '',
                url_hinh_anh: spec ? spec.url_hinh_anh : (row.url_hinh_anh || null)
            };
        });

        const totalItemsBadge = document.getElementById('total-items-badge');
        if (totalItemsBadge) totalItemsBadge.textContent = state.tonKhoList.length;
        const loadingEl = document.getElementById('loading-state');
        if (loadingEl) loadingEl.classList.add('hidden');
        updateHomeTilesUI();
        renderQuickViewsStrip();

        // Chỉ hiện container Tồn Kho và render khi thực sự đang ở view Tồn Kho!
        if (state.currentView === 'ton-kho') {
            const containerTk = document.getElementById('container-ton-kho');
            if (containerTk) containerTk.classList.remove('hidden');
            filterData();
        } else if (state.currentView === 'stocktake' && typeof refreshStocktakeAfterTonKhoUpdate === 'function') {
            refreshStocktakeAfterTonKhoUpdate();
        }
    } catch (err) {
        console.error("Lỗi tải tồn kho:", err);
        showToast("Không thể tải tồn kho: " + err.message, true);
    }
}

// Tải dữ liệu Đơn Hàng từ Supabase
async function fetchDonHangData() {
    try {
        const { data, error } = await sb
            .from('don_hang')
            .select('*')
            .order('thoi_gian', { ascending: false })
            .order('created_at', { ascending: false })
            .limit(500);

        if (error) throw error;
        state.donHangList = data || [];
        const badge = document.getElementById('total-orders-badge');
        if (badge) badge.textContent = state.donHangList.length;
        updateHomeTilesUI();
        renderQuickViewsStrip();
        await loadOrderCounts();
        if (state.currentView === 'don-hang' && !state.isViewingOrderDetail) {
            filterData();
        }
    } catch (err) {
        console.warn("Lỗi tải đơn hàng theo thoi_gian, thử tải không sắp xếp:", err);
        try {
            const { data: fallbackData, error: err2 } = await sb.from('don_hang').select('*').limit(500);
            if (err2) throw err2;
            state.donHangList = fallbackData || [];
            const badge = document.getElementById('total-orders-badge');
            if (badge) badge.textContent = state.donHangList.length;
            updateHomeTilesUI();
            renderQuickViewsStrip();
            await loadOrderCounts();
            if (state.currentView === 'don-hang' && !state.isViewingOrderDetail) {
                filterData();
            }
        } catch (fallbackErr) {
            console.error("Lỗi tải đơn hàng:", fallbackErr);
            showToast("Lỗi tải đơn hàng: " + fallbackErr.message, true);
        }
    }
}

// Tải số lượng mã vật tư và số tem đã in theo từng đơn hàng
async function loadOrderCounts() {
    if (!state.donHangList || state.donHangList.length === 0) return;
    const maKhoList = state.donHangList.map(d => d.ma_kho).filter(Boolean);
    if (maKhoList.length === 0) return;

    try {
        const { data: ctData, error } = await sb
            .from('chi_tiet')
            .select('ma_kho, is_printed')
            .in('ma_kho', maKhoList);

        if (!error && ctData) {
            const counts = {};
            ctData.forEach(r => {
                if (!r.ma_kho) return;
                if (!counts[r.ma_kho]) counts[r.ma_kho] = { total: 0, printed: 0 };
                counts[r.ma_kho].total += 1;
                if (r.is_printed) counts[r.ma_kho].printed += 1;
            });
            state.orderCounts = counts;
            updateHomeTilesUI();
            if (state.currentView === 'don-hang' && !state.isViewingOrderDetail) {
                renderDonHangCards();
            }
        }
    } catch (err) {
        console.warn("Lỗi tải số liệu tem đơn hàng:", err);
    }
}

// Sắp xếp LOT trong cùng 1 mã VT:
// 1. Trên cùng: Còn hạn — tăng dần số ngày còn (HSD gần nhất lên trước)
// 2. Phía dưới còn hạn: Hết hạn còn tồn (ton_cuoi > 0)
// 3. Dưới cùng: Hết hạn hết tồn (ton_cuoi <= 0)
function getTonKhoSortMeta(item) {
    const ton = Number(item.ton_cuoi) || 0;
    const normTt = normalizeSearchText(item.tinh_trang);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let parsedDate = null;
    if (item.date) {
        const parts = String(item.date).trim().split('/');
        if (parts.length === 3) {
            const d = parseInt(parts[0], 10);
            const m = parseInt(parts[1], 10);
            const y = parseInt(parts[2], 10);
            if (!isNaN(d) && !isNaN(m) && !isNaN(y)) {
                parsedDate = new Date(y, m - 1, d);
                parsedDate.setHours(0, 0, 0, 0);
            }
        }
    }

    const isExpired = normTt.includes('het han') || normTt.includes('qua han') || (parsedDate !== null && parsedDate < today);
    let tier = 0; // 0 = còn hạn (tăng dần số ngày còn), 1 = hết hạn còn tồn, 2 = hết hạn hết tồn
    if (isExpired) {
        tier = ton > 0 ? 1 : 2;
    }

    const timeVal = parsedDate ? parsedDate.getTime() : Number.MAX_SAFE_INTEGER;
    return { tier, timeVal };
}

function compareTonKhoItems(a, b) {
    const maA = String(a.ma_vt || '').trim();
    const maB = String(b.ma_vt || '').trim();
    const maCmp = maA.localeCompare(maB, 'vi', { numeric: true });
    if (maCmp !== 0) return maCmp;

    const metaA = getTonKhoSortMeta(a);
    const metaB = getTonKhoSortMeta(b);
    if (metaA.tier !== metaB.tier) return metaA.tier - metaB.tier;
    if (metaA.timeVal !== metaB.timeVal) return metaA.timeVal - metaB.timeVal;
    return String(a.lot || '').localeCompare(String(b.lot || ''), 'vi', { numeric: true });
}

// Tách Mã VT khi người dùng quét mã QR đầy đủ (chứa Mã VT + LOT + Date) ở ô tìm kiếm Tồn Kho -> hiển thị đủ mọi LOT của Mã VT đó
function resolveScannedMaVtFromTonKhoQuery(rawQuery) {
    const q = String(rawQuery || '').trim();
    if (!q) return null;
    const norm = q.toUpperCase().replace(/\s+/g, '');
    const normDateUnified = norm.replace(/[\/\-]/g, '.');
    const list = state.tonKhoList || [];
    if (list.length === 0) return null;

    // 1. Khớp chính xác ma_vach hoặc getCodeLotExp (chỉ tính là QR đầy đủ khi chuỗi dài hơn mã VT trần)
    // Kèm biến thể ghép từ ma_vt + lot + date (chuẩn dấu hoặc không dấu phân cách)
    for (let i = 0; i < list.length; i++) {
        const it = list[i];
        const mv = String(it.ma_vt || '').trim();
        const mvNorm = mv.toUpperCase().replace(/\s+/g, '');
        if (!mvNorm || norm.length <= mvNorm.length) continue;
        const maVachNorm = String(it.ma_vach || '').trim().toUpperCase().replace(/\s+/g, '');
        const qrNorm = getCodeLotExp(it).toUpperCase().replace(/\s+/g, '');
        const lotNorm = String(it.lot || '').trim().toUpperCase().replace(/\s+/g, '');
        const dateNorm = String(it.date || '').trim().toUpperCase().replace(/\s+/g, '');
        const dateUnified = dateNorm.replace(/[\/\-]/g, '.');
        const dateDigits = dateNorm.replace(/[.\/\-]/g, '');
        const combinedDots = `${mvNorm}${lotNorm}${dateUnified}`;
        const combinedPlain = `${mvNorm}${lotNorm}${dateDigits}`;
        const isExactQr = (maVachNorm && (maVachNorm === norm || maVachNorm.replace(/[\/\-]/g, '.') === normDateUnified))
            || (qrNorm && (qrNorm === norm || qrNorm.replace(/[\/\-]/g, '.') === normDateUnified))
            || (combinedDots.length > mvNorm.length && combinedDots === normDateUnified)
            || (combinedPlain.length > mvNorm.length && combinedPlain === norm)
            || (lotNorm && `${mvNorm}${lotNorm}` === norm);
        if (isExactQr) return mv;
    }

    // 2. Trường hợp quét QR có kèm Date của một LOT chưa có/hết trong danh sách tồn -> khớp tiền tố Mã VT dài nhất trước phần ngày
    const dateMatch = norm.match(/(?:0?[1-9]|[12]\d|3[01])[.\/\-](?:0?[1-9]|1[0-2])[.\/\-]\d{2,4}|\d{4}[.\/\-](?:0?[1-9]|1[0-2])[.\/\-](?:0?[1-9]|[12]\d|3[01])/);
    if (dateMatch && dateMatch.index > 0) {
        const prefixBeforeDate = norm.slice(0, dateMatch.index);
        const uniqueMaVts = [];
        const seen = new Set();
        for (let i = 0; i < list.length; i++) {
            const mv = String(list[i].ma_vt || '').trim();
            const key = mv.toUpperCase().replace(/\s+/g, '');
            if (key && !seen.has(key)) {
                seen.add(key);
                uniqueMaVts.push({ mv, key });
            }
        }
        uniqueMaVts.sort((a, b) => b.key.length - a.key.length);
        for (let i = 0; i < uniqueMaVts.length; i++) {
            const entry = uniqueMaVts[i];
            if (prefixBeforeDate.length >= entry.key.length && prefixBeforeDate.startsWith(entry.key) && norm.length > entry.key.length) {
                return entry.mv;
            }
        }
    }

    return null;
}

// Lọc dữ liệu theo từ khóa tìm kiếm & bộ lọc (Tồn Kho / Danh Sách Đơn Hàng / Chi Tiết Đơn Hàng)
function filterData() {
    if (state.currentView !== 'ton-kho' && state.currentView !== 'don-hang') return;
    const kw = (document.getElementById('input-search').value || '').trim();
    const emptyState = document.getElementById('empty-state');

    if (state.activeTab === 'ton-kho') {
        const f = state.tonKhoFilters || {};
        const stockGt0 = state.settings.tonKhoStockMode === 'gt0';
        const dateValidOnly = state.settings.tonKhoDateMode === 'valid';
        const scannedMaVt = resolveScannedMaVtFromTonKhoQuery(kw);
        const scannedMaVtKey = scannedMaVt ? scannedMaVt.toUpperCase() : '';
        state.filteredTonKho = state.tonKhoList.filter(item => {
            if (stockGt0 && (Number(item.ton_cuoi) || 0) <= 0) return false;
            if (dateValidOnly && getTonKhoSortMeta(item).tier > 0) return false;
            if (f.nganh && String(item.nganh || '').trim() !== f.nganh) return false;
            if (f.phu_trach && String(item.phu_trach || '').trim() !== f.phu_trach) return false;
            if (f.tinh_trang && String(item.tinh_trang || '').trim() !== f.tinh_trang) return false;
            if (!kw) return true;
            if (scannedMaVtKey) {
                return String(item.ma_vt || '').trim().toUpperCase() === scannedMaVtKey;
            }
            return matchesFullTextSearch([
                item.ma_vt,
                item.ten_vt,
                item.lot,
                item.date,
                item.tray,
                item.ma_vach,
                item.nganh,
                item.phu_trach,
                item.tinh_trang,
                item.note,
                item.ton_cuoi,
                item.dong_goi,
                item.quy_cach
            ], kw);
        }).sort(compareTonKhoItems);
        updateTonKhoFilterButtonUI();
        renderTonKhoCards();
        if (emptyState) emptyState.classList.toggle('hidden', state.filteredTonKho.length > 0);
    } else if (state.isViewingOrderDetail && state.activeOrderDh) {
        // Đang trong Chi Tiết Đơn Hàng -> lọc ngay danh sách vật tư của đơn này
        if (emptyState) emptyState.classList.add('hidden');
        renderOrderDetailItems(state.activeOrderDh, state.currentOrderItems || []);
    } else {
        const curStatus = state.orderStatusFilter || 'all';
        const curType = state.orderTypeFilter || 'all';
        state.filteredDonHang = state.donHangList.filter(item => {
            // 1. Lọc theo trạng thái xử lý giống App chính (Mã NX kết thúc '-' = Đang xử lý)
            if (curStatus === 'pending' && !isOrderPending(item)) return false;
            if (curStatus === 'done' && isOrderPending(item)) return false;

            // 2. Lọc theo loại đơn phụ thuộc (Xuất / Nhập / Return)
            if (curType !== 'all' && getOrderTypeMeta(item).key !== curType) return false;

            return matchesOrderSearchKeyword(item, kw);
        });
        setFilterDropdownUI();
        renderDonHangCards();
        if (emptyState) emptyState.classList.toggle('hidden', state.filteredDonHang.length > 0);
    }
}

// Cập nhật giao diện thanh phân trang gọn gàng dưới đáy
function updatePaginationControls(currentPageCount = 0) {
    const bar = document.getElementById('pagination-bar');
    if (!bar) return;

    // Nếu đang xem chi tiết đơn hàng thì ẩn phân trang
    const detailView = document.getElementById('view-order-detail');
    if (detailView && !detailView.classList.contains('hidden')) {
        bar.classList.add('hidden');
        return;
    }

    const isTonKho = state.activeTab === 'ton-kho';
    const totalItems = isTonKho ? state.filteredTonKho.length : state.filteredDonHang.length;

    // Ẩn nếu không có dữ liệu nào
    if (totalItems === 0) {
        bar.classList.add('hidden');
        return;
    }

    bar.classList.remove('hidden');

    const totalPages = Math.max(1, Math.ceil(totalItems / state.pageSize));
    let currentPage = isTonKho ? state.tonKhoPage : state.donHangPage;
    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;

    if (isTonKho) state.tonKhoPage = currentPage;
    else state.donHangPage = currentPage;

    const btnSel = document.getElementById('btn-pagination-select');
    const lblPage = document.getElementById('lbl-pagination-page');
    const totalPagesEl = document.getElementById('pagination-page-total');
    const countDisplayEl = document.getElementById('pagination-count-display');
    const prevBtn = document.getElementById('btn-page-prev');
    const nextBtn = document.getElementById('btn-page-next');

    if (lblPage) lblPage.textContent = String(currentPage);
    if (totalPagesEl) totalPagesEl.textContent = String(totalPages);
    if (btnSel) {
        btnSel.dataset.curPage = String(currentPage);
        btnSel.dataset.totalPages = String(totalPages);
        btnSel.disabled = totalPages <= 1;
    }

    // Hiển thị số lượng hiển thị trên 1 trang trên tổng số (ví dụ: 50/392)
    if (countDisplayEl) {
        const countOnThisPage = currentPageCount > 0 ? currentPageCount : Math.min(state.pageSize, totalItems);
        countDisplayEl.textContent = `${countOnThisPage}/${totalItems}`;
    }

    if (prevBtn) prevBtn.disabled = (currentPage <= 1);
    if (nextBtn) nextBtn.disabled = (currentPage >= totalPages);
}

// Helper dùng chung cho droplist chọn trang của App (xổ lên trên, không bị tràn màn hình)
function renderAppDropupPageMenu(menuEl, currentPage, totalPages, onPickPage) {
    if (!menuEl) return;
    const total = Math.max(1, parseInt(totalPages, 10) || 1);
    const cur = Math.min(total, Math.max(1, parseInt(currentPage, 10) || 1));
    menuEl.innerHTML = Array.from({ length: total }, (_, i) => i + 1).map(p => {
        const isSel = p === cur;
        return `<button type="button" class="app-page-opt w-full px-2.5 py-1.5 text-center font-mono text-xs ${isSel ? 'bg-[#0a6ed1] text-white font-bold' : 'text-[#1d2d3e] hover:bg-[#eaf3fc]'}" data-page="${p}">${p}</button>`;
    }).join('');
    menuEl.classList.remove('hidden');
    menuEl.querySelectorAll('.app-page-opt').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            menuEl.classList.add('hidden');
            const picked = parseInt(btn.dataset.page, 10) || 1;
            if (onPickPage) onPickPage(picked);
        });
    });
    const activeBtn = menuEl.querySelector(`[data-page="${cur}"]`);
    if (activeBtn) {
        try { activeBtn.scrollIntoView({ block: 'nearest' }); } catch (_) { }
    }
}

// Bộ phát âm thanh Web Audio công suất lớn cho loa nhỏ máy PDA
let _sharedAppAudioCtx = null;

function getAppAudioContext() {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        if (!_sharedAppAudioCtx || _sharedAppAudioCtx.state === 'closed') {
            _sharedAppAudioCtx = new AudioCtx();
        }
        if (_sharedAppAudioCtx.state === 'suspended' && typeof _sharedAppAudioCtx.resume === 'function') {
            _sharedAppAudioCtx.resume().catch(() => { });
        }
        return _sharedAppAudioCtx;
    } catch (_) {
        return null;
    }
}

if (typeof document !== 'undefined' && document.addEventListener) {
    const _unlockAppAudio = () => {
        try {
            const ctx = getAppAudioContext();
            if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
                ctx.resume().catch(() => { });
            }
        } catch (_) { }
    };
    ['pointerdown', 'touchstart', 'keydown'].forEach(ev => {
        document.addEventListener(ev, _unlockAppAudio, { once: true, passive: true });
    });
}

function getAppSoundGainMultiplier() {
    const vol = (typeof state !== 'undefined' && state.settings && state.settings.soundVolume) ? state.settings.soundVolume : 'max';
    if (vol === 'off') return 0;
    if (vol === 'medium') return 0.55;
    if (vol === 'loud') return 0.88;
    return 1.35;
}

function playAppToneSequence(notes) {
    try {
        const mult = getAppSoundGainMultiplier();
        if (mult <= 0 || !Array.isArray(notes) || notes.length === 0) return;
        const ctx = getAppAudioContext();
        if (!ctx) return;

        let outNode = ctx.destination;
        if (typeof ctx.createDynamicsCompressor === 'function') {
            try {
                const comp = ctx.createDynamicsCompressor();
                if (comp.threshold && typeof comp.threshold.setValueAtTime === 'function') {
                    comp.threshold.setValueAtTime(-6, ctx.currentTime);
                    comp.knee.setValueAtTime(6, ctx.currentTime);
                    comp.ratio.setValueAtTime(12, ctx.currentTime);
                    comp.attack.setValueAtTime(0.002, ctx.currentTime);
                    comp.release.setValueAtTime(0.05, ctx.currentTime);
                }
                comp.connect(ctx.destination);
                outNode = comp;
            } catch (_) {
                outNode = ctx.destination;
            }
        }

        const baseTime = ctx.currentTime || 0;
        notes.forEach(n => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            const t0 = baseTime + (n.startOffset || 0);
            const dur = Math.max(0.05, n.duration || 0.12);
            const peakGain = Math.min(1.35, Math.max(0.05, (n.peak || 0.9) * mult));

            osc.type = n.type || 'square';
            osc.frequency.setValueAtTime(n.freq || 2000, t0);
            if (n.endFreq && n.endFreq !== n.freq) {
                osc.frequency.exponentialRampToValueAtTime(n.endFreq, t0 + dur * 0.85);
            }

            gain.gain.setValueAtTime(peakGain, t0);
            gain.gain.setValueAtTime(peakGain, t0 + dur * 0.72);
            gain.gain.exponentialRampToValueAtTime(0.008, t0 + dur);

            osc.connect(gain);
            gain.connect(outNode);
            osc.start(t0);
            osc.stop(t0 + dur + 0.015);
        });
    } catch (e) {
        console.warn("Beep audio error:", e);
    }
}

// Âm thanh bíp & Rung khi in thành công
function playSuccessSoundAndVibrate() {
    try {
        if (navigator.vibrate) {
            navigator.vibrate([60, 40, 60]);
        }
    } catch (e) {
        console.warn("Vibrate error:", e);
    }
    playAppToneSequence([
        { type: 'square', freq: 1950, startOffset: 0, duration: 0.095, peak: 0.90 },
        { type: 'square', freq: 2750, startOffset: 0.095, duration: 0.155, peak: 0.98 }
    ]);
}

// Tính năng Vuốt xuống để làm mới (Pull-to-Refresh)
// Tính năng vuốt qua lại (Swipe Left / Swipe Right) để chuyển giữa 2 tab Tồn Kho & Theo Đơn Hàng
function initSwipeTabs() {
    let touchStartX = 0;
    let touchStartY = 0;
    let touchStartTime = 0;
    let isSwiping = false;

    window.addEventListener('touchstart', (e) => {
        // Chỉ nhận 1 ngón tay
        if (e.touches.length !== 1) return;

        // Chỉ hỗ trợ vuốt chuyển nhanh khi thanh 2 view nhanh đang bật và đang đứng ở 1 trong 2 view đó
        if (!state.settings.showQuickTabs || state.currentView === 'home') return;
        const v1 = state.settings.quickView1 || 'ton-kho';
        const v2 = state.settings.quickView2 || 'don-hang';
        if (v1 === v2 || (state.currentView !== v1 && state.currentView !== v2)) return;

        // Không xử lý vuốt đổi tab khi đang ở trong chi tiết đơn hàng
        const detailView = document.getElementById('view-order-detail');
        if (detailView && !detailView.classList.contains('hidden')) return;

        // Không xử lý khi các modal overlay đang hiển thị
        if (hasAnyBlockingOverlayOpen()) return;

        // Bỏ qua nếu chạm vào ô input, textarea, select hoặc button
        const target = e.target;
        if (target && target.closest('input, textarea, select, button, #custom-dropdown-container, .no-swipe')) {
            return;
        }

        const x = e.touches[0].clientX;
        // Bỏ qua vùng sát 2 mép màn hình (< 25px hoặc > width - 25px) để không xung đột với cử chỉ Back của Android
        if (x < 25 || x > window.innerWidth - 25) return;

        touchStartX = x;
        touchStartY = e.touches[0].clientY;
        touchStartTime = Date.now();
        isSwiping = true;
    }, { passive: true });

    window.addEventListener('touchmove', (e) => {
        if (!isSwiping) return;
        const currentY = e.touches[0].clientY;
        // Nếu người dùng đang cuộn dọc rõ rệt thì hủy cờ swipe ngang
        if (Math.abs(currentY - touchStartY) > 50) {
            isSwiping = false;
        }
    }, { passive: true });

    window.addEventListener('touchend', (e) => {
        if (!isSwiping) return;
        isSwiping = false;

        const touchEndX = e.changedTouches[0].clientX;
        const touchEndY = e.changedTouches[0].clientY;
        const deltaX = touchEndX - touchStartX;
        const deltaY = touchEndY - touchStartY;
        const deltaTime = Date.now() - touchStartTime;

        // Kiểm tra điều kiện vuốt ngang:
        // 1. Khoảng cách ngang tối thiểu >= 50px
        // 2. Độ dịch chuyển ngang vượt trội so với độ dịch chuyển dọc (ít nhất 1.4 lần)
        // 3. Thời gian thao tác < 600ms
        if (Math.abs(deltaX) >= 50 && Math.abs(deltaX) > Math.abs(deltaY) * 1.4 && deltaTime < 600) {
            const v1 = state.settings.quickView1 || 'ton-kho';
            const v2 = state.settings.quickView2 || 'don-hang';
            if (deltaX < 0) {
                // Vuốt từ phải qua trái -> sang View nhanh 2
                if (state.currentView === v1 && v2 !== v1) {
                    if (navigator.vibrate) navigator.vibrate(25);
                    navigateToView(v2);
                }
            } else {
                // Vuốt từ trái qua phải -> sang View nhanh 1
                if (state.currentView === v2 && v1 !== v2) {
                    if (navigator.vibrate) navigator.vibrate(25);
                    navigateToView(v1);
                }
            }
        }
    }, { passive: true });
}

function initPullToRefresh() {
    // Đã gộp thao tác đồng bộ ngầm vào nút biểu tượng Wi-Fi / tốc độ mạng trên Header để tránh vuốt nhầm khi cuộn danh sách
    const indicator = document.getElementById('pull-refresh-indicator');
    if (indicator) indicator.classList.add('hidden');
}

// Khởi tạo bộ lọc Tồn Kho (Ngành, Phụ Trách, Tình Trạng — dữ liệu lấy trực tiếp từ ton_kho_update)
function initTonKhoFilterEvents() {
    const wrap = document.getElementById('filter-tonkho-wrap');
    const btn = document.getElementById('btn-tonkho-filter');
    const popover = document.getElementById('tonkho-filter-popover');
    const resetBtn = document.getElementById('btn-tk-filter-reset');
    const closeBtn = document.getElementById('btn-tk-filter-close');
    if (!wrap || !btn || !popover) return;

    const filterConfigs = [
        { key: 'nganh', btnId: 'btn-tk-filter-nganh', menuId: 'menu-tk-filter-nganh', lblId: 'lbl-tk-filter-nganh' },
        { key: 'phu_trach', btnId: 'btn-tk-filter-phutrach', menuId: 'menu-tk-filter-phutrach', lblId: 'lbl-tk-filter-phutrach' },
        { key: 'tinh_trang', btnId: 'btn-tk-filter-tinhtrang', menuId: 'menu-tk-filter-tinhtrang', lblId: 'lbl-tk-filter-tinhtrang' }
    ];

    const getUniqueValues = (field) => {
        const set = new Set();
        (state.tonKhoList || []).forEach(item => {
            const val = String(item[field] || '').trim();
            if (val) set.add(val);
        });
        return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
    };

    const renderSubmenu = (cfg) => {
        const menuEl = document.getElementById(cfg.menuId);
        if (!menuEl) return;
        const currentVal = (state.tonKhoFilters && state.tonKhoFilters[cfg.key]) || '';
        const options = [''].concat(getUniqueValues(cfg.key));

        menuEl.innerHTML = options.map(val => {
            const isSelected = val === currentVal;
            const displayLabel = val || 'Tất cả';
            return `
                <button type="button"
                    class="tk-filter-opt w-full px-2.5 py-1.5 text-left text-xs flex items-center justify-between gap-2 ${isSelected ? 'bg-[#eaf3fc] text-[#0854a0] font-bold' : 'text-[#1d2d3e] hover:bg-[#f2f6fa]'}"
                    data-val="${escapeHtmlAttr(val)}">
                    <span class="truncate">${escapeHtmlAttr(displayLabel)}</span>
                    ${isSelected ? '<svg class="w-3.5 h-3.5 text-[#0a6ed1] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"/></svg>' : ''}
                </button>
            `;
        }).join('');

        menuEl.querySelectorAll('.tk-filter-opt').forEach(optBtn => {
            optBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                state.tonKhoFilters[cfg.key] = optBtn.dataset.val || '';
                state.tonKhoPage = 1;
                menuEl.classList.add('hidden');
                updateTonKhoFilterButtonUI();
                filterData();
            });
        });
    };

    filterConfigs.forEach(cfg => {
        const triggerBtn = document.getElementById(cfg.btnId);
        const menuEl = document.getElementById(cfg.menuId);
        if (!triggerBtn || !menuEl) return;

        triggerBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const wasHidden = menuEl.classList.contains('hidden');
            closeAllTonKhoFilterSubmenus();
            if (wasHidden) {
                renderSubmenu(cfg);
                menuEl.classList.remove('hidden');
            }
        });
    });

    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        // Nếu nút Lọc đang sáng đỏ (đang lọc hoặc đang tìm kiếm) -> ấn phát là xóa lọc + xóa tìm kiếm ngay!
        if (isTonKhoFilterOrSearchActive()) {
            clearTonKhoFiltersAndSearch(true);
            return;
        }
        const willOpen = popover.classList.contains('hidden');
        closeAllTonKhoFilterSubmenus();
        if (willOpen) {
            updateTonKhoFilterButtonUI();
            popover.classList.remove('hidden');
        } else {
            popover.classList.add('hidden');
        }
    });

    if (resetBtn) {
        resetBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            clearTonKhoFiltersAndSearch(true);
        });
    }

    if (closeBtn) {
        closeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            closeAllTonKhoFilterSubmenus();
            popover.classList.add('hidden');
        });
    }

    document.addEventListener('click', (e) => {
        if (!wrap.contains(e.target)) {
            closeAllTonKhoFilterSubmenus();
            popover.classList.add('hidden');
        }
    });
}

// Khởi tạo bộ lọc Đơn Hàng (Trạng thái + Loại đơn phụ thuộc nhau) & Chi Tiết Đơn (Đã in / Chưa in)
function initOrderStatusFilter() {
    const btn = document.getElementById('btn-filter-dropdown');
    const menu = document.getElementById('filter-dropdown-menu');
    const chevron = document.getElementById('filter-dropdown-chevron');
    const options = document.querySelectorAll('.filter-opt-btn');
    const statusBtns = document.querySelectorAll('.dh-status-opt-btn');
    const typeBtns = document.querySelectorAll('.dh-type-opt-btn');
    const resetBtn = document.getElementById('btn-dh-filter-reset');
    const closeBtn = document.getElementById('btn-dh-filter-close');

    if (!btn || !menu) return;

    const toggleMenu = (open) => {
        const isOpen = open !== undefined ? open : menu.classList.contains('hidden');
        if (isOpen) {
            setFilterDropdownUI();
            menu.classList.remove('hidden');
            if (chevron) chevron.style.transform = 'rotate(180deg)';
        } else {
            menu.classList.add('hidden');
            if (chevron) chevron.style.transform = 'rotate(0deg)';
        }
    };

    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        // Nếu menu đang đóng và đang có lọc / tìm kiếm -> ấn 1 chạm xóa sạch lọc ngay; ngược lại bật/tắt popover
        if (menu.classList.contains('hidden') && isOrderFilterOrSearchActive()) {
            clearOrderFiltersAndSearch(true);
            return;
        }
        toggleMenu();
    });

    // Đóng khi click ngoài
    document.addEventListener('click', (e) => {
        if (!menu.contains(e.target) && !btn.contains(e.target)) {
            toggleMenu(false);
        }
    });

    // Bộ lọc Chi Tiết Đơn Hàng (Đã in / Chưa in)
    options.forEach(opt => {
        opt.addEventListener('click', (e) => {
            e.stopPropagation();
            const status = opt.dataset.status;
            state.detailStatusFilter = status;
            setFilterDropdownUI(status);
            toggleMenu(false);
            filterData();
        });
    });

    // Bộ lọc Danh Sách Đơn Hàng: Trạng thái (Tất cả / Đang xử lý / Đã xử lý) — phụ thuộc Loại đơn
    statusBtns.forEach(b => {
        b.addEventListener('click', (e) => {
            e.stopPropagation();
            const nextStatus = b.dataset.orderStatus || 'all';
            state.orderStatusFilter = (state.orderStatusFilter === nextStatus && nextStatus !== 'all') ? 'all' : nextStatus;
            state.donHangPage = 1;
            filterData();
        });
    });

    // Bộ lọc Danh Sách Đơn Hàng: Loại đơn (Tất cả / Xuất / Nhập / Return) — phụ thuộc Trạng thái
    typeBtns.forEach(b => {
        b.addEventListener('click', (e) => {
            e.stopPropagation();
            const nextType = b.dataset.orderType || 'all';
            state.orderTypeFilter = (state.orderTypeFilter === nextType && nextType !== 'all') ? 'all' : nextType;
            state.donHangPage = 1;
            filterData();
        });
    });

    if (resetBtn) {
        resetBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            clearOrderFiltersAndSearch(true);
        });
    }

    if (closeBtn) {
        closeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleMenu(false);
            setTimeout(() => focusActiveViewInput(), 40);
        });
    }
}

// Khởi tạo các sự kiện phân trang (Droplist của App xổ lên trên)
function initPagination() {
    const prevBtn = document.getElementById('btn-page-prev');
    const nextBtn = document.getElementById('btn-page-next');
    const btnSel = document.getElementById('btn-pagination-select');
    const menuEl = document.getElementById('menu-pagination-page');

    if (prevBtn) {
        prevBtn.addEventListener('click', () => {
            if (menuEl) menuEl.classList.add('hidden');
            if (state.activeTab === 'ton-kho') {
                if (state.tonKhoPage > 1) {
                    state.tonKhoPage -= 1;
                    renderTonKhoCards();
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                }
            } else {
                if (state.donHangPage > 1) {
                    state.donHangPage -= 1;
                    renderDonHangCards();
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                }
            }
        });
    }

    if (nextBtn) {
        nextBtn.addEventListener('click', () => {
            if (menuEl) menuEl.classList.add('hidden');
            if (state.activeTab === 'ton-kho') {
                const totalPages = Math.max(1, Math.ceil(state.filteredTonKho.length / state.pageSize));
                if (state.tonKhoPage < totalPages) {
                    state.tonKhoPage += 1;
                    renderTonKhoCards();
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                }
            } else {
                const totalPages = Math.max(1, Math.ceil(state.filteredDonHang.length / state.pageSize));
                if (state.donHangPage < totalPages) {
                    state.donHangPage += 1;
                    renderDonHangCards();
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                }
            }
        });
    }

    if (btnSel && menuEl) {
        btnSel.addEventListener('click', (e) => {
            e.stopPropagation();
            if (!menuEl.classList.contains('hidden')) {
                menuEl.classList.add('hidden');
                return;
            }
            const cur = parseInt(btnSel.dataset.curPage || '1', 10) || 1;
            const total = parseInt(btnSel.dataset.totalPages || '1', 10) || 1;
            renderAppDropupPageMenu(menuEl, cur, total, (page) => {
                if (state.activeTab === 'ton-kho') {
                    state.tonKhoPage = page;
                    renderTonKhoCards();
                } else {
                    state.donHangPage = page;
                    renderDonHangCards();
                }
                window.scrollTo({ top: 0, behavior: 'smooth' });
            });
        });

        document.addEventListener('click', (e) => {
            if (!menuEl.classList.contains('hidden') && !menuEl.contains(e.target) && !btnSel.contains(e.target)) {
                menuEl.classList.add('hidden');
            }
        });
    }
}

// Đổi màu ngày HSD tự động theo số ngày còn lại (dùng cho thẻ Tồn Kho & Chi Tiết Vật Tư)
function getTonKhoDateColorMeta(dateStr, tinhTrang = '') {
    const raw = String(dateStr || '').trim();
    if (raw) {
        let parsed = null;
        let m = /^(\d{1,2})[\/\.](\d{1,2})[\/\.](\d{4})$/.exec(raw);
        if (m) {
            const d = parseInt(m[1], 10);
            const mo = parseInt(m[2], 10);
            const y = parseInt(m[3], 10);
            const dt = new Date(y, mo - 1, d);
            if (dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d) {
                dt.setHours(0, 0, 0, 0);
                parsed = dt;
            }
        } else if (/^(\d{4})-(\d{1,2})-(\d{1,2})$/.test(raw)) {
            m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(raw);
            const y = parseInt(m[1], 10);
            const mo = parseInt(m[2], 10);
            const d = parseInt(m[3], 10);
            const dt = new Date(y, mo - 1, d);
            if (dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d) {
                dt.setHours(0, 0, 0, 0);
                parsed = dt;
            }
        }
        if (parsed) {
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const daysLeft = Math.round((parsed.getTime() - today.getTime()) / 86400000);
            if (daysLeft <= 0) {
                return {
                    colorCls: 'text-[#bb0000]',
                    daysLeft,
                    title: daysLeft === 0 ? 'Hết hạn hôm nay' : `Đã hết hạn ${Math.abs(daysLeft)} ngày`
                };
            }
            if (daysLeft <= 30) {
                return { colorCls: 'text-[#ea580c]', daysLeft, title: `Còn ${daysLeft} ngày` };
            }
            if (daysLeft <= 90) {
                return { colorCls: 'text-[#ca8a04]', daysLeft, title: `Còn ${daysLeft} ngày` };
            }
            if (daysLeft <= 180) {
                return { colorCls: 'text-[#0854a0]', daysLeft, title: `Còn ${daysLeft} ngày` };
            }
            return { colorCls: 'text-[#107e3e]', daysLeft, title: `Còn ${daysLeft} ngày` };
        }
    }
    const norm = normalizeSearchText(tinhTrang);
    if (!norm) return { colorCls: 'text-[#556b82]', daysLeft: null, title: '' };
    if (norm.includes('het han') || norm.includes('qua han')) return { colorCls: 'text-[#bb0000]', daysLeft: null, title: tinhTrang };
    if (norm.includes('1-30') || norm.includes('1 - 30') || norm.includes('sap het')) return { colorCls: 'text-[#ea580c]', daysLeft: null, title: tinhTrang };
    if (norm.includes('can date') || norm.includes('31-90') || norm.includes('duoi')) return { colorCls: 'text-[#ca8a04]', daysLeft: null, title: tinhTrang };
    return { colorCls: 'text-[#107e3e]', daysLeft: null, title: tinhTrang };
}

// Render danh sách Thẻ Tồn Kho (Chuẩn app bán hàng / KiotViet - nút gọn gàng tối ưu icon, có phân trang & chọn nhiều để in)
function renderTonKhoCards() {
    const container = document.getElementById('container-ton-kho');
    if (!container) return;

    if (state.filteredTonKho.length === 0) {
        container.innerHTML = '';
        updatePaginationControls();
        return;
    }

    const totalPages = Math.max(1, Math.ceil(state.filteredTonKho.length / state.pageSize));
    if (state.tonKhoPage > totalPages) state.tonKhoPage = totalPages;
    if (state.tonKhoPage < 1) state.tonKhoPage = 1;

    const startIndex = (state.tonKhoPage - 1) * state.pageSize;
    const pageItems = state.filteredTonKho.slice(startIndex, startIndex + state.pageSize);

    const headerStrip = `
        <div class="erp-list-header px-2 py-1 bg-[#e8ecef] border-b border-[#bfc7ce] flex items-center justify-between gap-2 text-[9px] sm:text-[10px] font-bold text-[#354a5f] uppercase tracking-normal sm:tracking-wide">
            <span class="truncate">Mã VT · Khay / Lô — HSD</span>
            <span class="shrink-0">Tồn / Thao Tác</span>
        </div>
    `;

    const rowsHtml = pageItems.map((item, idx) => {
        const itemKey = item.id !== undefined && item.id !== null ? String(item.id) : (item.ma_vt + '___' + (item.lot || '') + '___' + (item.tray || ''));
        const isSelected = state.selectedTonKhoIds && state.selectedTonKhoIds.has(itemKey);
        const isOutOfStock = (item.ton_cuoi || 0) <= 0;
        const dateMeta = getTonKhoDateColorMeta(item.date, item.tinh_trang);
        const tonDisplayHtml = formatTonKhoDisplayHtml(item.ton_cuoi, item.dong_goi, item.quy_cach, item.dong_goi_nho, item.quy_cach_nho);
        const tonDisplayTitle = formatTonKhoDisplay(item.ton_cuoi, item.dong_goi, item.quy_cach, item.dong_goi_nho, item.quy_cach_nho);
        const rowBg = isSelected
            ? 'bg-[#ddebfa] border-l-[3px] border-l-[#0a6ed1]'
            : (idx % 2 === 1 ? 'bg-[#f7f9fa] hover:bg-[#eaf3fc]' : 'bg-white hover:bg-[#eaf3fc]');

        // Chỉ hiển thị ô tick vuông khi chế độ chọn (state.isSelectionModeTk) được bật
        const checkboxHtml = state.isSelectionModeTk ? `
            <div class="card-checkbox-wrap-tk flex items-center justify-center pr-1 cursor-pointer flex-shrink-0" data-item-key="${escapeHtmlAttr(itemKey)}" title="Chọn vật tư này">
                <input type="checkbox" class="chk-select-tk w-4 h-4 accent-[#0a6ed1] rounded-[1px] cursor-pointer pointer-events-none" ${isSelected ? 'checked' : ''}>
            </div>
        ` : '';

        return `
            <div class="card-ton-kho px-2.5 py-1.5 flex items-center gap-2 transition-colors ${state.isSelectionModeTk ? 'cursor-pointer select-none' : ''} ${rowBg}" data-item-key="${escapeHtmlAttr(itemKey)}">
                ${checkboxHtml}
                <div class="flex-1 min-w-0">
                    <div class="flex items-center justify-between gap-2 mb-0.5">
                        <div class="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
                            <span class="font-mono font-bold text-[13px] text-[#0854a0] tracking-tight shrink-0">${escapeHtmlAttr(item.ma_vt || 'Chưa có mã')}</span>
                            ${item.tray ? `<span class="text-[#9aa5b1] text-[10px] shrink-0">·</span><span class="font-mono text-[11px] font-bold text-[#1d2d3e] truncate">${escapeHtmlAttr(item.tray)}</span>` : ''}
                        </div>
                        <span class="font-mono text-[11px] font-bold shrink-0 inline-flex items-center gap-0.5 ${isOutOfStock ? 'text-[#bb0000]' : 'text-[#107e3e]'}" title="Tồn: ${escapeHtmlAttr(tonDisplayTitle)}">TỒN:&nbsp;${tonDisplayHtml}</span>
                    </div>

                    <!-- Hàng 2 & 3 bên trái + 2 Icon thao tác bên phải -->
                    <div class="flex items-center justify-between gap-2">
                        <div class="flex-1 min-w-0">
                            <p class="text-[11px] text-[#1d2d3e] line-clamp-1 mb-0.5 leading-snug">${escapeHtmlAttr(item.ten_vt || '—')}</p>
                            <div class="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[#556b82] font-mono">
                                <span>LOT:<strong class="text-[#1d2d3e] ml-0.5" title="${escapeHtmlAttr(item.lot || '')}">${escapeHtmlAttr(formatLotDisplay(item.lot, 5))}</strong></span>
                                <span>HSD:<strong class="${dateMeta.colorCls} ml-0.5" title="${escapeHtmlAttr(dateMeta.title)}">${escapeHtmlAttr(item.date || '—')}</strong></span>
                            </div>
                        </div>

                        <!-- Icon Con Mắt (Xem/Sửa) & Icon In Tem phẳng kiểu SAP ERP -->
                        <div class="flex items-center gap-1 flex-shrink-0">
                            <button type="button" class="btn-edit-tonkho erp-btn w-7 h-7 flex items-center justify-center p-0" data-page-index="${idx}" title="Xem chi tiết">
                                <svg class="w-4 h-4 text-[#0a6ed1]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path>
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path>
                                </svg>
                            </button>
                            <button type="button" class="btn-open-print erp-btn w-7 h-7 flex items-center justify-center p-0" data-page-index="${idx}" title="In tem">
                                <svg class="w-3.5 h-3.5 text-[#354a5f]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"></path>
                                </svg>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    container.innerHTML = `${headerStrip}<div class="divide-y divide-[#dde2e7]">${rowsHtml}</div>`;

    // Bắt sự kiện trên từng thẻ Tồn Kho
    container.querySelectorAll('.card-ton-kho').forEach(card => {
        const itemKey = card.dataset.itemKey;

        // 1. Chạm vào ô checkbox
        const chkWrap = card.querySelector('.card-checkbox-wrap-tk');
        if (chkWrap) {
            chkWrap.addEventListener('click', (e) => {
                e.stopPropagation();
                e.preventDefault();
                toggleSelectTonKho(itemKey);
            });
        }

        // 2. Ấn giữ lâu (Long-press)
        let pressTimer = null;
        let didLongPress = false;
        let startX = 0;
        let startY = 0;

        const startLongPress = (e) => {
            if (e.target && e.target.closest('.btn-open-print, .btn-edit-tonkho')) return;
            didLongPress = false;
            if (e.touches && e.touches.length > 0) {
                startX = e.touches[0].clientX;
                startY = e.touches[0].clientY;
            } else {
                startX = e.clientX || 0;
                startY = e.clientY || 0;
            }
            pressTimer = setTimeout(() => {
                didLongPress = true;
                if (navigator.vibrate) {
                    try { navigator.vibrate(60); } catch (ex) { }
                }
                state.isSelectionModeTk = true;
                toggleSelectTonKho(itemKey, true);
            }, 380);
        };

        const cancelLongPress = () => {
            if (pressTimer) {
                clearTimeout(pressTimer);
                pressTimer = null;
            }
        };

        card.addEventListener('touchstart', startLongPress, { passive: true });
        card.addEventListener('touchmove', (e) => {
            if (!pressTimer) return;
            if (e.touches && e.touches.length > 0) {
                const moveDist = Math.hypot(e.touches[0].clientX - startX, e.touches[0].clientY - startY);
                if (moveDist > 12) cancelLongPress();
            }
        }, { passive: true });
        card.addEventListener('touchend', (e) => {
            cancelLongPress();
            if (didLongPress) {
                e.preventDefault();
                e.stopPropagation();
            }
        });
        card.addEventListener('touchcancel', cancelLongPress);
        card.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            e.stopPropagation();
        });

        // 3. Click khi đang ở chế độ chọn
        card.addEventListener('click', (e) => {
            if (e.target.closest('.btn-open-print') || e.target.closest('.btn-edit-tonkho') || e.target.closest('.card-checkbox-wrap-tk')) {
                return;
            }
            if (state.isSelectionModeTk) {
                e.preventDefault();
                toggleSelectTonKho(itemKey);
            }
        });

        // 4. Click nút Sửa Khay
        const editBtn = card.querySelector('.btn-edit-tonkho');
        if (editBtn) {
            editBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                const idx = parseInt(editBtn.dataset.pageIndex, 10);
                const item = pageItems[idx];
                if (item) openEditTonKhoModal(item);
            });
        }

        // 5. Click nút In Tem
        const printBtn = card.querySelector('.btn-open-print');
        if (printBtn) {
            printBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                const idx = parseInt(printBtn.dataset.pageIndex, 10);
                const item = pageItems[idx];
                if (item) openPrintModal(item);
            });
        }
    });

    updatePaginationControls(pageItems.length);
}

// =========================================================================
// DANH MỤC ĐÓNG GÓI + ICON TƯƠNG ỨNG & DIALOG SỬA TỒN KHO (KHAY + QUY CÁCH)
// =========================================================================
const PACKAGING_UNIT_PRESETS = [
    'Hộp', 'Thùng', 'Kiện', 'Khay', 'Lốc', 'Bao', 'Bọc',
    'Gói', 'Túi', 'Bịch', 'Vỉ', 'Tép', 'Típ', 'Ống', 'Chai', 'Lọ', 'Hũ', 'Lon', 'Can', 'Bình',
    'Cái', 'Chiếc', 'Cây', 'Thanh', 'Que', 'Kim', 'Sợi', 'Dây', 'Đôi', 'Cặp', 'Bộ', 'Set', 'Kit', 'Máy', 'Đầu',
    'Miếng', 'Tấm', 'Tờ', 'Cuốn', 'Quyển', 'Sấp', 'Xấp', 'Tập', 'Cuộn',
    'Viên', 'Hạt', 'Cục', 'Xi-lanh', 'Mét', 'Kg', 'Gram', 'Lít', 'ml'
];

function getPackagingTypeKey(unitName) {
    const norm = normalizeSearchText(unitName).trim();
    if (!norm) return 'none';
    if (norm === 'cuon' || norm.includes('quyen')) {
        // Phân biệt Cuộn (roll) vs Cuốn (book) từ chuỗi gốc có dấu
        const lower = String(unitName || '').trim().toLowerCase();
        if (lower.includes('cuốn') || lower.includes('quyển')) return 'book';
        return 'roll';
    }
    if (norm.includes('thung') || norm.includes('kien') || norm.includes('khay') || norm.includes('bao')) return 'crate';
    if (norm.includes('hop') || norm.includes('box') || norm.includes('loc')) return 'box';
    if (norm.includes('goi') || norm.includes('tui') || norm.includes('bich') || norm.includes('boc') || norm.includes('pack') || norm.includes('pouch')) return 'pouch';
    if (norm.includes('cay') || norm.includes('thanh') || norm.includes('que') || norm.includes('kim') || norm.includes('xi-lanh') || norm.includes('xilanh') || norm.includes('dau')) return 'rod';
    if (norm.includes('soi') || norm.includes('day')) return 'thread';
    if (norm.includes('sap') || norm.includes('xap') || norm.includes('tap') || norm.includes('bo') || norm.includes('set') || norm.includes('kit')) return 'layers';
    if (norm.includes('ong') || norm.includes('tep') || norm.includes('tip') || norm.includes('ampoule')) return 'vial';
    if (norm.includes('chai') || norm.includes('lo') || norm.includes('hu') || norm.includes('lon') || norm.includes('can') || norm.includes('binh') || norm.includes('lit') || norm === 'ml') return 'bottle';
    if (norm.includes('vi') || norm.includes('vien') || norm.includes('hat')) return 'blister';
    if (norm.includes('mieng') || norm.includes('tam') || norm === 'to') return 'sheet';
    if (norm.includes('doi') || norm.includes('cap')) return 'pair';
    if (norm.includes('may')) return 'device';
    if (norm === 'kg' || norm.includes('gram') || norm === 'g') return 'weight';
    if (norm.includes('met') || norm === 'cm') return 'roll';
    return 'piece';
}

// Icon đĩa mềm Lưu dùng thống nhất trên toàn bộ nút Lưu / Xác nhận
function getSaveFloppyIconSvg(sizeClass = 'w-4 h-4') {
    return `<svg class="${sizeClass}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"></path><polyline stroke-linecap="round" stroke-linejoin="round" stroke-width="2" points="17 21 17 13 7 13 7 21"></polyline><polyline stroke-linecap="round" stroke-linejoin="round" stroke-width="2" points="7 3 7 8 15 8"></polyline></svg>`;
}

function getPackagingIconSvg(unitName, cls = 'w-3.5 h-3.5') {
    const type = getPackagingTypeKey(unitName);
    switch (type) {
        case 'none':
            return `<svg class="${cls} text-[#89919a]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 12H4"/></svg>`;
        case 'box':
            return `<svg class="${cls}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/></svg>`;
        case 'crate':
            return `<svg class="${cls}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4"/></svg>`;
        case 'pouch':
            return `<svg class="${cls}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"/></svg>`;
        case 'rod':
            return `<svg class="${cls}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 5L5 19M15 5h4v4M8 12l4 4"/></svg>`;
        case 'thread':
            return `<svg class="${cls}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 17c3-6 5-10 8-10s5 10 8 4"/></svg>`;
        case 'book':
            return `<svg class="${cls}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 19.5A2.5 2.5 0 016.5 17H20M4 19.5V5a2 2 0 012-2h14v18H6.5A2.5 2.5 0 014 19.5z"/></svg>`;
        case 'layers':
            return `<svg class="${cls}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg>`;
        case 'roll':
            return `<svg class="${cls}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" stroke-width="2"/><circle cx="12" cy="12" r="3" stroke-width="2"/></svg>`;
        case 'vial':
            return `<svg class="${cls}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 3h6m-5 0v13a2 2 0 104 0V3M9 10h6"/></svg>`;
        case 'bottle':
            return `<svg class="${cls}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 3h6m-5 0v4l-3 4v8a2 2 0 002 2h6a2 2 0 002-2v-8l-3-4V3"/></svg>`;
        case 'blister':
            return `<svg class="${cls}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="2" stroke-width="2"/><circle cx="9" cy="9" r="1.5" fill="currentColor"/><circle cx="15" cy="9" r="1.5" fill="currentColor"/><circle cx="9" cy="15" r="1.5" fill="currentColor"/><circle cx="15" cy="15" r="1.5" fill="currentColor"/></svg>`;
        case 'sheet':
            return `<svg class="${cls}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 3h7l5 5v13a1 1 0 01-1 1H7a1 1 0 01-1-1V4a1 1 0 011-1z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 3v5h5"/></svg>`;
        case 'pair':
            return `<svg class="${cls}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="9" cy="12" r="4.5" stroke-width="2"/><circle cx="15" cy="12" r="4.5" stroke-width="2"/></svg>`;
        case 'device':
            return `<svg class="${cls}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="1.5" stroke-width="2"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 20h8m-4-4v4"/></svg>`;
        case 'weight':
            return `<svg class="${cls}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 19h12l-1.5-10h-9L6 19zm3.5-10a2.5 2.5 0 115 0"/></svg>`;
        default:
            return `<svg class="${cls}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A2 2 0 013 12V7a4 4 0 014-4z"/></svg>`;
    }
}

function getAllDongGoiOptions(query = '') {
    const seen = new Set();
    const list = [];
    const add = (val) => {
        const v = String(val || '').trim();
        if (!v) return;
        const k = v.toLowerCase();
        if (!seen.has(k)) {
            seen.add(k);
            list.push(v);
        }
    };
    PACKAGING_UNIT_PRESETS.forEach(add);
    (state.tonKhoList || []).forEach(r => add(r.dong_goi));
    if (typeof newOrderState !== 'undefined' && Array.isArray(newOrderState.sanPhamList)) {
        newOrderState.sanPhamList.forEach(sp => add(sp.dong_goi));
    }
    const q = (query || '').trim();
    return q ? list.filter(v => matchesFullTextSearch([v], q)) : list;
}

const editTonKhoImgState = {
    file: null,
    removed: false,
    origUrl: ''
};

function openImageLightbox(url) {
    if (!url) return;
    const box = document.getElementById('modal-image-lightbox');
    const img = document.getElementById('image-lightbox-img');
    if (!box || !img) return;
    img.src = url;
    box.classList.remove('hidden');
}

function openEditTonKhoModal(item) {
    const modal = document.getElementById('modal-edit-tonkho');
    if (!modal || !item) return;

    state.editingTonKhoItem = item;
    state.isEditTonKhoMode = false;
    state.isEditTonKhoDirty = false;

    const cachedSp = (typeof addTonKhoState !== 'undefined' && addTonKhoState.spByKey && item.ma_vt)
        ? addTonKhoState.spByKey.get(String(item.ma_vt).trim().toUpperCase())
        : null;
    const initialImgUrl = String(item.url_hinh_anh || cachedSp?.url_hinh_anh || '').trim();
    editTonKhoImgState.file = null;
    editTonKhoImgState.removed = false;
    editTonKhoImgState.origUrl = initialImgUrl;

    const maVtEl = document.getElementById('edit-tk-mavt');
    const tonEl = document.getElementById('edit-tk-ton');
    const tenVtEl = document.getElementById('edit-tk-tenvt');
    const lotEl = document.getElementById('edit-tk-lot');
    const dateEl = document.getElementById('edit-tk-date');
    const ttEl = document.getElementById('edit-tk-tinhtrang');
    const nganhEl = document.getElementById('edit-tk-nganh');
    const ptEl = document.getElementById('edit-tk-phutrach');
    const tonDauEl = document.getElementById('edit-tk-ton-dau');
    const nhapEl = document.getElementById('edit-tk-nhap');
    const xuatEl = document.getElementById('edit-tk-xuat');

    const trayInput = document.getElementById('edit-tk-tray');
    const dgInput = document.getElementById('edit-tk-dong-goi');
    const dgIcon = document.getElementById('edit-tk-dg-icon');
    const qcInput = document.getElementById('edit-tk-quy-cach');
    const dgNhoInput = document.getElementById('edit-tk-dong-goi-nho');
    const dgNhoIcon = document.getElementById('edit-tk-dg-nho-icon');
    const qcNhoInput = document.getElementById('edit-tk-quy-cach-nho');
    const noteInput = document.getElementById('edit-tk-note');
    const trayDropdown = document.getElementById('dropdown-edit-tk-tray');
    const dgDropdown = document.getElementById('dropdown-edit-tk-dong-goi');
    const dgNhoDropdown = document.getElementById('dropdown-edit-tk-dong-goi-nho');
    const imgFileInp = document.getElementById('edit-tk-img-file');
    const imgCamInp = document.getElementById('edit-tk-img-camera');
    if (imgFileInp) imgFileInp.value = '';
    if (imgCamInp) imgCamInp.value = '';

    const dateMeta = getTonKhoDateColorMeta(item.date, item.tinh_trang);
    const normTt = normalizeSearchText(item.tinh_trang);
    const ttColor = !normTt ? dateMeta.colorCls
        : (normTt.includes('het han') || normTt.includes('qua han') ? 'text-[#bb0000]'
            : (normTt.includes('can date') || normTt.includes('sap het') || normTt.includes('duoi') || normTt.includes('1-30') ? 'text-[#ea580c]' : dateMeta.colorCls));
    const isOut = (Number(item.ton_cuoi) || 0) <= 0;

    if (maVtEl) maVtEl.textContent = item.ma_vt || '—';
    if (tonEl) {
        tonEl.className = `font-mono font-bold text-xs inline-flex items-center ${isOut ? 'text-[#bb0000]' : 'text-[#107e3e]'}`;
        tonEl.innerHTML = `Tồn:&nbsp;${formatTonKhoDisplayHtml(item.ton_cuoi, item.dong_goi, item.quy_cach, item.dong_goi_nho, item.quy_cach_nho)}`;
    }
    if (tenVtEl) tenVtEl.textContent = item.ten_vt || '—';
    if (lotEl) lotEl.textContent = `LOT: ${item.lot || '—'}`;
    if (dateEl) {
        dateEl.className = `font-mono font-bold ${dateMeta.colorCls}`;
        dateEl.textContent = `HSD: ${item.date || '—'}`;
    }
    if (ttEl) {
        ttEl.className = `font-sans font-bold ${ttColor}`;
        ttEl.textContent = item.tinh_trang || '';
    }
    if (nganhEl) nganhEl.textContent = item.nganh || '—';
    if (ptEl) ptEl.textContent = item.phu_trach || '—';
    if (tonDauEl) tonDauEl.textContent = (Number(item.ton_dau) || 0).toLocaleString('vi-VN');
    if (nhapEl) nhapEl.textContent = (Number(item.nhap) || 0).toLocaleString('vi-VN');
    if (xuatEl) xuatEl.textContent = (Number(item.xuat) || 0).toLocaleString('vi-VN');

    if (trayInput) trayInput.value = item.tray || '';
    if (dgInput) dgInput.value = item.dong_goi || '';
    if (dgIcon) dgIcon.innerHTML = getPackagingIconSvg(item.dong_goi || '');
    if (qcInput) qcInput.value = (item.quy_cach !== null && item.quy_cach !== undefined && String(item.quy_cach).trim() !== '') ? item.quy_cach : '';
    if (dgNhoInput) dgNhoInput.value = item.dong_goi_nho || '';
    if (dgNhoIcon) dgNhoIcon.innerHTML = getPackagingIconSvg(item.dong_goi_nho || '');
    if (qcNhoInput) qcNhoInput.value = (item.quy_cach_nho !== null && item.quy_cach_nho !== undefined && String(item.quy_cach_nho).trim() !== '') ? item.quy_cach_nho : '';
    if (noteInput) noteInput.value = item.note || '';
    if (trayDropdown) trayDropdown.classList.add('hidden');
    if (dgDropdown) dgDropdown.classList.add('hidden');
    if (dgNhoDropdown) dgNhoDropdown.classList.add('hidden');

    if (typeof window._syncEditTonKhoImgUI === 'function') {
        window._syncEditTonKhoImgUI(initialImgUrl);
    }
    if (typeof window._syncEditTonKhoModeUI === 'function') {
        window._syncEditTonKhoModeUI(false);
    }

    modal.classList.remove('hidden');

    // Tra cứu ảnh mới nhất từ san_pham nếu item chưa có sẵn url_hinh_anh trong bộ nhớ
    if (!initialImgUrl && item.ma_vt) {
        sb.from('san_pham').select('url_hinh_anh').eq('ma_vt', item.ma_vt).maybeSingle().then(({ data }) => {
            const fetchedUrl = String(data?.url_hinh_anh || '').trim();
            if (fetchedUrl && state.editingTonKhoItem === item && !editTonKhoImgState.file && !editTonKhoImgState.removed) {
                item.url_hinh_anh = fetchedUrl;
                editTonKhoImgState.origUrl = fetchedUrl;
                if (typeof window._syncEditTonKhoImgUI === 'function') {
                    window._syncEditTonKhoImgUI(fetchedUrl);
                }
            }
        }).catch(() => { });
    }
}

function initEditTonKhoModal() {
    const modal = document.getElementById('modal-edit-tonkho');
    const titleEl = document.getElementById('edit-tk-modal-title');
    const closeBtn = document.getElementById('btn-close-edit-tonkho');
    const enableEditBtn = document.getElementById('btn-enable-edit-tonkho');
    const cancelBtn = document.getElementById('btn-cancel-edit-tonkho');
    const saveBtn = document.getElementById('btn-save-edit-tonkho');
    const imgBox = document.getElementById('edit-tk-img-box');
    const imgPreview = document.getElementById('edit-tk-img-preview');
    const imgPlaceholder = document.getElementById('edit-tk-img-placeholder');
    const imgRemoveBtn = document.getElementById('btn-edit-tk-remove-img');
    const imgActions = document.getElementById('edit-tk-img-actions');
    const imgFileInput = document.getElementById('edit-tk-img-file');
    const imgCamInput = document.getElementById('edit-tk-img-camera');
    const trayInput = document.getElementById('edit-tk-tray');
    const trayActions = document.getElementById('edit-tk-tray-actions');
    const dgInput = document.getElementById('edit-tk-dong-goi');
    const dgIcon = document.getElementById('edit-tk-dg-icon');
    const dgDropBtn = document.getElementById('btn-drop-edit-tk-dong-goi');
    const dgDropdown = document.getElementById('dropdown-edit-tk-dong-goi');
    const qcInput = document.getElementById('edit-tk-quy-cach');
    const dgNhoInput = document.getElementById('edit-tk-dong-goi-nho');
    const dgNhoIcon = document.getElementById('edit-tk-dg-nho-icon');
    const dgNhoDropBtn = document.getElementById('btn-drop-edit-tk-dong-goi-nho');
    const dgNhoDropdown = document.getElementById('dropdown-edit-tk-dong-goi-nho');
    const qcNhoInput = document.getElementById('edit-tk-quy-cach-nho');
    const noteInput = document.getElementById('edit-tk-note');
    const scanBtn = document.getElementById('btn-scan-edit-tk-tray');
    const dropBtn = document.getElementById('btn-drop-edit-tk-tray');
    const dropdown = document.getElementById('dropdown-edit-tk-tray');
    if (!modal) return;

    const syncEditImgUI = (srcUrl) => {
        const hasImg = Boolean(srcUrl);
        if (imgPreview) {
            imgPreview.src = hasImg ? srcUrl : '';
            imgPreview.classList.toggle('hidden', !hasImg);
        }
        if (imgPlaceholder) imgPlaceholder.classList.toggle('hidden', hasImg);
        if (imgRemoveBtn) imgRemoveBtn.classList.toggle('hidden', !(state.isEditTonKhoMode && hasImg));
        if (imgBox) {
            const clickableEmpty = Boolean(state.isEditTonKhoMode && !hasImg);
            imgBox.classList.toggle('border-dashed', clickableEmpty);
            imgBox.classList.toggle('border-[#0a6ed1]', clickableEmpty);
            imgBox.classList.toggle('cursor-pointer', clickableEmpty);
        }
    };
    window._syncEditTonKhoImgUI = syncEditImgUI;

    const applyEditImageFile = (file) => {
        if (!file || !file.type || !file.type.startsWith('image/')) return;
        editTonKhoImgState.file = file;
        editTonKhoImgState.removed = false;
        const reader = new FileReader();
        reader.onload = (ev) => {
            syncEditImgUI(ev.target?.result || '');
            updateEditDirtyState();
        };
        reader.readAsDataURL(file);
    };

    const getOrigValues = () => {
        const item = state.editingTonKhoItem || {};
        return {
            tray: String(item.tray || '').trim(),
            dong_goi: String(item.dong_goi || '').trim(),
            quy_cach: (item.quy_cach !== null && item.quy_cach !== undefined && String(item.quy_cach).trim() !== '') ? String(item.quy_cach).trim() : '',
            dong_goi_nho: String(item.dong_goi_nho || '').trim(),
            quy_cach_nho: (item.quy_cach_nho !== null && item.quy_cach_nho !== undefined && String(item.quy_cach_nho).trim() !== '') ? String(item.quy_cach_nho).trim() : '',
            note: String(item.note || '').trim()
        };
    };

    const syncCloseLockUI = () => {
        const locked = Boolean(state.isEditTonKhoMode && state.isEditTonKhoDirty);
        if (closeBtn) {
            closeBtn.classList.toggle('opacity-40', locked);
            closeBtn.classList.toggle('cursor-not-allowed', locked);
            closeBtn.title = locked ? 'Vui lòng bấm Lưu hoặc Hủy sửa' : 'Đóng';
        }
    };

    const updateEditDirtyState = () => {
        if (!state.isEditTonKhoMode) {
            state.isEditTonKhoDirty = false;
            syncCloseLockUI();
            return;
        }
        const orig = getOrigValues();
        const curTray = (trayInput?.value || '').trim();
        const curDg = (dgInput?.value || '').trim();
        const curQc = (qcInput?.value || '').trim();
        const curDgNho = (dgNhoInput?.value || '').trim();
        const curQcNho = (qcNhoInput?.value || '').trim();
        const curNote = (noteInput?.value || '').trim();
        const imgDirty = Boolean(editTonKhoImgState.file) || Boolean(editTonKhoImgState.removed && editTonKhoImgState.origUrl);
        state.isEditTonKhoDirty = (
            curTray !== orig.tray ||
            curDg !== orig.dong_goi ||
            curQc !== orig.quy_cach ||
            curDgNho !== orig.dong_goi_nho ||
            curQcNho !== orig.quy_cach_nho ||
            curNote !== orig.note ||
            imgDirty
        );
        syncCloseLockUI();
    };

    let trayOverwritePending = false;
    let traySnapshotForOverwrite = '';

    const clearTrayOverwriteGuard = () => {
        trayOverwritePending = false;
        traySnapshotForOverwrite = '';
    };
    window._armEditTkTrayOverwrite = (val) => {
        traySnapshotForOverwrite = String(val || '');
        trayOverwritePending = Boolean(traySnapshotForOverwrite.trim());
    };

    const focusAndSelectTrayForScan = (preserveInputMode = false) => {
        if (!trayInput || !state.isEditTonKhoMode) return;
        if (!preserveInputMode) {
            trayInput.setAttribute('inputmode', getScannerInputMode(false));
        }
        traySnapshotForOverwrite = trayInput.value || '';
        trayOverwritePending = Boolean(traySnapshotForOverwrite.trim());
        const doSelectAll = () => {
            if (!trayInput || trayInput.disabled || !state.isEditTonKhoMode) return;
            try { trayInput.focus({ preventScroll: true }); } catch (_) { trayInput.focus(); }
            try { trayInput.select(); } catch (_) { }
            try { trayInput.setSelectionRange(0, (trayInput.value || '').length); } catch (_) { }
        };
        // Gọi đồng bộ ngay trong user gesture để Android 9 WebView chắc chắn focus + tô đen toàn bộ ô Tray
        doSelectAll();
        if (!preserveInputMode) nativeHideKeyboardSoon();
        if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => {
                if (trayOverwritePending || !(trayInput.value || '')) doSelectAll();
            });
        }
        setTimeout(() => {
            if (trayOverwritePending || !(trayInput.value || '')) doSelectAll();
        }, 50);
    };

    const setEditMode = (editing) => {
        state.isEditTonKhoMode = Boolean(editing);
        if (!editing) {
            state.isEditTonKhoDirty = false;
            clearTrayOverwriteGuard();
        }

        if (titleEl) titleEl.textContent = editing ? 'Sửa Chi Tiết' : 'Chi Tiết Vật Tư';
        [trayInput, dgInput, qcInput, dgNhoInput, qcNhoInput, noteInput].forEach(el => {
            if (el) el.disabled = !editing;
        });
        if (trayActions) trayActions.classList.toggle('hidden', !editing);
        if (dgDropBtn) dgDropBtn.classList.toggle('hidden', !editing);
        if (dgNhoDropBtn) dgNhoDropBtn.classList.toggle('hidden', !editing);
        if (imgActions) imgActions.classList.toggle('hidden', !editing);
        const hasCurImg = Boolean(imgPreview && !imgPreview.classList.contains('hidden') && imgPreview.src);
        if (imgRemoveBtn) {
            imgRemoveBtn.classList.toggle('hidden', !(editing && hasCurImg));
        }
        if (imgBox) {
            const clickableEmpty = Boolean(editing && !hasCurImg);
            imgBox.classList.toggle('border-dashed', clickableEmpty);
            imgBox.classList.toggle('border-[#0a6ed1]', clickableEmpty);
            imgBox.classList.toggle('cursor-pointer', clickableEmpty);
        }
        if (enableEditBtn) enableEditBtn.classList.toggle('hidden', editing);
        if (saveBtn) saveBtn.classList.toggle('hidden', !editing);
        if (cancelBtn) cancelBtn.textContent = editing ? 'Hủy' : 'Đóng';
        if (!editing) {
            if (dropdown) dropdown.classList.add('hidden');
            if (dgDropdown) dgDropdown.classList.add('hidden');
            if (dgNhoDropdown) dgNhoDropdown.classList.add('hidden');
        }
        syncCloseLockUI();
    };
    window._syncEditTonKhoModeUI = setEditMode;

    const closeModal = (force = false) => {
        if (!force && state.isEditTonKhoMode && state.isEditTonKhoDirty) {
            showToast('Chưa lưu thay đổi', true);
            return;
        }
        modal.classList.add('hidden');
        if (dropdown) dropdown.classList.add('hidden');
        if (dgDropdown) dgDropdown.classList.add('hidden');
        if (dgNhoDropdown) dgNhoDropdown.classList.add('hidden');
        editTonKhoImgState.file = null;
        editTonKhoImgState.removed = false;
        editTonKhoImgState.origUrl = '';
        if (imgFileInput) imgFileInput.value = '';
        if (imgCamInput) imgCamInput.value = '';
        state.editingTonKhoItem = null;
        state.isEditTonKhoMode = false;
        state.isEditTonKhoDirty = false;
        syncCloseLockUI();
        setTimeout(() => focusActiveViewInput(), 80);
    };

    const getTrayOptions = (query = '') => {
        const set = new Set();
        (state.tonKhoList || []).forEach(r => {
            const t = String(r.tray || '').trim().toUpperCase();
            if (t) set.add(t);
        });
        const all = Array.from(set).sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
        const q = (query || '').trim().toUpperCase();
        return q ? all.filter(t => t.includes(q)) : all;
    };

    const getDongGoiOptions = (query = '') => {
        const seen = new Set();
        const list = [];
        const add = (val) => {
            const v = String(val || '').trim();
            if (!v) return;
            const k = v.toLowerCase();
            if (!seen.has(k)) {
                seen.add(k);
                list.push(v);
            }
        };
        PACKAGING_UNIT_PRESETS.forEach(add);
        (state.tonKhoList || []).forEach(r => add(r.dong_goi));
        if (typeof newOrderState !== 'undefined' && Array.isArray(newOrderState.sanPhamList)) {
            newOrderState.sanPhamList.forEach(sp => add(sp.dong_goi));
        }
        const q = (query || '').trim();
        return q ? list.filter(v => matchesFullTextSearch([v], q)) : list;
    };

    const renderDongGoiDropdownFor = (targetInput, targetIcon, targetDropdown, query = '', oppositeInput = null) => {
        if (!targetDropdown || !state.isEditTonKhoMode) return;
        const oppLower = (oppositeInput?.value || '').trim().toLowerCase();
        const list = getDongGoiOptions(query).filter(v => !oppLower || v.toLowerCase() !== oppLower);
        const cur = (targetInput?.value || '').trim();
        const itemsHtml = [
            `<button type="button" class="edit-tk-dg-opt w-full px-2.5 py-1.5 text-left text-xs flex items-center justify-between gap-2 ${!cur ? 'bg-[#eaf3fc] text-[#0854a0] font-bold' : 'text-[#556b82] hover:bg-[#f2f6fa]'}" data-val="">
                <span class="flex items-center gap-2">${getPackagingIconSvg('')}<span>Để trống</span></span>
                ${!cur ? '<span class="text-[#0a6ed1]">✓</span>' : ''}
            </button>`
        ].concat(list.map(v => {
            const isSel = v.toLowerCase() === cur.toLowerCase();
            return `
                <button type="button" class="edit-tk-dg-opt w-full px-2.5 py-1.5 text-left text-xs flex items-center justify-between gap-2 ${isSel ? 'bg-[#eaf3fc] text-[#0854a0] font-bold' : 'text-[#1d2d3e] hover:bg-[#f2f6fa]'}" data-val="${escapeHtmlAttr(v)}">
                    <span class="flex items-center gap-2 text-[#0a6ed1]">${getPackagingIconSvg(v)}<span class="${isSel ? 'text-[#0854a0]' : 'text-[#1d2d3e]'}">${escapeHtmlAttr(v)}</span></span>
                    ${isSel ? '<span class="text-[#0a6ed1]">✓</span>' : ''}
                </button>
            `;
        })).join('');

        targetDropdown.innerHTML = itemsHtml;
        targetDropdown.classList.remove('hidden');

        targetDropdown.querySelectorAll('.edit-tk-dg-opt').forEach(opt => {
            opt.addEventListener('click', (e) => {
                e.stopPropagation();
                const val = opt.dataset.val || '';
                if (targetInput) targetInput.value = val;
                if (targetIcon) targetIcon.innerHTML = getPackagingIconSvg(val);
                targetDropdown.classList.add('hidden');
                updateEditDirtyState();
            });
        });
    };
    const renderDongGoiDropdown = (query = '') => renderDongGoiDropdownFor(dgInput, dgIcon, dgDropdown, query, dgNhoInput);
    const renderDongGoiNhoDropdown = (query = '') => renderDongGoiDropdownFor(dgNhoInput, dgNhoIcon, dgNhoDropdown, query, dgInput);

    const renderTrayDropdown = (query = '') => {
        if (!dropdown || !state.isEditTonKhoMode) return;
        const list = getTrayOptions(query);
        if (list.length === 0) {
            dropdown.classList.add('hidden');
            return;
        }
        const cur = (trayInput?.value || '').trim();
        dropdown.innerHTML = list.map(t => {
            const isSel = t === cur;
            return `
                <button type="button" class="edit-tk-tray-opt w-full px-2.5 py-1.5 text-left text-xs font-mono flex items-center justify-between ${isSel ? 'bg-[#eaf3fc] text-[#0854a0] font-bold' : 'text-[#1d2d3e] hover:bg-[#f2f6fa]'}" data-val="${escapeHtmlAttr(t)}">
                    <span>${escapeHtmlAttr(t)}</span>
                    ${isSel ? '<span class="text-[#0a6ed1]">✓</span>' : ''}
                </button>
            `;
        }).join('');
        dropdown.classList.remove('hidden');

        dropdown.querySelectorAll('.edit-tk-tray-opt').forEach(opt => {
            opt.addEventListener('click', (e) => {
                e.stopPropagation();
                clearTrayOverwriteGuard();
                if (trayInput) trayInput.value = opt.dataset.val || '';
                dropdown.classList.add('hidden');
                updateEditDirtyState();
            });
        });
    };

    // Bấm nút Cây Bút để bật chế độ sửa -> đưa con trỏ thẳng vào ô Tray + tô đen sẵn để quét 1 phát ghi đè ngay
    if (enableEditBtn) {
        enableEditBtn.addEventListener('click', () => {
            setEditMode(true);
            focusAndSelectTrayForScan(false);
        });
    }

    if (closeBtn) closeBtn.addEventListener('click', () => closeModal(false));
    if (cancelBtn) {
        cancelBtn.addEventListener('click', () => {
            if (state.isEditTonKhoMode) {
                // Khôi phục giá trị cũ và thoát về chế độ Xem
                const orig = getOrigValues();
                if (trayInput) trayInput.value = orig.tray;
                if (dgInput) dgInput.value = orig.dong_goi;
                if (dgIcon) dgIcon.innerHTML = getPackagingIconSvg(orig.dong_goi);
                if (qcInput) qcInput.value = orig.quy_cach;
                if (dgNhoInput) dgNhoInput.value = orig.dong_goi_nho;
                if (dgNhoIcon) dgNhoIcon.innerHTML = getPackagingIconSvg(orig.dong_goi_nho);
                if (qcNhoInput) qcNhoInput.value = orig.quy_cach_nho;
                if (noteInput) noteInput.value = orig.note;
                editTonKhoImgState.file = null;
                editTonKhoImgState.removed = false;
                if (imgFileInput) imgFileInput.value = '';
                if (imgCamInput) imgCamInput.value = '';
                syncEditImgUI(editTonKhoImgState.origUrl);
                setEditMode(false);
                return;
            }
            closeModal(true);
        });
    }
    if (imgBox) {
        imgBox.addEventListener('click', () => {
            const hasImg = Boolean(imgPreview && !imgPreview.classList.contains('hidden') && imgPreview.src);
            if (hasImg) {
                openImageLightbox(imgPreview.src);
            } else if (state.isEditTonKhoMode && imgFileInput) {
                imgFileInput.click();
            }
        });
    }
    if (imgFileInput) {
        imgFileInput.addEventListener('change', (e) => {
            if (!state.isEditTonKhoMode) return;
            const f = e.target.files && e.target.files[0];
            e.target.value = '';
            if (f) applyEditImageFile(f);
        });
    }
    if (imgCamInput) {
        imgCamInput.addEventListener('change', (e) => {
            if (!state.isEditTonKhoMode) return;
            const f = e.target.files && e.target.files[0];
            e.target.value = '';
            if (f) applyEditImageFile(f);
        });
    }
    if (imgRemoveBtn) {
        imgRemoveBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!state.isEditTonKhoMode) return;
            editTonKhoImgState.file = null;
            editTonKhoImgState.removed = true;
            if (imgFileInput) imgFileInput.value = '';
            if (imgCamInput) imgCamInput.value = '';
            syncEditImgUI('');
            updateEditDirtyState();
        });
    }
    modal.addEventListener('paste', (e) => {
        if (modal.classList.contains('hidden') || !state.isEditTonKhoMode) return;
        const items = e.clipboardData && e.clipboardData.items;
        if (!items) return;
        for (let i = 0; i < items.length; i++) {
            if (items[i].type && items[i].type.indexOf('image') !== -1) {
                e.preventDefault();
                applyEditImageFile(items[i].getAsFile());
                return;
            }
        }
    });
    modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal(false);
    });

    if (scanBtn) {
        scanBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!state.isEditTonKhoMode) return;
            clearTrayOverwriteGuard();
            if (dropdown) dropdown.classList.add('hidden');
            if (dgDropdown) dgDropdown.classList.add('hidden');
            openCameraScanner('edit-tk-tray');
        });
    }

    if (dropBtn) {
        dropBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (!state.isEditTonKhoMode) return;
            if (dgDropdown) dgDropdown.classList.add('hidden');
            if (dropdown && !dropdown.classList.contains('hidden')) {
                dropdown.classList.add('hidden');
            } else {
                renderTrayDropdown('');
            }
        });
    }

    if (dgDropBtn) {
        dgDropBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (!state.isEditTonKhoMode) return;
            if (dropdown) dropdown.classList.add('hidden');
            if (dgDropdown && !dgDropdown.classList.contains('hidden')) {
                dgDropdown.classList.add('hidden');
            } else {
                renderDongGoiDropdown('');
            }
        });
    }

    if (dgInput) {
        attachPdaScanReplaceBehavior(dgInput);
        dgInput.addEventListener('focus', () => {
            if (!state.isEditTonKhoMode) return;
            if (dropdown) dropdown.classList.add('hidden');
            renderDongGoiDropdown(dgInput.value);
        });
        dgInput.addEventListener('input', () => {
            if (dgIcon) dgIcon.innerHTML = getPackagingIconSvg(dgInput.value);
            renderDongGoiDropdown(dgInput.value);
            updateEditDirtyState();
        });
        dgInput.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && dgDropdown) {
                dgDropdown.classList.add('hidden');
            } else if (e.key === 'Enter') {
                e.preventDefault();
                if (!state.isEditTonKhoMode) return;
                const val = dgInput.value.trim();
                clearPdaScanReplace(dgInput);
                if (!val) {
                    if (dgDropdown) dgDropdown.classList.add('hidden');
                    focusFormFieldEnd(qcInput);
                    return;
                }
                const picked = matchDroplistOption(val, getDongGoiOptions(''));
                if (picked) {
                    dgInput.value = picked;
                    if (dgIcon) dgIcon.innerHTML = getPackagingIconSvg(picked);
                    if (dgDropdown) dgDropdown.classList.add('hidden');
                    clearWrongScanFeedback(dgInput);
                    armPdaScanReplace(dgInput, picked);
                    updateEditDirtyState();
                    playScanStepBeep();
                    focusFormFieldEnd(qcInput);
                } else {
                    playErrorSoundAndVibrate();
                    showToast(`Không có "${val}" trong Đóng gói`, true);
                    applyWrongScanFeedback(dgInput, val, 'form');
                    focusFormFieldEnd(dgInput);
                }
            }
        });
    }

    if (qcInput) {
        qcInput.addEventListener('input', updateEditDirtyState);
    }

    if (dgNhoDropBtn) {
        dgNhoDropBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (!state.isEditTonKhoMode) return;
            if (dropdown) dropdown.classList.add('hidden');
            if (dgDropdown) dgDropdown.classList.add('hidden');
            if (dgNhoDropdown && !dgNhoDropdown.classList.contains('hidden')) {
                dgNhoDropdown.classList.add('hidden');
            } else {
                renderDongGoiNhoDropdown('');
            }
        });
    }
    if (dgNhoInput) {
        attachPdaScanReplaceBehavior(dgNhoInput);
        dgNhoInput.addEventListener('focus', () => {
            if (!state.isEditTonKhoMode) return;
            if (dropdown) dropdown.classList.add('hidden');
            if (dgDropdown) dgDropdown.classList.add('hidden');
            renderDongGoiNhoDropdown(dgNhoInput.value);
        });
        dgNhoInput.addEventListener('input', () => {
            if (dgNhoIcon) dgNhoIcon.innerHTML = getPackagingIconSvg(dgNhoInput.value);
            renderDongGoiNhoDropdown(dgNhoInput.value);
            updateEditDirtyState();
        });
    }
    if (qcNhoInput) {
        qcNhoInput.addEventListener('input', updateEditDirtyState);
    }

    if (noteInput) {
        noteInput.addEventListener('input', updateEditDirtyState);
    }

    if (trayInput) {
        trayInput.addEventListener('pointerdown', () => {
            trayInput.setAttribute('inputmode', 'text');
            // Nếu ô Tray đã có focus sẵn và người dùng chạm lần 2 để đặt con trỏ sửa tay -> tắt cờ ghi đè tự động
            if (document.activeElement === trayInput) {
                clearTrayOverwriteGuard();
            }
        });
        trayInput.addEventListener('focus', () => {
            if (!state.isEditTonKhoMode) return;
            traySnapshotForOverwrite = trayInput.value || '';
            trayOverwritePending = Boolean(traySnapshotForOverwrite.trim());
            try { trayInput.select(); } catch (_) { }
            try { trayInput.setSelectionRange(0, (trayInput.value || '').length); } catch (_) { }
        });
        trayInput.addEventListener('paste', (e) => {
            if (!state.isEditTonKhoMode) return;
            const pasted = (e.clipboardData && e.clipboardData.getData('text')) || '';
            if (trayOverwritePending && pasted.trim()) {
                e.preventDefault();
                clearTrayOverwriteGuard();
                trayInput.value = pasted.trim().toUpperCase();
                renderTrayDropdown(trayInput.value);
                updateEditDirtyState();
            }
        });
        trayInput.addEventListener('input', () => {
            if (trayOverwritePending && traySnapshotForOverwrite) {
                const curVal = trayInput.value || '';
                const oldVal = traySnapshotForOverwrite;
                clearTrayOverwriteGuard();
                // Hỗ trợ máy quét PDA ở chế độ Direct Fill / IME chèn chuỗi mới nối vào đầu hoặc cuối giá trị cũ
                if (curVal.length > oldVal.length) {
                    if (curVal.toUpperCase().startsWith(oldVal.toUpperCase())) {
                        trayInput.value = curVal.slice(oldVal.length).trim();
                    } else if (curVal.toUpperCase().endsWith(oldVal.toUpperCase())) {
                        trayInput.value = curVal.slice(0, curVal.length - oldVal.length).trim();
                    }
                }
            }
            enforceUppercaseInputValue(trayInput);
            renderTrayDropdown(trayInput.value);
            updateEditDirtyState();
        });
        trayInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                clearTrayOverwriteGuard();
                // Tránh Enter phụ của Broadcast Seuic làm tự đóng cửa sổ ngay sau khi vừa quét Tray
                if (window._lastNativePdaScanAt && (Date.now() - window._lastNativePdaScanAt) < 450) {
                    return;
                }
                if (saveBtn && state.isEditTonKhoMode) saveBtn.click();
            } else if (e.key === 'Escape') {
                clearTrayOverwriteGuard();
                if (dropdown) dropdown.classList.add('hidden');
            } else if (trayOverwritePending && e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
                // Nếu WebView làm mất vùng tô đen khi máy quét đổ phím đầu tiên -> tự xóa sạch giá trị cũ để đè dữ liệu mới vào luôn
                const selStart = trayInput.selectionStart;
                const selEnd = trayInput.selectionEnd;
                const allSelected = (selStart === 0 && selEnd === (trayInput.value || '').length);
                if (!allSelected) {
                    trayInput.value = '';
                }
                clearTrayOverwriteGuard();
            } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') {
                clearTrayOverwriteGuard();
            }
        });
    }

    document.addEventListener('click', (e) => {
        if (dropdown && !dropdown.classList.contains('hidden')) {
            if (!dropdown.contains(e.target) && e.target !== trayInput && !dropBtn?.contains(e.target)) {
                dropdown.classList.add('hidden');
            }
        }
        if (dgDropdown && !dgDropdown.classList.contains('hidden')) {
            if (!dgDropdown.contains(e.target) && e.target !== dgInput && !dgDropBtn?.contains(e.target)) {
                dgDropdown.classList.add('hidden');
            }
        }
        if (dgNhoDropdown && !dgNhoDropdown.classList.contains('hidden')) {
            if (!dgNhoDropdown.contains(e.target) && e.target !== dgNhoInput && !dgNhoDropBtn?.contains(e.target)) {
                dgNhoDropdown.classList.add('hidden');
            }
        }
    });

    if (saveBtn) {
        saveBtn.addEventListener('click', async () => {
            const item = state.editingTonKhoItem;
            if (!item) return;

            const newTray = (trayInput?.value || '').trim().toUpperCase();
            if (trayInput) trayInput.value = newTray;
            const newNote = (noteInput?.value || '').trim();
            const newDongGoi = (dgInput?.value || '').trim();
            const rawQc = (qcInput?.value || '').trim();
            const newQuyCach = rawQc === '' ? null : Number(rawQc);
            if (rawQc !== '' && (isNaN(newQuyCach) || newQuyCach < 0)) {
                showToast('Quy cách không hợp lệ', true);
                if (qcInput) qcInput.focus();
                return;
            }
            const rawDgNho = (dgNhoInput?.value || '').trim();
            const rawQcNho = (qcNhoInput?.value || '').trim();
            const newQuyCachNho = rawQcNho === '' ? null : Number(rawQcNho);
            if (rawQcNho !== '' && (isNaN(newQuyCachNho) || newQuyCachNho <= 0)) {
                showToast('QC nhỏ không hợp lệ', true);
                if (qcNhoInput) qcNhoInput.focus();
                return;
            }
            if (newQuyCachNho !== null && newQuyCach !== null && newQuyCach > 0 && newQuyCachNho >= newQuyCach) {
                showToast('QC nhỏ phải nhỏ hơn Quy cách ngoài', true);
                if (qcNhoInput) qcNhoInput.focus();
                return;
            }
            const defaultDgNho = (newDongGoi || '').toLowerCase() !== 'hộp' ? 'Hộp' : (newQuyCachNho === 1 ? 'Cái' : '');
            const newDongGoiNho = newQuyCachNho !== null ? (rawDgNho || defaultDgNho || null) : (rawDgNho || null);
            if (newDongGoi && newDongGoiNho && newDongGoi.toLowerCase() === newDongGoiNho.toLowerCase()) {
                showToast(`ĐG nhỏ ("${newDongGoiNho}") không được trùng Đóng gói ngoài ("${newDongGoi}")`, true);
                if (dgNhoInput) dgNhoInput.focus();
                return;
            }

            saveBtn.disabled = true;
            const origHtml = saveBtn.innerHTML;
            saveBtn.innerHTML = `<span class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin inline-block"></span>`;

            try {
                // 1. Upload / xóa ảnh trên bucket anh_dai_dien nếu có chỉnh sửa ảnh
                let imgChanged = Boolean(editTonKhoImgState.file || editTonKhoImgState.removed);
                let nextImageUrl = editTonKhoImgState.origUrl || null;
                if (imgChanged) {
                    nextImageUrl = await uploadSanPhamImageToStorage(
                        editTonKhoImgState.file,
                        editTonKhoImgState.origUrl,
                        editTonKhoImgState.removed
                    );
                }

                // 2. Lưu Tray & Ghi chú vào bảng ton_kho (theo từng LOT / ma_vach)
                let tkQuery = sb.from('ton_kho').update({ tray: newTray, note: newNote });
                if (item.ma_vach) {
                    tkQuery = tkQuery.eq('ma_vach', item.ma_vach);
                } else {
                    tkQuery = tkQuery.eq('ma_vt', item.ma_vt);
                    if (item.lot) tkQuery = tkQuery.eq('lot', item.lot);
                }

                // 3. Lưu Đóng gói, Quy cách & Hình ảnh vào bảng san_pham (chung cho mọi LOT cùng ma_vt)
                const tasks = [tkQuery];
                if (item.ma_vt) {
                    const spPatch = {
                        dong_goi: newDongGoi || null,
                        quy_cach: newQuyCach,
                        dong_goi_nho: newDongGoiNho,
                        quy_cach_nho: newQuyCachNho
                    };
                    if (imgChanged) spPatch.url_hinh_anh = nextImageUrl;
                    tasks.push(
                        sb.from('san_pham')
                            .update(spPatch)
                            .eq('ma_vt', item.ma_vt)
                    );
                }

                const results = await Promise.all(tasks);
                for (const res of results) {
                    if (res.error) throw res.error;
                }

                // Cập nhật state cục bộ ngay lập tức:
                // - tray/note theo LOT (ma_vach)
                // - dong_goi/quy_cach/dong_goi_nho/quy_cach_nho/url_hinh_anh áp dụng cho TẤT CẢ các LOT chung ma_vt!
                item.tray = newTray;
                item.note = newNote;
                item.dong_goi = newDongGoi || null;
                item.quy_cach = newQuyCach;
                item.dong_goi_nho = newDongGoiNho;
                item.quy_cach_nho = newQuyCachNho;
                if (imgChanged) item.url_hinh_anh = nextImageUrl;

                const targetMaVtKey = String(item.ma_vt || '').trim().toUpperCase();
                (state.tonKhoList || []).forEach(r => {
                    if (item.ma_vach && r.ma_vach === item.ma_vach) {
                        r.tray = newTray;
                        r.note = newNote;
                    }
                    if (targetMaVtKey && String(r.ma_vt || '').trim().toUpperCase() === targetMaVtKey) {
                        r.dong_goi = newDongGoi || null;
                        r.quy_cach = newQuyCach;
                        r.dong_goi_nho = newDongGoiNho;
                        r.quy_cach_nho = newQuyCachNho;
                        if (imgChanged) r.url_hinh_anh = nextImageUrl;
                    }
                });
                if (typeof addTonKhoState !== 'undefined' && addTonKhoState.spByKey && targetMaVtKey) {
                    const cached = addTonKhoState.spByKey.get(targetMaVtKey);
                    if (cached) {
                        cached.dong_goi = newDongGoi || null;
                        cached.quy_cach = newQuyCach;
                        cached.dong_goi_nho = newDongGoiNho;
                        cached.quy_cach_nho = newQuyCachNho;
                        if (imgChanged) cached.url_hinh_anh = nextImageUrl;
                    }
                }
                if (typeof newOrderState !== 'undefined' && Array.isArray(newOrderState.sanPhamList) && targetMaVtKey) {
                    newOrderState.sanPhamList.forEach(sp => {
                        if (String(sp.ma_vt || '').trim().toUpperCase() === targetMaVtKey) {
                            sp.dong_goi = newDongGoi || null;
                            sp.quy_cach = newQuyCach;
                            sp.dong_goi_nho = newDongGoiNho;
                            sp.quy_cach_nho = newQuyCachNho;
                            if (imgChanged) sp.url_hinh_anh = nextImageUrl;
                        }
                    });
                }

                // Lưu xong -> tắt cửa sổ luôn!
                closeModal(true);
                filterData();
                showToast('Đã lưu');
            } catch (err) {
                console.error('Lỗi cập nhật tồn kho / sản phẩm:', err);
                showToast('Lỗi lưu: ' + (err.message || err), true);
            } finally {
                saveBtn.disabled = false;
                saveBtn.innerHTML = origHtml;
            }
        });
    }
}

// =========================================================================
// THÊM TỒN KHO MỚI (+) — ĐỒNG BỘ BẢNG san_pham (MỚI: GHI THẲNG + HÌNH, CŨ: LẤY SẴN)
// =========================================================================
const addTonKhoState = {
    catalogLoaded: false,
    spList: [],
    spByKey: new Map(),
    nganhOwnerMap: new Map(), // nganh -> phu_trach
    nganhList: [],
    phuTrachList: [],
    dongGoiList: [],
    matchedSp: null,
    autoFilledFromOld: false,
    imageFile: null,
    existingImageUrl: '',
    imageRemoved: false,
    isDuplicateMaVach: false,
    maVachCheckTimer: null,
    maVachCheckSeq: 0,
    isSaving: false
};

// Tạo ma_vach giống hệt app chính (tonkho.js): ma_vt + lot + dd.mm.yyyy
function buildTonKhoMaVach(maVt, lot, dateStr) {
    const mv = String(maVt || '').trim();
    const l = String(lot || '').trim();
    const d = String(dateStr || '').trim();
    const parts = d.split(/[\/.\-]/);
    const formattedDate = parts.length === 3 ? `${parts[0].padStart(2, '0')}.${parts[1].padStart(2, '0')}.${parts[2]}` : d;
    return [mv, l, formattedDate].filter(Boolean).join('');
}

function sanitizeUploadFileName(fileName) {
    const clean = removeVietnameseTones(String(fileName || 'image.jpg'));
    const safe = clean.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_+/g, '_');
    return safe || 'image.jpg';
}

// Helper dùng chung upload / thay thế / xóa ảnh sản phẩm trên bucket anh_dai_dien (chuẩn app chính sanpham.js)
async function uploadSanPhamImageToStorage(imageFile, oldImageUrl = null, removeOld = false) {
    let finalUrl = removeOld ? null : (oldImageUrl || null);
    if (imageFile) {
        const safeName = sanitizeUploadFileName(imageFile.name);
        const filePath = `san_pham/${Date.now()}-${safeName}`;
        const { error: uploadErr } = await sb.storage.from('anh_dai_dien').upload(filePath, imageFile);
        if (uploadErr) throw new Error(`Lỗi tải ảnh: ${uploadErr.message}`);
        const { data: urlData } = sb.storage.from('anh_dai_dien').getPublicUrl(filePath);
        finalUrl = urlData?.publicUrl || null;
    }
    if ((imageFile || removeOld) && oldImageUrl) {
        try {
            const oldName = String(oldImageUrl).split('/').pop();
            if (oldName) await sb.storage.from('anh_dai_dien').remove([`san_pham/${oldName}`]);
        } catch (_) { }
    }
    return finalUrl;
}

async function loadAddTonKhoCatalogData(force = false) {
    if (addTonKhoState.catalogLoaded && !force && addTonKhoState.spList.length > 0) {
        return;
    }
    try {
        let allSp = [];
        let from = 0;
        const step = 1000;
        while (true) {
            const { data, error } = await sb
                .from('san_pham')
                .select('ma_vt, ten_vt, nganh, phu_trach, dong_goi, quy_cach, dong_goi_nho, quy_cach_nho, url_hinh_anh')
                .order('ma_vt', { ascending: true })
                .range(from, from + step - 1);
            if (error || !data || data.length === 0) break;
            allSp = allSp.concat(data);
            if (data.length < step) break;
            from += step;
        }

        addTonKhoState.spList = allSp;
        addTonKhoState.spByKey.clear();
        addTonKhoState.nganhOwnerMap.clear();
        const nganhSet = new Set();
        const phuTrachSet = new Set();
        const dgSeen = new Set();
        const dgMerged = [];
        const addDg = (val) => {
            const s = String(val || '').trim();
            if (!s) return;
            const k = s.toLowerCase();
            if (!dgSeen.has(k)) {
                dgSeen.add(k);
                dgMerged.push(s);
            }
        };
        PACKAGING_UNIT_PRESETS.forEach(addDg);

        allSp.forEach(sp => {
            const code = String(sp.ma_vt || '').trim();
            if (code) addTonKhoState.spByKey.set(code.toUpperCase(), sp);
            const ng = String(sp.nganh || '').trim();
            const pt = String(sp.phu_trach || '').trim();
            if (ng) {
                nganhSet.add(ng);
                if (pt) addTonKhoState.nganhOwnerMap.set(ng, pt);
            }
            if (pt) phuTrachSet.add(pt);
            if (sp.dong_goi) addDg(sp.dong_goi);
            if (sp.dong_goi_nho) addDg(sp.dong_goi_nho);
        });

        (state.tonKhoList || []).forEach(tk => {
            const ng = String(tk.nganh || '').trim();
            const pt = String(tk.phu_trach || '').trim();
            if (ng) {
                nganhSet.add(ng);
                if (pt && !addTonKhoState.nganhOwnerMap.has(ng)) addTonKhoState.nganhOwnerMap.set(ng, pt);
            }
            if (pt) phuTrachSet.add(pt);
            if (tk.dong_goi) addDg(tk.dong_goi);
        });

        if (typeof inTemUserState !== 'undefined' && Array.isArray(inTemUserState.users)) {
            inTemUserState.users.forEach(u => {
                const name = String(u.ho_ten || '').trim();
                if (name) phuTrachSet.add(name);
            });
        }

        addTonKhoState.nganhList = Array.from(nganhSet).sort((a, b) => a.localeCompare(b, 'vi'));
        addTonKhoState.phuTrachList = Array.from(phuTrachSet).sort((a, b) => a.localeCompare(b, 'vi'));
        addTonKhoState.dongGoiList = dgMerged;
        addTonKhoState.catalogLoaded = true;

        if (typeof newOrderState !== 'undefined' && Array.isArray(newOrderState.sanPhamList) && newOrderState.sanPhamList.length === 0 && allSp.length > 0) {
            newOrderState.sanPhamList = allSp;
        }
    } catch (err) {
        console.warn('Lỗi tải danh mục san_pham cho thêm tồn kho:', err);
    }
}

function handleAddTkScanMaVt(rawCode) {
    const code = String(rawCode || '').trim();
    if (!code) return;
    const maVtInput = document.getElementById('add-tk-ma-vt');
    if (!maVtInput) return;
    const parsed = (typeof parseQuickPrintQrCode === 'function') ? parseQuickPrintQrCode(code) : null;
    const cleanMaVt = (parsed && parsed.ma_vt) ? parsed.ma_vt : code;
    maVtInput.value = cleanMaVt;
    if (parsed && parsed.wasQr) {
        const lotInput = document.getElementById('add-tk-lot');
        const dateInput = document.getElementById('add-tk-date');
        if (lotInput && parsed.lot) {
            lotInput.value = parsed.lot;
            lotInput.dispatchEvent(new Event('input'));
        }
        if (dateInput && parsed.date) {
            dateInput.value = parsed.date;
            dateInput.dispatchEvent(new Event('input'));
        }
    }
    maVtInput.dispatchEvent(new Event('input'));
    maVtInput.dispatchEvent(new Event('change'));
    armPdaScanReplace(maVtInput, cleanMaVt);
    moveCaretToEnd(maVtInput);
}

function initAddTonKhoModal() {
    const openBtn = document.getElementById('btn-open-add-tonkho');
    const modal = document.getElementById('modal-add-tonkho');
    const closeBtn = document.getElementById('btn-close-add-tonkho');
    const cancelBtn = document.getElementById('btn-cancel-add-tonkho');
    const saveBtn = document.getElementById('btn-save-add-tonkho');
    const savePrintBtn = document.getElementById('btn-save-print-add-tonkho');

    const imgInput = document.getElementById('add-tk-img-input');
    const imgCamInput = document.getElementById('add-tk-img-camera');
    const imgPreview = document.getElementById('add-tk-img-preview');
    const imgPlaceholder = document.getElementById('add-tk-img-placeholder');
    const removeImgBtn = document.getElementById('btn-add-tk-remove-img');

    const maVtInput = document.getElementById('add-tk-ma-vt');
    const spBadge = document.getElementById('add-tk-sp-badge');
    const scanMaVtBtn = document.getElementById('btn-scan-add-tk-mavt');
    const dropMaVtBtn = document.getElementById('btn-drop-add-tk-mavt');
    const ddMaVt = document.getElementById('dropdown-add-tk-mavt');

    const tenVtInput = document.getElementById('add-tk-ten-vt');
    const lotInput = document.getElementById('add-tk-lot');
    const dateInput = document.getElementById('add-tk-date');
    const tonDauInput = document.getElementById('add-tk-ton-dau');

    const trayInput = document.getElementById('add-tk-tray');
    const scanTrayBtn = document.getElementById('btn-scan-add-tk-tray');
    const dropTrayBtn = document.getElementById('btn-drop-add-tk-tray');
    const ddTray = document.getElementById('dropdown-add-tk-tray');

    const nganhInput = document.getElementById('add-tk-nganh');
    const dropNganhBtn = document.getElementById('btn-drop-add-tk-nganh');
    const ddNganh = document.getElementById('dropdown-add-tk-nganh');

    const ptInput = document.getElementById('add-tk-phu-trach');
    const dropPtBtn = document.getElementById('btn-drop-add-tk-phutrach');
    const ddPt = document.getElementById('dropdown-add-tk-phutrach');

    const dgInput = document.getElementById('add-tk-dong-goi');
    const dgIconEl = document.getElementById('add-tk-dg-icon');
    const dropDgBtn = document.getElementById('btn-drop-add-tk-dong-goi');
    const ddDg = document.getElementById('dropdown-add-tk-dong-goi');
    const qcInput = document.getElementById('add-tk-quy-cach');

    const dgNhoInput = document.getElementById('add-tk-dong-goi-nho');
    const dgNhoIconEl = document.getElementById('add-tk-dg-nho-icon');
    const dropDgNhoBtn = document.getElementById('btn-drop-add-tk-dong-goi-nho');
    const ddDgNho = document.getElementById('dropdown-add-tk-dong-goi-nho');
    const qcNhoInput = document.getElementById('add-tk-quy-cach-nho');

    const maVachStatusEl = document.getElementById('add-tk-mavach-status');

    if (!modal) return;

    const allDropdowns = [ddMaVt, ddTray, ddNganh, ddPt, ddDg, ddDgNho];
    const closeAllDropdowns = (exceptEl = null) => {
        allDropdowns.forEach(dd => {
            if (dd && dd !== exceptEl) dd.classList.add('hidden');
        });
    };

    const syncDgIcon = () => {
        if (dgIconEl) {
            const val = (dgInput?.value || '').trim();
            dgIconEl.innerHTML = getPackagingIconSvg(val, 'w-4 h-4');
        }
        if (dgNhoIconEl) {
            const valNho = (dgNhoInput?.value || '').trim();
            dgNhoIconEl.innerHTML = getPackagingIconSvg(valNho, 'w-4 h-4');
        }
    };

    const syncImagePreviewUI = (srcUrl) => {
        const hasImg = Boolean(srcUrl);
        if (imgPreview) {
            imgPreview.src = hasImg ? srcUrl : '';
            imgPreview.classList.toggle('hidden', !hasImg);
        }
        if (imgPlaceholder) imgPlaceholder.classList.toggle('hidden', hasImg);
        if (removeImgBtn) removeImgBtn.classList.toggle('hidden', !hasImg);
    };

    const applyImageFile = (file) => {
        if (!file || !file.type || !file.type.startsWith('image/')) return;
        addTonKhoState.imageFile = file;
        addTonKhoState.imageRemoved = false;
        const reader = new FileReader();
        reader.onload = (ev) => {
            syncImagePreviewUI(ev.target?.result || '');
        };
        reader.readAsDataURL(file);
    };

    const setSanPhamFieldsLocked = (locked) => {
        [tenVtInput, nganhInput, ptInput].forEach(el => {
            if (el) el.readOnly = Boolean(locked);
        });
        if (dropNganhBtn) dropNganhBtn.classList.toggle('hidden', Boolean(locked));
        if (dropPtBtn) dropPtBtn.classList.toggle('hidden', Boolean(locked));
    };

    const syncSpBadge = (mode) => {
        if (!spBadge) return;
        if (mode === 'old') {
            spBadge.textContent = 'Có sẵn';
            spBadge.className = 'text-[9.5px] font-bold px-1.5 py-0 rounded-[2px] border bg-[#eef8f1] text-[#107e3e] border-[#a7d7b8]';
        } else if (mode === 'new') {
            spBadge.textContent = 'Mới';
            spBadge.className = 'text-[9.5px] font-bold px-1.5 py-0 rounded-[2px] border bg-[#fdf4e7] text-[#9e5600] border-[#e0c097]';
        } else {
            spBadge.textContent = '';
            spBadge.className = 'hidden text-[9.5px] font-bold px-1.5 py-0 rounded-[2px] border';
        }
    };

    const applyMatchedSanPham = (sp) => {
        if (!sp) return;
        addTonKhoState.matchedSp = sp;
        addTonKhoState.autoFilledFromOld = true;
        if (tenVtInput) tenVtInput.value = sp.ten_vt || '';
        if (nganhInput) nganhInput.value = sp.nganh || '';
        if (ptInput) ptInput.value = sp.phu_trach || '';
        if (dgInput) dgInput.value = sp.dong_goi || '';
        if (qcInput) qcInput.value = (sp.quy_cach !== null && sp.quy_cach !== undefined && String(sp.quy_cach).trim() !== '') ? String(sp.quy_cach) : '';
        if (dgNhoInput) dgNhoInput.value = sp.dong_goi_nho || '';
        if (qcNhoInput) qcNhoInput.value = (sp.quy_cach_nho !== null && sp.quy_cach_nho !== undefined && String(sp.quy_cach_nho).trim() !== '') ? String(sp.quy_cach_nho) : '';
        syncDgIcon();
        setSanPhamFieldsLocked(true);
        syncSpBadge('old');

        if (!addTonKhoState.imageFile) {
            addTonKhoState.existingImageUrl = sp.url_hinh_anh || '';
            addTonKhoState.imageRemoved = false;
            syncImagePreviewUI(addTonKhoState.existingImageUrl);
        }
    };

    const unlockForNewSanPham = (rawCode) => {
        const wasOld = addTonKhoState.autoFilledFromOld;
        addTonKhoState.matchedSp = null;
        addTonKhoState.autoFilledFromOld = false;
        setSanPhamFieldsLocked(false);

        if (wasOld) {
            if (tenVtInput) tenVtInput.value = '';
            if (nganhInput) nganhInput.value = '';
            if (ptInput) ptInput.value = '';
            if (dgInput) dgInput.value = '';
            if (qcInput) qcInput.value = '';
            if (dgNhoInput) dgNhoInput.value = '';
            if (qcNhoInput) qcNhoInput.value = '';
            syncDgIcon();
            if (!addTonKhoState.imageFile) {
                addTonKhoState.existingImageUrl = '';
                syncImagePreviewUI('');
            }
        }
        syncSpBadge(String(rawCode || '').trim() ? 'new' : '');
    };

    const scheduleMaVachCheck = () => {
        if (addTonKhoState.maVachCheckTimer) clearTimeout(addTonKhoState.maVachCheckTimer);
        const mv = (maVtInput?.value || '').trim();
        const lt = (lotInput?.value || '').trim();
        const dt = formatQuickDateInput(dateInput?.value || '');
        const code = buildTonKhoMaVach(mv, lt, dt);

        if (!code) {
            addTonKhoState.isDuplicateMaVach = false;
            if (maVachStatusEl) {
                maVachStatusEl.textContent = '';
                maVachStatusEl.className = 'block text-[10.5px] font-mono font-bold truncate text-[#556b82]';
            }
            return;
        }

        if (maVachStatusEl) {
            maVachStatusEl.textContent = code;
            maVachStatusEl.className = 'block text-[10.5px] font-mono font-bold truncate text-[#556b82]';
        }

        const seq = ++addTonKhoState.maVachCheckSeq;
        addTonKhoState.maVachCheckTimer = setTimeout(async () => {
            try {
                const { data } = await sb.from('ton_kho').select('ma_vach').eq('ma_vach', code).maybeSingle();
                if (seq !== addTonKhoState.maVachCheckSeq) return;
                if (data) {
                    addTonKhoState.isDuplicateMaVach = true;
                    if (maVachStatusEl) {
                        maVachStatusEl.textContent = `Trùng: ${code}`;
                        maVachStatusEl.className = 'block text-[10.5px] font-mono font-bold truncate text-[#bb0000]';
                    }
                } else {
                    addTonKhoState.isDuplicateMaVach = false;
                    if (maVachStatusEl) {
                        maVachStatusEl.textContent = `✓ ${code}`;
                        maVachStatusEl.className = 'block text-[10.5px] font-mono font-bold truncate text-[#107e3e]';
                    }
                }
            } catch (_) {
                addTonKhoState.isDuplicateMaVach = false;
            }
        }, 320);
    };

    const lookupMaVtExact = async (rawCode) => {
        const code = String(rawCode || '').trim();
        if (!code) {
            unlockForNewSanPham('');
            return;
        }
        const key = code.toUpperCase();
        let sp = addTonKhoState.spByKey.get(key) || null;
        if (!sp && !addTonKhoState.catalogLoaded) {
            try {
                const { data } = await sb
                    .from('san_pham')
                    .select('ma_vt, ten_vt, nganh, phu_trach, dong_goi, quy_cach, dong_goi_nho, quy_cach_nho, url_hinh_anh')
                    .eq('ma_vt', code)
                    .maybeSingle();
                if (data) {
                    sp = data;
                    addTonKhoState.spByKey.set(key, data);
                }
            } catch (_) { }
        }
        if (sp) {
            if (maVtInput && maVtInput.value.trim().toUpperCase() === key) {
                applyMatchedSanPham(sp);
            }
        } else {
            unlockForNewSanPham(code);
        }
    };

    const renderMaVtDropdown = (query = '') => {
        if (!ddMaVt) return;
        const kw = String(query || '').trim();
        const matches = (addTonKhoState.spList || [])
            .filter(sp => !kw || matchesFullTextSearch([sp.ma_vt, sp.ten_vt, sp.nganh, sp.phu_trach], kw))
            .slice(0, 40);
        if (matches.length === 0) {
            ddMaVt.classList.add('hidden');
            return;
        }
        ddMaVt.innerHTML = matches.map(sp => `
            <button type="button" class="add-tk-mavt-opt w-full px-2.5 py-1.5 text-left hover:bg-[#eaf3fc] flex items-center justify-between gap-2" data-val="${escapeHtmlAttr(sp.ma_vt)}">
                <div class="min-w-0 flex-1">
                    <div class="font-mono font-bold text-xs text-[#0854a0] truncate">${escapeHtmlAttr(sp.ma_vt)}</div>
                    <div class="text-[10.5px] text-[#354a5f] truncate">${escapeHtmlAttr(sp.ten_vt || '')}</div>
                </div>
                ${sp.nganh ? `<span class="text-[9.5px] font-bold px-1 rounded-[2px] bg-[#eef2f5] text-[#354a5f] shrink-0">${escapeHtmlAttr(sp.nganh)}</span>` : ''}
            </button>
        `).join('');
        closeAllDropdowns(ddMaVt);
        ddMaVt.classList.remove('hidden');
        ddMaVt.querySelectorAll('.add-tk-mavt-opt').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const val = btn.dataset.val || '';
                if (maVtInput) maVtInput.value = val;
                ddMaVt.classList.add('hidden');
                lookupMaVtExact(val);
                scheduleMaVachCheck();
                if (lotInput) lotInput.focus();
            });
        });
    };

    const renderTrayDropdown = (query = '') => {
        if (!ddTray) return;
        const set = new Set();
        (state.tonKhoList || []).forEach(r => {
            const t = String(r.tray || '').trim().toUpperCase();
            if (t) set.add(t);
        });
        const q = String(query || '').trim().toUpperCase();
        const list = Array.from(set).sort((a, b) => a.localeCompare(b, 'vi')).filter(t => !q || t.includes(q)).slice(0, 50);
        if (list.length === 0) {
            ddTray.classList.add('hidden');
            return;
        }
        const cur = (trayInput?.value || '').trim().toUpperCase();
        ddTray.innerHTML = list.map(t => `
            <button type="button" class="add-tk-tray-opt w-full px-2.5 py-1.5 text-left text-xs font-mono flex items-center justify-between ${t === cur ? 'bg-[#eaf3fc] text-[#0854a0] font-bold' : 'text-[#1d2d3e] hover:bg-[#f2f6fa]'}" data-val="${escapeHtmlAttr(t)}">
                <span class="truncate">${escapeHtmlAttr(t)}</span>
                ${t === cur ? '<span class="text-[#0a6ed1]">✓</span>' : ''}
            </button>
        `).join('');
        closeAllDropdowns(ddTray);
        ddTray.classList.remove('hidden');
        ddTray.querySelectorAll('.add-tk-tray-opt').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (trayInput) trayInput.value = btn.dataset.val || '';
                ddTray.classList.add('hidden');
            });
        });
    };

    const renderNganhDropdown = (query = '') => {
        if (!ddNganh || (nganhInput && nganhInput.readOnly)) return;
        const kw = String(query || '').trim();
        const selectedPt = (ptInput?.value || '').trim();
        const suggestions = (addTonKhoState.nganhList || [])
            .map(n => {
                const owner = addTonKhoState.nganhOwnerMap.get(n) || '';
                return { value: n, owner, isOwned: Boolean(selectedPt && owner && owner.toLowerCase() === selectedPt.toLowerCase()) };
            })
            .filter(item => !kw || matchesFullTextSearch([item.value, item.owner], kw))
            .sort((a, b) => {
                if (a.isOwned !== b.isOwned) return a.isOwned ? -1 : 1;
                return a.value.localeCompare(b.value, 'vi');
            });
        if (suggestions.length === 0) {
            ddNganh.classList.add('hidden');
            return;
        }
        ddNganh.innerHTML = suggestions.map(item => {
            const bgCls = selectedPt
                ? (item.isOwned ? 'bg-[#eef8f1] hover:bg-[#dcf2e3]' : 'bg-[#fdf4e7] hover:bg-[#fae8ce]')
                : 'hover:bg-[#eaf3fc]';
            return `
                <button type="button" class="add-tk-nganh-opt w-full px-2.5 py-1.5 text-left text-xs flex items-center justify-between gap-2 ${bgCls}" data-val="${escapeHtmlAttr(item.value)}" data-owner="${escapeHtmlAttr(item.owner)}">
                    <span class="font-bold text-[#0854a0] truncate">${escapeHtmlAttr(item.value)}</span>
                    ${item.owner ? `<span class="text-[10px] text-[#556b82] truncate">${escapeHtmlAttr(item.owner)}</span>` : ''}
                </button>
            `;
        }).join('');
        closeAllDropdowns(ddNganh);
        ddNganh.classList.remove('hidden');
        ddNganh.querySelectorAll('.add-tk-nganh-opt').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const val = btn.dataset.val || '';
                const owner = btn.dataset.owner || '';
                if (nganhInput) nganhInput.value = val;
                if (owner && ptInput && !ptInput.readOnly) {
                    ptInput.value = owner;
                }
                ddNganh.classList.add('hidden');
            });
        });
    };

    const renderPhuTrachDropdown = (query = '') => {
        if (!ddPt || (ptInput && ptInput.readOnly)) return;
        const kw = String(query || '').trim();
        const cur = (ptInput?.value || '').trim();
        const list = (addTonKhoState.phuTrachList || []).filter(p => !kw || matchesFullTextSearch([p], kw));
        if (list.length === 0) {
            ddPt.classList.add('hidden');
            return;
        }
        ddPt.innerHTML = list.map(p => `
            <button type="button" class="add-tk-pt-opt w-full px-2.5 py-1.5 text-left text-xs flex items-center justify-between ${p === cur ? 'bg-[#eaf3fc] text-[#0854a0] font-bold' : 'text-[#1d2d3e] hover:bg-[#f2f6fa]'}" data-val="${escapeHtmlAttr(p)}">
                <span class="truncate">${escapeHtmlAttr(p)}</span>
                ${p === cur ? '<span class="text-[#0a6ed1]">✓</span>' : ''}
            </button>
        `).join('');
        closeAllDropdowns(ddPt);
        ddPt.classList.remove('hidden');
        ddPt.querySelectorAll('.add-tk-pt-opt').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const nextPt = btn.dataset.val || '';
                const changed = (ptInput?.value || '').trim() !== nextPt;
                if (ptInput) ptInput.value = nextPt;
                if (changed && nganhInput && !nganhInput.readOnly) {
                    const curNg = nganhInput.value.trim();
                    const curOwner = addTonKhoState.nganhOwnerMap.get(curNg) || '';
                    if (curNg && curOwner && curOwner.toLowerCase() !== nextPt.toLowerCase()) {
                        nganhInput.value = '';
                    }
                }
                ddPt.classList.add('hidden');
            });
        });
    };

    const renderDgDropdownFor = (targetInput, targetDd, query = '', oppositeInput = null) => {
        if (!targetDd) return;
        const kw = String(query || '').trim();
        const cur = (targetInput?.value || '').trim();
        const oppLower = (oppositeInput?.value || '').trim().toLowerCase();
        const list = (addTonKhoState.dongGoiList || []).filter(v => (!oppLower || v.toLowerCase() !== oppLower) && (!kw || matchesFullTextSearch([v], kw)));
        targetDd.innerHTML = `
            <button type="button" class="add-tk-dg-opt w-full px-2.5 py-1.5 text-left text-xs flex items-center justify-between gap-2 ${!cur ? 'bg-[#eaf3fc] text-[#0854a0] font-bold' : 'text-[#556b82] hover:bg-[#f2f6fa]'}" data-val="">
                <span class="flex items-center gap-1.5">${getPackagingIconSvg('')}<span>Để trống</span></span>
                ${!cur ? '<span class="text-[#0a6ed1]">✓</span>' : ''}
            </button>
        ` + list.map(v => {
            const isSel = v.toLowerCase() === cur.toLowerCase();
            return `
                <button type="button" class="add-tk-dg-opt w-full px-2.5 py-1.5 text-left text-xs flex items-center justify-between gap-2 ${isSel ? 'bg-[#eaf3fc] text-[#0854a0] font-bold' : 'text-[#1d2d3e] hover:bg-[#f2f6fa]'}" data-val="${escapeHtmlAttr(v)}">
                    <span class="flex items-center gap-1.5 text-[#0a6ed1]">${getPackagingIconSvg(v)}<span class="text-[#1d2d3e]">${escapeHtmlAttr(v)}</span></span>
                    ${isSel ? '<span class="text-[#0a6ed1]">✓</span>' : ''}
                </button>
            `;
        }).join('');
        closeAllDropdowns(targetDd);
        targetDd.classList.remove('hidden');
        targetDd.querySelectorAll('.add-tk-dg-opt').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (targetInput) targetInput.value = btn.dataset.val || '';
                syncDgIcon();
                targetDd.classList.add('hidden');
            });
        });
    };
    const renderDgDropdown = (query = '') => renderDgDropdownFor(dgInput, ddDg, query, dgNhoInput);
    const renderDgNhoDropdown = (query = '') => renderDgDropdownFor(dgNhoInput, ddDgNho, query, dgInput);

    const resetAddForm = () => {
        addTonKhoState.matchedSp = null;
        addTonKhoState.autoFilledFromOld = false;
        addTonKhoState.imageFile = null;
        addTonKhoState.existingImageUrl = '';
        addTonKhoState.imageRemoved = false;
        addTonKhoState.isDuplicateMaVach = false;
        if (addTonKhoState.maVachCheckTimer) clearTimeout(addTonKhoState.maVachCheckTimer);
        if (imgInput) imgInput.value = '';
        if (imgCamInput) imgCamInput.value = '';
        syncImagePreviewUI('');
        if (maVtInput) maVtInput.value = '';
        if (tenVtInput) tenVtInput.value = '';
        if (lotInput) lotInput.value = '';
        if (dateInput) {
            dateInput.value = '';
            dateInput.classList.remove('border-[#bb0000]');
        }
        if (tonDauInput) tonDauInput.value = '0';
        if (trayInput) trayInput.value = '';
        if (nganhInput) nganhInput.value = '';
        if (ptInput) ptInput.value = '';
        if (dgInput) dgInput.value = '';
        if (qcInput) qcInput.value = '';
        if (dgNhoInput) dgNhoInput.value = '';
        if (qcNhoInput) qcNhoInput.value = '';
        syncDgIcon();
        setSanPhamFieldsLocked(false);
        syncSpBadge('');
        if (maVachStatusEl) {
            maVachStatusEl.textContent = '';
            maVachStatusEl.className = 'block text-[10.5px] font-mono font-bold truncate text-[#556b82]';
        }
        closeAllDropdowns();
    };

    const closeModal = () => {
        closeAllDropdowns();
        modal.classList.add('hidden');
        setTimeout(() => focusActiveViewInput(), 80);
    };

    const openModal = async () => {
        resetAddForm();
        modal.classList.remove('hidden');
        setTimeout(() => { if (maVtInput) maVtInput.focus(); }, 60);
        await loadAddTonKhoCatalogData(false);
        if (maVtInput && maVtInput.value.trim()) {
            await lookupMaVtExact(maVtInput.value.trim());
        }
    };

    if (openBtn) openBtn.addEventListener('click', openModal);
    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    if (cancelBtn) cancelBtn.addEventListener('click', closeModal);

    if (imgInput) {
        imgInput.addEventListener('change', (e) => {
            const file = e.target.files && e.target.files[0];
            e.target.value = '';
            if (file) applyImageFile(file);
        });
    }
    if (imgCamInput) {
        imgCamInput.addEventListener('change', (e) => {
            const file = e.target.files && e.target.files[0];
            e.target.value = '';
            if (file) applyImageFile(file);
        });
    }
    if (removeImgBtn) {
        removeImgBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            addTonKhoState.imageFile = null;
            addTonKhoState.existingImageUrl = '';
            addTonKhoState.imageRemoved = true;
            if (imgInput) imgInput.value = '';
            if (imgCamInput) imgCamInput.value = '';
            syncImagePreviewUI('');
        });
    }
    modal.addEventListener('paste', (e) => {
        if (modal.classList.contains('hidden')) return;
        const items = e.clipboardData && e.clipboardData.items;
        if (!items) return;
        for (let i = 0; i < items.length; i++) {
            if (items[i].type && items[i].type.indexOf('image') !== -1) {
                e.preventDefault();
                applyImageFile(items[i].getAsFile());
                return;
            }
        }
    });

    if (maVtInput) {
        attachPdaScanReplaceBehavior(maVtInput);
        maVtInput.addEventListener('input', () => {
            const val = maVtInput.value.trim();
            lookupMaVtExact(val);
            renderMaVtDropdown(val);
            scheduleMaVachCheck();
        });
        maVtInput.addEventListener('change', () => {
            lookupMaVtExact(maVtInput.value.trim());
            scheduleMaVachCheck();
        });
        maVtInput.addEventListener('keydown', async (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                if (ddMaVt) ddMaVt.classList.add('hidden');
                const rawVal = maVtInput.value.trim();
                const parsed = (typeof parseQuickPrintQrCode === 'function') ? parseQuickPrintQrCode(rawVal) : null;
                if (parsed && parsed.wasQr) {
                    maVtInput.value = parsed.ma_vt || rawVal;
                    if (lotInput && parsed.lot) {
                        lotInput.value = parsed.lot;
                        lotInput.dispatchEvent(new Event('input'));
                    }
                    if (dateInput && parsed.date) {
                        dateInput.value = parsed.date;
                        dateInput.dispatchEvent(new Event('input'));
                    }
                }
                const cleanVal = maVtInput.value.trim();
                await lookupMaVtExact(cleanVal);
                scheduleMaVachCheck();
                armPdaScanReplace(maVtInput, cleanVal);
                moveCaretToEnd(maVtInput);
                if (cleanVal) {
                    if (addTonKhoState.matchedSp) {
                        if (lotInput) lotInput.focus();
                    } else {
                        if (tenVtInput) tenVtInput.focus();
                    }
                }
            } else if (e.key === 'Escape') {
                if (ddMaVt) ddMaVt.classList.add('hidden');
            }
        });
    }
    if (dropMaVtBtn) {
        dropMaVtBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (ddMaVt && !ddMaVt.classList.contains('hidden')) ddMaVt.classList.add('hidden');
            else renderMaVtDropdown(maVtInput?.value || '');
        });
    }
    if (scanMaVtBtn) {
        scanMaVtBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            closeAllDropdowns();
            openCameraScanner('add-tk-mavt');
        });
    }

    if (lotInput) lotInput.addEventListener('input', scheduleMaVachCheck);
    if (dateInput) {
        dateInput.addEventListener('input', () => {
            dateInput.classList.remove('border-[#bb0000]');
            scheduleMaVachCheck();
        });
        dateInput.addEventListener('blur', () => {
            const formatted = formatQuickDateInput(dateInput.value);
            if (formatted !== dateInput.value) dateInput.value = formatted;
            if (formatted && !parseDateDDMMYYYYLocal(formatted)) {
                dateInput.classList.add('border-[#bb0000]');
            } else {
                dateInput.classList.remove('border-[#bb0000]');
            }
            scheduleMaVachCheck();
        });
    }

    if (trayInput) {
        attachPdaScanReplaceBehavior(trayInput, { uppercase: true });
        trayInput.addEventListener('input', () => {
            enforceUppercaseInputValue(trayInput);
            renderTrayDropdown(trayInput.value);
        });
        trayInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                enforceUppercaseInputValue(trayInput);
                if (ddTray) ddTray.classList.add('hidden');
                armPdaScanReplace(trayInput, trayInput.value);
                moveCaretToEnd(trayInput);
                nativeHideKeyboardSoon();
            } else if (e.key === 'Escape' && ddTray) {
                ddTray.classList.add('hidden');
            }
        });
    }
    if (dropTrayBtn) {
        dropTrayBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (ddTray && !ddTray.classList.contains('hidden')) ddTray.classList.add('hidden');
            else renderTrayDropdown(trayInput?.value || '');
        });
    }
    if (scanTrayBtn) {
        scanTrayBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            closeAllDropdowns();
            openCameraScanner('add-tk-tray');
        });
    }

    if (nganhInput) {
        attachPdaScanReplaceBehavior(nganhInput, { uppercase: true });
        nganhInput.addEventListener('focus', () => renderNganhDropdown(nganhInput.value));
        nganhInput.addEventListener('input', () => renderNganhDropdown(nganhInput.value));
    }
    if (dropNganhBtn) {
        dropNganhBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (ddNganh && !ddNganh.classList.contains('hidden')) ddNganh.classList.add('hidden');
            else renderNganhDropdown('');
        });
    }

    if (ptInput) {
        attachPdaScanReplaceBehavior(ptInput);
        ptInput.addEventListener('focus', () => renderPhuTrachDropdown(ptInput.value));
        ptInput.addEventListener('input', () => renderPhuTrachDropdown(ptInput.value));
    }
    if (dropPtBtn) {
        dropPtBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (ddPt && !ddPt.classList.contains('hidden')) ddPt.classList.add('hidden');
            else renderPhuTrachDropdown('');
        });
    }

    if (dgInput) {
        attachPdaScanReplaceBehavior(dgInput);
        dgInput.addEventListener('focus', () => renderDgDropdown(dgInput.value));
        dgInput.addEventListener('input', () => {
            syncDgIcon();
            renderDgDropdown(dgInput.value);
        });
    }
    const commitAddTkDroplistScan = (fieldId, rawVal) => {
        const val = String(rawVal || '').trim();
        if (!val) return false;
        if (fieldId === 'add-tk-nganh' && nganhInput && !nganhInput.readOnly) {
            clearPdaScanReplace(nganhInput);
            const picked = matchDroplistOption(val, addTonKhoState.nganhList || []);
            if (picked) {
                nganhInput.value = picked;
                const owner = addTonKhoState.nganhOwnerMap.get(picked) || '';
                if (owner && ptInput && !ptInput.readOnly) {
                    ptInput.value = owner;
                }
                if (ddNganh) ddNganh.classList.add('hidden');
                clearWrongScanFeedback(nganhInput);
                armPdaScanReplace(nganhInput, picked);
                playScanStepBeep();
                const nextEl = (ptInput && !ptInput.readOnly && !ptInput.value.trim()) ? ptInput : dgInput;
                focusFormFieldEnd(nextEl);
                return true;
            }
            playErrorSoundAndVibrate();
            showToast(`Không có ngành "${val.toUpperCase()}" trong danh sách`, true);
            applyWrongScanFeedback(nganhInput, val.toUpperCase(), 'form');
            focusFormFieldEnd(nganhInput);
            return false;
        }
        if (fieldId === 'add-tk-phu-trach' && ptInput && !ptInput.readOnly) {
            clearPdaScanReplace(ptInput);
            const picked = matchDroplistOption(val, addTonKhoState.phuTrachList || []);
            if (picked) {
                ptInput.value = picked;
                if (ddPt) ddPt.classList.add('hidden');
                clearWrongScanFeedback(ptInput);
                armPdaScanReplace(ptInput, picked);
                playScanStepBeep();
                focusFormFieldEnd(dgInput);
                return true;
            }
            playErrorSoundAndVibrate();
            showToast(`Không có "${val}" trong Phụ trách`, true);
            applyWrongScanFeedback(ptInput, val, 'form');
            focusFormFieldEnd(ptInput);
            return false;
        }
        if (fieldId === 'add-tk-dong-goi' && dgInput) {
            clearPdaScanReplace(dgInput);
            const opts = (addTonKhoState.dongGoiList && addTonKhoState.dongGoiList.length > 0)
                ? addTonKhoState.dongGoiList
                : PACKAGING_UNIT_PRESETS;
            const picked = matchDroplistOption(val, opts);
            if (picked) {
                dgInput.value = picked;
                syncDgIcon();
                if (ddDg) ddDg.classList.add('hidden');
                clearWrongScanFeedback(dgInput);
                armPdaScanReplace(dgInput, picked);
                playScanStepBeep();
                focusFormFieldEnd(qcInput);
                return true;
            }
            playErrorSoundAndVibrate();
            showToast(`Không có "${val}" trong Đóng gói`, true);
            applyWrongScanFeedback(dgInput, val, 'form');
            focusFormFieldEnd(dgInput);
            return false;
        }
        return false;
    };
    window._handleAddTkFieldScan = commitAddTkDroplistScan;

    if (nganhInput) {
        nganhInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !nganhInput.readOnly) {
                e.preventDefault();
                commitAddTkDroplistScan('add-tk-nganh', nganhInput.value);
            } else if (e.key === 'Escape' && ddNganh) {
                ddNganh.classList.add('hidden');
            }
        });
    }
    if (ptInput) {
        ptInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !ptInput.readOnly) {
                e.preventDefault();
                commitAddTkDroplistScan('add-tk-phu-trach', ptInput.value);
            } else if (e.key === 'Escape' && ddPt) {
                ddPt.classList.add('hidden');
            }
        });
    }
    if (dgInput) {
        dgInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                commitAddTkDroplistScan('add-tk-dong-goi', dgInput.value);
            } else if (e.key === 'Escape' && ddDg) {
                ddDg.classList.add('hidden');
            }
        });
    }
    if (dropDgBtn) {
        dropDgBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (ddDg && !ddDg.classList.contains('hidden')) ddDg.classList.add('hidden');
            else renderDgDropdown('');
        });
    }
    if (dgNhoInput) {
        attachPdaScanReplaceBehavior(dgNhoInput);
        dgNhoInput.addEventListener('focus', () => renderDgNhoDropdown(dgNhoInput.value));
        dgNhoInput.addEventListener('input', () => {
            syncDgIcon();
            renderDgNhoDropdown(dgNhoInput.value);
        });
        dgNhoInput.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && ddDgNho) ddDgNho.classList.add('hidden');
        });
    }
    if (dropDgNhoBtn) {
        dropDgNhoBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (ddDgNho && !ddDgNho.classList.contains('hidden')) ddDgNho.classList.add('hidden');
            else renderDgNhoDropdown('');
        });
    }

    document.addEventListener('click', (e) => {
        if (modal.classList.contains('hidden')) return;
        const pairs = [
            [ddMaVt, maVtInput, dropMaVtBtn],
            [ddTray, trayInput, dropTrayBtn],
            [ddNganh, nganhInput, dropNganhBtn],
            [ddPt, ptInput, dropPtBtn],
            [ddDg, dgInput, dropDgBtn],
            [ddDgNho, dgNhoInput, dropDgNhoBtn]
        ];
        pairs.forEach(([dd, inp, btn]) => {
            if (dd && !dd.classList.contains('hidden') && !dd.contains(e.target) && e.target !== inp && !btn?.contains(e.target)) {
                dd.classList.add('hidden');
            }
        });
    });

    const executeSaveAddTonKho = async (printAfter = false) => {
        if (addTonKhoState.isSaving) return;

        const ma_vt = (maVtInput?.value || '').trim();
        const ten_vt = (tenVtInput?.value || '').trim();
        const lot = (lotInput?.value || '').trim();
        const formattedDate = formatQuickDateInput(dateInput?.value || '');
        if (dateInput && formattedDate !== dateInput.value) dateInput.value = formattedDate;
        const ton_dau = Math.max(0, parseInt(tonDauInput?.value || '0', 10) || 0);
        const tray = (trayInput?.value || '').trim().toUpperCase();
        if (trayInput) trayInput.value = tray;
        const nganh = (nganhInput?.value || '').trim();
        const phu_trach = (ptInput?.value || '').trim();
        const dong_goi = (dgInput?.value || '').trim();
        const rawQc = (qcInput?.value || '').trim();
        const rawDgNho = (dgNhoInput?.value || '').trim();
        const rawQcNho = (qcNhoInput?.value || '').trim();

        if (!ma_vt) {
            showToast('Chưa nhập Mã VT', true);
            maVtInput?.focus();
            return;
        }
        if (!ten_vt) {
            showToast('Chưa nhập Tên VT', true);
            tenVtInput?.focus();
            return;
        }
        if (formattedDate && !parseDateDDMMYYYYLocal(formattedDate)) {
            showToast('Date sai định dạng dd/mm/yyyy', true);
            dateInput?.classList.add('border-[#bb0000]');
            dateInput?.focus();
            return;
        }

        let quy_cach = null;
        if (rawQc !== '') {
            const n = Number(rawQc);
            if (!Number.isInteger(n) || n <= 0) {
                showToast('Quy cách phải là số nguyên > 0', true);
                qcInput?.focus();
                return;
            }
            quy_cach = n;
        }
        let quy_cach_nho = null;
        if (rawQcNho !== '') {
            const n2 = Number(rawQcNho);
            if (!Number.isInteger(n2) || n2 <= 0) {
                showToast('QC nhỏ phải là số nguyên > 0', true);
                qcNhoInput?.focus();
                return;
            }
            if (quy_cach !== null && n2 >= quy_cach) {
                showToast('QC nhỏ phải nhỏ hơn Quy cách ngoài', true);
                qcNhoInput?.focus();
                return;
            }
            quy_cach_nho = n2;
        }
        const defaultAddDgNho = (dong_goi || '').toLowerCase() !== 'hộp' ? 'Hộp' : (quy_cach_nho === 1 ? 'Cái' : '');
        const dong_goi_nho = quy_cach_nho !== null ? (rawDgNho || defaultAddDgNho || null) : (rawDgNho || null);
        if (dong_goi && dong_goi_nho && dong_goi.toLowerCase() === dong_goi_nho.toLowerCase()) {
            showToast(`ĐG nhỏ ("${dong_goi_nho}") không được trùng Đóng gói ngoài ("${dong_goi}")`, true);
            dgNhoInput?.focus();
            return;
        }

        const existingSp = addTonKhoState.matchedSp || addTonKhoState.spByKey.get(ma_vt.toUpperCase()) || null;
        if (!existingSp) {
            if (!nganh) {
                showToast('Chưa chọn Ngành', true);
                nganhInput?.focus();
                return;
            }
            if (!phu_trach) {
                showToast('Chưa chọn Phụ trách', true);
                ptInput?.focus();
                return;
            }
        }

        const ma_vach = buildTonKhoMaVach(ma_vt, lot, formattedDate);
        if (!ma_vach) {
            showToast('Mã vạch không hợp lệ', true);
            return;
        }

        addTonKhoState.isSaving = true;
        const activeBtn = printAfter ? savePrintBtn : saveBtn;
        const origHtml = activeBtn ? activeBtn.innerHTML : '';
        if (saveBtn) saveBtn.disabled = true;
        if (savePrintBtn) savePrintBtn.disabled = true;
        if (activeBtn) {
            activeBtn.innerHTML = `<span class="w-4 h-4 border-2 ${printAfter ? 'border-white' : 'border-[#0a6ed1]'} border-t-transparent rounded-full animate-spin inline-block"></span>`;
        }

        try {
            // 1. Kiểm tra trùng ma_vach trực tiếp trên bảng ton_kho
            const { data: dupRow } = await sb.from('ton_kho').select('ma_vach').eq('ma_vach', ma_vach).maybeSingle();
            if (dupRow) {
                addTonKhoState.isDuplicateMaVach = true;
                if (maVachStatusEl) {
                    maVachStatusEl.textContent = `Trùng: ${ma_vach}`;
                    maVachStatusEl.className = 'block text-[10.5px] font-mono font-bold truncate text-[#bb0000]';
                }
                showToast(`Mã vạch "${ma_vach}" đã tồn tại`, true);
                return;
            }

            // 2. Upload ảnh vào bucket anh_dai_dien (giống app chính sanpham.js) nếu người dùng chọn ảnh mới
            const oldImageUrl = existingSp?.url_hinh_anh || null;
            const baseImageUrl = addTonKhoState.existingImageUrl || oldImageUrl;
            const finalImageUrl = (addTonKhoState.imageFile || addTonKhoState.imageRemoved)
                ? await uploadSanPhamImageToStorage(addTonKhoState.imageFile, oldImageUrl, addTonKhoState.imageRemoved)
                : baseImageUrl;

            // 3. Nếu Mã VT mới -> ghi thẳng vào bảng san_pham; nếu Mã VT cũ -> chỉ cập nhật nếu có đổi Đóng gói / Quy cách / Ảnh
            let savedSpRecord = existingSp;
            if (!existingSp) {
                const newSpPayload = {
                    ma_vt,
                    ten_vt,
                    nganh,
                    phu_trach,
                    dong_goi: dong_goi || null,
                    quy_cach,
                    dong_goi_nho,
                    quy_cach_nho,
                    url_hinh_anh: finalImageUrl
                };
                const { error: spInsertErr } = await sb.from('san_pham').insert(newSpPayload);
                if (spInsertErr && spInsertErr.code !== '23505') {
                    throw new Error(`Lỗi tạo sản phẩm: ${spInsertErr.message}`);
                }
                savedSpRecord = newSpPayload;
                addTonKhoState.spByKey.set(ma_vt.toUpperCase(), newSpPayload);
                addTonKhoState.spList.push(newSpPayload);
                if (nganh) {
                    if (!addTonKhoState.nganhList.includes(nganh)) addTonKhoState.nganhList.push(nganh);
                    if (phu_trach) addTonKhoState.nganhOwnerMap.set(nganh, phu_trach);
                }
                if (phu_trach && !addTonKhoState.phuTrachList.includes(phu_trach)) {
                    addTonKhoState.phuTrachList.push(phu_trach);
                }
                if (typeof newOrderState !== 'undefined' && Array.isArray(newOrderState.sanPhamList)) {
                    newOrderState.sanPhamList.push(newSpPayload);
                }
            } else {
                const patch = {};
                if ((dong_goi || null) !== (existingSp.dong_goi || null)) patch.dong_goi = dong_goi || null;
                if (quy_cach !== (existingSp.quy_cach ?? null)) patch.quy_cach = quy_cach;
                if ((dong_goi_nho || null) !== (existingSp.dong_goi_nho || null)) patch.dong_goi_nho = dong_goi_nho || null;
                if (quy_cach_nho !== (existingSp.quy_cach_nho ?? null)) patch.quy_cach_nho = quy_cach_nho;
                if (addTonKhoState.imageFile || addTonKhoState.imageRemoved) patch.url_hinh_anh = finalImageUrl;
                if (Object.keys(patch).length > 0) {
                    const { error: spUpdErr } = await sb.from('san_pham').update(patch).eq('ma_vt', existingSp.ma_vt);
                    if (spUpdErr) throw new Error(`Lỗi cập nhật SP: ${spUpdErr.message}`);
                    Object.assign(existingSp, patch);
                }
            }

            // 4. Lưu bản ghi tồn kho mới vào bảng ton_kho
            const finalNganh = existingSp ? (existingSp.nganh || nganh) : nganh;
            const finalPt = existingSp ? (existingSp.phu_trach || phu_trach) : phu_trach;
            const finalTenVt = existingSp ? (existingSp.ten_vt || ten_vt) : ten_vt;
            const tinh_trang = calculateTinhTrangFromDateLocal(formattedDate);

            const tonKhoPayload = {
                ma_vach,
                ma_vt: existingSp ? existingSp.ma_vt : ma_vt,
                ten_vt: finalTenVt,
                lot,
                date: formattedDate,
                ton_dau,
                nhap: 0,
                xuat: 0,
                tinh_trang,
                tray,
                nganh: finalNganh,
                phu_trach: finalPt,
                note: ''
            };

            const { error: tkErr } = await sb.from('ton_kho').insert(tonKhoPayload);
            if (tkErr) {
                if (tkErr.code === '23505') throw new Error(`Mã vạch "${ma_vach}" đã tồn tại`);
                throw new Error(`Lỗi lưu tồn kho: ${tkErr.message}`);
            }

            const savedItem = {
                ...tonKhoPayload,
                ton_cuoi: ton_dau,
                dong_goi: (savedSpRecord && savedSpRecord.dong_goi) || dong_goi || null,
                quy_cach: (savedSpRecord && savedSpRecord.quy_cach !== undefined) ? savedSpRecord.quy_cach : quy_cach,
                dong_goi_nho: (savedSpRecord && savedSpRecord.dong_goi_nho !== undefined) ? savedSpRecord.dong_goi_nho : dong_goi_nho,
                quy_cach_nho: (savedSpRecord && savedSpRecord.quy_cach_nho !== undefined) ? savedSpRecord.quy_cach_nho : quy_cach_nho,
                url_hinh_anh: (savedSpRecord && savedSpRecord.url_hinh_anh !== undefined) ? savedSpRecord.url_hinh_anh : finalImageUrl
            };

            // Cập nhật cache local tức thì + đồng bộ nền từ Supabase
            state.tonKhoList = [savedItem].concat(state.tonKhoList || []);
            closeAllDropdowns();
            modal.classList.add('hidden');
            filterData();
            fetchTonKhoData();
            playSuccessSoundAndVibrate();
            showToast(existingSp ? 'Đã lưu tồn kho' : 'Đã tạo vật tư & lưu tồn kho');

            if (printAfter) {
                openPrintModal(savedItem, null);
            } else {
                setTimeout(() => focusActiveViewInput(), 80);
            }
        } catch (err) {
            console.error('Lỗi thêm tồn kho:', err);
            showToast(err.message || 'Lỗi lưu tồn kho', true);
        } finally {
            addTonKhoState.isSaving = false;
            if (saveBtn) saveBtn.disabled = false;
            if (savePrintBtn) savePrintBtn.disabled = false;
            if (activeBtn) activeBtn.innerHTML = origHtml;
        }
    };

    if (saveBtn) saveBtn.addEventListener('click', () => executeSaveAddTonKho(false));
    if (savePrintBtn) savePrintBtn.addEventListener('click', () => executeSaveAddTonKho(true));
}

// Xác định loại chứng từ (Xuất / Nhập / Nhập trả) kèm icon không viền & màu sắc đồng bộ cho Mã NX
function getOrderTypeMeta(dh) {
    const maKho = String(dh?.ma_kho || '').trim().toUpperCase();
    const loaiDon = String(dh?.loai_don || '').trim();
    const mucDich = normalizeSearchText(dh?.muc_dich || '');
    const isNhap = maKho.startsWith('IN.') || loaiDon === 'Nhap' || loaiDon === 'NhapTra';
    const isNhapTra = isNhap && (loaiDon === 'NhapTra' || mucDich.includes('nhap tra'));

    if (isNhapTra) {
        return {
            key: 'nhap-tra',
            label: 'Nhập trả',
            colorCls: 'text-[#7c3aed]',
            iconHtml: `<svg class="w-3.5 h-3.5 shrink-0 text-[#7c3aed]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-label="Nhập trả"><title>Nhập trả</title><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.4" d="M3 10h10a5 5 0 010 10H9m-6-10l4-4m-4 4l4 4"/></svg>`
        };
    }
    if (isNhap) {
        return {
            key: 'nhap',
            label: 'Nhập kho',
            colorCls: 'text-[#107e3e]',
            iconHtml: `<svg class="w-3.5 h-3.5 shrink-0 text-[#107e3e]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-label="Nhập kho"><title>Nhập kho</title><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.3" d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1"/></svg>`
        };
    }
    return {
        key: 'xuat',
        label: 'Xuất kho',
        colorCls: 'text-[#c2410c]',
        iconHtml: `<svg class="w-3.5 h-3.5 shrink-0 text-[#c2410c]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-label="Xuất kho"><title>Xuất kho</title><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.3" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"/></svg>`
    };
}

// Render danh sách Đơn Hàng (Nút Chi Tiết mở view chuyên dụng, có phân trang & chọn nhiều để xuất tin nhắn)
function renderDonHangCards() {
    const container = document.getElementById('container-don-hang');
    if (!container) return;

    if (state.filteredDonHang.length === 0) {
        container.innerHTML = '';
        updatePaginationControls();
        return;
    }

    const totalPages = Math.max(1, Math.ceil(state.filteredDonHang.length / state.pageSize));
    if (state.donHangPage > totalPages) state.donHangPage = totalPages;
    if (state.donHangPage < 1) state.donHangPage = 1;

    const startIndex = (state.donHangPage - 1) * state.pageSize;
    const pageOrders = state.filteredDonHang.slice(startIndex, startIndex + state.pageSize);
    const isSelectionMode = state.selectedOrderIds && state.selectedOrderIds.size > 0;

    const headerStrip = `
        <div class="erp-list-header px-2 py-1 bg-[#e8ecef] border-b border-[#bfc7ce] flex items-center justify-between gap-2 text-[9px] sm:text-[10px] font-bold text-[#354a5f] uppercase tracking-normal sm:tracking-wide">
            <span class="truncate">Chứng Từ / Yêu Cầu / Mục Đích</span>
            <span class="shrink-0">Tiến Độ In</span>
        </div>
    `;

    const rowsHtml = pageOrders.map((dh, idx) => {
        const typeMeta = getOrderTypeMeta(dh);
        const formattedDate = (dh.thoi_gian || dh.ngay || dh.created_at) ? new Date(dh.thoi_gian || dh.ngay || dh.created_at).toLocaleDateString('vi-VN') : '';
        const maNxDisplay = formatOrderMaNxDisplay(dh);
        const reqInfo = [dh.yeu_cau, dh.nganh, formattedDate].filter(Boolean).join(' · ');

        const counts = (state.orderCounts && state.orderCounts[dh.ma_kho]) || null;
        const total = counts ? counts.total : 0;
        const printed = counts ? counts.printed : 0;
        const isFull = total > 0 && printed >= total;
        const isSelected = state.selectedOrderIds && state.selectedOrderIds.has(dh.ma_kho);
        const rowBg = isSelected
            ? 'bg-[#ddebfa] border-l-[3px] border-l-[#0a6ed1]'
            : (idx % 2 === 1 ? 'bg-[#f7f9fa] hover:bg-[#eaf3fc]' : 'bg-white hover:bg-[#eaf3fc]');

        let detailBtnHtml = '';
        if (counts && total > 0) {
            if (isFull) {
                detailBtnHtml = `
                    <button class="btn-view-order-detail flex-shrink-0 px-2 py-1 bg-[#eef8f1] text-[#107e3e] hover:bg-[#dff2e5] border border-[#8ec9a3] rounded-[2px] text-[11px] font-bold flex items-center gap-1" data-makho="${dh.ma_kho}" title="Đã in đủ ${printed}/${total} mã">
                        <span class="font-mono">✓ ${printed}/${total}</span>
                        <span class="text-[#1d2d3e] font-semibold border-l border-[#a7d7b8] pl-1">Mở</span>
                    </button>
                `;
            } else {
                detailBtnHtml = `
                    <button class="btn-view-order-detail erp-btn flex-shrink-0 px-2 py-1 text-[11px] font-semibold flex items-center gap-1" data-makho="${dh.ma_kho}" title="Đã in ${printed}/${total} mã">
                        <span class="font-mono font-bold text-[#354a5f]">${printed}/${total}</span>
                        <span class="border-l border-[#bfc7ce] pl-1">Mở</span>
                    </button>
                `;
            }
        } else {
            detailBtnHtml = `
                <button class="btn-view-order-detail erp-btn flex-shrink-0 px-2 py-1 text-[11px] font-semibold" data-makho="${dh.ma_kho}">
                    <span>Mở</span>
                </button>
            `;
        }

        const checkboxHtml = state.isSelectionModeDh ? `
            <div class="card-checkbox-wrap flex items-center justify-center pr-1 cursor-pointer flex-shrink-0" data-makho="${dh.ma_kho}" title="Chọn đơn này">
                <input type="checkbox" class="chk-select-order w-4 h-4 accent-[#0a6ed1] rounded-[1px] cursor-pointer pointer-events-none" data-makho="${dh.ma_kho}" ${isSelected ? 'checked' : ''}>
            </div>
        ` : '';

        return `
            <div class="card-don-hang px-2.5 py-2 flex items-center justify-between gap-2.5 cursor-pointer select-none transition-colors ${rowBg}" data-makho="${dh.ma_kho}">
                ${checkboxHtml}

                <div class="flex-1 min-w-0">
                    <!-- Hàng trên cùng: Icon loại chứng từ (không viền) & Mã NX cùng màu -->
                    <div class="flex items-center gap-1.5 mb-0.5 min-w-0">
                        ${typeMeta.iconHtml}
                        <span class="font-mono font-bold text-[13px] ${typeMeta.colorCls} tracking-tight truncate">${maNxDisplay}</span>
                    </div>

                    <!-- Hàng dưới: Người yêu cầu · Ngành · Ngày -->
                    <p class="text-[11px] text-[#1d2d3e] font-semibold truncate">
                        ${reqInfo || 'Chưa có thông tin'}
                    </p>

                    <!-- Dưới cùng: Mục Đích -->
                    <p class="text-[11px] text-[#556b82] truncate mt-0.5" title="${dh.muc_dich || ''}">
                        ${dh.muc_dich ? `<span class="text-[#7b8b9c]">MĐ:</span> ${dh.muc_dich}` : '<span class="text-[#89919a] italic">Chưa có mục đích</span>'}
                    </p>
                </div>

                <!-- Nút Chi Tiết -->
                ${detailBtnHtml}
            </div>
        `;
    }).join('');

    container.innerHTML = `${headerStrip}<div class="divide-y divide-[#dde2e7]">${rowsHtml}</div>`;

    // Bắt sự kiện ấn lâu (long-press) và click vào thẻ đơn hàng
    container.querySelectorAll('.card-don-hang').forEach(card => {
        const maKho = card.dataset.makho;

        // 1. Chạm trực tiếp vào ô checkbox bên trái -> Chọn/bỏ chọn ngay tức thì (1 chạm, không cần giữ)
        const chkWrap = card.querySelector('.card-checkbox-wrap');
        if (chkWrap) {
            chkWrap.addEventListener('click', (e) => {
                e.stopPropagation();
                e.preventDefault();
                toggleSelectOrder(maKho);
            });
        }

        // 2. Ấn giữ lâu (Long-press) - Đã sửa hoàn toàn trên điện thoại (chống rung tay micro-jitter và chặn menu hệ thống)
        let pressTimer = null;
        let didLongPress = false;
        let startX = 0;
        let startY = 0;

        const startLongPress = (e) => {
            didLongPress = false;
            if (e.touches && e.touches.length > 0) {
                startX = e.touches[0].clientX;
                startY = e.touches[0].clientY;
            } else {
                startX = e.clientX || 0;
                startY = e.clientY || 0;
            }
            pressTimer = setTimeout(() => {
                didLongPress = true;
                if (navigator.vibrate) {
                    try { navigator.vibrate(60); } catch (ex) { }
                }
                state.isSelectionModeDh = true;
                toggleSelectOrder(maKho, true);
            }, 380);
        };

        const cancelLongPress = () => {
            if (pressTimer) {
                clearTimeout(pressTimer);
                pressTimer = null;
            }
        };

        card.addEventListener('touchstart', (e) => {
            startLongPress(e);
        }, { passive: true });

        card.addEventListener('touchmove', (e) => {
            if (!pressTimer) return;
            if (e.touches && e.touches.length > 0) {
                const moveDist = Math.hypot(e.touches[0].clientX - startX, e.touches[0].clientY - startY);
                // Nếu ngón tay di chuyển thực tế > 12px (vuốt cuộn trang) thì mới hủy, rung nhẹ ngón tay không bị hủy!
                if (moveDist > 12) {
                    cancelLongPress();
                }
            }
        }, { passive: true });

        card.addEventListener('touchend', (e) => {
            cancelLongPress();
            if (didLongPress) {
                e.preventDefault();
                e.stopPropagation();
            }
        });

        card.addEventListener('touchcancel', cancelLongPress);

        // Chặn context menu của trình duyệt trên điện thoại khi đè giữ lâu
        card.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            e.stopPropagation();
        });

        card.addEventListener('mousedown', (e) => {
            if (e.button !== 0) return;
            startLongPress(e);
        });
        card.addEventListener('mousemove', (e) => {
            if (!pressTimer) return;
            const moveDist = Math.hypot((e.clientX || 0) - startX, (e.clientY || 0) - startY);
            if (moveDist > 8) cancelLongPress();
        });
        card.addEventListener('mouseup', cancelLongPress);

        // 3. Click bình thường: khi đang ở chế độ chọn thì chọn/bỏ chọn, khi bình thường mở Chi Tiết
        card.addEventListener('click', (e) => {
            if (e.target.closest('.btn-view-order-detail') || e.target.closest('.card-checkbox-wrap')) {
                return; // Để nút Chi Tiết & Checkbox xử lý riêng
            }
            if (state.isSelectionModeDh) {
                e.preventDefault();
                toggleSelectOrder(maKho);
            } else {
                openOrderDetailView(maKho);
            }
        });
    });

    // Bắt sự kiện bấm vào Chi Tiết để mở View chuyên dụng
    container.querySelectorAll('.btn-view-order-detail').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const maKho = btn.dataset.makho;
            openOrderDetailView(maKho);
        });
    });

    updatePaginationControls(pageOrders.length);
}

// Chế độ chọn nhiều đơn hàng
function toggleSelectOrder(maKho, forceAdd = false) {
    if (!state.selectedOrderIds) state.selectedOrderIds = new Set();
    if (forceAdd) {
        state.selectedOrderIds.add(maKho);
    } else {
        if (state.selectedOrderIds.has(maKho)) {
            state.selectedOrderIds.delete(maKho);
        } else {
            state.selectedOrderIds.add(maKho);
        }
    }
    updateOrderSelectionBar();
    renderDonHangCards();
}

function updateOrderSelectionBar() {
    const bar = document.getElementById('order-selection-bar');
    const pBar = document.getElementById('pagination-bar');
    const countEl = document.getElementById('selected-orders-count');
    const selectModeBtn = document.getElementById('btn-toggle-select-mode');
    const selectModeText = document.getElementById('btn-toggle-select-mode-text');
    if (!bar) return;

    if (state.currentView !== 'don-hang' || state.isViewingOrderDetail) {
        bar.classList.add('hidden');
        return;
    }

    const count = state.selectedOrderIds ? state.selectedOrderIds.size : 0;
    if (state.isSelectionModeDh || count > 0) {
        state.isSelectionModeDh = true;
        renderSelectModeButtonUI(true, count);
        if (count > 0) {
            bar.classList.remove('hidden');
            if (pBar) pBar.classList.add('hidden');
            if (countEl) countEl.textContent = count;
        } else {
            bar.classList.add('hidden');
            if (pBar) {
                const startIndex = (state.donHangPage - 1) * state.pageSize;
                const pageOrders = state.filteredDonHang.slice(startIndex, startIndex + state.pageSize);
                updatePaginationControls(pageOrders.length);
            }
        }
    } else {
        bar.classList.add('hidden');
        renderSelectModeButtonUI(false, 0);
        if (pBar) {
            const startIndex = (state.donHangPage - 1) * state.pageSize;
            const pageOrders = state.filteredDonHang.slice(startIndex, startIndex + state.pageSize);
            updatePaginationControls(pageOrders.length);
        }
    }
}

function initOrderSelectionEvents() {
    const cancelBtn = document.getElementById('btn-cancel-order-selection');
    if (cancelBtn) {
        cancelBtn.addEventListener('click', () => {
            state.isSelectionModeDh = false;
            if (state.selectedOrderIds) state.selectedOrderIds.clear();
            updateOrderSelectionBar();
            renderDonHangCards();
        });
    }

    const selectAllBtn = document.getElementById('btn-select-all-orders');
    if (selectAllBtn) {
        selectAllBtn.addEventListener('click', () => {
            const startIndex = (state.donHangPage - 1) * state.pageSize;
            const pageOrders = state.filteredDonHang.slice(startIndex, startIndex + state.pageSize);
            const allSelected = pageOrders.every(dh => state.selectedOrderIds.has(dh.ma_kho));
            if (allSelected) {
                pageOrders.forEach(dh => state.selectedOrderIds.delete(dh.ma_kho));
            } else {
                pageOrders.forEach(dh => state.selectedOrderIds.add(dh.ma_kho));
            }
            updateOrderSelectionBar();
            renderDonHangCards();
        });
    }

    const selectModeBtn = document.getElementById('btn-toggle-select-mode');
    if (selectModeBtn) {
        selectModeBtn.addEventListener('click', () => {
            if (state.activeTab === 'ton-kho') {
                state.isSelectionModeTk = !state.isSelectionModeTk;
                if (!state.isSelectionModeTk) {
                    if (state.selectedTonKhoIds) state.selectedTonKhoIds.clear();
                }
                updateTonKhoSelectionUI();
                renderTonKhoCards();
            } else if (state.isViewingOrderDetail && state.activeOrderDh) {
                state.isSelectionModeDetail = !state.isSelectionModeDetail;
                if (state.isSelectionModeDetail) {
                    const items = state.currentOrderItems || [];
                    state.selectedDetailItemIds = new Set(items.map((i, idx) => (i.id !== undefined && i.id !== null ? String(i.id) : `idx-${idx}`)));
                }
                updateDetailSelectionUI();
                renderOrderDetailItems(state.activeOrderDh, state.currentOrderItems || []);
            } else {
                state.isSelectionModeDh = !state.isSelectionModeDh;
                if (!state.isSelectionModeDh) {
                    if (state.selectedOrderIds) state.selectedOrderIds.clear();
                }
                updateOrderSelectionBar();
                renderDonHangCards();
            }
        });
    }

    const exportBtn = document.getElementById('btn-export-messages-action');
    if (exportBtn) {
        exportBtn.addEventListener('click', () => handleExportMessagesFromInTem());
    }

    const batchShipBtn = document.getElementById('btn-batch-print-shipping-action');
    if (batchShipBtn) {
        batchShipBtn.addEventListener('click', printBatchOrdersShippingLabels);
    }
}

// --------------------------------------------------------------------------
// LOGIC CHỌN VÀ IN HÀNG LOẠT VẬT TƯ TỒN KHO
// --------------------------------------------------------------------------
function toggleSelectTonKho(itemKey, forceAdd = false) {
    if (!state.selectedTonKhoIds) state.selectedTonKhoIds = new Set();
    if (forceAdd) {
        state.selectedTonKhoIds.add(itemKey);
    } else {
        if (state.selectedTonKhoIds.has(itemKey)) {
            state.selectedTonKhoIds.delete(itemKey);
        } else {
            state.selectedTonKhoIds.add(itemKey);
        }
    }
    updateTonKhoSelectionUI();
    renderTonKhoCards();
}

function updateTonKhoSelectionUI() {
    const bar = document.getElementById('tonkho-selection-bar');
    const pBar = document.getElementById('pagination-bar');
    const countEl = document.getElementById('selected-tonkho-count');
    const selectModeBtn = document.getElementById('btn-toggle-select-mode');
    const selectModeText = document.getElementById('btn-toggle-select-mode-text');
    const batchBtnText = document.getElementById('btn-batch-print-tonkho-text');
    if (!bar) return;

    if (state.currentView !== 'ton-kho') {
        bar.classList.add('hidden');
        return;
    }

    const count = state.selectedTonKhoIds ? state.selectedTonKhoIds.size : 0;
    if (state.isSelectionModeTk || count > 0) {
        state.isSelectionModeTk = true;
        renderSelectModeButtonUI(true, count);
        if (count > 0) {
            bar.classList.remove('hidden');
            if (pBar) pBar.classList.add('hidden');
            if (countEl) countEl.textContent = count;
            if (batchBtnText) batchBtnText.textContent = String(count);
        } else {
            bar.classList.add('hidden');
            if (pBar) {
                const startIndex = (state.tonKhoPage - 1) * state.pageSize;
                const pageItems = state.filteredTonKho.slice(startIndex, startIndex + state.pageSize);
                updatePaginationControls(pageItems.length);
            }
        }
    } else {
        bar.classList.add('hidden');
        renderSelectModeButtonUI(false, 0);
        if (pBar) {
            const startIndex = (state.tonKhoPage - 1) * state.pageSize;
            const pageItems = state.filteredTonKho.slice(startIndex, startIndex + state.pageSize);
            updatePaginationControls(pageItems.length);
        }
    }
}

function initTonKhoSelectionEvents() {
    const cancelBtn = document.getElementById('btn-cancel-tonkho-selection');
    if (cancelBtn) {
        cancelBtn.addEventListener('click', () => {
            state.isSelectionModeTk = false;
            if (state.selectedTonKhoIds) state.selectedTonKhoIds.clear();
            updateTonKhoSelectionUI();
            renderTonKhoCards();
        });
    }

    const selectAllBtn = document.getElementById('btn-select-all-tonkho');
    if (selectAllBtn) {
        selectAllBtn.addEventListener('click', () => {
            const startIndex = (state.tonKhoPage - 1) * state.pageSize;
            const pageItems = state.filteredTonKho.slice(startIndex, startIndex + state.pageSize);
            const allSelected = pageItems.every(item => {
                const key = item.id !== undefined && item.id !== null ? String(item.id) : (item.ma_vt + '___' + (item.lot || '') + '___' + (item.tray || ''));
                return state.selectedTonKhoIds.has(key);
            });
            if (allSelected) {
                pageItems.forEach(item => {
                    const key = item.id !== undefined && item.id !== null ? String(item.id) : (item.ma_vt + '___' + (item.lot || '') + '___' + (item.tray || ''));
                    state.selectedTonKhoIds.delete(key);
                });
            } else {
                pageItems.forEach(item => {
                    const key = item.id !== undefined && item.id !== null ? String(item.id) : (item.ma_vt + '___' + (item.lot || '') + '___' + (item.tray || ''));
                    state.selectedTonKhoIds.add(key);
                });
            }
            updateTonKhoSelectionUI();
            renderTonKhoCards();
        });
    }

    const batchPrintBtn = document.getElementById('btn-batch-print-tonkho-action');
    if (batchPrintBtn) {
        batchPrintBtn.addEventListener('click', doPrintSelectedTonKhoItems);
    }
}

// In các tem tồn kho đã chọn (Luôn bật hàng mẫu theo quy định in tồn kho)
function doPrintSelectedTonKhoItems() {
    if (!state.selectedTonKhoIds || state.selectedTonKhoIds.size === 0) {
        showToast("Vui lòng chọn ít nhất 1 vật tư để in!", true);
        return;
    }

    const selectedItems = state.tonKhoList.filter(item => {
        const key = item.id !== undefined && item.id !== null ? String(item.id) : (item.ma_vt + '___' + (item.lot || '') + '___' + (item.tray || ''));
        return state.selectedTonKhoIds.has(key);
    });

    if (selectedItems.length === 0) {
        showToast("Không tìm thấy thông tin vật tư đã chọn!", true);
        return;
    }

    doPrintAllTonKhoItems(selectedItems);
}

async function doPrintAllTonKhoItems(items) {
    if (!items || items.length === 0) return;
    const ip = state.settings.ip || localStorage.getItem('printer_ip');
    const port = state.settings.port || 9100;

    showToast(`Đang gửi in ${items.length} tem...`);

    // 1. In Socket trực tiếp qua App Android (chạy ngầm, không đơ giao diện)
    if (ip && hasNativeDirectPrinter()) {
        let allParts = [];
        items.forEach(item => {
            allParts = allParts.concat(generateTsplParts(item, null, true, 1));
        });
        const allTspl = assembleTsplPayload(allParts);

        // Thoát chế độ chọn ngay để người dùng thao tác tiếp mượt mà
        state.selectedTonKhoIds.clear();
        state.isSelectionModeTk = false;
        updateTonKhoSelectionUI();
        renderTonKhoCards();

        sendToPrinterAsync(ip, port, allTspl)
            .then(() => {
                state.settings.connected = true;
                localStorage.setItem('printer_connected', 'true');
                updateHeaderStatus();
                playSuccessSoundAndVibrate();
                showToast(`✓ Đã in ${items.length} tem`);
            })
            .catch(err => {
                state.settings.connected = false;
                localStorage.setItem('printer_connected', 'false');
                updateHeaderStatus();
                console.error("Lỗi in trực tiếp tem tồn kho:", err);
                showToast(formatPrinterError(err, ip), true);
            });
        return;
    }

    // 2. Fallback in Trình duyệt
    const labelArea = document.getElementById('label-area');
    if (!labelArea) return;
    const tkSpec = getEffectiveLabelSpec(items[0], null);
    setPrintPageSize(`${tkSpec.widthMm}mm`, `${tkSpec.heightMm}mm`);
    applyPrinterMargins(tkSpec.widthMm, tkSpec.heightMm, tkSpec.templateType);
    labelArea.innerHTML = items.map(item => generateLabelHTML(item, null, true)).join('');
    document.body.classList.add('printing-labels');
    setTimeout(() => {
        window.print();
        document.body.classList.remove('printing-labels');
        labelArea.innerHTML = '';
        playSuccessSoundAndVibrate();
        showToast(`Đã gửi in ${items.length} tem`);
        state.selectedTonKhoIds.clear();
        state.isSelectionModeTk = false;
        updateTonKhoSelectionUI();
        renderTonKhoCards();
    }, 250);
}

// Logic Modal Xuất Tin Nhắn (Chuẩn y như trên app chính)
window.currentExportBlocks = [];

async function handleExportMessagesFromInTem(targetIds = null) {
    let selectedIds = [];
    if (Array.isArray(targetIds) && targetIds.length > 0) {
        selectedIds = targetIds;
    } else {
        selectedIds = Array.from(state.selectedOrderIds || []);
    }

    if (selectedIds.length === 0) {
        showToast('Vui lòng chọn ít nhất một đơn hàng!', true);
        return;
    }

    // Luôn lấy dữ liệu mới nhất (đặc biệt là ghi chú) của các đơn đã chọn từ bảng don_hang của app chính
    try {
        const { data: latestOrders } = await sb.from('don_hang').select('*').in('ma_kho', selectedIds);
        if (latestOrders && latestOrders.length > 0) {
            latestOrders.forEach(lo => {
                const existing = state.donHangList.find(d => d.ma_kho === lo.ma_kho);
                if (existing) Object.assign(existing, lo);
            });
        }
    } catch (e) {
        console.warn("Lỗi đồng bộ ghi chú từ app chính:", e);
    }

    const selectedOrders = state.donHangList.filter(dh => selectedIds.includes(dh.ma_kho));
    if (selectedOrders.length === 0) return;

    window.currentExportBlocks = [];

    selectedOrders.forEach(order => {
        const nganh = order.nganh || '';
        const yeu_cau = order.yeu_cau || '';
        const ghi_chu = (order.ghi_chu || '').trim();
        const ma_nx = order.ma_nx || order.ma_kho || '';

        // Tách các khối địa chỉ bằng chuỗi gạch ngang dài
        const parts = ghi_chu.split(/_{5,}/).map(p => p.trim()).filter(p => p.length > 0);
        if (parts.length === 0 && ghi_chu.length > 0) parts.push(ghi_chu);
        if (parts.length === 0) parts.push(''); // Cột mục đích không liên quan, lấy đúng ghi chú

        parts.forEach(part => {
            const slRegex = /Số Lượng\s*:\s*([\d\s\u2026\.]+)\s*Kiện/i;
            const slMatch = part.match(slRegex);

            let slText = '... Kiện';
            let guiText = part;

            if (slMatch) {
                slText = slMatch[1].trim() + ' Kiện';
                guiText = part.replace(slMatch[0], '').trim();
                guiText = guiText.replace(/^[\s\-\n\r:]+|[\s\-\n\r:]+$/g, '');
            } else {
                guiText = part.replace(/^[\s\-\n\r:]+|[\s\-\n\r:]+$/g, '');
            }

            // Loại bỏ chữ "Gửi:" ở đầu nếu có sẵn trong ghi chú để tránh lặp từ
            guiText = guiText.replace(/^(Gửi\s*:\s*)+/i, '').trim();

            window.currentExportBlocks.push({
                checked: true,
                orderId: order.ma_kho,
                muc_dich: order.muc_dich || '',
                ma_nx,
                team: `${nganh} - ${removeVietnameseTones(yeu_cau)}`,
                nganh,
                yeu_cau,
                guiText,
                slText,
                isEditing: false
            });
        });
    });

    if (window.currentExportBlocks.length === 0) {
        showToast('Không có nội dung ghi chú nào để xuất.', true);
        return;
    }

    renderExportBlocks();
    const selectAllCb = document.getElementById('msg-export-select-all');
    if (selectAllCb) selectAllCb.checked = true;
    document.getElementById('msg-export-modal').classList.remove('hidden');
}

function renderExportBlocks() {
    const listContainer = document.getElementById('msg-export-list');
    if (!listContainer) return;

    let displayCounter = 1;
    listContainer.innerHTML = window.currentExportBlocks.map((block, index) => {
        const currentDisplayIndex = block.checked ? displayCounter++ : '-';
        const isEditing = block.isEditing || false;

        if (isEditing) {
            return `
                <div class="bg-[#eaf3fc] p-2.5 rounded-[2px] border border-[#0a6ed1] space-y-2 text-xs" onclick="event.stopPropagation()">
                    <div class="flex justify-between items-center pb-1 border-b border-[#b9d6f2]">
                        <span class="font-bold text-[#0854a0] text-xs uppercase">Sửa tem #${index + 1}</span>
                        <div class="flex gap-1">
                            <button type="button" class="erp-btn-primary w-7 h-6 flex items-center justify-center p-0" onclick="saveExportBlock(${index})" title="Lưu" aria-label="Lưu">${getSaveFloppyIconSvg('w-3.5 h-3.5')}</button>
                            <button type="button" class="erp-btn px-2 py-0.5 font-semibold text-[11px]" onclick="cancelEditExportBlock(${index})">Hủy</button>
                        </div>
                    </div>
                    <div class="space-y-1.5 text-xs">
                        <div>
                            <span class="text-[10px] font-bold text-[#556b82] uppercase">Mã NX:</span>
                            <input type="text" id="edit-ma-nx-${index}" class="erp-input w-full px-2 py-1 font-mono text-xs" value="${block.ma_nx || ''}">
                        </div>
                        <div>
                            <span class="text-[10px] font-bold text-[#556b82] uppercase">Gửi (Địa chỉ / Ghi chú):</span>
                            <textarea id="edit-guiText-${index}" class="erp-input w-full px-2 py-1 h-14 text-xs">${block.guiText || ''}</textarea>
                        </div>
                        <div>
                            <span class="text-[10px] font-bold text-[#556b82] uppercase">Số lượng:</span>
                            <input type="text" id="edit-slText-${index}" class="erp-input w-full px-2 py-1 font-mono text-xs" value="${(block.slText || '').replace(/\D/g, '')}" placeholder="Số kiện">
                        </div>
                    </div>
                </div>
            `;
        }

        return `
            <div class="bg-white p-2 rounded-[2px] border flex gap-2 items-start cursor-pointer transition-colors ${block.checked ? 'border-[#0a6ed1] border-l-[3px] bg-white' : 'border-[#c1c8d0] opacity-60 bg-[#f5f7f9]'}" onclick="toggleExportBlock(${index})">
                <input type="checkbox" class="mt-0.5 w-3.5 h-3.5 cursor-pointer accent-[#0a6ed1] rounded-[1px]" ${block.checked ? 'checked' : ''} onclick="event.stopPropagation(); toggleExportBlock(${index})">
                <div class="flex-1 min-w-0">
                    <div class="flex justify-between items-start mb-0.5">
                        <span class="font-mono font-bold text-xs text-[#0854a0]">
                            ${block.checked ? `(${currentDisplayIndex})` : '(Bỏ)'} ${block.ma_nx}
                        </span>
                        <div class="flex items-center gap-1">
                            <button type="button" class="text-[#0a6ed1] hover:bg-[#eaf3fc] p-0.5 rounded-[2px]" title="Sửa" onclick="event.stopPropagation(); startEditExportBlock(${index})">
                                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
                            </button>
                            <button type="button" class="text-[#556b82] hover:text-[#bb0000] hover:bg-[#fff2f2] p-0.5 rounded-[2px]" title="Xóa" onclick="event.stopPropagation(); removeExportBlock(${index})">
                                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                            </button>
                        </div>
                    </div>
                    <div class="text-[11px] text-[#1d2d3e] space-y-0.5 select-none leading-snug">
                        <p><strong class="text-[#556b82]">Gửi:</strong> ${block.guiText || '...'}</p>
                        <p class="font-mono font-bold text-[#1d2d3e]"><strong class="text-[#556b82] font-sans">SL:</strong> ${block.slText || '...'}</p>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    updateExportTextarea();
}

window.startEditExportBlock = function (index) {
    if (window.currentExportBlocks[index]) {
        window.currentExportBlocks[index].isEditing = true;
        renderExportBlocks();
        const maNxEl = document.getElementById(`edit-ma-nx-${index}`);
        if (maNxEl) {
            try { maNxEl.focus({ preventScroll: true }); } catch (_) { maNxEl.focus(); }
            moveCaretToEnd(maNxEl);
            setTimeout(() => {
                if (document.activeElement === maNxEl) moveCaretToEnd(maNxEl);
            }, 30);
        }
    }
};

window.cancelEditExportBlock = function (index) {
    if (window.currentExportBlocks[index]) {
        window.currentExportBlocks[index].isEditing = false;
        renderExportBlocks();
    }
};

window.saveExportBlock = function (index) {
    const ma_nx = document.getElementById(`edit-ma-nx-${index}`).value.trim();
    const guiText = document.getElementById(`edit-guiText-${index}`).value.trim();
    let slRaw = document.getElementById(`edit-slText-${index}`).value.trim();

    let slText = slRaw;
    if (slRaw && !isNaN(slRaw)) {
        slText = slRaw + ' Kiện';
    } else if (!slRaw) {
        slText = '1 Kiện';
    }

    window.currentExportBlocks[index] = {
        ...window.currentExportBlocks[index],
        ma_nx,
        guiText,
        slText,
        isEditing: false
    };
    renderExportBlocks();
};

window.removeExportBlock = function (index) {
    window.currentExportBlocks.splice(index, 1);
    renderExportBlocks();
};

window.addExportBlock = function () {
    window.currentExportBlocks.push({
        checked: true,
        isEditing: true,
        ma_nx: 'CUSTOM',
        team: 'WHB4',
        nganh: 'WHB4',
        yeu_cau: 'Admin',
        muc_dich: '',
        guiText: '',
        slText: '1 Kiện'
    });
    renderExportBlocks();
    const listContainer = document.getElementById('msg-export-list');
    setTimeout(() => { if (listContainer) listContainer.scrollTop = listContainer.scrollHeight; }, 50);
};

window.toggleExportBlock = function (index) {
    if (window.currentExportBlocks[index]) {
        window.currentExportBlocks[index].checked = !window.currentExportBlocks[index].checked;
        renderExportBlocks();

        const allChecked = window.currentExportBlocks.every(b => b.checked);
        const selAllEl = document.getElementById('msg-export-select-all');
        if (selAllEl) selAllEl.checked = allChecked;
    }
};

// Format thống nhất 1 mẫu tin nhắn cho TẤT CẢ các nút Copy / Sao chép tin nhắn (có "Gửi : ", không gồm Mục đích)
function formatShippingCopyMessages(blocks) {
    let counter = 1;
    return (blocks || []).map(block => {
        const cleanGui = String(block?.guiText || '').trim().replace(/^(Gửi\s*:\s*)+/i, '').trim();
        const maNx = String(block?.ma_nx || '').trim();
        const sender = block?.customSender
            ? String(block.customSender).trim()
            : ['WHB4', (block?.nganh && block.nganh !== 'WHB4') ? block.nganh : '', block?.yeu_cau].filter(Boolean).join(' - ');
        const header = maNx ? `(${counter}) ${maNx} | ${sender || 'WHB4'}` : `(${counter}) ${sender || 'WHB4'}`;
        const slText = String(block?.slText || '1 Kiện').trim();

        const lines = [
            header,
            `Gửi : ${cleanGui}`,
            `Số Lượng : ${slText}`
        ];
        counter++;
        return lines.join('\n') + '\n-------\n\n';
    }).join('').trim();
}

async function copyTextWithFallback(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch (_) { }
    }
    try {
        const tmp = document.createElement('textarea');
        tmp.value = text;
        tmp.style.position = 'fixed';
        tmp.style.opacity = '0';
        document.body.appendChild(tmp);
        tmp.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(tmp);
        return Boolean(ok);
    } catch (err) {
        console.warn('Sao chép clipboard thất bại:', err);
        return false;
    }
}

function updateExportTextarea() {
    const contentArea = document.getElementById('msg-export-content');
    if (!contentArea) return;
    const checkedBlocks = (window.currentExportBlocks || []).filter(b => b.checked);
    contentArea.value = formatShippingCopyMessages(checkedBlocks);
}

function initMsgExportModalEvents() {
    const modal = document.getElementById('msg-export-modal');
    const closeBtn = document.getElementById('close-msg-modal-btn');
    const cancelBtn = document.getElementById('cancel-msg-modal-btn');
    const copyBtn = document.getElementById('copy-msg-btn');
    const selectAllCb = document.getElementById('msg-export-select-all');
    const addBtn = document.getElementById('msg-export-add-btn');
    const modalPrintShippingBtn = document.getElementById('btn-modal-print-shipping');

    if (modalPrintShippingBtn) {
        modalPrintShippingBtn.addEventListener('click', () => {
            const checkedBlocks = (window.currentExportBlocks || []).filter(b => b.checked);
            if (checkedBlocks.length === 0) {
                showToast('Vui lòng chọn ít nhất một tem để in phiếu VC!', true);
                return;
            }

            const ip = state.settings.ip || localStorage.getItem('printer_ip');
            const port = state.settings.port || 9100;

            showToast(`Đang gửi in ${checkedBlocks.length} phiếu VC...`);

            // 1. IN TRỰC TIẾP QUA TSPL SOCKET (CHẠY NGẦM KHÔNG ĐƠ UI)
            if (ip && hasNativeDirectPrinter()) {
                let allParts = [];
                checkedBlocks.forEach(block => {
                    let totalKien = 1;
                    const matchedNum = parseInt((block.slText || '').replace(/\D/g, ''), 10);
                    if (!isNaN(matchedNum) && matchedNum > 0) totalKien = matchedNum;
                    for (let i = 1; i <= totalKien; i++) {
                        allParts = allParts.concat(generateShippingTsplParts(block, i, totalKien));
                    }
                });
                const tsplPayload = assembleTsplPayload(allParts);

                sendToPrinterAsync(ip, port, tsplPayload)
                    .then(() => {
                        state.settings.connected = true;
                        localStorage.setItem('printer_connected', 'true');
                        updateHeaderStatus();
                        playSuccessSoundAndVibrate();
                        showToast(`✓ Đã in ${checkedBlocks.length} phiếu VC`);
                    })
                    .catch(e => {
                        state.settings.connected = false;
                        localStorage.setItem('printer_connected', 'false');
                        updateHeaderStatus();
                        console.error("Lỗi in trực tiếp modal VC:", e);
                        showToast(formatPrinterError(e, ip), true);
                    });
                return;
            }

            // 2. FALLBACK IN TRÌNH DUYỆT
            const labelArea = document.getElementById('label-area');
            if (!labelArea) return;

            setPrintPageSize(`${state.settings.vcWidth || 74}mm`, `${state.settings.vcHeight || 104}mm`);
            applyPrinterMargins();

            let combinedHtml = '';
            checkedBlocks.forEach(block => {
                combinedHtml += generateSingleShippingLabelHtml(block);
            });

            labelArea.innerHTML = combinedHtml;
            document.body.classList.add('printing-labels', 'printing-shipping');
            setTimeout(() => {
                window.print();
                document.body.classList.remove('printing-labels', 'printing-shipping');
                labelArea.innerHTML = '';
                playSuccessSoundAndVibrate();
                showToast(`Đã gửi lệnh in phiếu vận chuyển cho ${checkedBlocks.length} tem!`);
            }, 250);
        });
    }

    const closeModal = () => modal.classList.add('hidden');
    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    if (cancelBtn) cancelBtn.addEventListener('click', closeModal);

    if (selectAllCb) {
        selectAllCb.addEventListener('change', (e) => {
            const isChecked = e.target.checked;
            (window.currentExportBlocks || []).forEach(b => b.checked = isChecked);
            renderExportBlocks();
        });
    }

    if (addBtn) {
        addBtn.addEventListener('click', window.addExportBlock);
    }

    if (copyBtn) {
        copyBtn.addEventListener('click', async () => {
            const checkedBlocks = (window.currentExportBlocks || []).filter(b => b.checked);
            if (checkedBlocks.length === 0) {
                showToast('Vui lòng chọn ít nhất một địa chỉ để copy.', true);
                return;
            }

            const copyText = formatShippingCopyMessages(checkedBlocks);
            const copiedOk = await copyTextWithFallback(copyText);
            if (copiedOk) {
                showToast('✓ Đã sao chép tin nhắn!');
            } else {
                showToast('Lỗi sao chép', true);
            }
        });
    }
}

// Tính tổng số kiện trong chuỗi ghi chú (chuẩn y chang app chính)
function calculateTotalKien(text) {
    if (!text) return 0;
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

// Tách ghi chú thành địa chỉ (gửi) và số kiện
function parseGhiChuDetails(ghiChu) {
    if (!ghiChu) return { guiText: '', slCount: '1' };
    const slRegex = /Số Lượng\s*:\s*([\d\s\u2026\.]+)\s*Kiện/i;
    const slMatch = ghiChu.match(slRegex);
    let slCount = '1';
    let guiText = ghiChu;

    if (slMatch) {
        slCount = slMatch[1].trim();
        guiText = ghiChu.replace(slMatch[0], '').trim();
        guiText = guiText.replace(/^[\s\-\n\r:]+|[\s\-\n\r:]+$/g, '');
    }
    guiText = guiText.replace(/^(Gửi\s*:\s*)+/i, '').trim();
    return { guiText, slCount };
}

// Chặn chuỗi sự kiện popstate + hashchange bắn kép khi đóng Chi Tiết Đơn Hàng (tránh văng thẳng ra Trang Chủ)
let ignoreHistoryBackUntil = 0;

// Đóng View Chi Tiết Đơn Hàng và quay về danh sách (xóa lọc & trả tên tab về Đơn Hàng)
function closeOrderDetailView(fromHistory = false) {
    const detailView = document.getElementById('view-order-detail');
    const donHangContainer = document.getElementById('container-don-hang');
    const pBar = document.getElementById('pagination-bar');

    if (!state.isViewingOrderDetail && (!detailView || detailView.classList.contains('hidden'))) {
        return false;
    }

    if (detailView) detailView.classList.add('hidden');
    if (state.currentView === 'don-hang') {
        if (donHangContainer) donHangContainer.classList.remove('hidden');
        if (pBar) pBar.classList.remove('hidden');
    }

    state.isViewingOrderDetail = false;
    state.activeOrderDh = null;
    state.selectedDh = null;

    // Xóa sạch bộ lọc, tìm kiếm & chế độ chọn khi thoát ra view Danh sách Đơn Hàng
    state.detailSearchQuery = '';
    state.detailStatusFilter = 'all';
    state.detailTraySort = 'default';
    state.detailSmartSort = false;
    state._hadPendingDetailItems = false;
    state.isSelectionModeDetail = false;
    state.orderPrintQtyMode = null;
    state.orderPrintQtyUserChanged = false;
    updateOrderAutoPrintButtonUI();
    updateOrderTraySortButtonUI();
    updateOrderSmartSortButtonUI(false);
    state.donHangSearchQuery = '';
    state.orderStatusFilter = 'all';
    state.orderTypeFilter = 'all';
    state.donHangPage = 1;

    updateDonHangTabLabel();
    syncToolbarForCurrentView();

    // Đặt cờ chặn popstate/hashchange bắn nối đuôi khi lùi #detail -> dừng đúng ở Danh Sách Đơn Hàng!
    ignoreHistoryBackUntil = Date.now() + 400;
    if (!fromHistory && window.location.hash === '#detail') {
        window.history.back();
    }
    if (state.currentView === 'don-hang') {
        filterData();
    }
    setTimeout(() => focusActiveViewInput(), 80);
    return true;
}

// Hàm toàn cục cho Android Native (BridgeActivity / OnBackPressedDispatcher) gọi trực tiếp
window.handleAndroidBackPressed = function () {
    const camModal = document.getElementById('modal-camera-scanner');
    if (camModal && !camModal.classList.contains('hidden')) {
        closeCameraScanner();
        return true;
    }

    const imgLightboxModal = document.getElementById('modal-image-lightbox');
    if (imgLightboxModal && !imgLightboxModal.classList.contains('hidden')) {
        imgLightboxModal.classList.add('hidden');
        return true;
    }

    const editTkModal = document.getElementById('modal-edit-tonkho');
    if (editTkModal && !editTkModal.classList.contains('hidden')) {
        if (state.isEditTonKhoMode && state.isEditTonKhoDirty) {
            showToast('Chưa lưu thay đổi', true);
            return true;
        }
        editTkModal.classList.add('hidden');
        state.editingTonKhoItem = null;
        state.isEditTonKhoMode = false;
        state.isEditTonKhoDirty = false;
        setTimeout(() => focusActiveViewInput(), 80);
        return true;
    }

    const inlineDrop = document.getElementById('sap-inline-droplist');
    if (inlineDrop) {
        inlineDrop.remove();
        return true;
    }

    if (state.isSettingsOverlayOpen) {
        closeSettingsOverlay();
        return true;
    }

    const modals = [
        'modal-update-changelog',
        'modal-sap-user-action',
        'msg-export-modal',
        'modal-print-bottom-sheet',
        'modal-shipping-preview',
        'modal-add-tonkho',
        'modal-download-app'
    ];
    for (const modalId of modals) {
        const m = document.getElementById(modalId);
        if (m && !m.classList.contains('hidden')) {
            m.classList.add('hidden');
            setTimeout(() => focusActiveViewInput(), 80);
            return true;
        }
    }

    const detailView = document.getElementById('view-order-detail');
    if (state.currentView === 'don-hang' && detailView && !detailView.classList.contains('hidden')) {
        closeOrderDetailView(false);
        return true;
    }

    if (state.currentView !== 'home') {
        navigateToView('home');
        return true;
    }

    return false;
};

// Thiết lập điều hướng nút Back (Chuột máy tính, Cử chỉ vuốt mép điện thoại & Phím cứng Android)
function setupMobileBackNavigation() {
    // 1. Reset hash khi tải trang nếu có hash dư thừa
    if (window.location.hash === '#detail') {
        try {
            window.history.replaceState(null, '', window.location.pathname + window.location.search);
        } catch (e) { }
    }

    // 2. Bắt trực tiếp nút Back trên chuột máy tính (Mouse Button 3 / 4)
    const handleMouseBackButton = (e) => {
        if (e.button === 3 || e.button === 4) {
            const detailView = document.getElementById('view-order-detail');
            if (detailView && !detailView.classList.contains('hidden')) {
                e.preventDefault();
                e.stopPropagation();
                closeOrderDetailView(false);
            }
        }
    };
    window.addEventListener('mouseup', handleMouseBackButton, true);
    window.addEventListener('pointerup', handleMouseBackButton, true);

    // 3. Lắng nghe sự kiện lùi trang (Back chuột, phím Alt+Left, cử chỉ trình duyệt)
    const handleHistoryBack = () => {
        if (Date.now() < ignoreHistoryBackUntil) return;
        const camModal = document.getElementById('modal-camera-scanner');
        if (camModal && !camModal.classList.contains('hidden')) {
            closeCameraScanner();
            return;
        }
        const imgLightboxModal = document.getElementById('modal-image-lightbox');
        if (imgLightboxModal && !imgLightboxModal.classList.contains('hidden')) {
            imgLightboxModal.classList.add('hidden');
            return;
        }
        // A. Đóng modal nếu có modal đang mở
        const editTkModal = document.getElementById('modal-edit-tonkho');
        if (editTkModal && !editTkModal.classList.contains('hidden')) {
            if (state.isEditTonKhoMode && state.isEditTonKhoDirty) {
                showToast('Chưa lưu thay đổi', true);
                return;
            }
            editTkModal.classList.add('hidden');
            state.editingTonKhoItem = null;
            state.isEditTonKhoMode = false;
            state.isEditTonKhoDirty = false;
            setTimeout(() => focusActiveViewInput(), 80);
            return;
        }

        const inlineDrop = document.getElementById('sap-inline-droplist');
        if (inlineDrop) {
            inlineDrop.remove();
            return;
        }

        if (state.isSettingsOverlayOpen) {
            closeSettingsOverlay();
            return;
        }

        const modals = [
            'modal-update-changelog',
            'modal-sap-user-action',
            'msg-export-modal',
            'modal-print-bottom-sheet',
            'modal-shipping-preview',
            'modal-download-app'
        ];
        for (const modalId of modals) {
            const m = document.getElementById(modalId);
            if (m && !m.classList.contains('hidden')) {
                m.classList.add('hidden');
                setTimeout(() => focusActiveViewInput(), 80);
                return;
            }
        }

        // B. Nếu view chi tiết đơn đang mở -> Đóng về danh sách đơn
        const detailView = document.getElementById('view-order-detail');
        if (state.currentView === 'don-hang' && detailView && !detailView.classList.contains('hidden')) {
            closeOrderDetailView(true);
            return;
        }

        // C. Nếu đang ở view con -> quay về Trang Chủ (giữ nguyên state)
        if (state.currentView !== 'home') {
            navigateToView('home');
        }
    };

    window.addEventListener('popstate', handleHistoryBack);
    window.addEventListener('hashchange', handleHistoryBack);

    // 4. Hỗ trợ cho Capacitor App nếu có plugin App
    if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) {
        window.Capacitor.Plugins.App.addListener('backButton', ({ canGoBack }) => {
            const handled = window.handleAndroidBackPressed();
            if (!handled) {
                if (canGoBack) {
                    window.history.back();
                } else {
                    window.Capacitor.Plugins.App.exitApp();
                }
            }
        });
    }
}

// Làm mới ngầm Chi Tiết Đơn Hàng đang mở (dùng cho Realtime & visibilitychange, không làm mất tab hay form đang sửa)
async function refreshActiveOrderDetail(maKho) {
    if (!state.isViewingOrderDetail || !state.activeOrderDh || state.activeOrderDh.ma_kho !== maKho) return;
    try {
        const [{ data: freshDh }, { data: freshItems }] = await Promise.all([
            sb.from('don_hang').select('*').eq('ma_kho', maKho).maybeSingle(),
            sb.from('chi_tiet').select('*').eq('ma_kho', maKho).order('stt', { ascending: true })
        ]);
        if (!state.isViewingOrderDetail || !state.activeOrderDh || state.activeOrderDh.ma_kho !== maKho) return;

        if (freshDh) {
            Object.assign(state.activeOrderDh, freshDh);
            const match = state.donHangList.find(d => d.ma_kho === maKho);
            if (match) Object.assign(match, freshDh);
            updateDonHangTabLabel();
        }
        if (freshItems) {
            // Giữ lại thông tin tray đã nạp trước đó nếu bản ghi mới chưa có
            const oldTrayMap = new Map();
            (state.currentOrderItems || []).forEach(old => {
                if (old.id !== undefined && old.tray) oldTrayMap.set(String(old.id), old.tray);
            });
            freshItems.forEach(item => {
                if (!item.tray && item.id !== undefined && oldTrayMap.has(String(item.id))) {
                    item.tray = oldTrayMap.get(String(item.id));
                }
            });
            state.currentOrderItems = freshItems;
            if (!state.orderCounts) state.orderCounts = {};
            state.orderCounts[maKho] = {
                total: freshItems.length,
                printed: freshItems.filter(i => i.is_printed).length
            };
            if (state.activeTab === 'don-hang') {
                renderOrderDetailItems(state.activeOrderDh, state.currentOrderItems);
            }
        }
    } catch (err) {
        console.warn("Lỗi làm mới ngầm chi tiết đơn:", err);
    }
}

// Mở View Chi Tiết Đơn Hàng (Dạng Phiếu Lấy Hàng chuyên nghiệp)
async function openOrderDetailView(maKho) {
    let dh = state.donHangList.find(d => d.ma_kho === maKho) || null;
    if (!dh) return;

    state.isViewingOrderDetail = true;
    state.activeOrderDh = dh;
    state.selectedDh = dh;

    // Reset bộ lọc, chú thích (mặc định đóng) & tìm kiếm riêng cho view Chi Tiết Đơn Hàng khi mở đơn mới
    state.detailSearchQuery = '';
    state.detailStatusFilter = 'all';
    state.detailTraySort = 'default';
    state.detailSmartSort = false;
    state.detailMergeDuplicates = Boolean(state.orderDetailMergeMap && state.orderDetailMergeMap[maKho]);
    state.isOrderHeaderCollapsed = true;
    state._hadPendingDetailItems = false;
    state.isSelectionModeDetail = false;
    state.orderPrintQtyMode = getDefaultOrderPrintQtyMode(dh);
    state.orderPrintQtyUserChanged = false;
    updateOrderAutoPrintButtonUI();
    updateOrderTraySortButtonUI();
    updateOrderSmartSortButtonUI(false);
    updateOrderInboundBoxPrintButtonUI(dh);
    if (typeof updateOrderMergeDupsButtonUI === 'function') updateOrderMergeDupsButtonUI([]);

    // Cập nhật tên Tab Đơn Hàng thành Mã NX & đồng bộ thanh công cụ
    updateDonHangTabLabel();
    syncToolbarForCurrentView();
    updateOrderScanModeUI();

    // Cập nhật URL hash #detail để nút Back trên chuột và cử chỉ vuốt mép trên điện thoại nhận diện chính xác
    if (window.location.hash !== '#detail') {
        window.history.pushState({ view: 'order-detail', maKho: maKho }, '', '#detail');
    } else {
        window.history.replaceState({ view: 'order-detail', maKho: maKho }, '', '#detail');
    }

    // Ẩn danh sách đơn & empty-state, hiện view chi tiết
    document.getElementById('container-don-hang').classList.add('hidden');
    document.getElementById('view-order-detail').classList.remove('hidden');
    const emptyState = document.getElementById('empty-state');
    if (emptyState) emptyState.classList.add('hidden');
    const pBar = document.getElementById('pagination-bar');
    if (pBar) pBar.classList.add('hidden');
    const orderBar = document.getElementById('order-selection-bar');
    if (orderBar) orderBar.classList.add('hidden');

    // Tự động đặt con trỏ vào ô quét mã QR / Barcode
    setTimeout(() => focusOrderScanInput(), 120);

    const isNhap = (dh.ma_kho || '').startsWith('IN.') || dh.loai_don === 'Nhap';

    const renderHeader = (orderData) => {
        const headerCard = document.getElementById('order-detail-header-card');
        if (!headerCard) return;

        const totalKien = calculateTotalKien(orderData.ghi_chu);
        const parsed = parseGhiChuDetails(orderData.ghi_chu);
        const typeMeta = getOrderTypeMeta(orderData);

        const isCollapsed = !!state.isOrderHeaderCollapsed;

        headerCard.innerHTML = `
            <div class="px-2 py-1 bg-[#e8ecef] ${isCollapsed ? '' : 'border-b border-[#bfc7ce]'} flex items-center justify-between gap-1.5">
                <div class="flex items-center gap-1.5 min-w-0">
                    ${typeMeta.iconHtml}
                    <span class="font-mono font-bold text-xs ${typeMeta.colorCls} tracking-tight truncate">${(orderData.ma_nx || orderData.ma_don) ? formatOrderMaNxDisplay(orderData) : orderData.ma_kho}</span>
                </div>
                <div class="flex items-center gap-0.5 shrink-0">
                    <button type="button" id="btn-edit-order-header" class="w-6 h-6 flex items-center justify-center rounded-[2px] hover:bg-white/70 shrink-0 text-[#0a6ed1]" title="Sửa thông tin đơn">
                        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"/></svg>
                    </button>
                    <button type="button" id="btn-toggle-header-collapse" class="w-6 h-6 flex items-center justify-center rounded-[2px] hover:bg-white/70 shrink-0 text-[#354a5f]" title="${isCollapsed ? 'Mở rộng' : 'Thu gọn'}">
                        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            ${isCollapsed
                                ? '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M19 9l-7 7-7-7"/>'
                                : '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 15l7-7 7 7"/>'}
                        </svg>
                    </button>
                </div>
            </div>

            <!-- CHẾ ĐỘ XEM BÌNH THƯỜNG -->
            <div id="order-header-view-mode" class="${isCollapsed ? 'hidden' : ''} p-2.5 space-y-1.5 bg-white">
                <div class="grid grid-cols-2 gap-2 text-[11px] text-[#556b82] pb-1.5 border-b border-[#ebeff2]">
                    <div>Yêu cầu: <strong class="text-[#1d2d3e]">${orderData.yeu_cau || '—'}</strong></div>
                    <div>Ngành: <strong class="text-[#1d2d3e]">${orderData.nganh || '—'}</strong></div>
                </div>
                <div class="text-[11px] text-[#556b82] leading-snug">
                    Mục đích: <span class="text-[#1d2d3e] font-medium whitespace-pre-wrap">${orderData.muc_dich || '—'}</span>
                </div>
                <div class="text-[11px] text-[#556b82] leading-snug pt-1.5 border-t border-[#ebeff2]">
                    <div class="flex items-center gap-2 mb-0.5">
                        <span class="font-semibold">Ghi chú:</span>
                        ${totalKien > 0 ? `<span class="bg-[#eaf3fc] text-[#0854a0] text-[10px] px-1.5 py-0 rounded-[2px] font-mono font-bold border border-[#b9d6f2]">Tổng: ${totalKien} Kiện</span>` : ''}
                    </div>
                    <div class="text-[#1d2d3e] font-mono text-[11px] whitespace-pre-wrap leading-relaxed select-text bg-[#f7f9fa] px-2 py-1.5 border border-[#dde2e7] rounded-[2px]">${orderData.ghi_chu ? orderData.ghi_chu : '<span class="text-[#89919a] font-sans">—</span>'}</div>
                </div>
            </div>

            <!-- CHẾ ĐỘ SỬA -->
            <div id="order-header-edit-mode" class="hidden space-y-2 p-2.5 bg-[#f5f7f9] text-xs">
                <div>
                    <label class="block text-[10px] uppercase font-bold text-[#556b82] mb-0.5">Mã NX <span class="text-[#bb0000]">*</span></label>
                    <input type="text" id="input-edit-ma-nx" class="erp-input w-full text-xs font-mono font-bold text-[#0854a0] px-2 py-1.5" value="${orderData.ma_nx || ''}">
                </div>
                <div>
                    <label class="block text-[10px] uppercase font-bold text-[#556b82] mb-0.5">Mục đích</label>
                    <textarea id="input-edit-muc-dich" rows="2" class="erp-input w-full text-xs px-2 py-1.5 leading-snug resize-y select-text">${orderData.muc_dich || ''}</textarea>
                </div>
                <div>
                    <div class="flex items-center justify-between mb-0.5">
                        <label class="block text-[10px] uppercase font-bold text-[#556b82]">Ghi chú</label>
                        <button type="button" id="btn-quick-add-kien" class="erp-btn text-[10px] px-2 py-0.5 font-bold flex items-center gap-0.5">
                            <span>+ Thêm kiện</span>
                        </button>
                    </div>
                    <textarea id="input-edit-ghi-chu" rows="4" class="erp-input w-full px-2 py-1.5 leading-snug resize-y select-text font-mono text-[11px]">${orderData.ghi_chu || ''}</textarea>
                </div>
                <div class="flex items-center justify-end gap-1.5 pt-1">
                    <button type="button" id="btn-cancel-header-edit" class="erp-btn px-3 py-1 text-xs font-semibold">
                        Hủy
                    </button>
                    <button type="button" id="btn-save-header-edit" class="erp-btn-primary w-10 h-8 flex items-center justify-center p-0" title="Lưu đơn hàng" aria-label="Lưu đơn hàng">
                        ${getSaveFloppyIconSvg('w-4 h-4 text-white')}
                    </button>
                </div>
            </div>
        `;

        // Bắt sự kiện chỉnh sửa & thu gọn/mở rộng khu thông tin đơn
        const editBtn = headerCard.querySelector('#btn-edit-order-header');
        const collapseBtn = headerCard.querySelector('#btn-toggle-header-collapse');
        const viewMode = headerCard.querySelector('#order-header-view-mode');
        const editMode = headerCard.querySelector('#order-header-edit-mode');
        const maNxInput = headerCard.querySelector('#input-edit-ma-nx');
        const mucDichInput = headerCard.querySelector('#input-edit-muc-dich');
        const ghiChuInput = headerCard.querySelector('#input-edit-ghi-chu');
        const quickGuiBtn = headerCard.querySelector('#btn-quick-add-gui');
        const quickKienBtn = headerCard.querySelector('#btn-quick-add-kien');
        const cancelBtn = headerCard.querySelector('#btn-cancel-header-edit');
        const saveBtn = headerCard.querySelector('#btn-save-header-edit');

        if (collapseBtn) {
            collapseBtn.onclick = () => {
                state.isOrderHeaderCollapsed = !state.isOrderHeaderCollapsed;
                renderHeader(orderData);
                setTimeout(() => focusOrderScanInput(), 50);
            };
        }

        // Logic thông minh giống hệt app chính: Tự động điền 'Số Lượng : ' và khi Enter tự động sinh 'Gửi : '
        if (ghiChuInput) {
            ghiChuInput.addEventListener('focus', function () {
                if (!this.value.trim()) {
                    this.value = 'Số Lượng : ';
                    const pos = this.value.length;
                    setTimeout(() => this.setSelectionRange(pos, pos), 0);
                }
            });

            ghiChuInput.addEventListener('keydown', function (e) {
                if (e.key === 'Enter' && !e.shiftKey) {
                    const start = this.selectionStart;
                    const text = this.value;
                    const lastLineStart = text.lastIndexOf('\n', start - 1) + 1;
                    const currentLine = text.substring(lastLineStart, start);

                    if (currentLine.startsWith('Số Lượng :') || currentLine.startsWith('Số Lượng:')) {
                        e.preventDefault();
                        let slRaw = currentLine.replace(/^Số Lượng\s*:\s*/, '').trim();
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
        }

        if (quickGuiBtn && ghiChuInput) {
            quickGuiBtn.onclick = () => {
                const text = ghiChuInput.value;
                if (!text.includes('Gửi :') && !text.includes('Gửi:')) {
                    ghiChuInput.value = (text ? text + '\n' : '') + 'Gửi : ';
                } else {
                    ghiChuInput.value = text + '\nGửi : ';
                }
                ghiChuInput.focus();
            };
        }

        if (quickKienBtn && ghiChuInput) {
            quickKienBtn.onclick = () => {
                const text = ghiChuInput.value.trim();
                if (!text) {
                    ghiChuInput.value = 'Số Lượng : ';
                } else {
                    ghiChuInput.value = ghiChuInput.value + '\n_____________\nSố Lượng : ';
                }
                ghiChuInput.focus();
                const pos = ghiChuInput.value.length;
                ghiChuInput.setSelectionRange(pos, pos);
            };
        }

        if (editBtn && viewMode && editMode) {
            editBtn.onclick = () => {
                state.isOrderHeaderCollapsed = false;
                viewMode.classList.add('hidden');
                editMode.classList.remove('hidden');
                editBtn.classList.add('hidden');
                if (collapseBtn) collapseBtn.classList.add('hidden');
                if (maNxInput) {
                    maNxInput.setAttribute('inputmode', 'text');
                    try { maNxInput.focus({ preventScroll: true }); } catch (_) { maNxInput.focus(); }
                    moveCaretToEnd(maNxInput);
                    setTimeout(() => {
                        if (document.activeElement === maNxInput) moveCaretToEnd(maNxInput);
                    }, 30);
                    setTimeout(() => {
                        if (document.activeElement === maNxInput) moveCaretToEnd(maNxInput);
                    }, 100);
                }
            };
        }

        if (cancelBtn) {
            cancelBtn.onclick = () => {
                viewMode.classList.remove('hidden');
                editMode.classList.add('hidden');
                editBtn.classList.remove('hidden');
                if (collapseBtn) collapseBtn.classList.remove('hidden');
            };
        }

        if (saveBtn) {
            saveBtn.onclick = async () => {
                const newMaNx = maNxInput ? maNxInput.value.trim() : (orderData.ma_nx || '');
                const newMucDich = mucDichInput ? mucDichInput.value.trim() : (orderData.muc_dich || '');
                const newGhiChu = ghiChuInput ? ghiChuInput.value.trim() : '';

                saveBtn.disabled = true;
                const origHtml = saveBtn.innerHTML;
                saveBtn.innerHTML = `<span class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin inline-block"></span>`;

                try {
                    // Cập nhật don_hang
                    const updatePayload = {
                        ma_nx: newMaNx,
                        ghi_chu: newGhiChu,
                        muc_dich: newMucDich
                    };
                    const { error } = await sb.from('don_hang').update(updatePayload).eq('ma_kho', maKho);
                    if (error) throw error;

                    // Đồng bộ sang chi_tiet nếu mã NX thay đổi
                    if (newMaNx && newMaNx !== orderData.ma_nx) {
                        await sb.from('chi_tiet').update({ ma_nx: newMaNx }).eq('ma_kho', maKho);
                    }

                    orderData.ma_nx = newMaNx;
                    orderData.ghi_chu = newGhiChu;
                    orderData.muc_dich = newMucDich;
                    dh.ma_nx = newMaNx;
                    dh.ghi_chu = newGhiChu;
                    dh.muc_dich = newMucDich;

                    const match = state.donHangList.find(d => d.ma_kho === maKho);
                    if (match) {
                        match.ma_nx = newMaNx;
                        match.ghi_chu = newGhiChu;
                        match.muc_dich = newMucDich;
                    }

                    showToast("Đã lưu");
                    updateDonHangTabLabel();
                    renderHeader(orderData);
                    setTimeout(() => focusOrderScanInput(), 80);
                } catch (err) {
                    console.error("Lỗi cập nhật đơn hàng:", err);
                    showToast("Lỗi cập nhật: " + err.message, true);
                    saveBtn.disabled = false;
                    saveBtn.innerHTML = origHtml;
                }
            };
        }
    };

    window._renderActiveOrderHeader = () => {
        if (state.isViewingOrderDetail && state.activeOrderDh && state.activeOrderDh.ma_kho === maKho) {
            renderHeader(state.activeOrderDh);
        }
    };
    renderHeader(dh);

    // Đồng bộ tức thời ghi chú từ bảng don_hang của app chính
    try {
        const { data: freshDh } = await sb.from('don_hang').select('*').eq('ma_kho', maKho).maybeSingle();
        if (freshDh) {
            Object.assign(dh, freshDh);
            if (!state.orderPrintQtyUserChanged) {
                state.orderPrintQtyMode = getDefaultOrderPrintQtyMode(dh);
                updateOrderInboundBoxPrintButtonUI(dh);
            }
            window._renderActiveOrderHeader = () => {
        if (state.isViewingOrderDetail && state.activeOrderDh && state.activeOrderDh.ma_kho === maKho) {
            renderHeader(state.activeOrderDh);
        }
    };
    renderHeader(dh);
        }
    } catch (e) {
        console.warn("Lỗi tải thông tin chi tiết đơn hàng:", e);
    }

    // Tải danh sách chi tiết vật tư của đơn
    const itemsListEl = document.getElementById('order-detail-items-list');
    itemsListEl.innerHTML = `<div class="text-center py-6 text-xs text-slate-400 font-medium">Đang tải phiếu lấy hàng...</div>`;

    try {
        const { data, error } = await sb.from('chi_tiet').select('*').eq('ma_kho', maKho).order('stt', { ascending: true });
        if (error) throw error;

        state.currentOrderItems = data || [];
        state.selectedDetailItemIds = new Set(state.currentOrderItems.map((i, idx) => (i.id !== undefined && i.id !== null ? String(i.id) : `idx-${idx}`)));
        if (dh && dh.ma_kho) {
            if (!state.orderCounts) state.orderCounts = {};
            state.orderCounts[dh.ma_kho] = {
                total: state.currentOrderItems.length,
                printed: state.currentOrderItems.filter(i => i.is_printed).length
            };
        }
        renderOrderDetailItems(dh, state.currentOrderItems);

        // Bổ sung tự động vị trí Khay (tray) từ tồn kho theo ma_vach hoặc ma_vt
        (async () => {
            try {
                const maVachs = state.currentOrderItems.map(i => i.ma_vach).filter(Boolean);
                const maVts = state.currentOrderItems.map(i => i.ma_vt).filter(Boolean);
                let enriched = false;
                if (maVachs.length > 0) {
                    const { data: tkData } = await sb.from('ton_kho_update').select('ma_vach, ma_vt, tray').in('ma_vach', maVachs);
                    if (tkData && tkData.length > 0) {
                        const tkMap = new Map();
                        tkData.forEach(t => {
                            if (t.ma_vach && t.tray) tkMap.set(t.ma_vach, t.tray);
                            if (t.ma_vt && t.tray && !tkMap.has(t.ma_vt)) tkMap.set(t.ma_vt, t.tray);
                        });
                        state.currentOrderItems.forEach(i => {
                            if (!i.tray) {
                                if (i.ma_vach && tkMap.has(i.ma_vach)) { i.tray = tkMap.get(i.ma_vach); enriched = true; }
                                else if (i.ma_vt && tkMap.has(i.ma_vt)) { i.tray = tkMap.get(i.ma_vt); enriched = true; }
                            }
                        });
                    }
                }
                if (!enriched && maVts.length > 0) {
                    const { data: tkData } = await sb.from('ton_kho_update').select('ma_vt, tray').in('ma_vt', maVts).not('tray', 'is', null).neq('tray', '');
                    if (tkData && tkData.length > 0) {
                        const tkMap = new Map();
                        tkData.forEach(t => {
                            if (t.ma_vt && t.tray && !tkMap.has(t.ma_vt)) tkMap.set(t.ma_vt, t.tray);
                        });
                        state.currentOrderItems.forEach(i => {
                            if (!i.tray && i.ma_vt && tkMap.has(i.ma_vt)) { i.tray = tkMap.get(i.ma_vt); enriched = true; }
                        });
                    }
                }
                if (enriched) {
                    renderOrderDetailItems(dh, state.currentOrderItems);
                }
                // Bổ sung sẵn dong_goi / quy_cach cho chi tiết đơn hàng (đặc biệt Đơn Nhập Mới để tính số Box)
                const pkgHydrated = await hydrateItemsPackagingFromSupabase(state.currentOrderItems);
                if ((pkgHydrated || isNewInboundOrder(dh)) && state.isViewingOrderDetail && state.activeOrderDh && state.activeOrderDh.ma_kho === maKho) {
                    renderOrderDetailItems(dh, state.currentOrderItems);
                }
            } catch (err) {
                console.warn("Lỗi nạp vị trí khay cho đơn:", err);
            }
        })();
    } catch (err) {
        itemsListEl.innerHTML = `<div class="text-center py-4 text-xs text-red-500 font-medium">Lỗi tải dữ liệu: ${err.message}</div>`;
    }
}

// Cập nhật giao diện nút bật/tắt tự động in khi quét đủ SL
function updateOrderAutoPrintButtonUI() {
    const btn = document.getElementById('btn-order-auto-print');
    const slash = document.getElementById('icon-auto-print-slash');
    if (!btn) return;
    const isOn = !(state.settings && state.settings.orderAutoPrint === false);
    if (isOn) {
        btn.className = 'px-1.5 py-0.5 rounded-[2px] border border-[#0d6832] bg-[#107e3e] text-white flex items-center justify-center shrink-0 select-none transition-colors';
        if (slash) slash.classList.add('hidden');
        btn.title = 'Đủ hàng: Tự động in tem (bấm để tắt in)';
    } else {
        btn.className = 'erp-btn px-1.5 py-0.5 text-[#7b8b9c] flex items-center justify-center shrink-0 select-none transition-colors';
        if (slash) slash.classList.remove('hidden');
        btn.title = 'Đủ hàng: Chỉ xác nhận, không in (bấm để bật in)';
    }
}

// Cập nhật giao diện nút sắp xếp ưu tiên (đẩy mã xong & SL=0 xuống cuối; tự ẩn khi đã xong hết)
function updateOrderSmartSortButtonUI(isAllOk = false) {
    const btn = document.getElementById('btn-order-smart-sort');
    if (!btn) return;
    if (isAllOk) {
        btn.classList.add('hidden');
        return;
    }
    btn.classList.remove('hidden');
    if (state.detailSmartSort) {
        btn.className = 'px-1.5 py-0.5 rounded-[2px] border border-[#0a6ed1] bg-[#0a6ed1] text-white flex items-center justify-center shrink-0 select-none transition-colors';
        btn.title = 'Đang đẩy mã đã xong & SL=0 xuống cuối (bấm để tắt)';
    } else {
        btn.className = 'erp-btn px-1.5 py-0.5 text-[#556b82] flex items-center justify-center shrink-0 select-none transition-colors';
        btn.title = 'Đẩy mã đã xong & SL=0 xuống cuối';
    }
}

// Cập nhật giao diện nút sắp xếp Tray (chỉ icon lên/xuống: sáng xanh khi đang tăng/giảm dần, tắt sáng khi mặc định)
function updateOrderTraySortButtonUI() {
    const btn = document.getElementById('btn-order-sort-tray');
    const up = document.getElementById('sort-tray-arrow-up');
    const down = document.getElementById('sort-tray-arrow-down');
    if (!btn) return;

    const mode = state.detailTraySort || 'default';
    if (mode === 'asc') {
        btn.className = 'px-1.5 py-0.5 rounded-[2px] border border-[#0a6ed1] bg-[#0a6ed1] text-white flex items-center justify-center shrink-0 select-none';
        if (up) up.setAttribute('class', 'opacity-100');
        if (down) down.setAttribute('class', 'opacity-30');
        btn.title = 'Tray: Tăng dần (ấn tiếp để giảm dần)';
    } else if (mode === 'desc') {
        btn.className = 'px-1.5 py-0.5 rounded-[2px] border border-[#0a6ed1] bg-[#0a6ed1] text-white flex items-center justify-center shrink-0 select-none';
        if (up) up.setAttribute('class', 'opacity-30');
        if (down) down.setAttribute('class', 'opacity-100');
        btn.title = 'Tray: Giảm dần (ấn tiếp để về mặc định)';
    } else {
        btn.className = 'erp-btn px-1.5 py-0.5 text-[#556b82] flex items-center justify-center shrink-0 select-none';
        if (up) up.setAttribute('class', 'opacity-60');
        if (down) down.setAttribute('class', 'opacity-60');
        btn.title = 'Sắp xếp theo Tray (Mặc định)';
    }
}

// Kiểm tra Đơn Nhập Mới (đơn nhập IN.* KHÔNG phải Nhập Trả)
function isNewInboundOrder(dh) {
    if (!dh) return false;
    return getOrderTypeMeta(dh).key === 'nhap';
}

// Chế độ số lượng tem mặc định theo loại đơn: Xuất -> 'one' (1), Nhập mới -> 'box' (Box), Return -> 'sl' (SL)
function getDefaultOrderPrintQtyMode(dh) {
    const key = dh ? getOrderTypeMeta(dh).key : 'xuat';
    if (key === 'nhap') {
        return (state.settings && state.settings.inboundPrintByBox === false) ? 'one' : 'box';
    }
    if (key === 'nhap-tra') return 'sl';
    return 'one';
}

// Chế độ số lượng tem đang hiệu lực ('box' | 'one' | 'sl') cho đơn hàng
function getEffectiveOrderPrintQtyMode(dh, modeOverride = null) {
    if (modeOverride === 'box' || modeOverride === 'one' || modeOverride === 'sl') {
        return modeOverride;
    }
    if (state.orderPrintQtyMode === 'box' || state.orderPrintQtyMode === 'one' || state.orderPrintQtyMode === 'sl') {
        if (!dh || !state.activeOrderDh || dh.ma_kho === state.activeOrderDh.ma_kho) {
            return state.orderPrintQtyMode;
        }
    }
    return getDefaultOrderPrintQtyMode(dh);
}

// Kiểm tra chế độ In theo quy cách (Box = SL ÷ EA) có đang hiệu lực cho đơn hàng hiện tại không
function isInboundBoxPrintModeActive(dh, modeOverride = null) {
    if (!dh) return false;
    return getEffectiveOrderPrintQtyMode(dh, modeOverride) === 'box';
}

// Lấy số lượng SL của 1 dòng vật tư theo loại đơn (Xuất lấy cột xuat, Nhập/Return lấy cột nhap)
function getOrderItemSlValue(item, dh) {
    if (!item) return 0;
    const isXuat = dh
        ? (String(dh.ma_kho || '').trim().toUpperCase().startsWith('OUT') || dh.loai_don === 'Xuat')
        : Boolean(item.ma_kho && String(item.ma_kho).trim().toUpperCase().startsWith('OUT'));
    if (isXuat) {
        if (item.xuat !== undefined && item.xuat !== null) return Number(item.xuat);
        if (item.sl !== undefined && item.sl !== null) return Number(item.sl);
        return 0;
    }
    if (item.nhap !== undefined && item.nhap !== null) return Number(item.nhap);
    if (item.sl !== undefined && item.sl !== null) return Number(item.sl);
    return 0;
}

// Tính số tem cần in cho 1 dòng vật tư theo chế độ (Box / 1 / SL) và cấp quy cách ('outer' | 'inner' | 'unit')
function getOrderItemBatchPrintCopies(item, dh, modeOverride = null, packLevelOverride = null) {
    if (!item) return 0;
    const mode = getEffectiveOrderPrintQtyMode(dh, modeOverride);
    const packLevel = (packLevelOverride === 'outer' || packLevelOverride === 'inner' || packLevelOverride === 'unit')
        ? packLevelOverride
        : null;

    // Nếu người dùng chọn cấp trong ('inner', vd Hộp con trong Thùng) -> mã không có quy_cach_nho thì bỏ qua (0 tem) để không in trùng
    if (packLevel === 'inner') {
        const spec = enrichItemPackagingSpec(item);
        const eaNho = Number(spec.quy_cach_nho);
        if (!Number.isFinite(eaNho) || eaNho <= 0) return 0;
        if (mode === 'one') return 1;
        const sl = getOrderItemSlValue(item, dh);
        if (!Number.isFinite(sl) || sl <= 0) return 0;
        if (mode === 'sl') return Math.max(1, Math.round(sl));
        return Math.max(1, Math.ceil(sl / eaNho));
    }

    if (mode === 'one') return 1;
    const sl = getOrderItemSlValue(item, dh);
    if (!Number.isFinite(sl) || sl <= 0) return 0;
    if (mode === 'sl' || packLevel === 'unit') {
        return Math.max(1, Math.round(sl));
    }
    const spec = enrichItemPackagingSpec(item);
    const ea = Number(spec.quy_cach);
    if (Number.isFinite(ea) && ea > 0) {
        return Math.max(1, Math.ceil(sl / ea));
    }
    return 1;
}

function buildOrderBatchPrintJobs(items, dh, modeOverride = null, packLevelOverride = null) {
    if (!Array.isArray(items) || items.length === 0) return [];
    const mode = getEffectiveOrderPrintQtyMode(dh, modeOverride);
    const jobs = [];
    items.forEach(item => {
        if (!item) return;
        const copies = getOrderItemBatchPrintCopies(item, dh, mode, packLevelOverride);
        if (copies > 0) jobs.push({ item, copies });
    });
    return jobs;
}

// Cập nhật nút chuyển chế độ số lượng tem in (Box / 1 / SL) — hiện cho cả 3 loại đơn
function updateOrderInboundBoxPrintButtonUI(dh) {
    const btn = document.getElementById('btn-order-print-by-box');
    if (!btn) return;
    if (!dh) {
        btn.classList.add('hidden');
        return;
    }
    btn.classList.remove('hidden');
    const mode = getEffectiveOrderPrintQtyMode(dh);
    if (mode === 'box') {
        btn.className = 'px-1.5 py-0.5 rounded-[2px] border border-[#0a6ed1] bg-[#0a6ed1] text-white flex items-center justify-center gap-0.5 text-[10px] font-bold shrink-0 select-none transition-colors';
        btn.innerHTML = `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line></svg><span>Box</span>`;
        btn.title = 'Chế độ in: Box (SL ÷ EA) — bấm để đổi sang 1';
    } else if (mode === 'sl') {
        btn.className = 'px-1.5 py-0.5 rounded-[2px] border border-[#6d28d9] bg-[#7c3aed] text-white flex items-center justify-center gap-0.5 text-[10px] font-bold shrink-0 select-none transition-colors';
        btn.innerHTML = `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2L2 7l10 5 10-5-10-5z"></path><path d="M2 17l10 5 10-5"></path><path d="M2 12l10 5 10-5"></path></svg><span>SL</span>`;
        btn.title = 'Chế độ in: SL (in theo số lượng) — bấm để đổi sang Box';
    } else {
        btn.className = 'erp-btn px-1.5 py-0.5 text-[#1d2d3e] flex items-center justify-center gap-0.5 text-[10px] font-bold shrink-0 select-none transition-colors';
        btn.innerHTML = `<svg class="w-3.5 h-3.5 shrink-0 text-[#556b82]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4" width="14" height="16" rx="2"></rect><line x1="9" y1="9" x2="15" y2="9"></line><line x1="9" y1="13" x2="13" y2="13"></line></svg><span class="font-mono">1</span>`;
        btn.title = 'Chế độ in: 1 (mỗi mã 1 tem) — bấm để đổi sang SL';
    }
}

// Khóa gom nhóm trùng Mã VT + LOT + Date trong Chi Tiết Đơn Hàng
function getOrderDetailMergeKey(item) {
    if (!item) return '';
    const mv = String(item.ma_vt || '').trim().toUpperCase();
    if (!mv) return '';
    const lot = String(item.lot || '').trim().toUpperCase();
    const dt = String(item.date || '').trim();
    return `${mv}__${lot}__${dt}`;
}

function getOrderDetailDuplicateInfo(items) {
    const counts = new Map();
    (items || []).forEach(it => {
        const k = getOrderDetailMergeKey(it);
        if (!k) return;
        counts.set(k, (counts.get(k) || 0) + 1);
    });
    let dupGroups = 0;
    let extraRows = 0;
    counts.forEach(c => {
        if (c > 1) {
            dupGroups++;
            extraRows += (c - 1);
        }
    });
    return { hasDuplicates: dupGroups > 0, dupGroups, extraRows };
}

function getDbIdsForOrderDetailItem(item) {
    if (!item) return [];
    if (Array.isArray(item._mergedSourceIds) && item._mergedSourceIds.length > 0) {
        return item._mergedSourceIds.filter(Boolean);
    }
    if (item.id !== undefined && item.id !== null && !String(item.id).startsWith('merged::')) {
        return [item.id];
    }
    return [];
}

function syncSourceItemsPrintedState(targetItems, isPrinted, dh) {
    const dbIdSet = new Set();
    (targetItems || []).forEach(it => {
        if (!it) return;
        it.is_printed = Boolean(isPrinted);
        getDbIdsForOrderDetailItem(it).forEach(id => dbIdSet.add(id));
    });
    const dbIds = Array.from(dbIdSet);
    if (Array.isArray(state.currentOrderItems) && dbIds.length > 0) {
        const strSet = new Set(dbIds.map(String));
        state.currentOrderItems.forEach(src => {
            if (src && src.id !== undefined && src.id !== null && strSet.has(String(src.id))) {
                src.is_printed = Boolean(isPrinted);
            }
        });
    }
    if (dh && dh.ma_kho && Array.isArray(state.currentOrderItems)) {
        if (!state.orderCounts) state.orderCounts = {};
        state.orderCounts[dh.ma_kho] = {
            total: state.currentOrderItems.length,
            printed: state.currentOrderItems.filter(i => i.is_printed).length
        };
    }
    return dbIds;
}

// Gộp tạm các dòng trùng Mã VT + LOT + Date (chỉ tạo bản sao hiển thị/in, KHÔNG sửa mảng gốc hay DB)
function buildMergedOrderDetailItems(items, dh) {
    const isXuat = dh
        ? ((dh.ma_kho || '').startsWith('OUT') || dh.loai_don === 'Xuat')
        : false;
    const roundClean = (n) => Number((Number(n) || 0).toFixed(4));
    const result = [];
    const groupMap = new Map();

    (items || []).forEach((item, idx) => {
        if (!item) return;
        const key = getOrderDetailMergeKey(item);
        const itemSl = getOrderItemSlValue(item, dh);
        const itemYc = (item.yc_sl !== undefined && item.yc_sl !== null)
            ? Number(item.yc_sl)
            : ((item.y_c !== undefined && item.y_c !== null) ? Number(item.y_c) : itemSl);
        const itemNhap = Number(item.nhap) || 0;
        const itemXuat = Number(item.xuat) || 0;

        if (!key) {
            result.push({
                ...item,
                _isMergedRow: false,
                _mergedCount: 1,
                _mergedSourceIds: item.id !== undefined && item.id !== null ? [item.id] : []
            });
            return;
        }

        if (groupMap.has(key)) {
            const acc = groupMap.get(key);
            acc.nhap = roundClean((Number(acc.nhap) || 0) + itemNhap);
            acc.xuat = roundClean((Number(acc.xuat) || 0) + itemXuat);
            acc.sl = roundClean((Number(acc.sl) || 0) + itemSl);
            acc.yc_sl = roundClean((Number(acc.yc_sl) || 0) + itemYc);
            if (acc.y_c !== undefined) acc.y_c = acc.yc_sl;
            if (isXuat) acc.xuat = acc.sl;
            else acc.nhap = acc.sl;
            acc.is_printed = Boolean(acc.is_printed) && Boolean(item.is_printed);
            if (!acc.tray && item.tray) acc.tray = item.tray;
            if (!acc.ten_vt && item.ten_vt) acc.ten_vt = item.ten_vt;
            if (!acc.ma_vach && item.ma_vach) acc.ma_vach = item.ma_vach;
            if ((!acc.quy_cach || Number(acc.quy_cach) <= 0) && Number(item.quy_cach) > 0) acc.quy_cach = item.quy_cach;
            if (!acc.dong_goi && item.dong_goi) acc.dong_goi = item.dong_goi;
            if ((!acc.quy_cach_nho || Number(acc.quy_cach_nho) <= 0) && Number(item.quy_cach_nho) > 0) acc.quy_cach_nho = item.quy_cach_nho;
            if (!acc.dong_goi_nho && item.dong_goi_nho) acc.dong_goi_nho = item.dong_goi_nho;
            if (item.id !== undefined && item.id !== null) acc._mergedSourceIds.push(item.id);
            acc._mergedCount += 1;
            acc._isMergedRow = true;
            acc.id = `merged::${key}`;
        } else {
            const clone = {
                ...item,
                nhap: isXuat ? itemNhap : itemSl,
                xuat: isXuat ? itemSl : itemXuat,
                sl: itemSl,
                yc_sl: itemYc,
                is_printed: Boolean(item.is_printed),
                _isMergedRow: false,
                _mergedCount: 1,
                _mergedKey: key,
                _mergedSourceIds: item.id !== undefined && item.id !== null ? [item.id] : [],
                _origIdx: idx
            };
            groupMap.set(key, clone);
            result.push(clone);
        }
    });

    return result;
}

function getActiveOrderDetailItems(items, dh) {
    const raw = items || [];
    if (!state.detailMergeDuplicates) return raw;
    const dupInfo = getOrderDetailDuplicateInfo(raw);
    if (!dupInfo.hasDuplicates) return raw;
    return buildMergedOrderDetailItems(raw, dh);
}

function updateOrderMergeDupsButtonUI(items) {
    const btn = document.getElementById('btn-order-merge-dups');
    if (!btn) return;
    const dupInfo = getOrderDetailDuplicateInfo(items);
    if (!dupInfo.hasDuplicates) {
        state.detailMergeDuplicates = false;
        btn.classList.add('hidden');
        return;
    }
    btn.classList.remove('hidden');
    if (state.detailMergeDuplicates) {
        btn.className = 'px-1.5 py-0.5 rounded-[2px] border border-[#4f46e5] bg-[#4f46e5] text-white flex items-center justify-center gap-0.5 text-[10px] font-bold shrink-0 select-none transition-colors';
        btn.innerHTML = `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"></path></svg><span>Gộp</span>`;
        btn.title = `Đang gộp ${dupInfo.dupGroups} nhóm trùng LOT & Date (in lấy số liệu sau gộp) — bấm để bỏ gộp`;
    } else {
        btn.className = 'erp-btn px-1.5 py-0.5 text-[#354a5f] flex items-center justify-center gap-0.5 text-[10px] font-bold shrink-0 select-none transition-colors';
        btn.innerHTML = `<svg class="w-3.5 h-3.5 shrink-0 text-[#4f46e5]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"></path></svg><span>Gộp</span>`;
        btn.title = `Có ${dupInfo.dupGroups} nhóm trùng Mã VT + LOT + Date — bấm để gộp (in lấy số liệu sau gộp)`;
    }
}

function renderOrderDetailItems(dh, items) {
    updateOrderAutoPrintButtonUI();
    updateOrderTraySortButtonUI();
    updateOrderInboundBoxPrintButtonUI(dh);
    const itemsListEl = document.getElementById('order-detail-items-list');
    if (!itemsListEl) return;

    const allItems = items || [];
    if (typeof updateOrderMergeDupsButtonUI === 'function') updateOrderMergeDupsButtonUI(allItems);
    const displayItems = (typeof getActiveOrderDetailItems === 'function')
        ? getActiveOrderDetailItems(allItems, dh)
        : allItems;

    if (displayItems.length === 0) {
        updateOrderSmartSortButtonUI(true);
        itemsListEl.innerHTML = `<div class="text-center py-6 text-xs text-[#556b82] italic">Đơn hàng này không có chi tiết vật tư nào.</div>`;
        const selectAllChk = document.getElementById('chk-order-select-all');
        if (selectAllChk) { selectAllChk.checked = false; selectAllChk.disabled = true; }
        const countBadge = document.getElementById('order-total-labels-count');
        if (countBadge) countBadge.textContent = '0';
        const printedProg = document.getElementById('order-printed-progress');
        if (printedProg) {
            printedProg.className = 'text-[11px] font-mono font-bold text-[#556b82] shrink-0';
            printedProg.textContent = '0/0 (0/0)';
        }
        return;
    }

    // Khởi tạo tập hợp id vật tư đã chọn nếu chưa có (dùng String để khớp tuyệt đối)
    if (!state.selectedDetailItemIds) {
        state.selectedDetailItemIds = new Set(displayItems.map((i, idx) => (i.id !== undefined && i.id !== null ? String(i.id) : `idx-${idx}`)));
    }

    const isXuat = (dh?.ma_kho || '').startsWith('OUT') || dh?.loai_don === 'Xuat';
    const getOrderItemSl = (it) => isXuat
        ? (it.xuat !== undefined && it.xuat !== null ? Number(it.xuat) : (it.sl !== undefined ? Number(it.sl) : 0))
        : (it.nhap !== undefined && it.nhap !== null ? Number(it.nhap) : (it.sl !== undefined ? Number(it.sl) : 0));
    const getOrderItemYc = (it, slVal) => (it.yc_sl !== undefined && it.yc_sl !== null)
        ? Number(it.yc_sl)
        : ((it.y_c !== undefined && it.y_c !== null) ? Number(it.y_c) : slVal);

    let totalSl = 0;
    let totalYc = 0;
    displayItems.forEach(it => {
        const s = getOrderItemSl(it) || 0;
        const y = getOrderItemYc(it, s) || 0;
        totalSl += s;
        totalYc += y;
    });
    const fmtNum = (n) => {
        const clean = Number((Number(n) || 0).toFixed(4));
        return clean.toLocaleString('vi-VN');
    };

    const actionableItems = displayItems.filter(it => getOrderItemSl(it) > 0);
    const targetRows = actionableItems.length > 0 ? actionableItems.length : displayItems.length;
    const doneRows = actionableItems.length > 0
        ? actionableItems.filter(it => Boolean(it.is_printed)).length
        : displayItems.filter(it => Boolean(it.is_printed)).length;
    const isAllOk = actionableItems.length === 0 || doneRows >= targetRows;

    // Khi vừa quét xử lý xong toàn bộ hàng cần lấy (>0): trả sắp xếp về mặc định STT, ẩn nút đẩy xuống cuối và tự mở chú thích đơn
    if (isAllOk && state._hadPendingDetailItems) {
        state.detailSmartSort = false;
        state.detailTraySort = 'default';
        updateOrderTraySortButtonUI();
        if (state.isOrderHeaderCollapsed) {
            state.isOrderHeaderCollapsed = false;
            if (typeof window._renderActiveOrderHeader === 'function') {
                window._renderActiveOrderHeader();
            }
        }
    }
    state._hadPendingDetailItems = !isAllOk;
    updateOrderSmartSortButtonUI(isAllOk);

    // Áp dụng tìm kiếm & bộ lọc từ thanh công cụ trên đầu cho view con Chi Tiết Đơn Hàng
    const kw = (state.detailSearchQuery || '').trim();
    const statusFilter = state.detailStatusFilter || 'all';
    const filteredEntries = displayItems
        .map((item, origIdx) => ({
            item,
            origIdx,
            itemId: item.id !== undefined && item.id !== null ? String(item.id) : `idx-${origIdx}`
        }))
        .filter(({ item }) => {
            if (statusFilter === 'printed' && !item.is_printed) return false;
            if (statusFilter === 'unprinted' && item.is_printed) return false;
            if (!kw) return true;
            return matchesFullTextSearch([
                item.ma_vt,
                item.ten_vt,
                item.lot,
                item.date,
                item.tray,
                item.ma_vach,
                item.loai,
                item.ghi_chu,
                item.nganh,
                item.phu_trach
            ], kw);
        });

    // Sắp xếp thông minh (mã >0 chưa xong -> mã >0 đã xong -> mã =0) kết hợp sắp xếp Tray
    const smartSort = Boolean(state.detailSmartSort) && !isAllOk;
    const traySort = state.detailTraySort || 'default';
    const compareByTray = (a, b, dir) => {
        const ta = String(a.item?.tray || '').trim();
        const tb = String(b.item?.tray || '').trim();
        if (!ta && !tb) return a.origIdx - b.origIdx;
        if (!ta) return 1;
        if (!tb) return -1;
        const cmp = ta.localeCompare(tb, 'vi', { numeric: true, sensitivity: 'base' });
        return cmp !== 0 ? cmp * dir : (a.origIdx - b.origIdx);
    };

    if (smartSort) {
        const getBucket = (entry) => {
            const sl = getOrderItemSl(entry.item);
            if (sl <= 0) return 2;
            return entry.item.is_printed ? 1 : 0;
        };
        filteredEntries.sort((a, b) => {
            const ba = getBucket(a);
            const bb = getBucket(b);
            if (ba !== bb) return ba - bb;
            // Khi bật nút đẩy xuống cuối: sắp xếp Tray chỉ áp dụng cho nhóm SL > 0, giữ nguyên STT nhóm SL = 0
            if ((ba === 0 || ba === 1) && (traySort === 'asc' || traySort === 'desc')) {
                return compareByTray(a, b, traySort === 'asc' ? 1 : -1);
            }
            return a.origIdx - b.origIdx;
        });
    } else if (traySort === 'asc' || traySort === 'desc') {
        const dir = traySort === 'asc' ? 1 : -1;
        filteredEntries.sort((a, b) => compareByTray(a, b, dir));
    }

    const selectedEntries = filteredEntries.filter(e => state.selectedDetailItemIds.has(e.itemId));
    const selectedInViewCount = selectedEntries.length;
    const activePrintEntries = state.isSelectionModeDetail ? selectedEntries : filteredEntries;
    const qtyMode = getEffectiveOrderPrintQtyMode(dh);
    const isInboundBoxMode = qtyMode === 'box';
    const printTargetCount = activePrintEntries.reduce((sum, e) => sum + getOrderItemBatchPrintCopies(e.item, dh, qtyMode), 0);

    // Cập nhật các badge số liệu & text nút bấm
    const countBadge = document.getElementById('order-total-labels-count');
    if (countBadge) countBadge.textContent = printTargetCount;
    const printedProg = document.getElementById('order-printed-progress');
    if (printedProg) {
        printedProg.className = `text-[11px] font-mono font-bold shrink-0 ${isAllOk ? 'text-[#107e3e]' : 'text-[#0854a0]'}`;
        printedProg.textContent = `${fmtNum(totalSl)}/${fmtNum(totalYc)} (${doneRows}/${targetRows})`;
        printedProg.title = `SL/YC: ${fmtNum(totalSl)}/${fmtNum(totalYc)} · Đã xong: ${doneRows}/${targetRows} hàng`;
    }

    const printBtnText = document.getElementById('btn-order-print-text');
    if (printBtnText) {
        if (state.isSelectionModeDetail) {
            printBtnText.textContent = selectedInViewCount === filteredEntries.length ? 'In Hết Tem' : (selectedInViewCount > 0 ? 'In Tem Chọn' : 'In Tem');
        } else {
            printBtnText.textContent = (kw || statusFilter !== 'all') ? 'In Đang Lọc' : 'In Hết Tem';
        }
    }

    updateDetailSelectionUI();

    // Cập nhật trạng thái checkbox Chọn tất cả (chỉ hiện khi bật chế độ Chọn)
    const selectAllChk = document.getElementById('chk-order-select-all');
    if (selectAllChk) {
        selectAllChk.disabled = filteredEntries.length === 0;
        selectAllChk.checked = (selectedInViewCount === filteredEntries.length && filteredEntries.length > 0);
        selectAllChk.indeterminate = (selectedInViewCount > 0 && selectedInViewCount < filteredEntries.length);
        selectAllChk.onchange = (e) => {
            const isChecked = e.target.checked;
            if (isChecked) {
                filteredEntries.forEach(entry => state.selectedDetailItemIds.add(entry.itemId));
            } else {
                filteredEntries.forEach(entry => state.selectedDetailItemIds.delete(entry.itemId));
            }
            renderOrderDetailItems(dh, allItems);
        };
    }

    if (filteredEntries.length === 0) {
        itemsListEl.innerHTML = `<div class="text-center py-6 text-xs text-[#556b82] italic">Không tìm thấy vật tư phù hợp bộ lọc hiện tại.</div>`;
    } else {
        // Render từng dòng
        itemsListEl.innerHTML = filteredEntries.map(({ item, origIdx, itemId }, viewIdx) => {
            const isSelected = state.selectedDetailItemIds.has(itemId);
            const sl = isXuat ? (item.xuat !== undefined && item.xuat !== null ? Number(item.xuat) : (item.sl !== undefined ? Number(item.sl) : 0)) : (item.nhap !== undefined && item.nhap !== null ? Number(item.nhap) : (item.sl !== undefined ? Number(item.sl) : 0));
            const yc_sl = (item.yc_sl !== undefined && item.yc_sl !== null) ? Number(item.yc_sl) : ((item.y_c !== undefined && item.y_c !== null) ? Number(item.y_c) : sl);
            const isPrinted = !!item.is_printed;
            const isZero = sl <= 0;
            const targetQty = Math.max(1, sl);
            const scanKey = `${dh?.ma_kho || ''}::${itemId}`;
            const scannedQty = (state.orderScanCounts && state.orderScanCounts[scanKey]) || 0;

            const rowBg = isPrinted
                ? 'bg-[#f1faf4] hover:bg-[#e5f4ea]'
                : ((state.isSelectionModeDetail && isSelected) ? 'bg-[#ddebfa] border-l-[3px] border-l-[#0a6ed1]' : (viewIdx % 2 === 1 ? 'bg-[#f7f9fa] hover:bg-[#eaf3fc]' : 'bg-white hover:bg-[#eaf3fc]'));

            const checkboxHtml = state.isSelectionModeDetail ? `
                <label class="flex items-center cursor-pointer flex-shrink-0" title="${isSelected ? 'Bỏ chọn in' : 'Chọn in tem này'}">
                    <input type="checkbox" class="chk-select-item w-4 h-4 accent-[#0a6ed1] rounded-[1px] cursor-pointer" data-id="${itemId}" data-index="${origIdx}" ${isSelected ? 'checked' : ''}>
                </label>
            ` : '';

            // Hiển thị tiến độ quét (ví dụ: Quét: 2/5) khi đang ở chế độ Quét 1 hoặc đã quét một phần
            const scanProgressHtml = (!isPrinted && scannedQty > 0)
                ? `<span class="bg-[#eaf3fc] text-[#0854a0] border border-[#8cb9e5] font-mono text-[9.5px] font-bold px-1.5 py-0 rounded-[2px]">Quét: ${scannedQty}/${targetQty}</span>`
                : '';

            // Ở chi tiết đơn nhập: hiển thị số Box (kèm icon đóng gói: hộp/thùng...) & EA chung hàng với Mã VT, nằm ngay trên đầu icon in, KHÔNG tô nền
            let inboundBoxTopHtml = '';
            if (!isXuat && sl > 0) {
                const pkgSpec = enrichItemPackagingSpec(item);
                const eaVal = Number(pkgSpec.quy_cach);
                const dgStr = (pkgSpec.dong_goi || '').trim() || 'Hộp';
                const eaNhoVal = Number(pkgSpec.quy_cach_nho);
                const dgNhoStr = (pkgSpec.dong_goi_nho || '').trim() || 'Hộp';
                const copies = getOrderItemBatchPrintCopies(item, dh);
                if (Number.isFinite(eaVal) && eaVal > 0) {
                    const rawBoxes = Number((sl / eaVal).toFixed(2));
                    const pkgIconSvg = getPackagingIconSvg(dgStr, 'w-3.5 h-3.5 shrink-0 inline-block');
                    if (Number.isFinite(eaNhoVal) && eaNhoVal > 0) {
                        const rawInner = Number((sl / eaNhoVal).toFixed(2));
                        const innerIconSvg = getPackagingIconSvg(dgNhoStr, 'w-3.5 h-3.5 shrink-0 inline-block');
                        inboundBoxTopHtml = `<div class="inbound-box-ea-info inline-flex items-center justify-end gap-1 font-mono text-[10.5px] leading-tight text-[#0854a0] whitespace-nowrap" title="${rawBoxes} ${escapeHtmlAttr(dgStr)} (EA:${eaVal}) · ${rawInner} ${escapeHtmlAttr(dgNhoStr)} (EA:${eaNhoVal})${isInboundBoxMode ? ` · in ${copies} tem` : ''}"><span class="inline-flex items-center gap-0.5 font-bold">${rawBoxes}${pkgIconSvg}</span><span class="text-[#89919a]">·</span><span class="inline-flex items-center gap-0.5 font-bold text-[#107e3e]">${rawInner}${innerIconSvg}</span></div>`;
                    } else {
                        inboundBoxTopHtml = `<div class="inbound-box-ea-info inline-flex items-center justify-end gap-1 font-mono text-[10.5px] leading-tight text-[#0854a0] whitespace-nowrap" title="${rawBoxes} ${escapeHtmlAttr(dgStr)} · EA: ${eaVal}${isInboundBoxMode ? ` (in ${copies} tem)` : ''}"><span class="inline-flex items-center gap-0.5 font-bold">${rawBoxes}${pkgIconSvg}</span><span class="text-[#556b82] text-[9.5px] font-semibold">EA:${eaVal}</span></div>`;
                    }
                } else if (isInboundBoxMode) {
                    inboundBoxTopHtml = `<div class="inbound-box-ea-info font-mono text-[10px] leading-tight text-[#9e5600] font-semibold whitespace-nowrap" title="Chưa có EA (quy cách), mặc định in 1 tem">1 tem</div>`;
                }
            }

            const printBtnHtml = `<button class="btn-print-single-item erp-btn flex-shrink-0 p-1.5 text-[#354a5f]" data-index="${origIdx}" title="In tem vật tư này"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"></path></svg></button>`;

            return `
                <div class="order-detail-item-row px-2.5 py-2 flex ${inboundBoxTopHtml ? 'items-stretch' : 'items-center'} justify-between gap-2 transition-colors ${state.isSelectionModeDetail ? 'cursor-pointer' : ''} ${rowBg}" data-scan-item-id="${itemId}" data-index="${origIdx}">
                    ${checkboxHtml}

                    <!-- Thông tin vật tư -->
                    <div class="flex-1 min-w-0">
                        <div class="flex items-center gap-1.5 mb-0.5 flex-wrap">
                            <span class="text-[10px] text-[#556b82] font-mono font-bold">${String(state.detailMergeDuplicates ? (viewIdx + 1) : (item.stt || (origIdx + 1))).padStart(2, '0')}.</span>
                            <span class="font-mono font-bold text-xs text-[#0854a0] tracking-tight">${item.ma_vt || '—'}</span>
                            ${item._isMergedRow && item._mergedCount > 1 ? `<span class="bg-[#eef2ff] text-[#4338ca] border border-[#c7d2fe] font-mono text-[9.5px] font-bold px-1 py-0 rounded-[2px]" title="Đã gộp ${item._mergedCount} dòng trùng LOT &amp; Date (in lấy số liệu sau gộp)">×${item._mergedCount}</span>` : ''}
                            ${item.tray ? `<span class="bg-[#eef2f5] text-[#354a5f] font-mono text-[9.5px] font-semibold px-1 py-0 rounded-[2px] border border-[#bfc7ce]">${item.tray}</span>` : ''}
                            ${scanProgressHtml}
                            <!-- Nút bấm đổi trạng thái Đã In / Chưa In (chỉ dấu tick, không tô viền) -->
                            <button type="button" class="btn-toggle-printed inline-flex items-center justify-center p-0.5 bg-transparent border-0 cursor-pointer transition-opacity hover:opacity-75 ${isPrinted ? 'text-[#107e3e]' : 'text-[#b5bec7] hover:text-[#107e3e]'}" data-id="${item.id}" data-index="${origIdx}" title="${isPrinted ? 'Đã in — bấm để hủy' : 'Chưa in — bấm để đánh dấu đã in'}">
                                ${isPrinted
                                    ? '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.8" d="M5 13l4 4L19 7"/></svg>'
                                    : '<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" stroke-width="1.8" stroke-dasharray="3 2"/></svg>'}
                            </button>
                        </div>
                        <p class="text-[11px] text-[#1d2d3e] truncate">${item.ten_vt || '—'}</p>
                        <div class="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10.5px] font-mono text-[#556b82] mt-0.5">
                            <span>LOT:<strong class="text-[#1d2d3e] ml-0.5" title="${item.lot || ''}">${formatLotDisplay(item.lot, 5)}</strong></span>
                            <span>HSD:<strong class="text-[#1d2d3e] ml-0.5">${item.date || '—'}</strong></span>
                            <span>YC:<strong class="text-[#1d2d3e] ml-0.5">${yc_sl}</strong></span>
                            <span class="${isZero ? 'text-[#bb0000] font-bold' : 'text-[#0854a0] font-bold'}">SL:${sl}</span>
                        </div>
                    </div>

                    ${inboundBoxTopHtml ? `
                    <div class="flex flex-col items-end justify-between gap-1 shrink-0">
                        ${inboundBoxTopHtml}
                        ${printBtnHtml}
                    </div>
                    ` : printBtnHtml}
                </div>
            `;
        }).join('');
    }

    // Bắt sự kiện chọn từng item khi đang ở chế độ Chọn
    itemsListEl.querySelectorAll('.chk-select-item').forEach(chk => {
        chk.addEventListener('change', (e) => {
            const itemId = String(chk.dataset.id);
            if (e.target.checked) {
                state.selectedDetailItemIds.add(itemId);
            } else {
                state.selectedDetailItemIds.delete(itemId);
            }
            renderOrderDetailItems(dh, allItems);
        });
    });

    // Chạm vào dòng khi đang bật chế độ Chọn cũng toggle chọn
    if (state.isSelectionModeDetail) {
        itemsListEl.querySelectorAll('.order-detail-item-row').forEach(row => {
            row.addEventListener('click', (e) => {
                if (e.target.closest('button, input, label')) return;
                const itemId = String(row.dataset.scanItemId);
                if (state.selectedDetailItemIds.has(itemId)) {
                    state.selectedDetailItemIds.delete(itemId);
                } else {
                    state.selectedDetailItemIds.add(itemId);
                }
                renderOrderDetailItems(dh, allItems);
            });
        });
    }

    // Bắt sự kiện bấm nút đổi trạng thái đã in (✓ Đã in / Chưa in)
    itemsListEl.querySelectorAll('.btn-toggle-printed').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const idx = parseInt(btn.dataset.index, 10);
            const item = displayItems[idx];
            if (!item) return;

            const isChecked = !item.is_printed;
            const dbIds = (typeof syncSourceItemsPrintedState === 'function')
                ? syncSourceItemsPrintedState([item], isChecked, dh)
                : (item.is_printed = isChecked, item.id ? [item.id] : []);
            if (!isChecked) {
                // Nếu hủy trạng thái đã in thì reset lại số lần quét của dòng này
                const scanKey = `${dh?.ma_kho || ''}::${item.id !== undefined && item.id !== null ? String(item.id) : `idx-${idx}`}`;
                if (state.orderScanCounts) delete state.orderScanCounts[scanKey];
                dbIds.forEach(sid => {
                    if (state.orderScanCounts) delete state.orderScanCounts[`${dh?.ma_kho || ''}::${String(sid)}`];
                });
            }

            try {
                const now = isChecked ? new Date().toISOString() : null;
                if (dbIds.length === 1) {
                    await sb.from('chi_tiet').update({ is_printed: isChecked, print_time: now }).eq('id', dbIds[0]);
                } else if (dbIds.length > 1) {
                    await sb.from('chi_tiet').update({ is_printed: isChecked, print_time: now }).in('id', dbIds);
                }
                renderOrderDetailItems(dh, allItems);
                showToast(isChecked ? "Đã in" : "Chưa in");
                setTimeout(() => focusOrderScanInput(), 50);
            } catch (err) {
                console.error("Lỗi cập nhật trạng thái in:", err);
                showToast("Lỗi cập nhật trạng thái: " + err.message, true);
            }
        });
    });

    // Bắt sự kiện In tem từng dòng (nếu đang bật Gộp thì in lấy số liệu sau gộp)
    itemsListEl.querySelectorAll('.btn-print-single-item').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const idx = parseInt(btn.dataset.index, 10);
            const item = displayItems[idx];
            if (item) openPrintModal(item, dh);
        });
    });

    // Bắt sự kiện In Các Tem Đã Chọn / In Hết Tem đang hiển thị
    const printAllBtn = document.getElementById('btn-order-print-all-labels');
    if (printAllBtn) {
        printAllBtn.onclick = () => {
            const targetItems = state.isSelectionModeDetail
                ? filteredEntries.filter(e => state.selectedDetailItemIds.has(e.itemId)).map(e => e.item)
                : filteredEntries.map(e => e.item);

            if (targetItems.length === 0) {
                showToast("Vui lòng chọn ít nhất 1 vật tư để in!", true);
                return;
            }

            openBatchPrintModal(targetItems, dh);
        };
    }

    // Bắt sự kiện In Phiếu Vận Chuyển
    const printShippingBtn = document.getElementById('btn-order-print-shipping');
    if (printShippingBtn) {
        printShippingBtn.onclick = () => printOrderShippingLabel(dh);
    }

    // Bắt sự kiện Xuất Tin Nhắn trực tiếp từ view đơn hàng
    const exportMsgBtn = document.getElementById('btn-order-export-msg');
    if (exportMsgBtn) {
        exportMsgBtn.onclick = () => {
            if (dh && dh.ma_kho) {
                handleExportMessagesFromInTem([dh.ma_kho]);
            }
        };
    }

    // Bắt sự kiện Quay lại danh sách đơn hàng
    const backBtn = document.getElementById('btn-back-to-orders');
    if (backBtn) {
        backBtn.onclick = () => closeOrderDetailView(false);
    }
}

// =========================================================================
// QUÉT MÃ QR / BARCODE TRONG ĐƠN HÀNG (QUÉT ĐỦ / QUÉT 1) & CAMERA SCANNER
// =========================================================================

// Âm thanh bíp rõ khi quét từng bước (Quét 1: 1/5, 2/5...)
function playScanStepBeep() {
    try {
        if (navigator.vibrate) navigator.vibrate(35);
    } catch (e) { }
    playAppToneSequence([
        { type: 'square', freq: 2400, startOffset: 0, duration: 0.115, peak: 0.90 }
    ]);
}

// Âm thanh trừ lùi (-1) khác với âm cộng & âm lỗi để dễ phân biệt khi quét liên tục
function playMinusScanBeep() {
    try {
        if (navigator.vibrate) navigator.vibrate([35, 35, 35]);
    } catch (e) { }
    playAppToneSequence([
        { type: 'square', freq: 1650, startOffset: 0, duration: 0.085, peak: 0.88 },
        { type: 'square', freq: 1180, startOffset: 0.095, duration: 0.115, peak: 0.92 }
    ]);
}

// Âm thanh cảnh báo lỗi / không khớp mã / đã in rồi (kêu đanh 2 nhịp rõ trên loa PDA)
function playErrorSoundAndVibrate() {
    try {
        if (navigator.vibrate) navigator.vibrate([110, 60, 110]);
    } catch (e) { }
    playAppToneSequence([
        { type: 'sawtooth', freq: 760, startOffset: 0, duration: 0.145, peak: 0.98 },
        { type: 'sawtooth', freq: 520, startOffset: 0.195, duration: 0.20, peak: 1.0 }
    ]);
}

// Xử lý khi quét được 1 mã QR / Barcode trong Chi Tiết Đơn Hàng
function handleOrderScanCode(rawCode) {
    const code = String(rawCode || '').trim();
    if (!code) return false;
    const dh = state.activeOrderDh;
    const rawItems = state.currentOrderItems || [];
    const items = (typeof getActiveOrderDetailItems === 'function')
        ? getActiveOrderDetailItems(rawItems, dh)
        : rawItems;
    if (!dh || items.length === 0) {
        showToast("Đơn hàng chưa có danh sách vật tư!", true);
        return false;
    }

    const norm = code.toUpperCase().replace(/\s+/g, '');
    const isXuat = (dh.ma_kho || '').startsWith('OUT') || dh.loai_don === 'Xuat';

    const getRowScanKey = (it, idx) => {
        const rid = it.id !== undefined && it.id !== null ? String(it.id) : `idx-${idx}`;
        return `${dh.ma_kho}::${rid}`;
    };
    const getRowTargetQty = (it) => {
        const rowSl = isXuat
            ? (it.xuat !== undefined && it.xuat !== null ? Number(it.xuat) : (it.sl !== undefined ? Number(it.sl) : 0))
            : (it.nhap !== undefined && it.nhap !== null ? Number(it.nhap) : (it.sl !== undefined ? Number(it.sl) : 0));
        return Math.max(1, rowSl);
    };

    const scanMode = state.settings.scanCountMode || 'full';
    const isMinusMode = scanMode === 'minus1';

    // Hàm tìm dòng khớp (cộng: ưu tiên chưa in & chưa đủ SL -> chưa in -> fallback; trừ -1: ưu tiên dòng đang có SL > 0 -> đã in -> fallback)
    const findMatch = (predicate) => {
        if (isMinusMode) {
            let partialIdx = -1;
            let printedIdx = -1;
            let fallbackIdx = -1;
            for (let i = 0; i < items.length; i++) {
                if (!predicate(items[i])) continue;
                const curScanned = Number((state.orderScanCounts && state.orderScanCounts[getRowScanKey(items[i], i)]) || 0);
                if (!items[i].is_printed && curScanned > 0 && partialIdx === -1) partialIdx = i;
                if (items[i].is_printed && printedIdx === -1) printedIdx = i;
                if (fallbackIdx === -1) fallbackIdx = i;
            }
            if (partialIdx !== -1) return partialIdx;
            if (printedIdx !== -1) return printedIdx;
            return fallbackIdx;
        }
        let unprintedFullIdx = -1;
        let fallbackIdx = -1;
        for (let i = 0; i < items.length; i++) {
            if (predicate(items[i])) {
                if (!items[i].is_printed) {
                    const curScanned = Number((state.orderScanCounts && state.orderScanCounts[getRowScanKey(items[i], i)]) || 0);
                    if (curScanned < getRowTargetQty(items[i])) return i;
                    if (unprintedFullIdx === -1) unprintedFullIdx = i;
                }
                if (fallbackIdx === -1) fallbackIdx = i;
            }
        }
        return unprintedFullIdx !== -1 ? unprintedFullIdx : fallbackIdx;
    };

    let matchedIdx = findMatch(it => {
        const qr = getCodeLotExp(it).toUpperCase().replace(/\s+/g, '');
        const mv = (it.ma_vach || '').toUpperCase().replace(/\s+/g, '');
        return (qr && qr === norm) || (mv && mv === norm);
    });

    if (matchedIdx === -1) {
        matchedIdx = findMatch(it => {
            const mvt = (it.ma_vt || '').toUpperCase().replace(/\s+/g, '');
            return mvt && mvt === norm;
        });
    }

    if (matchedIdx === -1) {
        matchedIdx = findMatch(it => {
            const mvt = (it.ma_vt || '').toUpperCase().replace(/\s+/g, '');
            const lot = (it.lot || '').toUpperCase().replace(/\s+/g, '');
            return mvt && norm.includes(mvt) && (!lot || norm.includes(lot));
        });
    }

    if (matchedIdx === -1) {
        playErrorSoundAndVibrate();
        showToast(`Không có mã "${code}" trong đơn này!`, true);
        return false;
    }

    const item = items[matchedIdx];
    const itemId = item.id !== undefined && item.id !== null ? String(item.id) : `idx-${matchedIdx}`;
    const targetQty = getRowTargetQty(item);
    const scanKey = `${dh.ma_kho}::${itemId}`;

    const scrollToMatchedRow = () => {
        setTimeout(() => {
            const row = document.querySelector(`.order-detail-item-row[data-scan-item-id="${CSS.escape(itemId)}"]`);
            if (row) {
                row.scrollIntoView({ behavior: 'smooth', block: 'center' });
                row.classList.add('ring-2', 'ring-[#0a6ed1]');
                setTimeout(() => row.classList.remove('ring-2', 'ring-[#0a6ed1]'), 1100);
            }
        }, 40);
    };

    if (!isMinusMode && item.is_printed) {
        playErrorSoundAndVibrate();
        showToast(`${item.ma_vt}: Đã xong (${targetQty}/${targetQty}) — không cho quét thừa!`, true);
        scrollToMatchedRow();
        return false;
    }

    const curCount = Number((state.orderScanCounts && state.orderScanCounts[scanKey]) || 0);
    if (!isMinusMode && curCount >= targetQty) {
        playErrorSoundAndVibrate();
        showToast(`${item.ma_vt}: Đã đủ SL (${curCount}/${targetQty}) — không cho quét thừa!`, true);
        scrollToMatchedRow();
        return false;
    }

    const completeMatchedRow = (qtyText, stepTag = '') => {
        const autoPrint = !(state.settings && state.settings.orderAutoPrint === false);
        if (autoPrint) {
            showToast(`${item.ma_vt}${stepTag} (${qtyText}) — Đang in`);
            renderOrderDetailItems(dh, rawItems);
            scrollToMatchedRow();
            doPrintAllOrderItems([item], dh);
            return;
        }
        // Tắt tự động in: đánh dấu hoàn thành (tích xanh) + phát âm thành công, KHÔNG gửi lệnh in
        const dbIds = (typeof syncSourceItemsPrintedState === 'function')
            ? syncSourceItemsPrintedState([item], true, dh)
            : (() => {
                item.is_printed = true;
                if (dh && dh.ma_kho) {
                    if (!state.orderCounts) state.orderCounts = {};
                    state.orderCounts[dh.ma_kho] = {
                        total: rawItems.length,
                        printed: rawItems.filter(i => i.is_printed).length
                    };
                }
                return item.id ? [item.id] : [];
            })();
        playSuccessSoundAndVibrate();
        showToast(`✓ Đủ ${item.ma_vt}${stepTag} (${qtyText})`);
        renderOrderDetailItems(dh, rawItems);
        scrollToMatchedRow();
        if (dbIds.length > 0 && typeof sb !== 'undefined' && sb && typeof sb.from === 'function') {
            const upd = sb.from('chi_tiet').update({ is_printed: true, print_time: new Date().toISOString() });
            (dbIds.length === 1 ? upd.eq('id', dbIds[0]) : upd.in('id', dbIds)).then(() => { });
        }
    };

    if (isMinusMode) {
        const hasStoredCount = Boolean(state.orderScanCounts && state.orderScanCounts[scanKey] !== undefined);
        const effectiveCur = item.is_printed
            ? (hasStoredCount ? Number(state.orderScanCounts[scanKey]) : targetQty)
            : curCount;
        if (effectiveCur <= 0) {
            playErrorSoundAndVibrate();
            showToast(`${item.ma_vt}: Đã bằng 0 — không cho âm!`, true);
            scrollToMatchedRow();
            return false;
        }
        const nextCount = Math.max(0, Number((effectiveCur - 1).toFixed(4)));
        if (!state.orderScanCounts) state.orderScanCounts = {};
        if (nextCount <= 0) {
            delete state.orderScanCounts[scanKey];
        } else {
            state.orderScanCounts[scanKey] = nextCount;
        }
        if (item.is_printed && nextCount < targetQty) {
            const dbIds = (typeof syncSourceItemsPrintedState === 'function')
                ? syncSourceItemsPrintedState([item], false, dh)
                : (() => {
                    item.is_printed = false;
                    if (dh && dh.ma_kho) {
                        if (!state.orderCounts) state.orderCounts = {};
                        state.orderCounts[dh.ma_kho] = {
                            total: rawItems.length,
                            printed: rawItems.filter(i => i.is_printed).length
                        };
                    }
                    return item.id ? [item.id] : [];
                })();
            if (dbIds.length > 0 && typeof sb !== 'undefined' && sb && typeof sb.from === 'function') {
                const upd = sb.from('chi_tiet').update({ is_printed: false, print_time: null });
                (dbIds.length === 1 ? upd.eq('id', dbIds[0]) : upd.in('id', dbIds)).then(() => { });
            }
        }
        playMinusScanBeep();
        showToast(`${item.ma_vt} (-1): ${nextCount}/${targetQty}`);
        renderOrderDetailItems(dh, rawItems);
        scrollToMatchedRow();
    } else if (scanMode === 'single' || scanMode === 'box') {
        // Chế độ +1 hoặc +Box (cộng theo quy cách hộp; nếu vật tư không có quy cách thì vẫn +1)
        let step = 1;
        if (scanMode === 'box') {
            // Ưu tiên cộng theo quy cách nhỏ (Hộp con) nếu có, không có thì cộng theo quy cách ngoài
            let qc = (Number(item.quy_cach_nho) > 0 ? Number(item.quy_cach_nho) : 0) || (Number(item.quy_cach) > 0 ? Number(item.quy_cach) : 0);
            if (qc <= 0 && item.ma_vt) {
                const normVt = String(item.ma_vt).trim().toUpperCase();
                const ref = (state.tonKhoList || []).find(r => String(r.ma_vt || '').trim().toUpperCase() === normVt && (Number(r.quy_cach_nho) > 0 || Number(r.quy_cach) > 0));
                if (ref) qc = (Number(ref.quy_cach_nho) > 0 ? Number(ref.quy_cach_nho) : Number(ref.quy_cach)) || 0;
            }
            step = qc > 0 ? qc : 1;
        }
        const nextCount = Number((curCount + step).toFixed(4));
        if (nextCount > targetQty) {
            const remain = Number((targetQty - curCount).toFixed(4));
            playErrorSoundAndVibrate();
            showToast(`${item.ma_vt}: Quét +${step} vượt SL (${curCount}/${targetQty}, chỉ còn ${remain})!`, true);
            scrollToMatchedRow();
            return false;
        }
        if (!state.orderScanCounts) state.orderScanCounts = {};
        state.orderScanCounts[scanKey] = nextCount;
        const stepTag = step > 1 ? ` (+${step})` : '';

        if (nextCount === targetQty) {
            completeMatchedRow(`${nextCount}/${targetQty}`, stepTag);
        } else {
            playScanStepBeep();
            showToast(`${item.ma_vt}${stepTag}: ${nextCount}/${targetQty}`);
            renderOrderDetailItems(dh, rawItems);
            scrollToMatchedRow();
        }
    } else {
        // Chế độ QUÉT ĐỦ: quét 1 lần tính đủ SL và in hoặc xác nhận tùy nút gạt Máy in
        if (!state.orderScanCounts) state.orderScanCounts = {};
        state.orderScanCounts[scanKey] = targetQty;
        completeMatchedRow(`${targetQty}/${targetQty}`);
    }

    return true;
}

// Khởi tạo sự kiện ô nhập quét mã trong Chi Tiết Đơn Hàng (luôn giữ con trỏ)
function initOrderScannerEvents() {
    const scanInput = document.getElementById('input-order-scan');
    const scanCamBtn = document.getElementById('btn-order-scan-camera');
    const modeToggleBtn = document.getElementById('btn-order-scan-mode-toggle');

    updateOrderScanModeUI();

    if (scanInput) {
        attachPdaScanReplaceBehavior(scanInput);

        scanInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                const val = scanInput.value.trim();
                clearPdaScanReplace(scanInput);
                if (val) {
                    const ok = handleOrderScanCode(val);
                    if (ok) {
                        scanInput.value = '';
                        clearPdaScanReplace(scanInput);
                        clearWrongScanFeedback(scanInput);
                    } else {
                        applyWrongScanFeedback(scanInput, val, 'continuous');
                    }
                }
                setTimeout(() => focusOrderScanInput(), 40);
            }
        });

        // Tự giữ con trỏ ở ô quét khi rời focus ra ngoài vùng không phải input
        scanInput.addEventListener('blur', () => {
            setTimeout(() => {
                if (state.activeTab === 'don-hang' && state.isViewingOrderDetail && state.settings.scanDeviceMode === 'scanner') {
                    focusOrderScanInput();
                }
            }, 180);
        });
    }

    if (scanCamBtn) {
        scanCamBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            openCameraScanner('order-scan');
        });
    }

    if (modeToggleBtn) {
        modeToggleBtn.addEventListener('click', () => {
            const cur = state.settings.scanCountMode || 'full';
            const next = cur === 'single' ? 'box' : (cur === 'box' ? 'full' : (cur === 'full' ? 'minus1' : 'single'));
            state.settings.scanCountMode = next;
            localStorage.setItem('app_scan_count_mode', next);
            updateOrderScanModeUI();
            const msg = next === 'single' ? 'Chế độ: +1' : (next === 'box' ? 'Chế độ: +Hộp (quy cách)' : (next === 'minus1' ? 'Chế độ: Trừ -1 (giữ quét)' : 'Chế độ: Quét đủ'));
            showToast(msg);
            setTimeout(() => focusOrderScanInput(), 50);
        });
    }
}

// Camera QR / Barcode Scanner (dùng html5-qrcode)
let activeQrScanner = null;
let cameraScanTarget = 'search'; // 'search' | 'order-scan' | 'new-order-scan' | 'edit-tk-tray' | 'qp-tray' | 'qp-mavt' | 'active-cursor'
let lastCameraScanText = '';
let lastCameraScanTime = 0;
let isCameraScanPaused = false;
let cameraFlashReopenTimer = null;
let cameraResumeDecodeTimer = null;
let lastFocusedEditableEl = null;
let cameraCursorTargetEl = null;

function isEditableCursorElement(el) {
    if (!el || !el.isConnected || el.disabled || el.readOnly) return false;
    if (el.closest('#modal-camera-scanner')) return false;
    const tag = el.tagName;
    if (tag === 'TEXTAREA') {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
    }
    if (tag === 'INPUT') {
        const type = (el.type || 'text').toLowerCase();
        const allowed = ['text', 'search', 'number', 'tel', 'url', 'email', 'password'];
        if (!allowed.includes(type)) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
    }
    return false;
}

function insertTextAtCursor(el, text) {
    if (!el || !el.isConnected) return;
    const val = String(text || '');
    try {
        const start = typeof el.selectionStart === 'number' ? el.selectionStart : el.value.length;
        const end = typeof el.selectionEnd === 'number' ? el.selectionEnd : el.value.length;
        const before = el.value.slice(0, start);
        const after = el.value.slice(end);
        el.value = before + val + after;
        const nextPos = start + val.length;
        if (typeof el.setSelectionRange === 'function') {
            el.setSelectionRange(nextPos, nextPos);
        }
    } catch (_) {
        el.value = val;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
}

function updateFloatingCameraVisibility() {
    const fab = document.getElementById('floating-camera-fab');
    if (!fab) return;
    const camModal = document.getElementById('modal-camera-scanner');
    const isCamOpen = camModal && !camModal.classList.contains('hidden');
    const shouldShow = state.settings.scanDeviceMode === 'camera' && Boolean(state.settings.floatingCameraEnabled) && !isCamOpen;
    fab.classList.toggle('hidden', !shouldShow);
}

function triggerFloatingCameraScan() {
    let targetEl = null;
    if (isEditableCursorElement(document.activeElement)) {
        targetEl = document.activeElement;
    } else if (isEditableCursorElement(lastFocusedEditableEl)) {
        targetEl = lastFocusedEditableEl;
    }

    if (targetEl) {
        const id = targetEl.id || '';
        if (id === 'input-new-order-scan') { openCameraScanner('new-order-scan'); return; }
        if (id === 'input-order-scan') { openCameraScanner('order-scan'); return; }
        if (id === 'input-search') { openCameraScanner('search'); return; }
        if (id === 'edit-tk-tray') { openCameraScanner('edit-tk-tray'); return; }
        if (id === 'qp-ma-vt') { openCameraScanner('qp-mavt'); return; }
        if (id === 'qp-tray') { openCameraScanner('qp-tray'); return; }
        cameraCursorTargetEl = targetEl;
        openCameraScanner('active-cursor');
        return;
    }

    // Fallback thông minh theo view đang mở nếu chưa chạm ô nhập nào
    if (state.currentView === 'new-order') {
        const panelItems = document.getElementById('panel-new-order-items');
        if (panelItems && !panelItems.classList.contains('hidden')) {
            openCameraScanner('new-order-scan');
            return;
        }
    } else if (state.currentView === 'don-hang' && state.isViewingOrderDetail) {
        openCameraScanner('order-scan');
        return;
    } else if (state.currentView === 'ton-kho' || state.currentView === 'don-hang') {
        openCameraScanner('search');
        return;
    }

    showToast('Chạm vào ô cần điền mã trước', true);
}

function initFloatingCameraFab() {
    const fab = document.getElementById('floating-camera-fab');
    if (!fab || fab.dataset.fabBound === 'true') return;
    fab.dataset.fabBound = 'true';

    // Ghi nhớ ô nhập gần nhất có con trỏ nháy để nút quét nổi điền đúng chỗ
    document.addEventListener('focusin', (e) => {
        if (isEditableCursorElement(e.target)) {
            lastFocusedEditableEl = e.target;
        }
    }, true);

    const clampPos = (left, top) => {
        const pad = 8;
        const size = 48;
        const maxLeft = Math.max(pad, window.innerWidth - size - pad);
        const maxTop = Math.max(pad, window.innerHeight - size - pad);
        return {
            left: Math.min(maxLeft, Math.max(pad, Math.round(left))),
            top: Math.min(maxTop, Math.max(pad, Math.round(top)))
        };
    };

    const applyPos = (left, top) => {
        const pos = clampPos(left, top);
        fab.style.left = `${pos.left}px`;
        fab.style.top = `${pos.top}px`;
        fab.style.right = 'auto';
        fab.style.bottom = 'auto';
        return pos;
    };

    // Khôi phục vị trí đã kéo gần nhất
    try {
        const raw = localStorage.getItem('app_floating_cam_pos');
        if (raw) {
            const saved = JSON.parse(raw);
            if (saved && typeof saved.left === 'number' && typeof saved.top === 'number') {
                applyPos(saved.left, saved.top);
            }
        }
    } catch (_) { }

    window.addEventListener('resize', () => {
        if (fab.style.left && fab.style.top && fab.style.left !== 'auto') {
            applyPos(parseFloat(fab.style.left) || 16, parseFloat(fab.style.top) || 120);
        }
    });

    // Giữ nguyên con trỏ đang nháy trong input khi nhấn nút nổi
    fab.addEventListener('mousedown', (e) => e.preventDefault());

    let dragging = false;
    let moved = false;
    let startX = 0;
    let startY = 0;
    let origLeft = 0;
    let origTop = 0;

    const beginDrag = (clientX, clientY) => {
        const rect = fab.getBoundingClientRect();
        dragging = true;
        moved = false;
        startX = clientX;
        startY = clientY;
        origLeft = rect.left;
        origTop = rect.top;
    };

    const moveDrag = (clientX, clientY) => {
        if (!dragging) return;
        const dx = clientX - startX;
        const dy = clientY - startY;
        if (!moved && (Math.abs(dx) > 7 || Math.abs(dy) > 7)) {
            moved = true;
        }
        if (moved) {
            applyPos(origLeft + dx, origTop + dy);
        }
    };

    const endDrag = () => {
        if (!dragging) return;
        dragging = false;
        if (moved) {
            const rect = fab.getBoundingClientRect();
            const pos = applyPos(rect.left, rect.top);
            try {
                localStorage.setItem('app_floating_cam_pos', JSON.stringify(pos));
            } catch (_) { }
        } else {
            triggerFloatingCameraScan();
        }
    };

    fab.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) return;
        e.stopPropagation();
        beginDrag(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });

    fab.addEventListener('touchmove', (e) => {
        if (!dragging || e.touches.length !== 1) return;
        e.preventDefault();
        e.stopPropagation();
        moveDrag(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: false });

    fab.addEventListener('touchend', (e) => {
        if (!dragging) return;
        e.preventDefault();
        e.stopPropagation();
        endDrag();
    }, { passive: false });

    fab.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch') return;
        e.preventDefault();
        e.stopPropagation();
        beginDrag(e.clientX, e.clientY);
        try { fab.setPointerCapture(e.pointerId); } catch (_) { }
    });

    fab.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch' || !dragging) return;
        moveDrag(e.clientX, e.clientY);
    });

    fab.addEventListener('pointerup', (e) => {
        if (e.pointerType === 'touch' || !dragging) return;
        endDrag();
    });

    updateFloatingCameraVisibility();
}

// =========================================================================
// BỘ NHẬN SÓNG BROADCAST MÁY QUÉT PDA NATIVE (Seuic AUTOID9N / Urovo / Kaicom / Zebra)
// Hoạt động thẳng không cần mở bàn phím ảo và không cần chạm focus vào ô nhập!
// =========================================================================
let _lastNativePdaScanCode = '';
let _lastNativePdaScanTime = 0;

function handleNativePdaScan(rawCode) {
    const code = String(rawCode || '').replace(/[\r\n]+/g, '').trim();
    if (!code) return false;

    const now = Date.now();
    if (code === _lastNativePdaScanCode && (now - _lastNativePdaScanTime) < 60) {
        return false;
    }
    _lastNativePdaScanCode = code;
    _lastNativePdaScanTime = now;
    window._lastNativePdaScanAt = now;
    window._receivedNativeBroadcast = true;

    // 0. Nếu đang mở camera quét thì bỏ qua tránh xử lý trùng
    const camModal = document.getElementById('modal-camera-scanner');
    if (camModal && !camModal.classList.contains('hidden')) return false;

    try {
        if (window.AndroidPrinter && typeof window.AndroidPrinter.hideKeyboard === 'function') {
            window.AndroidPrinter.hideKeyboard();
        }
    } catch (_) { }

    // 1. Hộp thoại nhập liệu nhanh SAP (nếu đang mở ô nhập)
    const sapActionModal = document.getElementById('modal-sap-user-action');
    if (sapActionModal && !sapActionModal.classList.contains('hidden')) {
        const inpWrap = document.getElementById('sap-user-action-input-wrap');
        const inp = document.getElementById('sap-user-action-input');
        if (inp && inpWrap && !inpWrap.classList.contains('hidden')) {
            const nextVal = inp.classList.contains('uppercase') ? code.toUpperCase() : code;
            inp.value = nextVal;
            inp.dispatchEvent(new Event('input'));
            armPdaScanReplace(inp, nextVal);
            moveCaretToEnd(inp);
            playScanStepBeep();
            return true;
        }
        return false;
    }

    // 2. Hộp thoại Chi Tiết / Sửa Tồn Kho -> khi đang ở chế độ Sửa sẽ ghi đè thẳng vào ô Tray
    const editTkModal = document.getElementById('modal-edit-tonkho');
    if (editTkModal && !editTkModal.classList.contains('hidden')) {
        if (!state.isEditTonKhoMode) return false;
        const trayVal = code.toUpperCase();
        const trayInput = document.getElementById('edit-tk-tray');
        const trayDrop = document.getElementById('dropdown-edit-tk-tray');
        if (trayInput) {
            trayInput.value = trayVal;
            if (typeof window._armEditTkTrayOverwrite === 'function') window._armEditTkTrayOverwrite(trayVal);
            moveCaretToEnd(trayInput);
            trayInput.dispatchEvent(new Event('input'));
        }
        if (trayDrop) trayDrop.classList.add('hidden');
        playScanStepBeep();
        showToast(`Khay: ${trayVal}`);
        return true;
    }

    // 3. Hộp thoại Thêm Tồn Kho (+)
    const addTkModal = document.getElementById('modal-add-tonkho');
    if (addTkModal && !addTkModal.classList.contains('hidden')) {
        const activeId = document.activeElement ? document.activeElement.id : '';
        if (activeId === 'add-tk-tray') {
            const trayVal = code.toUpperCase();
            const trayInput = document.getElementById('add-tk-tray');
            const trayDrop = document.getElementById('dropdown-add-tk-tray');
            if (trayInput) {
                trayInput.value = trayVal;
                trayInput.dispatchEvent(new Event('input'));
                armPdaScanReplace(trayInput, trayVal);
                moveCaretToEnd(trayInput);
            }
            if (trayDrop) trayDrop.classList.add('hidden');
            playScanStepBeep();
            showToast(`Khay: ${trayVal}`);
            return true;
        }
        if ((activeId === 'add-tk-nganh' || activeId === 'add-tk-phu-trach' || activeId === 'add-tk-dong-goi')
            && typeof window._handleAddTkFieldScan === 'function') {
            return Boolean(window._handleAddTkFieldScan(activeId, code));
        }
        playScanStepBeep();
        if (typeof handleAddTkScanMaVt === 'function') handleAddTkScanMaVt(code);
        return true;
    }

    // 4. View Tạo Đơn Mới (Tab Danh Sách VT hoặc Tab Thông Tin droplist)
    if (state.currentView === 'new-order') {
        const panelItems = document.getElementById('panel-new-order-items');
        if (panelItems && !panelItems.classList.contains('hidden')) {
            const scanInput = document.getElementById('input-new-order-scan');
            const dd = document.getElementById('new-order-search-dropdown');
            if (dd) dd.classList.add('hidden');
            const ok = Boolean(handleNewOrderScanCode(code));
            if (scanInput) {
                if (ok) {
                    scanInput.value = '';
                    clearPdaScanReplace(scanInput);
                    clearWrongScanFeedback(scanInput);
                } else {
                    applyWrongScanFeedback(scanInput, code, 'continuous');
                }
            }
            return ok;
        }
        if (typeof window._handleNewOrderInfoScan === 'function') {
            const activeId = document.activeElement ? document.activeElement.id : '';
            const infoFields = ['new-dh-ma-nx-old', 'new-dh-nganh', 'new-dh-yeu-cau', 'new-dh-ma-nx', 'new-dh-muc-dich', 'new-dh-ghi-chu'];
            let targetId = infoFields.includes(activeId) ? activeId : '';
            if (!targetId) {
                const candidateOrder = (typeof newOrderState !== 'undefined' && newOrderState.loaiDon === 'NhapTra')
                    ? ['new-dh-ma-nx-old', 'new-dh-nganh', 'new-dh-yeu-cau', 'new-dh-muc-dich', 'new-dh-ghi-chu']
                    : ['new-dh-nganh', 'new-dh-yeu-cau', 'new-dh-muc-dich', 'new-dh-ghi-chu'];
                targetId = candidateOrder.find(id => {
                    const el = document.getElementById(id);
                    return el && !String(el.value || '').trim();
                }) || 'new-dh-nganh';
            }
            const res = window._handleNewOrderInfoScan(targetId, code);
            return Boolean(res);
        }
        showToast('Chuyển sang tab Danh Sách VT để quét', true);
        return false;
    }

    // 5. View Chi Tiết Đơn Hàng (Quét để kiểm & in)
    if (state.currentView === 'don-hang' && state.isViewingOrderDetail) {
        const scanInput = document.getElementById('input-order-scan');
        const ok = Boolean(handleOrderScanCode(code));
        if (scanInput) {
            if (ok) {
                scanInput.value = '';
                clearPdaScanReplace(scanInput);
                clearWrongScanFeedback(scanInput);
            } else {
                applyWrongScanFeedback(scanInput, code, 'continuous');
            }
        }
        return ok;
    }

    // 6. View Tồn Kho / Danh Sách Đơn Hàng -> giữ nguyên chuỗi QR trên ô tìm, riêng Tồn Kho vẫn tự tách Mã VT để hiện đủ mọi LOT
    if (state.currentView === 'ton-kho' || state.currentView === 'don-hang') {
        const searchInput = document.getElementById('input-search');
        const clearBtn = document.getElementById('btn-clear-search');
        let displayToastVal = code;
        if (searchInput) {
            if (state.activeTab === 'ton-kho') {
                const resolvedMaVt = resolveScannedMaVtFromTonKhoQuery(code);
                displayToastVal = resolvedMaVt ? `${resolvedMaVt} (đủ LOT)` : code;
                searchInput.value = code;
                state.tonKhoSearchQuery = code;
                state.tonKhoPage = 1;
                updateTonKhoFilterButtonUI();
            } else {
                searchInput.value = code;
                state.donHangSearchQuery = code;
                state.donHangPage = 1;
                setFilterDropdownUI();
            }
            if (typeof window._armSearchInputReplace === 'function') window._armSearchInputReplace(code);
            moveCaretToEnd(searchInput);
            if (clearBtn) clearBtn.classList.remove('hidden');
            filterData();
        }
        playScanStepBeep();
        showToast(`Tìm: ${displayToastVal}`);
        return true;
    }

    // 7. View Transfer (Từng mã / Location)
    if (state.currentView === 'transfer') {
        const activeId = document.activeElement ? document.activeElement.id : '';
        if (typeof transferState !== 'undefined' && transferState.mode === 'loc') {
            if (!transferState.locSrc || !(transferState.locItems && transferState.locItems.length > 0) || activeId === 'tf-loc-src') {
                const ok = typeof handleTransferLocSourceScan === 'function' ? handleTransferLocSourceScan(code.toUpperCase(), true) : false;
                return ok !== false;
            } else {
                const dstVal = code.toUpperCase();
                const dstInput = document.getElementById('tf-loc-dst');
                if (dstInput) {
                    dstInput.value = dstVal;
                    dstInput.dispatchEvent(new Event('input'));
                    armPdaScanReplace(dstInput, dstVal);
                    moveCaretToEnd(dstInput);
                }
                playScanStepBeep();
                showToast(`Vị trí mới: ${dstVal}`);
            }
            return true;
        } else {
            if ((typeof transferState !== 'undefined' && !transferState.selectedItem) || activeId === 'tf-item-qr') {
                const ok = typeof handleTransferItemQrScan === 'function' ? handleTransferItemQrScan(code) : false;
                return ok !== false;
            } else {
                const locVal = code.toUpperCase();
                const newLocInput = document.getElementById('tf-item-new-loc');
                if (newLocInput) {
                    newLocInput.value = locVal;
                    newLocInput.dispatchEvent(new Event('input'));
                    armPdaScanReplace(newLocInput, locVal);
                    moveCaretToEnd(newLocInput);
                }
                playScanStepBeep();
                showToast(`Location mới: ${locVal}`);
            }
            return true;
        }
    }

    // 8. View Kiểm Kho theo phiên
    if (state.currentView === 'stocktake') {
        const activeId = document.activeElement ? document.activeElement.id : '';
        if (activeId === 'st-scope-loc') {
            playScanStepBeep();
            if (typeof loadStocktakeLocation === 'function') loadStocktakeLocation(code.toUpperCase(), true);
            return true;
        }
        const scanInput = document.getElementById('st-scan-input');
        const ok = typeof handleStocktakeScan === 'function' ? Boolean(handleStocktakeScan(code)) : false;
        if (scanInput) {
            if (ok) {
                scanInput.value = '';
                clearPdaScanReplace(scanInput);
                clearWrongScanFeedback(scanInput);
            } else {
                applyWrongScanFeedback(scanInput, code, 'continuous');
            }
        }
        return ok;
    }

    // 9. View In Tem Nhanh
    if (state.currentView === 'quick-print') {
        const panelLoc = document.getElementById('panel-qp-loc');
        if (panelLoc && !panelLoc.classList.contains('hidden')) {
            const locInp = document.getElementById('qp-loc-input') || document.getElementById('qp-loc-shelf');
            if (locInp) {
                const locVal = code.toUpperCase();
                locInp.value = locVal;
                locInp.dispatchEvent(new Event('input'));
                armPdaScanReplace(locInp, locVal);
                moveCaretToEnd(locInp);
            }
            playScanStepBeep();
            showToast(`Location: ${code.toUpperCase()}`);
            return true;
        }
        const activeId = document.activeElement ? document.activeElement.id : '';
        if (activeId === 'qp-tray') {
            const trayVal = code.toUpperCase();
            const trayInput = document.getElementById('qp-tray');
            const trayDrop = document.getElementById('dropdown-qp-tray');
            if (trayInput) {
                trayInput.value = trayVal;
                trayInput.dispatchEvent(new Event('input'));
                armPdaScanReplace(trayInput, trayVal);
                moveCaretToEnd(trayInput);
            }
            if (trayDrop) trayDrop.classList.add('hidden');
            playScanStepBeep();
            showToast(`Khay: ${trayVal}`);
            return true;
        }
        playScanStepBeep();
        if (typeof handleQuickPrintScanMaVt === 'function') handleQuickPrintScanMaVt(code);
        return true;
    }

    // 10. Đang ở Trang Chủ hoặc Cài Đặt -> báo ngay đã nhận sóng Broadcast để dễ kiểm tra máy quét
    if (state.currentView === 'home' || state.currentView === 'settings') {
        playScanStepBeep();
        showToast(`✓ Nhận Broadcast: ${code}`);
        const nativeStatusEl = document.getElementById('scanner-native-status');
        if (nativeStatusEl) {
            nativeStatusEl.className = 'col-span-4 text-[10px] font-semibold text-[#107e3e] leading-tight';
            nativeStatusEl.textContent = `✓ Đang nhận sóng Broadcast (${code})`;
        }
        return true;
    }

    return false;
}
window.handleNativePdaScan = handleNativePdaScan;

function initCameraScannerEvents() {
    const closeBtn = document.getElementById('btn-close-camera-scanner');
    const cancelBtn = document.getElementById('btn-cancel-camera-scanner');
    if (closeBtn) closeBtn.addEventListener('click', closeCameraScanner);
    if (cancelBtn) cancelBtn.addEventListener('click', closeCameraScanner);
}

async function openCameraScanner(target = 'search') {
    cameraScanTarget = target;
    const modal = document.getElementById('modal-camera-scanner');
    const titleEl = document.getElementById('camera-scanner-title');
    const subEl = document.getElementById('camera-scanner-sub');
    const statusEl = document.getElementById('camera-scanner-status');
    const modeInd = document.getElementById('camera-mode-indicator');
    if (!modal) return;

    if (target === 'order-scan') {
        if (titleEl) titleEl.textContent = 'Quét In Đơn';
        if (modeInd) {
            const m = state.settings.scanCountMode || 'full';
            modeInd.textContent = m === 'single' ? '+1' : (m === 'box' ? '+Hộp' : (m === 'minus1' ? '-1' : 'Đủ'));
        }
    } else if (target === 'new-order-scan') {
        if (titleEl) titleEl.textContent = newOrderState.loaiDon === 'NhapTra' ? 'Quét Nhập Trả' : 'Quét Thêm VT';
        if (modeInd) {
            const stepMode = newOrderState.scanStepMode || 'one';
            const stepTag = stepMode === 'box' ? '+Hộp' : (stepMode === 'minus1' ? '-1' : '+1');
            const loaiTag = newOrderState.loaiDon === 'Xuat'
                ? (newOrderState.defaultItemLoai === 'Trưng Bày' ? 'Trưng bày' : 'Tiêu hao')
                : (newOrderState.loaiDon === 'NhapTra' ? 'Nhập trả' : 'Nhập kho');
            modeInd.textContent = `${loaiTag} (${stepTag})`;
        }
    } else if (target === 'edit-tk-tray' || target === 'qp-tray') {
        if (titleEl) titleEl.textContent = 'Quét Khay';
        if (modeInd) modeInd.textContent = '';
    } else if (target === 'qp-mavt') {
        if (titleEl) titleEl.textContent = 'Quét Mã VT';
        if (modeInd) modeInd.textContent = '';
    } else if (target === 'transfer-item-qr') {
        if (titleEl) titleEl.textContent = 'Transfer · Quét QR VT';
        if (modeInd) modeInd.textContent = 'Từng mã';
    } else if (target === 'transfer-item-loc') {
        if (titleEl) titleEl.textContent = 'Transfer · Location mới';
        if (modeInd) modeInd.textContent = 'Từng mã';
    } else if (target === 'transfer-loc-src') {
        if (titleEl) titleEl.textContent = 'Transfer · Vị trí nguồn';
        if (modeInd) modeInd.textContent = 'Location';
    } else if (target === 'transfer-loc-dst') {
        if (titleEl) titleEl.textContent = 'Transfer · Vị trí mới';
        if (modeInd) modeInd.textContent = 'Location';
    } else if (target === 'stocktake-scope-loc') {
        if (titleEl) titleEl.textContent = 'Kiểm Kho · Quét Location';
        if (modeInd) modeInd.textContent = 'Chọn kệ';
    } else if (target === 'stocktake-scan-item') {
        if (titleEl) titleEl.textContent = 'Kiểm Kho · Quét Đếm';
        if (modeInd) modeInd.textContent = stocktakeState.stepMode === 'qc' ? '+Quy cách' : (stocktakeState.stepMode === 'minus1' ? '-1' : '+1');
    } else if (target === 'active-cursor') {
        if (titleEl) titleEl.textContent = 'Quét Điền Mã';
        if (modeInd) modeInd.textContent = '';
    } else {
        if (titleEl) titleEl.textContent = 'Quét Tìm Kiếm';
        if (modeInd) modeInd.textContent = '';
    }

    if (statusEl) statusEl.textContent = 'Đang mở camera...';
    modal.classList.remove('hidden', 'opacity-0', 'pointer-events-none');
    updateFloatingCameraVisibility();

    if (typeof Html5Qrcode === 'undefined') {
        if (statusEl) statusEl.textContent = 'Không tải được camera';
        showToast('Không tải được Camera', true);
        return;
    }

    await stopActiveQrScanner();

    try {
        activeQrScanner = new Html5Qrcode('camera-qr-reader');
        lastCameraScanText = '';
        lastCameraScanTime = 0;
        isCameraScanPaused = false;

        await activeQrScanner.start(
            { facingMode: 'environment' },
            { fps: 10, qrbox: { width: 220, height: 220 } },
            (decodedText) => {
                if (isCameraScanPaused) return;
                const now = Date.now();
                if (decodedText === lastCameraScanText && (now - lastCameraScanTime) < 1300) {
                    return;
                }
                lastCameraScanText = decodedText;
                lastCameraScanTime = now;

                if (cameraScanTarget === 'search') {
                    playScanStepBeep();
                    const rawScanned = decodedText.trim();
                    const searchInput = document.getElementById('input-search');
                    const clearBtn = document.getElementById('btn-clear-search');
                    let displayToastVal = rawScanned;
                    if (searchInput) {
                        if (state.activeTab === 'ton-kho') {
                            const resolvedMaVt = resolveScannedMaVtFromTonKhoQuery(rawScanned);
                            displayToastVal = resolvedMaVt ? `${resolvedMaVt} (đủ LOT)` : rawScanned;
                            searchInput.value = rawScanned;
                            state.tonKhoSearchQuery = rawScanned;
                            state.tonKhoPage = 1;
                            updateTonKhoFilterButtonUI();
                        } else if (state.isViewingOrderDetail) {
                            searchInput.value = rawScanned;
                            state.detailSearchQuery = rawScanned;
                            setFilterDropdownUI();
                        } else {
                            searchInput.value = rawScanned;
                            state.donHangSearchQuery = rawScanned;
                            state.donHangPage = 1;
                            setFilterDropdownUI();
                        }
                        if (typeof window._armSearchInputReplace === 'function') window._armSearchInputReplace(rawScanned);
                        moveCaretToEnd(searchInput);
                        if (clearBtn) clearBtn.classList.remove('hidden');
                        filterData();
                    }
                    showToast(`Tìm: ${displayToastVal}`);
                    closeCameraScanner();
                } else if (cameraScanTarget === 'edit-tk-tray') {
                    playScanStepBeep();
                    const trayVal = decodedText.trim().toUpperCase();
                    const trayInput = document.getElementById('edit-tk-tray');
                    const trayDrop = document.getElementById('dropdown-edit-tk-tray');
                    if (trayInput) {
                        trayInput.value = trayVal;
                        trayInput.dispatchEvent(new Event('input'));
                    }
                    if (trayDrop) trayDrop.classList.add('hidden');
                    showToast(`Khay: ${trayVal}`);
                    closeCameraScanner();
                } else if (cameraScanTarget === 'qp-tray') {
                    playScanStepBeep();
                    const trayVal = decodedText.trim().toUpperCase();
                    const trayInput = document.getElementById('qp-tray');
                    const trayDrop = document.getElementById('dropdown-qp-tray');
                    if (trayInput) {
                        trayInput.value = trayVal;
                        trayInput.dispatchEvent(new Event('input'));
                    }
                    if (trayDrop) trayDrop.classList.add('hidden');
                    showToast(`Khay: ${trayVal}`);
                    closeCameraScanner();
                } else if (cameraScanTarget === 'qp-mavt') {
                    playScanStepBeep();
                    handleQuickPrintScanMaVt(decodedText.trim());
                    closeCameraScanner();
                } else if (cameraScanTarget === 'add-tk-mavt') {
                    playScanStepBeep();
                    handleAddTkScanMaVt(decodedText.trim());
                    closeCameraScanner();
                } else if (cameraScanTarget === 'add-tk-tray') {
                    playScanStepBeep();
                    const trayVal = decodedText.trim().toUpperCase();
                    const trayInput = document.getElementById('add-tk-tray');
                    const trayDrop = document.getElementById('dropdown-add-tk-tray');
                    if (trayInput) {
                        trayInput.value = trayVal;
                        trayInput.dispatchEvent(new Event('input'));
                    }
                    if (trayDrop) trayDrop.classList.add('hidden');
                    showToast(`Khay: ${trayVal}`);
                    closeCameraScanner();
                } else if (cameraScanTarget === 'transfer-item-qr') {
                    handleTransferItemQrScan(decodedText.trim());
                    closeCameraScanner();
                } else if (cameraScanTarget === 'transfer-item-loc') {
                    playScanStepBeep();
                    const locVal = decodedText.trim().toUpperCase();
                    const newLocInput = document.getElementById('tf-item-new-loc');
                    if (newLocInput) {
                        newLocInput.value = locVal;
                        newLocInput.dispatchEvent(new Event('input'));
                    }
                    showToast(`Location mới: ${locVal}`);
                    closeCameraScanner();
                } else if (cameraScanTarget === 'transfer-loc-src') {
                    handleTransferLocSourceScan(decodedText.trim().toUpperCase());
                    closeCameraScanner();
                } else if (cameraScanTarget === 'transfer-loc-dst') {
                    playScanStepBeep();
                    const dstVal = decodedText.trim().toUpperCase();
                    const dstInput = document.getElementById('tf-loc-dst');
                    if (dstInput) {
                        dstInput.value = dstVal;
                        dstInput.dispatchEvent(new Event('input'));
                    }
                    showToast(`Vị trí mới: ${dstVal}`);
                    closeCameraScanner();
                } else if (cameraScanTarget === 'stocktake-scope-loc') {
                    playScanStepBeep();
                    const locVal = decodedText.trim().toUpperCase();
                    loadStocktakeLocation(locVal, true);
                    closeCameraScanner();
                } else if (cameraScanTarget === 'stocktake-scan-item') {
                    const code = decodedText.trim();
                    const ok = handleStocktakeScan(code);
                    if (ok) {
                        if (statusEl) statusEl.textContent = `✓ Đã đếm: ${code}`;
                        // Quét liên tục kiểu AppSheet (ẩn khung camera ~380ms để thấy dòng nhảy số rồi tự bật lại)
                        isCameraScanPaused = true;
                        modal.classList.add('opacity-0', 'pointer-events-none');
                        if (cameraFlashReopenTimer) clearTimeout(cameraFlashReopenTimer);
                        cameraFlashReopenTimer = setTimeout(() => {
                            if (!activeQrScanner) return;
                            modal.classList.remove('opacity-0', 'pointer-events-none');
                            isCameraScanPaused = false;
                            if (statusEl) statusEl.textContent = 'Sẵn sàng quét tiếp...';
                        }, 380);
                        const confirmModal = document.getElementById('modal-sap-user-action');
                        const isConfirmOpen = confirmModal && !confirmModal.classList.contains('hidden');
                        if (isConfirmOpen) {
                            if (statusEl) statusEl.textContent = `⚠ Chờ xác nhận thừa: ${code}`;
                            isCameraScanPaused = true;
                            modal.classList.add('opacity-0', 'pointer-events-none');
                            if (cameraFlashReopenTimer) clearTimeout(cameraFlashReopenTimer);
                            window._resumeStocktakeCameraAfterConfirm = () => {
                                if (!activeQrScanner || modal.classList.contains('hidden')) return;
                                modal.classList.remove('opacity-0', 'pointer-events-none');
                                isCameraScanPaused = false;
                                lastCameraScanText = '';
                                lastCameraScanTime = 0;
                                if (statusEl) statusEl.textContent = 'Sẵn sàng quét tiếp...';
                            };
                        } else {
                            if (statusEl) statusEl.textContent = `✓ Đã đếm: ${code}`;
                            // Quét liên tục kiểu AppSheet (ẩn khung camera ~380ms để thấy dòng nhảy số rồi tự bật lại)
                            isCameraScanPaused = true;
                            modal.classList.add('opacity-0', 'pointer-events-none');
                            if (cameraFlashReopenTimer) clearTimeout(cameraFlashReopenTimer);
                            cameraFlashReopenTimer = setTimeout(() => {
                                if (!activeQrScanner) return;
                                modal.classList.remove('opacity-0', 'pointer-events-none');
                                isCameraScanPaused = false;
                                if (statusEl) statusEl.textContent = 'Sẵn sàng quét tiếp...';
                            }, 380);
                        }
                    } else {
                        if (statusEl) statusEl.textContent = `Không tìm thấy: ${code}`;
                    }
                } else if (cameraScanTarget === 'active-cursor') {
                    const code = decodedText.trim();
                    playScanStepBeep();
                    if (cameraCursorTargetEl && cameraCursorTargetEl.isConnected) {
                        insertTextAtCursor(cameraCursorTargetEl, code);
                        showToast(`Đã điền: ${code}`);
                    }
                    closeCameraScanner();
                } else if (cameraScanTarget === 'new-order-scan') {
                    const code = decodedText.trim();
                    const ok = handleNewOrderScanCode(code);
                    if (ok) {
                        if (statusEl) statusEl.textContent = `✓ Đã thêm: ${code}`;
                        // Kiểu AppSheet: ẩn ngay khung camera để lộ danh sách vừa cộng dòng, rồi bật lại siêu nhanh (~380ms) không tắt luồng camera!
                        isCameraScanPaused = true;
                        modal.classList.add('opacity-0', 'pointer-events-none');
                        if (cameraFlashReopenTimer) clearTimeout(cameraFlashReopenTimer);
                        if (cameraResumeDecodeTimer) clearTimeout(cameraResumeDecodeTimer);
                        cameraFlashReopenTimer = setTimeout(() => {
                            cameraFlashReopenTimer = null;
                            if (!activeQrScanner || modal.classList.contains('hidden')) return;
                            modal.classList.remove('opacity-0', 'pointer-events-none');
                            if (statusEl) statusEl.textContent = 'Sẵn sàng quét tiếp...';
                            lastCameraScanText = '';
                            lastCameraScanTime = 0;
                            cameraResumeDecodeTimer = setTimeout(() => {
                                cameraResumeDecodeTimer = null;
                                isCameraScanPaused = false;
                            }, 280);
                        }, 380);
                    } else {
                        if (statusEl) statusEl.textContent = `✗ Không hợp lệ: ${code}`;
                    }
                } else {
                    if (statusEl) statusEl.textContent = `Đã đọc: ${decodedText.trim()}`;
                    handleOrderScanCode(decodedText.trim());
                    if (state.settings.scanCountMode !== 'single' && state.settings.scanCountMode !== 'box' && state.settings.scanCountMode !== 'minus1') {
                        closeCameraScanner();
                    }
                }
            },
            () => { }
        );
        if (statusEl) statusEl.textContent = 'Sẵn sàng';
    } catch (err) {
        console.error('Lỗi mở camera:', err);
        const rawMsg = String(err?.message || err || '');
        if (/NotAllowedError|Permission denied/i.test(rawMsg)) {
            if (statusEl) statusEl.textContent = 'Chưa có quyền Camera. Hãy cài bản Warehouse.apk mới nhất và cho phép quyền Camera.';
            showToast('Chưa được cấp quyền Camera', true);
        } else {
            if (statusEl) statusEl.textContent = 'Lỗi camera: ' + rawMsg;
            showToast('Không mở được Camera', true);
        }
    }
}

async function stopActiveQrScanner() {
    if (cameraFlashReopenTimer) {
        clearTimeout(cameraFlashReopenTimer);
        cameraFlashReopenTimer = null;
    }
    if (cameraResumeDecodeTimer) {
        clearTimeout(cameraResumeDecodeTimer);
        cameraResumeDecodeTimer = null;
    }
    isCameraScanPaused = false;
    if (activeQrScanner) {
        try {
            if (activeQrScanner.isScanning) {
                await activeQrScanner.stop();
            }
            await activeQrScanner.clear();
        } catch (e) {
            console.warn('Dừng camera:', e);
        }
        activeQrScanner = null;
    }
}

async function closeCameraScanner() {
    const modal = document.getElementById('modal-camera-scanner');
    if (modal) {
        modal.classList.remove('opacity-0', 'pointer-events-none');
        modal.classList.add('hidden');
    }
    updateFloatingCameraVisibility();
    await stopActiveQrScanner();
    if (cameraScanTarget === 'active-cursor') {
        const targetEl = cameraCursorTargetEl;
        cameraCursorTargetEl = null;
        if (targetEl && targetEl.isConnected) {
            setTimeout(() => {
                try { targetEl.focus({ preventScroll: true }); } catch (_) { targetEl.focus(); }
            }, 80);
        }
    } else if (cameraScanTarget === 'new-order-scan') {
        setTimeout(() => focusNewOrderScanInput(), 100);
    } else if (cameraScanTarget === 'edit-tk-tray') {
        const trayInput = document.getElementById('edit-tk-tray');
        if (trayInput) setTimeout(() => trayInput.focus(), 100);
    } else if (cameraScanTarget === 'qp-tray') {
        const trayInput = document.getElementById('qp-tray');
        if (trayInput) setTimeout(() => trayInput.focus(), 100);
    } else if (cameraScanTarget === 'qp-mavt') {
        const lotInput = document.getElementById('qp-lot');
        if (lotInput) setTimeout(() => lotInput.focus(), 100);
    } else if (cameraScanTarget === 'transfer-item-qr') {
        setTimeout(() => {
            const newLoc = document.getElementById('tf-item-new-loc');
            if (newLoc && transferState.selectedItem) focusTransferInputEl(newLoc);
        }, 100);
    } else if (cameraScanTarget === 'transfer-item-loc') {
        const newLoc = document.getElementById('tf-item-new-loc');
        if (newLoc) setTimeout(() => focusTransferInputEl(newLoc), 100);
    } else if (cameraScanTarget === 'transfer-loc-src') {
        setTimeout(() => {
            const dst = document.getElementById('tf-loc-dst');
            if (dst && transferState.locSrc) focusTransferInputEl(dst);
        }, 100);
    } else if (cameraScanTarget === 'transfer-loc-dst') {
        const dst = document.getElementById('tf-loc-dst');
        if (dst) setTimeout(() => focusTransferInputEl(dst), 100);
    } else if (cameraScanTarget === 'stocktake-scope-loc' || cameraScanTarget === 'stocktake-scan-item') {
        setTimeout(() => focusStocktakeActiveInput(), 100);
    } else {
        setTimeout(() => focusOrderScanInput(), 100);
    }
}

// Sinh mã HTML cho 1 tem vận chuyển độc lập (Mẫu chuẩn theo bản vẽ tay thực tế)
function generateSingleShippingLabelHtml(block) {
    if (!block) return '';
    const logoUrl = "https://mondialbrand.com/wp-content/uploads/2024/01/Mau_thiet_ke_logo_thuong_hieu_cong_ty_JOHNSON-JOHNSON-3.jpg";
    const nganh = (block.nganh || '').trim();
    const yeu_cau = (block.yeu_cau || '').trim();
    const muc_dich = (block.muc_dich || '').trim();
    const chu_thich = (block.chu_thich || '').trim();
    let ma_nx = (block.ma_nx || block.ma_don || block.ma_kho || '').trim();
    let display_ma_nx = ma_nx;

    let ma_nx_len = ma_nx.length;
    let dynamicFontSize = 28;
    if (ma_nx_len <= 10) dynamicFontSize = 34;
    else if (ma_nx_len <= 15) dynamicFontSize = 29;
    else if (ma_nx_len <= 18) dynamicFontSize = 24;
    else dynamicFontSize = Math.max(16, Math.floor(400 / ma_nx_len));

    let diaChi = (block.guiText || '').trim();
    diaChi = diaChi.replace(/^(Gửi\s*:\s*)+/i, '').trim();
    if (!diaChi) diaChi = '—';

    let totalKien = 1;
    const matchedNum = parseInt((block.slText || '').replace(/\D/g, ''), 10);
    if (!isNaN(matchedNum) && matchedNum > 0) totalKien = matchedNum;

    const qrDataUrl = getQrCodeDataUrl(ma_nx || 'NX', 140);

    let labelsHTML = '';
    for (let i = 1; i <= totalKien; i++) {
        labelsHTML += `
            <div class="shipping-label">
                <!-- 1. LOGO TRÀN SÁT VIỀN -->
                <div class="sl-header">
                    <img src="${logoUrl}" style="height: 100%; width: 100%; object-fit: fill;" alt="Johnson & Johnson">
                </div>

                <!-- 2. HÀNG 2 CỘT: Người gửi (1/3) | Người nhận (2/3) -->
                <div class="sl-row-parties">
                    <!-- Cột Người gửi (chữ to rõ, bỏ chữ Yêu cầu) -->
                    <div class="sl-col-sender">
                        <div style="font-size: 10px; font-weight: bold; text-transform: uppercase; color: #444; margin-bottom: 2px;">Người gửi:</div>
                        <div style="font-size: 14px; font-weight: 900; color: #000; line-height: 1.2;">WHB4${nganh ? ` - ${nganh}` : ''}</div>
                        ${yeu_cau ? `<div style="font-size: 13px; font-weight: 700; color: #111; margin-top: 3px; line-height: 1.25;">${yeu_cau}</div>` : ''}
                    </div>

                    <!-- Cột Người nhận (giữ đúng xuống hàng như trên app, tối đa 5 dòng, dài quá thì ...) -->
                    <div class="sl-col-receiver">
                        <div style="font-size: 10px; font-weight: bold; text-transform: uppercase; color: #444; margin-bottom: 2px;">Người nhận:</div>
                        <div style="font-size: 13px; font-weight: 700; color: #000; line-height: 1.3; white-space: pre-line; display: -webkit-box; -webkit-line-clamp: 5; -webkit-box-orient: vertical; overflow: hidden; text-overflow: ellipsis; word-break: break-word;">${diaChi}</div>
                    </div>
                </div>

                <!-- 3. MÃ NX TO GẤP ĐÔI (Trám cả ô, cực to và nét) -->
                <div class="sl-row-manx">
                    <div style="font-size: 10px; font-weight: bold; text-transform: uppercase; color: #555; margin-bottom: 2px; letter-spacing: 0.5px;">MÃ XUẤT KHO</div>
                    <div style="font-size: ${dynamicFontSize}px; font-weight: 900; text-transform: uppercase; color: #000; line-height: 1.0; letter-spacing: -0.3px; width: 100%; white-space: nowrap; overflow: visible; text-align: center; padding: 2px 0;">
                        ${display_ma_nx}
                    </div>
                </div>

                <!-- 4. MỤC ĐÍCH (chữ to rõ, tối đa 4 dòng dài quá ...) + QR CODE -->
                <div class="sl-row-mucdich-wrap">
                    <div class="sl-col-mucdich">
                        <div style="font-size: 11px; font-weight: bold; text-transform: uppercase; color: #444; margin-bottom: 3px;">Mục đích:</div>
                        <div style="font-size: 13.5px; font-weight: 700; color: #000; line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; text-overflow: ellipsis; word-break: break-word;">
                            ${muc_dich || '—'}
                        </div>
                    </div>
                    <div class="sl-col-qr">
                        ${qrDataUrl ? `<img src="${qrDataUrl}" style="max-width: 105px; max-height: 105px; aspect-ratio: 1/1; object-fit: contain;" alt="QR Mã NX" />` : ''}
                    </div>
                </div>

                <!-- 5. FOOTER: SỐ KIỆN & THỜI GIAN (To rõ & không bị che) -->
                <div class="sl-row-footer">
                    <div style="font-size: 17px; font-weight: 900; color: #000; letter-spacing: -0.2px;">Số kiện: ${i}/${totalKien}</div>
                    <div style="font-size: 13.5px; font-weight: 800; color: #000;">Ngày in: ${new Date().toLocaleDateString('vi-VN')}</div>
                </div>
            </div>
        `;
    }
    return labelsHTML;
}

// Sinh mã HTML cho 1 phiếu vận chuyển đơn hàng (Chuẩn theo bản vẽ & dữ liệu app chính)
function generateOrderShippingHtml(dh) {
    if (!dh) return '';
    const nganh = (dh.nganh || '').trim();
    const yeu_cau = (dh.yeu_cau || '').trim();
    const rawGhiChu = (dh.ghi_chu || '').trim();
    const muc_dich = (dh.muc_dich || '').trim();
    const chu_thich = (dh.chu_thich || '').trim();
    let ma_nx = (dh.ma_nx || dh.ma_kho || '').trim();

    // Phân tách ghi chú theo đường kẻ hoặc số lượng kiện
    const addressParts = rawGhiChu.split(/_{5,}/).map(p => p.trim()).filter(p => p.length > 0);
    if (addressParts.length === 0 && rawGhiChu) addressParts.push(rawGhiChu);
    if (addressParts.length === 0) addressParts.push('');

    let labelsHTML = '';
    addressParts.forEach(part => {
        const slRegex = /Số Lượng\s*:\s*([\d\s\u2026\.]+)\s*Kiện/i;
        const slMatch = part.match(slRegex);

        let totalKien = 1;
        let diaChi = part;

        if (slMatch) {
            const matchedNum = parseInt(slMatch[1].trim(), 10);
            if (!isNaN(matchedNum)) totalKien = matchedNum;
            diaChi = part.replace(slMatch[0], '').trim();
            diaChi = diaChi.replace(/^[\s\-\n\r:]+|[\s\-\n\r:]+$/g, '');
        }
        if (!diaChi) diaChi = rawGhiChu || '—';

        labelsHTML += generateSingleShippingLabelHtml({
            ma_nx,
            nganh,
            yeu_cau,
            muc_dich,
            chu_thich,
            guiText: diaChi,
            slText: totalKien + ' Kiện'
        });
    });

    return labelsHTML;
}

// Render Phiếu Vận Chuyển lên Canvas đơn sắc chuẩn đồ họa nét 100% theo bản vẽ tay
function renderShippingLabelToCanvas(block, kienIndex = 1, totalKien = 1, vcW = 74, vcH = 104) {
    const canvas = document.createElement('canvas');
    const w = Math.round(vcW * 8); // 74 * 8 = 592
    const h = Math.round(vcH * 8); // 104 * 8 = 832 (hoặc 72 * 8 = 576)
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    // Nền trắng tinh
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    // Chừa lề an toàn chống cắt chân tem (Safe bottom margin: ~3.5mm = 28 dots)
    const marginSide = 6;
    const marginTop = 6;
    const marginBottom = 28;
    const innerW = w - marginSide * 2;
    const totalInnerH = h - marginTop - marginBottom;

    // Khung viền ngoài bao quanh tem (đậm nét 3px)
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 3;
    ctx.strokeRect(marginSide, marginTop, innerW, totalInnerH);

    // Phân bổ chiều cao các hàng tự động theo chiều cao vcH người dùng nhập, khít 100% không để trống đáy
    // Tỉ lệ cơ sở trên chuẩn 104mm (totalInnerH ~ 798 dots):
    // 1. Ô logo to mập hơn, tràn sát viền (130 dots)
    // 2. Ô người gửi/nhận (145 dots)
    // 3. Ô mã NX to đậm trám cả ô (155 dots)
    // 5. Footer (65 dots - to rõ, cách xa đáy)
    // 4. Mục đích + QR (chiếm toàn bộ phần còn lại ~303 dots)
    const scale = totalInnerH / 798;
    const row1H = Math.round(126 * scale);
    const row2H = Math.round(188 * scale);
    const row3H = Math.round(150 * scale);
    const rowFooterH = Math.round(64 * scale);
    const row4H = totalInnerH - (row1H + row2H + row3H + rowFooterH);

    // Đếm số dòng khi wrap để tự chọn cỡ chữ to rõ nhất mà vẫn vừa khít ô Người gửi / Người nhận
    const countWrappedLines = (text, maxWidth) => {
        if (!text) return 0;
        const paras = String(text).split(/\r?\n/);
        let total = 0;
        for (let p = 0; p < paras.length; p++) {
            const rawPara = paras[p].trim();
            if (!rawPara) continue;
            const words = rawPara.split(/\s+/);
            let cur = '';
            for (let n = 0; n < words.length; n++) {
                const test = cur ? `${cur} ${words[n]}` : words[n];
                if (ctx.measureText(test).width > maxWidth && cur) {
                    total++;
                    cur = words[n];
                } else {
                    cur = test;
                }
            }
            if (cur) total++;
        }
        return total;
    };

    let currentY = marginTop;

    // -------------------------------------------------------------
    // 1. LOGO (To, mập và cao hơn, tràn sát viền ô chứa)
    // -------------------------------------------------------------
    const logoRowBottom = currentY + row1H;
    const targetLogoW = innerW - 4;
    const targetLogoH = row1H - 4;
    const logoX = marginSide + 2;
    const logoY = currentY + 2;
    drawLogoOnCanvas(ctx, logoX, logoY, targetLogoW, targetLogoH);

    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(marginSide, logoRowBottom);
    ctx.lineTo(marginSide + innerW, logoRowBottom);
    ctx.stroke();

    currentY = logoRowBottom;

    // -------------------------------------------------------------
    // 2. KHỐI: Người gửi (1 phần) | Người nhận (2 phần) — Cỡ chữ to gấp đôi, cực rõ
    // -------------------------------------------------------------
    const row2Bottom = currentY + row2H;
    const colSenderW = Math.round(innerW / 3);
    const colReceiverW = innerW - colSenderW;
    const divX = marginSide + colSenderW;

    // Vạch ngăn giữa 2 cột (1/3 và 2/3)
    ctx.beginPath();
    ctx.moveTo(divX, currentY);
    ctx.lineTo(divX, row2Bottom);
    ctx.stroke();

    const labelFontPx = Math.max(15, Math.round(19 * scale));
    const labelY = currentY + labelFontPx + 6;
    const contentTopY = labelY + Math.round(10 * scale);
    const availH = Math.max(40, row2Bottom - contentTopY - 6);

    // Cột Người gửi (1 phần - hỗ trợ cả đơn hàng lẫn In nhanh customSender)
    ctx.fillStyle = '#000000';
    ctx.textAlign = 'left';
    ctx.font = `bold ${labelFontPx}px Arial, sans-serif`;
    ctx.fillText('Người gửi:', marginSide + 8, labelY);

    if (block.customSender) {
        const senderText = String(block.customSender).trim();
        let sFont = Math.round(28 * scale);
        while (sFont > 16) {
            ctx.font = `900 ${sFont}px Arial, sans-serif`;
            const lh = Math.round(sFont * 1.2);
            const linesNeeded = countWrappedLines(senderText, colSenderW - 14);
            if (linesNeeded * lh <= availH) break;
            sFont -= 2;
        }
        ctx.font = `900 ${sFont}px Arial, sans-serif`;
        const sLh = Math.round(sFont * 1.2);
        const sMaxLines = Math.max(1, Math.floor(availH / sLh));
        wrapCanvasText(ctx, senderText, marginSide + 8, contentTopY + sFont * 0.72, colSenderW - 14, sLh, sMaxLines);
    } else {
        const senderHeader = 'WHB4' + (block.nganh ? ' - ' + block.nganh : '');
        let shFont = Math.round(27 * scale);
        while (shFont > 16) {
            ctx.font = `900 ${shFont}px Arial, sans-serif`;
            if (ctx.measureText(senderHeader).width <= colSenderW - 14) break;
            shFont -= 1;
        }
        ctx.font = `900 ${shFont}px Arial, sans-serif`;
        const shBaselineY = contentTopY + shFont * 0.78;
        ctx.fillText(senderHeader, marginSide + 8, shBaselineY);
        if (block.yeu_cau) {
            const ycTopY = shBaselineY + Math.round(10 * scale);
            const ycAvailH = Math.max(24, row2Bottom - ycTopY - 6);
            let ycFont = Math.round(22 * scale);
            while (ycFont > 14) {
                ctx.font = `bold ${ycFont}px Arial, sans-serif`;
                const lh = Math.round(ycFont * 1.2);
                if (countWrappedLines(block.yeu_cau, colSenderW - 14) * lh <= ycAvailH) break;
                ycFont -= 2;
            }
            ctx.font = `bold ${ycFont}px Arial, sans-serif`;
            const ycLh = Math.round(ycFont * 1.2);
            const ycMaxLines = Math.max(1, Math.floor(ycAvailH / ycLh));
            wrapCanvasText(ctx, block.yeu_cau, marginSide + 8, ycTopY + ycFont * 0.72, colSenderW - 14, ycLh, ycMaxLines);
        }
    }

    // Cột Người nhận (2 phần - to gấp đôi 28px, tự co gọn nếu nhiều dòng để không tràn khung)
    ctx.font = `bold ${labelFontPx}px Arial, sans-serif`;
    ctx.fillText('Người nhận:', divX + 10, labelY);
    const cleanGuiText = (block.guiText || '—').replace(/^(Gửi\s*:\s*)+/i, '').trim() || '—';
    let rFont = Math.round(28 * scale);
    while (rFont > 16) {
        ctx.font = `bold ${rFont}px Arial, sans-serif`;
        const lh = Math.round(rFont * 1.2);
        const linesNeeded = countWrappedLines(cleanGuiText, colReceiverW - 18);
        if (linesNeeded * lh <= availH) break;
        rFont -= 2;
    }
    ctx.font = `bold ${rFont}px Arial, sans-serif`;
    const rLh = Math.round(rFont * 1.2);
    const rMaxLines = Math.max(1, Math.floor(availH / rLh));
    wrapCanvasText(ctx, cleanGuiText, divX + 10, contentTopY + rFont * 0.72, colReceiverW - 18, rLh, rMaxLines);

    // Vạch dưới Khối 2
    ctx.beginPath();
    ctx.moveTo(marginSide, row2Bottom);
    ctx.lineTo(marginSide + innerW, row2Bottom);
    ctx.stroke();

    currentY = row2Bottom;

    // -------------------------------------------------------------
    // 3. MÃ NX (Trám cả ô, cực to và nét)
    // -------------------------------------------------------------
    const row3Bottom = currentY + row3H;
    const midX = marginSide + Math.round(innerW / 2);

    const maNx = (block.ma_nx || block.ma_don || block.ma_kho || '').trim();
    ctx.textAlign = 'center';
    ctx.font = 'bold 11.5px Arial, sans-serif';
    ctx.fillText(maNx ? 'MÃ XUẤT KHO' : 'PHIẾU VẬN CHUYỂN', midX, currentY + 16);

    let displayMaNx = maNx || 'WHB4';
    let nxFontSize = Math.min(68, Math.max(24, Math.floor(row3H * 0.58)));
    ctx.font = '900 ' + nxFontSize + 'px Arial, sans-serif';
    while (ctx.measureText(displayMaNx).width > innerW - 20 && nxFontSize > 18) {
        nxFontSize -= 2;
        ctx.font = '900 ' + nxFontSize + 'px Arial, sans-serif';
    }
    const textY = currentY + 22 + Math.round((row3H - 26) / 2) + Math.round(nxFontSize * 0.35);
    ctx.fillText(displayMaNx, midX, textY);

    // Vạch dưới Mã NX
    ctx.beginPath();
    ctx.moveTo(marginSide, row3Bottom);
    ctx.lineTo(marginSide + innerW, row3Bottom);
    ctx.stroke();

    currentY = row3Bottom;

    // -------------------------------------------------------------
    // 4. MỤC ĐÍCH (2/3 chiều ngang) + MÃ QR CỦA MÃ NX (1/3 chiều ngang)
    // -------------------------------------------------------------
    const row4Bottom = currentY + row4H;
    const colMdW = Math.round(innerW * 2 / 3);
    const colQrW = innerW - colMdW;
    const divMdX = marginSide + colMdW;

    // Vạch ngăn giữa Mục đích (2/3) và QR (1/3)
    ctx.beginPath();
    ctx.moveTo(divMdX, currentY);
    ctx.lineTo(divMdX, row4Bottom);
    ctx.stroke();

    // 4a. Cột Mục đích (trái, 2/3 - chữ to rõ, nhiều dòng)
    ctx.textAlign = 'left';
    ctx.font = 'bold 12.5px Arial, sans-serif';
    ctx.fillText('Mục đích:', marginSide + 10, currentY + 22);
    ctx.font = 'bold 14.5px Arial, sans-serif';
    wrapCanvasText(ctx, block.muc_dich || '—', marginSide + 10, currentY + 46, colMdW - 20, 21, 5);

    // 4b. Cột QR Code (phải, 1/3 - chứa mã NX hoặc người gửi)
    const qrSize = Math.max(70, Math.min(colQrW - 16, row4H - 16));
    const qrX = divMdX + Math.round((colQrW - qrSize) / 2);
    const qrY = currentY + Math.round((row4H - qrSize) / 2);
    drawQrCodeOnCanvas(ctx, maNx || block.customSender || 'WHB4', qrX, qrY, qrSize);

    // Vạch dưới Mục đích + QR
    ctx.beginPath();
    ctx.moveTo(marginSide, row4Bottom);
    ctx.lineTo(marginSide + innerW, row4Bottom);
    ctx.stroke();

    currentY = row4Bottom;

    // -------------------------------------------------------------
    // 5. FOOTER: Số kiện & Ngày in (To rõ & không bị che)
    // -------------------------------------------------------------
    const footerY = currentY + Math.round(rowFooterH * 0.62);
    ctx.textAlign = 'left';
    ctx.font = '900 20px Arial, sans-serif';
    ctx.fillText('Số kiện: ' + kienIndex + '/' + totalKien, marginSide + 14, footerY);

    ctx.textAlign = 'right';
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.fillText('Ngày in: ' + new Date().toLocaleDateString('vi-VN'), marginSide + innerW - 14, footerY);

    return canvas;
}

// Sinh mảng lệnh TSPL trực tiếp cho 1 phiếu vận chuyển khổ lớn (74x104 hoặc 74x72 mm)
function generateShippingTsplParts(block, kienIndex = 1, totalKien = 1) {
    const vcW = Number(state.settings.vcWidth) || 74;
    const vcH = Number(state.settings.vcHeight) || 104;
    const canvas = renderShippingLabelToCanvas(block, kienIndex, totalKien, vcW, vcH);
    const bmp = canvasToTsplBitmap(canvas);

    const leftMm = Number(state.settings.vcMarginLeft) || 0;
    const rightMm = Number(state.settings.vcMarginRight) || 0;
    const topMm = Number(state.settings.vcMarginTop) || 0;
    const bottomMm = Number(state.settings.vcMarginBottom) || 0;

    let posX = Math.max(0, Math.round((leftMm - rightMm) * 8));
    let posY = Math.max(0, Math.round((topMm - bottomMm) * 8));

    const parts = [];
    parts.push(`SIZE ${vcW} mm,${vcH} mm\r\n`);
    parts.push(`GAP 3 mm,0 mm\r\n`);
    parts.push(`DIRECTION 0\r\n`);
    parts.push(`SET TEAR ON\r\n`);
    parts.push(`DENSITY 8\r\n`);
    parts.push(`REFERENCE 0,0\r\n`);
    parts.push(`CLS\r\n`);
    parts.push(`BITMAP ${posX},${posY},${bmp.widthBytes},${bmp.height},0,`);
    parts.push({ rawBytes: bmp.bytes });
    parts.push(`\r\nPRINT 1,1\r\n`);

    return parts;
}

// In phiếu vận chuyển cho 1 đơn lẻ (Có chế độ xem trước, chịu ảnh hưởng bởi bật/tắt xem trước)
function printOrderShippingLabel(dh) {
    if (!dh) return;
    state.currentShippingDh = dh;

    // Nếu tắt xem trước Phiếu VC (state.settings.showPreviewVc === false) -> In trực tiếp luôn
    if (state.settings.showPreviewVc === false) {
        executeDirectPrintShipping(dh);
        return;
    }

    // Nếu bật xem trước (mặc định) -> Mở modal xem trước
    openShippingPreviewModal(dh);
}

// In trực tiếp không qua modal xem trước (hoặc khi bấm xác nhận In trong modal)
function executeDirectPrintShipping(dh) {
    if (!dh) return;
    const ip = state.settings.ip || localStorage.getItem('printer_ip');
    const port = state.settings.port || 9100;

    showToast(`Đang gửi in phiếu VC ${dh.ma_nx || dh.ma_kho || ''}...`);

    // 1. NẾU CÓ MÁY IN TRỰC TIẾP (APP ANDROID): BẮN LỆNH TSPL SOCKET CHẠY NGẦM
    if (ip && hasNativeDirectPrinter()) {
        const rawGhiChu = (dh.ghi_chu || '').trim();
        const addressParts = rawGhiChu.split(/_{5,}/).map(p => p.trim()).filter(p => p.length > 0);
        if (addressParts.length === 0 && rawGhiChu) addressParts.push(rawGhiChu);
        if (addressParts.length === 0) addressParts.push('');

        let allParts = [];
        addressParts.forEach(part => {
            const slRegex = /Số Lượng\s*:\s*([\d\s\u2026\.]+)\s*Kiện/i;
            const slMatch = part.match(slRegex);
            let totalKien = 1;
            let diaChi = part;
            if (slMatch) {
                const matchedNum = parseInt(slMatch[1].trim(), 10);
                if (!isNaN(matchedNum)) totalKien = matchedNum;
                diaChi = part.replace(slMatch[0], '').trim().replace(/^[\s\-\n\r:]+|[\s\-\n\r:]+$/g, '');
            }
            if (!diaChi) diaChi = rawGhiChu || '—';

            const block = {
                ma_nx: (dh.ma_nx || dh.ma_kho || '').trim(),
                nganh: (dh.nganh || '').trim(),
                yeu_cau: (dh.yeu_cau || '').trim(),
                muc_dich: (dh.muc_dich || '').trim(),
                chu_thich: (dh.chu_thich || '').trim(),
                guiText: diaChi
            };

            for (let i = 1; i <= totalKien; i++) {
                allParts = allParts.concat(generateShippingTsplParts(block, i, totalKien));
            }
        });

        const tsplPayload = assembleTsplPayload(allParts);
        sendToPrinterAsync(ip, port, tsplPayload)
            .then(() => {
                state.settings.connected = true;
                localStorage.setItem('printer_connected', 'true');
                updateHeaderStatus();
                playSuccessSoundAndVibrate();
                showToast("✓ Đã in phiếu vận chuyển");
            })
            .catch(e => {
                state.settings.connected = false;
                localStorage.setItem('printer_connected', 'false');
                updateHeaderStatus();
                console.error("Lỗi in TSPL Phiếu VC:", e);
                showToast(formatPrinterError(e, ip), true);
            });
        return;
    }

    // 2. FALLBACK IN TRÌNH DUYỆT (KHI CHẠY TRÊN WEB/SAFARI)
    const labelArea = document.getElementById('label-area');
    if (!labelArea) return;

    const allLabelsHTML = generateOrderShippingHtml(dh);
    setPrintPageSize(`${state.settings.vcWidth || 74}mm`, `${state.settings.vcHeight || 104}mm`);
    applyPrinterMargins();

    labelArea.innerHTML = allLabelsHTML;
    document.body.classList.add('printing-labels', 'printing-shipping');
    setTimeout(() => {
        window.print();
        document.body.classList.remove('printing-labels', 'printing-shipping');
        labelArea.innerHTML = '';
        playSuccessSoundAndVibrate();
        showToast("Đã gửi lệnh in phiếu vận chuyển!");
    }, 200);
}

// In phiếu vận chuyển hàng loạt cho các đơn đã chọn (Có chế độ xem trước)
function printBatchOrdersShippingLabels() {
    const selectedIds = Array.from(state.selectedOrderIds || []);
    if (selectedIds.length === 0) {
        showToast("Vui lòng chọn ít nhất một đơn hàng!", true);
        return;
    }

    const selectedOrders = state.donHangList.filter(dh => selectedIds.includes(dh.ma_kho));
    if (selectedOrders.length === 0) return;

    state.currentShippingDh = selectedOrders;

    if (state.settings.showPreviewVc === false) {
        executeDirectPrintBatchShipping(selectedOrders);
        return;
    }

    openShippingBatchPreviewModal(selectedOrders);
}

function executeDirectPrintBatchShipping(selectedOrders) {
    if (!selectedOrders || selectedOrders.length === 0) return;
    const ip = state.settings.ip || localStorage.getItem('printer_ip');
    const port = state.settings.port || 9100;

    showToast(`Đang gửi in phiếu VC (${selectedOrders.length} đơn)...`);

    // 1. IN TRỰC TIẾP QUA TSPL SOCKET (CHẠY NGẦM KHÔNG ĐƠ UI)
    if (ip && hasNativeDirectPrinter()) {
        let allParts = [];
        selectedOrders.forEach(dh => {
            const rawGhiChu = (dh.ghi_chu || '').trim();
            const addressParts = rawGhiChu.split(/_{5,}/).map(p => p.trim()).filter(p => p.length > 0);
            if (addressParts.length === 0 && rawGhiChu) addressParts.push(rawGhiChu);
            if (addressParts.length === 0) addressParts.push('');

            addressParts.forEach(part => {
                const slRegex = /Số Lượng\s*:\s*([\d\s\u2026\.]+)\s*Kiện/i;
                const slMatch = part.match(slRegex);
                let totalKien = 1;
                let diaChi = part;
                if (slMatch) {
                    const matchedNum = parseInt(slMatch[1].trim(), 10);
                    if (!isNaN(matchedNum)) totalKien = matchedNum;
                    diaChi = part.replace(slMatch[0], '').trim().replace(/^[\s\-\n\r:]+|[\s\-\n\r:]+$/g, '');
                }
                if (!diaChi) diaChi = rawGhiChu || '—';

                const block = {
                    ma_nx: (dh.ma_nx || dh.ma_kho || '').trim(),
                    nganh: (dh.nganh || '').trim(),
                    yeu_cau: (dh.yeu_cau || '').trim(),
                    muc_dich: (dh.muc_dich || '').trim(),
                    chu_thich: (dh.chu_thich || '').trim(),
                    guiText: diaChi
                };

                for (let i = 1; i <= totalKien; i++) {
                    allParts = allParts.concat(generateShippingTsplParts(block, i, totalKien));
                }
            });
        });

        const tsplPayload = assembleTsplPayload(allParts);
        sendToPrinterAsync(ip, port, tsplPayload)
            .then(() => {
                state.settings.connected = true;
                localStorage.setItem('printer_connected', 'true');
                updateHeaderStatus();
                playSuccessSoundAndVibrate();
                showToast(`✓ Đã in phiếu VC (${selectedOrders.length} đơn)`);
            })
            .catch(e => {
                state.settings.connected = false;
                localStorage.setItem('printer_connected', 'false');
                updateHeaderStatus();
                console.error("Lỗi in batch TSPL Phiếu VC:", e);
                showToast(formatPrinterError(e, ip), true);
            });
        return;
    }

    // 2. FALLBACK IN TRÌNH DUYỆT
    const labelArea = document.getElementById('label-area');
    if (!labelArea) return;

    let combinedHtml = '';
    selectedOrders.forEach(dh => {
        combinedHtml += generateOrderShippingHtml(dh);
    });

    setPrintPageSize(`${state.settings.vcWidth || 74}mm`, `${state.settings.vcHeight || 104}mm`);
    applyPrinterMargins();

    labelArea.innerHTML = combinedHtml;
    document.body.classList.add('printing-labels', 'printing-shipping');
    setTimeout(() => {
        window.print();
        document.body.classList.remove('printing-labels', 'printing-shipping');
        labelArea.innerHTML = '';
        playSuccessSoundAndVibrate();
        showToast(`Đã mở lệnh in phiếu vận chuyển ${selectedOrders.length} đơn!`);
    }, 200);
}

// Xây dựng danh sách từng phiếu vận chuyển riêng lẻ (mỗi kiện 1 phiếu) để chọn / bỏ chọn trong xem trước
function buildShippingEntriesFromOrders(ordersList) {
    const entries = [];
    (ordersList || []).forEach(dh => {
        if (!dh) return;
        const rawGhiChu = (dh.ghi_chu || '').trim();
        const addressParts = rawGhiChu.split(/_{5,}/).map(p => p.trim()).filter(p => p.length > 0);
        if (addressParts.length === 0 && rawGhiChu) addressParts.push(rawGhiChu);
        if (addressParts.length === 0) addressParts.push('');

        addressParts.forEach((part, partIdx) => {
            const slRegex = /Số Lượng\s*:\s*([\d\s\u2026\.]+)\s*Kiện/i;
            const slMatch = part.match(slRegex);
            let totalKien = 1;
            let diaChi = part;
            if (slMatch) {
                const matchedNum = parseInt(slMatch[1].trim(), 10);
                if (!isNaN(matchedNum) && matchedNum > 0) totalKien = matchedNum;
                diaChi = part.replace(slMatch[0], '').trim().replace(/^[\s\-\n\r:]+|[\s\-\n\r:]+$/g, '');
            }
            if (!diaChi) diaChi = rawGhiChu || '—';

            const block = {
                ma_nx: (dh.ma_nx || dh.ma_kho || '').trim(),
                nganh: (dh.nganh || '').trim(),
                yeu_cau: (dh.yeu_cau || '').trim(),
                muc_dich: (dh.muc_dich || '').trim(),
                chu_thich: (dh.chu_thich || '').trim(),
                guiText: diaChi
            };

            for (let i = 1; i <= totalKien; i++) {
                entries.push({
                    dh,
                    block,
                    kienIndex: i,
                    totalKien,
                    partIdx,
                    maNx: block.ma_nx,
                    selected: true
                });
            }
        });
    });
    return entries;
}

// Sinh HTML cho đúng 1 phiếu VC cụ thể (kienIndex / totalKien)
function generateExactSingleShippingHtml(block, kienIndex = 1, totalKien = 1) {
    const logoUrl = 'https://images.seeklogo.com/logo-png/50/1/johnson-johnson-logo-png_seeklogo-500414.png';
    const ma_nx = (block.ma_nx || '').trim();
    const display_ma_nx = ma_nx || '—';
    const nganh = (block.nganh || '').trim();
    const yeu_cau = (block.yeu_cau || '').trim();
    const muc_dich = (block.muc_dich || '').trim();

    let ma_nx_len = ma_nx.length;
    let dynamicFontSize = 28;
    if (ma_nx_len <= 10) dynamicFontSize = 34;
    else if (ma_nx_len <= 15) dynamicFontSize = 29;
    else if (ma_nx_len <= 18) dynamicFontSize = 24;
    else dynamicFontSize = Math.max(16, Math.floor(400 / ma_nx_len));

    let diaChi = (block.guiText || '').trim().replace(/^(Gửi\s*:\s*)+/i, '').trim() || '—';
    const qrDataUrl = getQrCodeDataUrl(ma_nx || 'NX', 140);

    return `
        <div class="shipping-label">
            <div class="sl-header">
                <img src="${logoUrl}" style="height: 100%; width: 100%; object-fit: fill;" alt="Johnson & Johnson">
            </div>
            <div class="sl-row-parties">
                <div class="sl-col-sender">
                    <div style="font-size: 10px; font-weight: bold; text-transform: uppercase; color: #444; margin-bottom: 2px;">Người gửi:</div>
                    ${block.customSender
                        ? `<div style="font-size: 13.5px; font-weight: 900; color: #000; line-height: 1.25; white-space: pre-line;">${escapeHtmlAttr(block.customSender)}</div>`
                        : `<div style="font-size: 14px; font-weight: 900; color: #000; line-height: 1.2;">WHB4${nganh ? ` - ${nganh}` : ''}</div>
                           ${yeu_cau ? `<div style="font-size: 13px; font-weight: 700; color: #111; margin-top: 3px; line-height: 1.25;">${yeu_cau}</div>` : ''}`
                    }
                </div>
                <div class="sl-col-receiver">
                    <div style="font-size: 10px; font-weight: bold; text-transform: uppercase; color: #444; margin-bottom: 2px;">Người nhận:</div>
                    <div style="font-size: 13px; font-weight: 700; color: #000; line-height: 1.3; white-space: pre-line; display: -webkit-box; -webkit-line-clamp: 5; -webkit-box-orient: vertical; overflow: hidden; text-overflow: ellipsis; word-break: break-word;">${diaChi}</div>
                </div>
            </div>
            <div class="sl-row-manx">
                <div style="font-size: 10px; font-weight: bold; text-transform: uppercase; color: #555; margin-bottom: 2px; letter-spacing: 0.5px;">${ma_nx ? 'MÃ XUẤT KHO' : 'PHIẾU VẬN CHUYỂN'}</div>
                <div style="font-size: ${dynamicFontSize}px; font-weight: 900; text-transform: uppercase; color: #000; line-height: 1.0; letter-spacing: -0.3px; width: 100%; white-space: nowrap; overflow: visible; text-align: center; padding: 2px 0;">
                    ${display_ma_nx || 'WHB4'}
                </div>
            </div>
            <div class="sl-row-mucdich-wrap">
                <div class="sl-col-mucdich">
                    <div style="font-size: 11px; font-weight: bold; text-transform: uppercase; color: #444; margin-bottom: 3px;">Mục đích:</div>
                    <div style="font-size: 13.5px; font-weight: 700; color: #000; line-height: 1.35; white-space: pre-line; display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; text-overflow: ellipsis; word-break: break-word;">
                        ${muc_dich || '—'}
                    </div>
                </div>
                <div class="sl-col-qr">
                    ${qrDataUrl ? `<img src="${qrDataUrl}" style="max-width: 105px; max-height: 105px; aspect-ratio: 1/1; object-fit: contain;" alt="QR Mã NX" />` : ''}
                </div>
            </div>
            <div class="sl-row-footer">
                <div style="font-size: 17px; font-weight: 900; color: #000; letter-spacing: -0.2px;">Số kiện: ${kienIndex}/${totalKien}</div>
                <div style="font-size: 13.5px; font-weight: 800; color: #000;">Ngày in: ${new Date().toLocaleDateString('vi-VN')}</div>
            </div>
        </div>
    `;
}

// In chính xác các phiếu VC đã được tích chọn trong modal xem trước
function executeDirectPrintShippingEntries(entries) {
    const selected = (entries || []).filter(e => e.selected);
    if (selected.length === 0) {
        showToast("Chưa chọn phiếu nào", true);
        return;
    }

    const ip = state.settings.ip || localStorage.getItem('printer_ip');
    const port = state.settings.port || 9100;

    showToast(`Đang gửi in ${selected.length} phiếu VC...`);

    if (ip && hasNativeDirectPrinter()) {
        const shipModal = document.getElementById('modal-shipping-preview');
        if (shipModal) shipModal.classList.add('hidden');
        let allParts = [];
        selected.forEach(entry => {
            allParts = allParts.concat(generateShippingTsplParts(entry.block, entry.kienIndex, entry.totalKien));
        });
        const allTspl = assembleTsplPayload(allParts);

        sendToPrinterAsync(ip, port, allTspl)
            .then(() => {
                state.settings.connected = true;
                localStorage.setItem('printer_connected', 'true');
                updateHeaderStatus();
                playSuccessSoundAndVibrate();
                showToast(`✓ Đã in ${selected.length} phiếu VC`);
            })
            .catch(err => {
                state.settings.connected = false;
                localStorage.setItem('printer_connected', 'false');
                updateHeaderStatus();
                console.error("Lỗi in phiếu VC đã chọn:", err);
                showToast(formatPrinterError(err, ip), true);
            });
        return;
    }

    // Fallback in Trình duyệt
    const labelArea = document.getElementById('label-area');
    if (!labelArea) return;
    setPrintPageSize(`${state.settings.vcWidth || 74}mm`, `${state.settings.vcHeight || 104}mm`);
    applyPrinterMargins();

    labelArea.innerHTML = selected.map(e => generateExactSingleShippingHtml(e.block, e.kienIndex, e.totalKien)).join('');
    document.body.classList.add('printing-shipping');
    setTimeout(() => {
        window.print();
        document.body.classList.remove('printing-shipping');
        labelArea.innerHTML = '';
        playSuccessSoundAndVibrate();
        showToast(`Đã gửi in ${selected.length} phiếu VC`);
    }, 200);
}

// Cập nhật trạng thái chọn trong modal xem trước phiếu VC
function updateShippingPreviewSelectionUI() {
    const items = state.shippingPreviewItems || [];
    const total = items.length;
    const selectedCount = items.filter(i => i.selected).length;

    const summaryEl = document.getElementById('shipping-selected-summary');
    if (summaryEl) summaryEl.textContent = `${selectedCount}/${total}`;

    const selectAllChk = document.getElementById('chk-shipping-select-all');
    if (selectAllChk) {
        selectAllChk.checked = total > 0 && selectedCount === total;
        selectAllChk.indeterminate = selectedCount > 0 && selectedCount < total;
    }

    const printBtn = document.getElementById('btn-execute-print-shipping');
    const printBtnText = document.getElementById('btn-execute-print-shipping-text');
    const copyBtn = document.getElementById('btn-copy-shipping-preview');
    if (printBtn) {
        printBtn.disabled = selectedCount === 0;
        printBtn.title = selectedCount > 0 ? `In ${selectedCount}/${total} phiếu VC` : 'In phiếu vận chuyển';
    }
    if (copyBtn) copyBtn.disabled = selectedCount === 0;
    if (printBtnText) {
        printBtnText.textContent = String(selectedCount);
        printBtnText.classList.toggle('hidden', selectedCount === 0);
    }
}

function buildShippingPreviewCopyText() {
    const selected = (state.shippingPreviewItems || []).filter(i => i.selected);
    if (selected.length === 0) return '';
    const seen = new Map();
    selected.forEach(entry => {
        const key = `${entry.dh?.ma_kho || entry.maNx || ''}::${entry.partIdx ?? 0}`;
        if (!seen.has(key)) {
            seen.set(key, { block: entry.block, count: 0 });
        }
        seen.get(key).count += 1;
    });
    const blocks = [];
    seen.forEach(({ block, count }) => {
        blocks.push({
            ma_nx: block?.ma_nx || '',
            nganh: block?.nganh || '',
            yeu_cau: block?.yeu_cau || '',
            customSender: block?.customSender || '',
            guiText: block?.guiText || '',
            slText: `${count} Kiện`
        });
    });
    return formatShippingCopyMessages(blocks);
}

// Render danh sách phiếu VC có ô chọn/bỏ chọn vào modal xem trước
function renderShippingPreviewEntries(entries) {
    const previewContainer = document.getElementById('shipping-live-preview');
    if (!previewContainer) return;

    state.shippingPreviewItems = entries || [];
    previewContainer.innerHTML = '';

    const vcW = Number(state.settings.vcWidth) || 74;
    const vcH = Number(state.settings.vcHeight) || 104;

    state.shippingPreviewItems.forEach((entry, idx) => {
        const canvas = renderShippingLabelToCanvas(entry.block, entry.kienIndex, entry.totalKien, vcW, vcH);
        const dataUrl = canvas.toDataURL('image/png');

        const card = document.createElement('div');
        card.className = `w-full max-w-[340px] bg-white border rounded-[2px] overflow-hidden shadow-sm transition-opacity ${entry.selected ? 'border-[#0a6ed1]' : 'border-[#b5bec7] opacity-50'}`;

        card.innerHTML = `
            <label class="px-2.5 py-1.5 bg-[#eff2f5] border-b border-[#c1c8d0] flex items-center justify-between gap-2 cursor-pointer select-none">
                <div class="flex items-center gap-2 min-w-0">
                    <input type="checkbox" class="chk-shipping-preview-item w-4 h-4 accent-[#0a6ed1] cursor-pointer" data-idx="${idx}" ${entry.selected ? 'checked' : ''}>
                    <span class="font-mono text-xs font-bold text-[#0854a0] truncate">${entry.maNx || '—'}</span>
                </div>
                <span class="font-mono text-[11px] font-bold text-[#1d2d3e] shrink-0">Kiện ${entry.kienIndex}/${entry.totalKien}</span>
            </label>
            <div class="p-1.5 bg-white cursor-pointer shipping-preview-img-wrap">
                <img src="${dataUrl}" alt="Phiếu VC ${entry.kienIndex}/${entry.totalKien}" class="w-full block border border-[#c1c8d0] ${entry.selected ? '' : 'grayscale'}">
            </div>
        `;

        const chk = card.querySelector('.chk-shipping-preview-item');
        const imgWrap = card.querySelector('.shipping-preview-img-wrap');
        const imgEl = card.querySelector('img');

        const syncCardVisual = () => {
            card.className = `w-full max-w-[340px] bg-white border rounded-[2px] overflow-hidden shadow-sm transition-opacity ${entry.selected ? 'border-[#0a6ed1]' : 'border-[#b5bec7] opacity-50'}`;
            if (imgEl) imgEl.className = `w-full block border border-[#c1c8d0] ${entry.selected ? '' : 'grayscale'}`;
            updateShippingPreviewSelectionUI();
        };

        if (chk) {
            chk.addEventListener('change', (e) => {
                entry.selected = e.target.checked;
                syncCardVisual();
            });
        }
        if (imgWrap && chk) {
            imgWrap.addEventListener('click', () => {
                entry.selected = !entry.selected;
                chk.checked = entry.selected;
                syncCardVisual();
            });
        }

        previewContainer.appendChild(card);
    });

    updateShippingPreviewSelectionUI();
}

// Modal xem trước Phiếu Vận Chuyển
function openShippingPreviewModal(dh) {
    if (!dh) return;
    state.currentShippingDh = dh;

    const modal = document.getElementById('modal-shipping-preview');
    const titleEl = document.getElementById('shipping-preview-title');
    const subEl = document.getElementById('shipping-preview-sub');
    const previewContainer = document.getElementById('shipping-live-preview');
    if (!modal || !previewContainer) return;

    const maNx = dh.ma_nx || dh.ma_don || dh.ma_kho || '';
    if (titleEl) titleEl.textContent = `Phiếu VC: ${maNx}`;
    if (subEl) subEl.textContent = `${state.settings.vcWidth || 74}×${state.settings.vcHeight || 104}mm`;

    previewContainer.innerHTML = '<div class="text-xs text-[#354a5f] py-6 flex items-center justify-center gap-2"><div class="w-4 h-4 border-2 border-[#0a6ed1] border-t-transparent rounded-full animate-spin"></div> Đang tải...</div>';
    modal.classList.remove('hidden');

    setTimeout(() => {
        const entries = buildShippingEntriesFromOrders([dh]);
        renderShippingPreviewEntries(entries);
    }, 40);
}

function openShippingBatchPreviewModal(selectedOrders) {
    const modal = document.getElementById('modal-shipping-preview');
    const titleEl = document.getElementById('shipping-preview-title');
    const subEl = document.getElementById('shipping-preview-sub');
    const previewContainer = document.getElementById('shipping-live-preview');
    if (!modal || !previewContainer) return;

    if (titleEl) titleEl.textContent = `Phiếu VC (${selectedOrders.length} đơn)`;
    if (subEl) subEl.textContent = `${state.settings.vcWidth || 74}×${state.settings.vcHeight || 104}mm`;

    previewContainer.innerHTML = '<div class="text-xs text-[#354a5f] py-6 flex items-center justify-center gap-2"><div class="w-4 h-4 border-2 border-[#0a6ed1] border-t-transparent rounded-full animate-spin"></div> Đang tải...</div>';
    modal.classList.remove('hidden');

    setTimeout(() => {
        const entries = buildShippingEntriesFromOrders(selectedOrders);
        renderShippingPreviewEntries(entries);
    }, 40);
}

function initShippingPreviewModalEvents() {
    const modal = document.getElementById('modal-shipping-preview');
    const closeBtn = document.getElementById('btn-close-shipping-preview');
    const cancelBtn = document.getElementById('btn-cancel-shipping-preview');
    const copyBtn = document.getElementById('btn-copy-shipping-preview');
    const printBtn = document.getElementById('btn-execute-print-shipping');
    const selectAllChk = document.getElementById('chk-shipping-select-all');

    const closeModal = () => {
        if (modal) modal.classList.add('hidden');
        setTimeout(() => focusOrderScanInput(), 80);
    };

    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    if (cancelBtn) cancelBtn.addEventListener('click', closeModal);

    if (copyBtn) {
        copyBtn.addEventListener('click', async () => {
            const textToCopy = buildShippingPreviewCopyText();
            if (!textToCopy) {
                showToast('Chưa chọn phiếu nào để copy', true);
                return;
            }
            const copiedOk = await copyTextWithFallback(textToCopy);
            if (copiedOk) {
                playSuccessSoundAndVibrate();
                showToast('✓ Đã copy tin nhắn gửi hàng');
            } else {
                showToast('Lỗi sao chép', true);
            }
        });
    }

    if (selectAllChk) {
        selectAllChk.addEventListener('change', (e) => {
            const checked = e.target.checked;
            (state.shippingPreviewItems || []).forEach(item => {
                item.selected = checked;
            });
            document.querySelectorAll('.chk-shipping-preview-item').forEach((chk, idx) => {
                chk.checked = checked;
                const card = chk.closest('div.w-full');
                const img = card ? card.querySelector('img') : null;
                if (card) {
                    card.className = `w-full max-w-[340px] bg-white border rounded-[2px] overflow-hidden shadow-sm transition-opacity ${checked ? 'border-[#0a6ed1]' : 'border-[#b5bec7] opacity-50'}`;
                }
                if (img) {
                    img.className = `w-full block border border-[#c1c8d0] ${checked ? '' : 'grayscale'}`;
                }
            });
            updateShippingPreviewSelectionUI();
        });
    }

    if (printBtn) {
        printBtn.addEventListener('click', () => {
            const selected = (state.shippingPreviewItems || []).filter(i => i.selected);
            if (selected.length === 0) {
                showToast("Chưa chọn phiếu nào", true);
                return;
            }
            closeModal();
            executeDirectPrintShippingEntries(selected);
        });
    }
}

// Hàm bỏ dấu tiếng Việt chuẩn xác từ print-pkl.html
function removeVietnameseTones(str) {
    if (!str) return '';
    str = str.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    str = str.replace(/đ/g, "d").replace(/Đ/g, "D");
    return str;
}

// Chuỗi mã QR chuẩn viết liền không dấu cộng theo quy tắc Code + Lot + EXP của app chính
export function getCodeLotExp(item) {
    if (!item) return '';
    if (item.ma_vach && item.ma_vach.trim()) {
        return item.ma_vach.trim();
    }
    const ma_vt = (item.ma_vt || '').trim();
    const lot = (item.lot || '').trim();
    let date = (item.date || '').trim();
    date = date.replace(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/, '$1.$2.$3');
    return `${ma_vt}${lot}${date}`;
}

// Bộ sinh mã HTML Tem SP chuẩn 100% từ Canvas đồ họa (Xem trước Live Preview & in qua trình duyệt đồng nhất 1:1 với in nhiệt)
function generateLabelHTML(item, dh = null, isRelabel = false, customSl = null) {
    if (!item) return '';
    try {
        const spec = getEffectiveLabelSpec(item, dh);
        const canvas = renderLabelToCanvas(item, dh, isRelabel, customSl);
        const dataUrl = canvas.toDataURL('image/png');
        const wMm = spec.widthMm;
        const hMm = spec.heightMm;
        const isLarge = spec.templateType === 'large';
        const isCode = spec.templateType === 'code';
        const previewStyle = isLarge
            ? `width: ${wMm}mm; height: ${hMm}mm; max-width: 236px; max-height: 319px; aspect-ratio: ${wMm}/${hMm};`
            : (isCode
                ? `width: ${wMm}mm; height: ${hMm}mm; max-width: 240px; max-height: 180px; aspect-ratio: ${wMm}/${hMm};`
                : `width: ${wMm}mm; height: ${hMm}mm; max-width: 290px; max-height: 290px; aspect-ratio: ${wMm}/${hMm};`);
        const modCls = isLarge ? ' label-item--large' : (isCode ? ' label-item--code' : '');
        return `
            <div class="label-item${modCls}" style="${previewStyle} padding: 0; background: #ffffff; display: flex; align-items: center; justify-content: center; border: 1px solid #000; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); margin: 0 auto; box-sizing: border-box;">
                <img src="${dataUrl}" alt="Tem in" style="width: 100%; height: 100%; object-fit: contain; display: block;" />
            </div>
        `;
    } catch (e) {
        console.error("Lỗi tạo preview từ canvas:", e);
        return `<div class="label-item p-4 text-xs text-red-500">Lỗi tạo xem trước: ${e.message}</div>`;
    }
}

// Logo Johnson & Johnson dạng TSPL 1-bit Monochrome Bitmap (160x30 dots, 20 bytes/hàng)
const LOGO_BITMAP_BASE64 = '/v/////////////3///////////4f/8f/////////8P/+P////////J//w//////////l//wf///////5v/+T/////////83//J////////M//5P/////////mf/4n///////8z//E/////////8Z//if///////jP/8X/////////zn/+L///////+c//wf/////////Mf/4P///////5j//B/////////4x//h////////GP08O+effk88//jH6eGfPP/y+ecY8Bxxww54Bhh/+MeA4w4488AwwxjiCGHDDiCAGH/YxxDDDhhzBADDmMMAQYIMCMEQf5jEGAIMEGBEGIOcA8xRIowY8xR4DMAeYokEQM+Yo4wjzBEgiRjzBHAMYx5giwxYx5gjzGPMMGGCGPMMUYBjHmGDDBDHmGLkcYww4YYYZwwYACMM44ccMMM4YOBwHHDjhhwHHD/PA4Djjxxg4Djh8Hg8ceeOPg8cP8+DweePPHHweOH2f////////////6P//////////+Z/////////////I///////////7n////////////9z///////////Of////////////nf//////////87////////////+Z///////////zP////////////7n///////////c/////////////uf//////////93////////////87///////////yf////////////xP///////////D/////////////h///////////8f////////////+P///////////';

// Ghép nối mảng lệnh TSPL (bao gồm chuỗi text và mảng byte logo) thành gói Base64 an toàn tuyệt đối
function assembleTsplPayload(parts) {
    const encoder = new TextEncoder();
    const byteArrays = [];
    let totalLen = 0;

    for (const p of parts) {
        if (typeof p === 'string') {
            const b = encoder.encode(p);
            byteArrays.push(b);
            totalLen += b.length;
        } else if (p && p.binary) {
            const binStr = window.atob(p.binary);
            const b = new Uint8Array(binStr.length);
            for (let i = 0; i < binStr.length; i++) {
                b[i] = binStr.charCodeAt(i);
            }
            byteArrays.push(b);
            totalLen += b.length;
        } else if (p && p.rawBytes) {
            byteArrays.push(p.rawBytes);
            totalLen += p.rawBytes.length;
        }
    }

    const merged = new Uint8Array(totalLen);
    let offset = 0;
    for (const arr of byteArrays) {
        merged.set(arr, offset);
        offset += arr.length;
    }

    let binary = '';
    const chunk = 8192;
    for (let i = 0; i < merged.length; i += chunk) {
        binary += String.fromCharCode.apply(null, merged.subarray(i, i + chunk));
    }
    return 'BASE64:' + window.btoa(binary);
}


// Tách và cắt rút gọn dòng chữ Canvas theo chiều rộng tối đa, giữ nguyên ký tự xuống dòng (\n)
function getWrappedCanvasLines(ctx, text, maxWidth, maxLines = 2) {
    if (!text) return [];
    const paragraphs = text.toString().split(/\r?\n/);
    const lines = [];

    for (let p = 0; p < paragraphs.length; p++) {
        const rawPara = paragraphs[p].trim();
        if (!rawPara) continue;

        const words = rawPara.split(/\s+/);
        let currentLine = '';

        for (let n = 0; n < words.length; n++) {
            const testLine = currentLine ? `${currentLine} ${words[n]}` : words[n];
            if (ctx.measureText(testLine).width > maxWidth && currentLine) {
                lines.push(currentLine);
                currentLine = words[n];
            } else {
                currentLine = testLine;
            }
        }
        if (currentLine) {
            lines.push(currentLine);
        }
    }

    if (lines.length === 0) return [];

    const hasMore = lines.length > maxLines;
    const renderLines = lines.slice(0, maxLines);

    for (let i = 0; i < renderLines.length; i++) {
        const isLast = i === renderLines.length - 1;
        if (isLast && (hasMore || ctx.measureText(renderLines[i]).width > maxWidth)) {
            let trunc = renderLines[i];
            while (ctx.measureText(trunc + '...').width > maxWidth && trunc.length > 0) {
                trunc = trunc.substring(0, trunc.length - 1);
            }
            renderLines[i] = trunc.trimEnd() + '...';
        }
    }

    return renderLines;
}

// Hàm vẽ chữ tự động xuống dòng theo từ ngữ VÀ giữ nguyên ký tự xuống dòng (\n) như trên app
function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 2) {
    const renderLines = getWrappedCanvasLines(ctx, text, maxWidth, maxLines);
    for (let i = 0; i < renderLines.length; i++) {
        ctx.fillText(renderLines[i], x, y + i * lineHeight);
    }
}

// Vẽ logo Johnson & Johnson đơn sắc trực tiếp lên Canvas từ mảng byte bitmap (hỗ trợ scale kích thước)
function drawLogoOnCanvas(ctx, startX, startY, targetW = null, targetH = null) {
    const binStr = window.atob(LOGO_BITMAP_BASE64);
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);

    const w = 160;
    const h = 30;
    const bytesPerRow = 20;

    const offCanvas = document.createElement('canvas');
    offCanvas.width = w;
    offCanvas.height = h;
    const offCtx = offCanvas.getContext('2d');
    const imgData = offCtx.createImageData(w, h);
    const d = imgData.data;

    for (let row = 0; row < h; row++) {
        for (let colByte = 0; colByte < bytesPerRow; colByte++) {
            const byteVal = bytes[row * bytesPerRow + colByte];
            for (let bit = 0; bit < 8; bit++) {
                const col = colByte * 8 + bit;
                if (col < w) {
                    const isDark = ((byteVal >> (7 - bit)) & 1) === 0;
                    const idx = (row * w + col) * 4;
                    if (isDark) {
                        d[idx] = 0;
                        d[idx + 1] = 0;
                        d[idx + 2] = 0;
                        d[idx + 3] = 255;
                    } else {
                        d[idx] = 255;
                        d[idx + 1] = 255;
                        d[idx + 2] = 255;
                        d[idx + 3] = 255;
                    }
                }
            }
        }
    }
    offCtx.putImageData(imgData, 0, 0);

    if (targetW && targetH) {
        ctx.drawImage(offCanvas, startX, startY, targetW, targetH);
    } else {
        ctx.drawImage(offCanvas, startX, startY);
    }
}


// Vẽ biểu tượng đóng gói đơn sắc tương ứng loại đóng gói (Box, Gói, Thùng, Cuộn, Chai, Vỉ, Bộ...)
function drawPackagingIconOnCanvas(ctx, unitName, x, y, size = 16, lineWidth = 1.8) {
    const type = getPackagingTypeKey(unitName);
    if (type === 'box' || type === 'none') {
        drawBoxIcon(ctx, x, y, size, lineWidth);
        return;
    }
    ctx.save();
    ctx.strokeStyle = '#000000';
    ctx.fillStyle = '#000000';
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const w = size;
    const h = size;

    if (type === 'pouch') {
        // Túi / Gói
        ctx.strokeRect(x + 2, y + 5, w - 4, h - 6);
        ctx.beginPath();
        ctx.arc(x + w / 2, y + 5, 3, Math.PI, 0);
        ctx.stroke();
    } else if (type === 'crate') {
        // Thùng lớn
        ctx.strokeRect(x + 1, y + 2, w - 2, 4);
        ctx.strokeRect(x + 2, y + 6, w - 4, h - 7);
        ctx.beginPath();
        ctx.moveTo(x + 6, y + 10);
        ctx.lineTo(x + w - 6, y + 10);
        ctx.stroke();
    } else if (type === 'roll') {
        // Cuộn
        ctx.beginPath();
        ctx.arc(x + w / 2, y + h / 2, w * 0.42, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x + w / 2, y + h / 2, w * 0.16, 0, Math.PI * 2);
        ctx.stroke();
    } else if (type === 'bottle') {
        // Chai / Lọ
        ctx.strokeRect(x + w * 0.35, y + 1, w * 0.3, 4);
        ctx.beginPath();
        ctx.moveTo(x + w * 0.35, y + 5);
        ctx.lineTo(x + 3, y + 8);
        ctx.lineTo(x + 3, y + h - 1);
        ctx.lineTo(x + w - 3, y + h - 1);
        ctx.lineTo(x + w - 3, y + 8);
        ctx.lineTo(x + w * 0.65, y + 5);
        ctx.stroke();
    } else if (type === 'layers') {
        // Bộ / Set
        ctx.beginPath();
        ctx.moveTo(x + w / 2, y + 1);
        ctx.lineTo(x + w - 1, y + 5);
        ctx.lineTo(x + w / 2, y + 9);
        ctx.lineTo(x + 1, y + 5);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x + 1, y + 10);
        ctx.lineTo(x + w / 2, y + 14);
        ctx.lineTo(x + w - 1, y + 10);
        ctx.stroke();
    } else if (type === 'blister') {
        // Vỉ
        ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
        [[0.36, 0.36], [0.64, 0.36], [0.36, 0.64], [0.64, 0.64]].forEach(([rx, ry]) => {
            ctx.beginPath();
            ctx.arc(x + w * rx, y + h * ry, 1.5, 0, Math.PI * 2);
            ctx.fill();
        });
    } else if (type === 'sheet') {
        // Miếng / Tờ / Tấm
        ctx.beginPath();
        ctx.moveTo(x + 3, y + 1);
        ctx.lineTo(x + w - 6, y + 1);
        ctx.lineTo(x + w - 2, y + 5);
        ctx.lineTo(x + w - 2, y + h - 1);
        ctx.lineTo(x + 3, y + h - 1);
        ctx.closePath();
        ctx.stroke();
    } else if (type === 'book') {
        // Cuốn / Quyển
        ctx.strokeRect(x + 3, y + 1, w - 5, h - 2);
        ctx.beginPath();
        ctx.moveTo(x + 6, y + 1);
        ctx.lineTo(x + 6, y + h - 1);
        ctx.stroke();
    } else if (type === 'rod') {
        // Cây / Thanh / Que / Kim
        ctx.beginPath();
        ctx.moveTo(x + w - 2, y + 2);
        ctx.lineTo(x + 2, y + h - 2);
        ctx.moveTo(x + w - 6, y + 2);
        ctx.lineTo(x + w - 2, y + 2);
        ctx.lineTo(x + w - 2, y + 6);
        ctx.stroke();
    } else if (type === 'thread') {
        // Sợi / Dây
        ctx.beginPath();
        ctx.moveTo(x + 2, y + h - 3);
        ctx.bezierCurveTo(x + 5, y + 2, x + w - 5, y + h - 2, x + w - 2, y + 3);
        ctx.stroke();
    } else if (type === 'vial') {
        // Ống / Tép / Típ
        ctx.strokeRect(x + 5, y + 2, w - 10, h - 5);
        ctx.beginPath();
        ctx.moveTo(x + 3, y + 2);
        ctx.lineTo(x + w - 3, y + 2);
        ctx.moveTo(x + 5, y + 7);
        ctx.lineTo(x + w - 5, y + 7);
        ctx.stroke();
    } else if (type === 'pair') {
        // Đôi / Cặp
        ctx.beginPath();
        ctx.arc(x + w * 0.36, y + h / 2, w * 0.28, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x + w * 0.64, y + h / 2, w * 0.28, 0, Math.PI * 2);
        ctx.stroke();
    } else if (type === 'device') {
        // Máy
        ctx.strokeRect(x + 1, y + 2, w - 2, h - 6);
        ctx.beginPath();
        ctx.moveTo(x + 5, y + h - 1);
        ctx.lineTo(x + w - 5, y + h - 1);
        ctx.moveTo(x + w / 2, y + h - 4);
        ctx.lineTo(x + w / 2, y + h - 1);
        ctx.stroke();
    } else if (type === 'weight') {
        // Kg / Gram
        ctx.beginPath();
        ctx.moveTo(x + 2, y + h - 1);
        ctx.lineTo(x + w - 2, y + h - 1);
        ctx.lineTo(x + w - 3, y + 6);
        ctx.lineTo(x + 3, y + 6);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x + w / 2, y + 5, 2.5, Math.PI, 0);
        ctx.stroke();
    } else if (type === 'piece') {
        // Cái / Chiếc / Tag
        ctx.beginPath();
        ctx.moveTo(x + 2, y + 2);
        ctx.lineTo(x + w * 0.52, y + 2);
        ctx.lineTo(x + w - 1, y + h * 0.52);
        ctx.lineTo(x + w * 0.52, y + h - 1);
        ctx.lineTo(x + 2, y + h * 0.52);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x + w * 0.34, y + h * 0.34, 1.5, 0, Math.PI * 2);
        ctx.fill();
    } else {
        drawBoxIcon(ctx, x, y, size, lineWidth);
    }
    ctx.restore();
}

// Vẽ biểu tượng hộp (Box) đơn sắc sắc nét cho chế độ Quy cách trên tem nhiệt
function drawBoxIcon(ctx, x, y, size = 16, lineWidth = 1.8) {
    ctx.save();
    ctx.strokeStyle = '#000000';
    ctx.fillStyle = '#000000';
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const w = size;
    const h = size;
    // Khối hộp 3D isometric gọn, cực rõ ở độ phân giải 203 DPI
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y + 1);
    ctx.lineTo(x + w - 1, y + h * 0.28);
    ctx.lineTo(x + w - 1, y + h * 0.75);
    ctx.lineTo(x + w / 2, y + h - 1);
    ctx.lineTo(x + 1, y + h * 0.75);
    ctx.lineTo(x + 1, y + h * 0.28);
    ctx.closePath();
    ctx.stroke();

    // Đường nắp trên & cạnh đứng giữa
    ctx.beginPath();
    ctx.moveTo(x + 1, y + h * 0.28);
    ctx.lineTo(x + w / 2, y + h * 0.52);
    ctx.lineTo(x + w - 1, y + h * 0.28);
    ctx.moveTo(x + w / 2, y + h * 0.52);
    ctx.lineTo(x + w / 2, y + h - 1);
    ctx.stroke();
    ctx.restore();
}

// Vẽ biểu tượng ghim vị trí khay dạng vector đen trắng sắc nét
function drawPinIcon(ctx, x, y) {
    ctx.save();
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(x, y - 4, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - 3, y - 3);
    ctx.lineTo(x + 3, y - 3);
    ctx.lineTo(x, y + 3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y - 4, 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

// Tạo và vẽ mã QR Code trực tiếp lên Canvas theo quy tắc code+lot+exp (chuẩn 100% offline)
function drawQrCodeOnCanvas(ctx, text, x, y, size) {
    if (!text || typeof QRCode === 'undefined') return;
    try {
        const tempDiv = document.createElement('div');
        tempDiv.style.display = 'none';
        document.body.appendChild(tempDiv);
        new QRCode(tempDiv, {
            text: text,
            width: size,
            height: size,
            correctLevel: QRCode.CorrectLevel.M
        });
        const qrCanvas = tempDiv.querySelector('canvas');
        if (qrCanvas) {
            ctx.drawImage(qrCanvas, x, y, size, size);
        }
        document.body.removeChild(tempDiv);
    } catch (e) {
        console.error("Lỗi vẽ QR:", e);
    }
}

// Tạo mã QR Code dạng Data URL Base64 để hiển thị thẻ img trong HTML
function getQrCodeDataUrl(text, size = 120) {
    if (!text || typeof QRCode === 'undefined') return '';
    try {
        const tempDiv = document.createElement('div');
        tempDiv.style.display = 'none';
        document.body.appendChild(tempDiv);
        new QRCode(tempDiv, {
            text: text,
            width: size,
            height: size,
            correctLevel: QRCode.CorrectLevel.M
        });
        const qrCanvas = tempDiv.querySelector('canvas');
        const url = qrCanvas ? qrCanvas.toDataURL('image/png') : '';
        document.body.removeChild(tempDiv);
        return url;
    } catch (e) {
        return '';
    }
}

// In Yêu Cầu (tô đậm) và Mục Đích (chữ thường, cắt ... nếu quá dài)
function renderYeuCauMucDich(ctx, yeuCau, mucDich, startX, startY, maxWidth, lineHeight, maxLines = 5) {
    const yc = (yeuCau || '').trim();
    const md = (mucDich || '').trim();
    if (!yc && !md) return;

    const tokens = [];
    if (yc) {
        yc.split(' ').forEach(w => { if (w) tokens.push({ text: w, bold: true }); });
    }
    if (md) {
        if (yc) tokens.push({ text: '-', bold: false });
        md.split(' ').forEach(w => { if (w) tokens.push({ text: w, bold: false }); });
    }

    let line = [];
    let currentY = startY;
    let lineCount = 0;

    function getLineWidth(words) {
        let w = 0;
        words.forEach((tok, i) => {
            ctx.font = tok.bold ? 'bold 12px Arial, sans-serif' : '11.5px Arial, sans-serif';
            w += ctx.measureText(tok.text).width + (i < words.length - 1 ? 3.5 : 0);
        });
        return w;
    }

    function drawWords(words, y) {
        let curX = startX;
        words.forEach((tok) => {
            ctx.font = tok.bold ? 'bold 12px Arial, sans-serif' : '11.5px Arial, sans-serif';
            ctx.fillText(tok.text, curX, y);
            curX += ctx.measureText(tok.text).width + 3.5;
        });
    }

    for (let i = 0; i < tokens.length; i++) {
        const testLine = [...line, tokens[i]];
        if (getLineWidth(testLine) > maxWidth && line.length > 0) {
            drawWords(line, currentY);
            line = [tokens[i]];
            currentY += lineHeight;
            lineCount++;
            if (lineCount >= maxLines - 1) {
                let remaining = tokens.slice(i);
                while (getLineWidth([...remaining, { text: '...', bold: false }]) > maxWidth && remaining.length > 1) {
                    remaining.pop();
                }
                remaining.push({ text: '...', bold: false });
                drawWords(remaining, currentY);
                return;
            }
        } else {
            line = testLine;
        }
    }
    if (line.length > 0) {
        drawWords(line, currentY);
    }
}

function fitCanvasTextSize(ctx, text, maxWidth, startSize, minSize, weight = '900', fontFamily = 'Arial, sans-serif') {
    const safeText = (text === undefined || text === null) ? '' : String(text);
    let s = startSize;
    ctx.font = `${weight} ${s}px ${fontFamily}`;
    while (ctx.measureText(safeText).width > maxWidth && s > minSize) {
        s -= 2;
        ctx.font = `${weight} ${s}px ${fontFamily}`;
    }
    return s;
}

// Render Mẫu Lớn (mặc định 74x100 mm = 592x800 dots @ 203 DPI, tự co giãn theo khổ cấu hình) cho Tồn Kho & Đơn Nhập
function renderLargeLabelToCanvas(item, dh = null, isRelabel = true) {
    const labelSpec = getEffectiveLabelSpec(item, dh);
    const targetW = Math.max(160, Math.round((Number(labelSpec.widthMm) || 74) * 8));
    const targetH = Math.max(200, Math.round((Number(labelSpec.heightMm) || 100) * 8));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);

    ctx.save();
    if (targetW !== 592 || targetH !== 800) {
        ctx.scale(targetW / 592, targetH / 800);
    }

    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 3;
    ctx.strokeRect(6, 6, 580, 776);

    const specData = enrichItemPackagingSpec(item);
    const qcNumStr = (specData.quy_cach && Number(specData.quy_cach) > 0) ? specData.quy_cach : '1';
    const unitLabel = specData.dong_goi || 'Hộp';
    const trayVal = (item.tray || item.vi_tri || item.khay || dh?.tray || dh?.vi_tri || '').trim();

    // 1. Header mảnh: Logo trái + Vị trí (Tray) góc phải, ẩn hoàn toàn YC/SL
    drawLogoOnCanvas(ctx, 18, 18, 224, 42);

    ctx.save();
    ctx.fillStyle = '#000000';
    if (trayVal) {
        const trayTopFs = fitCanvasTextSize(ctx, trayVal, 210, 30, 18, '900');
        ctx.font = `900 ${trayTopFs}px Arial, sans-serif`;
        const trayW = ctx.measureText(trayVal).width;
        ctx.textAlign = 'right';
        ctx.fillText(trayVal, 572, 22 + trayTopFs * 0.85);
        ctx.save();
        ctx.translate(Math.round(572 - trayW - 18), 39);
        ctx.scale(1.5, 1.5);
        drawPinIcon(ctx, 0, 0);
        ctx.restore();
    } else {
        ctx.font = 'bold 26px Arial, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText('—', 572, 48);
    }
    ctx.restore();

    // 2. Mã VT lớn & căn giữa
    const ma_vt = (item.ma_vt || '').trim();
    const mvSize = fitCanvasTextSize(ctx, ma_vt, 550, 98, 36, '900');
    const mvBaseline = 132 + mvSize * 0.35;
    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';
    ctx.font = `900 ${mvSize}px Arial, "Helvetica Neue", sans-serif`;
    ctx.fillText(ma_vt, 296, mvBaseline);

    // 3. Tên VT căn giữa theo chiều dọc trong khoảng [chân Mã VT -> đường gạch đứt y=294]
    ctx.textAlign = 'left';
    ctx.font = 'bold 23px Arial, sans-serif';
    const tenLines = getWrappedCanvasLines(ctx, item.ten_vt || '', 554, 3);
    if (tenLines.length > 0) {
        const lineHeight = 31;
        const capHeight = 17;
        const dashedY = 294;
        const startY = Math.round((mvBaseline + dashedY) / 2 - ((tenLines.length - 1) * lineHeight - capHeight) / 2);
        tenLines.forEach((line, i) => ctx.fillText(line, 18, startY + i * lineHeight));
    }

    // Đường phân cách nét đứt
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(16, 294);
    ctx.lineTo(576, 294);
    ctx.stroke();
    ctx.setLineDash([]);

    // 4. Khối giữa: Hàng Sample căn giữa (hoặc Yêu cầu - Mục đích nếu người dùng bỏ tick Hàng mẫu)
    ctx.fillStyle = '#000000';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 314, 556, 136);
    if (isRelabel !== false) {
        ctx.textAlign = 'center';
        const sampleVi = 'HÀNG MẪU KHÔNG BÁN - KHÔNG DÙNG TRÊN NGƯỜI';
        const sampleEn = 'SAMPLE NOT FOR SALE - NOT FOR HUMAN USE';
        const s1Fs = fitCanvasTextSize(ctx, sampleVi, 528, 22, 14, '900');
        ctx.font = `900 ${s1Fs}px Arial, sans-serif`;
        ctx.fillText(sampleVi, 296, 366);
        const s2Fs = fitCanvasTextSize(ctx, sampleEn, 528, 19, 13, 'bold');
        ctx.font = `bold ${s2Fs}px Arial, sans-serif`;
        ctx.fillText(sampleEn, 296, 414);
    } else {
        ctx.textAlign = 'left';
        const ycTxt = (item.yeu_cau || dh?.yeu_cau || '').trim();
        const mdTxt = (item.muc_dich || dh?.muc_dich || '').trim();
        const combined = [ycTxt, mdTxt].filter(Boolean).join(' - ') || '—';
        ctx.font = 'bold 21px Arial, sans-serif';
        const infoLines = getWrappedCanvasLines(ctx, combined, 528, 4);
        const lineH = 29;
        const startY = Math.round(314 + 68 - ((infoLines.length - 1) * lineH) / 2 + 7);
        infoLines.forEach((ln, idx) => ctx.fillText(ln, 32, startY + idx * lineH));
    }

    // 5. Cụm đáy 2 vùng: Bảng LOT / DATE đầy đủ + QUY CÁCH bên trái | QR to bên phải
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(6, 472);
    ctx.lineTo(586, 472);
    ctx.stroke();

    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(348, 472);
    ctx.lineTo(348, 736);
    ctx.moveTo(6, 560);
    ctx.lineTo(348, 560);
    ctx.moveTo(6, 648);
    ctx.lineTo(348, 648);
    ctx.stroke();

    ctx.fillStyle = '#444444';
    ctx.textAlign = 'left';
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.fillText('LOT', 18, 495);
    ctx.fillText('DATE (EXP)', 18, 583);
    ctx.fillText(item._forceUnitLabel ? 'SỐ LƯỢNG' : 'QUY CÁCH', 18, 671);

    const fullLot = (item.lot !== undefined && item.lot !== null && String(item.lot).trim() !== '') ? String(item.lot).trim() : '—';
    const fullDate = (item.date !== undefined && item.date !== null && String(item.date).trim() !== '') ? String(item.date).trim() : '—';
    ctx.fillStyle = '#000000';
    ctx.font = `900 ${fitCanvasTextSize(ctx, fullLot, 316, 30, 14, '900')}px Arial, sans-serif`;
    ctx.fillText(fullLot, 18, 538);

    ctx.font = `900 ${fitCanvasTextSize(ctx, fullDate, 316, 30, 14, '900')}px Arial, sans-serif`;
    ctx.fillText(fullDate, 18, 626);

    if (item._forceUnitLabel) {
        const slUnit = getLabelDisplaySl(item, dh, labelSpec.isXuat);
        const unitText = (dh || item._isQuickPrint) ? `SL: ${slUnit}` : '1 / Lẻ';
        ctx.fillStyle = '#000000';
        ctx.textAlign = 'left';
        ctx.font = `900 ${fitCanvasTextSize(ctx, unitText, 316, 30, 16, '900')}px Arial, sans-serif`;
        ctx.fillText(unitText, 18, 715);
    } else {
        const qcPrefix = `${qcNumStr}/`;
        const qcFs = fitCanvasTextSize(ctx, qcPrefix, 210, 32, 18, '900');
        ctx.fillStyle = '#000000';
        ctx.textAlign = 'left';
        ctx.font = `900 ${qcFs}px Arial, sans-serif`;
        const qcPrefixW = ctx.measureText(qcPrefix).width;
        ctx.fillText(qcPrefix, 18, 715);
        drawPackagingIconOnCanvas(ctx, unitLabel, Math.round(18 + qcPrefixW + 6), 690, 28, 2.5);
    }

    const qrData = getCodeLotExp(item);
    drawQrCodeOnCanvas(ctx, qrData, 366, 488, 202);
    ctx.textAlign = 'center';
    const qrFs = fitCanvasTextSize(ctx, qrData, 224, 13, 8, 'bold', 'Consolas, monospace');
    ctx.font = `bold ${qrFs}px Consolas, monospace`;
    ctx.fillText(qrData, 467, 716);

    // 6. Footer
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(6, 736);
    ctx.lineTo(586, 736);
    ctx.stroke();

    const now = new Date();
    const pad = (n) => n.toString().padStart(2, '0');
    const timeStr = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())} ${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;
    ctx.font = 'italic 16px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('1/1', 18, 764);
    ctx.textAlign = 'right';
    ctx.fillText(timeStr, 572, 764);

    ctx.restore();
    return canvas;
}

// Render Tem Code (mặc định 50x30 mm = 400x240 dots @ 203 DPI): CHỈ in Mã VT phóng to hết khổ giấy, không khung/thông tin khác
function renderCodeLabelToCanvas(item, dh = null) {
    const labelSpec = getEffectiveLabelSpec(item, dh);
    const cw = Math.max(80, Math.round((Number(labelSpec.widthMm) || 50) * 8));
    const ch = Math.max(48, Math.round((Number(labelSpec.heightMm) || 30) * 8));
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cw, ch);

    const maVt = String(item?.ma_vt || '').trim() || 'MA-VT';
    const padX = Math.round(cw * 0.05);
    const maxW = Math.max(40, cw - padX * 2);
    const maxFontSize = Math.min(Math.round(ch * 0.74), 220);
    const fs = fitCanvasTextSize(ctx, maVt, maxW, maxFontSize, 16, '900', 'Arial, Helvetica, sans-serif');

    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${fs}px Arial, Helvetica, sans-serif`;

    let cy = ch / 2;
    try {
        const metrics = ctx.measureText(maVt);
        if (metrics && Number.isFinite(metrics.actualBoundingBoxAscent) && Number.isFinite(metrics.actualBoundingBoxDescent)) {
            const asc = metrics.actualBoundingBoxAscent;
            const desc = metrics.actualBoundingBoxDescent;
            if (asc > 0 || desc > 0) {
                cy = ch / 2 + (asc - desc) / 2;
            }
        }
    } catch (_) { }

    ctx.fillText(maVt, cw / 2, cy);
    return canvas;
}

// Render toàn bộ con tem lên Canvas đồ họa siêu nét chuẩn 100% như Ảnh 2 (đầy đủ dấu tiếng Việt, font chữ thanh lịch)
function renderLabelToCanvas(item, dh = null, isRelabel = false, customSl = null) {
    const labelSpec = getEffectiveLabelSpec(item, dh);
    if (labelSpec.templateType === 'large') {
        return renderLargeLabelToCanvas(item, dh, isRelabel);
    }
    if (labelSpec.templateType === 'code') {
        return renderCodeLabelToCanvas(item, dh);
    }

    const canvas = document.createElement('canvas');
    canvas.width = 352;
    canvas.height = 352;
    const ctx = canvas.getContext('2d');

    // Nền trắng tinh
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 352, 352);

    // Khung viền ngoài nét chuẩn đẹp
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 350, 350);

    const isXuat = labelSpec.isXuat;
    const sl = getLabelDisplaySl(item, dh, isXuat, customSl);
    const yc_sl = (item.yc_sl !== undefined && item.yc_sl !== null) ? Number(item.yc_sl) : ((item.y_c !== undefined && item.y_c !== null) ? Number(item.y_c) : sl);
    const trayVal = (item.tray || item.vi_tri || item.khay || dh?.tray || dh?.vi_tri || '').trim();

    // 1. Logo Johnson & Johnson
    drawLogoOnCanvas(ctx, 8, 8);

    // 2. Góc phải trên: Quy cách (hộp + số/BOX) HOẶC YC/SL, và VỊ TRÍ (NGAY DƯỚI)
    // - Đơn Xuất: luôn giữ nguyên Mẫu nhỏ + YC/SL
    // - Tồn Kho & Đơn Nhập (khi chọn Mẫu nhỏ): tuân theo Cài đặt chung (In tồn <-> In quy cách & Icon <-> Tên)
    // - In nhanh (item._isQuickPrint): tuân theo nút gạt SL / Quy cách trong dialog In nhanh
    ctx.fillStyle = '#000000';
    const specData = enrichItemPackagingSpec(item);
    const rawQc = specData.quy_cach;
    const rawDg = specData.dong_goi;
    const isTkOrInboundQcMode = labelSpec.isEligibleForNewSettings && (state.settings.tonKhoPrintMode === 'quy-cach' || isInboundBoxPrintModeActive(dh));
    const shouldPrintQuyCach = item._forceUnitLabel ? false : (Boolean(item._forceQuyCach) || isTkOrInboundQcMode);

    if (shouldPrintQuyCach) {
        const qcNumStr = (rawQc && Number(rawQc) > 0) ? rawQc : '1';
        const useTextSpec = state.settings && state.settings.specDisplayMode === 'text';
        const boxH = 30;
        const boxY = 9;
        const padX = 8;

        ctx.save();
        ctx.strokeStyle = '#000000';
        ctx.fillStyle = '#000000';
        ctx.lineWidth = 2;

        if (useTextSpec) {
            // Chế độ Tên: chỉ hiện chữ "36/HỘP" (không vẽ kèm icon tránh trùng lặp)
            const unitLabel = rawDg ? rawDg.toUpperCase() : 'HỘP';
            const qcText = `${qcNumStr}/${unitLabel}`;
            let fontSize = 17;
            ctx.font = `900 ${fontSize}px Arial, sans-serif`;
            let textW = ctx.measureText(qcText).width;
            while (textW > 148 && fontSize > 11) {
                fontSize -= 1;
                ctx.font = `900 ${fontSize}px Arial, sans-serif`;
                textW = ctx.measureText(qcText).width;
            }
            const boxW = Math.min(168, Math.ceil(padX + textW + padX));
            const boxX = 342 - boxW;
            ctx.strokeRect(boxX, boxY, boxW, boxH);
            ctx.textAlign = 'center';
            ctx.font = `900 ${fontSize}px Arial, sans-serif`;
            ctx.fillText(qcText, boxX + boxW / 2, boxY + Math.round(boxH / 2 + fontSize * 0.35));
        } else {
            // Chế độ Icon (mặc định): hiện "36/" theo sau là icon đóng gói tương ứng (vd: 36/[hộp])
            const qcPrefix = `${qcNumStr}/`;
            let fontSize = 18;
            ctx.font = `900 ${fontSize}px Arial, sans-serif`;
            let textW = ctx.measureText(qcPrefix).width;
            while (textW > 118 && fontSize > 12) {
                fontSize -= 1;
                ctx.font = `900 ${fontSize}px Arial, sans-serif`;
                textW = ctx.measureText(qcPrefix).width;
            }
            const iconSize = 18;
            const gap = 3;
            const boxW = Math.min(168, Math.ceil(padX + textW + gap + iconSize + padX));
            const boxX = 342 - boxW;
            ctx.strokeRect(boxX, boxY, boxW, boxH);
            ctx.textAlign = 'left';
            ctx.font = `900 ${fontSize}px Arial, sans-serif`;
            ctx.fillText(qcPrefix, boxX + padX, boxY + Math.round(boxH / 2 + fontSize * 0.35));
            const iconX = Math.round(boxX + padX + textW + gap);
            const iconY = boxY + Math.floor((boxH - iconSize) / 2);
            drawPackagingIconOnCanvas(ctx, rawDg || 'Hộp', iconX, iconY, iconSize);
        }
        ctx.restore();
    } else {
        ctx.textAlign = 'right';
        if (!isRelabel) {
            ctx.font = 'bold 13px Arial, sans-serif';
            ctx.fillText('YC: ' + yc_sl, 342, 22);
            ctx.font = '900 17px Arial, sans-serif';
            ctx.fillText('SL: ' + sl, 342, 42);
        } else {
            ctx.font = '900 18px Arial, sans-serif';
            ctx.fillText('SL: ' + sl, 342, 32);
        }
    }

    // Hiển thị vị trí khay ngay dưới SL / Quy cách kèm biểu tượng ghim
    if (trayVal) {
        ctx.textAlign = 'right';
        ctx.fillStyle = '#000000';
        ctx.font = 'bold 14px Arial, sans-serif';
        const trayTextWidth = ctx.measureText(trayVal).width;
        ctx.fillText(trayVal, 342, 64);
        drawPinIcon(ctx, 342 - trayTextWidth - 8, 60);
    }

    // 3. Mã vật tư: RỘNG XUỐNG DƯỚI, TO VÀ ĐẬM NỔI BẬT
    ctx.textAlign = 'left';
    ctx.fillStyle = '#000000';
    const ma_vt = (item.ma_vt || '').trim();
    if (ma_vt.length <= 5) {
        ctx.font = '900 46px Arial, "Helvetica Neue", sans-serif';
        ctx.fillText(ma_vt, 8, 88);
    } else if (ma_vt.length <= 7) {
        ctx.font = '900 39px Arial, "Helvetica Neue", sans-serif';
        ctx.fillText(ma_vt, 8, 86);
    } else if (ma_vt.length <= 9) {
        ctx.font = '900 32px Arial, "Helvetica Neue", sans-serif';
        ctx.fillText(ma_vt, 8, 84);
    } else {
        ctx.font = '900 26px Arial, "Helvetica Neue", sans-serif';
        ctx.fillText(ma_vt, 8, 82);
    }

    // 4. Đường kẻ ngang 1 (dời xuống 102 để nới rộng ô mã VT)
    ctx.setLineDash([]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(2, 102);
    ctx.lineTo(350, 102);
    ctx.stroke();

    // 5. LOT & DATE (To hơn 1 xíu, nét đậm rõ ràng)
    ctx.font = 'bold 18px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('LOT: ' + formatLotDisplay(item.lot, 5), 8, 123);

    ctx.textAlign = 'right';
    const dateStr = item.date ? ('DATE: ' + item.date) : '';
    ctx.fillText(dateStr, 342, 123);

    // 6. Đường kẻ nét đứt (Dashed line)
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(2, 134);
    ctx.lineTo(350, 134);
    ctx.stroke();
    ctx.setLineDash([]);

    // 7. Tên vật tư (ĐẦY ĐỦ DẤU TIẾNG VIỆT, chữ thanh lịch, ngắt dòng đúng từ)
    ctx.textAlign = 'left';
    ctx.font = 'bold 14px Arial, sans-serif';
    wrapCanvasText(ctx, item.ten_vt || '', 8, 152, 334, 18, 2);

    // 8. Đường kẻ ngang 3
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(2, 194);
    ctx.lineTo(350, 194);
    ctx.stroke();

    // 9. Ô Mục đích & Yêu cầu + Mã QR bên phải
    // Tạo chuỗi mã QR theo quy tắc Code + Lot + EXP viết liền không có dấu cộng (+)
    const qrData = getCodeLotExp(item);

    // Vẽ mã QR bên phải (kích thước 96x96, không có chữ chú thích dưới QR)
    drawQrCodeOnCanvas(ctx, qrData, 246, 202, 96);

    // Vẽ Yêu cầu & Mục đích bên trái QR (chiều rộng tối đa 232px)
    if (isRelabel) {
        ctx.textAlign = 'left';
        ctx.font = '900 11.5px Arial, sans-serif';
        wrapCanvasText(ctx, 'HÀNG MẪU KHÔNG BÁN - KHÔNG DÙNG TRÊN NGƯỜI', 8, 218, 230, 17, 3);
        ctx.font = 'bold 11px Arial, sans-serif';
        wrapCanvasText(ctx, 'SAMPLE NOT FOR SALE - NOT FOR HUMAN USE', 8, 268, 230, 16, 3);
    } else {
        ctx.textAlign = 'left';
        const yeu_cau = (item.yeu_cau || dh?.yeu_cau || '').trim();
        const muc_dich = (item.muc_dich || dh?.muc_dich || '').trim();
        // Yêu cầu tô đậm, mục đích viết thường, tự động cắt ... nếu dài
        renderYeuCauMucDich(ctx, yeu_cau, muc_dich, 8, 212, 232, 17, 6);
    }

    // 10. Chân tem: 1/1 & Thời gian in
    const now = new Date();
    const pad = (n) => n.toString().padStart(2, '0');
    const timeStr = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())} ${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;
    ctx.font = 'italic 11px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('1/1', 8, 342);
    ctx.textAlign = 'right';
    ctx.fillText(timeStr, 342, 342);

    return canvas;
}

// Chuyển Canvas thành ảnh 1-bit Monochrome TSPL BITMAP
function canvasToTsplBitmap(canvas) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const imgData = ctx.getImageData(0, 0, w, h);
    const pixels = imgData.data;

    const widthBytes = Math.ceil(w / 8);
    const totalBytes = widthBytes * h;
    const bitmapBytes = new Uint8Array(totalBytes);

    for (let row = 0; row < h; row++) {
        for (let colByte = 0; colByte < widthBytes; colByte++) {
            let byteVal = 0xFF; // Mặc định là trắng
            for (let bit = 0; bit < 8; bit++) {
                const col = colByte * 8 + bit;
                if (col < w) {
                    const idx = (row * w + col) * 4;
                    const r = pixels[idx];
                    const g = pixels[idx + 1];
                    const b = pixels[idx + 2];
                    const a = pixels[idx + 3];
                    const lum = (a < 128) ? 255 : (0.299 * r + 0.587 * g + 0.114 * b);
                    // Ngưỡng nhiệt đen: pixel có độ sáng < 170 sẽ phát nhiệt đen
                    if (lum < 170) {
                        byteVal &= ~(1 << (7 - bit));
                    }
                }
            }
            bitmapBytes[row * widthBytes + colByte] = byteVal;
        }
    }
    return { widthBytes, height: h, bytes: bitmapBytes };
}

// Tạo mảng lệnh TSPL cho từng con tem (hỗ trợ Mẫu lớn 74x100, Mẫu nhỏ 50x50 và 74x72)
function generateTsplParts(item, dh = null, isRelabel = false, copies = 1) {
    const labelSpec = getEffectiveLabelSpec(item, dh);
    const isXuat = labelSpec.isXuat;
    const sl = getLabelDisplaySl(item, dh, isXuat);
    const yc_sl = (item.yc_sl !== undefined && item.yc_sl !== null) ? Number(item.yc_sl) : ((item.y_c !== undefined && item.y_c !== null) ? Number(item.y_c) : sl);
    const ma_vt = (item.ma_vt || '').trim();
    const ten_vt = removeVietnameseTones(item.ten_vt || '');
    const lot = formatLotDisplay(item.lot, 5);
    const date = item.date || '';
    const tray = item.tray || '';
    const yeu_cau = removeVietnameseTones(dh?.yeu_cau || item.yeu_cau || '');
    const muc_dich = removeVietnameseTones(dh?.muc_dich || item.muc_dich || '');

    const labelW = labelSpec.widthMm;
    const labelH = labelSpec.heightMm;
    const isLarge = labelSpec.templateType === 'large';
    const isCode = labelSpec.templateType === 'code';
    const is50x50 = !isLarge && !isCode && (labelW <= 60 || labelH <= 60);

    // Căn lề động cả 4 phía (Trên, Dưới, Trái, Phải) từ Cài Đặt (mm sang dots: 8 dots/mm)
    const leftMm = Number(state.settings.marginLeft) || 0;
    const rightMm = Number(state.settings.marginRight) || 0;
    const topMm = Number(state.settings.marginTop) || 0;
    const bottomMm = Number(state.settings.marginBottom) || 0;

    const parts = [];
    parts.push(`SIZE ${labelW} mm,${labelH} mm\r\n`);
    parts.push(`GAP 3 mm,0 mm\r\n`);
    parts.push(`DIRECTION 0\r\n`);
    parts.push(`SET TEAR ON\r\n`);
    parts.push(`DENSITY 8\r\n`);
    // Dùng REFERENCE 0,0 và tự tính toạ độ tuyệt đối để Căn lề phải hoạt động 100%
    parts.push(`REFERENCE 0,0\r\n`);
    parts.push(`CLS\r\n`);

    if (isCode) {
        // TEM CODE (mặc định 50mm x 30mm): CHỈ in Mã VT phóng to hết khổ giấy + căn lề riêng
        const codeLeftMm = Number(state.settings.codeMarginLeft) || 0;
        const codeRightMm = Number(state.settings.codeMarginRight) || 0;
        const codeTopMm = Number(state.settings.codeMarginTop) || 0;
        const codeBottomMm = Number(state.settings.codeMarginBottom) || 0;
        const shiftX = Math.round((codeLeftMm - codeRightMm) * 8);
        const shiftY = Math.round((codeTopMm - codeBottomMm) * 8);

        const canvas = renderLabelToCanvas(item, dh, isRelabel);
        let printCanvas = canvas;
        if (shiftX < 0 || shiftY < 0) {
            const shiftedCanvas = document.createElement('canvas');
            shiftedCanvas.width = canvas.width;
            shiftedCanvas.height = canvas.height;
            const sctx = shiftedCanvas.getContext('2d');
            sctx.fillStyle = '#ffffff';
            sctx.fillRect(0, 0, shiftedCanvas.width, shiftedCanvas.height);
            sctx.drawImage(canvas, Math.min(0, shiftX), Math.min(0, shiftY));
            printCanvas = shiftedCanvas;
        }
        const bmp = canvasToTsplBitmap(printCanvas);
        const posX = Math.max(0, shiftX);
        const posY = Math.max(0, shiftY);
        parts.push(`BITMAP ${posX},${posY},${bmp.widthBytes},${bmp.height},0,`);
        parts.push({ rawBytes: bmp.bytes });
        parts.push(`\r\n`);
    } else if (isLarge) {
        // KHỔ LỚN (mặc định 74mm x 100mm - Mẫu 3): RENDER ĐỒ HỌA CANVAS BITMAP + CĂN LỀ RIÊNG
        const largeLeftMm = Number(state.settings.largeMarginLeft) || 0;
        const largeRightMm = Number(state.settings.largeMarginRight) || 0;
        const largeTopMm = Number(state.settings.largeMarginTop) || 0;
        const largeBottomMm = Number(state.settings.largeMarginBottom) || 0;
        const shiftX = Math.round((largeLeftMm - largeRightMm) * 8);
        const shiftY = Math.round((largeTopMm - largeBottomMm) * 8);

        const canvas = renderLabelToCanvas(item, dh, isRelabel);
        let printCanvas = canvas;
        if (shiftX < 0 || shiftY < 0) {
            const shiftedCanvas = document.createElement('canvas');
            shiftedCanvas.width = canvas.width;
            shiftedCanvas.height = canvas.height;
            const sctx = shiftedCanvas.getContext('2d');
            sctx.fillStyle = '#ffffff';
            sctx.fillRect(0, 0, shiftedCanvas.width, shiftedCanvas.height);
            sctx.drawImage(canvas, Math.min(0, shiftX), Math.min(0, shiftY));
            printCanvas = shiftedCanvas;
        }
        const bmp = canvasToTsplBitmap(printCanvas);
        const posX = Math.max(0, shiftX);
        const posY = Math.max(0, shiftY);
        parts.push(`BITMAP ${posX},${posY},${bmp.widthBytes},${bmp.height},0,`);
        parts.push({ rawBytes: bmp.bytes });
        parts.push(`\r\n`);
    } else if (is50x50) {
        // ========================================================
        // KHỔ 50mm x 50mm: RENDER ĐỒ HỌA CANVASS CHUẨN 100% ẢNH 2
        // Có dấu tiếng Việt đầy đủ, font chữ thanh lịch, không cấn viền
        // ========================================================
        const canvas = renderLabelToCanvas(item, dh, isRelabel);
        const bmp = canvasToTsplBitmap(canvas);

        // Tính toạ độ lùi lề theo cài đặt người dùng (hỗ trợ cả số âm như -2mm)
        // Vị trí chuẩn: cách mép trái 24 dots (3mm), cách mép trên 20 dots (2.5mm)
        let posX = Math.round(24 + (leftMm - rightMm) * 8);
        let posY = Math.round(20 + (topMm - bottomMm) * 8);

        // Giới hạn an toàn tuyệt đối không văng ra ngoài mép cơ khí
        posX = Math.max(0, Math.min(60, posX));
        posY = Math.max(0, Math.min(60, posY));

        parts.push(`BITMAP ${posX},${posY},${bmp.widthBytes},${bmp.height},0,`);
        parts.push({ rawBytes: bmp.bytes });
        parts.push(`\r\n`);
    } else {
        // ==========================================
        // KHỔ LỚN 74mm x 72mm
        // ==========================================
        parts.push(`BOX 10,10,540,550,2\r\n`);
        parts.push(`BITMAP 20,18,20,30,0,`);
        parts.push({ binary: LOGO_BITMAP_BASE64 });
        parts.push(`\r\n`);

        parts.push(`TEXT 20,54,"4",0,2,2,"${ma_vt}"\r\n`);
        if (!isRelabel) {
            parts.push(`TEXT 420,30,"2",0,1,1,"YC: ${yc_sl}"\r\n`);
        }
        parts.push(`TEXT 420,60,"3",0,1,1,"SL: ${sl}"\r\n`);
        if (tray) {
            parts.push(`TEXT 420,95,"2",0,1,1,"${tray}"\r\n`);
        }
        parts.push(`BAR 15,130,520,2\r\n`);
        parts.push(`TEXT 20,145,"3",0,1,1,"LOT: ${lot}"\r\n`);
        parts.push(`TEXT 340,145,"2",0,1,1,"DATE: ${date}"\r\n`);
        parts.push(`BAR 15,180,520,1\r\n`);
        const line1 = ten_vt.substring(0, 32);
        const line2 = ten_vt.substring(32, 64);
        parts.push(`TEXT 20,195,"2",0,1,1,"${line1}"\r\n`);
        if (line2) {
            parts.push(`TEXT 20,225,"2",0,1,1,"${line2}"\r\n`);
        }
        parts.push(`BAR 15,260,520,2\r\n`);
        if (isRelabel) {
            parts.push(`TEXT 40,290,"2",0,1,1,"HANG MAU KHONG BAN - KHONG DUNG TREN NGUOI"\r\n`);
            parts.push(`TEXT 60,320,"1",0,1,1,"SAMPLE NOT FOR SALE - NOT FOR HUMAN USE"\r\n`);
        } else {
            const desc = `${yeu_cau} - ${muc_dich}`.trim();
            parts.push(`TEXT 20,280,"2",0,1,1,"${desc.substring(0, 36)}"\r\n`);
            if (desc.length > 36) {
                parts.push(`TEXT 20,310,"1",0,1,1,"${desc.substring(36, 75)}"\r\n`);
            }
        }
        const now = new Date();
        const pad = (n) => n.toString().padStart(2, '0');
        const timeStr = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())} ${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;
        parts.push(`TEXT 20,520,"1",0,1,1,"1/1"\r\n`);
        parts.push(`TEXT 360,520,"1",0,1,1,"${timeStr}"\r\n`);
    }

    parts.push(`PRINT ${copies},1\r\n`);
    return parts;
}

// Tạo chuỗi lệnh TSPL chuẩn mã hóa Base64 cho máy in mã vạch XP-365B
function generateTsplCommand(item, dh = null, isRelabel = false, copies = 1) {
    const parts = generateTsplParts(item, dh, isRelabel, copies);
    return assembleTsplPayload(parts);
}

// Áp dụng loại tem & cấp quy cách đã chọn trong xem trước hàng loạt lên từng item (không làm biến đổi item gốc)
function applyBatchItemPrintOptions(item, options = {}) {
    if (!item) return item;
    let out = item;
    const packLevel = options && (options.packLevel === 'outer' || options.packLevel === 'inner' || options.packLevel === 'unit')
        ? options.packLevel
        : null;
    if (packLevel) {
        out = applyPackLevelToItem(out, packLevel);
    }
    const tpl = options && (options.templateOverride === 'small' || options.templateOverride === 'large' || options.templateOverride === 'code')
        ? options.templateOverride
        : null;
    if (tpl) {
        out = (out === item) ? Object.assign({}, out, { _forceTemplateType: tpl }) : Object.assign(out, { _forceTemplateType: tpl });
    }
    return out;
}

// In toàn bộ tem của một đơn hàng cùng lúc (hỗ trợ tùy chọn loại tem, cấp quy cách, Hàng mẫu & chế độ Box / 1 / SL)
async function doPrintAllOrderItems(items, dh, options = {}) {
    if (!items || items.length === 0) return;
    items.forEach(enrichItemPackagingSpec);
    const qtyMode = getEffectiveOrderPrintQtyMode(dh, options && options.qtyMode);
    const packLevel = options && options.packLevel ? options.packLevel : null;
    const sampleSpec = getEffectiveLabelSpec(applyBatchItemPrintOptions(items[0], options), dh);
    if (qtyMode === 'box' || packLevel === 'outer' || packLevel === 'inner' || sampleSpec.isEligibleForNewSettings || sampleSpec.templateType === 'large') {
        const needFetch = items.some(i => i && i.ma_vt && !i._pkgHydrated && (
            (i.quy_cach === undefined || i.quy_cach === null || String(i.quy_cach).trim() === '') ||
            (i.dong_goi === undefined || i.dong_goi === null || String(i.dong_goi).trim() === '') ||
            (i.quy_cach_nho === undefined)
        ));
        if (needFetch) {
            await hydrateItemsPackagingFromSupabase(items);
        }
    }
    const mode = state.settings.mode;

    if (mode === 'direct') {
        printAllViaDirectMode(items, dh, options);
    } else if (mode === 'rawbt') {
        printAllViaRawBT(items, dh, options);
    } else {
        printAllViaBrowserSpooler(items, dh, options);
    }
}

// In tất cả qua Socket Direct trên App (chạy ngầm, không đơ UI)
async function printAllViaDirectMode(items, dh, options = {}) {
    const jobs = buildOrderBatchPrintJobs(items, dh, options && options.qtyMode, options && options.packLevel);
    if (jobs.length === 0) {
        showToast("Không có vật tư có SL > 0 để in!", true);
        return;
    }
    const isRelabel = Boolean(options && options.isRelabel);
    const totalLabels = jobs.reduce((sum, j) => sum + j.copies, 0);
    const printedItems = jobs.map(j => j.item);

    const ip = state.settings.ip || localStorage.getItem('printer_ip');
    const port = state.settings.port || 9100;
    if (hasNativeDirectPrinter()) {
        if (!ip) {
            showToast("Chưa nhập IP máy in", true);
            return;
        }
        showToast(`Đang gửi in ${totalLabels} tem (${jobs.length} mã)...`);
        let allParts = [];
        jobs.forEach(({ item, copies }) => {
            const printItem = applyBatchItemPrintOptions(item, options);
            allParts = allParts.concat(generateTsplParts(printItem, dh, isRelabel, copies));
        });
        const allTspl = assembleTsplPayload(allParts);

        sendToPrinterAsync(ip, port, allTspl)
            .then(() => {
                state.settings.connected = true;
                localStorage.setItem('printer_connected', 'true');
                updateHeaderStatus();
                showToast(`✓ Đã in ${totalLabels} tem`);
                playSuccessSoundAndVibrate();
                markAllItemsPrinted(printedItems, dh);
            })
            .catch(err => {
                state.settings.connected = false;
                localStorage.setItem('printer_connected', 'false');
                updateHeaderStatus();
                console.error("Lỗi in hàng loạt:", err);
                showToast(formatPrinterError(err, ip), true);
            });
        return;
    }

    const isAndroid = /Android/i.test(navigator.userAgent);
    if (isAndroid) {
        showToast("Đang gửi RawBT");
        printAllViaRawBT(items, dh, options);
    } else {
        showToast("Đang mở hộp thoại in");
        printAllViaBrowserSpooler(items, dh, options);
    }
}

// In tất cả qua RawBT (1 chạm trên Android)
function printAllViaRawBT(items, dh, options = {}) {
    if (typeof html2canvas !== 'function') {
        printAllViaBrowserSpooler(items, dh, options);
        return;
    }
    const jobs = buildOrderBatchPrintJobs(items, dh, options && options.qtyMode, options && options.packLevel);
    if (jobs.length === 0) {
        showToast("Không có vật tư có SL > 0 để in!", true);
        return;
    }
    const isRelabel = Boolean(options && options.isRelabel);
    const totalLabels = jobs.reduce((sum, j) => sum + j.copies, 0);
    const printedItems = jobs.map(j => j.item);

    const labelArea = document.getElementById('label-area');
    if (!labelArea) return;
    let htmlContent = '';
    jobs.forEach(({ item, copies }) => {
        const singleHtml = generateLabelHTML(applyBatchItemPrintOptions(item, options), dh, isRelabel);
        for (let c = 0; c < copies; c++) {
            htmlContent += singleHtml;
        }
    });
    labelArea.innerHTML = htmlContent;
    labelArea.style.display = 'block';
    html2canvas(labelArea, { scale: 2, useCORS: true }).then(canvas => {
        labelArea.style.display = 'none';
        labelArea.innerHTML = '';
        const base64Image = canvas.toDataURL('image/png').split(',')[1];
        window.location.href = `rawbt:data:image/png;base64,${base64Image}`;
        playSuccessSoundAndVibrate();
        markAllItemsPrinted(printedItems, dh);
        showToast(`Đã gửi ${totalLabels} tem sang RawBT!`);
    }).catch(err => {
        labelArea.style.display = 'none';
        labelArea.innerHTML = '';
        printAllViaBrowserSpooler(items, dh, options);
    });
}

// In tất cả qua Trình duyệt
function printAllViaBrowserSpooler(items, dh, options = {}) {
    const labelArea = document.getElementById('label-area');
    if (!labelArea) return;
    const jobs = buildOrderBatchPrintJobs(items, dh, options && options.qtyMode, options && options.packLevel);
    if (jobs.length === 0) {
        showToast("Không có vật tư có SL > 0 để in!", true);
        return;
    }
    const isRelabel = Boolean(options && options.isRelabel);
    const totalLabels = jobs.reduce((sum, j) => sum + j.copies, 0);
    const printedItems = jobs.map(j => j.item);

    showToast(`Đang in ${totalLabels} tem`);

    // Tự động kích hoạt khổ tem tương ứng (50x50, 74x100 hoặc 50x30 theo mẫu tem đã chọn)
    const orderSpec = getEffectiveLabelSpec(applyBatchItemPrintOptions(printedItems[0], options), dh);
    setPrintPageSize(`${orderSpec.widthMm}mm`, `${orderSpec.heightMm}mm`);
    applyPrinterMargins(orderSpec.widthMm, orderSpec.heightMm, orderSpec.templateType);

    let htmlContent = '';
    jobs.forEach(({ item, copies }) => {
        const singleHtml = generateLabelHTML(applyBatchItemPrintOptions(item, options), dh, isRelabel);
        for (let c = 0; c < copies; c++) {
            htmlContent += singleHtml;
        }
    });

    labelArea.innerHTML = htmlContent;
    document.body.classList.add('printing-labels');
    setTimeout(() => {
        window.print();
        document.body.classList.remove('printing-labels');
        labelArea.innerHTML = '';
        playSuccessSoundAndVibrate();
        showToast(`Đã gửi in ${totalLabels} tem`);
        markAllItemsPrinted(printedItems, dh);
    }, 200);
}

// Đánh dấu tất cả vật tư là đã in trên Supabase (tự bung các ID gốc nếu là dòng đã gộp)
function markAllItemsPrinted(items, dh) {
    const itemIds = syncSourceItemsPrintedState(items, true, dh);
    if (itemIds.length > 0) {
        sb.from('chi_tiet').update({ is_printed: true, print_time: new Date().toISOString() }).in('id', itemIds).then(() => {
            if (state.currentOrderItems) {
                renderOrderDetailItems(dh, state.currentOrderItems);
            }
            setTimeout(() => focusOrderScanInput(), 80);
        });
    }
}

// Đánh dấu vật tư là đã in trên Supabase (nhận item & dh đã chụp sẵn; bung tất cả ID gốc nếu là dòng đã gộp)
function markCurrentItemPrinted(itemArg = null, dhArg = null) {
    const targetItem = itemArg || state.selectedItem;
    const targetDh = dhArg || state.selectedDh;
    if (targetItem && targetDh) {
        const dbIds = syncSourceItemsPrintedState([targetItem], true, targetDh);
        if (dbIds.length > 0) {
            sb.from('chi_tiet').update({ is_printed: true, print_time: new Date().toISOString() }).in('id', dbIds).then(() => {
                if (state.currentOrderItems && state.activeOrderDh && state.activeOrderDh.ma_kho === targetDh.ma_kho) {
                    renderOrderDetailItems(targetDh, state.currentOrderItems);
                }
            });
        }
    }
}

function isBatchPrintModalOpen() {
    return Array.isArray(state.batchPrintItems) && state.batchPrintItems.length > 0;
}

function syncBatchQtyModeButtons(activeMode) {
    const mode = (activeMode === 'box' || activeMode === 'sl') ? activeMode : 'one';
    const boxBtn = document.getElementById('btn-batch-mode-box');
    const oneBtn = document.getElementById('btn-batch-mode-one');
    const slBtn = document.getElementById('btn-batch-mode-sl');
    const activeCls = 'h-full px-2 font-bold bg-[#0a6ed1] text-white transition-colors flex items-center justify-center';
    const idleCls = 'h-full px-2 font-semibold text-[#354a5f] hover:bg-white transition-colors flex items-center justify-center';
    if (boxBtn) boxBtn.className = mode === 'box' ? activeCls : idleCls;
    if (oneBtn) oneBtn.className = `${mode === 'one' ? 'h-full px-2.5 font-bold bg-[#0a6ed1] text-white transition-colors flex items-center justify-center' : 'h-full px-2.5 font-semibold text-[#354a5f] hover:bg-white transition-colors flex items-center justify-center'} border-l border-[#c1c8d0]`;
    if (slBtn) slBtn.className = `${mode === 'sl' ? activeCls : idleCls} border-l border-[#c1c8d0]`;
}

// Render thanh chọn cấp quy cách (Thùng | Hộp | Lẻ · Hộp | Lẻ · Thùng | Lẻ) ngay trên thanh chọn Tem nhỏ / Tem lớn / Code
function renderPrintModalPackLevelButtons() {
    const groupEl = document.getElementById('print-modal-pack-level-group');
    const tplGroupEl = document.getElementById('print-modal-tpl-group');
    if (!groupEl) return;
    const isBatch = isBatchPrintModalOpen();
    const levels = isBatch
        ? getBatchPackagingLevels(state.batchPrintItems)
        : getItemPackagingLevels(state.selectedItem);

    if (!levels || levels.length <= 1) {
        groupEl.classList.add('hidden');
        groupEl.innerHTML = '';
        if (tplGroupEl) tplGroupEl.classList.add('rounded-t-[2px]');
        return;
    }

    // Đảm bảo cấp đang chọn luôn hợp lệ với danh sách cấp hiện có
    let activeKey = state.printPackLevel;
    if (!levels.some(l => l.key === activeKey)) {
        activeKey = levels[0].key;
        state.printPackLevel = activeKey;
    }

    groupEl.classList.remove('hidden');
    if (tplGroupEl) tplGroupEl.classList.remove('rounded-t-[2px]');

    groupEl.innerHTML = levels.map((lvl, idx) => {
        const isActive = lvl.key === activeKey;
        const borderCls = idx > 0 ? 'border-l border-[#c1c8d0]' : '';
        const stateCls = isActive
            ? (lvl.key === 'inner'
                ? 'bg-[#107e3e] text-white font-bold'
                : (lvl.key === 'unit' ? 'bg-[#354a5f] text-white font-bold' : 'bg-[#0854a0] text-white font-bold'))
            : 'text-[#354a5f] font-semibold hover:bg-white';
        const eaSuffix = (!isBatch && lvl.key !== 'unit' && lvl.ea > 0) ? ` (${lvl.ea})` : '';
        const iconHtml = lvl.key !== 'unit' && typeof getPackagingIconSvg === 'function'
            ? `<span class="inline-flex items-center shrink-0">${getPackagingIconSvg(lvl.dong_goi || lvl.label, 'w-3.5 h-3.5')}</span>`
            : '';
        return `<button type="button" data-pack-level="${lvl.key}" class="flex-1 px-2 py-1 inline-flex items-center justify-center gap-1 transition-colors ${borderCls} ${stateCls}">${iconHtml}<span>${escapeHtmlAttr(lvl.label)}${eaSuffix}</span></button>`;
    }).join('');
}

// Cập nhật thông tin kích thước, tiêu đề phụ, tồn/quy cách, cấp đóng gói và trạng thái nút Tem nhỏ / Tem lớn trong Xem trước
function refreshPrintModalMeta() {
    const item = state.selectedItem;
    if (!item) return;
    const dh = state.selectedDh;
    const isBatch = isBatchPrintModalOpen();
    renderPrintModalPackLevelButtons();
    const effectiveItem = getPrintModalEffectiveItem(item);
    const labelSpec = getEffectiveLabelSpec(effectiveItem, dh);
    const isXuat = labelSpec.isXuat;
    const itemSl = getLabelDisplaySl(item, dh, isXuat);
    const wMm = labelSpec.widthMm;
    const hMm = labelSpec.heightMm;

    const singleWrap = document.getElementById('print-modal-single-qty-wrap');
    const batchWrap = document.getElementById('print-modal-batch-mode-wrap');
    const batchNav = document.getElementById('print-modal-batch-nav');
    const batchIdxEl = document.getElementById('print-modal-batch-idx');
    const execBtn = document.getElementById('btn-execute-print');

    if (singleWrap) singleWrap.classList.toggle('hidden', isBatch);
    if (batchWrap) batchWrap.classList.toggle('hidden', !isBatch);
    if (batchNav) batchNav.classList.toggle('hidden', !isBatch || state.batchPrintItems.length <= 1);

    const titleEl = document.getElementById('print-modal-title');
    const subEl = document.getElementById('print-modal-sub');
    const sizeLabelEl = document.getElementById('print-modal-preview-size');
    if (sizeLabelEl) sizeLabelEl.textContent = `${wMm} × ${hMm} mm`;

    syncPreviewTemplateButtons(
        document.getElementById('btn-print-tpl-small'),
        document.getElementById('btn-print-tpl-large'),
        document.getElementById('btn-print-tpl-code'),
        labelSpec.templateType
    );

    const maxQtyEl = document.getElementById('print-modal-max-qty');
    if (isBatch) {
        const qtyMode = getEffectiveOrderPrintQtyMode(dh);
        const packLevel = state.printPackLevel || null;
        syncBatchQtyModeButtons(qtyMode);
        const jobs = buildOrderBatchPrintJobs(state.batchPrintItems, dh, qtyMode, packLevel);
        const totalLabels = jobs.reduce((sum, j) => sum + j.copies, 0);
        const curCopies = getOrderItemBatchPrintCopies(item, dh, qtyMode, packLevel);

        if (titleEl) titleEl.textContent = `In hàng loạt · ${item.ma_vt || 'Vật tư'}`;
        if (subEl) subEl.textContent = `${totalLabels} tem (${jobs.length}/${state.batchPrintItems.length} mã) · ${item.ten_vt || `${wMm}x${hMm}mm`}`;
        if (batchIdxEl) batchIdxEl.textContent = `${state.batchPreviewIndex + 1}/${state.batchPrintItems.length}`;
        if (maxQtyEl) {
            maxQtyEl.className = `font-mono font-bold text-[11px] leading-4 min-h-[16px] inline-flex items-center justify-end whitespace-nowrap truncate ${curCopies > 0 ? 'text-[#0a6ed1]' : 'text-[#bb0000]'}`;
            maxQtyEl.textContent = curCopies > 0 ? `${curCopies} tem` : '0 tem';
        }
        if (execBtn) execBtn.title = `In ${totalLabels} tem (${jobs.length} mã)`;
        return;
    }

    if (titleEl) titleEl.textContent = `${item.ma_vt || 'Vật tư'}`;
    if (subEl) subEl.textContent = item.ten_vt || `Chuẩn khổ nhiệt ${wMm}x${hMm}mm`;
    if (execBtn) execBtn.title = 'Thực Hiện In';

    const isLargeMode = labelSpec.templateType === 'large';
    const isCodeMode = labelSpec.templateType === 'code';
    const isUnitForced = Boolean(effectiveItem._forceUnitLabel);
    const isEligibleQc = !isUnitForced && (Boolean(effectiveItem._forceQuyCach) || isLargeMode || (labelSpec.isEligibleForNewSettings && (state.settings.tonKhoPrintMode === 'quy-cach' || isInboundBoxPrintModeActive(dh))));
    if (maxQtyEl) {
        maxQtyEl.className = 'font-mono text-[#0a6ed1] font-bold text-[11px] leading-4 min-h-[16px] inline-flex items-center justify-end whitespace-nowrap truncate';
        if (isCodeMode) {
            maxQtyEl.textContent = 'Chỉ in Mã VT';
        } else if (isEligibleQc) {
            const qcStr = (effectiveItem.quy_cach && Number(effectiveItem.quy_cach) > 0) ? String(effectiveItem.quy_cach).trim() : '1';
            const dgStr = (effectiveItem.dong_goi || '').trim() || 'Hộp';
            if (!isLargeMode && state.settings && state.settings.specDisplayMode === 'text') {
                maxQtyEl.textContent = `Quy cách: ${qcStr}/${dgStr}`;
            } else {
                maxQtyEl.innerHTML = `<span class="inline-flex items-center gap-0.5">Quy cách: ${escapeHtmlAttr(qcStr)}/${getPackagingIconSvg(dgStr, 'w-3.5 h-3.5 inline-block')}</span>`;
            }
        } else if (!dh) {
            maxQtyEl.textContent = `Tồn: ${formatTonKhoDisplay(item.ton_cuoi, item.dong_goi, item.quy_cach, item.dong_goi_nho, item.quy_cach_nho)}`;
        } else {
            maxQtyEl.textContent = `SL trong gói: ${itemSl}`;
        }
    }
}

// Mở Popup Xem Trước In Hàng Loạt cho cả 3 loại đơn (Xuất / Nhập / Return):
// Cho phép chọn cấp đóng gói (Thùng / Hộp / Lẻ), đổi loại tem (Nhỏ / Lớn / Code), tick Hàng mẫu không bán và đổi chế độ Box / 1 / SL trước khi in
function openBatchPrintModal(items, dh = null) {
    if (!Array.isArray(items) || items.length === 0) {
        showToast("Vui lòng chọn ít nhất 1 vật tư để in!", true);
        return;
    }
    items.forEach(enrichItemPackagingSpec);

    const qtyMode = getEffectiveOrderPrintQtyMode(dh);
    const defaultPackLevel = getDefaultPrintPackLevel(items, dh);
    let initialIdx = items.findIndex(it => getOrderItemBatchPrintCopies(it, dh, qtyMode, defaultPackLevel) > 0);
    if (initialIdx < 0) initialIdx = 0;

    state.batchPrintItems = items.slice();
    state.batchPreviewIndex = initialIdx;
    state.selectedDh = dh;
    state.selectedItem = state.batchPrintItems[initialIdx];
    state.printTemplateOverride = null;
    state.printPackLevel = defaultPackLevel;
    state.printSampleUserOverridden = false;
    state.printQtyUserEdited = false;

    const labelSpec = getEffectiveLabelSpec(state.selectedItem, dh);
    const isFromInventory = !dh || state.activeTab === 'ton-kho';
    state.isRelabel = isFromInventory || (labelSpec.templateType === 'large');
    state.printTemplateOverride = labelSpec.templateType;

    // Bổ sung ngầm quy cách (EA ngoài + nhỏ) nếu còn mã chưa nạp để Thùng/Hộp hiển thị chính xác ngay trong xem trước
    const needSpecItems = state.batchPrintItems.filter(i => i && i.ma_vt && !i._pkgHydrated && (
        (i.quy_cach === undefined || i.quy_cach === null || String(i.quy_cach).trim() === '') ||
        (i.dong_goi === undefined || i.dong_goi === null || String(i.dong_goi).trim() === '') ||
        (i.quy_cach_nho === undefined)
    ));
    if (needSpecItems.length > 0 && typeof hydrateItemsPackagingFromSupabase === 'function') {
        const snapshotBatch = state.batchPrintItems;
        (async () => {
            try {
                if (await hydrateItemsPackagingFromSupabase(needSpecItems)) {
                    if (state.batchPrintItems === snapshotBatch) {
                        refreshPrintModalMeta();
                        updateLivePreview();
                    }
                    if (state.activeOrderDh && state.currentOrderItems && dh && state.activeOrderDh.ma_kho === dh.ma_kho) {
                        renderOrderDetailItems(state.activeOrderDh, state.currentOrderItems);
                    }
                }
            } catch (e) {
                console.warn("Lỗi tra cứu quy cách cho in hàng loạt:", e);
            }
        })();
    }

    refreshPrintModalMeta();
    const sampleChk = document.getElementById('chk-is-sample');
    if (sampleChk) sampleChk.checked = state.isRelabel;

    updateLivePreview();
    const modal = document.getElementById('modal-print-bottom-sheet');
    if (modal) modal.classList.remove('hidden');
}

// Mở Bottom Sheet Modal In Tem (In từng tem — hỗ trợ chọn cấp Thùng / Hộp / Lẻ và số lượng theo Box / 1 / SL của đơn)
function openPrintModal(item, dh = null) {
    state.batchPrintItems = null;
    state.batchPreviewIndex = 0;
    state.printQtyUserEdited = false;
    state.selectedItem = item;
    state.selectedDh = dh;
    state.printTemplateOverride = null;
    state.printPackLevel = null;
    state.printSampleUserOverridden = false;

    enrichItemPackagingSpec(item);
    const labelSpec = getEffectiveLabelSpec(item, dh);
    state.printPackLevel = getDefaultPrintPackLevel(item, dh, labelSpec.templateType);

    // In tồn kho hoặc Mẫu Lớn thì luôn bật hàng mẫu
    const isFromInventory = !dh || state.activeTab === 'ton-kho';
    state.isRelabel = isFromInventory || (labelSpec.templateType === 'large');

    // Tự động kiểm tra và bù vị trí khay / quy cách (ngoài + nhỏ) nếu item chưa có
    const needTrayLookup = !item.tray;
    const needSpecLookup = Boolean(item.ma_vt) && !item._pkgHydrated && (!item.quy_cach || !item.dong_goi || item.quy_cach_nho === undefined);
    if (needTrayLookup) {
        const found = (state.tonKhoList || []).find(t => (item.ma_vach && t.ma_vach === item.ma_vach) || (item.ma_vt && t.ma_vt === item.ma_vt && t.tray));
        if (found && found.tray) {
            item.tray = found.tray;
        }
    }
    if ((!item.tray && (item.ma_vach || item.ma_vt)) || needSpecLookup) {
        (async () => {
            try {
                let updated = false;
                if (!item.tray && (item.ma_vach || item.ma_vt)) {
                    let q = sb.from('ton_kho_update').select('tray');
                    if (item.ma_vach) q = q.eq('ma_vach', item.ma_vach);
                    else q = q.eq('ma_vt', item.ma_vt);
                    const { data: tkData } = await q.not('tray', 'is', null).neq('tray', '').limit(1);
                    if (tkData && tkData.length > 0 && tkData[0].tray) {
                        item.tray = tkData[0].tray;
                        updated = true;
                    }
                }
                if (needSpecLookup && await hydrateItemsPackagingFromSupabase([item])) {
                    updated = true;
                }
                if (updated && state.selectedItem === item && !isBatchPrintModalOpen()) {
                    if (!state.printQtyUserEdited && dh && getEffectiveOrderPrintQtyMode(dh) === 'box') {
                        state.printQty = Math.max(1, getOrderItemBatchPrintCopies(item, dh, null, state.printPackLevel));
                        const qtyEl = document.getElementById('input-print-qty');
                        if (qtyEl) qtyEl.value = state.printQty;
                    }
                    refreshPrintModalMeta();
                    updateLivePreview();
                }
            } catch (e) {
                console.warn("Lỗi tra cứu vị trí khay / quy cách:", e);
            }
        })();
    }

    // Số lượng tem mặc định theo chế độ Box / 1 / SL của đơn hàng (Tồn kho mặc định 1)
    state.printQty = dh
        ? Math.max(1, getOrderItemBatchPrintCopies(item, dh, null, state.printPackLevel))
        : 1;

    // Nếu người dùng TẮT xem trước tương ứng với loại tem (Tem Lớn / Tem Nhỏ / Code) -> Ấn cái in luôn không mở popup!
    const shouldShowPreview = labelSpec.templateType === 'large'
        ? (state.settings.showPreviewLarge !== false)
        : (labelSpec.templateType === 'code'
            ? (state.settings.showPreviewCode !== false)
            : (state.settings.showPreviewSmall !== false));
    if (!shouldShowPreview) {
        doPrintItem();
        return;
    }

    state.printTemplateOverride = labelSpec.templateType;
    refreshPrintModalMeta();
    document.getElementById('input-print-qty').value = state.printQty;
    const sampleChk = document.getElementById('chk-is-sample');
    if (sampleChk) sampleChk.checked = state.isRelabel;

    updateLivePreview();
    document.getElementById('modal-print-bottom-sheet').classList.remove('hidden');
}

// Cập nhật Live Preview Tem (Mẫu chuẩn 100% giống print-pkl.html)
function updateLivePreview() {
    const item = getPrintModalEffectiveItem(state.selectedItem);
    const previewEl = document.getElementById('label-live-preview');
    if (!item || !previewEl) return;

    const spec = getEffectiveLabelSpec(item, state.selectedDh);
    const isLarge = spec.templateType === 'large';
    const isCode = spec.templateType === 'code';
    previewEl.classList.toggle('is-large-preview', isLarge);
    previewEl.classList.toggle('is-code-preview', isCode);

    // Tem thể hiện số lượng sản phẩm nằm trong gói
    previewEl.innerHTML = generateLabelHTML(item, state.selectedDh, state.isRelabel);
}

// Thực hiện lệnh in (không chặn thao tác tiếp theo)
async function doPrintItem() {
    const item = state.selectedItem;
    if (!item) return;

    const isDirectAvailable = hasNativeDirectPrinter();
    const hasIp = !!(state.settings.ip || localStorage.getItem('printer_ip'));

    // Nếu đã cấu hình IP máy in và app có hỗ trợ Direct Socket -> Luôn ưu tiên in Socket trực tiếp
    if (hasIp && isDirectAvailable) {
        printViaDirectMode();
        return;
    }

    const mode = state.settings.mode || 'direct';
    if (mode === 'direct' && isDirectAvailable) {
        printViaDirectMode();
    } else if (mode === 'rawbt') {
        printViaRawBT();
    } else {
        printViaBrowserSpooler();
    }
}

// In trực tiếp qua Socket IP trên App (đóng popup ngay, chạy ngầm không đơ UI, lỗi thì báo toast vuốt ẩn được)
function printViaDirectMode() {
    const ip = state.settings.ip || localStorage.getItem('printer_ip');
    const port = state.settings.port || parseInt(localStorage.getItem('printer_port') || '9100', 10);

    if (!ip) {
        showToast("Chưa nhập IP máy in", true);
        return;
    }

    if (hasNativeDirectPrinter()) {
        // Chụp lại dữ liệu tem (giữ mẫu tem đang xem trước) trước khi đóng popup để in ngầm an toàn
        const capturedOriginalItem = state.selectedItem;
        const capturedPrintItem = getPrintModalEffectiveItem(capturedOriginalItem);
        const capturedDh = state.selectedDh;
        const tspl = generateTsplCommand(capturedPrintItem, capturedDh, state.isRelabel, state.printQty);

        state.printTemplateOverride = null;
        state.printPackLevel = null;
        state.printSampleUserOverridden = false;

        // Đóng bottom-sheet ngay lập tức để người dùng tiếp tục thao tác mượt mà
        const modal = document.getElementById('modal-print-bottom-sheet');
        if (modal) modal.classList.add('hidden');
        setTimeout(() => focusActiveViewInput(), 60);

        showToast("Đang gửi in...");
        sendToPrinterAsync(ip, port, tspl)
            .then(() => {
                state.settings.connected = true;
                localStorage.setItem('printer_connected', 'true');
                updateHeaderStatus();
                showToast("✓ Đã in");
                playSuccessSoundAndVibrate();
                markCurrentItemPrinted(capturedOriginalItem, capturedDh);
            })
            .catch(err => {
                state.settings.connected = false;
                localStorage.setItem('printer_connected', 'false');
                updateHeaderStatus();
                console.error("Lỗi in trực tiếp socket:", err);
                showToast(formatPrinterError(err, ip), true);
            });
        return;
    }

    // Fallback khi test trên máy tính
    showToast("Đang mở hộp thoại in");
    printViaBrowserSpooler();
}

// In chuẩn Browser Spooler (Tự động kích hoạt khi mở trên Android / PC)
function printViaBrowserSpooler() {
    const labelArea = document.getElementById('label-area');
    if (!labelArea || !state.selectedItem) return;

    const effectiveItem = getPrintModalEffectiveItem(state.selectedItem);

    // Tự động kích hoạt khổ tem tương ứng (50x50 hoặc 74x100 theo cài đặt hoặc mẫu đang xem trước)
    const curSpec = getEffectiveLabelSpec(effectiveItem, state.selectedDh);
    setPrintPageSize(`${curSpec.widthMm}mm`, `${curSpec.heightMm}mm`);
    applyPrinterMargins(curSpec.widthMm, curSpec.heightMm, curSpec.templateType);

    let htmlContent = '';
    const numCopies = Math.max(1, parseInt(state.printQty, 10) || 1);
    for (let i = 0; i < numCopies; i++) {
        htmlContent += generateLabelHTML(effectiveItem, state.selectedDh, state.isRelabel);
    }
    labelArea.innerHTML = htmlContent;

    state.printTemplateOverride = null;
    state.printPackLevel = null;
    state.printSampleUserOverridden = false;

    // Đóng modal rồi gọi in
    document.getElementById('modal-print-bottom-sheet').classList.add('hidden');
    document.body.classList.add('printing-labels');
    setTimeout(() => {
        window.print();
        document.body.classList.remove('printing-labels');
        labelArea.innerHTML = '';
        playSuccessSoundAndVibrate();
        showToast("Đã gửi lệnh in!");
        markCurrentItemPrinted();
    }, 150);
}

// In qua RawBT (In 1 chạm không cần hộp thoại trên Android)
function printViaRawBT() {
    if (typeof html2canvas !== 'function') {
        printViaBrowserSpooler();
        return;
    }
    const previewEl = document.getElementById('label-live-preview');
    if (!previewEl) return;

    html2canvas(previewEl, { scale: 2, useCORS: true }).then(canvas => {
        const base64Image = canvas.toDataURL('image/png').split(',')[1];
        // Gọi URL scheme của RawBT
        const rawbtUrl = `rawbt:data:image/png;base64,${base64Image}`;
        window.location.href = rawbtUrl;
        playSuccessSoundAndVibrate();
        state.printTemplateOverride = null;
        state.printPackLevel = null;
        state.printSampleUserOverridden = false;
        document.getElementById('modal-print-bottom-sheet').classList.add('hidden');
        showToast("Đã chuyển tiếp tới ứng dụng in RawBT!");
        markCurrentItemPrinted();
    }).catch(err => {
        console.error("Lỗi render hình tem:", err);
        printViaBrowserSpooler();
    });
}


// =========================================================================
// CHỨC NĂNG THÊM ĐƠN MỚI NHANH (XUẤT / NHẬP / NHẬP TRẢ — CHUẨN APP CHÍNH)
// =========================================================================
const newOrderState = {
    initialized: false,
    branch: 'info', // 'info' | 'items'
    loaiDon: 'Xuat', // 'Xuat' | 'Nhap' | 'NhapTra'
    defaultItemLoai: 'Tiêu Hao', // 'Tiêu Hao' | 'Trưng Bày'
    scanStepMode: 'one', // 'one' (+1) | 'box' (+Hộp) | 'minus1' (-1)
    items: [], // { uid, ma_vt, ma_vach, ten_vt, lot, date, sl, yc_sl, loai, tray, ton_cuoi, nganh, phu_trach, isManual }
    files: [],
    sanPhamList: [],
    nganhOptions: [], // [{ nganh, phu_trach }]
    yeuCauOptions: [], // [{ yeu_cau }]
    unreturnedExports: null, // cached list for Nhập Trả
    maKhoValid: true,
    maNxValid: true,
    maNxCustomEdited: false,
    isSaving: false
};

function sanitizeNewOrderFileName(fileName) {
    if (!fileName) return '';
    const lastDot = fileName.lastIndexOf('.');
    const nameWithoutExt = lastDot !== -1 ? fileName.slice(0, lastDot) : fileName;
    const ext = lastDot !== -1 ? fileName.slice(lastDot) : '';
    const cleanStem = nameWithoutExt
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'd')
        .toLowerCase()
        .replace(/\s+/g, '-')
        .replace(/[^a-z0-9-.]/g, '')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '') || 'file';
    return cleanStem + ext.toLowerCase();
}

function parseDateDDMMYYYYLocal(dateString) {
    if (!dateString || !/^\d{2}\/\d{2}\/\d{4}$/.test(dateString)) return null;
    const parts = dateString.split('/');
    const day = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10);
    const year = parseInt(parts[2], 10);
    if (year < 1000 || year > 9999 || month === 0 || month > 12) return null;
    const monthLength = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (year % 400 === 0 || (year % 100 !== 0 && year % 4 === 0)) monthLength[1] = 29;
    if (day <= 0 || day > monthLength[month - 1]) return null;
    const date = new Date(year, month - 1, day);
    return isNaN(date.getTime()) ? null : date;
}

function parseDateSortKey(dateStr) {
    if (!dateStr) return '99999999';
    const p = String(dateStr).trim().split('/');
    if (p.length !== 3) return String(dateStr).trim();
    return p[2] + p[1].padStart(2, '0') + p[0].padStart(2, '0');
}

function formatIsoToDDMMYYYY(val) {
    if (!val) return '';
    const d = new Date(val);
    if (isNaN(d.getTime())) return String(val);
    return d.toLocaleDateString('vi-VN');
}

function calculateTinhTrangFromDateLocal(dateStr) {
    const dateValue = parseDateDDMMYYYYLocal(dateStr);
    if (!dateValue) return 'Còn sử dụng';
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const threeMonthsFromNow = new Date();
    threeMonthsFromNow.setMonth(threeMonthsFromNow.getMonth() + 3);
    if (dateValue <= today) return 'Hết hạn sử dụng';
    if (dateValue > today && dateValue <= threeMonthsFromNow) return 'Cận date';
    return 'Còn sử dụng';
}

function getEffectiveDbLoai(loaiDon) {
    return (loaiDon === 'Nhap' || loaiDon === 'NhapTra') ? 'Nhap' : 'Xuat';
}

function generateNewMaKhoStr(loai) {
    const prefix = getEffectiveDbLoai(loai) === 'Nhap' ? 'IN' : 'OUT';
    const randomNum = Math.floor(100000 + Math.random() * 900000);
    return `${prefix}.JNJ.${randomNum}`;
}

function generateNewMaNxPrefix(loai, nganh) {
    if (!loai) return '';
    const prefix = getEffectiveDbLoai(loai) === 'Nhap' ? 'RO' : 'DO';
    const year = new Date().getFullYear();
    const nganhClean = (nganh || '').trim().toUpperCase();
    const nganhPart = nganhClean ? `${nganhClean}-` : '';
    return `${prefix}-${year}-${nganhPart}`;
}

async function generateUniqueNewMaKho(loai) {
    const maKhoInput = document.getElementById('new-dh-ma-kho');
    const headerBadge = document.getElementById('new-dh-header-makho');
    let isUnique = false;
    let generated = '';
    let attempts = 0;

    if (headerBadge) {
        headerBadge.textContent = '...';
        headerBadge.className = 'px-1.5 py-0.5 text-[10px] font-mono font-bold bg-[#253647] text-[#a9c7e6] rounded-[2px] border border-[#4c647d] truncate';
    }

    while (!isUnique && attempts < 10) {
        generated = generateNewMaKhoStr(loai);
        const { count, error } = await sb.from('don_hang').select('ma_kho', { count: 'exact', head: true }).eq('ma_kho', generated);
        if (error) {
            isUnique = false;
            break;
        }
        isUnique = count === 0;
        attempts++;
    }

    if (maKhoInput) maKhoInput.value = generated;
    newOrderState.maKhoValid = isUnique;
    if (headerBadge) {
        headerBadge.textContent = isUnique ? `✓ ${generated}` : `✕ ${generated}`;
        headerBadge.className = isUnique
            ? 'px-1.5 py-0.5 text-[10px] font-mono font-bold bg-[#163a28] text-[#5ce69a] rounded-[2px] border border-[#2ea063] truncate'
            : 'px-1.5 py-0.5 text-[10px] font-mono font-bold bg-[#4a1818] text-[#ff8585] rounded-[2px] border border-[#cc3333] truncate';
    }
}

let newMaNxValidateTimer = null;
function validateNewMaNxDebounced(maNx) {
    clearTimeout(newMaNxValidateTimer);
    const statusEl = document.getElementById('new-dh-ma-nx-status');
    const trimmed = (maNx || '').trim();
    if (!trimmed) {
        newOrderState.maNxValid = false;
        if (statusEl) statusEl.textContent = '';
        return;
    }
    if (trimmed.endsWith('-')) {
        newOrderState.maNxValid = true;
        if (statusEl) {
            statusEl.textContent = 'Đang xử lý';
            statusEl.className = 'text-[10px] font-semibold text-[#9e5600]';
        }
        return;
    }
    newMaNxValidateTimer = setTimeout(async () => {
        try {
            const { count, error } = await sb.from('don_hang').select('ma_nx', { count: 'exact', head: true }).eq('ma_nx', trimmed);
            if (error) return;
            const isOk = count === 0;
            newOrderState.maNxValid = isOk;
            if (statusEl) {
                statusEl.textContent = isOk ? 'Hợp lệ' : 'Trùng mã';
                statusEl.className = `text-[10px] font-bold ${isOk ? 'text-[#107e3e]' : 'text-[#bb0000]'}`;
            }
        } catch (e) { }
    }, 280);
}

async function fetchNextNewMaNxSuggestion(prefixPattern) {
    if (!prefixPattern || prefixPattern.length < 5) return null;
    const { data, error } = await sb
        .from('don_hang')
        .select('ma_nx')
        .like('ma_nx', `${prefixPattern}%`)
        .not('ma_nx', 'like', '%-')
        .order('ma_nx', { ascending: false })
        .limit(1);
    if (error) return null;
    if (!data || data.length === 0) return `${prefixPattern}001`;
    const parts = (data[0].ma_nx || '').split('-');
    const lastNum = parseInt(parts[parts.length - 1], 10);
    if (isNaN(lastNum)) return `${prefixPattern}001`;
    return `${prefixPattern}${String(lastNum + 1).padStart(3, '0')}`;
}

// Lấy danh sách đơn Xuất Trưng Bày chưa nhập trả (ĐÚNG 100% logic getUnreturnedMaNxList ở app chính)
async function fetchUnreturnedDisplayExports(forceRefresh = false) {
    if (!forceRefresh && Array.isArray(newOrderState.unreturnedExports)) {
        return newOrderState.unreturnedExports;
    }
    try {
        const [{ data: returnChiTietNotes }, { data: returnDonHangNotes }, { data: displayExports }] = await Promise.all([
            sb.from('chi_tiet').select('muc_dich').gt('nhap', 0),
            sb.from('don_hang').select('ghi_chu, muc_dich').ilike('ma_kho', 'IN.%'),
            sb.from('chi_tiet').select('ma_kho, ma_nx, muc_dich, yeu_cau, nganh, thoi_gian').gt('xuat', 0).eq('loai', 'Trưng Bày')
        ]);

        const allReturnStrings = [];
        (returnChiTietNotes || []).forEach(n => { if (n.muc_dich) allReturnStrings.push(n.muc_dich.toLowerCase()); });
        (returnDonHangNotes || []).forEach(n => {
            if (n.muc_dich) allReturnStrings.push(n.muc_dich.toLowerCase());
            if (n.ghi_chu) allReturnStrings.push(n.ghi_chu.toLowerCase());
        });

        const unreturned = (displayExports || []).filter(exp => {
            if (!exp.ma_nx) return false;
            const maNxSearch = exp.ma_nx.trim().toLowerCase();
            return !allReturnStrings.some(s => s.includes(maNxSearch));
        });

        const uniqueMap = new Map();
        unreturned.forEach(item => {
            if (!uniqueMap.has(item.ma_nx)) {
                uniqueMap.set(item.ma_nx, {
                    ma_nx: item.ma_nx,
                    muc_dich: item.muc_dich || '',
                    yeu_cau: item.yeu_cau || '',
                    nganh: item.nganh || '',
                    ma_kho: item.ma_kho,
                    thoi_gian: item.thoi_gian
                });
            }
        });

        const list = Array.from(uniqueMap.values());
        list.sort((a, b) => new Date(b.thoi_gian || 0) - new Date(a.thoi_gian || 0));
        newOrderState.unreturnedExports = list;
        return list;
    } catch (err) {
        console.error('Lỗi tải đơn trưng bày chưa trả:', err);
        return [];
    }
}

// Đóng tất cả custom app droplist trong form Thông Tin
function closeAllNewOrderInfoDropdowns(exceptId = null) {
    ['dropdown-new-nganh', 'dropdown-new-yeu-cau', 'dropdown-new-manx-old'].forEach(id => {
        if (id !== exceptId) {
            const el = document.getElementById(id);
            if (el) el.classList.add('hidden');
        }
    });
}

// Custom App Droplist: NGÀNH (Lấy từ san_pham gồm nganh + phu_trach giống app chính)
function renderNewNganhDropdown(filterText = '') {
    const dd = document.getElementById('dropdown-new-nganh');
    const nganhInput = document.getElementById('new-dh-nganh');
    const maNxInput = document.getElementById('new-dh-ma-nx');
    if (!dd) return;
    closeAllNewOrderInfoDropdowns('dropdown-new-nganh');

    const kw = (filterText || '').toLowerCase().trim();
    const list = (newOrderState.nganhOptions || []).filter(opt =>
        !kw ||
        (opt.nganh || '').toLowerCase().includes(kw) ||
        (opt.phu_trach || '').toLowerCase().includes(kw)
    );

    if (list.length === 0) {
        dd.innerHTML = `<div class="px-2.5 py-2 text-[11px] text-[#556b82]">Không có ngành phù hợp</div>`;
    } else {
        dd.innerHTML = list.map((opt, idx) => `
            <button type="button" class="opt-pick-nganh w-full text-left px-2.5 py-1.5 hover:bg-[#eaf3fc] flex items-center justify-between gap-2 text-xs" data-idx="${idx}">
                <span class="font-mono font-bold text-[#0854a0]">${opt.nganh}</span>
                <span class="text-[10.5px] text-[#556b82] truncate">${opt.phu_trach || ''}</span>
            </button>
        `).join('');

        dd.querySelectorAll('.opt-pick-nganh').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const picked = list[parseInt(btn.dataset.idx, 10)];
                if (picked && nganhInput) {
                    nganhInput.value = picked.nganh;
                    if (!newOrderState.maNxCustomEdited && maNxInput) {
                        maNxInput.value = generateNewMaNxPrefix(newOrderState.loaiDon, picked.nganh);
                        validateNewMaNxDebounced(maNxInput.value);
                    }
                }
                dd.classList.add('hidden');
            });
        });
    }
    dd.classList.remove('hidden');
}

// Custom App Droplist: YÊU CẦU (Lấy từ don_hang.yeu_cau giống app chính)
function renderNewYeuCauDropdown(filterText = '') {
    const dd = document.getElementById('dropdown-new-yeu-cau');
    const yeuCauInput = document.getElementById('new-dh-yeu-cau');
    if (!dd) return;
    closeAllNewOrderInfoDropdowns('dropdown-new-yeu-cau');

    const kw = (filterText || '').toLowerCase().trim();
    const list = (newOrderState.yeuCauOptions || []).filter(opt =>
        !kw || (opt.yeu_cau || '').toLowerCase().includes(kw)
    );

    if (list.length === 0) {
        dd.innerHTML = `<div class="px-2.5 py-2 text-[11px] text-[#556b82]">Không có kết quả</div>`;
    } else {
        dd.innerHTML = list.slice(0, 60).map((opt, idx) => `
            <button type="button" class="opt-pick-yeucau w-full text-left px-2.5 py-1.5 hover:bg-[#eaf3fc] text-xs text-[#1d2d3e] font-medium truncate" data-idx="${idx}">
                ${opt.yeu_cau}
            </button>
        `).join('');

        dd.querySelectorAll('.opt-pick-yeucau').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const picked = list[parseInt(btn.dataset.idx, 10)];
                if (picked && yeuCauInput) {
                    yeuCauInput.value = picked.yeu_cau;
                }
                dd.classList.add('hidden');
            });
        });
    }
    dd.classList.remove('hidden');
}

// Custom App Droplist: MÃ XUẤT CŨ (Dành cho Nhập Trả — chọn sẽ tự nạp danh sách VT với SL = 0!)
async function renderNewMaNxOldDropdown(filterText = '') {
    const dd = document.getElementById('dropdown-new-manx-old');
    if (!dd) return;
    closeAllNewOrderInfoDropdowns('dropdown-new-manx-old');

    dd.innerHTML = `<div class="px-2.5 py-2 text-[11px] text-[#556b82]">Đang tải đơn trưng bày...</div>`;
    dd.classList.remove('hidden');

    const allList = await fetchUnreturnedDisplayExports(false);
    const kw = (filterText || '').toLowerCase().trim();
    const list = allList.filter(i =>
        !kw ||
        (i.ma_nx || '').toLowerCase().includes(kw) ||
        (i.muc_dich || '').toLowerCase().includes(kw) ||
        (i.yeu_cau || '').toLowerCase().includes(kw) ||
        (i.nganh || '').toLowerCase().includes(kw)
    );

    if (list.length === 0) {
        dd.innerHTML = `<div class="px-2.5 py-2 text-[11px] text-[#556b82]">Không có đơn trưng bày chưa trả</div>`;
        return;
    }

    dd.innerHTML = list.map((item, idx) => `
        <button type="button" class="opt-pick-manx-old w-full text-left px-2.5 py-1.5 hover:bg-[#eaf3fc] space-y-0.5" data-idx="${idx}">
            <div class="flex items-center justify-between gap-2">
                <span class="font-mono font-bold text-xs text-[#0854a0]">${item.ma_nx}</span>
                <span class="font-mono text-[10px] text-[#556b82]">${formatIsoToDDMMYYYY(item.thoi_gian)}</span>
            </div>
            <div class="text-[11px] text-[#1d2d3e] truncate">${item.muc_dich || '—'}</div>
            <div class="text-[10px] text-[#556b82] truncate">${item.yeu_cau || '—'}${item.nganh ? ' · ' + item.nganh : ''}</div>
        </button>
    `).join('');

    dd.querySelectorAll('.opt-pick-manx-old').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const selected = list[parseInt(btn.dataset.idx, 10)];
            dd.classList.add('hidden');
            if (!selected) return;
            await loadNhapTraFromExportOrder(selected);
        });
    });
}

// Nạp thông tin + danh sách vật tư (SL = 0, YC = SL đã xuất) khi chọn Mã Xuất Cũ trong Nhập Trả
async function loadNhapTraFromExportOrder(selected) {
    const oldInput = document.getElementById('new-dh-ma-nx-old');
    const ycInput = document.getElementById('new-dh-yeu-cau');
    const nganhInput = document.getElementById('new-dh-nganh');
    const mdInput = document.getElementById('new-dh-muc-dich');
    const maNxInput = document.getElementById('new-dh-ma-nx');

    if (oldInput) oldInput.value = selected.ma_nx || '';
    if (ycInput) ycInput.value = selected.yeu_cau || '';
    if (nganhInput) nganhInput.value = (selected.nganh || '').toUpperCase();
    if (mdInput) mdInput.value = `Nhập trả từ ${selected.ma_nx} - ${selected.muc_dich || ''}`;

    newOrderState.maNxCustomEdited = false;
    if (maNxInput) {
        maNxInput.value = generateNewMaNxPrefix('NhapTra', selected.nganh || '');
        validateNewMaNxDebounced(maNxInput.value);
    }

    showToast(`Đang tải ${selected.ma_nx}`);
    try {
        const { data: ctData, error } = await sb
            .from('chi_tiet')
            .select('*')
            .eq('ma_kho', selected.ma_kho)
            .eq('loai', 'Trưng Bày')
            .order('stt', { ascending: true });
        if (error) throw error;

        const maVachs = (ctData || []).map(c => c.ma_vach).filter(Boolean);
        const tkMap = new Map();
        if (maVachs.length > 0) {
            const { data: tkRows } = await sb.from('ton_kho_update').select('*').in('ma_vach', maVachs);
            (tkRows || []).forEach(t => { if (t.ma_vach) tkMap.set(t.ma_vach, t); });
        }

        // SL ban đầu = 0, quét QR sẽ nhảy SL lên từng cái (1, 2, ... đến đủ YC)
        newOrderState.items = (ctData || []).map((ct, i) => {
            const tk = tkMap.get(ct.ma_vach) || null;
            return {
                uid: `nt-${Date.now()}-${i}`,
                ma_vt: ct.ma_vt || '',
                ma_vach: ct.ma_vach || `${ct.ma_vt || ''}${ct.lot || ''}${ct.date || ''}`,
                ten_vt: ct.ten_vt || '',
                lot: ct.lot || '',
                date: ct.date || '',
                yc_sl: Number(ct.xuat) || 0,
                sl: 0,
                loai: 'Trưng Bày',
                tray: (tk && tk.tray) || '',
                ton_cuoi: tk ? Number(tk.ton_cuoi || 0) : null,
                nganh: (tk && tk.nganh) || ct.nganh || selected.nganh || '',
                phu_trach: (tk && tk.phu_trach) || ct.phu_trach || '',
                isManual: false
            };
        });

        renderNewOrderItems();
        showToast(`Đã nạp ${newOrderState.items.length} mã (SL: 0)`);
    } catch (err) {
        console.error('Lỗi tải vật tư nhập trả:', err);
        showToast('Lỗi tải vật tư: ' + err.message, true);
    }
}

function focusNewOrderScanInput(forceKeyboard = false) {
    const modal = document.getElementById('modal-new-order');
    const scanInput = document.getElementById('input-new-order-scan');
    if (!modal || modal.classList.contains('hidden') || newOrderState.branch !== 'items' || !scanInput) return;

    const camModal = document.getElementById('modal-camera-scanner');
    if (camModal && !camModal.classList.contains('hidden')) return;

    scanInput.setAttribute('inputmode', getScannerInputMode(forceKeyboard));
    try {
        scanInput.focus({ preventScroll: true });
    } catch (e) {
        scanInput.focus();
    }
    moveCaretToEnd(scanInput);
    if (!forceKeyboard) nativeHideKeyboardSoon();
}

// Kiểm tra đủ tất cả trường bắt buộc (*) ở tab Thông Tin trước khi cho chuyển sang Danh Sách VT
function validateNewOrderRequiredInfo(highlightMissing = true) {
    const uiLoai = newOrderState.loaiDon;
    const thoiGianEl = document.getElementById('new-dh-thoi-gian');
    const maNxOldEl = document.getElementById('new-dh-ma-nx-old');
    const nganhEl = document.getElementById('new-dh-nganh');
    const yeuCauEl = document.getElementById('new-dh-yeu-cau');
    const maNxEl = document.getElementById('new-dh-ma-nx');
    const mucDichEl = document.getElementById('new-dh-muc-dich');

    const fail = (el, msg) => {
        if (highlightMissing && el) {
            el.classList.add('ring-2', 'ring-[#bb0000]');
            try { el.focus(); } catch (_) { }
            setTimeout(() => el.classList.remove('ring-2', 'ring-[#bb0000]'), 1600);
        }
        showToast(msg, true);
        return false;
    };

    if (!uiLoai) return fail(null, 'Vui lòng chọn Loại Đơn');
    if (uiLoai === 'NhapTra' && (!(maNxOldEl?.value || '').trim() || !newOrderState.items || newOrderState.items.length === 0)) {
        return fail(maNxOldEl, 'Vui lòng chọn Mã Xuất Cũ');
    }
    if (!(thoiGianEl?.value || '').trim()) return fail(thoiGianEl, 'Vui lòng điền Thời Gian');
    if (!(nganhEl?.value || '').trim()) return fail(nganhEl, 'Vui lòng điền Ngành');
    if (!(yeuCauEl?.value || '').trim()) return fail(yeuCauEl, 'Vui lòng điền Yêu Cầu');
    const maNxVal = (maNxEl?.value || '').trim();
    if (!maNxVal) return fail(maNxEl, 'Vui lòng điền Mã NX');
    if (newOrderState.maNxValid === false) return fail(maNxEl, 'Mã NX bị trùng');
    if (!(mucDichEl?.value || '').trim()) return fail(mucDichEl, 'Vui lòng điền Mục Đích');
    return true;
}

function switchNewOrderBranch(branch, skipValidation = false) {
    if (branch === 'items' && !skipValidation) {
        if (!validateNewOrderRequiredInfo(true)) {
            return;
        }
    }
    newOrderState.branch = branch;
    closeAllNewOrderInfoDropdowns();
    const tabInfo = document.getElementById('tab-new-order-info');
    const tabItems = document.getElementById('tab-new-order-items');
    const panelInfo = document.getElementById('panel-new-order-info');
    const panelItems = document.getElementById('panel-new-order-items');
    const switchBtn = document.getElementById('btn-new-order-switch-branch');

    if (branch === 'items') {
        if (panelInfo) panelInfo.classList.add('hidden');
        if (panelItems) panelItems.classList.remove('hidden');
        if (tabItems) tabItems.className = "py-1 px-2 text-center bg-white text-[#0a6ed1] font-bold border-b-2 border-b-[#0a6ed1] border-l border-l-[#d4dbe2] flex items-center justify-center gap-1";
        if (tabInfo) tabInfo.className = "py-1 px-2 text-center text-[#495c70] hover:bg-white/60 font-semibold border-b-2 border-b-transparent";
        if (switchBtn) {
            switchBtn.title = 'Về Thông Tin';
            switchBtn.innerHTML = `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>`;
        }
        renderNewOrderItems();
        setTimeout(() => focusNewOrderScanInput(), 80);
    } else {
        if (panelInfo) panelInfo.classList.remove('hidden');
        if (panelItems) panelItems.classList.add('hidden');
        if (tabInfo) tabInfo.className = "py-1 px-2 text-center bg-white text-[#0a6ed1] font-bold border-b-2 border-b-[#0a6ed1]";
        if (tabItems) tabItems.className = "py-1 px-2 text-center text-[#495c70] hover:bg-white/60 font-semibold border-b-2 border-b-transparent border-l border-l-[#d4dbe2] flex items-center justify-center gap-1";
        if (switchBtn) {
            switchBtn.title = 'Danh Sách VT';
            switchBtn.innerHTML = `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h10"></path></svg>`;
        }
    }
}

function updateNewOrderLoaiDonUI() {
    const loai = newOrderState.loaiDon;
    const isXuat = loai === 'Xuat';
    const isNhap = loai === 'Nhap';
    const isNhapTra = loai === 'NhapTra';

    const btnXuat = document.getElementById('btn-new-loai-xuat');
    const btnNhap = document.getElementById('btn-new-loai-nhap');
    const btnNhapTra = document.getElementById('btn-new-loai-nhap-tra');
    const loaiHidden = document.getElementById('new-dh-loai-don');
    const wrapOldMaNx = document.getElementById('wrap-new-dh-ma-nx-old');
    const loaiToggleWrap = document.getElementById('new-order-loai-toggle-wrap');
    const addManualBtn = document.getElementById('btn-new-order-add-manual-row');
    const scanInput = document.getElementById('input-new-order-scan');

    if (loaiHidden) loaiHidden.value = loai;
    if (btnXuat) {
        btnXuat.className = isXuat
            ? 'py-1.5 text-center bg-[#0a6ed1] text-white'
            : 'py-1.5 text-center bg-[#f5f7f9] text-[#495c70]';
    }
    if (btnNhap) {
        btnNhap.className = isNhap
            ? 'py-1.5 text-center bg-[#107e3e] text-white border-l border-[#89919a]'
            : 'py-1.5 text-center bg-[#f5f7f9] text-[#495c70] border-l border-[#89919a]';
    }
    if (btnNhapTra) {
        btnNhapTra.className = isNhapTra
            ? 'py-1.5 text-center bg-[#9e5600] text-white border-l border-[#89919a]'
            : 'py-1.5 text-center bg-[#f5f7f9] text-[#495c70] border-l border-[#89919a]';
    }
    if (wrapOldMaNx) wrapOldMaNx.classList.toggle('hidden', !isNhapTra);
    if (loaiToggleWrap) loaiToggleWrap.classList.toggle('hidden', !isXuat);
    if (addManualBtn) addManualBtn.classList.toggle('hidden', !isNhap);
    if (scanInput) {
        scanInput.placeholder = '';
    }
}

function updateNewOrderItemLoaiToggleLabels() {
    const isTb = newOrderState.defaultItemLoai === 'Trưng Bày';
    const lblTh = document.getElementById('lbl-new-loai-th');
    const lblTb = document.getElementById('lbl-new-loai-tb');
    if (lblTh) lblTh.className = !isTb ? 'text-[11px] font-bold text-[#bb0000]' : 'text-[11px] font-semibold text-[#556b82]';
    if (lblTb) lblTb.className = isTb ? 'text-[11px] font-bold text-[#0854a0]' : 'text-[11px] font-semibold text-[#556b82]';
}

function updateNewOrderScanModeUI() {
    const btn = document.getElementById('btn-new-order-scan-mode');
    if (!btn) return;
    const mode = newOrderState.scanStepMode || 'one';
    if (mode === 'box') {
        btn.innerHTML = `<span class="font-mono">+</span><svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/></svg>`;
        btn.title = 'Chế độ: +Hộp (theo quy cách, chạm để đổi -1)';
        btn.className = 'erp-btn shrink-0 h-[30px] min-w-[34px] px-1.5 text-[11px] font-bold text-[#9e5600] border-[#e6b373] bg-[#fff7ed] flex items-center justify-center gap-0.5';
    } else if (mode === 'minus1') {
        btn.innerHTML = `<span class="font-mono">-1</span>`;
        btn.title = 'Chế độ: Trừ -1 (giữ quét — chạm để đổi +1)';
        btn.className = 'erp-btn shrink-0 h-[30px] min-w-[34px] px-1.5 text-[11px] font-bold text-[#bb0000] border-[#e8a8a8] bg-[#fdecec] flex items-center justify-center gap-0.5';
    } else {
        btn.innerHTML = `<span class="font-mono">+1</span>`;
        btn.title = 'Chế độ: +1 (chạm để đổi +Hộp)';
        btn.className = 'erp-btn shrink-0 h-[30px] min-w-[34px] px-1.5 text-[11px] font-bold text-[#0854a0] border-[#8cb9e5] bg-[#eaf3fc] flex items-center justify-center gap-0.5';
    }
}

function getNewOrderBoxStep(sourceItem) {
    if (!sourceItem) return 1;
    let qc = (Number(sourceItem.quy_cach_nho) > 0 ? Number(sourceItem.quy_cach_nho) : 0) || (Number(sourceItem.quy_cach) > 0 ? Number(sourceItem.quy_cach) : 0);
    const normVt = String(sourceItem.ma_vt || '').trim().toUpperCase();
    if (qc <= 0 && normVt) {
        const refTk = (state.tonKhoList || []).find(r => String(r.ma_vt || '').trim().toUpperCase() === normVt && (Number(r.quy_cach_nho) > 0 || Number(r.quy_cach) > 0));
        if (refTk) qc = (Number(refTk.quy_cach_nho) > 0 ? Number(refTk.quy_cach_nho) : Number(refTk.quy_cach)) || 0;
    }
    if (qc <= 0 && normVt) {
        const refSp = (newOrderState.sanPhamList || []).find(s => String(s.ma_vt || '').trim().toUpperCase() === normVt && (Number(s.quy_cach_nho) > 0 || Number(s.quy_cach) > 0));
        if (refSp) qc = (Number(refSp.quy_cach_nho) > 0 ? Number(refSp.quy_cach_nho) : Number(refSp.quy_cach)) || 0;
    }
    return qc > 0 ? qc : 1;
}

function renderNewOrderFilesList() {
    const container = document.getElementById('new-dh-file-list');
    if (!container) return;
    if (!newOrderState.files || newOrderState.files.length === 0) {
        container.innerHTML = '';
        return;
    }
    container.innerHTML = newOrderState.files.map((file, idx) => `
        <div class="flex items-center justify-between bg-[#f5f7f9] border border-[#c1c8d0] px-2 py-1 rounded-[2px] text-[11px]">
            <span class="truncate text-[#1d2d3e] font-medium">${file.name}</span>
            <button type="button" class="btn-remove-new-file text-[#bb0000] font-bold px-1.5 ml-1" data-idx="${idx}">×</button>
        </div>
    `).join('');

    container.querySelectorAll('.btn-remove-new-file').forEach(btn => {
        btn.addEventListener('click', () => {
            const idx = parseInt(btn.dataset.idx, 10);
            newOrderState.files.splice(idx, 1);
            renderNewOrderFilesList();
        });
    });
}

function getNewOrderQrKey(item) {
    if (!item) return '';
    const mv = String(item.ma_vach || '').trim().toUpperCase().replace(/\s+/g, '');
    if (mv) return mv;
    return `${String(item.ma_vt || '').trim()}${String(item.lot || '').trim()}${String(item.date || '').trim()}`.toUpperCase().replace(/\s+/g, '');
}

function getLatestStockForNewOrderItem(item) {
    const key = getNewOrderQrKey(item);
    if (key) {
        const live = (state.tonKhoList || []).find(r => getNewOrderQrKey(r) === key);
        if (live && live.ton_cuoi !== undefined && live.ton_cuoi !== null) {
            return Number(live.ton_cuoi) || 0;
        }
    }
    if (item && item.ton_cuoi !== undefined && item.ton_cuoi !== null) {
        return Number(item.ton_cuoi) || 0;
    }
    return 0;
}

function getTotalNewOrderSlForQr(qrKey, excludeIdx = -1) {
    if (!qrKey) return 0;
    return (newOrderState.items || []).reduce((sum, it, i) => {
        if (i === excludeIdx || !it) return sum;
        if (getNewOrderQrKey(it) === qrKey) {
            return sum + (Number(it.sl) || 0);
        }
        return sum;
    }, 0);
}

// Thêm vật tư vào đơn mới (nếu đã tồn tại cùng mã vạch & loại -> tự tăng SL theo step; Xuất kho chặn cứng hết tồn & vượt tồn)
function addMaterialToNewOrder(sourceItem, isManualNew = false, forcedStep = 1) {
    const step = isManualNew ? 1 : Math.max(1, Number(forcedStep) || 1);
    const maVt = (sourceItem.ma_vt || '').trim();
    const lot = (sourceItem.lot || '').trim();
    const date = (sourceItem.date || '').trim();
    const maVach = (sourceItem.ma_vach || '').trim() || getCodeLotExp(sourceItem) || `${maVt}${lot}${date}`;
    const itemLoai = newOrderState.loaiDon === 'Xuat' ? newOrderState.defaultItemLoai : null;

    // CHẶN CỨNG KHI XUẤT KHO: hết tồn (<= 0) hoặc tổng SL (gồm cả Tiêu hao + Trưng bày cùng QR) vượt tồn kho
    if (newOrderState.loaiDon === 'Xuat' && !isManualNew) {
        const availStock = getLatestStockForNewOrderItem(sourceItem);
        if (availStock <= 0) {
            playErrorSoundAndVibrate();
            showToast(`${maVt || 'Vật tư'}: Hết tồn kho (Tồn: ${availStock}) — không thể xuất!`, true);
            return null;
        }
        const qrKey = getNewOrderQrKey({ ma_vach: maVach, ma_vt: maVt, lot, date });
        const usedSl = getTotalNewOrderSlForQr(qrKey);
        if (usedSl + step > availStock) {
            playErrorSoundAndVibrate();
            showToast(`${maVt || 'Vật tư'}: Quét +${step} vượt tồn kho (${usedSl}/${availStock})!`, true);
            return null;
        }
    }

    // Tự điền Ngành & cập nhật Mã NX nếu ô Ngành đang trống và vật tư có sẵn Ngành
    const nganhInput = document.getElementById('new-dh-nganh');
    if (nganhInput && !nganhInput.value.trim() && sourceItem.nganh) {
        const cleanNganh = removeVietnameseTones(sourceItem.nganh).toUpperCase().trim();
        nganhInput.value = cleanNganh;
        if (!newOrderState.maNxCustomEdited) {
            const maNxInput = document.getElementById('new-dh-ma-nx');
            if (maNxInput) {
                maNxInput.value = generateNewMaNxPrefix(newOrderState.loaiDon, cleanNganh);
                validateNewMaNxDebounced(maNxInput.value);
            }
        }
    }

    if (!isManualNew) {
        const existingIdx = newOrderState.items.findIndex(it => {
            const sameCode = (it.ma_vach && maVach && it.ma_vach.toUpperCase() === maVach.toUpperCase())
                || (!it.ma_vach && it.ma_vt === maVt && it.lot === lot && it.date === date);
            const sameLoai = newOrderState.loaiDon === 'Xuat' ? (it.loai === itemLoai) : true;
            return sameCode && sameLoai;
        });

        if (existingIdx !== -1) {
            const existing = newOrderState.items[existingIdx];
            existing.sl = Number(((Number(existing.sl) || 0) + step).toFixed(4));
            existing.yc_sl = Number(((Number(existing.yc_sl) || 0) + step).toFixed(4));
            playScanStepBeep();
            renderNewOrderItems(existing.uid);
            const stepTag = step > 1 ? ` (+${step})` : '';
            showToast(`${existing.ma_vt}${stepTag} — SL: ${existing.sl}`);
            return existing;
        }
    }

    const newEntry = {
        uid: 'no-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        ma_vt: maVt,
        ma_vach: maVach,
        ten_vt: (sourceItem.ten_vt || '').trim(),
        lot,
        date,
        sl: step,
        yc_sl: step,
        loai: itemLoai,
        tray: (sourceItem.tray || '').trim(),
        ton_cuoi: sourceItem.ton_cuoi !== undefined && sourceItem.ton_cuoi !== null ? Number(sourceItem.ton_cuoi) : null,
        nganh: (sourceItem.nganh || (nganhInput ? nganhInput.value.trim() : '') || '').trim(),
        phu_trach: (sourceItem.phu_trach || '').trim(),
        isManual: isManualNew
    };

    newOrderState.items.push(newEntry);
    if (!isManualNew) {
        playScanStepBeep();
        const stepTag = step > 1 ? ` (+${step})` : '';
        showToast(`${newEntry.ma_vt}${stepTag} — SL: ${newEntry.sl}`);
    }
    renderNewOrderItems(newEntry.uid);
    return newEntry;
}

// Quét mã QR trong đơn mới (+1 | +Hộp | -1):
// - Nhập Trả: khớp mã QR (ma_vach) trong danh sách vật tư của đơn xuất cũ -> tăng/giảm SL (không cho âm)
// - Xuất / Nhập: khớp mã QR tồn tại trong bảng ton_kho; -1 trừ trực tiếp dòng đã có trong đơn (không cho âm)
function handleNewOrderScanCode(rawCode) {
    const code = String(rawCode || '').trim();
    if (!code) return false;
    const norm = code.toUpperCase().replace(/\s+/g, '');
    const normDateUnified = norm.replace(/[\/\-]/g, '.');
    const stepMode = newOrderState.scanStepMode || 'one';
    const isMinus = stepMode === 'minus1';

    // TRƯỜNG HỢP 1: NHẬP TRẢ — Quét nhảy số lượng trên các dòng đã nạp (SL bắt đầu từ 0)
    if (newOrderState.loaiDon === 'NhapTra') {
        if (!newOrderState.items || newOrderState.items.length === 0) {
            playErrorSoundAndVibrate();
            showToast('Chọn Mã Xuất Cũ trước', true);
            return false;
        }

        const matchedExact = newOrderState.items.find(it => {
            const qr = getCodeLotExp(it).toUpperCase().replace(/\s+/g, '');
            const mv = (it.ma_vach || '').toUpperCase().replace(/\s+/g, '');
            return (qr && (qr === norm || qr.replace(/[\/\-]/g, '.') === normDateUnified))
                || (mv && (mv === norm || mv.replace(/[\/\-]/g, '.') === normDateUnified));
        });

        if (!matchedExact) {
            const isBareMaVt = newOrderState.items.some(it => (it.ma_vt || '').toUpperCase().replace(/\s+/g, '') === norm);
            playErrorSoundAndVibrate();
            showToast(isBareMaVt ? 'Thiếu LOT/Date — Quét mã QR' : `Không khớp mã "${code}"`, true);
            return false;
        }

        const currentSl = Number(matchedExact.sl) || 0;
        const targetYc = Number(matchedExact.yc_sl) || 0;

        if (isMinus) {
            if (currentSl <= 0) {
                playErrorSoundAndVibrate();
                renderNewOrderItems(matchedExact.uid);
                showToast(`${matchedExact.ma_vt}: Đã bằng 0 — không cho âm!`, true);
                return false;
            }
            matchedExact.sl = Math.max(0, Number((currentSl - 1).toFixed(4)));
            playMinusScanBeep();
            showToast(`${matchedExact.ma_vt} (-1): ${matchedExact.sl}/${targetYc}`);
            renderNewOrderItems(matchedExact.uid);
            return true;
        }

        const step = stepMode === 'box' ? getNewOrderBoxStep(matchedExact) : 1;
        const nextSl = Number((currentSl + step).toFixed(4));
        if (targetYc > 0 && nextSl > targetYc) {
            playErrorSoundAndVibrate();
            renderNewOrderItems(matchedExact.uid);
            showToast(step > 1 ? `${matchedExact.ma_vt}: Quét +${step} vượt SL (${currentSl}/${targetYc})` : `${matchedExact.ma_vt}: Đã đủ ${currentSl}/${targetYc}`, true);
            return false;
        }

        matchedExact.sl = nextSl;
        const stepTag = step > 1 ? ` (+${step})` : '';
        if (matchedExact.sl >= targetYc && targetYc > 0) {
            playSuccessSoundAndVibrate();
            showToast(`Đủ ${matchedExact.ma_vt}${stepTag}: ${matchedExact.sl}/${targetYc}`);
        } else {
            playScanStepBeep();
            showToast(`${matchedExact.ma_vt}${stepTag}: ${matchedExact.sl}/${targetYc}`);
        }
        renderNewOrderItems(matchedExact.uid);
        return true;
    }

    // TRƯỜNG HỢP 2: XUẤT / NHẬP — Khớp chính xác mã QR (ma_vach / getCodeLotExp) có trong tồn kho (bao gồm cả mã không có LOT/Date mà QR = Mã VT)
    const tonKho = state.tonKhoList || [];
    const qrMatches = tonKho.filter(t => {
        const qr = getCodeLotExp(t).toUpperCase().replace(/\s+/g, '');
        const mv = (t.ma_vach || '').toUpperCase().replace(/\s+/g, '');
        return (qr && (qr === norm || qr.replace(/[\/\-]/g, '.') === normDateUnified))
            || (mv && (mv === norm || mv.replace(/[\/\-]/g, '.') === normDateUnified));
    });
    const matchedQr = qrMatches.find(t => (Number(t.ton_cuoi) || 0) > 0) || qrMatches[0] || null;

    if (!matchedQr && !isMinus) {
        const isOnlyMaVt = tonKho.some(t => (t.ma_vt || '').toUpperCase().replace(/\s+/g, '') === norm);
        playErrorSoundAndVibrate();
        showToast(isOnlyMaVt ? 'Thiếu LOT/Date — Quét mã QR' : `Không có trong tồn kho: "${code}"`, true);
        return false;
    }

    if (isMinus) {
        const itemLoai = newOrderState.loaiDon === 'Xuat' ? newOrderState.defaultItemLoai : null;
        const matchRowPred = (it) => {
            const qr = getCodeLotExp(it).toUpperCase().replace(/\s+/g, '');
            const mv = (it.ma_vach || '').toUpperCase().replace(/\s+/g, '');
            const normKey = matchedQr ? getNewOrderQrKey(matchedQr) : norm;
            return (qr && (qr === norm || qr.replace(/[\/\-]/g, '.') === normDateUnified))
                || (mv && (mv === norm || mv.replace(/[\/\-]/g, '.') === normDateUnified))
                || (normKey && getNewOrderQrKey(it) === normKey);
        };
        const candidates = (newOrderState.items || []).filter(matchRowPred);
        const preferred = (newOrderState.loaiDon === 'Xuat'
            ? candidates.find(it => it.loai === itemLoai && (Number(it.sl) || 0) > 0)
            : null)
            || candidates.find(it => (Number(it.sl) || 0) > 0)
            || candidates[0]
            || null;
        const labelCode = (preferred && preferred.ma_vt) || (matchedQr && matchedQr.ma_vt) || code;
        if (!preferred || (Number(preferred.sl) || 0) <= 0) {
            playErrorSoundAndVibrate();
            if (preferred) renderNewOrderItems(preferred.uid);
            showToast(`${labelCode}: Đã bằng 0 — không cho âm!`, true);
            return false;
        }
        const oldSl = Number(preferred.sl) || 0;
        const nextSl = Math.max(0, Number((oldSl - 1).toFixed(4)));
        preferred.sl = nextSl;
        if (Number(preferred.yc_sl) === oldSl) {
            preferred.yc_sl = nextSl;
        }
        playMinusScanBeep();
        renderNewOrderItems(preferred.uid);
        showToast(`${preferred.ma_vt} (-1) — SL: ${preferred.sl}`);
        return true;
    }

    const step = stepMode === 'box' ? getNewOrderBoxStep(matchedQr) : 1;
    return Boolean(addMaterialToNewOrder(matchedQr, false, step));
}

// Sắp xếp kết quả tìm kiếm vật tư & LOT/Date ĐÚNG nguyên tắc của app chính (don-hang.js)
function sortTonKhoByMainAppRule(items, keyword, currentNganh) {
    const qUpper = (keyword || '').toUpperCase().trim();
    const curNganhLower = (currentNganh || '').toLowerCase().trim();

    return [...items].sort((a, b) => {
        // 1. Ưu tiên trùng ngành của đơn + có tồn kho (ton_cuoi > 0) lên trước
        const aSameNganh = curNganhLower && a.nganh && a.nganh.toLowerCase() === curNganhLower ? 1 : 0;
        const bSameNganh = curNganhLower && b.nganh && b.nganh.toLowerCase() === curNganhLower ? 1 : 0;
        const aHasStock = (Number(a.ton_cuoi) || 0) > 0 ? 1 : 0;
        const bHasStock = (Number(b.ton_cuoi) || 0) > 0 ? 1 : 0;

        // Nếu cùng mã VT -> sắp xếp LOT/Date chuẩn FEFO như openLotSelectorPopover của app chính!
        const sameMaVt = (a.ma_vt || '').toUpperCase() === (b.ma_vt || '').toUpperCase();
        if (sameMaVt) {
            // 1) Có tồn kho lên trước
            if (aHasStock !== bHasStock) return bHasStock - aHasStock;
            // 2) Date gần nhất lên trước (FEFO)
            const dateA = parseDateSortKey(a.date);
            const dateB = parseDateSortKey(b.date);
            if (dateA !== dateB) return dateA < dateB ? -1 : 1;
            // 3) Trùng Date -> ưu tiên SL xuất lớn hơn
            const diffXuat = (Number(b.xuat) || 0) - (Number(a.xuat) || 0);
            if (diffXuat !== 0) return diffXuat;
            return (Number(b.ton_cuoi) || 0) - (Number(a.ton_cuoi) || 0);
        }

        // Khác mã VT -> sắp xếp nhóm mã VT chuẩn quick-search app chính:
        const aRank = (aSameNganh * 2) + aHasStock;
        const bRank = (bSameNganh * 2) + bHasStock;
        if (bRank !== aRank) return bRank - aRank;

        if (qUpper) {
            const aExact = (a.ma_vt || '').toUpperCase() === qUpper ? 1 : 0;
            const bExact = (b.ma_vt || '').toUpperCase() === qUpper ? 1 : 0;
            if (bExact !== aExact) return bExact - aExact;

            const aStarts = (a.ma_vt || '').toUpperCase().startsWith(qUpper) ? 1 : 0;
            const bStarts = (b.ma_vt || '').toUpperCase().startsWith(qUpper) ? 1 : 0;
            if (bStarts !== aStarts) return bStarts - aStarts;
        }

        // Nếu khác mã VT vẫn ưu tiên có tồn kho, FEFO date gần, rồi theo mã VT
        if (aHasStock !== bHasStock) return bHasStock - aHasStock;
        const cmpMaVt = (a.ma_vt || '').localeCompare(b.ma_vt || '');
        if (cmpMaVt !== 0) return cmpMaVt;
        return parseDateSortKey(a.date).localeCompare(parseDateSortKey(b.date));
    });
}

// Render dropdown tìm kiếm thủ công tồn kho / sản phẩm (kèm thông tin & tìm kiếm theo Phụ trách)
function renderNewOrderSearchDropdown(keyword) {
    const dropdown = document.getElementById('new-order-search-dropdown');
    if (!dropdown) return;
    const kw = (keyword || '').trim();

    // Chế độ Nhập Trả chỉ quét QR khớp danh sách đơn cũ, không tìm thêm hàng ngoài
    if (!kw || newOrderState.loaiDon === 'NhapTra') {
        dropdown.classList.add('hidden');
        dropdown.innerHTML = '';
        return;
    }

    const isXuat = newOrderState.loaiDon === 'Xuat';
    const currentNganh = (document.getElementById('new-dh-nganh')?.value || '').trim();

    const spMetaMap = new Map();
    (newOrderState.sanPhamList || []).forEach(sp => {
        const key = String(sp.ma_vt || '').trim().toUpperCase();
        if (key && !spMetaMap.has(key)) spMetaMap.set(key, sp);
    });
    const resolvePhuTrach = (item) => {
        const direct = String(item?.phu_trach || '').trim();
        if (direct) return direct;
        const sp = spMetaMap.get(String(item?.ma_vt || '').trim().toUpperCase());
        return String(sp?.phu_trach || '').trim();
    };

    const tonKhoMatches = (state.tonKhoList || [])
        .map(item => {
            const pt = resolvePhuTrach(item);
            return pt && !item.phu_trach ? { ...item, phu_trach: pt } : item;
        })
        .filter(item => matchesFullTextSearch([
            item.ma_vt,
            item.ten_vt,
            item.lot,
            item.tray,
            item.ma_vach,
            item.phu_trach,
            item.nganh
        ], kw));

    const sortedMatches = sortTonKhoByMainAppRule(tonKhoMatches, kw, currentNganh);
    let results = sortedMatches.slice(0, 30);

    // Khi Nhập, nếu không đủ kết quả trong tồn kho thì bổ sung thêm từ danh mục san_pham
    if (!isXuat && results.length < 20 && newOrderState.sanPhamList.length > 0) {
        const existingMaVts = new Set(results.map(r => r.ma_vt));
        const spMatches = newOrderState.sanPhamList
            .filter(sp => !existingMaVts.has(sp.ma_vt) && matchesFullTextSearch([
                sp.ma_vt,
                sp.ten_vt,
                sp.phu_trach,
                sp.nganh
            ], kw))
            .slice(0, 10)
            .map(sp => ({
                ma_vt: sp.ma_vt,
                ten_vt: sp.ten_vt || '',
                lot: '',
                date: '',
                ma_vach: '',
                tray: '',
                ton_cuoi: 0,
                nhap: 0,
                xuat: 0,
                nganh: sp.nganh || '',
                phu_trach: sp.phu_trach || '',
                fromCatalog: true
            }));
        results = results.concat(spMatches);
    }

    if (results.length === 0) {
        dropdown.innerHTML = `<div class="p-2.5 text-center text-xs text-[#556b82]">Không tìm thấy vật tư</div>`;
        dropdown.classList.remove('hidden');
        return;
    }

    dropdown.innerHTML = results.map((item, idx) => {
        const isOut = (Number(item.ton_cuoi) || 0) <= 0;
        const status = item.tinh_trang || calculateTinhTrangFromDateLocal(item.date);
        const dateColor = status === 'Hết hạn sử dụng' ? 'text-[#bb0000] font-bold' : (status === 'Cận date' ? 'text-[#9e5600] font-bold' : 'text-[#1d2d3e]');
        const phuTrach = String(item.phu_trach || '').trim();
        return `
            <button type="button" class="new-order-search-pick w-full text-left px-2.5 py-1.5 hover:bg-[#eaf3fc] flex items-center justify-between gap-2" data-idx="${idx}">
                <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="font-mono font-bold text-xs text-[#0854a0]">${escapeHtmlAttr(item.ma_vt || '—')}</span>
                        ${item.tray ? `<span class="bg-[#eef2f5] text-[#354a5f] font-mono text-[9.5px] px-1 rounded-[2px] border border-[#bfc7ce]">${escapeHtmlAttr(item.tray)}</span>` : ''}
                        ${item.fromCatalog ? `<span class="bg-[#fdf4e7] text-[#9e5600] text-[9.5px] px-1 rounded-[2px] border border-[#e0c097]">Danh mục</span>` : ''}
                    </div>
                    <div class="text-[11px] text-[#1d2d3e] truncate">${escapeHtmlAttr(item.ten_vt || '—')}</div>
                    <div class="text-[10px] font-mono text-[#556b82] flex items-center gap-x-2 gap-y-0.5 flex-wrap">
                        <span>LOT:<strong class="text-[#1d2d3e]">${escapeHtmlAttr(formatLotDisplay(item.lot, 6))}</strong></span>
                        <span class="${dateColor}">HSD:${escapeHtmlAttr(item.date || '—')}</span>
                        ${!item.fromCatalog ? `<span>N:${item.nhap || 0} X:${item.xuat || 0}</span>` : ''}
                        ${phuTrach ? `<span class="font-sans font-semibold text-[#0854a0]">PT: ${escapeHtmlAttr(phuTrach)}</span>` : ''}
                    </div>
                </div>
                <span class="font-mono text-[11px] font-bold shrink-0 ${isOut ? 'text-[#bb0000]' : 'text-[#107e3e]'}">Tồn:${item.ton_cuoi ?? 0}</span>
            </button>
        `;
    }).join('');

    dropdown.classList.remove('hidden');

    dropdown.querySelectorAll('.new-order-search-pick').forEach(btn => {
        btn.addEventListener('click', () => {
            const idx = parseInt(btn.dataset.idx, 10);
            const picked = results[idx];
            if (picked) {
                addMaterialToNewOrder(picked, !!picked.fromCatalog);
            }
            const scanInput = document.getElementById('input-new-order-scan');
            if (scanInput) scanInput.value = '';
            dropdown.classList.add('hidden');
            setTimeout(() => focusNewOrderScanInput(), 50);
        });
    });
}

// Render danh sách vật tư trong đơn mới
function renderNewOrderItems(highlightUid = null) {
    const listEl = document.getElementById('new-order-items-list');
    const tabCountEl = document.getElementById('new-order-items-tab-count');
    const summaryEl = document.getElementById('new-order-items-summary');
    if (!listEl) return;

    const items = newOrderState.items || [];
    const totalSl = items.reduce((sum, it) => sum + (Number(it.sl) || 0), 0);
    const totalYc = items.reduce((sum, it) => sum + (Number(it.yc_sl) || 0), 0);
    if (tabCountEl) tabCountEl.textContent = items.length;
    if (summaryEl) {
        summaryEl.textContent = newOrderState.loaiDon === 'NhapTra'
            ? `${items.length} mã · Quét: ${totalSl}/${totalYc}`
            : `${items.length} mã · SL: ${totalSl}`;
    }
    renderQuickViewsStrip();
    updateHomeTilesUI();

    if (items.length === 0) {
        listEl.innerHTML = `<div class="py-10 px-4 text-center text-xs text-[#556b82]">${newOrderState.loaiDon === 'NhapTra' ? 'Chọn Mã Xuất Cũ ở tab Thông Tin' : 'Chưa có vật tư'}</div>`;
        return;
    }

    const isXuat = newOrderState.loaiDon === 'Xuat';
    const isNhap = newOrderState.loaiDon === 'Nhap';
    const isNhapTra = newOrderState.loaiDon === 'NhapTra';

    listEl.innerHTML = items.map((item, idx) => {
        const isTb = item.loai === 'Trưng Bày';
        const slNum = Number(item.sl) || 0;
        const ycNum = Number(item.yc_sl) || 0;
        const isNhapTraDone = isNhapTra && ycNum > 0 && slNum === ycNum;
        const liveStock = isXuat ? getLatestStockForNewOrderItem(item) : item.ton_cuoi;
        if (isXuat) item.ton_cuoi = liveStock;
        const totalQrSl = isXuat ? getTotalNewOrderSlForQr(getNewOrderQrKey(item)) : slNum;
        const overStock = isXuat && (liveStock <= 0 || totalQrSl > liveStock);

        const rowBg = isNhapTraDone
            ? 'bg-[#f1faf4]'
            : (idx % 2 === 1 ? 'bg-[#f7f9fa]' : 'bg-white');

        const loaiToggleHtml = isXuat ? `
            <button type="button" class="btn-row-toggle-loai text-[9.5px] font-bold px-1 py-0 leading-4 rounded-[2px] border cursor-pointer shrink-0 ${isTb ? 'bg-[#eaf3fc] text-[#0854a0] border-[#9ec5eb]' : 'bg-[#fdecec] text-[#bb0000] border-[#e8a8a8]'}" data-idx="${idx}" title="${isTb ? 'Trưng bày (bấm để đổi)' : 'Tiêu hao (bấm để đổi)'}">
                ${isTb ? 'TB' : 'TH'}
            </button>
        ` : (isNhapTra ? `
            <span class="font-mono text-[9.5px] font-bold px-1 py-0 leading-4 rounded-[2px] border shrink-0 ${isNhapTraDone ? 'bg-[#eef8f1] text-[#107e3e] border-[#a7d7b8]' : 'bg-[#eaf3fc] text-[#0854a0] border-[#b9d6f2]'}">
                ${isNhapTraDone ? '✓ ' : ''}${slNum}/${ycNum}
            </span>
        ` : '');

        const hasStockVal = item.ton_cuoi !== null && item.ton_cuoi !== undefined;
        const tonDisplayHtml = hasStockVal
            ? `<span class="font-mono text-[10px] shrink-0 ${isXuat ? (overStock ? 'text-[#bb0000] font-bold' : 'text-[#107e3e] font-semibold') : 'text-[#556b82]'}">Tồn:${item.ton_cuoi}</span>`
            : '';

        const nhapEditableHtml = isNhap ? `
            <div class="grid grid-cols-3 gap-1 pt-0.5">
                <input type="text" class="inp-new-item-lot erp-input text-[10.5px] font-mono px-1 py-0.5" data-idx="${idx}" value="${escapeHtmlAttr(item.lot || '')}" placeholder="LOT">
                <input type="text" class="inp-new-item-date erp-input text-[10.5px] font-mono px-1 py-0.5" data-idx="${idx}" value="${escapeHtmlAttr(item.date || '')}" placeholder="DD/MM/YYYY">
                <input type="text" class="inp-new-item-tray erp-input text-[10.5px] font-mono px-1 py-0.5" data-idx="${idx}" value="${escapeHtmlAttr(item.tray || '')}" placeholder="Khay">
            </div>
        ` : '';

        const maVtDisplayHtml = item.isManual && !item.ma_vt
            ? `<input type="text" class="inp-new-item-mavt erp-input text-[11px] font-mono font-bold text-[#0854a0] px-1 py-0 w-24 min-w-0" data-idx="${idx}" value="${escapeHtmlAttr(item.ma_vt || '')}" placeholder="Mã VT">`
            : `<span class="font-mono font-bold text-[11px] text-[#0854a0] truncate">${escapeHtmlAttr(item.ma_vt || '—')}</span>`;

        return `
            <div class="new-order-item-row px-2 py-1.5 ${rowBg} space-y-0.5" data-uid="${item.uid}">
                <!-- Hàng 1: STT · Mã VT · Loại viết tắt (TH/TB) · Tồn (+ xóa) -->
                <div class="flex items-center justify-between gap-1">
                    <div class="flex items-center gap-1 min-w-0 flex-1">
                        <span class="text-[10px] text-[#556b82] font-mono font-bold shrink-0">${String(idx + 1).padStart(2, '0')}.</span>
                        ${maVtDisplayHtml}
                        ${loaiToggleHtml}
                    </div>
                    <div class="flex items-center gap-1 shrink-0">
                        ${tonDisplayHtml}
                        ${!isNhapTra ? `<button type="button" class="btn-new-item-remove text-[#556b82] hover:text-[#bb0000] px-0.5 leading-none font-bold text-sm shrink-0" data-idx="${idx}" title="Xóa dòng">×</button>` : ''}
                    </div>
                </div>

                <!-- Hàng 2: Tên VT -->
                <div class="text-[10.5px] text-[#1d2d3e] truncate leading-tight">${escapeHtmlAttr(item.ten_vt || '—')}</div>

                <!-- Hàng 3: LOT · Date · 2 ô SL (YC / SL, bỏ dấu + -) -->
                <div class="flex items-center justify-between gap-1.5 pt-0.5">
                    <div class="flex items-center gap-1.5 text-[10px] font-mono text-[#556b82] min-w-0 truncate">
                        ${!isNhap ? `<span class="truncate">LOT:<strong class="text-[#1d2d3e]">${escapeHtmlAttr(formatLotDisplay(item.lot, 5))}</strong></span><span class="shrink-0 text-[#1d2d3e] font-semibold">${escapeHtmlAttr(item.date || '—')}</span>` : `<span class="text-[9.5px] text-[#556b82]">LOT / HSD</span>`}
                    </div>

                    <div class="flex items-center gap-1 shrink-0">
                        <span class="text-[9.5px] font-mono text-[#556b82]">YC</span>
                        <input type="number" inputmode="numeric" min="0" ${isNhapTra ? 'readonly' : ''} class="inp-new-item-yc erp-input w-9 text-center text-[11px] font-mono py-0.5 px-0.5 leading-tight ${isNhapTra ? 'bg-[#eff2f5] text-[#556b82]' : ''}" data-idx="${idx}" value="${ycNum}" title="SL yêu cầu">
                        <span class="text-[9.5px] font-mono text-[#556b82]">SL</span>
                        <input type="number" inputmode="numeric" min="0" class="inp-new-item-sl erp-input w-9 text-center text-[11px] font-mono font-bold ${isNhapTraDone ? 'text-[#107e3e]' : 'text-[#0854a0]'} py-0.5 px-0.5 leading-tight" data-idx="${idx}" value="${slNum}" title="SL thực tế">
                    </div>
                </div>
                ${nhapEditableHtml}
            </div>
        `;
    }).join('');

    // Wire events
    listEl.querySelectorAll('.btn-new-item-remove').forEach(btn => {
        btn.addEventListener('click', () => {
            const idx = parseInt(btn.dataset.idx, 10);
            newOrderState.items.splice(idx, 1);
            renderNewOrderItems();
        });
    });

    listEl.querySelectorAll('.btn-row-toggle-loai').forEach(btn => {
        btn.addEventListener('click', () => {
            const idx = parseInt(btn.dataset.idx, 10);
            const it = newOrderState.items[idx];
            if (!it) return;
            it.loai = it.loai === 'Trưng Bày' ? 'Tiêu Hao' : 'Trưng Bày';
            renderNewOrderItems();
        });
    });

    listEl.querySelectorAll('.inp-new-item-sl').forEach(inp => {
        inp.addEventListener('focus', () => { try { inp.select(); } catch (_) { } });
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); } });
        inp.addEventListener('change', () => {
            const idx = parseInt(inp.dataset.idx, 10);
            const it = newOrderState.items[idx];
            if (!it) return;
            const oldSl = Number(it.sl) || 0;
            let val = Math.max(0, parseFloat(inp.value) || 0);
            if (isXuat) {
                const availStock = getLatestStockForNewOrderItem(it);
                const otherSl = getTotalNewOrderSlForQr(getNewOrderQrKey(it), idx);
                const maxForRow = Math.max(0, availStock - otherSl);
                if (val > maxForRow) {
                    val = maxForRow;
                    playErrorSoundAndVibrate();
                    showToast(availStock <= 0
                        ? `${it.ma_vt}: Hết tồn kho (Tồn: ${availStock})!`
                        : `${it.ma_vt}: Chỉ xuất tối đa ${maxForRow} (Tồn: ${availStock})!`, true);
                }
            }
            if (!isNhapTra && Number(it.yc_sl) === oldSl) it.yc_sl = val;
            it.sl = val;
            renderNewOrderItems();
        });
    });

    listEl.querySelectorAll('.inp-new-item-yc').forEach(inp => {
        inp.addEventListener('focus', () => { if (!isNhapTra) { try { inp.select(); } catch (_) { } } });
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); } });
        inp.addEventListener('change', () => {
            if (isNhapTra) return;
            const idx = parseInt(inp.dataset.idx, 10);
            const it = newOrderState.items[idx];
            if (!it) return;
            it.yc_sl = Math.max(0, parseFloat(inp.value) || 0);
        });
    });

    listEl.querySelectorAll('.inp-new-item-mavt').forEach(inp => {
        inp.addEventListener('change', () => {
            const idx = parseInt(inp.dataset.idx, 10);
            const it = newOrderState.items[idx];
            if (!it) return;
            it.ma_vt = inp.value.trim().toUpperCase();
            it.ma_vach = `${it.ma_vt}${it.lot || ''}${it.date || ''}`;
        });
    });

    listEl.querySelectorAll('.inp-new-item-lot').forEach(inp => {
        inp.addEventListener('input', () => {
            const idx = parseInt(inp.dataset.idx, 10);
            const it = newOrderState.items[idx];
            if (!it) return;
            it.lot = inp.value.trim();
            it.ma_vach = `${it.ma_vt || ''}${it.lot}${it.date || ''}`;
        });
    });

    listEl.querySelectorAll('.inp-new-item-date').forEach(inp => {
        inp.addEventListener('input', () => {
            const idx = parseInt(inp.dataset.idx, 10);
            const it = newOrderState.items[idx];
            if (!it) return;
            it.date = inp.value.trim();
            it.ma_vach = `${it.ma_vt || ''}${it.lot || ''}${it.date}`;
        });
    });

    listEl.querySelectorAll('.inp-new-item-tray').forEach(inp => {
        inp.addEventListener('input', () => {
            const idx = parseInt(inp.dataset.idx, 10);
            const it = newOrderState.items[idx];
            if (!it) return;
            it.tray = inp.value.trim();
        });
    });

    if (highlightUid) {
        setTimeout(() => {
            const row = listEl.querySelector(`.new-order-item-row[data-uid="${highlightUid}"]`);
            if (row) {
                row.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                row.classList.add('ring-2', 'ring-[#0a6ed1]');
                setTimeout(() => row.classList.remove('ring-2', 'ring-[#0a6ed1]'), 900);
            }
        }, 30);
    }
}

async function openNewOrderModal(forceReset = false) {
    const modal = document.getElementById('modal-new-order');
    if (!modal) return;

    // Giữ nguyên toàn bộ nháp đang soạn nếu người dùng quay lại từ Trang Chủ / View nhanh khác
    if (newOrderState.initialized && !forceReset) {
        modal.classList.remove('hidden');
        updateNewOrderScanModeUI();
        switchNewOrderBranch(newOrderState.branch || 'info', true);
        renderNewOrderItems();
        return;
    }

    newOrderState.initialized = true;
    newOrderState.branch = 'info';
    newOrderState.loaiDon = 'Xuat';
    newOrderState.defaultItemLoai = 'Tiêu Hao';
    newOrderState.scanStepMode = 'one';
    updateNewOrderScanModeUI();
    newOrderState.items = [];
    newOrderState.files = [];
    newOrderState.unreturnedExports = null;
    newOrderState.maKhoValid = true;
    newOrderState.maNxValid = true;
    newOrderState.maNxCustomEdited = false;
    newOrderState.isSaving = false;

    const todayStr = new Date().toISOString().split('T')[0];
    const thoiGianEl = document.getElementById('new-dh-thoi-gian');
    const nganhEl = document.getElementById('new-dh-nganh');
    const yeuCauEl = document.getElementById('new-dh-yeu-cau');
    const maNxOldEl = document.getElementById('new-dh-ma-nx-old');
    const maNxEl = document.getElementById('new-dh-ma-nx');
    const mucDichEl = document.getElementById('new-dh-muc-dich');
    const ghiChuEl = document.getElementById('new-dh-ghi-chu');
    const maNxStatus = document.getElementById('new-dh-ma-nx-status');
    const toggleItemLoai = document.getElementById('toggle-new-order-item-loai');
    const scanInput = document.getElementById('input-new-order-scan');
    const dropdown = document.getElementById('new-order-search-dropdown');

    if (thoiGianEl) thoiGianEl.value = todayStr;
    if (nganhEl) nganhEl.value = '';
    if (yeuCauEl) yeuCauEl.value = '';
    if (maNxOldEl) maNxOldEl.value = '';
    if (maNxEl) maNxEl.value = generateNewMaNxPrefix('Xuat', '');
    if (mucDichEl) mucDichEl.value = '';
    if (ghiChuEl) ghiChuEl.value = '';
    if (maNxStatus) maNxStatus.textContent = '';
    if (toggleItemLoai) toggleItemLoai.checked = false;
    if (scanInput) scanInput.value = '';
    if (dropdown) dropdown.classList.add('hidden');
    closeAllNewOrderInfoDropdowns();

    updateNewOrderLoaiDonUI();
    updateNewOrderItemLoaiToggleLabels();
    renderNewOrderFilesList();
    renderNewOrderItems();
    switchNewOrderBranch('info');

    modal.classList.remove('hidden');

    generateUniqueNewMaKho('Xuat');

    // Tải ĐẦY ĐỦ dữ liệu phân trang (tránh giới hạn 1000 dòng của Supabase) cho droplist Ngành & Yêu Cầu giống 100% app chính
    try {
        const fetchAllPaged = async (table, selectCols, applyFilter = null) => {
            let rows = [];
            let from = 0;
            const step = 1000;
            while (true) {
                let q = sb.from(table).select(selectCols).range(from, from + step - 1);
                if (typeof applyFilter === 'function') q = applyFilter(q);
                const { data, error } = await q;
                if (error || !data || data.length === 0) break;
                rows = rows.concat(data);
                if (data.length < step) break;
                from += step;
            }
            return rows;
        };

        const [allSp, allDh] = await Promise.all([
            fetchAllPaged('san_pham', 'ma_vt, ten_vt, nganh, phu_trach'),
            fetchAllPaged('don_hang', 'nganh, yeu_cau')
        ]);

        if (allSp.length > 0) {
            newOrderState.sanPhamList = allSp;
        }

        const nganhMap = new Map();
        const addNganh = (ng, pt = '') => {
            const cleanNg = String(ng || '').trim();
            if (!cleanNg) return;
            const key = cleanNg.toUpperCase();
            if (!nganhMap.has(key)) {
                nganhMap.set(key, { nganh: cleanNg, phu_trach: String(pt || '').trim() });
            } else if (!nganhMap.get(key).phu_trach && pt) {
                nganhMap.get(key).phu_trach = String(pt || '').trim();
            }
        };

        allSp.forEach(item => addNganh(item.nganh, item.phu_trach));
        (state.tonKhoList || []).forEach(item => addNganh(item.nganh, item.phu_trach));
        allDh.forEach(item => addNganh(item.nganh, ''));
        (state.donHangList || []).forEach(item => addNganh(item.nganh, ''));

        newOrderState.nganhOptions = Array.from(nganhMap.values())
            .sort((a, b) => a.nganh.localeCompare(b.nganh, 'vi'));

        const ycSet = new Set();
        allDh.forEach(r => {
            const y = String(r.yeu_cau || '').trim();
            if (y) ycSet.add(y);
        });
        (state.donHangList || []).forEach(r => {
            const y = String(r.yeu_cau || '').trim();
            if (y) ycSet.add(y);
        });
        newOrderState.yeuCauOptions = Array.from(ycSet)
            .sort((a, b) => a.localeCompare(b, 'vi'))
            .map(name => ({ yeu_cau: name }));
    } catch (err) {
        console.warn('Lỗi tải droplist đơn mới:', err);
    }
}

async function handleSaveNewOrder() {
    if (newOrderState.isSaving) return;

    const thoi_gian = (document.getElementById('new-dh-thoi-gian')?.value || '').trim();
    const uiLoai = newOrderState.loaiDon;
    const dbLoai = getEffectiveDbLoai(uiLoai);
    const nganh = (document.getElementById('new-dh-nganh')?.value || '').trim();
    const yeu_cau = (document.getElementById('new-dh-yeu-cau')?.value || '').trim();
    const ma_kho = (document.getElementById('new-dh-ma-kho')?.value || '').trim();
    const ma_nx = (document.getElementById('new-dh-ma-nx')?.value || '').trim();
    const muc_dich = (document.getElementById('new-dh-muc-dich')?.value || '').trim();
    const ghi_chu = (document.getElementById('new-dh-ghi-chu')?.value || '').trim();

    if (!thoi_gian || !uiLoai || !nganh || !yeu_cau || !ma_nx || !muc_dich) {
        switchNewOrderBranch('info');
        showToast('Điền đủ các trường bắt buộc (*)', true);
        return;
    }

    if (!ma_kho || !newOrderState.maKhoValid) {
        switchNewOrderBranch('info');
        showToast('Mã Kho chưa hợp lệ', true);
        return;
    }

    if (!newOrderState.maNxValid) {
        switchNewOrderBranch('info');
        showToast('Mã NX bị trùng', true);
        return;
    }

    if (!ma_nx.endsWith('-') && (ghi_chu.includes('... Kiện') || ghi_chu.includes('...Kiện'))) {
        switchNewOrderBranch('info');
        showToast('Điền số kiện trong Ghi Chú', true);
        return;
    }

    if (uiLoai === 'NhapTra') {
        if (!newOrderState.items || newOrderState.items.length === 0) {
            switchNewOrderBranch('info');
            showToast('Chọn Mã Xuất Cũ', true);
            return;
        }
        const hasMismatch = newOrderState.items.some(it => (Number(it.sl) || 0) !== (Number(it.yc_sl) || 0));
        if (hasMismatch) {
            switchNewOrderBranch('items');
            showToast('Nhập trả: SL phải bằng YC', true);
            return;
        }
    }

    if (!ma_nx.endsWith('-') && (ghi_chu.includes('... Kiện') || ghi_chu.includes('...Kiện'))) {
        switchNewOrderBranch('info');
        showToast('Điền số kiện trong Ghi Chú', true);
        return;
    }

    if (uiLoai === 'NhapTra') {
        if (!newOrderState.items || newOrderState.items.length === 0) {
            switchNewOrderBranch('info');
            showToast('Chọn Mã Xuất Cũ', true);
            return;
        }
        const hasMismatch = newOrderState.items.some(it => (Number(it.sl) || 0) !== (Number(it.yc_sl) || 0));
        if (hasMismatch) {
            switchNewOrderBranch('items');
            showToast('Nhập trả: SL phải bằng YC', true);
            return;
        }
    }

    const validItems = (newOrderState.items || []).filter(it => it && it.ma_vt && (Number(it.sl) || 0) > 0);
    if (validItems.length === 0) {
        switchNewOrderBranch('items');
        showToast('Cần ít nhất 1 vật tư', true);
        return;
    }

    // CHẶN LẦN CUỐI KHI LƯU ĐƠN XUẤT: không cho lưu nếu bất kỳ mã QR nào hết tồn (<= 0) hoặc tổng SL (Tiêu hao + Trưng bày) vượt tồn kho
    if (uiLoai === 'Xuat') {
        const groupedByQr = new Map();
        validItems.forEach(it => {
            const k = getNewOrderQrKey(it) || it.uid;
            if (!groupedByQr.has(k)) {
                groupedByQr.set(k, { sample: it, totalSl: 0 });
            }
            groupedByQr.get(k).totalSl += Number(it.sl) || 0;
        });

        for (const { sample, totalSl } of groupedByQr.values()) {
            const availStock = getLatestStockForNewOrderItem(sample);
            if (availStock <= 0) {
                switchNewOrderBranch('items');
                renderNewOrderItems(sample.uid);
                playErrorSoundAndVibrate();
                showToast(`Không thể lưu: ${sample.ma_vt} hết tồn kho (Tồn: ${availStock})!`, true);
                return;
            }
            if (totalSl > availStock) {
                switchNewOrderBranch('items');
                renderNewOrderItems(sample.uid);
                playErrorSoundAndVibrate();
                showToast(`Không thể lưu: ${sample.ma_vt} vượt tồn (${totalSl}/${availStock})!`, true);
                return;
            }
        }
    }

    const saveBtn = document.getElementById('btn-save-new-order');
    newOrderState.isSaving = true;
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.innerHTML = `<span class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin inline-block"></span>`;
    }

    try {
        const uploadedUrls = [];
        if (newOrderState.files.length > 0) {
            const baseTs = Date.now();
            for (let fi = 0; fi < newOrderState.files.length; fi++) {
                const file = newOrderState.files[fi];
                const safeName = sanitizeNewOrderFileName(file.name);
                const filePath = `${ma_kho}/${baseTs + fi}-${safeName}`;
                const { data: upData, error: upErr } = await sb.storage.from('file_don_hang').upload(filePath, file);
                if (upErr) throw new Error('Lỗi tải file: ' + upErr.message);
                const { data: urlData } = sb.storage.from('file_don_hang').getPublicUrl(upData.path);
                if (urlData?.publicUrl) {
                    const cleanBase = String(urlData.publicUrl).split('?')[0];
                    const origName = String(file.name || '').trim();
                    uploadedUrls.push(origName ? `${cleanBase}?name=${encodeURIComponent(origName)}` : cleanBase);
                }
            }
        }

        const orderCreatedAt = new Date().toISOString();
        const donHangData = {
            ma_kho,
            thoi_gian,
            created_at: orderCreatedAt,
            ma_nx,
            yeu_cau,
            nganh,
            muc_dich,
            ghi_chu,
            file: uploadedUrls
        };

        const { error: dhErr } = await sb.from('don_hang').insert(donHangData);
        if (dhErr) throw dhErr;

        // Tự động bổ sung LOT mới vào ton_kho nếu chưa tồn tại
        const allMaVachs = [...new Set(validItems.map(i => i.ma_vach).filter(Boolean))];
        if (allMaVachs.length > 0) {
            const { data: existingRows } = await sb.from('ton_kho').select('ma_vach').in('ma_vach', allMaVachs);
            const existingSet = new Set((existingRows || []).map(r => r.ma_vach));
            const newTonKhoRows = [];

            for (const item of validItems) {
                if (!item.ma_vach || existingSet.has(item.ma_vach)) continue;
                existingSet.add(item.ma_vach);

                let tenVt = item.ten_vt || '';
                let phuTrach = item.phu_trach || '';
                let itemNganh = item.nganh || nganh || '';
                if (!tenVt || !phuTrach) {
                    const sp = (newOrderState.sanPhamList || []).find(s => s.ma_vt === item.ma_vt);
                    if (sp) {
                        if (!tenVt) tenVt = sp.ten_vt || '';
                        if (!phuTrach) phuTrach = sp.phu_trach || '';
                        if (!itemNganh) itemNganh = sp.nganh || itemNganh;
                    }
                }

                newTonKhoRows.push({
                    ma_vach: item.ma_vach,
                    ma_vt: item.ma_vt,
                    ten_vt: tenVt,
                    lot: item.lot || '',
                    date: item.date || '',
                    ton_dau: 0,
                    nhap: 0,
                    xuat: 0,
                    ton_cuoi: 0,
                    tinh_trang: calculateTinhTrangFromDateLocal(item.date),
                    tray: item.tray || '',
                    nganh: itemNganh,
                    phu_trach: phuTrach,
                    note: ''
                });
            }

            if (newTonKhoRows.length > 0) {
                await sb.from('ton_kho').upsert(newTonKhoRows, { onConflict: 'ma_vach', ignoreDuplicates: true });
            }
        }

        // Insert bảng chi_tiet (đúng 100% schema app chính)
        const chiTietRows = validItems.map((item, idx) => {
            const slVal = parseFloat(item.sl) || 0;
            const ycVal = parseFloat(item.yc_sl) || slVal;
            return {
                stt: idx + 1,
                id: crypto.randomUUID(),
                ma_kho,
                thoi_gian,
                created_at: orderCreatedAt,
                ma_nx,
                ma_vt: item.ma_vt,
                ma_vach: item.ma_vach || `${item.ma_vt}${item.lot || ''}${item.date || ''}`,
                ten_vt: item.ten_vt || '',
                lot: item.lot || '',
                date: item.date || '',
                yc_sl: ycVal,
                nhap: dbLoai === 'Nhap' ? slVal : 0,
                xuat: dbLoai === 'Xuat' ? slVal : 0,
                loai: dbLoai === 'Xuat' ? (item.loai || 'Tiêu Hao') : null,
                yeu_cau,
                muc_dich,
                nganh: item.nganh || nganh,
                phu_trach: item.phu_trach || ''
            };
        });

        const { error: ctErr } = await sb.from('chi_tiet').insert(chiTietRows);
        if (ctErr) throw ctErr;

        if (dbLoai === 'Nhap') {
            const trayUpdates = validItems
                .filter(it => it.ma_vach && it.tray)
                .map(it => sb.from('ton_kho').update({ tray: it.tray }).eq('ma_vach', it.ma_vach));
            if (trayUpdates.length > 0) await Promise.all(trayUpdates);
        }

        newOrderState.initialized = false;
        newOrderState.items = [];
        newOrderState.files = [];
        playSuccessSoundAndVibrate();
        showToast(`Đã tạo ${ma_nx}`);

        await Promise.all([fetchDonHangData(), fetchTonKhoData()]);
        state.isViewingOrderDetail = false;
        state.activeOrderDh = null;
        navigateToView('don-hang');
        openOrderDetailView(ma_kho);
    } catch (err) {
        console.error('Lỗi tạo đơn mới:', err);
        showToast(err.code === '23505' ? 'Trùng Mã Kho / Mã NX' : ('Lỗi: ' + err.message), true);
    } finally {
        newOrderState.isSaving = false;
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.innerHTML = getSaveFloppyIconSvg('w-4 h-4');
        }
    }
}

function initNewOrderModal() {
    const openBtn = document.getElementById('btn-open-new-order');
    const modal = document.getElementById('modal-new-order');
    const closeBtn = document.getElementById('btn-close-new-order');
    const cancelBtn = document.getElementById('btn-cancel-new-order');
    const tabInfo = document.getElementById('tab-new-order-info');
    const tabItems = document.getElementById('tab-new-order-items');
    const switchBtn = document.getElementById('btn-new-order-switch-branch');
    const saveBtn = document.getElementById('btn-save-new-order');

    const btnXuat = document.getElementById('btn-new-loai-xuat');
    const btnNhap = document.getElementById('btn-new-loai-nhap');
    const btnNhapTra = document.getElementById('btn-new-loai-nhap-tra');

    const maNxOldInput = document.getElementById('new-dh-ma-nx-old');
    const dropMaNxOldBtn = document.getElementById('btn-drop-new-manx-old');
    const nganhInput = document.getElementById('new-dh-nganh');
    const dropNganhBtn = document.getElementById('btn-drop-new-nganh');
    const yeuCauInput = document.getElementById('new-dh-yeu-cau');
    const dropYeuCauBtn = document.getElementById('btn-drop-new-yeu-cau');

    const maNxInput = document.getElementById('new-dh-ma-nx');
    const suggestMaNxBtn = document.getElementById('btn-new-dh-suggest-manx');
    const mucDichInput = document.getElementById('new-dh-muc-dich');
    const ghiChuInput = document.getElementById('new-dh-ghi-chu');
    const addKienBtn = document.getElementById('btn-new-dh-add-kien');
    const fileUpload = document.getElementById('new-dh-file-upload');

    const scanInput = document.getElementById('input-new-order-scan');
    const scanCamBtn = document.getElementById('btn-new-order-camera');
    const newOrderScanModeBtn = document.getElementById('btn-new-order-scan-mode');
    const toggleItemLoai = document.getElementById('toggle-new-order-item-loai');
    const addManualRowBtn = document.getElementById('btn-new-order-add-manual-row');

    const closeModal = () => {
        closeAllNewOrderInfoDropdowns();
        navigateToView('home');
    };

    const hasNewOrderDraftData = () => {
        if ((newOrderState.items && newOrderState.items.length > 0) || (newOrderState.files && newOrderState.files.length > 0)) {
            return true;
        }
        if (newOrderState.loaiDon !== 'Xuat' || newOrderState.maNxCustomEdited) {
            return true;
        }
        const fieldIds = ['new-dh-nganh', 'new-dh-yeu-cau', 'new-dh-ma-nx-old', 'new-dh-muc-dich', 'new-dh-ghi-chu', 'input-new-order-scan'];
        return fieldIds.some(id => {
            const el = document.getElementById(id);
            return Boolean(el && String(el.value || '').trim());
        });
    };

    if (openBtn) openBtn.addEventListener('click', () => navigateToView('new-order'));
    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    if (cancelBtn) {
        cancelBtn.addEventListener('click', () => {
            if (!hasNewOrderDraftData()) {
                openNewOrderModal(true);
                showToast('Đã làm mới đơn');
                return;
            }
            openSapUserActionModal({
                title: 'Xác Nhận Làm Mới',
                desc: 'Đơn đang có dữ liệu. Bạn có chắc muốn xóa trắng để làm mới không?',
                showInput: false,
                confirmText: 'Làm mới',
                isDanger: true,
                onConfirm: () => {
                    openNewOrderModal(true);
                    showToast('Đã làm mới đơn');
                }
            });
        });
    }

    if (tabInfo) tabInfo.addEventListener('click', () => switchNewOrderBranch('info'));
    if (tabItems) tabItems.addEventListener('click', () => switchNewOrderBranch('items'));
    if (switchBtn) {
        switchBtn.addEventListener('click', () => {
            switchNewOrderBranch(newOrderState.branch === 'info' ? 'items' : 'info');
        });
    }

    const changeLoaiDon = (loai) => {
        if (newOrderState.loaiDon === loai) return;
        const wasNhapTra = newOrderState.loaiDon === 'NhapTra';
        newOrderState.loaiDon = loai;
        newOrderState.maNxCustomEdited = false;
        closeAllNewOrderInfoDropdowns();

        if (loai === 'NhapTra' || wasNhapTra) {
            newOrderState.items = [];
            if (maNxOldInput) maNxOldInput.value = '';
            if (wasNhapTra) {
                const mdEl = document.getElementById('new-dh-muc-dich');
                if (mdEl && (mdEl.value || '').startsWith('Nhập trả từ ')) mdEl.value = '';
            }
        }

        updateNewOrderLoaiDonUI();
        generateUniqueNewMaKho(loai);
        if (maNxInput) {
            maNxInput.value = generateNewMaNxPrefix(loai, nganhInput ? nganhInput.value : '');
            validateNewMaNxDebounced(maNxInput.value);
        }
        renderNewOrderItems();
        if (loai === 'NhapTra') {
            fetchUnreturnedDisplayExports(true);
        }
    };

    if (btnXuat) btnXuat.addEventListener('click', () => changeLoaiDon('Xuat'));
    if (btnNhap) btnNhap.addEventListener('click', () => changeLoaiDon('Nhap'));
    if (btnNhapTra) btnNhapTra.addEventListener('click', () => changeLoaiDon('NhapTra'));

    // Quét mã trực tiếp vào các ô thông tin / droplist của Tạo Đơn Mới (khớp -> điền chuẩn & tự nhảy ô kế tiếp; sai -> giữ nguyên & đặt trỏ cuối)
    attachPdaScanReplaceBehavior(nganhInput, { uppercase: true });
    attachPdaScanReplaceBehavior(yeuCauInput);
    attachPdaScanReplaceBehavior(maNxOldInput, { uppercase: true });
    attachPdaScanReplaceBehavior(maNxInput, { uppercase: true });
    attachPdaScanReplaceBehavior(mucDichInput);

    const commitNewOrderInfoScan = async (fieldId, rawVal) => {
        const val = String(rawVal || '').trim();
        if (!val) return false;

        if (fieldId === 'new-dh-ma-nx-old' && newOrderState.loaiDon === 'NhapTra' && maNxOldInput) {
            clearPdaScanReplace(maNxOldInput);
            const allExports = (newOrderState.unreturnedExports && newOrderState.unreturnedExports.length > 0)
                ? newOrderState.unreturnedExports
                : await fetchUnreturnedDisplayExports(false);
            const picked = matchDroplistOption(val, allExports || [], x => x.ma_nx);
            if (picked) {
                document.getElementById('dropdown-new-manx-old')?.classList.add('hidden');
                clearWrongScanFeedback(maNxOldInput);
                playScanStepBeep();
                await loadNhapTraFromExportOrder(picked);
                armPdaScanReplace(maNxOldInput, picked.ma_nx);
                const nextEl = (mucDichInput && !mucDichInput.value.trim()) ? mucDichInput : ghiChuInput;
                focusFormFieldEnd(nextEl);
                return true;
            }
            playErrorSoundAndVibrate();
            showToast(`Không có đơn "${val}" trong danh sách`, true);
            applyWrongScanFeedback(maNxOldInput, val.toUpperCase(), 'form');
            focusFormFieldEnd(maNxOldInput);
            return false;
        }

        if (fieldId === 'new-dh-nganh' && nganhInput) {
            clearPdaScanReplace(nganhInput);
            const cleanVal = removeVietnameseTones(val).toUpperCase();
            const picked = matchDroplistOption(cleanVal, newOrderState.nganhOptions || [], opt => opt.nganh);
            if (picked) {
                nganhInput.value = picked.nganh;
                if (!newOrderState.maNxCustomEdited && maNxInput) {
                    maNxInput.value = generateNewMaNxPrefix(newOrderState.loaiDon, picked.nganh);
                    validateNewMaNxDebounced(maNxInput.value);
                }
                document.getElementById('dropdown-new-nganh')?.classList.add('hidden');
                clearWrongScanFeedback(nganhInput);
                armPdaScanReplace(nganhInput, picked.nganh);
                playScanStepBeep();
                focusFormFieldEnd(yeuCauInput);
                return true;
            }
            playErrorSoundAndVibrate();
            showToast(`Không có ngành "${cleanVal}" trong danh sách`, true);
            applyWrongScanFeedback(nganhInput, cleanVal, 'form');
            focusFormFieldEnd(nganhInput);
            return false;
        }

        if (fieldId === 'new-dh-yeu-cau' && yeuCauInput) {
            clearPdaScanReplace(yeuCauInput);
            const picked = matchDroplistOption(val, newOrderState.yeuCauOptions || [], opt => opt.yeu_cau);
            if (picked) {
                yeuCauInput.value = picked.yeu_cau;
                document.getElementById('dropdown-new-yeu-cau')?.classList.add('hidden');
                clearWrongScanFeedback(yeuCauInput);
                armPdaScanReplace(yeuCauInput, picked.yeu_cau);
                playScanStepBeep();
                focusFormFieldEnd(mucDichInput);
                return true;
            }
            playErrorSoundAndVibrate();
            showToast(`Không có "${val}" trong danh sách Yêu Cầu`, true);
            applyWrongScanFeedback(yeuCauInput, val, 'form');
            focusFormFieldEnd(yeuCauInput);
            return false;
        }

        if (fieldId === 'new-dh-ma-nx' && maNxInput) {
            const cleanNx = val.toUpperCase();
            maNxInput.value = cleanNx;
            newOrderState.maNxCustomEdited = true;
            validateNewMaNxDebounced(cleanNx);
            clearWrongScanFeedback(maNxInput);
            armPdaScanReplace(maNxInput, cleanNx);
            playScanStepBeep();
            focusFormFieldEnd(mucDichInput);
            return true;
        }

        if (fieldId === 'new-dh-muc-dich' && mucDichInput) {
            mucDichInput.value = val;
            clearWrongScanFeedback(mucDichInput);
            armPdaScanReplace(mucDichInput, val);
            playScanStepBeep();
            focusFormFieldEnd(ghiChuInput);
            return true;
        }

        if (fieldId === 'new-dh-ghi-chu' && ghiChuInput) {
            ghiChuInput.value = val;
            clearWrongScanFeedback(ghiChuInput);
            armPdaScanReplace(ghiChuInput, val);
            focusFormFieldEnd(ghiChuInput);
            playScanStepBeep();
            return true;
        }
        return false;
    };
    window._handleNewOrderInfoScan = commitNewOrderInfoScan;

    // Custom App Droplist: Ngành
    if (nganhInput) {
        nganhInput.addEventListener('focus', () => renderNewNganhDropdown(nganhInput.value));
        nganhInput.addEventListener('input', () => {
            const raw = nganhInput.value || '';
            const clean = removeVietnameseTones(raw).toUpperCase();
            if (raw !== clean) {
                const start = nganhInput.selectionStart;
                const end = nganhInput.selectionEnd;
                nganhInput.value = clean;
                if (start === 0 && end === 0 && clean.length > 0) {
                    moveCaretToEnd(nganhInput);
                } else if (start !== null && end !== null) {
                    try { nganhInput.setSelectionRange(start, end); } catch (_) { }
                }
            }
            if (!newOrderState.maNxCustomEdited && maNxInput) {
                maNxInput.value = generateNewMaNxPrefix(newOrderState.loaiDon, clean);
                validateNewMaNxDebounced(maNxInput.value);
            }
            renderNewNganhDropdown(clean);
        });
        nganhInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                commitNewOrderInfoScan('new-dh-nganh', nganhInput.value);
            } else if (e.key === 'Escape') {
                document.getElementById('dropdown-new-nganh')?.classList.add('hidden');
            }
        });
    }
    if (dropNganhBtn) {
        dropNganhBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const dd = document.getElementById('dropdown-new-nganh');
            if (dd && !dd.classList.contains('hidden')) dd.classList.add('hidden');
            else renderNewNganhDropdown('');
        });
    }

    // Custom App Droplist: Yêu Cầu
    if (yeuCauInput) {
        yeuCauInput.addEventListener('focus', () => renderNewYeuCauDropdown(yeuCauInput.value));
        yeuCauInput.addEventListener('input', () => renderNewYeuCauDropdown(yeuCauInput.value));
        yeuCauInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                commitNewOrderInfoScan('new-dh-yeu-cau', yeuCauInput.value);
            } else if (e.key === 'Escape') {
                document.getElementById('dropdown-new-yeu-cau')?.classList.add('hidden');
            }
        });
    }
    if (dropYeuCauBtn) {
        dropYeuCauBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const dd = document.getElementById('dropdown-new-yeu-cau');
            if (dd && !dd.classList.contains('hidden')) dd.classList.add('hidden');
            else renderNewYeuCauDropdown('');
        });
    }

    // Custom App Droplist: Mã Xuất Cũ (Nhập Trả)
    if (maNxOldInput) {
        maNxOldInput.addEventListener('focus', () => renderNewMaNxOldDropdown(maNxOldInput.value));
        maNxOldInput.addEventListener('input', () => renderNewMaNxOldDropdown(maNxOldInput.value));
        maNxOldInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                commitNewOrderInfoScan('new-dh-ma-nx-old', maNxOldInput.value);
            } else if (e.key === 'Escape') {
                document.getElementById('dropdown-new-manx-old')?.classList.add('hidden');
            }
        });
    }
    if (mucDichInput) {
        mucDichInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey && mucDichInput.value.trim()) {
                e.preventDefault();
                commitNewOrderInfoScan('new-dh-muc-dich', mucDichInput.value);
            }
        });
    }
    if (dropMaNxOldBtn) {
        dropMaNxOldBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const dd = document.getElementById('dropdown-new-manx-old');
            if (dd && !dd.classList.contains('hidden')) dd.classList.add('hidden');
            else renderNewMaNxOldDropdown('');
        });
    }

    // Click ngoài để đóng các custom droplist trong modal
    document.addEventListener('click', (e) => {
        if (!e.target.closest('#new-dh-nganh, #btn-drop-new-nganh, #dropdown-new-nganh')) {
            document.getElementById('dropdown-new-nganh')?.classList.add('hidden');
        }
        if (!e.target.closest('#new-dh-yeu-cau, #btn-drop-new-yeu-cau, #dropdown-new-yeu-cau')) {
            document.getElementById('dropdown-new-yeu-cau')?.classList.add('hidden');
        }
        if (!e.target.closest('#new-dh-ma-nx-old, #btn-drop-new-manx-old, #dropdown-new-manx-old')) {
            document.getElementById('dropdown-new-manx-old')?.classList.add('hidden');
        }
    });

    if (maNxInput) {
        maNxInput.addEventListener('input', () => {
            newOrderState.maNxCustomEdited = true;
            validateNewMaNxDebounced(maNxInput.value);
        });
        maNxInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && maNxInput.value.trim()) {
                e.preventDefault();
                commitNewOrderInfoScan('new-dh-ma-nx', maNxInput.value);
            }
        });
    }

    if (suggestMaNxBtn) {
        suggestMaNxBtn.addEventListener('click', async () => {
            const prefix = generateNewMaNxPrefix(newOrderState.loaiDon, nganhInput ? nganhInput.value : '');
            suggestMaNxBtn.disabled = true;
            const nextCode = await fetchNextNewMaNxSuggestion(prefix);
            suggestMaNxBtn.disabled = false;
            if (nextCode && maNxInput) {
                maNxInput.value = nextCode;
                newOrderState.maNxCustomEdited = true;
                validateNewMaNxDebounced(nextCode);
            }
        });
    }

    // Smart Ghi Chú giống app chính
    if (ghiChuInput) {
        ghiChuInput.addEventListener('focus', function () {
            if (!this.value.trim()) {
                this.value = 'Số Lượng : ';
                const pos = this.value.length;
                setTimeout(() => this.setSelectionRange(pos, pos), 0);
            }
        });
        ghiChuInput.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' && !e.shiftKey) {
                const start = this.selectionStart;
                const text = this.value;
                const lastLineStart = text.lastIndexOf('\n', start - 1) + 1;
                const currentLine = text.substring(lastLineStart, start);
                if (currentLine.startsWith('Số Lượng :') || currentLine.startsWith('Số Lượng:')) {
                    e.preventDefault();
                    let slRaw = currentLine.replace(/^Số Lượng\s*:\s*/, '').trim();
                    let slText = slRaw || '1';
                    if (slRaw && !slRaw.endsWith('Kiện')) slText = slRaw + ' Kiện';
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
                const sep = '\n_____________\nSố Lượng : ';
                this.value = text.substring(0, start) + sep + text.substring(this.selectionEnd);
                const newPos = start + sep.length;
                this.setSelectionRange(newPos, newPos);
            }
        });
    }

    if (addKienBtn && ghiChuInput) {
        addKienBtn.addEventListener('click', () => {
            const text = ghiChuInput.value.trim();
            ghiChuInput.value = !text ? 'Số Lượng : ' : (ghiChuInput.value + '\n_____________\nSố Lượng : ');
            ghiChuInput.focus();
            const pos = ghiChuInput.value.length;
            ghiChuInput.setSelectionRange(pos, pos);
        });
    }

    if (fileUpload) {
        fileUpload.addEventListener('change', (e) => {
            if (e.target.files && e.target.files.length > 0) {
                newOrderState.files.push(...Array.from(e.target.files));
                renderNewOrderFilesList();
            }
            fileUpload.value = '';
        });
    }

    // Nhánh 2: Quét QR (bắt buộc đủ LOT/Date) & Tìm thủ công (xổ dropdown chọn)
    if (scanInput) {
        attachPdaScanReplaceBehavior(scanInput);
        scanInput.addEventListener('input', () => {
            renderNewOrderSearchDropdown(scanInput.value);
        });
        scanInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                const val = scanInput.value.trim();
                clearPdaScanReplace(scanInput);
                const dropdown = document.getElementById('new-order-search-dropdown');
                if (dropdown) dropdown.classList.add('hidden');
                if (val) {
                    const ok = handleNewOrderScanCode(val);
                    if (ok) {
                        scanInput.value = '';
                        clearPdaScanReplace(scanInput);
                        clearWrongScanFeedback(scanInput);
                    } else {
                        applyWrongScanFeedback(scanInput, val, 'continuous');
                    }
                }
                setTimeout(() => focusNewOrderScanInput(), 40);
            } else if (e.key === 'Escape') {
                const dropdown = document.getElementById('new-order-search-dropdown');
                if (dropdown) dropdown.classList.add('hidden');
            }
        });
    }

    if (scanCamBtn) {
        scanCamBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            openCameraScanner('new-order-scan');
        });
    }

    if (newOrderScanModeBtn) {
        updateNewOrderScanModeUI();
        newOrderScanModeBtn.addEventListener('click', () => {
            const cur = newOrderState.scanStepMode || 'one';
            const next = cur === 'one' ? 'box' : (cur === 'box' ? 'minus1' : 'one');
            newOrderState.scanStepMode = next;
            updateNewOrderScanModeUI();
            const msg = next === 'box' ? 'Chế độ: +Hộp (quy cách)' : (next === 'minus1' ? 'Chế độ: Trừ -1 (giữ quét)' : 'Chế độ: +1');
            showToast(msg);
            setTimeout(() => focusNewOrderScanInput(), 50);
        });
    }

    if (toggleItemLoai) {
        toggleItemLoai.addEventListener('change', () => {
            newOrderState.defaultItemLoai = toggleItemLoai.checked ? 'Trưng Bày' : 'Tiêu Hao';
            updateNewOrderItemLoaiToggleLabels();
            setTimeout(() => focusNewOrderScanInput(), 50);
        });
    }

    if (addManualRowBtn) {
        addManualRowBtn.addEventListener('click', () => {
            addMaterialToNewOrder({ ma_vt: '', ten_vt: '', lot: '', date: '', tray: '', ton_cuoi: null }, true);
        });
    }

    if (saveBtn) {
        saveBtn.addEventListener('click', handleSaveNewOrder);
    }
}

// =========================================================================
// CHỨC NĂNG IN NHANH (3 VIEW: TEM VẬT TƯ | PHIẾU VẬN CHUYỂN | LOCATION)
// =========================================================================
const quickPrintState = {
    activeView: 'tem', // 'tem' | 'vc' | 'loc'
    templateType: 'small', // 'small' | 'large' (chọn trực tiếp tại Xem trước tem nhanh)
    qtyMode: 'sl', // 'sl' | 'quy-cach'
    dongGoi: 'Hộp',
    sanPhamLoaded: false,
    vcEntries: [],
    vcPreviewTimer: null,
    locPadDigits: 2, // 2 -> A01, 3 -> A001, 0 -> A1
    locEntries: [], // [{ code: 'A01', selected: true }]
    locPreviewCode: '',
    locDirty: false
};

// Render 1 tem Location lên Canvas (giống kích thước khổ giấy In Tem: QR ở trên, Mã vị trí to đậm ở dưới)
function renderLocationLabelToCanvas(code, size = 352) {
    const cleanCode = String(code || '').trim().toUpperCase() || 'A01';
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    // Nền trắng & khung viền sắc nét giống mẫu In Tem
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = '#000000';
    ctx.lineWidth = Math.max(2, Math.round(size * 0.006));
    const inset = Math.ceil(ctx.lineWidth / 2);
    ctx.strokeRect(inset, inset, size - inset * 2, size - inset * 2);

    // 1. Mã QR to, sắc nét nằm căn giữa phía trên
    const qrSize = Math.round(size * 0.62);
    const qrX = Math.round((size - qrSize) / 2);
    const qrY = Math.round(size * 0.055);
    drawQrCodeOnCanvas(ctx, cleanCode, qrX, qrY, qrSize);

    // Đường kẻ mảnh tách phần QR và Mã vị trí
    const sepY = Math.round(size * 0.71);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = Math.max(1.5, Math.round(size * 0.0045));
    ctx.beginPath();
    ctx.moveTo(Math.round(size * 0.05), sepY);
    ctx.lineTo(Math.round(size * 0.95), sepY);
    ctx.stroke();

    // 2. Mã vị trí (A01, A02, A03...) to đậm, căn giữa phía dưới
    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const maxTextWidth = Math.round(size * 0.88);
    let fontSize = Math.round(size * 0.23);
    const minFontSize = Math.round(size * 0.09);
    ctx.font = `900 ${fontSize}px Arial, Helvetica, sans-serif`;
    while (ctx.measureText(cleanCode).width > maxTextWidth && fontSize > minFontSize) {
        fontSize -= 2;
        ctx.font = `900 ${fontSize}px Arial, Helvetica, sans-serif`;
    }
    const textCenterY = Math.round(sepY + (size - sepY) / 2);
    ctx.fillText(cleanCode, Math.round(size / 2), textCenterY);

    return canvas;
}

// Tạo mảng lệnh TSPL cho 1 tem Location (dùng chung khổ giấy & căn lề với In Tem)
function generateLocationTsplParts(code, copies = 1) {
    const labelW = Number(state.settings.width) || 50;
    const labelH = Number(state.settings.height) || 50;
    const is50x50 = (labelW <= 60 || labelH <= 60);

    const leftMm = Number(state.settings.marginLeft) || 0;
    const rightMm = Number(state.settings.marginRight) || 0;
    const topMm = Number(state.settings.marginTop) || 0;
    const bottomMm = Number(state.settings.marginBottom) || 0;

    const canvasSize = is50x50 ? 352 : 520;
    const canvas = renderLocationLabelToCanvas(code, canvasSize);
    const bmp = canvasToTsplBitmap(canvas);

    const baseOffset = is50x50 ? 24 : 36;
    let posX = Math.round(baseOffset + (leftMm - rightMm) * 8);
    let posY = Math.round((is50x50 ? 20 : 28) + (topMm - bottomMm) * 8);
    posX = Math.max(0, Math.min(80, posX));
    posY = Math.max(0, Math.min(80, posY));

    const parts = [];
    parts.push(`SIZE ${labelW} mm,${labelH} mm\r\n`);
    parts.push(`GAP 3 mm,0 mm\r\n`);
    parts.push(`DIRECTION 0\r\n`);
    parts.push(`SET TEAR ON\r\n`);
    parts.push(`DENSITY 8\r\n`);
    parts.push(`REFERENCE 0,0\r\n`);
    parts.push(`CLS\r\n`);
    parts.push(`BITMAP ${posX},${posY},${bmp.widthBytes},${bmp.height},0,`);
    parts.push({ rawBytes: bmp.bytes });
    parts.push(`\r\n`);
    parts.push(`PRINT 1,${Math.max(1, parseInt(copies, 10) || 1)}\r\n`);
    return parts;
}

function buildQuickLocEntries() {
    const shelfRaw = (document.getElementById('qp-loc-shelf')?.value || '').trim().toUpperCase();
    const fromRaw = (document.getElementById('qp-loc-from')?.value ?? '').trim();
    const toRaw = (document.getElementById('qp-loc-to')?.value ?? '').trim();
    if (!shelfRaw || fromRaw === '' || toRaw === '') return [];
    const fromVal = parseInt(fromRaw, 10);
    const toVal = parseInt(toRaw, 10);
    if (isNaN(fromVal) || isNaN(toVal)) return [];

    const start = Math.max(0, Math.min(fromVal, toVal));
    const end = Math.max(0, Math.max(fromVal, toVal));
    const maxCount = 200;
    const cappedEnd = Math.min(end, start + maxCount - 1);
    const padLen = Number(quickPrintState.locPadDigits) || 0;

    const list = [];
    for (let n = start; n <= cappedEnd; n++) {
        const numStr = padLen > 0 ? String(n).padStart(padLen, '0') : String(n);
        list.push({ code: `${shelfRaw}${numStr}`, selected: true });
    }
    return list;
}

function renderQuickLocPreviewCanvas(code) {
    const previewWrap = document.getElementById('qp-loc-live-preview');
    const sizeBadge = document.getElementById('qp-loc-preview-size');
    if (!previewWrap) return;

    const wMm = Number(state.settings.width) || 50;
    const hMm = Number(state.settings.height) || 50;
    if (sizeBadge) sizeBadge.textContent = `${wMm} × ${hMm} mm`;

    const displayCode = code || (quickPrintState.locEntries.find(e => e.selected)?.code) || (quickPrintState.locEntries[0]?.code) || '';
    if (!displayCode) {
        previewWrap.innerHTML = '<div class="py-8 text-xs text-[#7b8b9c]">Chưa có dữ liệu xem trước</div>';
        return;
    }

    quickPrintState.locPreviewCode = displayCode;
    const canvas = renderLocationLabelToCanvas(displayCode, 352);
    const imgUrl = canvas.toDataURL('image/png');
    previewWrap.innerHTML = `<img src="${imgUrl}" alt="${escapeHtmlAttr(displayCode)}" class="w-44 h-44 bg-white shadow-xs block" />`;
}

function updateQuickLocUI(rebuildEntries = true) {
    if (rebuildEntries) {
        quickPrintState.locEntries = buildQuickLocEntries();
    }
    const entries = quickPrintState.locEntries || [];
    const selectedEntries = entries.filter(e => e.selected);
    const countEl = document.getElementById('qp-loc-count');
    const chipsEl = document.getElementById('qp-loc-chips');
    const execBtnText = document.getElementById('btn-exec-quick-print-text');

    if (countEl) {
        countEl.textContent = `${selectedEntries.length}/${entries.length} mã`;
    }
    if (quickPrintState.activeView === 'loc' && execBtnText) {
        execBtnText.textContent = String(selectedEntries.length);
        execBtnText.classList.toggle('hidden', selectedEntries.length <= 0);
        const execBtn = document.getElementById('btn-exec-quick-print');
        if (execBtn) execBtn.title = selectedEntries.length > 0 ? `In Location (${selectedEntries.length})` : 'In Location';
    }

    if (chipsEl) {
        if (entries.length === 0) {
            chipsEl.innerHTML = '<span class="text-[11px] text-[#7b8b9c]">Chưa có mã nào</span>';
        } else {
            chipsEl.innerHTML = entries.map((entry, idx) => `
                <button type="button" data-loc-idx="${idx}"
                    class="qp-loc-chip px-2 py-0.5 text-[11px] font-mono font-bold rounded-[2px] border transition-colors ${entry.selected
                        ? 'bg-[#eaf3fc] border-[#0a6ed1] text-[#0854a0]'
                        : 'bg-[#f5f7f9] border-[#c1c8d0] text-[#7b8b9c] line-through'
                    }">${escapeHtmlAttr(entry.code)}</button>
            `).join('');

            chipsEl.querySelectorAll('.qp-loc-chip').forEach(btn => {
                btn.addEventListener('click', () => {
                    const idx = parseInt(btn.dataset.locIdx, 10);
                    const target = quickPrintState.locEntries[idx];
                    if (!target) return;
                    target.selected = !target.selected;
                    quickPrintState.locDirty = true;
                    updateQuickLocUI(false);
                    renderQuickLocPreviewCanvas(target.code);
                });
            });
        }
    }

    const previewCode = selectedEntries[0]?.code || entries[0]?.code || '';
    renderQuickLocPreviewCanvas(previewCode);
}

function executeQuickPrintLocations(codes, copies = 1) {
    if (!codes || codes.length === 0) {
        showToast('Chưa chọn mã Location nào', true);
        return;
    }
    const ip = state.settings.ip || localStorage.getItem('printer_ip');
    const port = state.settings.port || 9100;
    const totalLabels = codes.length * Math.max(1, copies);

    // 1. In trực tiếp qua máy in nhiệt Android (chạy ngầm không đơ UI)
    if (ip && hasNativeDirectPrinter()) {
        showToast(`Đang gửi in ${totalLabels} tem Location...`);
        let allParts = [];
        codes.forEach(code => {
            allParts = allParts.concat(generateLocationTsplParts(code, copies));
        });
        const allTspl = assembleTsplPayload(allParts);

        sendToPrinterAsync(ip, port, allTspl)
            .then(() => {
                state.settings.connected = true;
                localStorage.setItem('printer_connected', 'true');
                updateHeaderStatus();
                playSuccessSoundAndVibrate();
                showToast(`✓ Đã in ${totalLabels} tem Location`);
            })
            .catch(err => {
                state.settings.connected = false;
                localStorage.setItem('printer_connected', 'false');
                updateHeaderStatus();
                console.error('Lỗi in tem Location:', err);
                showToast(formatPrinterError(err, ip), true);
            });
        return;
    }

    // 2. Fallback in Trình duyệt (dùng chung khổ giấy In Tem)
    const labelArea = document.getElementById('label-area');
    if (!labelArea) return;
    const wMm = Number(state.settings.width) || 50;
    const hMm = Number(state.settings.height) || 50;
    setPrintPageSize(`${wMm}mm`, `${hMm}mm`);
    applyPrinterMargins();

    const htmlList = [];
    codes.forEach(code => {
        const imgUrl = renderLocationLabelToCanvas(code, 352).toDataURL('image/png');
        for (let c = 0; c < Math.max(1, copies); c++) {
            htmlList.push(`
                <div class="label-card" style="width:${wMm}mm;height:${hMm}mm;padding:1.5mm;box-sizing:border-box;display:flex;align-items:center;justify-content:center;background:#fff;page-break-after:always;break-after:page;">
                    <img src="${imgUrl}" style="width:100%;height:100%;object-fit:contain;display:block;" />
                </div>
            `);
        }
    });

    labelArea.innerHTML = htmlList.join('');
    document.body.classList.add('printing-labels');
    setTimeout(() => {
        window.print();
        document.body.classList.remove('printing-labels');
        labelArea.innerHTML = '';
        playSuccessSoundAndVibrate();
        showToast(`Đã gửi in ${totalLabels} tem Location`);
    }, 200);
}

function formatQuickDateInput(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    const digits = s.replace(/\D/g, '');
    if (digits.length === 8 && !s.includes('/')) {
        return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4, 8)}`;
    }
    if (digits.length === 6 && !s.includes('/')) {
        return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/20${digits.slice(4, 6)}`;
    }
    return s;
}

// Định dạng Date bằng dấu chấm (dd.mm.yyyy) dùng riêng cho In Nhanh -> Tem VT để khớp mã QR gốc
function formatQuickPrintDateDot(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    const dmy = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/.exec(s);
    if (dmy) {
        const yr = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
        return `${dmy[1].padStart(2, '0')}.${dmy[2].padStart(2, '0')}.${yr}`;
    }
    const ymd = /^(\d{4})[\/.\-](\d{1,2})[\/.\-](\d{1,2})$/.exec(s);
    if (ymd) {
        return `${ymd[3].padStart(2, '0')}.${ymd[2].padStart(2, '0')}.${ymd[1]}`;
    }
    const digits = s.replace(/\D/g, '');
    if (digits.length === 8) {
        return `${digits.slice(0, 2)}.${digits.slice(2, 4)}.${digits.slice(4, 8)}`;
    }
    if (digits.length === 6) {
        return `${digits.slice(0, 2)}.${digits.slice(2, 4)}.20${digits.slice(4, 6)}`;
    }
    return s;
}

function getQuickPrintCatalogMap() {
    const map = new Map();
    // Ưu tiên san_pham để có đầy đủ danh mục vật tư cũ
    const spList = (typeof newOrderState !== 'undefined' && Array.isArray(newOrderState.sanPhamList))
        ? newOrderState.sanPhamList
        : [];
    spList.forEach(sp => {
        const code = String(sp.ma_vt || '').trim();
        if (!code) return;
        const key = code.toUpperCase();
        if (!map.has(key)) {
            map.set(key, {
                ma_vt: code,
                ten_vt: String(sp.ten_vt || '').trim(),
                tray: '',
                dong_goi: String(sp.dong_goi || '').trim(),
                quy_cach: sp.quy_cach ?? null,
                dong_goi_nho: String(sp.dong_goi_nho || '').trim(),
                quy_cach_nho: sp.quy_cach_nho ?? null
            });
        }
    });
    // Bổ sung / cập nhật tên & tray từ tồn kho hiện tại
    (state.tonKhoList || []).forEach(tk => {
        const code = String(tk.ma_vt || '').trim();
        if (!code) return;
        const key = code.toUpperCase();
        const prev = map.get(key);
        const ten = String(tk.ten_vt || '').trim();
        const tray = String(tk.tray || '').trim();
        const dg = String(tk.dong_goi || '').trim();
        const dgn = String(tk.dong_goi_nho || '').trim();
        if (!prev) {
            map.set(key, {
                ma_vt: code, ten_vt: ten, tray,
                dong_goi: dg, quy_cach: tk.quy_cach ?? null,
                dong_goi_nho: dgn, quy_cach_nho: tk.quy_cach_nho ?? null
            });
        } else {
            if (!prev.ten_vt && ten) prev.ten_vt = ten;
            if (!prev.tray && tray) prev.tray = tray;
            if (!prev.dong_goi && dg) prev.dong_goi = dg;
            if ((prev.quy_cach === null || prev.quy_cach === undefined) && tk.quy_cach !== null && tk.quy_cach !== undefined) prev.quy_cach = tk.quy_cach;
            if (!prev.dong_goi_nho && dgn) prev.dong_goi_nho = dgn;
            if ((prev.quy_cach_nho === null || prev.quy_cach_nho === undefined) && tk.quy_cach_nho !== null && tk.quy_cach_nho !== undefined) prev.quy_cach_nho = tk.quy_cach_nho;
        }
    });
    return map;
}

async function ensureQuickPrintCatalogLoaded() {
    if (quickPrintState.sanPhamLoaded) return;
    if (typeof newOrderState !== 'undefined' && Array.isArray(newOrderState.sanPhamList) && newOrderState.sanPhamList.length > 0) {
        quickPrintState.sanPhamLoaded = true;
        return;
    }
    try {
        let allSp = [];
        let from = 0;
        const step = 1000;
        while (true) {
            const { data, error } = await sb
                .from('san_pham')
                .select('ma_vt, ten_vt, nganh, phu_trach, dong_goi, quy_cach, dong_goi_nho, quy_cach_nho')
                .range(from, from + step - 1);
            if (error || !data || data.length === 0) break;
            allSp = allSp.concat(data);
            if (data.length < step) break;
            from += step;
        }
        if (allSp.length > 0 && typeof newOrderState !== 'undefined') {
            newOrderState.sanPhamList = allSp;
            quickPrintState.sanPhamLoaded = true;
        }
    } catch (err) {
        console.warn('Không tải được danh mục san_pham cho In Nhanh:', err);
    }
}

function syncQuickPrintDongGoiPreviewChip() {
    const dgInput = document.getElementById('qp-dong-goi');
    const dgIcon = document.getElementById('qp-dg-icon');
    const previewChip = document.getElementById('qp-qc-preview-chip');
    const qtyVal = Math.max(1, parseInt((document.getElementById('qp-qty-val')?.value || '').trim(), 10) || 1);
    const dgVal = (dgInput?.value || '').trim() || quickPrintState.dongGoi || 'Hộp';
    if (dgIcon) dgIcon.innerHTML = getPackagingIconSvg(dgVal, 'w-3.5 h-3.5');
    if (previewChip) {
        if (state.settings && state.settings.specDisplayMode === 'text') {
            previewChip.textContent = `${qtyVal}/${dgVal.toUpperCase()}`;
        } else {
            previewChip.innerHTML = `<span>${qtyVal}/</span>${getPackagingIconSvg(dgVal, 'w-3.5 h-3.5')}`;
        }
    }
}

function buildQuickPrintItem() {
    const ma_vt = (document.getElementById('qp-ma-vt')?.value || '').trim();
    const ten_vt = (document.getElementById('qp-ten-vt')?.value || '').trim();
    const lot = (document.getElementById('qp-lot')?.value || '').trim();
    const date = formatQuickPrintDateDot(document.getElementById('qp-date')?.value || '');
    const tray = (document.getElementById('qp-tray')?.value || '').trim().toUpperCase();
    const rawQty = (document.getElementById('qp-qty-val')?.value || '').trim();
    const qtyNum = Math.max(1, parseInt(rawQty, 10) || 1);

    const catalog = getQuickPrintCatalogMap();
    const refMatch = ma_vt ? catalog.get(ma_vt.toUpperCase()) : null;
    const pickedDg = (document.getElementById('qp-dong-goi')?.value || '').trim() || quickPrintState.dongGoi || '';

    const item = {
        _isQuickPrint: true,
        _forceTemplateType: quickPrintState.templateType || 'small',
        _forceQuyCach: quickPrintState.qtyMode === 'quy-cach',
        _forceUnitLabel: quickPrintState.qtyMode !== 'quy-cach',
        ma_vt,
        ten_vt,
        lot,
        date,
        ma_vach: buildTonKhoMaVach(ma_vt, lot, date),
        tray,
        sl: qtyNum,
        ton_cuoi: qtyNum,
        dong_goi: quickPrintState.qtyMode === 'quy-cach'
            ? (pickedDg || (refMatch && refMatch.dong_goi) || 'Hộp')
            : ((refMatch && refMatch.dong_goi) ? refMatch.dong_goi : ''),
        quy_cach: quickPrintState.qtyMode === 'quy-cach' ? String(qtyNum) : ''
    };
    return item;
}

function renderQuickPrintPackLevelButtons() {
    const rowEl = document.getElementById('qp-pack-level-row');
    const groupEl = document.getElementById('qp-pack-level-group');
    if (!rowEl || !groupEl) return;
    const maVtVal = (document.getElementById('qp-ma-vt')?.value || '').trim().toUpperCase();
    const match = maVtVal ? getQuickPrintCatalogMap().get(maVtVal) : null;
    const levels = match ? getItemPackagingLevels(match) : [];
    if (!match || levels.length <= 1) {
        rowEl.classList.add('hidden');
        groupEl.innerHTML = '';
        return;
    }
    rowEl.classList.remove('hidden');
    const curMode = quickPrintState.qtyMode === 'quy-cach' ? 'quy-cach' : 'sl';
    const curQty = Math.max(1, parseInt((document.getElementById('qp-qty-val')?.value || '').trim(), 10) || 1);
    const curDg = ((document.getElementById('qp-dong-goi')?.value || '').trim() || quickPrintState.dongGoi || '').toLowerCase();
    let activeKey = 'unit';
    if (curMode === 'quy-cach') {
        const innerLv = levels.find(l => l.key === 'inner');
        const outerLv = levels.find(l => l.key === 'outer');
        if (innerLv && curQty === innerLv.ea && (!curDg || curDg === (innerLv.dong_goi || '').toLowerCase())) {
            activeKey = 'inner';
        } else if (outerLv && curQty === outerLv.ea && (!curDg || curDg === (outerLv.dong_goi || '').toLowerCase())) {
            activeKey = 'outer';
        } else if (innerLv && curDg && curDg === (innerLv.dong_goi || '').toLowerCase()) {
            activeKey = 'inner';
        } else if (outerLv) {
            activeKey = 'outer';
        }
    }
    groupEl.innerHTML = levels.map((lvl, idx) => {
        const isActive = lvl.key === activeKey;
        const borderCls = idx > 0 ? ' border-l border-[#c1c8d0]' : '';
        const stateCls = isActive
            ? 'bg-[#0854a0] text-white font-bold'
            : 'bg-[#e8ecef] text-[#354a5f] font-semibold hover:bg-white';
        const iconHtml = lvl.dong_goi ? getPackagingIconSvg(lvl.dong_goi, 'w-3 h-3 shrink-0') : '';
        const textLabel = (lvl.key !== 'unit' && Number(lvl.ea) > 0) ? `${lvl.label} (${lvl.ea})` : lvl.label;
        return `<button type="button" data-qp-pack-level="${escapeHtmlAttr(lvl.key)}" data-ea="${lvl.ea}" data-unit="${escapeHtmlAttr(lvl.dong_goi || '')}" class="px-2 py-0.5 inline-flex items-center gap-1 whitespace-nowrap transition-colors ${stateCls}${borderCls}">${iconHtml}<span>${escapeHtmlAttr(textLabel)}</span></button>`;
    }).join('');
}

function updateQuickPrintPreview() {
    const previewEl = document.getElementById('qp-live-preview');
    const sizeEl = document.getElementById('qp-preview-size');
    if (!previewEl) return;

    syncQuickPrintDongGoiPreviewChip();
    renderQuickPrintPackLevelButtons();

    const isSample = document.getElementById('qp-is-sample')?.checked !== false;
    const item = buildQuickPrintItem();
    const previewMaVt = item.ma_vt || 'MA-VT';
    const previewLot = item.lot || 'LOT';
    const previewDate = item.date || 'dd.mm.yyyy';
    const previewItem = {
        ...item,
        ma_vt: previewMaVt,
        ten_vt: item.ten_vt || 'Tên vật tư',
        lot: previewLot,
        date: previewDate,
        ma_vach: buildTonKhoMaVach(previewMaVt, previewLot, previewDate)
    };
    const qpSpec = getEffectiveLabelSpec(previewItem, null);
    if (sizeEl) sizeEl.textContent = `${qpSpec.widthMm} × ${qpSpec.heightMm} mm`;

    syncPreviewTemplateButtons(
        document.getElementById('btn-qp-tpl-small'),
        document.getElementById('btn-qp-tpl-large'),
        document.getElementById('btn-qp-tpl-code'),
        qpSpec.templateType
    );
    previewEl.classList.toggle('is-large-preview', qpSpec.templateType === 'large');
    previewEl.classList.toggle('is-code-preview', qpSpec.templateType === 'code');

    previewEl.innerHTML = generateLabelHTML(previewItem, null, isSample);
}

function applyQuickPrintMaVtReference(codeStr, forceOverwriteTen = false) {
    const tenInput = document.getElementById('qp-ten-vt');
    const trayInput = document.getElementById('qp-tray');
    const dgInput = document.getElementById('qp-dong-goi');
    const qtyInput = document.getElementById('qp-qty-val');
    const refBadge = document.getElementById('qp-mavt-ref-badge');
    const key = String(codeStr || '').trim().toUpperCase();
    const catalog = getQuickPrintCatalogMap();
    const match = key ? catalog.get(key) : null;

    if (match) {
        if (tenInput && (forceOverwriteTen || !tenInput.value.trim() || tenInput.dataset.autoFilled === 'true')) {
            tenInput.value = match.ten_vt || '';
            tenInput.dataset.autoFilled = 'true';
        }
        if (trayInput && match.tray && (forceOverwriteTen || !trayInput.value.trim())) {
            trayInput.value = match.tray;
        }
        if (match.dong_goi && (forceOverwriteTen || !dgInput?.dataset.userEdited)) {
            quickPrintState.dongGoi = match.dong_goi;
            if (dgInput) dgInput.value = match.dong_goi;
        }
        if (quickPrintState.qtyMode === 'quy-cach' && match.quy_cach && Number(match.quy_cach) > 0 && qtyInput && (forceOverwriteTen || qtyInput.value === '1')) {
            qtyInput.value = String(match.quy_cach);
        }
        syncQuickPrintDongGoiPreviewChip();
        if (refBadge) refBadge.classList.remove('hidden');
    } else {
        if (refBadge) refBadge.classList.add('hidden');
    }
}

// Bóc tách thông tin Mã VT, Tên VT, LOT, Date (DD/MM/YYYY), Tray từ mã QR khi quét vào In Nhanh -> Tem Vật Tư
function parseQuickPrintQrCode(rawCode) {
    const code = String(rawCode || '').trim();
    if (!code) return { ma_vt: '', ten_vt: '', lot: '', date: '', tray: '', exact: false };

    const norm = code.toUpperCase().replace(/\s+/g, '');
    const normUnified = norm.replace(/[\/\-]/g, '.');
    const tonKho = state.tonKhoList || [];

    // 1. Khớp chính xác mã vạch trong tồn kho (hỗ trợ cả dấu chấm, gạch chéo, gạch ngang)
    const exactTk = tonKho.find(t => {
        const mvNorm = String(t.ma_vt || '').trim().toUpperCase().replace(/\s+/g, '');
        const maVachNorm = String(t.ma_vach || '').trim().toUpperCase().replace(/\s+/g, '');
        const qrNorm = getCodeLotExp(t).toUpperCase().replace(/\s+/g, '');
        const lotNorm = String(t.lot || '').trim().toUpperCase().replace(/\s+/g, '');
        const dateUnified = String(t.date || '').trim().toUpperCase().replace(/\s+/g, '').replace(/[\/\-]/g, '.');
        const combined = `${mvNorm}${lotNorm}${dateUnified}`;
        return (maVachNorm && (maVachNorm === norm || maVachNorm.replace(/[\/\-]/g, '.') === normUnified))
            || (qrNorm && (qrNorm === norm || qrNorm.replace(/[\/\-]/g, '.') === normUnified))
            || (mvNorm && combined.length > mvNorm.length && combined === normUnified);
    });
    if (exactTk) {
        return {
            ma_vt: exactTk.ma_vt || '',
            ten_vt: exactTk.ten_vt || '',
            lot: exactTk.lot || '',
            date: formatQuickPrintDateDot(exactTk.date || ''),
            tray: exactTk.tray || '',
            exact: true
        };
    }

    // 2. Trường hợp QR có cấu trúc Mã VT + LOT + Date (kể cả LOT mới/hết không có trong tồn kho)
    const dateRegex = /(?:0?[1-9]|[12]\d|3[01])[.\/\-](?:0?[1-9]|1[0-2])[.\/\-]\d{2,4}|\d{4}[.\/\-](?:0?[1-9]|1[0-2])[.\/\-](?:0?[1-9]|[12]\d|3[01])/;
    const dateMatch = norm.match(dateRegex);
    let formattedDate = '';
    if (dateMatch) {
        const rawDate = dateMatch[0];
        const parts = rawDate.split(/[.\/\-]/);
        if (parts.length === 3) {
            if (parts[0].length === 4) {
                formattedDate = `${parts[2].padStart(2, '0')}.${parts[1].padStart(2, '0')}.${parts[0]}`;
            } else {
                const yr = parts[2].length === 2 ? `20${parts[2]}` : parts[2];
                formattedDate = `${parts[0].padStart(2, '0')}.${parts[1].padStart(2, '0')}.${yr}`;
            }
        }
    }

    const prefixBeforeDate = (dateMatch && dateMatch.index > 0) ? norm.slice(0, dateMatch.index) : norm;
    const candidates = Array.from(getQuickPrintCatalogMap().values())
        .map(entry => ({
            entry,
            key: String(entry.ma_vt || '').trim().toUpperCase().replace(/\s+/g, '')
        }))
        .filter(c => c.key.length > 0)
        .sort((a, b) => b.key.length - a.key.length);

    for (let i = 0; i < candidates.length; i++) {
        const { entry, key } = candidates[i];
        let matched = false;
        if (dateMatch && dateMatch.index > 0) {
            matched = prefixBeforeDate.length >= key.length && prefixBeforeDate.startsWith(key);
        } else {
            matched = (norm === key) || (key.length >= 2 && norm.length > key.length && norm.startsWith(key));
        }
        if (matched) {
            const rawLot = prefixBeforeDate.slice(key.length).replace(/^[\s|;:\-_\/]+|[\s|;:\-_\/]+$/g, '');
            return {
                ma_vt: entry.ma_vt || '',
                ten_vt: entry.ten_vt || '',
                lot: rawLot,
                date: formattedDate,
                tray: entry.tray || '',
                exact: false
            };
        }
    }

    return {
        ma_vt: code,
        ten_vt: '',
        lot: '',
        date: formattedDate,
        tray: '',
        exact: false
    };
}

function handleQuickPrintScanMaVt(rawCode) {
    const code = String(rawCode || '').trim();
    if (!code) return;
    const maVtInput = document.getElementById('qp-ma-vt');
    const tenInput = document.getElementById('qp-ten-vt');
    const lotInput = document.getElementById('qp-lot');
    const dateInput = document.getElementById('qp-date');
    const trayInput = document.getElementById('qp-tray');
    const dd = document.getElementById('dropdown-qp-mavt');
    if (dd) dd.classList.add('hidden');

    const parsed = parseQuickPrintQrCode(code);
    const cleanMaVt = parsed.ma_vt || code;

    if (maVtInput) maVtInput.value = cleanMaVt;
    applyQuickPrintMaVtReference(cleanMaVt, true);
    if (tenInput && parsed.ten_vt && !tenInput.value.trim()) {
        tenInput.value = parsed.ten_vt;
        tenInput.dataset.autoFilled = 'true';
    }
    if (lotInput) {
        if (parsed.lot) lotInput.value = parsed.lot;
        else if (parsed.exact) lotInput.value = '';
    }
    if (dateInput) {
        if (parsed.date) dateInput.value = parsed.date;
        else if (parsed.exact) dateInput.value = '';
    }
    if (trayInput && parsed.tray) {
        trayInput.value = parsed.tray;
    }

    updateQuickPrintPreview();
    if (maVtInput) {
        moveCaretToEnd(maVtInput);
        if (typeof window._armQpMaVtReplace === 'function') {
            window._armQpMaVtReplace(maVtInput.value);
        }
    }
    showToast(`Đã điền: ${cleanMaVt}`);
}

// Tách dữ liệu Phiếu Vận Chuyển nhanh thành các khối kiện (hỗ trợ nhiều kiện ngăn cách bằng _____)
function parseQuickVcBlocks() {
    const sender = (document.getElementById('qp-vc-sender')?.value || '').trim() || 'WHB4';
    const maNx = (document.getElementById('qp-vc-manx')?.value || '').trim();
    const rawReceiver = (document.getElementById('qp-vc-receiver')?.value || '').trim();
    const mucDich = (document.getElementById('qp-vc-mucdich')?.value || '').trim();

    const parts = rawReceiver
        ? rawReceiver.split(/_{5,}/).map(p => p.trim()).filter(Boolean)
        : [''];

    const blocks = parts.map(part => {
        const parsed = parseGhiChuDetails(part);
        const matchedNum = parseInt((parsed.slCount || '').replace(/\D/g, ''), 10);
        const totalKien = (!isNaN(matchedNum) && matchedNum > 0) ? Math.min(matchedNum, 99) : 1;
        return {
            customSender: sender,
            ma_nx: maNx,
            muc_dich: mucDich,
            guiText: parsed.guiText || '',
            slText: `${totalKien} Kiện`,
            totalKien
        };
    });

    return { sender, maNx, rawReceiver, mucDich, blocks };
}

function buildQuickVcEntries() {
    const { blocks } = parseQuickVcBlocks();
    const entries = [];
    blocks.forEach((blk, bIdx) => {
        for (let k = 1; k <= blk.totalKien; k++) {
            entries.push({
                block: blk,
                kienIndex: k,
                totalKien: blk.totalKien,
                maNx: blk.ma_nx || `Khối ${bIdx + 1}`,
                selected: true
            });
        }
    });
    return entries;
}

function updateQuickVcPreview(immediate = false) {
    const run = () => {
        const previewEl = document.getElementById('qp-vc-live-preview');
        const sizeEl = document.getElementById('qp-vc-preview-size');
        const badgeEl = document.getElementById('qp-vc-kien-badge');
        if (!previewEl) return;

        const wMm = state.settings.vcWidth || 74;
        const hMm = state.settings.vcHeight || 104;
        if (sizeEl) sizeEl.textContent = `${wMm} × ${hMm} mm`;

        const entries = buildQuickVcEntries();
        quickPrintState.vcEntries = entries;
        if (badgeEl) badgeEl.textContent = `Tổng: ${entries.length} Kiện`;

        previewEl.innerHTML = '';
        entries.forEach((entry, idx) => {
            const canvas = renderShippingLabelToCanvas(entry.block, entry.kienIndex, entry.totalKien);
            const dataUrl = canvas.toDataURL('image/png');

            const card = document.createElement('div');
            card.className = `shrink-0 w-full max-w-[260px] bg-white border rounded-[2px] overflow-hidden shadow-xs ${entry.selected ? 'border-[#0a6ed1]' : 'border-[#b5bec7] opacity-50'}`;
            card.innerHTML = `
                <label class="px-2 py-1 bg-[#eff2f5] border-b border-[#c1c8d0] flex items-center justify-between gap-2 cursor-pointer select-none">
                    <div class="flex items-center gap-1.5 min-w-0">
                        <input type="checkbox" class="chk-qp-vc-item w-3.5 h-3.5 accent-[#0a6ed1] cursor-pointer" data-idx="${idx}" ${entry.selected ? 'checked' : ''}>
                        <span class="font-mono text-[11px] font-bold text-[#0854a0] truncate">${escapeHtmlAttr(entry.block.ma_nx || 'Phiếu VC')}</span>
                    </div>
                    <span class="font-mono text-[10.5px] font-bold text-[#1d2d3e] shrink-0">Kiện ${entry.kienIndex}/${entry.totalKien}</span>
                </label>
                <div class="p-1 bg-white cursor-pointer qp-vc-img-wrap">
                    <img src="${dataUrl}" alt="Phiếu VC ${entry.kienIndex}/${entry.totalKien}" class="w-full block border border-[#c1c8d0]">
                </div>
            `;

            const chk = card.querySelector('.chk-qp-vc-item');
            const imgWrap = card.querySelector('.qp-vc-img-wrap');
            const imgEl = card.querySelector('img');
            const syncVisual = () => {
                card.className = `shrink-0 w-full max-w-[260px] bg-white border rounded-[2px] overflow-hidden shadow-xs ${entry.selected ? 'border-[#0a6ed1]' : 'border-[#b5bec7] opacity-50'}`;
                if (imgEl) imgEl.className = `w-full block border border-[#c1c8d0] ${entry.selected ? '' : 'grayscale'}`;
            };
            if (chk) {
                chk.addEventListener('change', (e) => {
                    entry.selected = e.target.checked;
                    syncVisual();
                });
            }
            if (imgWrap && chk) {
                imgWrap.addEventListener('click', () => {
                    entry.selected = !entry.selected;
                    chk.checked = entry.selected;
                    syncVisual();
                });
            }
            previewEl.appendChild(card);
        });
    };

    if (quickPrintState.vcPreviewTimer) clearTimeout(quickPrintState.vcPreviewTimer);
    if (immediate) run();
    else quickPrintState.vcPreviewTimer = setTimeout(run, 160);
}

function buildQuickVcCopyText() {
    const { sender, maNx, blocks } = parseQuickVcBlocks();
    const normalized = blocks.map(blk => ({
        ma_nx: maNx || blk.ma_nx || '',
        customSender: blk.customSender || sender || 'WHB4',
        guiText: blk.guiText || '',
        slText: blk.slText || '1 Kiện'
    }));
    return formatShippingCopyMessages(normalized);
}

function openQuickPrintModal() {
    const modal = document.getElementById('modal-quick-print');
    if (!modal) return;
    ensureQuickPrintCatalogLoaded();
    modal.classList.remove('hidden');
    if (quickPrintState.activeView === 'vc') {
        updateQuickVcPreview(true);
        const recInput = document.getElementById('qp-vc-receiver');
        if (recInput) setTimeout(() => recInput.focus(), 60);
    } else if (quickPrintState.activeView === 'loc') {
        updateQuickLocUI(quickPrintState.locEntries.length === 0);
        const shelfInput = document.getElementById('qp-loc-shelf');
        if (shelfInput) setTimeout(() => shelfInput.focus(), 60);
    } else {
        updateQuickPrintPreview();
        const maVtInput = document.getElementById('qp-ma-vt');
        if (maVtInput) {
            setTimeout(() => {
                maVtInput.setAttribute('inputmode', getScannerInputMode(false));
                try { maVtInput.focus({ preventScroll: true }); } catch (_) { maVtInput.focus(); }
                moveCaretToEnd(maVtInput);
                if (typeof window._armQpMaVtReplace === 'function' && maVtInput.value.trim()) {
                    window._armQpMaVtReplace(maVtInput.value);
                }
                nativeHideKeyboardSoon();
            }, 60);
        }
    }
}

function initQuickPrintModal() {
    const modal = document.getElementById('modal-quick-print');
    const openBtn = document.getElementById('btn-open-quick-print');
    const closeBtn = document.getElementById('btn-close-quick-print');
    const cancelBtn = document.getElementById('btn-cancel-quick-print');
    const resetBtn = document.getElementById('btn-reset-quick-print');
    const execBtn = document.getElementById('btn-exec-quick-print');

    const maVtInput = document.getElementById('qp-ma-vt');
    const tenInput = document.getElementById('qp-ten-vt');
    const lotInput = document.getElementById('qp-lot');
    const dateInput = document.getElementById('qp-date');
    const trayInput = document.getElementById('qp-tray');
    const qtyInput = document.getElementById('qp-qty-val');
    const qtyTrayGrid = document.getElementById('qp-qty-tray-grid');
    const qcDongGoiRow = document.getElementById('qp-qc-dong-goi-row');
    const dgInput = document.getElementById('qp-dong-goi');
    const dropDgBtn = document.getElementById('btn-drop-qp-dong-goi');
    const dgDropdown = document.getElementById('dropdown-qp-dong-goi');
    const copiesInput = document.getElementById('qp-copies');
    const copiesMinus = document.getElementById('btn-qp-copies-minus');
    const copiesPlus = document.getElementById('btn-qp-copies-plus');
    const sampleChk = document.getElementById('qp-is-sample');
    const refBadge = document.getElementById('qp-mavt-ref-badge');

    const modeSlBtn = document.getElementById('btn-qp-mode-sl');
    const modeQcBtn = document.getElementById('btn-qp-mode-qc');
    const qpTplSmallBtn = document.getElementById('btn-qp-tpl-small');
    const qpTplLargeBtn = document.getElementById('btn-qp-tpl-large');
    const qpTplCodeBtn = document.getElementById('btn-qp-tpl-code');

    const switchQpTemplate = (tpl) => {
        quickPrintState.templateType = (tpl === 'large' || tpl === 'code') ? tpl : 'small';
        updateQuickPrintPreview();
    };
    if (qpTplSmallBtn) qpTplSmallBtn.addEventListener('click', () => switchQpTemplate('small'));
    if (qpTplLargeBtn) qpTplLargeBtn.addEventListener('click', () => switchQpTemplate('large'));
    if (qpTplCodeBtn) qpTplCodeBtn.addEventListener('click', () => switchQpTemplate('code'));

    const qpPackLevelGroup = document.getElementById('qp-pack-level-group');
    if (qpPackLevelGroup) {
        qpPackLevelGroup.addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-qp-pack-level]');
            if (!btn) return;
            const lvlKey = btn.dataset.qpPackLevel || 'unit';
            const eaVal = parseInt(btn.dataset.ea || '1', 10) || 1;
            const unitVal = (btn.dataset.unit || '').trim();
            if (lvlKey === 'outer' || lvlKey === 'inner') {
                quickPrintState.dongGoi = unitVal || 'Hộp';
                if (dgInput) {
                    dgInput.value = quickPrintState.dongGoi;
                    dgInput.dataset.userEdited = 'true';
                }
                if (qtyInput) qtyInput.value = String(eaVal);
                setQtyMode('quy-cach');
            } else {
                if (qtyInput) qtyInput.value = '1';
                setQtyMode('sl');
            }
        });
    }

    const scanMaVtBtn = document.getElementById('btn-scan-qp-mavt');
    const dropMaVtBtn = document.getElementById('btn-drop-qp-mavt');
    const maVtDropdown = document.getElementById('dropdown-qp-mavt');

    const scanTrayBtn = document.getElementById('btn-scan-qp-tray');
    const dropTrayBtn = document.getElementById('btn-drop-qp-tray');
    const trayDropdown = document.getElementById('dropdown-qp-tray');

    if (!modal) return;

    const closeModal = () => {
        if (maVtDropdown) maVtDropdown.classList.add('hidden');
        if (trayDropdown) trayDropdown.classList.add('hidden');
        if (dgDropdown) dgDropdown.classList.add('hidden');
        navigateToView('home');
    };

    const renderQpDongGoiDropdown = (query = '') => {
        if (!dgDropdown) return;
        const list = getAllDongGoiOptions(query);
        const cur = (dgInput?.value || '').trim();
        if (list.length === 0) {
            dgDropdown.classList.add('hidden');
            return;
        }
        dgDropdown.innerHTML = list.map(v => {
            const isSel = v.toLowerCase() === cur.toLowerCase();
            return `
                <button type="button" class="qp-dg-opt w-full px-2.5 py-1.5 text-left text-xs flex items-center justify-between gap-2 ${isSel ? 'bg-[#eaf3fc] text-[#0854a0] font-bold' : 'text-[#1d2d3e] hover:bg-[#f2f6fa]'}" data-val="${escapeHtmlAttr(v)}">
                    <span class="flex items-center gap-2 text-[#0a6ed1]">${getPackagingIconSvg(v)}<span class="${isSel ? 'text-[#0854a0]' : 'text-[#1d2d3e]'}">${escapeHtmlAttr(v)}</span></span>
                    ${isSel ? '<span class="text-[#0a6ed1]">✓</span>' : ''}
                </button>
            `;
        }).join('');
        dgDropdown.classList.remove('hidden');

        dgDropdown.querySelectorAll('.qp-dg-opt').forEach(opt => {
            opt.addEventListener('click', (e) => {
                e.stopPropagation();
                const val = opt.dataset.val || 'Hộp';
                quickPrintState.dongGoi = val;
                if (dgInput) {
                    dgInput.value = val;
                    dgInput.dataset.userEdited = 'true';
                }
                dgDropdown.classList.add('hidden');
                updateQuickPrintPreview();
            });
        });
    };

    const setQtyMode = (mode) => {
        quickPrintState.qtyMode = mode === 'quy-cach' ? 'quy-cach' : 'sl';
        const isQc = quickPrintState.qtyMode === 'quy-cach';
        if (modeSlBtn) {
            modeSlBtn.className = !isQc
                ? 'flex-1 py-0.5 px-1 whitespace-nowrap font-bold bg-[#0a6ed1] text-white'
                : 'flex-1 py-0.5 px-1 whitespace-nowrap font-semibold bg-white text-[#354a5f]';
        }
        if (modeQcBtn) {
            modeQcBtn.className = isQc
                ? 'flex-1 py-0.5 px-1 whitespace-nowrap font-bold bg-[#0a6ed1] text-white border-l border-[#89919a]'
                : 'flex-1 py-0.5 px-1 whitespace-nowrap font-semibold bg-white text-[#354a5f] border-l border-[#89919a]';
        }
        if (qtyTrayGrid) {
            qtyTrayGrid.className = isQc ? 'grid grid-cols-3 gap-1.5' : 'grid grid-cols-2 gap-2';
        }
        if (qcDongGoiRow) qcDongGoiRow.classList.toggle('hidden', !isQc);
        if (!isQc && dgDropdown) dgDropdown.classList.add('hidden');
        if (isQc) {
            // Nếu đã nhập Mã VT có trong danh mục thì tự gợi ý Đóng gói & Quy cách nếu chưa tự sửa
            const curCode = (maVtInput?.value || '').trim().toUpperCase();
            if (curCode) {
                const match = getQuickPrintCatalogMap().get(curCode);
                if (match) {
                    if (match.dong_goi && dgInput && !dgInput.dataset.userEdited) {
                        quickPrintState.dongGoi = match.dong_goi;
                        dgInput.value = match.dong_goi;
                    }
                    if (match.quy_cach && Number(match.quy_cach) > 0 && qtyInput && qtyInput.value === '1') {
                        qtyInput.value = String(match.quy_cach);
                    }
                }
            }
            if (dgInput && !dgInput.value.trim()) {
                dgInput.value = quickPrintState.dongGoi || 'Hộp';
            }
        }
        updateQuickPrintPreview();
    };

    const renderMaVtDropdown = (query = '') => {
        if (!maVtDropdown) return;
        const catalog = Array.from(getQuickPrintCatalogMap().values());
        const q = (query || '').trim();
        const matches = (q
            ? catalog.filter(c => matchesFullTextSearch([c.ma_vt, c.ten_vt], q))
            : catalog
        ).sort((a, b) => a.ma_vt.localeCompare(b.ma_vt, 'vi')).slice(0, 30);

        if (matches.length === 0) {
            maVtDropdown.classList.add('hidden');
            return;
        }
        maVtDropdown.innerHTML = matches.map(m => `
            <button type="button" class="qp-mavt-opt w-full px-2.5 py-1.5 text-left hover:bg-[#eaf3fc] flex flex-col gap-0.5" data-mavt="${escapeHtmlAttr(m.ma_vt)}">
                <div class="flex items-center justify-between gap-2">
                    <span class="font-mono font-bold text-xs text-[#0854a0]">${escapeHtmlAttr(m.ma_vt)}</span>
                    ${m.tray ? `<span class="font-mono text-[10px] text-[#556b82]">${escapeHtmlAttr(m.tray)}</span>` : ''}
                </div>
                <span class="text-[11px] text-[#1d2d3e] truncate">${escapeHtmlAttr(m.ten_vt || '—')}</span>
            </button>
        `).join('');
        maVtDropdown.classList.remove('hidden');

        maVtDropdown.querySelectorAll('.qp-mavt-opt').forEach(opt => {
            opt.addEventListener('click', (e) => {
                e.stopPropagation();
                const picked = opt.dataset.mavt || '';
                if (maVtInput) maVtInput.value = picked;
                applyQuickPrintMaVtReference(picked, true);
                maVtDropdown.classList.add('hidden');
                updateQuickPrintPreview();
                if (lotInput) lotInput.focus();
            });
        });
    };

    const renderTrayDropdown = (query = '') => {
        if (!trayDropdown) return;
        const set = new Set();
        (state.tonKhoList || []).forEach(r => {
            const t = String(r.tray || '').trim().toUpperCase();
            if (t) set.add(t);
        });
        const q = (query || '').trim().toUpperCase();
        const list = Array.from(set)
            .sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }))
            .filter(t => !q || t.includes(q));

        if (list.length === 0) {
            trayDropdown.classList.add('hidden');
            return;
        }
        const cur = (trayInput?.value || '').trim().toUpperCase();
        trayDropdown.innerHTML = list.map(t => {
            const isSel = t === cur;
            return `
                <button type="button" class="qp-tray-opt w-full px-2.5 py-1.5 text-left text-xs font-mono flex items-center justify-between ${isSel ? 'bg-[#eaf3fc] text-[#0854a0] font-bold' : 'text-[#1d2d3e] hover:bg-[#f2f6fa]'}" data-val="${escapeHtmlAttr(t)}">
                    <span>${escapeHtmlAttr(t)}</span>
                    ${isSel ? '<span class="text-[#0a6ed1]">✓</span>' : ''}
                </button>
            `;
        }).join('');
        trayDropdown.classList.remove('hidden');

        trayDropdown.querySelectorAll('.qp-tray-opt').forEach(opt => {
            opt.addEventListener('click', (e) => {
                e.stopPropagation();
                if (trayInput) trayInput.value = opt.dataset.val || '';
                trayDropdown.classList.add('hidden');
                updateQuickPrintPreview();
            });
        });
    };

    if (openBtn) openBtn.addEventListener('click', openQuickPrintModal);
    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    if (cancelBtn) cancelBtn.addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
    });

    if (modeSlBtn) modeSlBtn.addEventListener('click', () => setQtyMode('sl'));
    if (modeQcBtn) modeQcBtn.addEventListener('click', () => setQtyMode('quy-cach'));

    if (maVtInput) {
        const ctrl = attachPdaScanReplaceBehavior(maVtInput);
        window._armQpMaVtReplace = (val) => armPdaScanReplace(maVtInput, val);
        const clearQpReplaceGuard = () => { if (ctrl) ctrl.clear(); };

        maVtInput.addEventListener('input', () => {
            applyQuickPrintMaVtReference(maVtInput.value, false);
            renderMaVtDropdown(maVtInput.value);
            updateQuickPrintPreview();
        });
        maVtInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                clearQpReplaceGuard();
                handleQuickPrintScanMaVt(maVtInput.value);
                nativeHideKeyboardSoon();
            } else if (e.key === 'Escape' && maVtDropdown) {
                clearQpReplaceGuard();
                maVtDropdown.classList.add('hidden');
            }
        });
    }

    if (tenInput) {
        tenInput.addEventListener('input', () => {
            tenInput.dataset.autoFilled = 'false';
            updateQuickPrintPreview();
        });
    }

    if (lotInput) lotInput.addEventListener('input', updateQuickPrintPreview);

    if (dateInput) {
        dateInput.addEventListener('input', updateQuickPrintPreview);
        dateInput.addEventListener('blur', () => {
            dateInput.value = formatQuickPrintDateDot(dateInput.value);
            updateQuickPrintPreview();
        });
    }

    if (qtyInput) qtyInput.addEventListener('input', updateQuickPrintPreview);

    if (dgInput) {
        attachPdaScanReplaceBehavior(dgInput);
        dgInput.addEventListener('focus', () => {
            if (maVtDropdown) maVtDropdown.classList.add('hidden');
            if (trayDropdown) trayDropdown.classList.add('hidden');
            renderQpDongGoiDropdown('');
        });
        dgInput.addEventListener('input', () => {
            dgInput.dataset.userEdited = 'true';
            quickPrintState.dongGoi = dgInput.value.trim() || 'Hộp';
            renderQpDongGoiDropdown(dgInput.value);
            updateQuickPrintPreview();
        });
        dgInput.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && dgDropdown) {
                dgDropdown.classList.add('hidden');
            } else if (e.key === 'Enter') {
                e.preventDefault();
                const val = dgInput.value.trim();
                clearPdaScanReplace(dgInput);
                if (!val) {
                    if (dgDropdown) dgDropdown.classList.add('hidden');
                    focusFormFieldEnd(qtyInput);
                    return;
                }
                const picked = matchDroplistOption(val, getAllDongGoiOptions(''));
                if (picked) {
                    dgInput.value = picked;
                    dgInput.dataset.userEdited = 'true';
                    quickPrintState.dongGoi = picked;
                    if (dgDropdown) dgDropdown.classList.add('hidden');
                    clearWrongScanFeedback(dgInput);
                    armPdaScanReplace(dgInput, picked);
                    updateQuickPrintPreview();
                    playScanStepBeep();
                    focusFormFieldEnd(qtyInput);
                } else {
                    playErrorSoundAndVibrate();
                    showToast(`Không có "${val}" trong Đóng gói`, true);
                    applyWrongScanFeedback(dgInput, val, 'form');
                    focusFormFieldEnd(dgInput);
                }
            }
        });
    }

    if (dropDgBtn) {
        dropDgBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (maVtDropdown) maVtDropdown.classList.add('hidden');
            if (trayDropdown) trayDropdown.classList.add('hidden');
            if (dgDropdown && !dgDropdown.classList.contains('hidden')) {
                dgDropdown.classList.add('hidden');
            } else {
                renderQpDongGoiDropdown('');
            }
        });
    }

    if (trayInput) {
        attachPdaScanReplaceBehavior(trayInput, { uppercase: true });
        trayInput.addEventListener('input', () => {
            enforceUppercaseInputValue(trayInput);
            renderTrayDropdown(trayInput.value);
            updateQuickPrintPreview();
        });
        trayInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                enforceUppercaseInputValue(trayInput);
                if (trayDropdown) trayDropdown.classList.add('hidden');
                updateQuickPrintPreview();
                armPdaScanReplace(trayInput, trayInput.value);
                moveCaretToEnd(trayInput);
                nativeHideKeyboardSoon();
            } else if (e.key === 'Escape' && trayDropdown) {
                trayDropdown.classList.add('hidden');
            }
        });
    }

    if (sampleChk) sampleChk.addEventListener('change', updateQuickPrintPreview);

    if (copiesMinus && copiesInput) {
        copiesMinus.addEventListener('click', () => {
            const v = Math.max(1, (parseInt(copiesInput.value, 10) || 1) - 1);
            copiesInput.value = v;
        });
    }
    if (copiesPlus && copiesInput) {
        copiesPlus.addEventListener('click', () => {
            const v = Math.min(999, (parseInt(copiesInput.value, 10) || 1) + 1);
            copiesInput.value = v;
        });
    }

    if (dropMaVtBtn) {
        dropMaVtBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (trayDropdown) trayDropdown.classList.add('hidden');
            if (maVtDropdown && !maVtDropdown.classList.contains('hidden')) {
                maVtDropdown.classList.add('hidden');
            } else {
                renderMaVtDropdown(maVtInput?.value || '');
            }
        });
    }

    if (scanMaVtBtn) {
        scanMaVtBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (maVtDropdown) maVtDropdown.classList.add('hidden');
            openCameraScanner('qp-mavt');
        });
    }

    if (dropTrayBtn) {
        dropTrayBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (maVtDropdown) maVtDropdown.classList.add('hidden');
            if (trayDropdown && !trayDropdown.classList.contains('hidden')) {
                trayDropdown.classList.add('hidden');
            } else {
                renderTrayDropdown('');
            }
        });
    }

    if (scanTrayBtn) {
        scanTrayBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (trayDropdown) trayDropdown.classList.add('hidden');
            openCameraScanner('qp-tray');
        });
    }

    document.addEventListener('click', (e) => {
        if (maVtDropdown && !maVtDropdown.classList.contains('hidden')) {
            if (!maVtDropdown.contains(e.target) && e.target !== maVtInput && !dropMaVtBtn?.contains(e.target)) {
                maVtDropdown.classList.add('hidden');
            }
        }
        if (trayDropdown && !trayDropdown.classList.contains('hidden')) {
            if (!trayDropdown.contains(e.target) && e.target !== trayInput && !dropTrayBtn?.contains(e.target)) {
                trayDropdown.classList.add('hidden');
            }
        }
        if (dgDropdown && !dgDropdown.classList.contains('hidden')) {
            if (!dgDropdown.contains(e.target) && e.target !== dgInput && !dropDgBtn?.contains(e.target)) {
                dgDropdown.classList.add('hidden');
            }
        }
    });

    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            if (quickPrintState.activeView === 'vc') {
                const vcSender = document.getElementById('qp-vc-sender');
                const vcMaNx = document.getElementById('qp-vc-manx');
                const vcReceiver = document.getElementById('qp-vc-receiver');
                const vcMucDich = document.getElementById('qp-vc-mucdich');
                if (vcSender) vcSender.value = 'WHB4';
                if (vcMaNx) vcMaNx.value = '';
                if (vcReceiver) vcReceiver.value = '';
                if (vcMucDich) vcMucDich.value = '';
                updateQuickVcPreview(true);
                if (vcReceiver) vcReceiver.focus();
                return;
            }
            if (quickPrintState.activeView === 'loc') {
                const shelfEl = document.getElementById('qp-loc-shelf');
                const fromEl = document.getElementById('qp-loc-from');
                const toEl = document.getElementById('qp-loc-to');
                const copiesEl = document.getElementById('qp-loc-copies');
                const padLbl = document.getElementById('lbl-qp-loc-pad');
                quickPrintState.locPadDigits = 2;
                quickPrintState.locDirty = false;
                if (shelfEl) shelfEl.value = '';
                if (fromEl) fromEl.value = '';
                if (toEl) toEl.value = '';
                if (copiesEl) copiesEl.value = '1';
                if (padLbl) padLbl.textContent = '2 số (01)';
                updateQuickLocUI(true);
                if (shelfEl) shelfEl.focus();
                return;
            }
            if (maVtInput) maVtInput.value = '';
            if (tenInput) {
                tenInput.value = '';
                tenInput.dataset.autoFilled = 'false';
            }
            if (lotInput) lotInput.value = '';
            if (dateInput) dateInput.value = '';
            if (trayInput) trayInput.value = '';
            if (qtyInput) qtyInput.value = '1';
            quickPrintState.dongGoi = 'Hộp';
            if (dgInput) {
                dgInput.value = 'Hộp';
                delete dgInput.dataset.userEdited;
            }
            if (dgDropdown) dgDropdown.classList.add('hidden');
            if (copiesInput) copiesInput.value = '1';
            if (sampleChk) sampleChk.checked = true;
            if (refBadge) refBadge.classList.add('hidden');
            setQtyMode('sl');
            if (maVtInput) maVtInput.focus();
        });
    }

    if (execBtn) {
        execBtn.addEventListener('click', async () => {
            if (quickPrintState.activeView === 'vc') {
                const recVal = (document.getElementById('qp-vc-receiver')?.value || '').trim();
                if (!recVal) {
                    showToast('Chưa nhập Người nhận', true);
                    document.getElementById('qp-vc-receiver')?.focus();
                    return;
                }
                if (!quickPrintState.vcEntries || quickPrintState.vcEntries.length === 0) {
                    quickPrintState.vcEntries = buildQuickVcEntries();
                }
                const selected = quickPrintState.vcEntries.filter(e => e.selected);
                if (selected.length === 0) {
                    showToast('Chưa chọn phiếu nào', true);
                    return;
                }
                executeDirectPrintShippingEntries(selected);
                return;
            }

            if (quickPrintState.activeView === 'loc') {
                const shelfVal = (document.getElementById('qp-loc-shelf')?.value || '').trim();
                if (!shelfVal) {
                    showToast('Chưa nhập tên Kệ', true);
                    document.getElementById('qp-loc-shelf')?.focus();
                    return;
                }
                const selectedCodes = (quickPrintState.locEntries || []).filter(e => e.selected).map(e => e.code);
                if (selectedCodes.length === 0) {
                    showToast('Chưa chọn mã Location nào', true);
                    return;
                }
                const copies = Math.max(1, parseInt(document.getElementById('qp-loc-copies')?.value || '1', 10) || 1);
                executeQuickPrintLocations(selectedCodes, copies);
                return;
            }

            const item = buildQuickPrintItem();
            if (!item.ma_vt) {
                showToast('Chưa nhập Mã VT', true);
                if (maVtInput) maVtInput.focus();
                return;
            }
            if (dateInput) dateInput.value = item.date;

            const copies = Math.max(1, parseInt(copiesInput?.value || '1', 10) || 1);
            const isSample = sampleChk ? sampleChk.checked : true;

            state.printTemplateOverride = null;
            state.printPackLevel = null;
            state.printSampleUserOverridden = false;
            state.selectedItem = item;
            state.selectedDh = null;
            state.isRelabel = isSample;
            state.printQty = copies;

            await doPrintItem();
        });
    }

    // Chuyển đổi giữa 3 view con: Tem Vật Tư | Phiếu VC | Location
    const tabTemBtn = document.getElementById('tab-qp-tem');
    const tabVcBtn = document.getElementById('tab-qp-vc');
    const tabLocBtn = document.getElementById('tab-qp-loc');
    const panelTem = document.getElementById('panel-qp-tem');
    const panelVc = document.getElementById('panel-qp-vc');
    const panelLoc = document.getElementById('panel-qp-loc');
    const copyVcBtn = document.getElementById('btn-copy-qp-vc');
    const execBtnText = document.getElementById('btn-exec-quick-print-text');

    const switchQuickPrintView = (which) => {
        quickPrintState.activeView = (which === 'vc' || which === 'loc') ? which : 'tem';
        const isTem = quickPrintState.activeView === 'tem';
        const isVc = quickPrintState.activeView === 'vc';
        const isLoc = quickPrintState.activeView === 'loc';
        if (panelTem) panelTem.classList.toggle('hidden', !isTem);
        if (panelVc) panelVc.classList.toggle('hidden', !isVc);
        if (panelLoc) panelLoc.classList.toggle('hidden', !isLoc);
        if (copyVcBtn) copyVcBtn.classList.toggle('hidden', !isVc);
        if (execBtnText) {
            const execBtn = document.getElementById('btn-exec-quick-print');
            if (isVc) {
                execBtnText.classList.add('hidden');
                if (execBtn) execBtn.title = 'In Phiếu Vận Chuyển';
            } else if (isLoc) {
                const cnt = (quickPrintState.locEntries || []).filter(e => e.selected).length;
                execBtnText.textContent = String(cnt);
                execBtnText.classList.toggle('hidden', cnt <= 0);
                if (execBtn) execBtn.title = cnt > 0 ? `In Location (${cnt})` : 'In Location';
            } else {
                execBtnText.classList.add('hidden');
                if (execBtn) execBtn.title = 'In Tem';
            }
        }

        const activeTabCls = 'flex-1 py-1.5 px-2 text-center bg-white text-[#0a6ed1] font-bold border-t-2 border-t-[#0a6ed1] border-x border-x-[#b5bec7] -mb-px rounded-t-[2px] truncate';
        const idleTabCls = 'flex-1 py-1.5 px-2 text-center bg-[#e8ecef] text-[#495c70] hover:bg-[#f2f4f6] font-semibold border-t-2 border-t-transparent border-x border-x-[#c5ccd3] rounded-t-[2px] truncate';

        if (tabTemBtn) tabTemBtn.className = isTem ? activeTabCls : idleTabCls;
        if (tabVcBtn) tabVcBtn.className = isVc ? activeTabCls : idleTabCls;
        if (tabLocBtn) tabLocBtn.className = isLoc ? activeTabCls : idleTabCls;

        if (isVc) {
            updateQuickVcPreview(true);
        } else if (isLoc) {
            updateQuickLocUI(quickPrintState.locEntries.length === 0);
        } else {
            updateQuickPrintPreview();
        }
    };

    if (tabTemBtn) tabTemBtn.addEventListener('click', () => switchQuickPrintView('tem'));
    if (tabVcBtn) tabVcBtn.addEventListener('click', () => switchQuickPrintView('vc'));
    if (tabLocBtn) tabLocBtn.addEventListener('click', () => switchQuickPrintView('loc'));

    // Sự kiện các trường trong view In Location (Kệ A, B... từ 1 -> N)
    const locShelfInput = document.getElementById('qp-loc-shelf');
    const locFromInput = document.getElementById('qp-loc-from');
    const locToInput = document.getElementById('qp-loc-to');
    const locDropShelfBtn = document.getElementById('btn-drop-qp-loc-shelf');
    const locPadBtn = document.getElementById('btn-qp-loc-pad');
    const locPadLbl = document.getElementById('lbl-qp-loc-pad');
    const locSelectAllBtn = document.getElementById('btn-qp-loc-select-all');
    const locClearAllBtn = document.getElementById('btn-qp-loc-clear-all');

    if (locShelfInput) {
        attachPdaScanReplaceBehavior(locShelfInput, { uppercase: true });
    }
    [locShelfInput, locFromInput, locToInput].forEach(el => {
        if (el) el.addEventListener('input', () => {
            if (el === locShelfInput) enforceUppercaseInputValue(locShelfInput);
            quickPrintState.locDirty = true;
            updateQuickLocUI(true);
        });
    });

    if (locDropShelfBtn && locShelfInput) {
        locDropShelfBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
            const options = letters.map(ch => ({ id: ch, label: `Kệ ${ch}` }));
            const cur = (locShelfInput.value || '').trim().toUpperCase();
            if (typeof openSapChecklistDroplist === 'function') {
                openSapChecklistDroplist(locShelfInput, {
                    options,
                    selected: cur ? [cur] : [],
                    multi: false,
                    onApply: (vals) => {
                        if (vals && vals[0]) {
                            locShelfInput.value = vals[0];
                            quickPrintState.locDirty = true;
                            updateQuickLocUI(true);
                        }
                    }
                });
            }
        });
    }

    if (locPadBtn) {
        locPadBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const padOptions = [
                { id: '2', label: '2 số (01)' },
                { id: '3', label: '3 số (001)' },
                { id: '0', label: 'Không số 0 (1)' }
            ];
            if (typeof openSapChecklistDroplist === 'function') {
                openSapChecklistDroplist(locPadBtn, {
                    options: padOptions,
                    selected: [String(quickPrintState.locPadDigits)],
                    multi: false,
                    onApply: (vals) => {
                        if (!vals || !vals[0]) return;
                        quickPrintState.locPadDigits = parseInt(vals[0], 10) || 0;
                        const found = padOptions.find(o => o.id === vals[0]);
                        if (locPadLbl && found) locPadLbl.textContent = found.label;
                        quickPrintState.locDirty = true;
                        updateQuickLocUI(true);
                    }
                });
            }
        });
    }

    syncQuickPrintDongGoiPreviewChip();

    if (locSelectAllBtn) {
        locSelectAllBtn.addEventListener('click', () => {
            quickPrintState.locEntries.forEach(e => { e.selected = true; });
            updateQuickLocUI(false);
        });
    }
    if (locClearAllBtn) {
        locClearAllBtn.addEventListener('click', () => {
            quickPrintState.locEntries.forEach(e => { e.selected = false; });
            updateQuickLocUI(false);
        });
    }

    // Sự kiện các trường trong view Phiếu Vận Chuyển nhanh
    const vcSender = document.getElementById('qp-vc-sender');
    const vcMaNx = document.getElementById('qp-vc-manx');
    const vcReceiver = document.getElementById('qp-vc-receiver');
    const vcMucDich = document.getElementById('qp-vc-mucdich');
    const vcAddKienBtn = document.getElementById('btn-qp-vc-add-kien');

    [vcSender, vcMaNx, vcReceiver, vcMucDich].forEach(el => {
        if (el) el.addEventListener('input', () => updateQuickVcPreview(false));
    });

    if (vcAddKienBtn && vcReceiver) {
        vcAddKienBtn.addEventListener('click', () => {
            const cur = vcReceiver.value.trim();
            const tpl = 'Số Lượng : 1 Kiện\nGửi : ';
            vcReceiver.value = cur ? `${cur}\n___________\n${tpl}` : tpl;
            vcReceiver.focus();
            vcReceiver.setSelectionRange(vcReceiver.value.length, vcReceiver.value.length);
            updateQuickVcPreview(true);
        });
    }

    if (copyVcBtn) {
        copyVcBtn.addEventListener('click', async () => {
            const recVal = (vcReceiver?.value || '').trim();
            if (!recVal) {
                showToast('Chưa nhập Người nhận', true);
                if (vcReceiver) vcReceiver.focus();
                return;
            }
            const textToCopy = buildQuickVcCopyText();
            const copiedOk = await copyTextWithFallback(textToCopy);
            if (copiedOk) {
                showToast('Đã copy thông tin');
            } else {
                showToast('Lỗi sao chép', true);
            }
        });
    }

    setQtyMode('sl');
    switchQuickPrintView('tem');
}

// =========================================================================
// QUẢN LÝ NHÂN SỰ TRONG APP NHỎ (TAB NHÂN SỰ TRONG CÀI ĐẶT - PHONG CÁCH SAP ERP)
// =========================================================================
const IN_TEM_DEFAULT_AVATAR = 'https://t4.ftcdn.net/jpg/05/49/98/39/360_F_549983970_bRCkYfk0P6PP5fKbMhZMIb07vs1cACai.jpg';
const IN_TEM_AVAILABLE_VIEWS = [
    { id: 'view-phat-trien', label: 'Tổng Quan' },
    { id: 'view-san-pham', label: 'Sản Phẩm' },
    { id: 'view-ton-kho', label: 'Tồn Kho' },
    { id: 'view-don-hang', label: 'Đơn Hàng' },
    { id: 'view-chi-tiet', label: 'Chi Tiết' }
];
const IN_TEM_ROLE_OPTIONS = [
    { id: 'Admin', label: 'Admin', subInfo: 'Toàn quyền' },
    { id: 'User', label: 'User', subInfo: 'Nhân viên' },
    { id: 'View', label: 'View', subInfo: 'Chỉ xem' }
];

const inTemUserState = {
    users: [],
    nganhOptions: [],
    searchQuery: '',
    isLoading: false
};

function formatInTemTimeAgo(isoString) {
    if (!isoString) return '';
    try {
        const then = new Date(isoString).getTime();
        if (isNaN(then)) return '';
        const diff = Math.max(0, Math.floor((Date.now() - then) / 1000));
        if (diff < 60) return `${diff}s trước`;
        const mins = Math.floor(diff / 60);
        if (mins < 60) return `${mins}p trước`;
        const hours = Math.floor(mins / 60);
        if (hours < 24) return `${hours}h trước`;
        const days = Math.floor(hours / 24);
        return `${days}d trước`;
    } catch (e) {
        return '';
    }
}

function getLoggedInUserGmail() {
    try {
        const raw = sessionStorage.getItem('loggedInUser');
        if (raw) {
            const u = JSON.parse(raw);
            if (u && u.gmail) return String(u.gmail).trim().toLowerCase();
        }
    } catch (e) { }
    return '';
}

let activeSapDroplistCleanup = null;

function closeSapInlineDroplist() {
    const existing = document.getElementById('sap-inline-droplist');
    if (existing) existing.remove();
    if (typeof activeSapDroplistCleanup === 'function') {
        activeSapDroplistCleanup();
        activeSapDroplistCleanup = null;
    }
}

// Droplist xổ gọn ngay dưới nút bấm (cuộn mượt, tự lật lên nếu sát đáy màn hình, phong cách SAP ERP)
function openSapChecklistDroplist(triggerBtn, { options, selected = [], multi = true, onApply }) {
    if (!triggerBtn) return;

    // Bấm lại cùng nút đang mở -> đóng lại
    const existing = document.getElementById('sap-inline-droplist');
    if (existing && existing._triggerBtn === triggerBtn) {
        closeSapInlineDroplist();
        return;
    }
    closeSapInlineDroplist();

    const rect = triggerBtn.getBoundingClientRect();
    const dropW = !multi
        ? Math.max(Math.round(rect.width), 132)
        : Math.min(window.innerWidth - 16, options.length > 6 ? 248 : Math.max(Math.round(rect.width), 192));

    const pop = document.createElement('div');
    pop.id = 'sap-inline-droplist';
    pop._triggerBtn = triggerBtn;
    pop.className = 'fixed z-[70] bg-white border border-[#89919a] rounded-[2px] shadow-lg flex flex-col overflow-hidden text-xs';
    pop.style.width = `${dropW}px`;

    const showSearch = multi && options.length > 6;
    const selectedSet = new Set((selected || []).map(s => String(s).trim()).filter(Boolean));

    pop.innerHTML = `
        ${showSearch ? `
        <div class="p-1.5 bg-[#f5f7f9] border-b border-[#d5dbe1] shrink-0">
            <input type="text" class="sap-dl-search erp-input w-full text-xs px-2 py-1" autocomplete="off" placeholder="Lọc...">
        </div>` : ''}
        ${multi ? `
        <div class="px-2 py-1 bg-[#f5f7f9] border-b border-[#e5e9ec] flex items-center justify-between text-[10.5px] text-[#556b82] shrink-0">
            <span>Chọn: <strong class="sap-dl-count text-[#0854a0] font-mono">${selectedSet.size}/${options.length}</strong></span>
            <div class="flex items-center gap-1.5">
                <button type="button" class="sap-dl-all text-[#0a6ed1] font-bold hover:underline">Tất cả</button>
                <span class="text-[#bfc7ce]">|</span>
                <button type="button" class="sap-dl-clear text-[#556b82] hover:text-[#bb0000] font-semibold">Bỏ</button>
            </div>
        </div>` : ''}
        <div class="sap-dl-items max-h-48 overflow-y-auto divide-y divide-[#eef1f4] bg-white"></div>
        ${multi ? `
        <div class="px-2 py-1.5 bg-[#eff2f5] border-t border-[#c1c8d0] flex items-center justify-end gap-1.5 shrink-0">
            <button type="button" class="sap-dl-cancel erp-btn px-2.5 py-1 text-[11px] font-semibold">Hủy</button>
            <button type="button" class="sap-dl-apply erp-btn-primary w-9 h-7 flex items-center justify-center p-0" title="Lưu" aria-label="Lưu">${getSaveFloppyIconSvg('w-3.5 h-3.5')}</button>
        </div>` : ''}
    `;

    document.body.appendChild(pop);

    const itemsEl = pop.querySelector('.sap-dl-items');
    const countEl = pop.querySelector('.sap-dl-count');
    const searchInput = pop.querySelector('.sap-dl-search');

    const updateCount = () => {
        if (countEl) countEl.textContent = `${selectedSet.size}/${options.length}`;
    };

    const renderList = (kw = '') => {
        const filtered = kw
            ? options.filter(o => matchesFullTextSearch([o.label, o.subInfo, o.id], kw))
            : options;

        if (filtered.length === 0) {
            itemsEl.innerHTML = '<div class="py-3 text-center text-[11px] text-[#556b82]">Không có kết quả</div>';
            return;
        }

        itemsEl.innerHTML = filtered.map(opt => {
            const checked = selectedSet.has(opt.id);
            if (!multi) {
                return `
                    <button type="button" class="sap-dl-single w-full px-2.5 py-1.5 text-left text-xs flex items-center justify-between gap-2 ${checked ? 'bg-[#eaf3fc] text-[#0854a0] font-bold' : 'text-[#1d2d3e] hover:bg-[#f2f6fa]'}" data-val="${escapeHtmlAttr(opt.id)}">
                        <span class="truncate">${escapeHtmlAttr(opt.label)}</span>
                        ${checked ? '<span class="text-[#0a6ed1] shrink-0">✓</span>' : ''}
                    </button>
                `;
            }
            return `
                <label class="px-2 py-1.5 flex items-center gap-1.5 cursor-pointer hover:bg-[#eaf3fc] text-xs select-none ${checked ? 'bg-[#f3f8fd]' : ''}">
                    <input type="checkbox" class="sap-dl-cb w-3.5 h-3.5 accent-[#0a6ed1] shrink-0" value="${escapeHtmlAttr(opt.id)}" ${checked ? 'checked' : ''}>
                    <span class="flex-1 truncate font-medium text-[#1d2d3e]">${escapeHtmlAttr(opt.label)}</span>
                    ${opt.subInfo ? `<span class="text-[10px] text-[#556b82] shrink-0 truncate max-w-[96px]">${escapeHtmlAttr(opt.subInfo)}</span>` : ''}
                </label>
            `;
        }).join('');

        if (!multi) {
            itemsEl.querySelectorAll('.sap-dl-single').forEach(btn => {
                btn.onclick = (ev) => {
                    ev.stopPropagation();
                    const val = btn.dataset.val || '';
                    closeSapInlineDroplist();
                    if (onApply) onApply([val]);
                };
            });
        } else {
            itemsEl.querySelectorAll('.sap-dl-cb').forEach(cb => {
                cb.onchange = () => {
                    if (cb.checked) selectedSet.add(cb.value);
                    else selectedSet.delete(cb.value);
                    updateCount();
                };
            });
        }
    };

    renderList('');

    // Định vị chuẩn ngay dưới nút bấm (tự lật lên trên nếu không đủ chỗ bên dưới)
    const popRect = pop.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 8;
    const spaceAbove = rect.top - 8;
    let top = rect.bottom + 3;
    if (popRect.height > spaceBelow && spaceAbove > spaceBelow) {
        top = Math.max(8, rect.top - popRect.height - 3);
    } else if (top + popRect.height > window.innerHeight - 8) {
        top = Math.max(8, window.innerHeight - popRect.height - 8);
    }

    let left = rect.left;
    if (left + dropW > window.innerWidth - 8) {
        left = Math.max(8, window.innerWidth - dropW - 8);
    }
    pop.style.top = `${Math.round(top)}px`;
    pop.style.left = `${Math.round(left)}px`;

    if (searchInput) {
        searchInput.oninput = () => renderList(searchInput.value);
    }
    pop.querySelector('.sap-dl-all')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        itemsEl.querySelectorAll('.sap-dl-cb').forEach(cb => {
            cb.checked = true;
            selectedSet.add(cb.value);
        });
        updateCount();
    });
    pop.querySelector('.sap-dl-clear')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        selectedSet.clear();
        itemsEl.querySelectorAll('.sap-dl-cb').forEach(cb => cb.checked = false);
        updateCount();
    });
    pop.querySelector('.sap-dl-cancel')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        closeSapInlineDroplist();
    });
    pop.querySelector('.sap-dl-apply')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const vals = Array.from(selectedSet);
        closeSapInlineDroplist();
        if (onApply) onApply(vals);
    });

    const onOutsideClick = (ev) => {
        if (!pop.contains(ev.target) && !triggerBtn.contains(ev.target)) {
            closeSapInlineDroplist();
        }
    };
    const onKeyDown = (ev) => {
        if (ev.key === 'Escape') closeSapInlineDroplist();
    };
    setTimeout(() => {
        document.addEventListener('click', onOutsideClick);
        document.addEventListener('keydown', onKeyDown);
    }, 10);

    activeSapDroplistCleanup = () => {
        document.removeEventListener('click', onOutsideClick);
        document.removeEventListener('keydown', onKeyDown);
    };
}

function openSapUserActionModal({ title, desc, inputType = 'text', initialValue = '', showInput = true, uppercase = false, confirmText = 'Xác nhận', isDanger = false, isWarning = false, onConfirm, onCancel = null }) {
    const modal = document.getElementById('modal-sap-user-action');
    const titleEl = document.getElementById('sap-user-action-title');
    const descEl = document.getElementById('sap-user-action-desc');
    const inputWrap = document.getElementById('sap-user-action-input-wrap');
    const inputEl = document.getElementById('sap-user-action-input');
    const closeBtn = document.getElementById('btn-close-sap-user-action');
    const cancelBtn = document.getElementById('btn-cancel-sap-user-action');
    const confirmBtn = document.getElementById('btn-confirm-sap-user-action');
    if (!modal) return;

    if (titleEl) titleEl.textContent = title || 'Thao Tác';
    if (descEl) descEl.textContent = desc || '';
    if (inputWrap) inputWrap.classList.toggle('hidden', !showInput);
    if (inputEl) {
        attachPdaScanReplaceBehavior(inputEl, { preserveTapFocus: true });
        inputEl.type = inputType;
        inputEl.value = uppercase ? String(initialValue || '').toUpperCase() : initialValue;
        inputEl.classList.toggle('uppercase', Boolean(uppercase));
        inputEl.oninput = uppercase ? () => enforceUppercaseInputValue(inputEl) : null;
        if (inputEl.value.trim()) {
            armPdaScanReplace(inputEl, inputEl.value);
        } else {
            clearPdaScanReplace(inputEl);
        }
    }
    if (confirmBtn) {
        const actionLabel = confirmText || 'Lưu';
        confirmBtn.title = actionLabel;
        confirmBtn.setAttribute('aria-label', actionLabel);
        if (isDanger) {
            confirmBtn.textContent = actionLabel;
            confirmBtn.className = 'bg-[#bb0000] hover:bg-[#990000] text-white border border-[#8f0000] rounded-[2px] px-4 py-1.5 text-xs font-bold';
        } else if (isWarning) {
            confirmBtn.textContent = actionLabel;
            confirmBtn.className = 'bg-[#d97706] hover:bg-[#b45309] text-white border border-[#92400e] rounded-[2px] px-3.5 py-1.5 text-xs font-bold';
        } else {
            confirmBtn.innerHTML = getSaveFloppyIconSvg('w-4 h-4');
            confirmBtn.className = 'erp-btn-primary w-10 h-8 flex items-center justify-center p-0';
        }
    }

    const closeModal = () => modal.classList.add('hidden');
    const cancelAndClose = () => {
        closeModal();
        if (typeof onCancel === 'function') onCancel();
    };
    if (closeBtn) closeBtn.onclick = cancelAndClose;
    if (cancelBtn) cancelBtn.onclick = cancelAndClose;
    modal.onclick = (e) => { if (e.target === modal) cancelAndClose(); };

    const submit = async () => {
        const val = showInput ? (inputEl?.value || '').trim() : '';
        if (showInput && !val) {
            showToast('Chưa nhập thông tin', true);
            inputEl?.focus();
            return;
        }
        closeModal();
        if (onConfirm) await onConfirm(val);
    };

    if (confirmBtn) confirmBtn.onclick = submit;
    if (inputEl) {
        inputEl.onkeydown = (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                submit();
            }
        };
    }

    modal.classList.remove('hidden');
    if (showInput && inputEl) {
        setTimeout(() => {
            inputEl.focus();
            inputEl.select();
        }, 60);
    }
}

async function fetchInTemUsers() {
    const listEl = document.getElementById('in-tem-user-list');
    if (!listEl || inTemUserState.isLoading) return;
    inTemUserState.isLoading = true;
    if (inTemUserState.users.length === 0) {
        listEl.innerHTML = '<div class="py-6 text-center text-xs text-[#556b82]">Đang tải...</div>';
    }

    try {
        const loadNganh = async () => {
            const industryMap = new Map();
            let from = 0;
            const step = 1000;
            while (true) {
                const { data, error } = await sb.from('san_pham').select('nganh, phu_trach').range(from, from + step - 1);
                if (error || !data || data.length === 0) break;
                data.forEach(item => {
                    const ng = String(item.nganh || '').trim();
                    if (ng && !industryMap.has(ng)) {
                        industryMap.set(ng, String(item.phu_trach || '').trim());
                    }
                });
                if (data.length < step) break;
                from += step;
            }
            return Array.from(industryMap, ([nganh, pt]) => ({ id: nganh, label: nganh, subInfo: pt }))
                .sort((a, b) => a.label.localeCompare(b.label, 'vi'));
        };

        const [{ data: users, error }, nganhOpts] = await Promise.all([
            sb.from('user').select('*').order('ho_ten'),
            loadNganh()
        ]);
        if (error) throw error;

        inTemUserState.users = users || [];
        inTemUserState.nganhOptions = nganhOpts;
        renderInTemUserList();
        updateHomeTilesUI();
        renderQuickViewsStrip();
    } catch (err) {
        console.error('Lỗi tải danh sách nhân sự:', err);
        listEl.innerHTML = `<div class="py-6 text-center text-xs text-[#bb0000]">Lỗi tải nhân sự</div>`;
        showToast('Lỗi tải nhân sự', true);
    } finally {
        inTemUserState.isLoading = false;
    }
}

function renderInTemUserList() {
    const listEl = document.getElementById('in-tem-user-list');
    const countEl = document.getElementById('in-tem-user-count');
    if (!listEl) return;

    const allUsers = inTemUserState.users || [];
    const kw = (inTemUserState.searchQuery || '').trim();
    const filtered = kw
        ? allUsers.filter(u => matchesFullTextSearch([
            u.ho_ten, u.gmail, u.phan_quyen, u.stt || 'Chờ Duyệt', u.xem_view, u.xem_data
        ], kw))
        : allUsers;

    if (countEl) {
        countEl.textContent = kw ? `${filtered.length}/${allUsers.length}` : `${allUsers.length}`;
    }

    if (filtered.length === 0) {
        listEl.innerHTML = '<div class="py-6 text-center text-xs text-[#556b82]">Không tìm thấy nhân sự</div>';
        return;
    }

    const myGmail = getLoggedInUserGmail();
    const sorted = [...filtered].sort((a, b) => {
        const aMe = String(a.gmail || '').trim().toLowerCase() === myGmail;
        const bMe = String(b.gmail || '').trim().toLowerCase() === myGmail;
        if (aMe) return -1;
        if (bMe) return 1;
        const aTime = a.last_online_at ? new Date(a.last_online_at).getTime() : 0;
        const bTime = b.last_online_at ? new Date(b.last_online_at).getTime() : 0;
        if (aTime !== bTime) return bTime - aTime;
        return String(a.ho_ten || '').localeCompare(String(b.ho_ten || ''), 'vi');
    });

    listEl.innerHTML = sorted.map((u, idx) => {
        const isMe = myGmail && String(u.gmail || '').trim().toLowerCase() === myGmail;
        const isLocked = u.stt === 'Khóa';
        const isPending = !u.stt || u.stt === 'Chờ Duyệt';
        const viewCnt = (u.xem_view || '').split(',').map(s => s.trim()).filter(Boolean).length;
        const dataCnt = (u.xem_data || '').split(',').map(s => s.trim()).filter(Boolean).length;
        const seenStr = u.last_online_at ? formatInTemTimeAgo(u.last_online_at) : '';
        const safeId = `u-menu-${idx}`;
        const rowBg = isMe
            ? 'bg-[#eaf3fc]'
            : (isLocked ? 'bg-[#fdf2f2]' : (idx % 2 === 1 ? 'bg-[#f7f9fa]' : 'bg-white'));

        let statusTag = '<span class="text-[10px] font-bold text-[#107e3e] shrink-0">Đã duyệt</span>';
        if (isLocked) statusTag = '<span class="text-[10px] font-bold text-[#bb0000] shrink-0">Khóa</span>';
        else if (isPending) statusTag = '<span class="text-[10px] font-bold text-[#9e5600] shrink-0">Chờ duyệt</span>';

        return `
            <div class="px-2.5 py-2 space-y-1.5 ${rowBg} relative" data-gmail="${escapeHtmlAttr(u.gmail)}">
                <!-- Hàng 1: Avatar + Tên + Trạng thái + 3 chấm -->
                <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2 min-w-0 flex-1">
                        <img src="${escapeHtmlAttr(u.anh_dai_dien_url || IN_TEM_DEFAULT_AVATAR)}" alt=""
                            class="w-7 h-7 rounded-[2px] object-cover border border-[#bfc7ce] shrink-0 bg-[#eef2f5]">
                        <div class="min-w-0 flex-1">
                            <div class="flex items-center gap-1.5 min-w-0">
                                <span class="font-bold text-xs text-[#1d2d3e] truncate">${escapeHtmlAttr(u.ho_ten || 'Chưa đặt tên')}</span>
                                ${isMe ? '<span class="text-[9.5px] font-bold px-1 py-0 bg-[#0a6ed1] text-white rounded-[2px] shrink-0">Bạn</span>' : ''}
                                ${statusTag}
                                ${seenStr ? `<span class="text-[10px] text-[#7b8b9c] font-mono shrink-0">· ${seenStr}</span>` : ''}
                            </div>
                            <div class="text-[10.5px] font-mono text-[#556b82] truncate">${escapeHtmlAttr(u.gmail || '')}</div>
                        </div>
                    </div>

                    <div class="relative shrink-0">
                        <button type="button" class="btn-in-tem-user-menu erp-btn w-7 h-7 flex items-center justify-center p-0"
                            data-menu-id="${safeId}" title="Thao tác">
                            <svg class="w-3.5 h-3.5 text-[#354a5f]" fill="currentColor" viewBox="0 0 20 20">
                                <path d="M10 6a2 2 0 110-4 2 2 0 010 4zM10 12a2 2 0 110-4 2 2 0 010 4zM10 18a2 2 0 110-4 2 2 0 010 4z"></path>
                            </svg>
                        </button>
                        <div id="${safeId}" class="in-tem-user-popover hidden absolute right-0 top-full mt-0.5 w-36 bg-white border border-[#89919a] rounded-[2px] shadow-lg py-0.5 z-50 text-xs">
                            <button type="button" class="act-user-rename w-full px-2.5 py-1.5 text-left text-[#1d2d3e] hover:bg-[#eaf3fc] font-medium"
                                data-gmail="${escapeHtmlAttr(u.gmail)}" data-name="${escapeHtmlAttr(u.ho_ten || '')}">Đổi tên</button>
                            <button type="button" class="act-user-reset-pw w-full px-2.5 py-1.5 text-left text-[#0854a0] hover:bg-[#eaf3fc] font-medium"
                                data-gmail="${escapeHtmlAttr(u.gmail)}">Đặt lại MK</button>
                            <div class="border-t border-[#e5e9ec] my-0.5"></div>
                            ${isLocked
                                ? `<button type="button" class="act-user-status w-full px-2.5 py-1.5 text-left text-[#107e3e] hover:bg-[#eaf3fc] font-semibold" data-gmail="${escapeHtmlAttr(u.gmail)}" data-status="Đã Duyệt">Mở khóa</button>`
                                : `${isPending ? `<button type="button" class="act-user-status w-full px-2.5 py-1.5 text-left text-[#107e3e] hover:bg-[#eaf3fc] font-semibold" data-gmail="${escapeHtmlAttr(u.gmail)}" data-status="Đã Duyệt">Duyệt</button>` : ''}
                                   <button type="button" class="act-user-status w-full px-2.5 py-1.5 text-left text-[#9e5600] hover:bg-[#eaf3fc] font-semibold" data-gmail="${escapeHtmlAttr(u.gmail)}" data-status="Khóa">Khóa</button>`
                            }
                            <button type="button" class="act-user-delete w-full px-2.5 py-1.5 text-left text-[#bb0000] hover:bg-[#fdecec] font-bold"
                                data-gmail="${escapeHtmlAttr(u.gmail)}" data-name="${escapeHtmlAttr(u.ho_ten || u.gmail || '')}">Xóa tài khoản</button>
                        </div>
                    </div>
                </div>

                <!-- Hàng 2: 3 nút ERP gọn (Vai trò | Menu View | Dữ liệu ngành) -->
                <div class="grid grid-cols-3 gap-1.5">
                    <button type="button" class="act-user-role erp-btn py-1 px-2 text-[11px] font-bold text-[#0854a0] flex items-center justify-between gap-1"
                        data-gmail="${escapeHtmlAttr(u.gmail)}" ${isMe ? 'disabled' : ''}>
                        <span class="truncate">${escapeHtmlAttr(u.phan_quyen || 'View')}</span>
                        <svg class="w-3 h-3 text-[#556b82] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M19 9l-7 7-7-7"/></svg>
                    </button>
                    <button type="button" class="act-user-views erp-btn py-1 px-2 text-[11px] font-semibold text-[#1d2d3e] flex items-center justify-between gap-1"
                        data-gmail="${escapeHtmlAttr(u.gmail)}">
                        <span class="truncate">${viewCnt} view</span>
                        <svg class="w-3 h-3 text-[#556b82] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M19 9l-7 7-7-7"/></svg>
                    </button>
                    <button type="button" class="act-user-data erp-btn py-1 px-2 text-[11px] font-semibold text-[#1d2d3e] flex items-center justify-between gap-1"
                        data-gmail="${escapeHtmlAttr(u.gmail)}">
                        <span class="truncate">${dataCnt > 0 ? `${dataCnt} ngành` : (u.phan_quyen === 'Admin' ? 'Tất cả' : '0 ngành')}</span>
                        <svg class="w-3 h-3 text-[#556b82] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M19 9l-7 7-7-7"/></svg>
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

function openUsersView() {
    navigateToView('users');
}

function closeUsersView() {
    navigateToView('home');
}

function initInTemUserManagement() {
    const openBtn = document.getElementById('btn-open-users-view');
    const closeViewBtn = document.getElementById('btn-close-users-view');
    const searchInput = document.getElementById('in-tem-user-search');
    const clearBtn = document.getElementById('btn-clear-user-search');
    const refreshBtn = document.getElementById('btn-refresh-users');
    const listEl = document.getElementById('in-tem-user-list');
    if (!listEl) return;

    if (openBtn) {
        openBtn.addEventListener('click', () => {
            if (state.isViewingUsers) closeUsersView();
            else openUsersView();
        });
    }
    if (closeViewBtn) {
        closeViewBtn.addEventListener('click', closeUsersView);
    }

    const closeAllPopovers = () => {
        document.querySelectorAll('.in-tem-user-popover').forEach(p => p.classList.add('hidden'));
    };

    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            inTemUserState.searchQuery = e.target.value || '';
            if (clearBtn) clearBtn.classList.toggle('hidden', !inTemUserState.searchQuery.trim());
            renderInTemUserList();
        });
    }
    if (clearBtn) {
        clearBtn.addEventListener('click', () => {
            inTemUserState.searchQuery = '';
            if (searchInput) {
                searchInput.value = '';
                searchInput.focus();
            }
            clearBtn.classList.add('hidden');
            renderInTemUserList();
        });
    }
    if (refreshBtn) {
        refreshBtn.addEventListener('click', () => {
            fetchInTemUsers();
            showToast('Đã làm mới');
        });
    }

    document.addEventListener('click', (e) => {
        if (!e.target.closest('.btn-in-tem-user-menu') && !e.target.closest('.in-tem-user-popover')) {
            closeAllPopovers();
        }
    });

    listEl.addEventListener('click', async (e) => {
        const menuBtn = e.target.closest('.btn-in-tem-user-menu');
        if (menuBtn) {
            e.stopPropagation();
            const targetId = menuBtn.dataset.menuId;
            const pop = document.getElementById(targetId);
            const wasHidden = pop ? pop.classList.contains('hidden') : true;
            closeAllPopovers();
            if (pop && wasHidden) pop.classList.remove('hidden');
            return;
        }

        const roleBtn = e.target.closest('.act-user-role');
        if (roleBtn) {
            e.stopPropagation();
            closeAllPopovers();
            const gmail = roleBtn.dataset.gmail;
            const u = inTemUserState.users.find(x => x.gmail === gmail);
            if (!u) return;
            openSapChecklistDroplist(roleBtn, {
                options: IN_TEM_ROLE_OPTIONS,
                selected: [u.phan_quyen || 'View'],
                multi: false,
                onApply: async ([newRole]) => {
                    if (!newRole || newRole === u.phan_quyen) return;
                    const { error } = await sb.from('user').update({ phan_quyen: newRole }).eq('gmail', gmail);
                    if (error) {
                        showToast('Lỗi đổi quyền', true);
                    } else {
                        u.phan_quyen = newRole;
                        renderInTemUserList();
                        showToast('Đã đổi quyền');
                    }
                }
            });
            return;
        }

        const viewsBtn = e.target.closest('.act-user-views');
        if (viewsBtn) {
            e.stopPropagation();
            closeAllPopovers();
            const gmail = viewsBtn.dataset.gmail;
            const u = inTemUserState.users.find(x => x.gmail === gmail);
            if (!u) return;
            openSapChecklistDroplist(viewsBtn, {
                options: IN_TEM_AVAILABLE_VIEWS,
                selected: (u.xem_view || '').split(','),
                multi: true,
                onApply: async (vals) => {
                    const { error } = await sb.from('user').update({ xem_view: vals.join(',') }).eq('gmail', gmail);
                    if (error) {
                        showToast('Lỗi lưu view', true);
                    } else {
                        u.xem_view = vals.join(',');
                        renderInTemUserList();
                        showToast('Đã lưu view');
                    }
                }
            });
            return;
        }

        const dataBtn = e.target.closest('.act-user-data');
        if (dataBtn) {
            e.stopPropagation();
            closeAllPopovers();
            const gmail = dataBtn.dataset.gmail;
            const u = inTemUserState.users.find(x => x.gmail === gmail);
            if (!u) return;
            openSapChecklistDroplist(dataBtn, {
                options: inTemUserState.nganhOptions,
                selected: (u.xem_data || '').split(','),
                multi: true,
                onApply: async (vals) => {
                    const { error } = await sb.from('user').update({ xem_data: vals.join(',') }).eq('gmail', gmail);
                    if (error) {
                        showToast('Lỗi lưu ngành', true);
                    } else {
                        u.xem_data = vals.join(',');
                        renderInTemUserList();
                        showToast('Đã lưu ngành');
                    }
                }
            });
            return;
        }

        const renameBtn = e.target.closest('.act-user-rename');
        if (renameBtn) {
            closeAllPopovers();
            const gmail = renameBtn.dataset.gmail;
            const curName = renameBtn.dataset.name || '';
            openSapUserActionModal({
                title: 'Đổi Tên',
                desc: `Tài khoản: ${gmail}`,
                inputType: 'text',
                initialValue: curName,
                confirmText: 'Lưu',
                onConfirm: async (newName) => {
                    const { error } = await sb.from('user').update({ ho_ten: newName }).eq('gmail', gmail);
                    if (error) {
                        showToast('Lỗi đổi tên', true);
                    } else {
                        const u = inTemUserState.users.find(x => x.gmail === gmail);
                        if (u) u.ho_ten = newName;
                        renderInTemUserList();
                        showToast('Đã đổi tên');
                    }
                }
            });
            return;
        }

        const resetPwBtn = e.target.closest('.act-user-reset-pw');
        if (resetPwBtn) {
            closeAllPopovers();
            const gmail = resetPwBtn.dataset.gmail;
            openSapUserActionModal({
                title: 'Đặt Lại Mật Khẩu',
                desc: `Nhập mật khẩu mới cho: ${gmail}`,
                inputType: 'password',
                initialValue: '',
                confirmText: 'Đặt lại',
                isDanger: true,
                onConfirm: async (newPw) => {
                    const { error } = await sb.from('user').update({ mat_khau: newPw }).eq('gmail', gmail);
                    if (error) {
                        showToast('Lỗi đặt lại MK', true);
                    } else {
                        showToast('Đã đặt lại MK');
                    }
                }
            });
            return;
        }

        const statusBtn = e.target.closest('.act-user-status');
        if (statusBtn) {
            closeAllPopovers();
            const gmail = statusBtn.dataset.gmail;
            const newStatus = statusBtn.dataset.status;
            const { error } = await sb.from('user').update({ stt: newStatus }).eq('gmail', gmail);
            if (error) {
                showToast('Lỗi cập nhật', true);
            } else {
                const u = inTemUserState.users.find(x => x.gmail === gmail);
                if (u) u.stt = newStatus;
                renderInTemUserList();
                showToast(newStatus === 'Khóa' ? 'Đã khóa' : 'Đã duyệt');
            }
            return;
        }

        const delBtn = e.target.closest('.act-user-delete');
        if (delBtn) {
            closeAllPopovers();
            const gmail = delBtn.dataset.gmail;
            const name = delBtn.dataset.name || gmail;
            openSapUserActionModal({
                title: 'Xóa Tài Khoản',
                desc: `Xóa vĩnh viễn tài khoản "${name}" (${gmail})?`,
                showInput: false,
                confirmText: 'Xóa',
                isDanger: true,
                onConfirm: async () => {
                    const { error } = await sb.from('user').delete().eq('gmail', gmail);
                    if (error) {
                        showToast('Lỗi xóa tài khoản', true);
                    } else {
                        inTemUserState.users = inTemUserState.users.filter(x => x.gmail !== gmail);
                        renderInTemUserList();
                        showToast('Đã xóa tài khoản');
                    }
                }
            });
        }
    });
}

// =========================================================================
// VIEW TRANSFER: CHUYỂN VỊ TRÍ / TRAY (2 CHẾ ĐỘ: TỪNG MÃ | LOCATION)
// =========================================================================
const transferState = {
    mode: 'item', // 'item' | 'loc'
    selectedItem: null, // row from state.tonKhoList
    locSrc: '',
    locItems: [], // [{ item, selected: true }]
    isSaving: false
};

function focusTransferInputEl(inputEl, forceKeyboard = false) {
    if (!inputEl || inputEl.offsetParent === null) return;
    inputEl.setAttribute('inputmode', getScannerInputMode(forceKeyboard));
    try {
        inputEl.focus({ preventScroll: true });
    } catch (_) {
        inputEl.focus();
    }
    moveCaretToEnd(inputEl);
    if (!forceKeyboard) nativeHideKeyboardSoon();
}

function focusTransferActiveInput(forceKeyboard = false) {
    if (state.currentView !== 'transfer' || hasAnyBlockingOverlayOpen()) return;
    if (transferState.mode === 'loc') {
        const srcEl = document.getElementById('tf-loc-src');
        const dstEl = document.getElementById('tf-loc-dst');
        const target = (transferState.locSrc && transferState.locItems.length > 0 && dstEl) ? dstEl : srcEl;
        if (target) focusTransferInputEl(target, forceKeyboard);
    } else {
        const qrEl = document.getElementById('tf-item-qr');
        const newLocEl = document.getElementById('tf-item-new-loc');
        const target = (transferState.selectedItem && newLocEl) ? newLocEl : qrEl;
        if (target) focusTransferInputEl(target, forceKeyboard);
    }
}

function getTransferAllTrayStats() {
    const map = new Map();
    (state.tonKhoList || []).forEach(r => {
        const t = String(r.tray || '').trim().toUpperCase();
        if (!t) return;
        if (!map.has(t)) {
            map.set(t, { tray: t, count: 0 });
        }
        map.get(t).count += 1;
    });
    return Array.from(map.values()).sort((a, b) => a.tray.localeCompare(b.tray, 'vi', { numeric: true }));
}

function syncTransferItemUI() {
    const item = transferState.selectedItem;
    const maVtEl = document.getElementById('tf-item-mavt');
    const tenVtEl = document.getElementById('tf-item-tenvt');
    const lotEl = document.getElementById('tf-item-lot');
    const dateEl = document.getElementById('tf-item-date');
    const oldTrayEl = document.getElementById('tf-item-old-tray');
    const tonEl = document.getElementById('tf-item-ton');
    const newLocEl = document.getElementById('tf-item-new-loc');
    const arrowBar = document.getElementById('tf-item-arrow-bar');
    const fromLbl = document.getElementById('tf-item-from-lbl');
    const toLbl = document.getElementById('tf-item-to-lbl');
    const clearQrBtn = document.getElementById('btn-clear-tf-item-qr');
    const qrInput = document.getElementById('tf-item-qr');

    if (clearQrBtn) clearQrBtn.classList.toggle('hidden', !(qrInput?.value || '').trim());

    if (item) {
        if (maVtEl) maVtEl.textContent = item.ma_vt || '—';
        if (tenVtEl) tenVtEl.textContent = item.ten_vt || '—';
        if (lotEl) {
            lotEl.textContent = formatLotDisplay(item.lot, 6);
            lotEl.title = item.lot || '';
        }
        if (dateEl) dateEl.textContent = item.date || '—';
        if (oldTrayEl) oldTrayEl.textContent = (item.tray || '').trim().toUpperCase() || 'Chưa có';
        if (tonEl) tonEl.innerHTML = `Tồn: ${formatTonKhoDisplayHtml(item.ton_cuoi, item.dong_goi, item.quy_cach)}`;
    } else {
        if (maVtEl) maVtEl.textContent = '—';
        if (tenVtEl) tenVtEl.textContent = '—';
        if (lotEl) lotEl.textContent = '—';
        if (dateEl) dateEl.textContent = '—';
        if (oldTrayEl) oldTrayEl.textContent = '—';
        if (tonEl) tonEl.textContent = '';
    }

    const newLocVal = (newLocEl?.value || '').trim().toUpperCase();
    if (arrowBar) {
        if (item && newLocVal) {
            if (fromLbl) fromLbl.textContent = (item.tray || '').trim().toUpperCase() || '(Trống)';
            if (toLbl) toLbl.textContent = newLocVal;
            arrowBar.classList.remove('hidden');
        } else {
            arrowBar.classList.add('hidden');
        }
    }
    syncTransferSubmitLabel();
}

function syncTransferSubmitLabel() {
    const textEl = document.getElementById('btn-tf-submit-text');
    const submitBtn = document.getElementById('btn-tf-submit');
    if (!textEl) return;
    if (transferState.mode === 'loc') {
        const checkedCount = (transferState.locItems || []).filter(e => e.selected).length;
        textEl.textContent = String(checkedCount);
        textEl.classList.toggle('hidden', checkedCount <= 0);
        if (submitBtn) submitBtn.title = checkedCount > 0 ? `Lưu chuyển ${checkedCount} mã` : 'Lưu Transfer';
    } else {
        textEl.classList.add('hidden');
        if (submitBtn) submitBtn.title = 'Lưu Transfer';
    }
}

function selectTransferSingleItem(item, moveFocusToNewLoc = true) {
    transferState.selectedItem = item || null;
    const qrInput = document.getElementById('tf-item-qr');
    const dd = document.getElementById('dropdown-tf-item-pick');
    if (dd) dd.classList.add('hidden');
    if (qrInput && item) {
        qrInput.value = item.ma_vach || item.ma_vt || '';
        armPdaScanReplace(qrInput, qrInput.value);
    }
    syncTransferItemUI();
    if (item && moveFocusToNewLoc) {
        const newLocEl = document.getElementById('tf-item-new-loc');
        if (newLocEl) {
            setTimeout(() => {
                focusTransferInputEl(newLocEl);
                if ((newLocEl.value || '').trim()) armPdaScanReplace(newLocEl, newLocEl.value);
            }, 40);
        }
    }
}

function handleTransferItemQrScan(rawCode) {
    const code = String(rawCode || '').trim();
    if (!code) return false;
    const qrInput = document.getElementById('tf-item-qr');
    const dd = document.getElementById('dropdown-tf-item-pick');
    if (qrInput) qrInput.value = code;

    const norm = code.toUpperCase().replace(/\s+/g, '');
    const list = state.tonKhoList || [];

    // 1. Khớp chính xác mã vạch QR (ma_vt + lot + date)
    const exactMatch = list.find(t =>
        String(t.ma_vach || '').trim().toUpperCase().replace(/\s+/g, '') === norm
    );
    if (exactMatch) {
        clearWrongScanFeedback(qrInput);
        playScanStepBeep();
        selectTransferSingleItem(exactMatch, true);
        showToast(`Đã nhận: ${exactMatch.ma_vt}`);
        return true;
    }

    // 2. Khớp theo Mã VT (nếu chỉ có 1 LOT thì chọn ngay, nhiều LOT thì hiện danh sách để chạm chọn)
    const byMaVt = list.filter(t => String(t.ma_vt || '').trim().toUpperCase() === code.toUpperCase());
    if (byMaVt.length === 1) {
        clearWrongScanFeedback(qrInput);
        playScanStepBeep();
        selectTransferSingleItem(byMaVt[0], true);
        showToast(`Đã nhận: ${byMaVt[0].ma_vt}`);
        return true;
    }

    const fuzzy = byMaVt.length > 1
        ? byMaVt
        : list.filter(t => matchesFullTextSearch([t.ma_vach, t.ma_vt, t.lot, t.ten_vt], code)).slice(0, 20);

    if (fuzzy.length === 1) {
        clearWrongScanFeedback(qrInput);
        playScanStepBeep();
        selectTransferSingleItem(fuzzy[0], true);
        showToast(`Đã nhận: ${fuzzy[0].ma_vt}`);
        return true;
    }

    if (fuzzy.length > 1 && dd) {
        clearWrongScanFeedback(qrInput);
        playScanStepBeep();
        dd.innerHTML = fuzzy.map((it, idx) => `
            <button type="button" class="tf-pick-opt w-full px-2.5 py-1.5 text-left hover:bg-[#eaf3fc] flex flex-col gap-0.5" data-idx="${idx}">
                <div class="flex items-center justify-between gap-2 text-xs font-mono">
                    <span class="font-bold text-[#0854a0]">${escapeHtmlAttr(it.ma_vt || '—')}</span>
                    <span class="text-[10.5px] font-bold text-[#c2410c]">${escapeHtmlAttr((it.tray || '').trim() || 'Chưa tray')}</span>
                </div>
                <div class="text-[10.5px] font-mono text-[#556b82] flex items-center justify-between gap-2">
                    <span class="truncate">LOT: ${escapeHtmlAttr(it.lot || '—')} · ${escapeHtmlAttr(it.date || '—')}</span>
                    <span class="font-bold text-[#107e3e] shrink-0">Tồn: ${Number(it.ton_cuoi) || 0}</span>
                </div>
            </button>
        `).join('');
        dd.classList.remove('hidden');
        dd.querySelectorAll('.tf-pick-opt').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const picked = fuzzy[parseInt(btn.dataset.idx, 10)];
                if (picked) selectTransferSingleItem(picked, true);
            });
        });
        armPdaScanReplace(qrInput, code);
        focusTransferInputEl(qrInput);
        showToast(`Tìm thấy ${fuzzy.length} LOT — chọn 1 dòng`);
        return true;
    }

    playErrorSoundAndVibrate();
    showToast(`Không tìm thấy mã: ${code}`, true);
    transferState.selectedItem = null;
    if (dd) dd.classList.add('hidden');
    syncTransferItemUI();
    if (qrInput) {
        applyWrongScanFeedback(qrInput, code, 'continuous');
        focusTransferInputEl(qrInput);
    }
    return false;
}

function renderTransferLocItems() {
    const listEl = document.getElementById('tf-loc-items-list');
    const countEl = document.getElementById('tf-loc-count');
    if (!listEl) return;

    const entries = transferState.locItems || [];
    const selectedCount = entries.filter(e => e.selected).length;
    if (countEl) countEl.textContent = `${selectedCount}/${entries.length} mã`;
    syncTransferSubmitLabel();

    if (!transferState.locSrc) {
        listEl.innerHTML = '<div class="py-8 text-center text-xs text-[#7b8b9c]">Quét vị trí nguồn để hiển thị danh sách mã</div>';
        return;
    }

    if (entries.length === 0) {
        listEl.innerHTML = `<div class="py-8 text-center text-xs text-[#7b8b9c]">Không có vật tư nào tại vị trí <strong class="font-mono text-[#1d2d3e]">${escapeHtmlAttr(transferState.locSrc)}</strong></div>`;
        return;
    }

    listEl.innerHTML = entries.map((entry, idx) => {
        const it = entry.item;
        const checked = entry.selected;
        return `
            <div class="tf-loc-row px-2.5 py-1.5 flex items-center gap-2 cursor-pointer select-none transition-colors ${checked ? 'bg-white hover:bg-[#eaf3fc]' : 'bg-[#f5f7f9] opacity-55 hover:opacity-80'}" data-idx="${idx}">
                <input type="checkbox" class="chk-tf-loc-item w-4 h-4 accent-[#0a6ed1] rounded-[1px] shrink-0 cursor-pointer" data-idx="${idx}" ${checked ? 'checked' : ''}>
                <div class="flex-1 min-w-0">
                    <div class="flex items-center justify-between gap-2">
                        <span class="font-mono font-bold text-xs text-[#0854a0] truncate">${escapeHtmlAttr(it.ma_vt || '—')}</span>
                        <span class="font-mono text-[11px] font-bold text-[#107e3e] shrink-0">Tồn: ${Number(it.ton_cuoi) || 0}</span>
                    </div>
                    <p class="text-[11px] text-[#1d2d3e] truncate leading-snug">${escapeHtmlAttr(it.ten_vt || '—')}</p>
                    <div class="text-[10px] font-mono text-[#556b82] flex items-center gap-2.5">
                        <span>LOT: <strong class="text-[#1d2d3e]">${escapeHtmlAttr(formatLotDisplay(it.lot, 6))}</strong></span>
                        <span>HSD: <strong class="text-[#1d2d3e]">${escapeHtmlAttr(it.date || '—')}</strong></span>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    listEl.querySelectorAll('.tf-loc-row').forEach(row => {
        row.addEventListener('click', (e) => {
            if (e.target && e.target.tagName === 'INPUT') return;
            const idx = parseInt(row.dataset.idx, 10);
            if (!transferState.locItems[idx]) return;
            transferState.locItems[idx].selected = !transferState.locItems[idx].selected;
            renderTransferLocItems();
        });
    });

    listEl.querySelectorAll('.chk-tf-loc-item').forEach(chk => {
        chk.addEventListener('change', (e) => {
            const idx = parseInt(chk.dataset.idx, 10);
            if (!transferState.locItems[idx]) return;
            transferState.locItems[idx].selected = e.target.checked;
            renderTransferLocItems();
        });
    });
}

function handleTransferLocSourceScan(rawLoc, moveFocusToDst = true) {
    const loc = String(rawLoc || '').trim().toUpperCase();
    const srcEl = document.getElementById('tf-loc-src');
    const ddSrc = document.getElementById('dropdown-tf-loc-src');
    if (ddSrc) ddSrc.classList.add('hidden');
    if (srcEl) srcEl.value = loc;

    transferState.locSrc = loc;
    if (!loc) {
        transferState.locItems = [];
        renderTransferLocItems();
        if (srcEl) clearPdaScanReplace(srcEl);
        return false;
    }

    const normLoc = loc.toUpperCase();
    const matched = (state.tonKhoList || [])
        .filter(r => String(r.tray || '').trim().toUpperCase() === normLoc)
        .sort((a, b) => {
            const ta = Number(a.ton_cuoi) || 0;
            const tb = Number(b.ton_cuoi) || 0;
            if ((tb > 0) !== (ta > 0)) return tb > 0 ? 1 : -1;
            return String(a.ma_vt || '').localeCompare(String(b.ma_vt || ''), 'vi');
        });

    transferState.locItems = matched.map(item => ({ item, selected: true }));
    renderTransferLocItems();

    if (matched.length > 0) {
        clearWrongScanFeedback(srcEl);
        playScanStepBeep();
        showToast(`Vị trí ${loc}: ${matched.length} mã`);
        if (srcEl) armPdaScanReplace(srcEl, loc);
        if (moveFocusToDst) {
            const dstEl = document.getElementById('tf-loc-dst');
            if (dstEl) {
                setTimeout(() => {
                    focusTransferInputEl(dstEl);
                    if ((dstEl.value || '').trim()) armPdaScanReplace(dstEl, dstEl.value);
                }, 40);
            }
        }
        return true;
    } else {
        playErrorSoundAndVibrate();
        showToast(`Vị trí ${loc} chưa có mã nào`, true);
        if (srcEl) {
            applyWrongScanFeedback(srcEl, loc, 'form');
            focusTransferInputEl(srcEl);
        }
        return false;
    }
}

async function executeTransferSubmit() {
    if (transferState.isSaving) return;
    const submitBtn = document.getElementById('btn-tf-submit');

    if (transferState.mode === 'item') {
        const item = transferState.selectedItem;
        const newLocEl = document.getElementById('tf-item-new-loc');
        const newLoc = (newLocEl?.value || '').trim().toUpperCase();
        if (newLocEl) newLocEl.value = newLoc;
        if (!item) {
            showToast('Chưa quét QR vật tư', true);
            focusTransferInputEl(document.getElementById('tf-item-qr'));
            return;
        }
        if (!newLoc) {
            showToast('Chưa nhập Location mới', true);
            focusTransferInputEl(newLocEl);
            return;
        }

        transferState.isSaving = true;
        if (submitBtn) submitBtn.disabled = true;
        try {
            let q = sb.from('ton_kho').update({ tray: newLoc });
            if (item.ma_vach) {
                q = q.eq('ma_vach', item.ma_vach);
            } else {
                q = q.eq('ma_vt', item.ma_vt);
                if (item.lot) q = q.eq('lot', item.lot);
            }
            const { error } = await q;
            if (error) throw error;

            // Cập nhật tức thì trên state local & đồng bộ lại Tồn Kho
            item.tray = newLoc;
            (state.tonKhoList || []).forEach(r => {
                if (item.ma_vach ? r.ma_vach === item.ma_vach : (r.ma_vt === item.ma_vt && r.lot === item.lot)) {
                    r.tray = newLoc;
                }
            });
            fetchTonKhoData();

            playSuccessSoundAndVibrate();
            showToast(`✓ ${item.ma_vt} → ${newLoc}`);

            // Reset để quét mã tiếp theo ngay lập tức
            transferState.selectedItem = null;
            const qrInput = document.getElementById('tf-item-qr');
            if (qrInput) {
                qrInput.value = '';
                clearPdaScanReplace(qrInput);
            }
            if (newLocEl) {
                newLocEl.value = '';
                clearPdaScanReplace(newLocEl);
            }
            syncTransferItemUI();
            if (qrInput) setTimeout(() => focusTransferInputEl(qrInput), 60);
        } catch (err) {
            console.error('Lỗi chuyển vị trí từng mã:', err);
            showToast('Lỗi lưu: ' + (err.message || err), true);
        } finally {
            transferState.isSaving = false;
            if (submitBtn) submitBtn.disabled = false;
        }
        return;
    }

    // CHẾ ĐỘ 2: LOCATION (chuyển tất cả các mã đang được tick sang vị trí mới, bỏ tick giữ nguyên)
    const dstEl = document.getElementById('tf-loc-dst');
    const dstLoc = (dstEl?.value || '').trim().toUpperCase();
    if (dstEl) dstEl.value = dstLoc;
    const srcLoc = (transferState.locSrc || '').trim().toUpperCase();
    const selectedEntries = (transferState.locItems || []).filter(e => e.selected);
    const unselectedEntries = (transferState.locItems || []).filter(e => !e.selected);

    if (!srcLoc) {
        showToast('Chưa quét vị trí nguồn', true);
        focusTransferInputEl(document.getElementById('tf-loc-src'));
        return;
    }
    if (selectedEntries.length === 0) {
        showToast('Chưa chọn mã nào để chuyển', true);
        return;
    }
    if (!dstLoc) {
        showToast('Chưa nhập vị trí mới', true);
        focusTransferInputEl(dstEl);
        return;
    }
    if (dstLoc.toUpperCase() === srcLoc.toUpperCase()) {
        playErrorSoundAndVibrate();
        showToast('Vị trí mới đang trùng vị trí cũ', true);
        if (dstEl) {
            applyWrongScanFeedback(dstEl, dstLoc, 'form');
            focusTransferInputEl(dstEl);
        }
        return;
    }

    transferState.isSaving = true;
    if (submitBtn) submitBtn.disabled = true;
    try {
        const withMaVach = selectedEntries.map(e => e.item).filter(it => Boolean(it.ma_vach));
        const withoutMaVach = selectedEntries.map(e => e.item).filter(it => !it.ma_vach);

        if (withMaVach.length > 0) {
            const maVachList = withMaVach.map(it => it.ma_vach);
            const chunkSize = 150;
            for (let i = 0; i < maVachList.length; i += chunkSize) {
                const chunk = maVachList.slice(i, i + chunkSize);
                const { error } = await sb.from('ton_kho').update({ tray: dstLoc }).in('ma_vach', chunk);
                if (error) throw error;
            }
        }
        for (const it of withoutMaVach) {
            let q = sb.from('ton_kho').update({ tray: dstLoc }).eq('ma_vt', it.ma_vt);
            if (it.lot) q = q.eq('lot', it.lot);
            const { error } = await q;
            if (error) throw error;
        }

        // Cập nhật tức thì state local cho đúng các mã đã chọn (các mã bỏ tick giữ nguyên)
        const movedSet = new Set(withMaVach.map(it => it.ma_vach));
        (state.tonKhoList || []).forEach(r => {
            if (r.ma_vach && movedSet.has(r.ma_vach)) {
                r.tray = dstLoc;
            }
        });
        withoutMaVach.forEach(it => { it.tray = dstLoc; });
        fetchTonKhoData();

        playSuccessSoundAndVibrate();
        showToast(`✓ Đã chuyển ${selectedEntries.length} mã: ${srcLoc} → ${dstLoc}`);

        if (dstEl) {
            dstEl.value = '';
            clearPdaScanReplace(dstEl);
        }
        if (unselectedEntries.length === 0) {
            // Chuyển hết -> reset sạch & đưa con trỏ về Vị trí nguồn để quét tiếp
            transferState.locSrc = '';
            transferState.locItems = [];
            const srcEl = document.getElementById('tf-loc-src');
            if (srcEl) {
                srcEl.value = '';
                clearPdaScanReplace(srcEl);
            }
            renderTransferLocItems();
            if (srcEl) setTimeout(() => focusTransferInputEl(srcEl), 60);
        } else {
            // Còn lại các mã đã bỏ tick -> giữ lại danh sách còn ở vị trí cũ
            transferState.locItems = unselectedEntries.map(e => ({ item: e.item, selected: true }));
            renderTransferLocItems();
            const srcEl = document.getElementById('tf-loc-src');
            if (srcEl) setTimeout(() => focusTransferInputEl(srcEl), 60);
        }
    } catch (err) {
        console.error('Lỗi chuyển vị trí Location:', err);
        showToast('Lỗi lưu: ' + (err.message || err), true);
    } finally {
        transferState.isSaving = false;
        if (submitBtn) submitBtn.disabled = false;
    }
}

function openTransferView() {
    const modal = document.getElementById('modal-transfer');
    if (!modal) return;
    modal.classList.remove('hidden');
    if (transferState.mode === 'loc') {
        renderTransferLocItems();
    } else {
        syncTransferItemUI();
    }
    setTimeout(() => focusTransferActiveInput(), 60);
}

function initTransferView() {
    const tabItemBtn = document.getElementById('tab-tf-item');
    const tabLocBtn = document.getElementById('tab-tf-loc');
    const panelItem = document.getElementById('panel-tf-item');
    const panelLoc = document.getElementById('panel-tf-loc');

    const qrInput = document.getElementById('tf-item-qr');
    const clearQrBtn = document.getElementById('btn-clear-tf-item-qr');
    const scanQrBtn = document.getElementById('btn-scan-tf-item-qr');
    const pickDd = document.getElementById('dropdown-tf-item-pick');

    const itemNewLocInput = document.getElementById('tf-item-new-loc');
    const scanItemLocBtn = document.getElementById('btn-scan-tf-item-loc');
    const dropItemLocBtn = document.getElementById('btn-drop-tf-item-loc');
    const itemLocDd = document.getElementById('dropdown-tf-item-loc');

    const locSrcInput = document.getElementById('tf-loc-src');
    const scanLocSrcBtn = document.getElementById('btn-scan-tf-loc-src');
    const dropLocSrcBtn = document.getElementById('btn-drop-tf-loc-src');
    const locSrcDd = document.getElementById('dropdown-tf-loc-src');

    const locDstInput = document.getElementById('tf-loc-dst');
    const scanLocDstBtn = document.getElementById('btn-scan-tf-loc-dst');
    const dropLocDstBtn = document.getElementById('btn-drop-tf-loc-dst');
    const locDstDd = document.getElementById('dropdown-tf-loc-dst');

    const selectAllBtn = document.getElementById('btn-tf-loc-select-all');
    const clearAllBtn = document.getElementById('btn-tf-loc-clear-all');
    const resetBtn = document.getElementById('btn-tf-reset');
    const submitBtn = document.getElementById('btn-tf-submit');

    const renderTrayPickerDropdown = (ddEl, inputEl, query = '', onPick = null) => {
        if (!ddEl) return;
        const all = getTransferAllTrayStats();
        const q = (query || '').trim().toLowerCase();
        const list = q ? all.filter(x => x.tray.toLowerCase().includes(q)) : all;
        if (list.length === 0) {
            ddEl.classList.add('hidden');
            return;
        }
        const cur = (inputEl?.value || '').trim().toUpperCase();
        ddEl.innerHTML = list.map(entry => {
            const isSel = entry.tray.toUpperCase() === cur;
            return `
                <button type="button" class="tf-tray-opt w-full px-2.5 py-1.5 text-left text-xs font-mono flex items-center justify-between gap-2 ${isSel ? 'bg-[#eaf3fc] text-[#0854a0] font-bold' : 'text-[#1d2d3e] hover:bg-[#f2f6fa]'}" data-val="${escapeHtmlAttr(entry.tray)}">
                    <span class="truncate">${escapeHtmlAttr(entry.tray)}</span>
                    <span class="text-[10px] text-[#556b82] shrink-0">(${entry.count})</span>
                </button>
            `;
        }).join('');
        ddEl.classList.remove('hidden');
        ddEl.querySelectorAll('.tf-tray-opt').forEach(opt => {
            opt.addEventListener('click', (e) => {
                e.stopPropagation();
                const val = opt.dataset.val || '';
                if (inputEl) inputEl.value = val;
                ddEl.classList.add('hidden');
                if (typeof onPick === 'function') onPick(val);
            });
        });
    };

    const switchMode = (mode) => {
        transferState.mode = mode === 'loc' ? 'loc' : 'item';
        const isLoc = transferState.mode === 'loc';
        if (panelItem) panelItem.classList.toggle('hidden', isLoc);
        if (panelLoc) panelLoc.classList.toggle('hidden', !isLoc);

        const activeCls = 'flex-1 py-1.5 px-2 text-center bg-white text-[#0a6ed1] font-bold border-t-2 border-t-[#0a6ed1] border-x border-x-[#b5bec7] -mb-px rounded-t-[2px] truncate';
        const idleCls = 'flex-1 py-1.5 px-2 text-center bg-[#e8ecef] text-[#495c70] hover:bg-[#f2f4f6] font-semibold border-t-2 border-t-transparent border-x border-x-[#c5ccd3] rounded-t-[2px] truncate';
        if (tabItemBtn) tabItemBtn.className = !isLoc ? activeCls : idleCls;
        if (tabLocBtn) tabLocBtn.className = isLoc ? activeCls : idleCls;

        if (isLoc) renderTransferLocItems();
        else syncTransferItemUI();

        setTimeout(() => focusTransferActiveInput(), 40);
    };

    if (tabItemBtn) tabItemBtn.addEventListener('click', () => switchMode('item'));
    if (tabLocBtn) tabLocBtn.addEventListener('click', () => switchMode('loc'));

    // Gắn tự động thay thế mã quét cũ + giữ con trỏ cuối dòng WebView Android 9 cho 4 ô quét Transfer
    attachPdaScanReplaceBehavior(qrInput);
    attachPdaScanReplaceBehavior(itemNewLocInput, { uppercase: true });
    attachPdaScanReplaceBehavior(locSrcInput, { uppercase: true });
    attachPdaScanReplaceBehavior(locDstInput, { uppercase: true });

    // --- Chế độ 1: Từng mã ---
    if (qrInput) {
        qrInput.addEventListener('input', () => {
            if (clearQrBtn) clearQrBtn.classList.toggle('hidden', !qrInput.value.trim());
            if (!qrInput.value.trim()) {
                transferState.selectedItem = null;
                if (pickDd) pickDd.classList.add('hidden');
                syncTransferItemUI();
            }
        });
        qrInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                clearPdaScanReplace(qrInput);
                const val = qrInput.value.trim();
                if (val) {
                    handleTransferItemQrScan(val);
                }
            } else if (e.key === 'Escape' && pickDd) {
                pickDd.classList.add('hidden');
            }
        });
    }

    if (clearQrBtn && qrInput) {
        clearQrBtn.addEventListener('click', () => {
            qrInput.value = '';
            clearPdaScanReplace(qrInput);
            transferState.selectedItem = null;
            if (pickDd) pickDd.classList.add('hidden');
            syncTransferItemUI();
            focusTransferInputEl(qrInput);
        });
    }

    if (scanQrBtn) {
        scanQrBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (pickDd) pickDd.classList.add('hidden');
            openCameraScanner('transfer-item-qr');
        });
    }

    if (itemNewLocInput) {
        itemNewLocInput.addEventListener('input', () => {
            enforceUppercaseInputValue(itemNewLocInput);
            syncTransferItemUI();
            renderTrayPickerDropdown(itemLocDd, itemNewLocInput, itemNewLocInput.value, () => {
                armPdaScanReplace(itemNewLocInput, itemNewLocInput.value);
                syncTransferItemUI();
            });
        });
        itemNewLocInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                enforceUppercaseInputValue(itemNewLocInput);
                if (itemLocDd) itemLocDd.classList.add('hidden');
                syncTransferItemUI();
                armPdaScanReplace(itemNewLocInput, itemNewLocInput.value);
                moveCaretToEnd(itemNewLocInput);
                nativeHideKeyboardSoon();
                playScanStepBeep();
            } else if (e.key === 'Escape' && itemLocDd) {
                itemLocDd.classList.add('hidden');
            }
        });
    }

    if (scanItemLocBtn) {
        scanItemLocBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (itemLocDd) itemLocDd.classList.add('hidden');
            openCameraScanner('transfer-item-loc');
        });
    }

    if (dropItemLocBtn) {
        dropItemLocBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (itemLocDd && !itemLocDd.classList.contains('hidden')) {
                itemLocDd.classList.add('hidden');
            } else {
                renderTrayPickerDropdown(itemLocDd, itemNewLocInput, '', () => syncTransferItemUI());
            }
        });
    }

    // --- Chế độ 2: Location ---
    if (locSrcInput) {
        locSrcInput.addEventListener('input', () => {
            enforceUppercaseInputValue(locSrcInput);
            renderTrayPickerDropdown(locSrcDd, locSrcInput, locSrcInput.value, (val) => {
                handleTransferLocSourceScan(val, true);
            });
            if (!locSrcInput.value.trim()) {
                transferState.locSrc = '';
                transferState.locItems = [];
                renderTransferLocItems();
            }
        });
        locSrcInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                enforceUppercaseInputValue(locSrcInput);
                clearPdaScanReplace(locSrcInput);
                const val = locSrcInput.value.trim().toUpperCase();
                if (val) {
                    handleTransferLocSourceScan(val, true);
                }
            } else if (e.key === 'Escape' && locSrcDd) {
                locSrcDd.classList.add('hidden');
            }
        });
    }

    if (scanLocSrcBtn) {
        scanLocSrcBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (locSrcDd) locSrcDd.classList.add('hidden');
            openCameraScanner('transfer-loc-src');
        });
    }

    if (dropLocSrcBtn) {
        dropLocSrcBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (locDstDd) locDstDd.classList.add('hidden');
            if (locSrcDd && !locSrcDd.classList.contains('hidden')) {
                locSrcDd.classList.add('hidden');
            } else {
                renderTrayPickerDropdown(locSrcDd, locSrcInput, '', (val) => {
                    handleTransferLocSourceScan(val, true);
                });
            }
        });
    }

    if (locDstInput) {
        locDstInput.addEventListener('input', () => {
            enforceUppercaseInputValue(locDstInput);
            renderTrayPickerDropdown(locDstDd, locDstInput, locDstInput.value, () => {
                armPdaScanReplace(locDstInput, locDstInput.value);
            });
        });
        locDstInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                enforceUppercaseInputValue(locDstInput);
                if (locDstDd) locDstDd.classList.add('hidden');
                armPdaScanReplace(locDstInput, locDstInput.value);
                moveCaretToEnd(locDstInput);
                nativeHideKeyboardSoon();
                playScanStepBeep();
            } else if (e.key === 'Escape' && locDstDd) {
                locDstDd.classList.add('hidden');
            }
        });
    }

    if (scanLocDstBtn) {
        scanLocDstBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (locDstDd) locDstDd.classList.add('hidden');
            openCameraScanner('transfer-loc-dst');
        });
    }

    if (dropLocDstBtn) {
        dropLocDstBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (locSrcDd) locSrcDd.classList.add('hidden');
            if (locDstDd && !locDstDd.classList.contains('hidden')) {
                locDstDd.classList.add('hidden');
            } else {
                renderTrayPickerDropdown(locDstDd, locDstInput, '');
            }
        });
    }

    if (selectAllBtn) {
        selectAllBtn.addEventListener('click', () => {
            (transferState.locItems || []).forEach(e => { e.selected = true; });
            renderTransferLocItems();
        });
    }
    if (clearAllBtn) {
        clearAllBtn.addEventListener('click', () => {
            (transferState.locItems || []).forEach(e => { e.selected = false; });
            renderTransferLocItems();
        });
    }

    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            if (transferState.mode === 'loc') {
                transferState.locSrc = '';
                transferState.locItems = [];
                if (locSrcInput) { locSrcInput.value = ''; clearPdaScanReplace(locSrcInput); }
                if (locDstInput) { locDstInput.value = ''; clearPdaScanReplace(locDstInput); }
                if (locSrcDd) locSrcDd.classList.add('hidden');
                if (locDstDd) locDstDd.classList.add('hidden');
                renderTransferLocItems();
                if (locSrcInput) focusTransferInputEl(locSrcInput);
            } else {
                transferState.selectedItem = null;
                if (qrInput) { qrInput.value = ''; clearPdaScanReplace(qrInput); }
                if (itemNewLocInput) { itemNewLocInput.value = ''; clearPdaScanReplace(itemNewLocInput); }
                if (pickDd) pickDd.classList.add('hidden');
                if (itemLocDd) itemLocDd.classList.add('hidden');
                syncTransferItemUI();
                if (qrInput) focusTransferInputEl(qrInput);
            }
        });
    }

    if (submitBtn) {
        submitBtn.addEventListener('click', executeTransferSubmit);
    }

    // Đóng dropdown khi bấm ra ngoài
    document.addEventListener('click', (e) => {
        if (pickDd && !pickDd.classList.contains('hidden') && !pickDd.contains(e.target) && e.target !== qrInput) {
            pickDd.classList.add('hidden');
        }
        if (itemLocDd && !itemLocDd.classList.contains('hidden') && !itemLocDd.contains(e.target) && e.target !== itemNewLocInput && !dropItemLocBtn?.contains(e.target)) {
            itemLocDd.classList.add('hidden');
        }
        if (locSrcDd && !locSrcDd.classList.contains('hidden') && !locSrcDd.contains(e.target) && e.target !== locSrcInput && !dropLocSrcBtn?.contains(e.target)) {
            locSrcDd.classList.add('hidden');
        }
        if (locDstDd && !locDstDd.classList.contains('hidden') && !locDstDd.contains(e.target) && e.target !== locDstInput && !dropLocDstBtn?.contains(e.target)) {
            locDstDd.classList.add('hidden');
        }
    });
}

// =========================================================================
// VIEW KIỂM KHO THEO PHIÊN (3 VIEW NHỎ: ĐANG KIỂM | ĐÃ KIỂM | CHƯA KIỂM)
// - Lưu theo phiên trên Supabase (kiem_kho_phien & kiem_kho_chi_tiet + Realtime)
// - BẮT BUỘC khớp QR đầy đủ (Mã VT + LOT + Date), cộng theo từng mã QR LOT+Date
// - 3 view nhỏ:
//     1. Đang kiểm (checking): actual > 0 && actual < systemQty (thiếu nhưng > 0)
//     2. Đã kiểm   (done):     actual > 0 && actual >= systemQty (Đủ | Thừa)
//     3. Chưa kiểm (uncounted): actual === 0 (tất cả SP chia theo từng LOT/QR)
// - Bộ lọc Ngành & Vị trí độc lập cho từng view nhỏ + gán kệ 1 chạm hàng trống vị trí
// =========================================================================
const STOCKTAKE_NO_LOC = '__NO_LOC__';
const STOCKTAKE_DB_LOC = 'SESSION';
const STOCKTAKE_PAGE_SIZE = 50;
const STOCKTAKE_META_KEY = 'warehouse_stocktake_meta_v3';
const STOCKTAKE_LOCAL_DB_KEY = 'warehouse_stocktake_local_db_v3';

const stocktakeState = {
    useDb: true,
    sessions: [], // [{ id, ma_phien, ten_phien, trang_thai, nguoi_tao, ghi_chu, created_at, updated_at, completed_at }]
    activeSessionId: '',
    activeSession: null,
    countsByQr: new Map(), // Map<canonicalQr, { ma_vach, ma_vt, ten_vt, lot, date, tray_goc, ton_he_thong, sl_thuc_te, updated_at }>
    activeTab: 'checking', // 'checking' | 'done' | 'uncounted'
    filtersByTab: {
        checking: { nganh: '', loc: '' },
        done: { nganh: '', loc: '' },
        uncounted: { nganh: '', loc: '' }
    },
    pageByTab: {
        checking: 1,
        done: 1,
        uncounted: 1
    },
    isFilterBarOpen: false,
    stepMode: 'one', // 'one' (+1) | 'qc' (+quy_cach) | 'minus1' (-1)
    lastHighlightedKey: '',
    hasLoadedOnce: false,
    isLoading: false,
    lastLocalWriteTs: 0,
    realtimeTimer: null
};

function normalizeStocktakeQr(raw) {
    return String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
}

function getCanonicalStocktakeQr(row) {
    if (!row) return '';
    const mv = normalizeStocktakeQr(row.ma_vach);
    if (mv) return mv;
    return normalizeStocktakeQr(`${row.ma_vt || ''}${row.lot || ''}${row.date || ''}`);
}

function formatStocktakeLocLabel(locKey) {
    if (!locKey) return 'Tất cả';
    return locKey === STOCKTAKE_NO_LOC ? 'CHƯA CÓ VỊ TRÍ' : locKey;
}

function isStocktakeMissingTableError(err) {
    if (!err) return false;
    const code = String(err.code || '').toUpperCase();
    const msg = String(err.message || err.details || '');
    return code === 'PGRST205' || code === '42P01' || /kiem_kho_(phien|chi_tiet)/i.test(msg) || /schema cache/i.test(msg);
}

function setStocktakeSyncStatus(mode) {
    const el = document.getElementById('st-sync-status');
    if (!el) return;
    if (mode === 'saving') {
        el.textContent = '…';
        el.title = 'Đang lưu...';
        el.className = 'font-bold text-[#0854a0] shrink-0';
    } else if (mode === 'error') {
        el.textContent = '!';
        el.title = 'Lỗi lưu dữ liệu';
        el.className = 'font-bold text-[#bb0000] shrink-0';
    } else if (mode === 'local') {
        el.textContent = '⚡';
        el.title = 'Lưu tạm trên máy';
        el.className = 'font-bold text-[#b45309] shrink-0';
    } else {
        el.textContent = '✓';
        el.title = 'Đã lưu';
        el.className = 'font-bold text-[#107e3e] shrink-0';
    }
}

function saveStocktakeMeta() {
    try {
        localStorage.setItem(STOCKTAKE_META_KEY, JSON.stringify({
            activeSessionId: stocktakeState.activeSessionId || '',
            activeTab: stocktakeState.activeTab || 'checking',
            stepMode: (stocktakeState.stepMode === 'qc' || stocktakeState.stepMode === 'minus1') ? stocktakeState.stepMode : 'one',
            filtersByTab: stocktakeState.filtersByTab
        }));
    } catch (_) { }
}

function loadStocktakeMeta() {
    try {
        const raw = localStorage.getItem(STOCKTAKE_META_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (_) {
        return {};
    }
}

function loadStocktakeLocalDb() {
    try {
        const raw = localStorage.getItem(STOCKTAKE_LOCAL_DB_KEY);
        if (!raw) return { sessions: [], detailsBySession: {} };
        const parsed = JSON.parse(raw);
        return {
            sessions: Array.isArray(parsed?.sessions) ? parsed.sessions : [],
            detailsBySession: (parsed?.detailsBySession && typeof parsed.detailsBySession === 'object') ? parsed.detailsBySession : {}
        };
    } catch (_) {
        return { sessions: [], detailsBySession: {} };
    }
}

function saveStocktakeLocalDbSnapshot() {
    try {
        const db = loadStocktakeLocalDb();
        if (stocktakeState.sessions.length > 0) {
            db.sessions = stocktakeState.sessions.slice(0, 50);
        }
        if (stocktakeState.activeSessionId) {
            db.detailsBySession[stocktakeState.activeSessionId] = Array.from(stocktakeState.countsByQr.values());
        }
        localStorage.setItem(STOCKTAKE_LOCAL_DB_KEY, JSON.stringify(db));
    } catch (_) { }
}

function setStocktakeFallbackBanner(show) {
    const banner = document.getElementById('st-db-fallback-banner');
    if (banner) banner.classList.toggle('hidden', !show);
}

function generateNextStocktakeSessionCode() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const prefix = `KK-${y}${m}${d}-`;
    let maxSeq = 0;
    (stocktakeState.sessions || []).forEach(s => {
        const code = String(s.ma_phien || '');
        if (code.startsWith(prefix)) {
            const num = parseInt(code.slice(prefix.length), 10);
            if (!isNaN(num) && num > maxSeq) maxSeq = num;
        }
    });
    return `${prefix}${String(maxSeq + 1).padStart(2, '0')}`;
}

function hydrateStocktakeCountsMap(rows) {
    const map = new Map();
    (rows || []).forEach(r => {
        const qrKey = normalizeStocktakeQr(r.ma_vach);
        if (!qrKey) return;
        const sl = Number(r.sl_thuc_te) || 0;
        if (sl <= 0) return;
        const ts = Date.parse(r.updated_at || '') || 0;
        const prev = map.get(qrKey);
        if (!prev || r.location === STOCKTAKE_DB_LOC || ts >= (Date.parse(prev.updated_at || '') || 0)) {
            map.set(qrKey, {
                ma_vach: r.ma_vach || qrKey,
                ma_vt: r.ma_vt || '',
                ten_vt: r.ten_vt || '',
                lot: r.lot || '',
                date: r.date || '',
                tray_goc: String(r.tray_goc || '').trim().toUpperCase(),
                ton_he_thong: Number(r.ton_he_thong) || 0,
                sl_thuc_te: sl,
                updated_at: r.updated_at || new Date().toISOString()
            });
        }
    });
    stocktakeState.countsByQr = map;
}

function getStocktakeBucket(entry) {
    const act = Number(entry.actual) || 0;
    const sys = Number(entry.systemQty) || 0;
    if (act <= 0) return 'uncounted';
    if (act < sys) return 'checking';
    return 'done';
}

function buildAllStocktakeLotEntries() {
    const map = new Map();

    // 1. Toàn bộ tồn kho có ton_cuoi > 0 chia theo từng LOT / Date (mã QR ma_vach)
    (state.tonKhoList || []).forEach(r => {
        const sysQty = Number(r.ton_cuoi) || 0;
        if (sysQty <= 0) return;
        const qrKey = getCanonicalStocktakeQr(r);
        if (!qrKey) return;

        const saved = stocktakeState.countsByQr.get(qrKey);
        const qc = (r.quy_cach !== null && r.quy_cach !== undefined && Number(r.quy_cach) > 0) ? Number(r.quy_cach) : null;
        const existing = map.get(qrKey);
        if (existing) {
            existing.systemQty = Number((existing.systemQty + sysQty).toFixed(4));
            return;
        }
        map.set(qrKey, {
            key: qrKey,
            ma_vach: r.ma_vach || qrKey,
            ma_vt: r.ma_vt || '',
            ten_vt: r.ten_vt || '',
            lot: r.lot || '',
            date: r.date || '',
            tray: String(r.tray || '').trim().toUpperCase(),
            nganh: String(r.nganh || '').trim(),
            dong_goi: r.dong_goi || '',
            quy_cach: qc,
            systemQty: sysQty,
            actual: saved ? (Number(saved.sl_thuc_te) || 0) : 0,
            lastScanTs: saved ? (Date.parse(saved.updated_at || '') || 0) : 0
        });
    });

    // 2. Bổ sung các mã tồn hệ thống = 0 nhưng đã quét thấy thực tế trong phiên (vào tab Đã kiểm với trạng thái Thừa)
    stocktakeState.countsByQr.forEach((saved, qrKey) => {
        if (map.has(qrKey)) return;
        const act = Number(saved.sl_thuc_te) || 0;
        if (act <= 0) return;
        const refRow = (state.tonKhoList || []).find(r => getCanonicalStocktakeQr(r) === qrKey);
        const qc = (refRow && refRow.quy_cach !== null && refRow.quy_cach !== undefined && Number(refRow.quy_cach) > 0)
            ? Number(refRow.quy_cach)
            : null;
        map.set(qrKey, {
            key: qrKey,
            ma_vach: saved.ma_vach || refRow?.ma_vach || qrKey,
            ma_vt: saved.ma_vt || refRow?.ma_vt || '',
            ten_vt: saved.ten_vt || refRow?.ten_vt || '',
            lot: saved.lot || refRow?.lot || '',
            date: saved.date || refRow?.date || '',
            tray: String(refRow?.tray ?? saved.tray_goc ?? '').trim().toUpperCase(),
            nganh: String(refRow?.nganh || '').trim(),
            dong_goi: refRow?.dong_goi || '',
            quy_cach: qc,
            systemQty: refRow ? (Number(refRow.ton_cuoi) || 0) : (Number(saved.ton_he_thong) || 0),
            actual: act,
            lastScanTs: Date.parse(saved.updated_at || '') || 0
        });
    });

    return Array.from(map.values());
}

function partitionStocktakeEntries() {
    const all = buildAllStocktakeLotEntries();
    const buckets = { checking: [], done: [], uncounted: [] };
    all.forEach(entry => {
        buckets[getStocktakeBucket(entry)].push(entry);
    });

    // Đang kiểm: mới quét nhất nổi lên đầu
    buckets.checking.sort((a, b) => (b.lastScanTs || 0) - (a.lastScanTs || 0) || a.ma_vt.localeCompare(b.ma_vt, 'vi'));
    // Đã kiểm: các mã có quét thừa (Thực tế > Hệ thống) tự đẩy lên đầu; còn lại xếp bình thường (mới quét trước)
    buckets.done.sort((a, b) => {
        const aOver = (Number(a.actual) || 0) > (Number(a.systemQty) || 0) ? 1 : 0;
        const bOver = (Number(b.actual) || 0) > (Number(b.systemQty) || 0) ? 1 : 0;
        if (aOver !== bOver) return bOver - aOver;
        return (b.lastScanTs || 0) - (a.lastScanTs || 0) || a.ma_vt.localeCompare(b.ma_vt, 'vi');
    });
    // Chưa kiểm: sắp xếp theo Vị trí (kệ thật trước, chưa có vị trí sau) -> Mã VT -> LOT
    buckets.uncounted.sort((a, b) => {
        const aNo = !a.tray;
        const bNo = !b.tray;
        if (aNo !== bNo) return aNo ? 1 : -1;
        const cmpLoc = a.tray.localeCompare(b.tray, 'vi', { numeric: true });
        if (cmpLoc !== 0) return cmpLoc;
        const cmpCode = a.ma_vt.localeCompare(b.ma_vt, 'vi');
        if (cmpCode !== 0) return cmpCode;
        return a.lot.localeCompare(b.lot, 'vi');
    });

    return { all, buckets };
}

function getStocktakeHomeSummary() {
    const sess = stocktakeState.activeSession;
    if (!sess || sess.trang_thai !== 'dang_kiem' || stocktakeState.countsByQr.size === 0) {
        return { active: false, completedLocs: 0, totalLocs: 0, subtitle: 'Đối chiếu tồn thực tế' };
    }
    const { all, buckets } = partitionStocktakeEntries();
    return {
        active: true,
        completedLocs: buckets.done.length,
        totalLocs: all.length,
        subtitle: `${sess.ma_phien} · Đang ${buckets.checking.length}`
    };
}

function getActiveStocktakeFilter() {
    const tab = stocktakeState.activeTab || 'checking';
    if (!stocktakeState.filtersByTab[tab]) {
        stocktakeState.filtersByTab[tab] = { nganh: '', loc: '' };
    }
    return stocktakeState.filtersByTab[tab];
}

function syncStocktakeSessionHeaderUI() {
    const lblEl = document.getElementById('lbl-st-session');
    const dotEl = document.getElementById('st-session-dot');
    const finishBtn = document.getElementById('btn-st-finish-session');
    const sess = stocktakeState.activeSession;

    if (!sess) {
        if (lblEl) lblEl.textContent = stocktakeState.isLoading ? 'Đang tải phiên...' : 'Chưa có phiên';
        if (dotEl) dotEl.className = 'w-2 h-2 rounded-full bg-[#95a5a6] shrink-0';
        return;
    }

    const isDone = sess.trang_thai === 'hoan_thanh';
    const labelText = sess.ten_phien && sess.ten_phien !== sess.ma_phien
        ? `${sess.ma_phien} · ${sess.ten_phien}`
        : sess.ma_phien;

    if (lblEl) {
        lblEl.textContent = isDone ? `${labelText} (Đã chốt)` : labelText;
        lblEl.className = isDone
            ? 'font-mono font-bold text-[#556b82] truncate'
            : 'font-mono font-bold text-[#1d2d3e] truncate';
    }
    if (dotEl) {
        dotEl.className = isDone
            ? 'w-2 h-2 rounded-full bg-[#64748b] shrink-0'
            : 'w-2 h-2 rounded-full bg-[#107e3e] shrink-0';
    }
    if (finishBtn) {
        if (isDone) {
            finishBtn.title = 'Mở lại phiên kiểm kho';
            finishBtn.className = 'w-6 h-6 flex items-center justify-center rounded-[2px] text-[#0854a0] hover:bg-white/80 shrink-0';
            finishBtn.innerHTML = `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path></svg>`;
        } else {
            finishBtn.title = 'Lưu & chốt hoàn thành phiên';
            finishBtn.setAttribute('aria-label', 'Lưu & chốt hoàn thành phiên');
            finishBtn.className = 'w-6 h-6 flex items-center justify-center rounded-[2px] text-[#107e3e] hover:bg-white/80 shrink-0';
            finishBtn.innerHTML = getSaveFloppyIconSvg('w-4 h-4');
        }
    }
}

async function fetchStocktakeSessionDetails(sessionId) {
    if (!sessionId) {
        stocktakeState.countsByQr = new Map();
        return;
    }

    if (!stocktakeState.useDb) {
        const db = loadStocktakeLocalDb();
        hydrateStocktakeCountsMap(db.detailsBySession[sessionId] || []);
        setStocktakeSyncStatus('local');
        return;
    }

    try {
        const allRows = [];
        const pageSize = 1000;
        let from = 0;
        while (true) {
            const { data, error } = await sb
                .from('kiem_kho_chi_tiet')
                .select('*')
                .eq('phien_id', sessionId)
                .range(from, from + pageSize - 1);
            if (error) throw error;
            if (!data || data.length === 0) break;
            allRows.push(...data);
            if (data.length < pageSize) break;
            from += pageSize;
        }
        hydrateStocktakeCountsMap(allRows);
        saveStocktakeLocalDbSnapshot();
        setStocktakeSyncStatus('saved');
    } catch (err) {
        if (isStocktakeMissingTableError(err)) {
            stocktakeState.useDb = false;
            setStocktakeFallbackBanner(true);
            const db = loadStocktakeLocalDb();
            hydrateStocktakeCountsMap(db.detailsBySession[sessionId] || []);
            setStocktakeSyncStatus('local');
        } else {
            console.error('Lỗi tải chi tiết kiểm kho:', err);
            setStocktakeSyncStatus('error');
        }
    }
}

async function createStocktakeSessionRecord(tenPhien = '', customCode = '') {
    const maPhien = (customCode || generateNextStocktakeSessionCode()).trim().toUpperCase();
    const cleanTen = String(tenPhien || '').trim();
    const nowIso = new Date().toISOString();

    if (stocktakeState.useDb) {
        try {
            stocktakeState.lastLocalWriteTs = Date.now();
            const { data, error } = await sb
                .from('kiem_kho_phien')
                .insert([{
                    ma_phien: maPhien,
                    ten_phien: cleanTen,
                    trang_thai: 'dang_kiem',
                    nguoi_tao: '',
                    ghi_chu: '',
                    updated_at: nowIso
                }])
                .select()
                .single();
            if (error) throw error;
            stocktakeState.sessions.unshift(data);
            stocktakeState.activeSessionId = data.id;
            stocktakeState.activeSession = data;
            stocktakeState.countsByQr = new Map();
            resetStocktakePages(true);
            saveStocktakeMeta();
            saveStocktakeLocalDbSnapshot();
            syncStocktakeSessionHeaderUI();
            setStocktakeSyncStatus('saved');
            return data;
        } catch (err) {
            if (isStocktakeMissingTableError(err)) {
                stocktakeState.useDb = false;
                setStocktakeFallbackBanner(true);
            } else {
                console.error('Lỗi tạo phiên kiểm kho:', err);
                showToast('Lỗi tạo phiên: ' + (err.message || err), true);
                return null;
            }
        }
    }

    const localSess = {
        id: 'local_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        ma_phien: maPhien,
        ten_phien: cleanTen,
        trang_thai: 'dang_kiem',
        nguoi_tao: '',
        ghi_chu: '',
        created_at: nowIso,
        updated_at: nowIso,
        completed_at: null
    };
    stocktakeState.sessions.unshift(localSess);
    stocktakeState.activeSessionId = localSess.id;
    stocktakeState.activeSession = localSess;
    stocktakeState.countsByQr = new Map();
    resetStocktakePages(true);
    saveStocktakeMeta();
    saveStocktakeLocalDbSnapshot();
    syncStocktakeSessionHeaderUI();
    setStocktakeSyncStatus('local');
    return localSess;
}

async function selectStocktakeSession(sessionId) {
    const found = (stocktakeState.sessions || []).find(s => s.id === sessionId);
    if (!found) return;
    stocktakeState.activeSessionId = found.id;
    stocktakeState.activeSession = found;
    stocktakeState.lastHighlightedKey = '';
    resetStocktakePages(true);
    syncStocktakeSessionHeaderUI();

    await fetchStocktakeSessionDetails(found.id);
    saveStocktakeMeta();
    renderStocktakeList();
    updateHomeTilesUI();
    renderQuickViewsStrip();
}

async function loadStocktakeSessions(silent = false) {
    if (stocktakeState.isLoading) return;
    stocktakeState.isLoading = true;
    if (!silent) syncStocktakeSessionHeaderUI();

    const meta = loadStocktakeMeta();
    if (meta.stepMode === 'qc' || meta.stepMode === 'one' || meta.stepMode === 'minus1') {
        stocktakeState.stepMode = meta.stepMode;
    }
    if (['checking', 'done', 'uncounted'].includes(meta.activeTab)) {
        stocktakeState.activeTab = meta.activeTab;
    }
    if (meta.filtersByTab && typeof meta.filtersByTab === 'object') {
        ['checking', 'done', 'uncounted'].forEach(t => {
            if (meta.filtersByTab[t]) {
                stocktakeState.filtersByTab[t] = {
                    nganh: String(meta.filtersByTab[t].nganh || '').trim(),
                    loc: String(meta.filtersByTab[t].loc || '').trim().toUpperCase()
                };
            }
        });
    }

    try {
        if (stocktakeState.useDb) {
            const { data, error } = await sb
                .from('kiem_kho_phien')
                .select('*')
                .order('created_at', { ascending: false })
                .limit(50);
            if (error) throw error;
            stocktakeState.sessions = data || [];
            setStocktakeFallbackBanner(false);
        } else {
            const db = loadStocktakeLocalDb();
            stocktakeState.sessions = db.sessions || [];
            setStocktakeFallbackBanner(true);
        }
    } catch (err) {
        if (isStocktakeMissingTableError(err)) {
            stocktakeState.useDb = false;
            setStocktakeFallbackBanner(true);
            const db = loadStocktakeLocalDb();
            stocktakeState.sessions = db.sessions || [];
            setStocktakeSyncStatus('local');
        } else {
            console.error('Lỗi tải danh sách phiên kiểm kho:', err);
            if (!silent) showToast('Không tải được phiên kiểm kho: ' + (err.message || err), true);
        }
    } finally {
        stocktakeState.isLoading = false;
        stocktakeState.hasLoadedOnce = true;
    }

    let targetSess = null;
    const wantedId = stocktakeState.activeSessionId || meta.activeSessionId || '';
    if (wantedId) {
        targetSess = stocktakeState.sessions.find(s => s.id === wantedId) || null;
    }
    if (!targetSess) {
        targetSess = stocktakeState.sessions.find(s => s.trang_thai === 'dang_kiem') || stocktakeState.sessions[0] || null;
    }

    if (!targetSess) {
        await createStocktakeSessionRecord('');
        renderStocktakeList();
        updateHomeTilesUI();
        return;
    }

    await selectStocktakeSession(targetSess.id);
}

async function persistStocktakeCount(qrKey, entry) {
    const sess = stocktakeState.activeSession;
    if (!sess || !qrKey || !entry) return;

    const act = Math.max(0, Number(entry.actual) || 0);
    const nowIso = new Date().toISOString();
    const maVachVal = entry.ma_vach || qrKey;

    const payload = {
        phien_id: sess.id,
        location: STOCKTAKE_DB_LOC,
        ma_vach: maVachVal,
        ma_vt: entry.ma_vt || '',
        ten_vt: entry.ten_vt || '',
        lot: entry.lot || '',
        date: entry.date || '',
        tray_goc: String(entry.tray || '').trim().toUpperCase(),
        ton_he_thong: Number(entry.systemQty) || 0,
        sl_thuc_te: act,
        lech_ke: false,
        updated_at: nowIso
    };

    if (act <= 0) {
        stocktakeState.countsByQr.delete(qrKey);
    } else {
        stocktakeState.countsByQr.set(qrKey, payload);
    }
    saveStocktakeLocalDbSnapshot();

    if (!stocktakeState.useDb) {
        setStocktakeSyncStatus('local');
        return;
    }

    setStocktakeSyncStatus('saving');
    stocktakeState.lastLocalWriteTs = Date.now();
    try {
        if (act <= 0) {
            const { error } = await sb
                .from('kiem_kho_chi_tiet')
                .delete()
                .eq('phien_id', sess.id)
                .eq('ma_vach', maVachVal);
            if (error) throw error;
        } else {
            const { error } = await sb
                .from('kiem_kho_chi_tiet')
                .upsert([payload], { onConflict: 'phien_id,location,ma_vach' });
            if (error) throw error;
            sb.from('kiem_kho_chi_tiet')
                .delete()
                .eq('phien_id', sess.id)
                .eq('ma_vach', maVachVal)
                .neq('location', STOCKTAKE_DB_LOC)
                .then(() => { });
        }
        sb.from('kiem_kho_phien').update({ updated_at: nowIso }).eq('id', sess.id).then(() => { });
        setStocktakeSyncStatus('saved');
    } catch (err) {
        if (isStocktakeMissingTableError(err)) {
            stocktakeState.useDb = false;
            setStocktakeFallbackBanner(true);
            setStocktakeSyncStatus('local');
        } else {
            console.error('Lỗi lưu chi tiết kiểm kho:', err);
            setStocktakeSyncStatus('error');
        }
    }
}

function handleStocktakeRealtimeEvent(source, payload = null) {
    if (!stocktakeState.useDb || !stocktakeState.hasLoadedOnce) return;
    if (Date.now() - stocktakeState.lastLocalWriteTs < 700) return;
    if (source === 'chi_tiet' && payload?.new?.phien_id && stocktakeState.activeSessionId && payload.new.phien_id !== stocktakeState.activeSessionId) {
        return;
    }
    clearTimeout(stocktakeState.realtimeTimer);
    stocktakeState.realtimeTimer = setTimeout(async () => {
        if (source === 'phien') {
            await loadStocktakeSessions(true);
        } else if (stocktakeState.activeSessionId) {
            await fetchStocktakeSessionDetails(stocktakeState.activeSessionId);
            if (state.currentView === 'stocktake') renderStocktakeList();
            updateHomeTilesUI();
        }
    }, 350);
}

function refreshStocktakeAfterTonKhoUpdate() {
    if (!stocktakeState.hasLoadedOnce) return;
    renderStocktakeList();
    updateHomeTilesUI();
}

function focusStocktakeActiveInput(forceKeyboard = false) {
    if (state.currentView !== 'stocktake' || hasAnyBlockingOverlayOpen()) return;
    const scanEl = document.getElementById('st-scan-input');
    if (scanEl) focusTransferInputEl(scanEl, forceKeyboard);
}

function loadStocktakeLocation(rawLoc) {
    const upper = String(rawLoc || '').trim().toUpperCase();
    const f = getActiveStocktakeFilter();
    f.loc = upper;
    resetStocktakePages(true);
    saveStocktakeMeta();
    renderStocktakeList();
}

function handleStocktakeScan(rawCode) {
    const code = String(rawCode || '').trim();
    if (!code) return false;

    if (!stocktakeState.activeSession) {
        playErrorSoundAndVibrate();
        showToast('Đang khởi tạo phiên kiểm kho...', true);
        return false;
    }

    if (stocktakeState.activeSession.trang_thai === 'hoan_thanh') {
        playErrorSoundAndVibrate();
        showToast('Phiên đã chốt hoàn thành — bấm (+) để tạo phiên mới', true);
        return false;
    }

    const norm = normalizeStocktakeQr(code);
    // CHỈ KHỚP ĐÚNG MÃ QR ĐẦY ĐỦ (ma_vach = Mã VT + LOT + Date) — TUYỆT ĐỐI KHÔNG khớp mã VT lẻ!
    const matchedRow = (state.tonKhoList || []).find(r => getCanonicalStocktakeQr(r) === norm);

    if (!matchedRow) {
        const isBareMaVt = (state.tonKhoList || []).some(r => String(r.ma_vt || '').trim().toUpperCase() === code.toUpperCase());
        playErrorSoundAndVibrate();
        if (isBareMaVt) {
            showToast('Không tính mã VT lẻ — phải quét đủ QR (Mã VT + LOT + Date)!', true);
        } else {
            showToast(`Sai mã QR (không khớp LOT+Date trong tồn kho): ${code}`, true);
        }
        return false;
    }

    const qc = (matchedRow.quy_cach_nho !== null && matchedRow.quy_cach_nho !== undefined && Number(matchedRow.quy_cach_nho) > 0)
        ? Number(matchedRow.quy_cach_nho)
        : ((matchedRow.quy_cach !== null && matchedRow.quy_cach !== undefined && Number(matchedRow.quy_cach) > 0)
            ? Number(matchedRow.quy_cach)
            : null);
    const stepMode = stocktakeState.stepMode || 'one';
    const isMinusMode = stepMode === 'minus1';
    const sysQty = Number(matchedRow.ton_cuoi) || 0;
    const prevSaved = stocktakeState.countsByQr.get(norm);
    const prevAct = prevSaved ? (Number(prevSaved.sl_thuc_te) || 0) : 0;

    if (isMinusMode && prevAct <= 0) {
        playErrorSoundAndVibrate();
        showToast(`${matchedRow.ma_vt} [LOT ${formatLotDisplay(matchedRow.lot, 6)}]: Đã bằng 0 — không cho âm!`, true);
        return false;
    }

    const step = isMinusMode ? -1 : ((stepMode === 'qc' && qc) ? qc : 1);
    const nextAct = Math.max(0, Number((prevAct + step).toFixed(4)));
    const lotDisp = formatLotDisplay(matchedRow.lot, 6);

    const entry = {
        key: norm,
        ma_vach: matchedRow.ma_vach || norm,
        ma_vt: matchedRow.ma_vt || '',
        ten_vt: matchedRow.ten_vt || '',
        lot: matchedRow.lot || '',
        date: matchedRow.date || '',
        tray: String(matchedRow.tray || '').trim().toUpperCase(),
        systemQty: sysQty,
        actual: nextAct
    };

    const commitStocktakeScanEntry = (confirmedOver = false) => {
        stocktakeState.lastHighlightedKey = norm;
        persistStocktakeCount(norm, entry);
        renderStocktakeList();
        updateHomeTilesUI();
        renderQuickViewsStrip();

        const stepTag = isMinusMode ? ' (-1)' : (step > 1 ? ` (+${step})` : '');
        if (isMinusMode) {
            if (sysQty > 0 && nextAct === sysQty) {
                playSuccessSoundAndVibrate();
                showToast(`✓ Đủ ${entry.ma_vt} (-1) [LOT ${lotDisp}]: ${nextAct}/${sysQty} → Đã kiểm`);
            } else {
                playMinusScanBeep();
                showToast(`${entry.ma_vt} (-1) [LOT ${lotDisp}]: ${nextAct}/${sysQty}`);
            }
        } else if (sysQty > 0 && nextAct === sysQty) {
            playSuccessSoundAndVibrate();
            showToast(`✓ Đủ ${entry.ma_vt} [LOT ${lotDisp}]: ${nextAct}/${sysQty} → Đã kiểm`);
        } else if (nextAct > sysQty) {
            if (confirmedOver) playSuccessSoundAndVibrate();
            else playScanStepBeep();
            const over = Number((nextAct - sysQty).toFixed(4));
            showToast(`⚠ Thừa ${entry.ma_vt} [LOT ${lotDisp}]: ${nextAct}/${sysQty} (+${over})`);
        } else {
            playScanStepBeep();
            showToast(`${entry.ma_vt}${stepTag} [LOT ${lotDisp}]: ${nextAct}/${sysQty}`);
        }
    };

    // Khi cộng lên vượt tồn hệ thống: cảnh báo & yêu cầu xác nhận trước khi cộng dồn vào thực tế
    if (!isMinusMode && nextAct > sysQty) {
        const overQty = Number((nextAct - sysQty).toFixed(4));
        const resumeCam = () => {
            if (typeof window._resumeStocktakeCameraAfterConfirm === 'function') {
                const fn = window._resumeStocktakeCameraAfterConfirm;
                window._resumeStocktakeCameraAfterConfirm = null;
                fn();
            }
        };
        playErrorSoundAndVibrate();
        openSapUserActionModal({
            title: `⚠ Xác nhận quét thừa: ${entry.ma_vt}`,
            desc: `LOT: ${lotDisp} · HSD: ${entry.date || '—'}\nTồn hệ thống: ${sysQty} · Đã kiểm: ${prevAct} · Thêm: +${step}\nTổng sau cộng: ${nextAct} (Dư +${overQty} so với tồn hệ thống)`,
            showInput: false,
            isWarning: true,
            confirmText: `Xác nhận (+${step})`,
            onConfirm: () => {
                commitStocktakeScanEntry(true);
                resumeCam();
                setTimeout(() => focusStocktakeActiveInput(), 40);
            },
            onCancel: () => {
                resumeCam();
                setTimeout(() => focusStocktakeActiveInput(), 40);
            }
        });
        return true;
    }

    commitStocktakeScanEntry(false);
    return true;
}

function assignStocktakeItemLocation(entry) {
    if (!entry) return;
    if (stocktakeState.activeSession?.trang_thai === 'hoan_thanh') {
        showToast('Phiên đã chốt hoàn thành', true);
        return;
    }
    openSapUserActionModal({
        title: `Gán vị trí cho ${entry.ma_vt}`,
        desc: `LOT: ${entry.lot || '—'} · HSD: ${entry.date || '—'} · Tồn: ${entry.systemQty}. Nhập hoặc quét Location mới:`,
        initialValue: entry.tray || '',
        showInput: true,
        uppercase: true,
        confirmText: 'Gán vị trí',
        onConfirm: async (rawVal) => {
            const targetLoc = String(rawVal || '').trim().toUpperCase();
            if (!targetLoc) return;
            try {
                let q = sb.from('ton_kho').update({ tray: targetLoc });
                if (entry.ma_vach) {
                    q = q.eq('ma_vach', entry.ma_vach);
                } else {
                    q = q.eq('ma_vt', entry.ma_vt);
                    if (entry.lot) q = q.eq('lot', entry.lot);
                }
                const { error } = await q;
                if (error) throw error;

                (state.tonKhoList || []).forEach(r => {
                    if (getCanonicalStocktakeQr(r) === entry.key) {
                        r.tray = targetLoc;
                    }
                });

                const saved = stocktakeState.countsByQr.get(entry.key);
                if (saved) {
                    saved.tray_goc = targetLoc;
                    persistStocktakeCount(entry.key, { ...entry, tray: targetLoc, actual: saved.sl_thuc_te });
                }

                fetchTonKhoData();
                renderStocktakeList();
                playSuccessSoundAndVibrate();
                showToast(`✓ Đã gán ${entry.ma_vt} → ${targetLoc}`);
            } catch (err) {
                console.error('Lỗi gán vị trí:', err);
                showToast('Lỗi gán vị trí: ' + (err.message || err), true);
            }
        }
    });
}

function syncStocktakeTabsAndFiltersUI(buckets) {
    const cntChecking = document.getElementById('st-tab-cnt-checking');
    const cntDone = document.getElementById('st-tab-cnt-done');
    const cntUncounted = document.getElementById('st-tab-cnt-uncounted');
    if (cntChecking) cntChecking.textContent = String(buckets.checking.length);
    if (cntDone) cntDone.textContent = String(buckets.done.length);
    if (cntUncounted) cntUncounted.textContent = String(buckets.uncounted.length);

    document.querySelectorAll('.st-tab-btn').forEach((btn, idx) => {
        const t = btn.dataset.stTab;
        const active = t === stocktakeState.activeTab;
        const sep = idx > 0 ? ' border-l border-l-[#d4dbe2]' : '';
        let activeAccent = 'bg-white text-[#0854a0] font-bold border-b-2 border-b-[#0a6ed1]';
        if (t === 'checking') activeAccent = 'bg-white text-[#b45309] font-bold border-b-2 border-b-[#d97706]';
        else if (t === 'done') activeAccent = 'bg-white text-[#107e3e] font-bold border-b-2 border-b-[#107e3e]';
        const idleCls = 'text-[#495c70] hover:bg-white/60 font-semibold border-b-2 border-b-transparent';
        btn.className = `st-tab-btn py-1 px-1 text-center flex items-center justify-center gap-1 truncate ${active ? activeAccent : idleCls}${sep}`;
    });

    const f = getActiveStocktakeFilter();
    const hasFilter = Boolean(f.nganh || f.loc);
    const lblNg = document.getElementById('lbl-st-filter-nganh');
    const btnNg = document.getElementById('btn-st-filter-nganh');
    const lblLoc = document.getElementById('lbl-st-filter-loc');
    const btnLoc = document.getElementById('btn-st-filter-loc');
    const clearBtn = document.getElementById('btn-st-clear-filter');
    const filterBar = document.getElementById('st-filter-bar');
    const filterToggleBtn = document.getElementById('btn-st-filter-toggle');
    const filterDot = document.getElementById('st-filter-active-dot');
    const activeChip = document.getElementById('st-active-filter-chip');
    const activeChipLbl = document.getElementById('lbl-st-active-filter-chip');

    if (lblNg) {
        lblNg.textContent = f.nganh ? f.nganh : 'Ngành: Tất cả';
        lblNg.className = f.nganh ? 'truncate font-bold text-[#0854a0]' : 'truncate text-[#556b82]';
    }
    if (btnNg) {
        btnNg.classList.toggle('border-[#0a6ed1]', Boolean(f.nganh));
        btnNg.classList.toggle('bg-[#eaf3fc]', Boolean(f.nganh));
        btnNg.classList.toggle('bg-white', !f.nganh);
    }

    if (lblLoc) {
        lblLoc.textContent = f.loc ? formatStocktakeLocLabel(f.loc) : 'Vị trí: Tất cả';
        lblLoc.className = f.loc
            ? (f.loc === STOCKTAKE_NO_LOC ? 'truncate font-mono font-bold text-[#b45309]' : 'truncate font-mono font-bold text-[#4338ca]')
            : 'truncate text-[#556b82]';
    }
    if (btnLoc) {
        btnLoc.classList.toggle('border-[#4f46e5]', Boolean(f.loc && f.loc !== STOCKTAKE_NO_LOC));
        btnLoc.classList.toggle('border-[#f59e0b]', f.loc === STOCKTAKE_NO_LOC);
        btnLoc.classList.toggle('bg-[#ede9fe]', Boolean(f.loc && f.loc !== STOCKTAKE_NO_LOC));
        btnLoc.classList.toggle('bg-[#fffbeb]', f.loc === STOCKTAKE_NO_LOC);
        btnLoc.classList.toggle('bg-white', !f.loc);
    }

    if (clearBtn) {
        clearBtn.classList.toggle('hidden', !hasFilter);
    }
    if (filterBar) {
        filterBar.classList.toggle('hidden', !stocktakeState.isFilterBarOpen);
    }
    if (filterToggleBtn) {
        const highlight = stocktakeState.isFilterBarOpen || hasFilter;
        filterToggleBtn.classList.toggle('bg-[#eaf3fc]', highlight);
        filterToggleBtn.classList.toggle('text-[#0a6ed1]', highlight);
        filterToggleBtn.classList.toggle('text-[#354a5f]', !highlight);
    }
    if (filterDot) {
        filterDot.classList.toggle('hidden', !hasFilter);
    }
    if (activeChip && activeChipLbl) {
        const showChip = hasFilter && !stocktakeState.isFilterBarOpen;
        activeChip.classList.toggle('hidden', !showChip);
        if (showChip) {
            const parts = [];
            if (f.nganh) parts.push(f.nganh);
            if (f.loc) parts.push(formatStocktakeLocLabel(f.loc));
            activeChipLbl.textContent = `Lọc: ${parts.join(' · ')}`;
        }
    }
}

function resetStocktakePages(tabOnly = false) {
    if (tabOnly) {
        const t = stocktakeState.activeTab || 'checking';
        stocktakeState.pageByTab[t] = 1;
    } else {
        stocktakeState.pageByTab = { checking: 1, done: 1, uncounted: 1 };
    }
}

async function deleteActiveStocktakeSession() {
    const sess = stocktakeState.activeSession;
    if (!sess) return;
    if (stocktakeState.useDb) {
        try {
            stocktakeState.lastLocalWriteTs = Date.now();
            const { error } = await sb
                .from('kiem_kho_phien')
                .delete()
                .eq('id', sess.id);
            if (error) throw error;
        } catch (err) {
            if (!isStocktakeMissingTableError(err)) {
                showToast('Lỗi xóa phiên: ' + (err.message || err), true);
                return;
            }
        }
    }

    const deletedCode = sess.ma_phien || '';
    stocktakeState.sessions = (stocktakeState.sessions || []).filter(s => s.id !== sess.id);
    try {
        const db = loadStocktakeLocalDb();
        db.sessions = stocktakeState.sessions.slice(0, 50);
        if (db.detailsBySession && db.detailsBySession[sess.id]) {
            delete db.detailsBySession[sess.id];
        }
        localStorage.setItem(STOCKTAKE_LOCAL_DB_KEY, JSON.stringify(db));
    } catch (_) { }

    stocktakeState.activeSessionId = '';
    stocktakeState.activeSession = null;
    stocktakeState.countsByQr = new Map();
    resetStocktakePages(false);

    const nextSess = stocktakeState.sessions.find(s => s.trang_thai === 'dang_kiem') || stocktakeState.sessions[0] || null;
    if (nextSess) {
        await selectStocktakeSession(nextSess.id);
    } else {
        await createStocktakeSessionRecord('');
        renderStocktakeList();
        updateHomeTilesUI();
        renderQuickViewsStrip();
    }
    playSuccessSoundAndVibrate();
    showToast(`✓ Đã xóa phiên ${deletedCode}`);
}

function updateStocktakePaginationUI(curPage, totalPages, shownCount, totalCount) {
    const btnSel = document.getElementById('btn-st-page-select');
    const lblPage = document.getElementById('lbl-st-page');
    const totalEl = document.getElementById('st-page-total');
    const cntEl = document.getElementById('st-page-count');
    const prevBtn = document.getElementById('btn-st-page-prev');
    const nextBtn = document.getElementById('btn-st-page-next');

    if (lblPage) lblPage.textContent = String(curPage);
    if (totalEl) totalEl.textContent = String(totalPages);
    if (cntEl) cntEl.textContent = `${shownCount}/${totalCount}`;
    if (btnSel) {
        btnSel.dataset.curPage = String(curPage);
        btnSel.dataset.totalPages = String(totalPages);
        btnSel.disabled = totalPages <= 1;
    }
    if (prevBtn) prevBtn.disabled = curPage <= 1;
    if (nextBtn) nextBtn.disabled = curPage >= totalPages;
}

function renderStocktakeList() {
    const listEl = document.getElementById('st-items-list');
    if (!listEl) return;

    const { buckets } = partitionStocktakeEntries();
    syncStocktakeTabsAndFiltersUI(buckets);

    const activeTab = stocktakeState.activeTab || 'checking';
    const tabItems = buckets[activeTab] || [];
    const f = getActiveStocktakeFilter();

    const filtered = tabItems.filter(it => {
        if (f.nganh && it.nganh.toUpperCase() !== f.nganh.toUpperCase()) return false;
        if (f.loc) {
            if (f.loc === STOCKTAKE_NO_LOC) {
                if (it.tray) return false;
            } else if (it.tray !== f.loc) {
                return false;
            }
        }
        return true;
    });

    const totalCount = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / STOCKTAKE_PAGE_SIZE));
    let curPage = Number(stocktakeState.pageByTab[activeTab]) || 1;
    if (curPage > totalPages) curPage = totalPages;
    if (curPage < 1) curPage = 1;
    stocktakeState.pageByTab[activeTab] = curPage;

    if (totalCount === 0) {
        updateStocktakePaginationUI(1, 1, 0, 0);
        const emptyMsg = (f.nganh || f.loc)
            ? 'Không có LOT nào khớp bộ lọc Ngành / Vị trí ở mục này'
            : (activeTab === 'checking'
                ? 'Chưa có LOT nào đang kiểm dở — quét mã QR (Mã VT + LOT + Date) để bắt đầu'
                : (activeTab === 'done'
                    ? 'Chưa có LOT nào kiểm đủ hoặc thừa'
                    : '✓ Toàn bộ LOT tồn kho đều đã được quét!'));
        listEl.innerHTML = `<div class="py-10 px-4 text-center text-xs text-[#7b8b9c]">${emptyMsg}</div>`;
        return;
    }

    const isReadOnly = stocktakeState.activeSession?.trang_thai === 'hoan_thanh';
    const disAttr = isReadOnly ? 'disabled' : '';
    const startIdx = (curPage - 1) * STOCKTAKE_PAGE_SIZE;
    const slice = filtered.slice(startIdx, startIdx + STOCKTAKE_PAGE_SIZE);
    updateStocktakePaginationUI(curPage, totalPages, slice.length, totalCount);

    const html = slice.map(entry => {
        const act = Number(entry.actual) || 0;
        const sys = Number(entry.systemQty) || 0;
        const diff = Number((act - sys).toFixed(4));
        const isHi = entry.key === stocktakeState.lastHighlightedKey;

        let rowBg = 'bg-white';
        let statusHtml = '';
        let valColor = 'text-[#354a5f]';
        if (activeTab === 'checking') {
            rowBg = 'bg-[#fffbeb] border-l-[3px] border-l-[#d97706]';
            statusHtml = `<span class="text-[10px] font-bold text-[#bb0000] font-mono">Thiếu ${diff}</span>`;
            valColor = 'text-[#b45309]';
        } else if (activeTab === 'done') {
            if (act === sys) {
                rowBg = 'bg-[#f1faf4] border-l-[3px] border-l-[#107e3e]';
                statusHtml = `<span class="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#107e3e]"><svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.8" d="M5 13l4 4L19 7"/></svg>Đủ</span>`;
                valColor = 'text-[#107e3e]';
            } else {
                rowBg = 'bg-[#fff7ed] border-l-[3px] border-l-[#ea580c]';
                statusHtml = `<span class="text-[10px] font-bold text-[#c2410c] font-mono">Thừa +${diff}</span>`;
                valColor = 'text-[#c2410c]';
            }
        } else {
            rowBg = 'bg-white';
            valColor = 'text-[#64748b]';
        }
        if (isHi) rowBg += ' ring-1 ring-inset ring-[#0a6ed1]';

        const qcBadge = entry.quy_cach
            ? `<span class="text-[9.5px] font-mono text-[#556b82]">(${entry.quy_cach}/${escapeHtmlAttr(entry.dong_goi || 'H')})</span>`
            : '';

        const locHtml = entry.tray
            ? `<span class="text-[10px] font-mono font-bold text-[#c2410c] shrink-0">${escapeHtmlAttr(entry.tray)}</span>`
            : (!isReadOnly
                ? `<button type="button" class="btn-st-assign-loc px-1.5 py-0.2 text-[9.5px] font-bold rounded-[2px] bg-[#fef3c7] text-[#92400e] border border-[#f59e0b] hover:bg-[#fde68a] shrink-0" data-key="${escapeHtmlAttr(entry.key)}" title="Gán vị trí cho mã chưa có kệ">Gán kệ</button>`
                : `<span class="text-[9.5px] font-bold text-[#92400e]">Chưa kệ</span>`);

        return `
            <div class="px-2 py-1.5 flex items-center justify-between gap-2 transition-colors ${rowBg}">
                <div class="flex-1 min-w-0">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="font-mono font-bold text-xs text-[#0854a0]">${escapeHtmlAttr(entry.ma_vt || '—')}</span>
                        ${statusHtml}
                        ${qcBadge}
                        ${locHtml}
                    </div>
                    <p class="text-[11px] text-[#1d2d3e] truncate leading-snug">${escapeHtmlAttr(entry.ten_vt || '—')}</p>
                    <div class="text-[10px] font-mono text-[#556b82] flex flex-wrap items-center gap-x-2 gap-y-0">
                        <span title="${escapeHtmlAttr(entry.lot || '')}">LOT:<strong class="text-[#1d2d3e] ml-0.5">${escapeHtmlAttr(formatLotDisplay(entry.lot, 6))}</strong></span>
                        <span>HSD:<strong class="text-[#1d2d3e] ml-0.5">${escapeHtmlAttr(entry.date || '—')}</strong></span>
                        ${entry.nganh ? `<span class="font-sans text-[9.5px] text-[#64748b] truncate max-w-[110px]">${escapeHtmlAttr(entry.nganh)}</span>` : ''}
                    </div>
                </div>

                <!-- Hệ thống vs Thực tế -->
                <div class="flex flex-col items-end gap-0.5 shrink-0">
                    <span class="text-[10px] font-mono text-[#556b82]">HT: <strong class="text-[#1d2d3e]">${sys}</strong></span>
                    <div class="flex items-center gap-0.5">
                        <button type="button" ${disAttr} class="btn-st-minus erp-btn w-6 h-6 text-xs font-bold flex items-center justify-center p-0 disabled:opacity-40" data-key="${escapeHtmlAttr(entry.key)}">-</button>
                        <input type="number" min="0" max="999999" inputmode="numeric" ${disAttr}
                            class="inp-st-actual erp-input w-12 h-6 text-center font-mono text-xs font-bold disabled:opacity-60 ${valColor}"
                            data-key="${escapeHtmlAttr(entry.key)}" value="${act}">
                        <button type="button" ${disAttr} class="btn-st-plus erp-btn w-6 h-6 text-xs font-bold flex items-center justify-center p-0 disabled:opacity-40" data-key="${escapeHtmlAttr(entry.key)}">+</button>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    listEl.innerHTML = html;

    const entryMap = new Map(slice.map(x => [x.key, x]));
    const applyManualActualChange = (entry, nextVal) => {
        if (!entry || isReadOnly) return;
        const cleanVal = Math.max(0, Number(Number(nextVal).toFixed(4)) || 0);
        entry.actual = cleanVal;
        stocktakeState.lastHighlightedKey = entry.key;
        persistStocktakeCount(entry.key, entry);
        renderStocktakeList();
        updateHomeTilesUI();
        renderQuickViewsStrip();
    };

    listEl.querySelectorAll('.btn-st-minus').forEach(btn => {
        btn.addEventListener('click', () => {
            const entry = entryMap.get(btn.dataset.key);
            if (entry) applyManualActualChange(entry, (Number(entry.actual) || 0) - 1);
            setTimeout(() => focusStocktakeActiveInput(), 40);
        });
    });

    listEl.querySelectorAll('.btn-st-plus').forEach(btn => {
        btn.addEventListener('click', () => {
            const entry = entryMap.get(btn.dataset.key);
            if (entry) applyManualActualChange(entry, (Number(entry.actual) || 0) + 1);
            setTimeout(() => focusStocktakeActiveInput(), 40);
        });
    });

    listEl.querySelectorAll('.inp-st-actual').forEach(inp => {
        inp.addEventListener('change', () => {
            const entry = entryMap.get(inp.dataset.key);
            if (entry) applyManualActualChange(entry, parseFloat(inp.value) || 0);
        });
    });

    listEl.querySelectorAll('.btn-st-assign-loc').forEach(btn => {
        btn.addEventListener('click', () => {
            const entry = entryMap.get(btn.dataset.key);
            if (entry) assignStocktakeItemLocation(entry);
        });
    });
}

async function openStocktakeView() {
    const modal = document.getElementById('modal-stocktake');
    if (!modal) return;
    modal.classList.remove('hidden');

    if (!stocktakeState.hasLoadedOnce || !stocktakeState.activeSession) {
        await loadStocktakeSessions();
    } else {
        syncStocktakeSessionHeaderUI();
        renderStocktakeList();
    }

    setTimeout(() => focusStocktakeActiveInput(), 60);
}

function initStocktakeView() {
    const meta = loadStocktakeMeta();
    if (meta.stepMode === 'qc' || meta.stepMode === 'one' || meta.stepMode === 'minus1') {
        stocktakeState.stepMode = meta.stepMode;
    }

    const sessPickerBtn = document.getElementById('btn-st-session-picker');
    const ddSessions = document.getElementById('dropdown-st-sessions');
    const newSessBtn = document.getElementById('btn-st-new-session');
    const finishSessBtn = document.getElementById('btn-st-finish-session');
    const deleteSessBtn = document.getElementById('btn-st-delete-session');
    const pageSelectBtn = document.getElementById('btn-st-page-select');
    const pageMenuEl = document.getElementById('menu-st-page');
    const pagePrevBtn = document.getElementById('btn-st-page-prev');
    const pageNextBtn = document.getElementById('btn-st-page-next');

    const scanInput = document.getElementById('st-scan-input');
    const scanItemBtn = document.getElementById('btn-scan-st-item');
    const stepToggleBtn = document.getElementById('btn-st-step-toggle');
    const filterToggleBtn = document.getElementById('btn-st-filter-toggle');
    const chipClearBtn = document.getElementById('btn-st-chip-clear');

    const btnFilterNganh = document.getElementById('btn-st-filter-nganh');
    const ddFilterNganh = document.getElementById('dropdown-st-filter-nganh');
    const btnFilterLoc = document.getElementById('btn-st-filter-loc');
    const ddFilterLoc = document.getElementById('dropdown-st-filter-loc');
    const inpFilterLocSearch = document.getElementById('inp-st-filter-loc-search');
    const listFilterLoc = document.getElementById('list-st-filter-loc');
    const btnClearFilter = document.getElementById('btn-st-clear-filter');

    const closeAllStocktakeDropdowns = () => {
        if (ddSessions) ddSessions.classList.add('hidden');
        if (ddFilterNganh) ddFilterNganh.classList.add('hidden');
        if (ddFilterLoc) ddFilterLoc.classList.add('hidden');
        if (pageMenuEl) pageMenuEl.classList.add('hidden');
    };

    const syncStepModeUI = () => {
        const mode = stocktakeState.stepMode || 'one';
        if (stepToggleBtn) {
            if (mode === 'qc') {
                stepToggleBtn.textContent = '+QC';
                stepToggleBtn.title = 'Chế độ: +QC (chạm để đổi -1)';
                stepToggleBtn.className = 'h-7 px-2 rounded-[2px] border border-[#0a6ed1] bg-[#0a6ed1] text-white font-mono text-[11px] font-bold shrink-0';
            } else if (mode === 'minus1') {
                stepToggleBtn.textContent = '-1';
                stepToggleBtn.title = 'Chế độ: Trừ -1 (giữ quét — chạm để đổi +1)';
                stepToggleBtn.className = 'h-7 px-2 rounded-[2px] border border-[#e8a8a8] bg-[#fdecec] text-[#bb0000] font-mono text-[11px] font-bold shrink-0';
            } else {
                stepToggleBtn.textContent = '+1';
                stepToggleBtn.title = 'Chế độ: +1 (chạm để đổi +QC)';
                stepToggleBtn.className = 'h-7 px-2 rounded-[2px] border border-[#89919a] bg-white text-[#1d2d3e] font-mono text-[11px] font-bold shrink-0';
            }
        }
    };
    syncStepModeUI();

    const renderSessionDropdown = () => {
        if (!ddSessions) return;
        const list = stocktakeState.sessions || [];
        if (list.length === 0) {
            ddSessions.innerHTML = '<div class="px-2.5 py-2 text-xs text-[#7b8b9c] text-center">Chưa có phiên kiểm kho</div>';
            ddSessions.classList.remove('hidden');
            return;
        }
        ddSessions.innerHTML = list.map(s => {
            const isSel = s.id === stocktakeState.activeSessionId;
            const isDone = s.trang_thai === 'hoan_thanh';
            const dt = s.created_at ? new Date(s.created_at).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }) : '';
            const title = s.ten_phien && s.ten_phien !== s.ma_phien ? `${s.ma_phien} · ${s.ten_phien}` : s.ma_phien;
            return `
                <button type="button" class="st-sess-opt w-full px-2.5 py-1.5 text-left text-xs flex items-center justify-between gap-2 ${isSel ? 'bg-[#eaf3fc] text-[#0854a0] font-bold' : 'text-[#1d2d3e] hover:bg-[#f2f6fa]'}" data-id="${escapeHtmlAttr(s.id)}">
                    <div class="flex items-center gap-1.5 min-w-0">
                        <span class="w-2 h-2 rounded-full shrink-0 ${isDone ? 'bg-[#64748b]' : 'bg-[#107e3e]'}"></span>
                        <span class="font-mono truncate">${escapeHtmlAttr(title)}</span>
                    </div>
                    <span class="text-[10px] font-mono shrink-0 ${isDone ? 'text-[#64748b]' : 'text-[#107e3e] font-bold'}">${isDone ? 'Đã chốt' : 'Đang kiểm'} ${dt}</span>
                </button>
            `;
        }).join('');
        ddSessions.classList.remove('hidden');
        ddSessions.querySelectorAll('.st-sess-opt').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                ddSessions.classList.add('hidden');
                const sid = btn.dataset.id;
                if (sid && sid !== stocktakeState.activeSessionId) {
                    playScanStepBeep();
                    await selectStocktakeSession(sid);
                    showToast(`Đã mở phiên ${stocktakeState.activeSession?.ma_phien || ''}`);
                }
                setTimeout(() => focusStocktakeActiveInput(), 40);
            });
        });
    };

    const renderNganhFilterDropdown = () => {
        if (!ddFilterNganh) return;
        const { buckets } = partitionStocktakeEntries();
        const tabItems = buckets[stocktakeState.activeTab || 'checking'] || [];
        const f = getActiveStocktakeFilter();

        const map = new Map();
        tabItems.forEach(it => {
            const ng = String(it.nganh || '').trim();
            if (!ng) return;
            const k = ng.toUpperCase();
            if (!map.has(k)) map.set(k, { value: ng, count: 0 });
            map.get(k).count += 1;
        });
        const list = Array.from(map.values()).sort((a, b) => a.value.localeCompare(b.value, 'vi'));

        let html = `
            <button type="button" class="st-ng-opt w-full px-2.5 py-1.5 text-left text-xs flex items-center justify-between gap-2 ${!f.nganh ? 'bg-[#eaf3fc] text-[#0854a0] font-bold' : 'text-[#1d2d3e] hover:bg-[#f2f6fa]'}" data-val="">
                <span class="truncate">Tất cả ngành</span>
                <span class="text-[10px] font-mono text-[#556b82] shrink-0">(${tabItems.length})</span>
            </button>
        `;
        html += list.map(opt => {
            const isSel = f.nganh && f.nganh.toUpperCase() === opt.value.toUpperCase();
            return `
                <button type="button" class="st-ng-opt w-full px-2.5 py-1.5 text-left text-xs flex items-center justify-between gap-2 ${isSel ? 'bg-[#eaf3fc] text-[#0854a0] font-bold' : 'text-[#1d2d3e] hover:bg-[#f2f6fa]'}" data-val="${escapeHtmlAttr(opt.value)}">
                    <span class="truncate">${escapeHtmlAttr(opt.value)}</span>
                    <span class="text-[10px] font-mono text-[#556b82] shrink-0">(${opt.count})</span>
                </button>
            `;
        }).join('');

        ddFilterNganh.innerHTML = html;
        ddFilterNganh.classList.remove('hidden');
        ddFilterNganh.querySelectorAll('.st-ng-opt').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                f.nganh = btn.dataset.val || '';
                resetStocktakePages(true);
                ddFilterNganh.classList.add('hidden');
                saveStocktakeMeta();
                renderStocktakeList();
                setTimeout(() => focusStocktakeActiveInput(), 40);
            });
        });
    };

    const renderLocFilterList = (query = '') => {
        if (!listFilterLoc) return;
        const { buckets } = partitionStocktakeEntries();
        const tabItems = buckets[stocktakeState.activeTab || 'checking'] || [];
        const f = getActiveStocktakeFilter();

        const scoped = f.nganh
            ? tabItems.filter(it => it.nganh.toUpperCase() === f.nganh.toUpperCase())
            : tabItems;

        const map = new Map();
        scoped.forEach(it => {
            const locKey = it.tray || STOCKTAKE_NO_LOC;
            if (!map.has(locKey)) {
                map.set(locKey, {
                    loc: locKey,
                    isNoLoc: locKey === STOCKTAKE_NO_LOC,
                    label: formatStocktakeLocLabel(locKey),
                    count: 0
                });
            }
            map.get(locKey).count += 1;
        });

        const allLocs = Array.from(map.values()).sort((a, b) => {
            if (a.isNoLoc !== b.isNoLoc) return a.isNoLoc ? -1 : 1;
            return a.loc.localeCompare(b.loc, 'vi', { numeric: true });
        });

        const q = String(query || '').trim().toUpperCase();
        const visible = q
            ? allLocs.filter(opt => opt.isNoLoc
                ? ('CHƯA CÓ VỊ TRÍ'.includes(q) || 'CHUA CO VI TRI'.includes(q) || 'TRONG'.includes(q))
                : opt.loc.includes(q))
            : allLocs;

        let html = !q ? `
            <button type="button" class="st-locf-opt w-full px-2.5 py-1.5 text-left text-xs flex items-center justify-between gap-2 ${!f.loc ? 'bg-[#ede9fe] text-[#4338ca] font-bold' : 'text-[#1d2d3e] hover:bg-[#f2f6fa]'}" data-val="">
                <span class="truncate">Tất cả vị trí</span>
                <span class="text-[10px] font-mono text-[#556b82] shrink-0">(${scoped.length})</span>
            </button>
        ` : '';

        if (visible.length === 0) {
            html += '<div class="px-2.5 py-3 text-center text-xs text-[#7b8b9c]">Không có vị trí phù hợp</div>';
        } else {
            html += visible.map(opt => {
                const isSel = f.loc === opt.loc;
                const cls = isSel
                    ? 'bg-[#ede9fe] text-[#4338ca] font-bold'
                    : (opt.isNoLoc ? 'bg-[#fffbeb] text-[#92400e] hover:bg-[#fef3c7] font-bold' : 'text-[#1d2d3e] hover:bg-[#f2f6fa]');
                return `
                    <button type="button" class="st-locf-opt w-full px-2.5 py-1.5 text-left text-xs font-mono flex items-center justify-between gap-2 ${cls}" data-val="${escapeHtmlAttr(opt.loc)}">
                        <span class="truncate">${opt.isNoLoc ? '⚠ ' : ''}${escapeHtmlAttr(opt.label)}</span>
                        <span class="text-[10px] text-[#556b82] shrink-0">(${opt.count})</span>
                    </button>
                `;
            }).join('');
        }

        listFilterLoc.innerHTML = html;
        listFilterLoc.querySelectorAll('.st-locf-opt').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                f.loc = btn.dataset.val || '';
                resetStocktakePages(true);
                if (ddFilterLoc) ddFilterLoc.classList.add('hidden');
                saveStocktakeMeta();
                renderStocktakeList();
                setTimeout(() => focusStocktakeActiveInput(), 40);
            });
        });
    };

    if (sessPickerBtn) {
        sessPickerBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const wasOpen = ddSessions && !ddSessions.classList.contains('hidden');
            closeAllStocktakeDropdowns();
            if (!wasOpen) renderSessionDropdown();
        });
    }

    if (newSessBtn) {
        newSessBtn.addEventListener('click', () => {
            closeAllStocktakeDropdowns();
            const suggestedCode = generateNextStocktakeSessionCode();
            openSapUserActionModal({
                title: 'Tạo Phiên Kiểm Kho Mới',
                desc: `Mã phiên mới: ${suggestedCode}. Nhập tên / ghi chú ngắn cho phiên (có thể giữ mặc định):`,
                initialValue: suggestedCode,
                showInput: true,
                uppercase: false,
                confirmText: 'Tạo phiên',
                onConfirm: async (val) => {
                    const clean = String(val || '').trim();
                    const isCodeOnly = clean.toUpperCase() === suggestedCode;
                    const created = await createStocktakeSessionRecord(isCodeOnly ? '' : clean, suggestedCode);
                    if (created) {
                        renderStocktakeList();
                        updateHomeTilesUI();
                        playSuccessSoundAndVibrate();
                        showToast(`✓ Đã tạo phiên ${created.ma_phien}`);
                        focusStocktakeActiveInput();
                    }
                }
            });
        });
    }

    if (finishSessBtn) {
        finishSessBtn.addEventListener('click', () => {
            closeAllStocktakeDropdowns();
            const sess = stocktakeState.activeSession;
            if (!sess) return;
            const isDone = sess.trang_thai === 'hoan_thanh';
            openSapUserActionModal({
                title: isDone ? 'Mở Lại Phiên Kiểm Kho' : 'Chốt Hoàn Thành Phiên',
                desc: isDone
                    ? `Mở lại phiên ${sess.ma_phien} để tiếp tục quét và chỉnh sửa số liệu?`
                    : `Chốt hoàn thành phiên ${sess.ma_phien}? Sau khi chốt, dữ liệu phiên được khóa để lưu đối chiếu.`,
                showInput: false,
                confirmText: isDone ? 'Mở lại phiên' : 'Chốt hoàn thành',
                onConfirm: async () => {
                    const nextStatus = isDone ? 'dang_kiem' : 'hoan_thanh';
                    const nowIso = new Date().toISOString();
                    const completedAt = nextStatus === 'hoan_thanh' ? nowIso : null;

                    if (stocktakeState.useDb) {
                        try {
                            stocktakeState.lastLocalWriteTs = Date.now();
                            const { error } = await sb
                                .from('kiem_kho_phien')
                                .update({ trang_thai: nextStatus, completed_at: completedAt, updated_at: nowIso })
                                .eq('id', sess.id);
                            if (error) throw error;
                        } catch (err) {
                            if (!isStocktakeMissingTableError(err)) {
                                showToast('Lỗi cập nhật trạng thái phiên: ' + (err.message || err), true);
                                return;
                            }
                        }
                    }

                    sess.trang_thai = nextStatus;
                    sess.completed_at = completedAt;
                    sess.updated_at = nowIso;
                    saveStocktakeLocalDbSnapshot();
                    syncStocktakeSessionHeaderUI();
                    renderStocktakeList();
                    updateHomeTilesUI();
                    renderQuickViewsStrip();
                    playSuccessSoundAndVibrate();
                    showToast(nextStatus === 'hoan_thanh' ? `✓ Đã chốt phiên ${sess.ma_phien}` : `✓ Đã mở lại phiên ${sess.ma_phien}`);
                }
            });
        });
    }

    if (scanInput) {
        attachPdaScanReplaceBehavior(scanInput);
        scanInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                const code = scanInput.value.trim();
                clearPdaScanReplace(scanInput);
                if (code) {
                    const ok = handleStocktakeScan(code);
                    if (ok) {
                        scanInput.value = '';
                        clearPdaScanReplace(scanInput);
                        clearWrongScanFeedback(scanInput);
                    } else {
                        applyWrongScanFeedback(scanInput, code, 'continuous');
                    }
                }
                focusStocktakeActiveInput();
            }
        });

        // Tự giữ con trỏ nằm sẵn trên ô quét Kiểm Kho (trừ khi đang gõ tìm vị trí / sửa tay SL / đang mở hộp thoại)
        scanInput.addEventListener('blur', () => {
            setTimeout(() => {
                if (state.currentView !== 'stocktake' || state.settings.scanDeviceMode !== 'scanner' || hasAnyBlockingOverlayOpen()) return;
                const openDd = (ddSessions && !ddSessions.classList.contains('hidden'))
                    || (ddFilterNganh && !ddFilterNganh.classList.contains('hidden'))
                    || (ddFilterLoc && !ddFilterLoc.classList.contains('hidden'));
                if (openDd) return;
                const activeEl = document.activeElement;
                if (activeEl && activeEl !== scanInput && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT')) {
                    return;
                }
                focusStocktakeActiveInput();
            }, 160);
        });
    }
    if (inpFilterLocSearch) {
        attachPdaScanReplaceBehavior(inpFilterLocSearch, { uppercase: true });
    }

    if (scanItemBtn) {
        scanItemBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            closeAllStocktakeDropdowns();
            openCameraScanner('stocktake-scan-item');
        });
    }

    if (stepToggleBtn) {
        stepToggleBtn.addEventListener('click', () => {
            const cur = stocktakeState.stepMode || 'one';
            const next = cur === 'one' ? 'qc' : (cur === 'qc' ? 'minus1' : 'one');
            stocktakeState.stepMode = next;
            syncStepModeUI();
            saveStocktakeMeta();
            const msg = next === 'qc' ? 'Quét cộng theo Quy cách hộp (+QC)' : (next === 'minus1' ? 'Chế độ: Trừ -1 (giữ quét)' : 'Quét cộng +1');
            showToast(msg);
            setTimeout(() => focusStocktakeActiveInput(), 40);
        });
    }

    if (filterToggleBtn) {
        filterToggleBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            closeAllStocktakeDropdowns();
            stocktakeState.isFilterBarOpen = !stocktakeState.isFilterBarOpen;
            renderStocktakeList();
            setTimeout(() => focusStocktakeActiveInput(), 40);
        });
    }

    const clearCurrentTabFilters = () => {
        closeAllStocktakeDropdowns();
        const f = getActiveStocktakeFilter();
        f.nganh = '';
        f.loc = '';
        resetStocktakePages(true);
        saveStocktakeMeta();
        renderStocktakeList();
        setTimeout(() => focusStocktakeActiveInput(), 40);
    };

    if (chipClearBtn) {
        chipClearBtn.addEventListener('click', clearCurrentTabFilters);
    }

    // Chuyển đổi 3 view nhỏ: Đang kiểm | Đã kiểm | Chưa kiểm (giữ nguyên bộ lọc độc lập của từng view + giữ trỏ ở ô quét)
    document.querySelectorAll('.st-tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const nextTab = btn.dataset.stTab;
            closeAllStocktakeDropdowns();
            if (nextTab && nextTab !== stocktakeState.activeTab) {
                stocktakeState.activeTab = nextTab;
                resetStocktakePages(true);
                saveStocktakeMeta();
                renderStocktakeList();
            }
            setTimeout(() => focusStocktakeActiveInput(), 40);
        });
    });

    if (btnFilterNganh) {
        btnFilterNganh.addEventListener('click', (e) => {
            e.stopPropagation();
            const wasOpen = ddFilterNganh && !ddFilterNganh.classList.contains('hidden');
            closeAllStocktakeDropdowns();
            if (!wasOpen) renderNganhFilterDropdown();
        });
    }

    if (btnFilterLoc) {
        btnFilterLoc.addEventListener('click', (e) => {
            e.stopPropagation();
            const wasOpen = ddFilterLoc && !ddFilterLoc.classList.contains('hidden');
            closeAllStocktakeDropdowns();
            if (!wasOpen && ddFilterLoc) {
                if (inpFilterLocSearch) inpFilterLocSearch.value = '';
                renderLocFilterList('');
                ddFilterLoc.classList.remove('hidden');
                if (inpFilterLocSearch) setTimeout(() => inpFilterLocSearch.focus(), 30);
            }
        });
    }

    if (inpFilterLocSearch) {
        inpFilterLocSearch.addEventListener('click', (e) => e.stopPropagation());
        inpFilterLocSearch.addEventListener('input', () => {
            enforceUppercaseInputValue(inpFilterLocSearch);
            renderLocFilterList(inpFilterLocSearch.value);
        });
        inpFilterLocSearch.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && ddFilterLoc) ddFilterLoc.classList.add('hidden');
        });
    }

    if (btnClearFilter) {
        btnClearFilter.addEventListener('click', clearCurrentTabFilters);
    }

    if (deleteSessBtn) {
        deleteSessBtn.addEventListener('click', () => {
            closeAllStocktakeDropdowns();
            const sess = stocktakeState.activeSession;
            if (!sess) return;
            openSapUserActionModal({
                title: 'Xóa Phiên Kiểm Kho',
                desc: `Xóa vĩnh viễn phiên ${sess.ma_phien}? Toàn bộ số liệu kiểm đếm trong phiên này sẽ bị xóa sạch.`,
                showInput: false,
                confirmText: 'Xóa phiên',
                isDanger: true,
                onConfirm: async () => {
                    await deleteActiveStocktakeSession();
                }
            });
        });
    }

    const goStocktakePage = (nextPage) => {
        const t = stocktakeState.activeTab || 'checking';
        stocktakeState.pageByTab[t] = Math.max(1, parseInt(nextPage, 10) || 1);
        renderStocktakeList();
        const listEl = document.getElementById('st-items-list');
        if (listEl) listEl.scrollTop = 0;
        setTimeout(() => focusStocktakeActiveInput(), 40);
    };

    if (pageSelectBtn && pageMenuEl) {
        pageSelectBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const wasOpen = !pageMenuEl.classList.contains('hidden');
            closeAllStocktakeDropdowns();
            if (wasOpen) return;
            const cur = parseInt(pageSelectBtn.dataset.curPage || '1', 10) || 1;
            const total = parseInt(pageSelectBtn.dataset.totalPages || '1', 10) || 1;
            renderAppDropupPageMenu(pageMenuEl, cur, total, (p) => goStocktakePage(p));
        });
    }
    if (pagePrevBtn) {
        pagePrevBtn.addEventListener('click', () => {
            closeAllStocktakeDropdowns();
            const t = stocktakeState.activeTab || 'checking';
            goStocktakePage((Number(stocktakeState.pageByTab[t]) || 1) - 1);
        });
    }
    if (pageNextBtn) {
        pageNextBtn.addEventListener('click', () => {
            closeAllStocktakeDropdowns();
            const t = stocktakeState.activeTab || 'checking';
            goStocktakePage((Number(stocktakeState.pageByTab[t]) || 1) + 1);
        });
    }

    document.addEventListener('click', (e) => {
        if (ddSessions && !ddSessions.classList.contains('hidden') && !ddSessions.contains(e.target) && !sessPickerBtn?.contains(e.target)) {
            ddSessions.classList.add('hidden');
        }
        if (ddFilterNganh && !ddFilterNganh.classList.contains('hidden') && !ddFilterNganh.contains(e.target) && !btnFilterNganh?.contains(e.target)) {
            ddFilterNganh.classList.add('hidden');
        }
        if (ddFilterLoc && !ddFilterLoc.classList.contains('hidden') && !ddFilterLoc.contains(e.target) && !btnFilterLoc?.contains(e.target)) {
            ddFilterLoc.classList.add('hidden');
        }
        if (pageMenuEl && !pageMenuEl.classList.contains('hidden') && !pageMenuEl.contains(e.target) && !pageSelectBtn?.contains(e.target)) {
            pageMenuEl.classList.add('hidden');
        }
    });
}

// Khởi chạy khi load trang (đặt ở cuối file để đảm bảo mọi biến state đã khởi tạo xong kể cả khi defer chạy với readyState='interactive')
function bootWarehouseApp() {
    if (window.__warehouseAppBooted) return;
    window.__warehouseAppBooted = true;
    applyPrinterMargins();
    initUI();
    initSettings();
    initDownloadModal();
    initPullToRefresh();
    setupMobileBackNavigation();
    initSwipeTabs();
    initSwipeableToast();
    initFloatingCameraFab();
    initNetworkSpeedIndicator();
    initAppAutoUpdater();
    navigateToView('home');

    const hideBootLoader = () => {
        const loader = document.getElementById('app-boot-loader');
        if (!loader || loader.dataset._bootHidden === '1') return;
        loader.dataset._bootHidden = '1';
        loader.style.opacity = '0';
        loader.style.pointerEvents = 'none';
        setTimeout(() => loader.classList.add('hidden'), 200);
    };

    const bootStatus = document.getElementById('app-boot-status');
    if (bootStatus) bootStatus.textContent = 'Đang tải dữ liệu tồn kho & đơn hàng...';

    const initialLoadPromise = Promise.allSettled([
        fetchTonKhoData(),
        fetchDonHangData(),
        fetchInTemUsers()
    ]);
    const bootTimeoutPromise = new Promise(resolve => setTimeout(resolve, 6000));
    Promise.race([initialLoadPromise, bootTimeoutPromise]).then(() => {
        updateHomeTilesUI();
        renderQuickViewsStrip();
        hideBootLoader();
    });

    syncWorkspaceViewportHeight();
    setTimeout(syncWorkspaceViewportHeight, 120);
    setTimeout(() => initRealtimeSubscription(), 350);
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootWarehouseApp);
} else {
    bootWarehouseApp();
}
