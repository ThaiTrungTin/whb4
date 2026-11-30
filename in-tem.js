// in-tem.js - Hệ thống quản lý & in tem chuyên dụng cho di động (Android / Web)
const { createClient } = supabase;
const SUPABASE_URL = "https://uefydnefprcannlviimp.supabase.co";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVlZnlkbmVmcHJjYW5ubHZpaW1wIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjEwNTcwMDUsImV4cCI6MjA3NjYzMzAwNX0.X274J_1_crUknJEOT1WWUD1h0HM9WdYScDW2eWWsiLk";
export const sb = createClient(SUPABASE_URL, SUPABASE_KEY);

// Phiên bản mô-đun in ấn (Cập nhật mỗi khi có sửa đổi để hiển thị trong popup cài đặt)
export const PRINT_MODULE_VERSION = 'v2026.11.30.26 (22:15 - Thu Gọn Header, Xem Trước Phiếu VC & Chọn In Tồn Kho)';

function loadStoredNumber(key, defaultVal) {
    const val = localStorage.getItem(key);
    if (val === null || val === undefined || val === '' || val === 'null' || val === 'undefined') return defaultVal;
    const num = parseFloat(val);
    return isNaN(num) ? defaultVal : num;
}

// State quản lý
const state = {
    activeTab: 'ton-kho', // 'ton-kho' | 'don-hang'
    tonKhoList: [],
    donHangList: [],
    orderCounts: {}, // ma_kho -> { total: 0, printed: 0 }
    filteredTonKho: [],
    filteredDonHang: [],
    pageSize: 50, // 50 thẻ mỗi trang theo yêu cầu của người dùng
    tonKhoPage: 1,
    donHangPage: 1,
    orderStatusFilter: 'all', // 'all' | 'unprinted' | 'printed'
    selectedOrderIds: new Set(),
    isSelectionModeDh: false,
    selectedTonKhoIds: new Set(),
    isSelectionModeTk: false,
    currentShippingDh: null,
    selectedItem: null,
    selectedDh: null,
    isRelabel: false,
    printQty: 1,
    settings: {
        name: localStorage.getItem('printer_name') || '',
        connected: localStorage.getItem('printer_connected') === 'true',
        ip: (localStorage.getItem('printer_ip') === '192.168.1.200' ? '192.168.1.211' : (localStorage.getItem('printer_ip') || '192.168.1.211')),
        port: parseInt(localStorage.getItem('printer_port') || '9100', 10),
        showPreview: localStorage.getItem('printer_show_preview') !== 'false',
        // Tem Sản Phẩm (Mặc định 50x50 mm)
        width: parseInt(localStorage.getItem('label_width') || '50', 10),
        height: parseInt(localStorage.getItem('label_height') || '50', 10),
        mode: localStorage.getItem('print_mode') || 'direct',
        marginTop: loadStoredNumber('printer_margin_top', 0),
        marginBottom: loadStoredNumber('printer_margin_bottom', 0),
        marginLeft: loadStoredNumber('printer_margin_left', 0),
        marginRight: loadStoredNumber('printer_margin_right', 0),
        // Phiếu Vận Chuyển (Riêng biệt)
        vcWidth: parseInt(localStorage.getItem('vc_label_width') || '74', 10),
        vcHeight: parseInt(localStorage.getItem('vc_label_height') || '104', 10),
        vcMarginTop: loadStoredNumber('vc_margin_top', 0),
        vcMarginBottom: loadStoredNumber('vc_margin_bottom', 0),
        vcMarginLeft: loadStoredNumber('vc_margin_left', 0),
        vcMarginRight: loadStoredNumber('vc_margin_right', 0)
    }
};

// Căn lề in tem & phiếu vận chuyển động qua CSS variables
function applyPrinterMargins() {
    const s = state.settings;
    const top = Number(s.marginTop) || 0;
    const bottom = Number(s.marginBottom) || 0;
    const left = Number(s.marginLeft) || 0;
    const right = Number(s.marginRight) || 0;
    const topNext = top + 3; // Bù trừ lề cho các tem kế tiếp trên cuộn giấy

    // Kích thước & Căn lề Tem vật tư
    document.documentElement.style.setProperty('--label-width', `${s.width || 50}mm`);
    document.documentElement.style.setProperty('--label-height', `${s.height || 50}mm`);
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
    const apkDownloadUrl = 'https://github.com/ThaiTrungTin/whb4/releases/download/v1.0/In-Tem.apk';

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

// Khởi chạy khi load trang
document.addEventListener('DOMContentLoaded', () => {
    applyPrinterMargins();
    initUI();
    initSettings();
    initDownloadModal();
    initPullToRefresh();
    setupMobileBackNavigation();
    initSwipeTabs();
    fetchTonKhoData();
    fetchDonHangData();
    initRealtimeSubscription();
});

// Tự động kết nối lại Realtime khi mạng online hoặc người dùng mở lại app
window.addEventListener('online', () => {
    console.log("Mạng đã online trở lại. Tự động kết nối Realtime...");
    initRealtimeSubscription();
    fetchDonHangData();
    fetchTonKhoData();
});

document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
        fetchDonHangData();
        fetchTonKhoData();
        if (state.selectedDh) {
            const detailView = document.getElementById('view-order-detail');
            if (detailView && !detailView.classList.contains('hidden')) {
                renderOrderDetailView(state.selectedDh.ma_kho);
            }
        }
    }
});

// =========================================================================
// HỆ THỐNG SUPABASE REALTIME ĐỒNG BỘ DỮ LIỆU TỨC THÌ (REALTIME SYNC)
// =========================================================================
let realtimeChannel = null;

function initRealtimeSubscription() {
    if (realtimeChannel) {
        try {
            sb.removeChannel(realtimeChannel);
        } catch (e) {
            console.warn("Lỗi gỡ Realtime channel cũ:", e);
        }
        realtimeChannel = null;
    }

    let debounceDhTimer = null;
    let debounceCtTimer = null;
    let debounceTkTimer = null;

    realtimeChannel = sb.channel('in-tem-realtime-sync')
        // 1. Theo dõi Đơn Hàng (thêm mới, sửa ghi chú, đổi mã NX, cập nhật mục đích...)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'don_hang' }, (payload) => {
            console.log("⚡ Realtime [don_hang]:", payload.eventType);
            clearTimeout(debounceDhTimer);
            debounceDhTimer = setTimeout(() => {
                fetchDonHangData();
                const detailView = document.getElementById('view-order-detail');
                if (detailView && !detailView.classList.contains('hidden') && state.selectedDh) {
                    if (!payload.new || !payload.new.ma_kho || payload.new.ma_kho === state.selectedDh.ma_kho) {
                        renderOrderDetailView(state.selectedDh.ma_kho);
                    }
                }
            }, 200);
        })
        // 2. Theo dõi Chi Tiết Đơn Hàng (đã in tem, thay đổi số lượng, thêm bớt vật tư...)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'chi_tiet' }, (payload) => {
            console.log("⚡ Realtime [chi_tiet]:", payload.eventType);
            clearTimeout(debounceCtTimer);
            debounceCtTimer = setTimeout(() => {
                loadOrderCounts();
                const detailView = document.getElementById('view-order-detail');
                if (detailView && !detailView.classList.contains('hidden') && state.selectedDh) {
                    if (!payload.new || !payload.new.ma_kho || payload.new.ma_kho === state.selectedDh.ma_kho) {
                        renderOrderDetailView(state.selectedDh.ma_kho);
                    }
                }
            }, 200);
        })
        // 3. Theo dõi Tồn Kho (thay đổi khay, tồn cuối, lô date...)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'ton_kho_update' }, (payload) => {
            console.log("⚡ Realtime [ton_kho_update]:", payload.eventType);
            clearTimeout(debounceTkTimer);
            debounceTkTimer = setTimeout(() => {
                fetchTonKhoData();
            }, 300);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'ton_kho' }, (payload) => {
            console.log("⚡ Realtime [ton_kho]:", payload.eventType);
            clearTimeout(debounceTkTimer);
            debounceTkTimer = setTimeout(() => {
                fetchTonKhoData();
            }, 300);
        })
        .subscribe((status, err) => {
            const rtBadge = document.getElementById('realtime-status-badge');
            if (status === 'SUBSCRIBED') {
                console.log('✓ Đã kết nối Supabase Realtime cho app In Tem thành công.');
                if (rtBadge) {
                    rtBadge.classList.remove('hidden');
                    rtBadge.className = "inline-flex items-center gap-1 text-[10px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 font-semibold shadow-2xs";
                    rtBadge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span><span>Live</span>`;
                }
            } else if (status === 'CHANNEL_ERROR') {
                console.warn('Realtime channel error:', err);
                if (rtBadge) {
                    rtBadge.className = "inline-flex items-center gap-1 text-[10px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200 font-semibold";
                    rtBadge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span><span>Kết nối lại</span>`;
                }
            } else if (status === 'TIMED_OUT') {
                console.warn('Realtime timeout, đang tự động kết nối lại...');
                setTimeout(initRealtimeSubscription, 3000);
            }
        });
}

// Toast thông báo đơn giản
function showToast(msg, isError = false) {
    const toast = document.getElementById('toast');
    const msgEl = document.getElementById('toast-msg');
    if (!toast || !msgEl) return;
    msgEl.textContent = msg;
    toast.className = `fixed bottom-4 left-4 right-4 z-50 text-xs font-semibold px-4 py-3 rounded-xl shadow-xl transition-all transform pointer-events-none flex items-center justify-between ${isError ? 'bg-red-600 text-white' : 'bg-slate-900 text-white'} translate-y-0 opacity-100`;
    setTimeout(() => {
        toast.className = toast.className.replace('translate-y-0 opacity-100', 'translate-y-20 opacity-0');
    }, 2500);
}

// Khởi tạo các sự kiện UI
function initUI() {
    // Tabs
    const tabTk = document.getElementById('tab-ton-kho');
    const tabDh = document.getElementById('tab-don-hang');
    const containerTk = document.getElementById('container-ton-kho');
    const containerDh = document.getElementById('container-don-hang');
    const filterStatusEl = document.getElementById('filter-order-status');

    window.switchToTonKhoTab = function() {
        if (state.activeTab === 'ton-kho') return;
        state.activeTab = 'ton-kho';
        tabTk.className = "flex-1 py-2.5 text-center border-b-2 border-blue-600 text-blue-600 bg-white transition-all flex items-center justify-center gap-1.5 font-bold";
        tabDh.className = "flex-1 py-2.5 text-center border-b-2 border-transparent text-slate-500 hover:text-slate-700 transition-all flex items-center justify-center gap-1.5 font-semibold";
        containerTk.classList.remove('hidden');
        containerDh.classList.add('hidden');
        const detailView = document.getElementById('view-order-detail');
        if (detailView) detailView.classList.add('hidden');
        if (filterStatusEl) filterStatusEl.classList.add('hidden');
        const selectModeBtn = document.getElementById('btn-toggle-select-mode');
        if (selectModeBtn) selectModeBtn.classList.remove('hidden');
        const orderBar = document.getElementById('order-selection-bar');
        if (orderBar) orderBar.classList.add('hidden');
        updateTonKhoSelectionUI();
        filterData();
    };

    window.switchToDonHangTab = function() {
        if (state.activeTab === 'don-hang') return;
        state.activeTab = 'don-hang';
        tabDh.className = "flex-1 py-2.5 text-center border-b-2 border-blue-600 text-blue-600 bg-white transition-all flex items-center justify-center gap-1.5 font-bold";
        tabTk.className = "flex-1 py-2.5 text-center border-b-2 border-transparent text-slate-500 hover:text-slate-700 transition-all flex items-center justify-center gap-1.5 font-semibold";
        containerDh.classList.remove('hidden');
        containerTk.classList.add('hidden');
        const detailView = document.getElementById('view-order-detail');
        if (detailView) detailView.classList.add('hidden');
        if (filterStatusEl) filterStatusEl.classList.remove('hidden');
        const selectModeBtn = document.getElementById('btn-toggle-select-mode');
        if (selectModeBtn) selectModeBtn.classList.remove('hidden');
        const tkBar = document.getElementById('tonkho-selection-bar');
        if (tkBar) tkBar.classList.add('hidden');
        updateOrderSelectionBar();
        filterData();
    };

    tabTk.addEventListener('click', window.switchToTonKhoTab);
    tabDh.addEventListener('click', window.switchToDonHangTab);

    // Search bar
    const searchInput = document.getElementById('input-search');
    const clearBtn = document.getElementById('btn-clear-search');
    searchInput.addEventListener('input', (e) => {
        const val = e.target.value.trim();
        clearBtn.classList.toggle('hidden', !val);
        state.tonKhoPage = 1;
        state.donHangPage = 1;
        filterData();
    });
    clearBtn.addEventListener('click', () => {
        searchInput.value = '';
        clearBtn.classList.add('hidden');
        state.tonKhoPage = 1;
        state.donHangPage = 1;
        filterData();
    });

    // Khởi tạo phân trang, bộ lọc nhanh, chọn nhiều & xem trước phiếu VC
    initPagination();
    initOrderStatusFilter();
    initOrderSelectionEvents();
    initTonKhoSelectionEvents();
    initMsgExportModalEvents();
    initShippingPreviewModalEvents();

    // Modal in tem & Số lượng
    const modal = document.getElementById('modal-print-bottom-sheet');
    const closeBtn = document.getElementById('btn-close-print-modal');
    const cancelBtn = document.getElementById('btn-cancel-print');
    const qtyInput = document.getElementById('input-print-qty');
    const minusBtn = document.getElementById('btn-qty-minus');
    const plusBtn = document.getElementById('btn-qty-plus');
    const sampleChk = document.getElementById('chk-is-sample');
    const execPrintBtn = document.getElementById('btn-execute-print');

    const closeModal = () => modal.classList.add('hidden');
    closeBtn.addEventListener('click', closeModal);
    cancelBtn.addEventListener('click', closeModal);

    minusBtn.addEventListener('click', () => {
        let val = parseInt(qtyInput.value, 10) || 1;
        if (val > 1) qtyInput.value = val - 1;
        state.printQty = parseInt(qtyInput.value, 10);
        updateLivePreview();
    });

    plusBtn.addEventListener('click', () => {
        let val = parseInt(qtyInput.value, 10) || 1;
        qtyInput.value = val + 1;
        state.printQty = parseInt(qtyInput.value, 10);
        updateLivePreview();
    });

    qtyInput.addEventListener('input', () => {
        let val = parseInt(qtyInput.value, 10) || 1;
        if (val < 1) val = 1;
        state.printQty = val;
        updateLivePreview();
    });

    document.querySelectorAll('.btn-quick-qty').forEach(btn => {
        btn.addEventListener('click', () => {
            const val = btn.dataset.val;
            if (val === 'all') {
                const max = state.selectedItem?.ton_cuoi || 1;
                qtyInput.value = Math.max(1, max);
            } else {
                qtyInput.value = parseInt(val, 10) || 1;
            }
            state.printQty = parseInt(qtyInput.value, 10);
            updateLivePreview();
        });
    });

    sampleChk.addEventListener('change', (e) => {
        state.isRelabel = e.target.checked;
        updateLivePreview();
    });

    execPrintBtn.addEventListener('click', () => {
        doPrintItem();
    });
}

// Khởi tạo cài đặt máy in
function initSettings() {
    const modal = document.getElementById('modal-printer-settings');
    const openBtn = document.getElementById('btn-open-printer-settings');
    const closeBtn = document.getElementById('btn-close-settings');
    const saveBtn = document.getElementById('btn-save-settings');
    const testPrintBtn = document.getElementById('btn-test-print');
    const checkConnBtn = document.getElementById('btn-check-connection');

    const ipInput = document.getElementById('setting-printer-ip');
    const portInput = document.getElementById('setting-printer-port');
    const togglePreview = document.getElementById('toggle-show-preview');

    // 2 Tab chuyển đổi Tem Vật Tư & Phiếu Vận Chuyển
    const tabTemBtn = document.getElementById('tab-btn-setting-tem');
    const tabVcBtn = document.getElementById('tab-btn-setting-vc');
    const secTem = document.getElementById('section-setting-tem');
    const secVc = document.getElementById('section-setting-vc');

    // Cài đặt Tem Vật Tư
    const widthInput = document.getElementById('setting-label-width');
    const heightInput = document.getElementById('setting-label-height');
    const modeSelect = document.getElementById('setting-print-mode');
    const marginTopInput = document.getElementById('setting-margin-top');
    const marginBottomInput = document.getElementById('setting-margin-bottom');
    const marginLeftInput = document.getElementById('setting-margin-left');
    const marginRightInput = document.getElementById('setting-margin-right');

    // Cài đặt Phiếu Vận Chuyển riêng biệt
    const vcWidthInput = document.getElementById('setting-vc-width');
    const vcHeightInput = document.getElementById('setting-vc-height');
    const vcMarginTopInput = document.getElementById('setting-vc-margin-top');
    const vcMarginBottomInput = document.getElementById('setting-vc-margin-bottom');
    const vcMarginLeftInput = document.getElementById('setting-vc-margin-left');
    const vcMarginRightInput = document.getElementById('setting-vc-margin-right');

    function saveAllSettingsFromUI(silent = true) {
        if (ipInput) state.settings.ip = ipInput.value.trim();
        if (portInput) state.settings.port = parseInt(portInput.value, 10) || 9100;
        if (togglePreview) state.settings.showPreview = togglePreview.checked;

        // Lưu Cài đặt Tem
        if (widthInput) state.settings.width = parseInt(widthInput.value, 10) || 50;
        if (heightInput) state.settings.height = parseInt(heightInput.value, 10) || 50;
        if (modeSelect) state.settings.mode = modeSelect.value;
        if (marginTopInput) state.settings.marginTop = parseFloat(marginTopInput.value) || 0;
        if (marginBottomInput) state.settings.marginBottom = parseFloat(marginBottomInput.value) || 0;
        if (marginLeftInput) state.settings.marginLeft = parseFloat(marginLeftInput.value) || 0;
        if (marginRightInput) state.settings.marginRight = parseFloat(marginRightInput.value) || 0;

        // Lưu Cài đặt Phiếu VC
        if (vcWidthInput) state.settings.vcWidth = parseInt(vcWidthInput.value, 10) || 74;
        if (vcHeightInput) state.settings.vcHeight = parseInt(vcHeightInput.value, 10) || 104;
        if (vcMarginTopInput) state.settings.vcMarginTop = parseFloat(vcMarginTopInput.value) || 0;
        if (vcMarginBottomInput) state.settings.vcMarginBottom = parseFloat(vcMarginBottomInput.value) || 0;
        if (vcMarginLeftInput) state.settings.vcMarginLeft = parseFloat(vcMarginLeftInput.value) || 0;
        if (vcMarginRightInput) state.settings.vcMarginRight = parseFloat(vcMarginRightInput.value) || 0;

        localStorage.setItem('printer_ip', state.settings.ip || '');
        localStorage.setItem('printer_port', state.settings.port || 9100);
        localStorage.setItem('printer_show_preview', state.settings.showPreview ? 'true' : 'false');

        // Tem
        localStorage.setItem('label_width', state.settings.width || 50);
        localStorage.setItem('label_height', state.settings.height || 50);
        localStorage.setItem('print_mode', state.settings.mode || 'direct');
        localStorage.setItem('printer_margin_top', state.settings.marginTop ?? 0);
        localStorage.setItem('printer_margin_bottom', state.settings.marginBottom ?? 0);
        localStorage.setItem('printer_margin_left', state.settings.marginLeft ?? 0);
        localStorage.setItem('printer_margin_right', state.settings.marginRight ?? 0);

        // Phiếu VC
        localStorage.setItem('vc_label_width', state.settings.vcWidth || 74);
        localStorage.setItem('vc_label_height', state.settings.vcHeight || 104);
        localStorage.setItem('vc_margin_top', state.settings.vcMarginTop ?? 0);
        localStorage.setItem('vc_margin_bottom', state.settings.vcMarginBottom ?? 0);
        localStorage.setItem('vc_margin_left', state.settings.vcMarginLeft ?? 0);
        localStorage.setItem('vc_margin_right', state.settings.vcMarginRight ?? 0);

        applyPrinterMargins();
        updateHeaderStatus();
        if (!silent) {
            showToast("Đã lưu cài đặt máy in và căn lề thành công!");
        }
    }

    // Tự động lưu tức thì vào máy ngay khi người dùng gõ / chỉnh bất kỳ ô nào
    [ipInput, portInput, togglePreview, widthInput, heightInput, modeSelect, marginTopInput, marginBottomInput, marginLeftInput, marginRightInput, vcWidthInput, vcHeightInput, vcMarginTopInput, vcMarginBottomInput, vcMarginLeftInput, vcMarginRightInput].forEach(el => {
        if (el) {
            el.addEventListener('input', () => saveAllSettingsFromUI(true));
            el.addEventListener('change', () => saveAllSettingsFromUI(true));
        }
    });

    // Chuyển đổi qua lại giữa tab Tem và Phiếu VC
    if (tabTemBtn && tabVcBtn && secTem && secVc) {
        tabTemBtn.addEventListener('click', () => {
            secTem.classList.remove('hidden');
            secVc.classList.add('hidden');
            tabTemBtn.className = "flex-1 py-1.5 text-xs font-bold rounded-lg bg-white text-blue-700 shadow-xs transition-all";
            tabVcBtn.className = "flex-1 py-1.5 text-xs font-bold rounded-lg text-slate-600 hover:text-slate-900 transition-all";
        });
        tabVcBtn.addEventListener('click', () => {
            secVc.classList.remove('hidden');
            secTem.classList.add('hidden');
            tabVcBtn.className = "flex-1 py-1.5 text-xs font-bold rounded-lg bg-white text-blue-700 shadow-xs transition-all";
            tabTemBtn.className = "flex-1 py-1.5 text-xs font-bold rounded-lg text-slate-600 hover:text-slate-900 transition-all";
        });
    }


    // Nút tự động đo và hiệu chuẩn khe tem (GAPDETECT)
    const calibrateBtn = document.getElementById('btn-calibrate-printer');
    if (calibrateBtn) {
        calibrateBtn.addEventListener('click', async () => {
            const ip = (ipInput ? ipInput.value.trim() : '') || state.settings.ip;
            const port = parseInt((portInput ? portInput.value.trim() : '') || state.settings.port || '9100', 10);
            if (!ip) {
                showToast("Vui lòng nhập địa chỉ IP máy in trước!", true);
                return;
            }
            showToast("Đang gửi lệnh tự đo khổ tem (GAPDETECT)...");
            const tspl = "GAPDETECT\r\n";
            if (window.AndroidPrinter && window.AndroidPrinter.printRaw) {
                try {
                    window.AndroidPrinter.printRaw(ip, port, tspl);
                    showToast("Máy in đang tự đo khổ tem và nhận diện khe hở!");
                } catch (e) {
                    showToast("Lỗi gửi lệnh đo: " + e.message, true);
                }
            } else if (window.Capacitor?.Plugins?.DirectPrinter) {
                try {
                    await window.Capacitor.Plugins.DirectPrinter.printRaw({ ip, port, data: tspl });
                    showToast("Máy in đang tự đo khổ tem và nhận diện khe hở!");
                } catch (e) {
                    showToast("Lỗi gửi lệnh đo: " + e.message, true);
                }
            } else {
                showToast("Tính năng này chỉ khả dụng khi in trực tiếp qua Socket IP trên App!", true);
            }
        });
    }

    // Hiển thị phiên bản in vào popup cài đặt máy in
    const versionBadge = document.getElementById('printer-version-badge');
    if (versionBadge) versionBadge.textContent = PRINT_MODULE_VERSION.split(' ')[0];
    const versionDetail = document.getElementById('printer-settings-version');
    if (versionDetail) versionDetail.textContent = PRINT_MODULE_VERSION;

    const updateHeaderStatus = () => {
        const connDot = document.getElementById('printer-conn-dot');
        const nameText = document.getElementById('printer-name-display');
        const btn = document.getElementById('btn-open-printer-settings');

        if (state.settings.connected && state.settings.ip) {
            if (connDot) connDot.className = "w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block animate-pulse";
            if (nameText) {
                nameText.textContent = state.settings.ip;
                nameText.className = "font-mono font-bold text-slate-800 text-xs";
            }
            if (btn) btn.className = "p-1.5 rounded-xl border transition-colors bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-800 active:scale-95 shadow-2xs";
        } else {
            if (connDot) connDot.className = "w-2.5 h-2.5 rounded-full bg-slate-400 inline-block";
            if (nameText) {
                nameText.textContent = state.settings.ip || "Chưa kết nối";
                nameText.className = "font-mono font-medium text-slate-500 text-xs";
            }
            if (btn) btn.className = "p-1.5 rounded-xl border transition-colors bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700 active:scale-95 shadow-2xs";
        }
    };

    const setPrintModeUI = (mode) => {
        if (modeSelect) modeSelect.value = mode || 'direct';
    };

    openBtn.addEventListener('click', () => {
        if (ipInput) ipInput.value = state.settings.ip || '';
        if (portInput) portInput.value = state.settings.port || 9100;
        if (togglePreview) togglePreview.checked = state.settings.showPreview !== false;
        // Tem Vật Tư
        if (widthInput) widthInput.value = state.settings.width || 50;
        if (heightInput) heightInput.value = state.settings.height || 50;
        setPrintModeUI(state.settings.mode || 'direct');
        if (marginTopInput) marginTopInput.value = state.settings.marginTop ?? 0;
        if (marginBottomInput) marginBottomInput.value = state.settings.marginBottom ?? 0;
        if (marginLeftInput) marginLeftInput.value = state.settings.marginLeft ?? 0;
        if (marginRightInput) marginRightInput.value = state.settings.marginRight ?? 0;
        // Phiếu Vận Chuyển
        if (vcWidthInput) vcWidthInput.value = state.settings.vcWidth || 74;
        if (vcHeightInput) vcHeightInput.value = state.settings.vcHeight || 104;
        if (vcMarginTopInput) vcMarginTopInput.value = state.settings.vcMarginTop ?? 0;
        if (vcMarginBottomInput) vcMarginBottomInput.value = state.settings.vcMarginBottom ?? 0;
        if (vcMarginLeftInput) vcMarginLeftInput.value = state.settings.vcMarginLeft ?? 0;
        if (vcMarginRightInput) vcMarginRightInput.value = state.settings.vcMarginRight ?? 0;
        modal.classList.remove('hidden');
    });

    closeBtn.addEventListener('click', () => modal.classList.add('hidden'));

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
                <div class="text-[11px] text-slate-500 py-3 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
                    Không tìm thấy máy in nào trên Wi-Fi này.<br>
                    <span class="text-[10px] text-slate-400">Đảm bảo máy in đã bật và cắm dây mạng LAN.</span>
                </div>`;
            return;
        }

        printers.forEach(ip => {
            const isSelected = state.settings.ip === ip && state.settings.connected;
            const item = document.createElement('div');
            item.className = `flex items-center justify-between p-2 rounded-xl border transition-all cursor-pointer ${
                isSelected
                    ? 'border-emerald-400 bg-emerald-50/70 text-emerald-900'
                    : 'border-slate-200 bg-white hover:bg-slate-50 active:bg-slate-100 text-slate-800'
            }`;

            item.innerHTML = `
                <div>
                    <div class="text-xs font-bold font-mono">${ip}</div>
                    <div class="text-[10px] ${isSelected ? 'text-emerald-700' : 'text-slate-400'}">Cổng 9100 - Máy in LAN</div>
                </div>
                <div class="text-[11px] font-bold ${isSelected ? 'text-emerald-700' : 'text-blue-600'}">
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

    if (toggleScan) {
        toggleScan.addEventListener('change', async () => {
            if (toggleScan.checked) {
                if (scanContainer) scanContainer.classList.remove('hidden');
                if (scanLoading) scanLoading.classList.remove('hidden');
                if (scanSubtitle) scanSubtitle.textContent = 'Đang tìm kiếm máy in trong mạng Wi-Fi...';
                if (scanList) {
                    scanList.innerHTML = '<div class="text-[11px] text-slate-400 py-3 text-center italic">Đang quét dải mạng Wi-Fi...</div>';
                }

                const port = parseInt(portInput.value, 10) || 9100;
                let found = [];

                if (window.AndroidPrinter && window.AndroidPrinter.scanPrinters) {
                    try {
                        const jsonStr = window.AndroidPrinter.scanPrinters(port);
                        found = JSON.parse(jsonStr || "[]");
                    } catch (e) {
                        console.error("Lỗi scanPrinters:", e);
                    }
                }

                // Kiểm tra trực tiếp IP máy in thực tế (192.168.1.211) & IP đã lưu để không bị bỏ sót
                const candidateIps = ['192.168.1.211'];
                const savedIp = localStorage.getItem('printer_ip');
                if (savedIp && savedIp !== '192.168.1.200' && !candidateIps.includes(savedIp)) {
                    candidateIps.push(savedIp);
                }

                for (const testIp of candidateIps) {
                    if (!found.includes(testIp)) {
                        if (window.AndroidPrinter && window.AndroidPrinter.printRaw) {
                            try {
                                const check = window.AndroidPrinter.printRaw(testIp, port, "\r\n");
                                if (check === "OK") {
                                    found.unshift(testIp);
                                }
                            } catch (e) {}
                        } else {
                            found.unshift(testIp);
                        }
                    }
                }

                if (scanLoading) scanLoading.classList.add('hidden');

                if (found && found.length > 0) {
                    if (scanSubtitle) scanSubtitle.textContent = `Tìm thấy ${found.length} máy in khả dụng`;
                    ipInput.value = found[0];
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
            } else {
                if (scanContainer) scanContainer.classList.add('hidden');
                if (scanSubtitle) scanSubtitle.textContent = 'Gạt để quét máy in trong mạng Wi-Fi';
            }
        });
    }

    if (checkConnBtn) {
        checkConnBtn.addEventListener('click', async () => {
            const ip = ipInput.value.trim();
            const port = parseInt(portInput.value, 10) || 9100;
            if (!ip) {
                showToast("Vui lòng nhập địa chỉ IP máy in để kiểm tra!", true);
                return;
            }

            showToast(`Đang kiểm tra kết nối tới ${ip}:${port}...`);
            if (window.AndroidPrinter && window.AndroidPrinter.printRaw) {
                try {
                    // Gửi lệnh kiểm tra không in ra giấy
                    const res = window.AndroidPrinter.printRaw(ip, port, "\r\n");
                    if (res === "OK") {
                        state.settings.connected = true;
                        localStorage.setItem('printer_connected', 'true');
                        updateHeaderStatus();
                        showToast(`✓ Đã kết nối thành công tới máy in ${ip}:${port}!`);
                    } else {
                        state.settings.connected = false;
                        localStorage.setItem('printer_connected', 'false');
                        updateHeaderStatus();
                        showToast(`Không kết nối được tới máy in (${res}). Kiểm tra Wi-Fi / IP!`, true);
                    }
                } catch (e) {
                    state.settings.connected = false;
                    localStorage.setItem('printer_connected', 'false');
                    updateHeaderStatus();
                    showToast("Lỗi kết nối: " + e.message, true);
                }
            } else {
                showToast("Tính năng quét cổng socket LAN hoạt động trên app APK Android.", false);
            }
        });
    }

    saveBtn.addEventListener('click', () => {
        saveAllSettingsFromUI(false);
        modal.classList.add('hidden');
    });

    testPrintBtn.addEventListener('click', async () => {
        saveAllSettingsFromUI(true);
        const ip = ipInput.value.trim() || state.settings.ip || localStorage.getItem('printer_ip');
        const port = parseInt(portInput.value.trim() || state.settings.port || '9100', 10);
        if (!ip) {
            showToast("Vui lòng nhập địa chỉ IP máy in!", true);
            return;
        }

        const isVcTab = secVc && !secVc.classList.contains('hidden');

        if (isVcTab) {
            // IN THỬ PHIẾU VẬN CHUYỂN
            const testBlock = {
                ma_nx: "DO-2026-TEST-001",
                nganh: "TEST",
                yeu_cau: "Nguyễn Văn Test",
                muc_dich: "In thử kiểm tra phiếu vận chuyển máy in",
                guiText: "Kho WHB4 - Kiểm tra mẫu phiếu vận chuyển",
                slText: "1 Kiện"
            };

            showToast(`Đang gửi lệnh in thử Phiếu Vận Chuyển tới ${ip}:${port}...`);
            const parts = generateShippingTsplParts(testBlock, 1, 1);
            const tspl = assembleTsplPayload(parts);

            if (window.AndroidPrinter && window.AndroidPrinter.printRaw) {
                try {
                    const res = window.AndroidPrinter.printRaw(ip, port, tspl);
                    if (res === "OK") {
                        state.settings.connected = true;
                        localStorage.setItem('printer_connected', 'true');
                        updateHeaderStatus();
                        showToast(`✓ Đã in thử Phiếu Vận Chuyển tới máy in ${ip}:${port}!`);
                        playSuccessSoundAndVibrate();
                    } else {
                        showToast("Lỗi máy in: " + res, true);
                    }
                } catch (err) {
                    showToast("Lỗi in thử: " + err.message, true);
                }
                return;
            }

            if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.DirectPrinter) {
                try {
                    await window.Capacitor.Plugins.DirectPrinter.printRaw({ ip, port, data: tspl });
                    state.settings.connected = true;
                    localStorage.setItem('printer_connected', 'true');
                    updateHeaderStatus();
                    showToast(`✓ Đã in thử Phiếu Vận Chuyển tới máy in ${ip}:${port}!`);
                    playSuccessSoundAndVibrate();
                } catch (err) {
                    showToast("Lỗi in thử: " + err.message, true);
                }
                return;
            }

            // Fallback trình duyệt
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

        // IN THỬ TEM VẬT TƯ (50x50)
        const testItem = {
            ma_vt: "TEST-365B",
            ten_vt: "Vật tư in thử kiểm tra máy in 365B",
            lot: "LOT-TEST",
            date: "31/12/2026",
            tray: "K01",
            ton_cuoi: 10
        };

        showToast(`Đang gửi lệnh in thử Tem Vật Tư tới ${ip}:${port}...`);
        const tspl = generateTsplCommand(testItem, null, true, 1);

        if (window.AndroidPrinter && window.AndroidPrinter.printRaw) {
            try {
                const res = window.AndroidPrinter.printRaw(ip, port, tspl);
                if (res === "OK") {
                    state.settings.connected = true;
                    localStorage.setItem('printer_connected', 'true');
                    updateHeaderStatus();
                    showToast(`✓ Đã in thử Tem Vật Tư tới máy in ${ip}:${port}!`);
                    playSuccessSoundAndVibrate();
                } else {
                    showToast("Lỗi máy in: " + res, true);
                }
            } catch (err) {
                showToast("Lỗi in thử: " + err.message, true);
            }
            return;
        }

        if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.DirectPrinter) {
            try {
                await window.Capacitor.Plugins.DirectPrinter.printRaw({ ip, port, data: tspl });
                state.settings.connected = true;
                localStorage.setItem('printer_connected', 'true');
                updateHeaderStatus();
                showToast(`✓ Đã in thử Tem Vật Tư tới máy in ${ip}:${port}!`);
                playSuccessSoundAndVibrate();
            } catch (err) {
                showToast("Lỗi in thử: " + err.message, true);
            }
            return;
        }

        // Fallback trình duyệt
        const labelArea = document.getElementById('label-area');
        if (labelArea) {
            setPrintPageSize(`${state.settings.width || 50}mm`, `${state.settings.height || 50}mm`);
            applyPrinterMargins();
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
    });

    updateHeaderStatus();
}

// Tải dữ liệu Tồn Kho từ Supabase
async function fetchTonKhoData() {
    try {
        const { data, error } = await sb
            .from('ton_kho_update')
            .select('*')
            .order('ma_vt', { ascending: true })
            .limit(1000);

        if (error) throw error;
        state.tonKhoList = data || [];
        document.getElementById('total-items-badge').textContent = state.tonKhoList.length;
        document.getElementById('loading-state').classList.add('hidden');
        document.getElementById('container-ton-kho').classList.remove('hidden');
        filterData();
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
            .limit(500);

        if (error) throw error;
        state.donHangList = data || [];
        const badge = document.getElementById('total-orders-badge');
        if (badge) badge.textContent = state.donHangList.length;
        loadOrderCounts();
        if (state.activeTab === 'don-hang') {
            const detailView = document.getElementById('view-order-detail');
            const isViewingDetail = detailView && !detailView.classList.contains('hidden');
            if (!isViewingDetail) {
                filterData();
            }
        }
    } catch (err) {
        console.warn("Lỗi tải đơn hàng theo thoi_gian, thử tải không sắp xếp:", err);
        try {
            const { data: fallbackData, error: err2 } = await sb.from('don_hang').select('*').limit(500);
            if (err2) throw err2;
            state.donHangList = fallbackData || [];
            const badge = document.getElementById('total-orders-badge');
            if (badge) badge.textContent = state.donHangList.length;
            loadOrderCounts();
            if (state.activeTab === 'don-hang') {
                const detailView = document.getElementById('view-order-detail');
                const isViewingDetail = detailView && !detailView.classList.contains('hidden');
                if (!isViewingDetail) {
                    filterData();
                }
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
            if (state.activeTab === 'don-hang') {
                renderDonHangCards();
            }
        }
    } catch (err) {
        console.warn("Lỗi tải số liệu tem đơn hàng:", err);
    }
}

// Lọc dữ liệu theo từ khóa tìm kiếm
function filterData() {
    const kw = (document.getElementById('input-search').value || '').toLowerCase().trim();
    const emptyState = document.getElementById('empty-state');

    if (state.activeTab === 'ton-kho') {
        state.filteredTonKho = state.tonKhoList.filter(item => {
            if (!kw) return true;
            return (item.ma_vt || '').toLowerCase().includes(kw) ||
                (item.ten_vt || '').toLowerCase().includes(kw) ||
                (item.lot || '').toLowerCase().includes(kw) ||
                (item.tray || '').toLowerCase().includes(kw);
        });
        renderTonKhoCards();
        emptyState.classList.toggle('hidden', state.filteredTonKho.length > 0);
    } else {
        state.filteredDonHang = state.donHangList.filter(item => {
            // Lọc theo trạng thái in nhanh
            if (state.orderStatusFilter === 'unprinted') {
                const c = state.orderCounts && state.orderCounts[item.ma_kho];
                const isFull = c && c.total > 0 && c.printed >= c.total;
                if (isFull) return false;
            } else if (state.orderStatusFilter === 'printed') {
                const c = state.orderCounts && state.orderCounts[item.ma_kho];
                const isFull = c && c.total > 0 && c.printed >= c.total;
                if (!isFull) return false;
            }

            if (!kw) return true;
            return (item.ma_kho || '').toLowerCase().includes(kw) ||
                (item.ma_don || '').toLowerCase().includes(kw) ||
                (item.yeu_cau || '').toLowerCase().includes(kw) ||
                (item.muc_dich || '').toLowerCase().includes(kw) ||
                (item.ma_nx || '').toLowerCase().includes(kw);
        });
        renderDonHangCards();
        emptyState.classList.toggle('hidden', state.filteredDonHang.length > 0);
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

    const selectEl = document.getElementById('pagination-select');
    const totalPagesEl = document.getElementById('pagination-page-total');
    const countDisplayEl = document.getElementById('pagination-count-display');
    const prevBtn = document.getElementById('btn-page-prev');
    const nextBtn = document.getElementById('btn-page-next');

    if (totalPagesEl) totalPagesEl.textContent = totalPages;

    // Hiển thị số lượng hiển thị trên 1 trang trên tổng số (ví dụ: 50/392)
    if (countDisplayEl) {
        const countOnThisPage = currentPageCount > 0 ? currentPageCount : Math.min(state.pageSize, totalItems);
        countDisplayEl.textContent = `${countOnThisPage}/${totalItems}`;
    }

    if (selectEl) {
        if (selectEl.options.length !== totalPages) {
            selectEl.innerHTML = Array.from({ length: totalPages }, (_, i) => i + 1)
                .map(p => `<option value="${p}">${p}</option>`)
                .join('');
        }
        selectEl.value = currentPage;
    }

    if (prevBtn) prevBtn.disabled = (currentPage <= 1);
    if (nextBtn) nextBtn.disabled = (currentPage >= totalPages);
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

    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
            const ctx = new AudioCtx();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();

            osc.type = 'sine';
            osc.frequency.setValueAtTime(880, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.1);

            gain.gain.setValueAtTime(0.3, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.18);

            osc.connect(gain);
            gain.connect(ctx.destination);

            osc.start();
            osc.stop(ctx.currentTime + 0.18);
        }
    } catch (e) {
        console.warn("Beep audio error:", e);
    }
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

        // Không xử lý vuốt đổi tab khi đang ở trong chi tiết đơn hàng
        const detailView = document.getElementById('view-order-detail');
        if (detailView && !detailView.classList.contains('hidden')) return;

        // Không xử lý khi các modal đang hiển thị
        const modals = ['msg-export-modal', 'modal-print-bottom-sheet', 'modal-printer-settings', 'modal-download-app'];
        for (const mId of modals) {
            const m = document.getElementById(mId);
            if (m && !m.classList.contains('hidden')) return;
        }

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
            if (deltaX < 0) {
                // Vuốt từ phải qua trái (Swipe Left) -> Chuyển sang tab Theo Đơn Hàng
                if (state.activeTab === 'ton-kho' && window.switchToDonHangTab) {
                    if (navigator.vibrate) navigator.vibrate(25);
                    window.switchToDonHangTab();
                }
            } else {
                // Vuốt từ trái qua phải (Swipe Right) -> Chuyển sang tab Tồn Kho
                if (state.activeTab === 'don-hang' && window.switchToTonKhoTab) {
                    if (navigator.vibrate) navigator.vibrate(25);
                    window.switchToTonKhoTab();
                }
            }
        }
    }, { passive: true });
}

function initPullToRefresh() {
    const indicator = document.getElementById('pull-refresh-indicator');
    const icon = document.getElementById('pull-refresh-icon');
    const text = document.getElementById('pull-refresh-text');
    if (!indicator) return;

    let startY = 0;
    let currentY = 0;
    let isPulling = false;
    let isRefreshing = false;

    window.addEventListener('touchstart', (e) => {
        if (window.scrollY <= 0 && !isRefreshing) {
            startY = e.touches[0].clientY;
            isPulling = true;
        }
    }, { passive: true });

    window.addEventListener('touchmove', (e) => {
        if (!isPulling || isRefreshing) return;
        currentY = e.touches[0].clientY;
        const diff = currentY - startY;

        if (diff > 15 && window.scrollY <= 0) {
            const pullDistance = Math.min(diff * 0.45, 80);
            indicator.style.transform = `translate(-50%, ${pullDistance}px)`;
            indicator.style.opacity = `${Math.min(pullDistance / 40, 1)}`;
            indicator.classList.remove('hidden');

            if (diff > 75) {
                if (text) text.textContent = "Thả tay để làm mới...";
                if (icon) icon.style.transform = "rotate(180deg)";
            } else {
                if (text) text.textContent = "Kéo xuống để làm mới...";
                if (icon) icon.style.transform = "rotate(0deg)";
            }
        }
    }, { passive: true });

    window.addEventListener('touchend', async () => {
        if (!isPulling || isRefreshing) return;
        isPulling = false;
        const diff = currentY - startY;

        if (diff > 75 && window.scrollY <= 0) {
            isRefreshing = true;
            if (navigator.vibrate) navigator.vibrate(40);
            if (text) text.textContent = "Đang cập nhật...";
            if (icon) icon.classList.add('animate-spin');

            indicator.style.transform = 'translate(-50%, 55px)';

            try {
                const detailView = document.getElementById('view-order-detail');
                const isViewingDetail = detailView && !detailView.classList.contains('hidden') && state.selectedDh;

                if (isViewingDetail && state.selectedDh) {
                    // Đang xem chi tiết đơn: Chỉ tải lại dữ liệu mới nhất của đơn hàng này từ Supabase, giữ nguyên view chi tiết
                    const { data: freshDh } = await sb.from('don_hang').select('*').eq('ma_kho', state.selectedDh.ma_kho).maybeSingle();
                    if (freshDh) {
                        Object.assign(state.selectedDh, freshDh);
                        const match = state.donHangList.find(d => d.ma_kho === state.selectedDh.ma_kho);
                        if (match) Object.assign(match, freshDh);
                    }
                    await openOrderDetailView(state.selectedDh.ma_kho);
                    showToast("✓ Đã làm mới chi tiết đơn hàng!");
                } else {
                    // Đang ở danh sách: Làm mới toàn bộ dữ liệu tồn kho & đơn hàng
                    await Promise.all([fetchTonKhoData(), fetchDonHangData()]);
                    showToast("✓ Đã làm mới dữ liệu mới nhất!");
                }
            } catch (err) {
                console.error("Lỗi làm mới:", err);
            }

            setTimeout(() => {
                indicator.style.transform = 'translate(-50%, -80px)';
                indicator.style.opacity = '0';
                if (icon) {
                    icon.classList.remove('animate-spin');
                    icon.style.transform = "rotate(0deg)";
                }
                isRefreshing = false;
                startY = 0;
                currentY = 0;
            }, 400);
        } else {
            indicator.style.transform = 'translate(-50%, -80px)';
            indicator.style.opacity = '0';
            startY = 0;
            currentY = 0;
        }
    });
}

// Khởi tạo bộ lọc trạng thái đơn hàng (Custom App Droplist)
function initOrderStatusFilter() {
    const btn = document.getElementById('btn-filter-dropdown');
    const menu = document.getElementById('filter-dropdown-menu');
    const chevron = document.getElementById('filter-dropdown-chevron');
    const label = document.getElementById('filter-selected-label');
    const options = document.querySelectorAll('.filter-opt-btn');

    if (!btn || !menu) return;

    const toggleMenu = (open) => {
        const isOpen = open !== undefined ? open : menu.classList.contains('hidden');
        if (isOpen) {
            menu.classList.remove('hidden');
            if (chevron) chevron.style.transform = 'rotate(180deg)';
        } else {
            menu.classList.add('hidden');
            if (chevron) chevron.style.transform = 'rotate(0deg)';
        }
    };

    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleMenu();
    });

    // Đóng khi click ngoài
    document.addEventListener('click', (e) => {
        if (!menu.contains(e.target) && !btn.contains(e.target)) {
            toggleMenu(false);
        }
    });

    options.forEach(opt => {
        opt.addEventListener('click', (e) => {
            e.stopPropagation();
            const status = opt.dataset.status;
            const optLabel = opt.dataset.label;

            state.orderStatusFilter = status;
            state.donHangPage = 1;

            if (label) label.textContent = optLabel;

            options.forEach(o => {
                const isSelected = o.dataset.status === status;
                const checkIcon = o.querySelector('.opt-check');
                if (checkIcon) checkIcon.classList.toggle('hidden', !isSelected);
                o.classList.toggle('text-blue-600', isSelected);
                o.classList.toggle('bg-blue-50/50', isSelected);
            });

            toggleMenu(false);
            filterData();
        });
    });
}

// Khởi tạo các sự kiện phân trang
function initPagination() {
    const prevBtn = document.getElementById('btn-page-prev');
    const nextBtn = document.getElementById('btn-page-next');
    const selectEl = document.getElementById('pagination-select');

    if (prevBtn) {
        prevBtn.addEventListener('click', () => {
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

    if (selectEl) {
        selectEl.addEventListener('change', (e) => {
            const page = parseInt(e.target.value, 10) || 1;
            if (state.activeTab === 'ton-kho') {
                state.tonKhoPage = page;
                renderTonKhoCards();
            } else {
                state.donHangPage = page;
                renderDonHangCards();
            }
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    }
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

    container.innerHTML = pageItems.map((item, idx) => {
        const itemKey = item.id !== undefined && item.id !== null ? String(item.id) : (item.ma_vt + '___' + (item.lot || '') + '___' + (item.tray || ''));
        const isSelected = state.selectedTonKhoIds && state.selectedTonKhoIds.has(itemKey);
        const isOutOfStock = (item.ton_cuoi || 0) <= 0;

        // Chỉ hiển thị ô tick vuông khi chế độ chọn (state.isSelectionModeTk) được bật
        const checkboxHtml = state.isSelectionModeTk ? `
            <div class="card-checkbox-wrap-tk flex items-center justify-center p-1.5 -ml-1 cursor-pointer flex-shrink-0" data-item-key="${itemKey}" title="Chọn vật tư này">
                <input type="checkbox" class="chk-select-tk w-5 h-5 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer pointer-events-none" ${isSelected ? 'checked' : ''}>
            </div>
        ` : '';

        return `
            <div class="card-ton-kho bg-white rounded-2xl p-3 border transition-all flex items-center justify-between gap-3 ${state.isSelectionModeTk ? 'cursor-pointer select-none' : ''} ${isSelected ? 'border-blue-500 ring-2 ring-blue-400 bg-blue-50/50 shadow-md' : 'border-slate-200/90 shadow-sm active:bg-slate-50'}" data-item-key="${itemKey}">
                ${checkboxHtml}
                <div class="flex-1 min-w-0">
                    <div class="flex items-center gap-2 mb-0.5">
                        <span class="font-black text-base text-slate-900 tracking-tight">${item.ma_vt || 'Chưa có mã'}</span>
                        ${item.tray ? `<span class="bg-blue-50 text-blue-700 text-[10px] font-bold px-1.5 py-0.2 rounded border border-blue-200/60">${item.tray}</span>` : ''}
                    </div>
                    <p class="text-xs text-slate-600 line-clamp-1 font-medium mb-1 leading-snug">${item.ten_vt || '—'}</p>
                    <div class="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-semibold text-slate-500">
                        <span>LOT: <strong class="text-slate-800" title="${item.lot || ''}">${formatLotDisplay(item.lot, 5)}</strong></span>
                        <span>HSD: <strong class="text-slate-800">${item.date || '—'}</strong></span>
                        <span class="${isOutOfStock ? 'text-red-600' : 'text-emerald-700'}">Tồn: <strong>${item.ton_cuoi || 0}</strong></span>
                    </div>
                </div>

                <!-- Nút In Tem gọn gàng tối ưu icon -->
                <button class="btn-open-print flex-shrink-0 px-2.5 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-300 active:scale-95 rounded-lg font-bold text-xs shadow-2xs flex items-center gap-1 transition-all" data-page-index="${idx}" title="In Tem">
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"></path></svg>
                    <span>In Tem</span>
                </button>
            </div>
        `;
    }).join('');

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
                    try { navigator.vibrate(60); } catch(ex){}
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
            if (e.target.closest('.btn-open-print') || e.target.closest('.card-checkbox-wrap-tk')) {
                return;
            }
            if (state.isSelectionModeTk) {
                e.preventDefault();
                toggleSelectTonKho(itemKey);
            }
        });

        // 4. Click nút In Tem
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

    container.innerHTML = pageOrders.map((dh) => {
        const isNhap = (dh.ma_kho || '').startsWith('IN.') || dh.loai_don === 'Nhap';
        const formattedDate = (dh.thoi_gian || dh.ngay || dh.created_at) ? new Date(dh.thoi_gian || dh.ngay || dh.created_at).toLocaleDateString('vi-VN') : '';
        const maNxDisplay = dh.ma_nx || dh.ma_don || 'Chưa có mã NX';
        const reqInfo = [dh.yeu_cau, dh.nganh, formattedDate].filter(Boolean).join(' - ');

        const counts = (state.orderCounts && state.orderCounts[dh.ma_kho]) || null;
        const total = counts ? counts.total : 0;
        const printed = counts ? counts.printed : 0;
        const isFull = total > 0 && printed >= total;
        const isSelected = state.selectedOrderIds && state.selectedOrderIds.has(dh.ma_kho);

        let detailBtnHtml = '';
        if (counts && total > 0) {
            if (isFull) {
                detailBtnHtml = `
                    <button class="btn-view-order-detail flex-shrink-0 px-2 py-1 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-300 active:scale-95 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all shadow-2xs" data-makho="${dh.ma_kho}" title="Đã in đủ ${printed}/${total} mã">
                        <span class="w-3.5 h-3.5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[9px] font-black leading-none">✓</span>
                        <span class="text-[11px] font-mono font-bold">${printed}/${total}</span>
                        <span class="text-[11px]">Chi tiết</span>
                    </button>
                `;
            } else {
                detailBtnHtml = `
                    <button class="btn-view-order-detail flex-shrink-0 px-2 py-1 bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-300 active:scale-95 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all" data-makho="${dh.ma_kho}" title="Đã in ${printed}/${total} mã">
                        <span class="px-1 py-0.2 rounded bg-slate-200/80 text-slate-800 font-mono text-[10px] font-bold">${printed}/${total}</span>
                        <span class="text-[11px]">Chi tiết</span>
                    </button>
                `;
            }
        } else {
            detailBtnHtml = `
                <button class="btn-view-order-detail flex-shrink-0 px-2 py-1 bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200 active:scale-95 rounded-lg text-xs font-medium flex items-center gap-1 transition-all" data-makho="${dh.ma_kho}">
                    <span class="text-[11px]">Chi tiết</span>
                </button>
            `;
        }

        return `
            <div class="card-don-hang bg-white rounded-2xl p-3 border transition-all flex items-center justify-between gap-2.5 cursor-pointer select-none active:scale-[0.99] ${isSelected ? 'border-blue-500 ring-2 ring-blue-400 bg-blue-50/50 shadow-md' : 'border-slate-200/90 shadow-sm hover:bg-slate-50'}" data-makho="${dh.ma_kho}">
        const checkboxHtml = state.isSelectionModeDh ? `
            <div class="card-checkbox-wrap flex items-center justify-center p-1.5 -ml-1 cursor-pointer flex-shrink-0" data-makho="${dh.ma_kho}" title="Chọn đơn này">
                <input type="checkbox" class="chk-select-order w-5 h-5 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer pointer-events-none" data-makho="${dh.ma_kho}" ${isSelected ? 'checked' : ''}>
            </div>
        ` : '';

        return `
            <div class="card-don-hang bg-white rounded-2xl p-3 border transition-all flex items-center justify-between gap-2.5 cursor-pointer select-none active:scale-[0.99] ${isSelected ? 'border-blue-500 ring-2 ring-blue-400 bg-blue-50/50 shadow-md' : 'border-slate-200/90 shadow-sm hover:bg-slate-50'}" data-makho="${dh.ma_kho}">
                ${checkboxHtml}

                <div class="flex-1 min-w-0">
                    <!-- Hàng trên cùng: Mã NX & Loại đơn (Ẩn mã kho) -->
                    <div class="flex items-center gap-2 mb-1">
                        <span class="font-black text-sm text-blue-700 font-mono tracking-tight">${maNxDisplay}</span>
                        <span class="text-[10px] px-2 py-0.5 rounded font-bold ${isNhap ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">
                            ${isNhap ? 'Nhập kho' : 'Xuất kho'}
                        </span>
                    </div>

                    <!-- Hàng dưới: Tên người yêu cầu - ngành - ngày -->
                    <p class="text-xs text-slate-800 font-semibold truncate">
                        ${reqInfo || 'Chưa có thông tin'}
                    </p>

                    <!-- Dưới cùng: Mục Đích -->
                    <p class="text-[11px] text-slate-500 truncate mt-0.5" title="${dh.muc_dich || ''}">
                        ${dh.muc_dich ? `<span class="text-slate-400">Mục đích:</span> <span class="text-slate-600 font-medium">${dh.muc_dich}</span>` : '<span class="text-slate-400 italic">Chưa có mục đích</span>'}
                    </p>
                </div>

                <!-- Nút Chi Tiết -->
                ${detailBtnHtml}
            </div>
        `;
    }).join('');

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
                    try { navigator.vibrate(60); } catch(ex){}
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

    if (state.activeTab !== 'don-hang') {
        bar.classList.add('hidden');
        return;
    }

    const count = state.selectedOrderIds ? state.selectedOrderIds.size : 0;
    if (state.isSelectionModeDh || count > 0) {
        state.isSelectionModeDh = true;
        if (selectModeBtn) {
            selectModeBtn.className = "shrink-0 flex items-center gap-1.5 bg-blue-600 text-white active:scale-95 text-xs font-bold py-2.5 px-3 rounded-xl border border-blue-600 transition-all select-none shadow-sm";
        }
        if (selectModeText) selectModeText.textContent = count > 0 ? `Hủy (${count})` : "Hủy";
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
        if (selectModeBtn) {
            selectModeBtn.className = "shrink-0 flex items-center gap-1.5 bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 active:scale-95 text-xs font-bold py-2.5 px-3 rounded-xl border border-slate-200 transition-all select-none";
        }
        if (selectModeText) selectModeText.textContent = "Chọn";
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

    if (state.activeTab !== 'ton-kho') {
        bar.classList.add('hidden');
        return;
    }

    const count = state.selectedTonKhoIds ? state.selectedTonKhoIds.size : 0;
    if (state.isSelectionModeTk || count > 0) {
        state.isSelectionModeTk = true;
        if (selectModeBtn) {
            selectModeBtn.className = "shrink-0 flex items-center gap-1.5 bg-blue-600 text-white active:scale-95 text-xs font-bold py-2.5 px-3 rounded-xl border border-blue-600 transition-all select-none shadow-sm";
        }
        if (selectModeText) selectModeText.textContent = count > 0 ? `Hủy (${count})` : "Hủy";
        if (count > 0) {
            bar.classList.remove('hidden');
            if (pBar) pBar.classList.add('hidden');
            if (countEl) countEl.textContent = count;
            if (batchBtnText) batchBtnText.textContent = `In Tem (${count})`;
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
        if (selectModeBtn) {
            selectModeBtn.className = "shrink-0 flex items-center gap-1.5 bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 active:scale-95 text-xs font-bold py-2.5 px-3 rounded-xl border border-slate-200 transition-all select-none";
        }
        if (selectModeText) selectModeText.textContent = "Chọn";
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
    const isDirectAvailable = !!((window.AndroidPrinter && window.AndroidPrinter.printRaw) || (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.DirectPrinter));

    showToast(`Đang in ${items.length} tem vật tư (Hàng Mẫu)...`);

    // 1. In Socket trực tiếp qua App Android
    if (ip && isDirectAvailable) {
        try {
            let allParts = [];
            items.forEach(item => {
                allParts = allParts.concat(generateTsplParts(item, null, true, 1));
            });
            const allTspl = assembleTsplPayload(allParts);

            if (window.AndroidPrinter && window.AndroidPrinter.printRaw) {
                const res = window.AndroidPrinter.printRaw(ip, port, allTspl);
                if (res === "OK") {
                    state.settings.connected = true;
                    updateHeaderStatus();
                    playSuccessSoundAndVibrate();
                    showToast(`✓ Đã in thành công ${items.length} tem vật tư!`);
                    state.selectedTonKhoIds.clear();
                    state.isSelectionModeTk = false;
                    updateTonKhoSelectionUI();
                    renderTonKhoCards();
                    return;
                } else {
                    showToast("Lỗi máy in: " + res, true);
                }
            } else if (window.Capacitor?.Plugins?.DirectPrinter) {
                await window.Capacitor.Plugins.DirectPrinter.printRaw({ ip, port, data: allTspl });
                state.settings.connected = true;
                updateHeaderStatus();
                playSuccessSoundAndVibrate();
                showToast(`✓ Đã in thành công ${items.length} tem vật tư!`);
                state.selectedTonKhoIds.clear();
                state.isSelectionModeTk = false;
                updateTonKhoSelectionUI();
                renderTonKhoCards();
                return;
            }
        } catch (err) {
            console.error("Lỗi in trực tiếp tem tồn kho:", err);
            showToast("Lỗi in: " + err.message, true);
        }
    }

    // 2. Fallback in Trình duyệt
    const labelArea = document.getElementById('label-area');
    if (!labelArea) return;
    setPrintPageSize(`${state.settings.width || 50}mm`, `${state.settings.height || 50}mm`);
    applyPrinterMargins();
    labelArea.innerHTML = items.map(item => generateLabelHTML(item, null, true)).join('');
    document.body.classList.add('printing-labels');
    setTimeout(() => {
        window.print();
        document.body.classList.remove('printing-labels');
        labelArea.innerHTML = '';
        playSuccessSoundAndVibrate();
        showToast(`Đã mở lệnh in ${items.length} tem vật tư!`);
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
                <div class="bg-blue-50 p-2.5 rounded-xl border border-blue-400 space-y-2 text-xs" onclick="event.stopPropagation()">
                    <div class="flex justify-between items-center mb-1">
                        <span class="font-bold text-blue-700 text-xs">Sửa tem #${index + 1}</span>
                        <div class="flex gap-1">
                            <button type="button" class="text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md font-bold text-xs" onclick="saveExportBlock(${index})">Lưu</button>
                            <button type="button" class="text-slate-500 bg-slate-200 px-2 py-0.5 rounded-md font-bold text-xs" onclick="cancelEditExportBlock(${index})">Hủy</button>
                        </div>
                    </div>
                    <div class="space-y-1.5 text-xs">
                        <div>
                            <span class="text-[10px] font-bold text-slate-500">Mã NX:</span>
                            <input type="text" id="edit-ma-nx-${index}" class="w-full p-1 border rounded bg-white text-xs" value="${block.ma_nx || ''}">
                        </div>
                        <div>
                            <span class="text-[10px] font-bold text-slate-500">Gửi (Địa chỉ / Ghi chú):</span>
                            <textarea id="edit-guiText-${index}" class="w-full p-1 border rounded bg-white h-14 text-xs">${block.guiText || ''}</textarea>
                        </div>
                        <div>
                            <span class="text-[10px] font-bold text-slate-500">Số lượng:</span>
                            <input type="text" id="edit-slText-${index}" class="w-full p-1 border rounded bg-white text-xs" value="${(block.slText || '').replace(/\D/g, '')}" placeholder="Số kiện">
                        </div>
                    </div>
                </div>
            `;
        }

        return `
            <div class="bg-white p-2.5 rounded-xl border shadow-2xs flex gap-2.5 items-start cursor-pointer transition-all ${block.checked ? 'border-blue-300 bg-blue-50/20' : 'opacity-60 grayscale'}" onclick="toggleExportBlock(${index})">
                <input type="checkbox" class="mt-1 w-4 h-4 cursor-pointer accent-blue-600 rounded" ${block.checked ? 'checked' : ''} onclick="event.stopPropagation(); toggleExportBlock(${index})">
                <div class="flex-1 min-w-0">
                    <div class="flex justify-between items-start mb-0.5">
                        <span class="font-black text-xs text-blue-700">
                            ${block.checked ? `(${currentDisplayIndex})` : '(Bỏ)'} ${block.ma_nx}
                        </span>
                        <div class="flex items-center gap-1">
                            <button type="button" class="text-blue-500 hover:text-blue-700 p-1" title="Sửa" onclick="event.stopPropagation(); startEditExportBlock(${index})">
                                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
                            </button>
                            <button type="button" class="text-slate-400 hover:text-red-500 p-1" title="Xóa" onclick="event.stopPropagation(); removeExportBlock(${index})">
                                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                            </button>
                        </div>
                    </div>
                    <div class="text-[11px] text-slate-700 space-y-0.5 select-none leading-snug">
                        <p class="font-medium"><strong>Gửi:</strong> ${block.guiText || '...'}</p>
                        <p class="font-bold text-slate-900"><strong>SL:</strong> ${block.slText || '...'}</p>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    updateExportTextarea();
}

window.startEditExportBlock = function(index) {
    if (window.currentExportBlocks[index]) {
        window.currentExportBlocks[index].isEditing = true;
        renderExportBlocks();
    }
};

window.cancelEditExportBlock = function(index) {
    if (window.currentExportBlocks[index]) {
        window.currentExportBlocks[index].isEditing = false;
        renderExportBlocks();
    }
};

window.saveExportBlock = function(index) {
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

window.removeExportBlock = function(index) {
    window.currentExportBlocks.splice(index, 1);
    renderExportBlocks();
};

window.addExportBlock = function() {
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

window.toggleExportBlock = function(index) {
    if (window.currentExportBlocks[index]) {
        window.currentExportBlocks[index].checked = !window.currentExportBlocks[index].checked;
        renderExportBlocks();

        const allChecked = window.currentExportBlocks.every(b => b.checked);
        const selAllEl = document.getElementById('msg-export-select-all');
        if (selAllEl) selAllEl.checked = allChecked;
    }
};

function updateExportTextarea() {
    const contentArea = document.getElementById('msg-export-content');
    if (!contentArea) return;
    const checkedBlocks = (window.currentExportBlocks || []).filter(b => b.checked);

    let counter = 1;
    const text = checkedBlocks.map(block => {
        let cleanGuiText = (block.guiText || '').trim();
        cleanGuiText = cleanGuiText.replace(/^(Gửi\s*:\s*)+/i, '').trim();

        let lines = [];
        lines.push(`(${counter}) ${block.ma_nx} | WHB4 - ${block.nganh} - ${block.yeu_cau}`);
        // Cột mục đích không liên quan đến xuất tin nhắn, chỉ lấy địa chỉ ghi chú
        lines.push(` ${cleanGuiText}`);
        lines.push(`Số Lượng : ${block.slText.trim()}`);

        let blockText = lines.join('\n') + '\n-------\n\n';
        counter++;
        return blockText;
    }).join('');

    contentArea.value = text.trim();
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
            const isDirectAvailable = !!((window.AndroidPrinter && window.AndroidPrinter.printRaw) || (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.DirectPrinter));

            showToast(`Đang nạp phiếu vận chuyển cho ${checkedBlocks.length} tem...`);

            // 1. IN TRỰC TIẾP QUA TSPL SOCKET
            if (ip && isDirectAvailable) {
                try {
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

                    if (window.AndroidPrinter && window.AndroidPrinter.printRaw) {
                        const res = window.AndroidPrinter.printRaw(ip, port, tsplPayload);
                        if (res === "OK") {
                            playSuccessSoundAndVibrate();
                            showToast(`✓ Đã in phiếu VC cho ${checkedBlocks.length} tem thành công!`);
                            return;
                        }
                    } else if (window.Capacitor?.Plugins?.DirectPrinter) {
                        window.Capacitor.Plugins.DirectPrinter.printRaw({ ip, port, data: tsplPayload });
                        playSuccessSoundAndVibrate();
                        showToast(`✓ Đã in phiếu VC cho ${checkedBlocks.length} tem thành công!`);
                        return;
                    }
                } catch (e) {
                    console.error("Lỗi in trực tiếp modal VC:", e);
                }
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
        copyBtn.addEventListener('click', () => {
            const checkedBlocks = (window.currentExportBlocks || []).filter(b => b.checked);
            if (checkedBlocks.length === 0) {
                showToast('Vui lòng chọn ít nhất một địa chỉ để copy.', true);
                return;
            }

            let counter = 1;
            const copyText = checkedBlocks.map(block => {
                let cleanGuiText = (block.guiText || '').trim();
                cleanGuiText = cleanGuiText.replace(/^(Gửi\s*:\s*)+/i, '').trim();

                let blockText = `(${counter}) ${block.ma_nx} | WHB4 - ${block.nganh} - ${block.yeu_cau}\n`;
                blockText += ` ${cleanGuiText}\n`;
                blockText += `Số Lượng : ${block.slText}\n`;
                blockText += `-------\n\n`;
                counter++;
                return blockText;
            }).join('').trim();

            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(copyText).then(() => {
                    showToast('✓ Đã sao chép tin nhắn!');
                }).catch(() => fallbackCopy(copyText));
            } else {
                fallbackCopy(copyText);
            }
        });
    }
}

function fallbackCopy(text) {
    const tmp = document.createElement('textarea');
    tmp.value = text;
    document.body.appendChild(tmp);
    tmp.select();
    document.execCommand('copy');
    document.body.removeChild(tmp);
    showToast('✓ Đã sao chép tin nhắn!');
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

// Đóng View Chi Tiết Đơn Hàng và quay về danh sách
function closeOrderDetailView(fromHistory = false) {
    const detailView = document.getElementById('view-order-detail');
    const donHangContainer = document.getElementById('container-don-hang');
    const pBar = document.getElementById('pagination-bar');

    if (!detailView || detailView.classList.contains('hidden')) {
        return false;
    }

    detailView.classList.add('hidden');
    if (donHangContainer) donHangContainer.classList.remove('hidden');
    if (pBar) pBar.classList.remove('hidden');
    state.selectedDh = null;

    // Nếu người dùng bấm nút Quay lại trên giao diện và URL vẫn đang có #detail thì lùi history
    if (!fromHistory && window.location.hash === '#detail') {
        window.history.back();
    }
    renderDonHangCards();
    return true;
}

// Hàm toàn cục cho Android Native (BridgeActivity / OnBackPressedDispatcher) gọi trực tiếp
window.handleAndroidBackPressed = function() {
    const modals = [
        'msg-export-modal',
        'modal-print-bottom-sheet',
        'modal-printer-settings',
        'modal-download-app'
    ];
    for (const modalId of modals) {
        const m = document.getElementById(modalId);
        if (m && !m.classList.contains('hidden')) {
            m.classList.add('hidden');
            return true;
        }
    }

    const detailView = document.getElementById('view-order-detail');
    if (detailView && !detailView.classList.contains('hidden')) {
        closeOrderDetailView(false);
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
        } catch (e) {}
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
        // A. Đóng modal nếu có modal đang mở
        const modals = [
            'msg-export-modal',
            'modal-print-bottom-sheet',
            'modal-printer-settings',
            'modal-download-app'
        ];
        for (const modalId of modals) {
            const m = document.getElementById(modalId);
            if (m && !m.classList.contains('hidden')) {
                m.classList.add('hidden');
                return;
            }
        }

        // B. Bất cứ khi nào lùi trang mà view chi tiết đang mở -> Đóng ngay view chi tiết và hiển thị lại danh sách
        const detailView = document.getElementById('view-order-detail');
        if (detailView && !detailView.classList.contains('hidden')) {
            closeOrderDetailView(true);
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

// Mở View Chi Tiết Đơn Hàng (Dạng Phiếu Lấy Hàng chuyên nghiệp)
async function openOrderDetailView(maKho) {
    let dh = state.donHangList.find(d => d.ma_kho === maKho) || null;
    if (!dh) return;

    state.selectedDh = dh;

    // Cập nhật URL hash #detail để nút Back trên chuột và cử chỉ vuốt mép trên điện thoại nhận diện chính xác
    if (window.location.hash !== '#detail') {
        window.history.pushState({ view: 'order-detail', maKho: maKho }, '', '#detail');
    } else {
        window.history.replaceState({ view: 'order-detail', maKho: maKho }, '', '#detail');
    }

    // Ẩn danh sách đơn, hiện view chi tiết
    document.getElementById('container-don-hang').classList.add('hidden');
    document.getElementById('view-order-detail').classList.remove('hidden');
    const pBar = document.getElementById('pagination-bar');
    if (pBar) pBar.classList.add('hidden');

    const isNhap = (dh.ma_kho || '').startsWith('IN.') || dh.loai_don === 'Nhap';

    const renderHeader = (orderData) => {
        const headerCard = document.getElementById('order-detail-header-card');
        if (!headerCard) return;

        const totalKien = calculateTotalKien(orderData.ghi_chu);
        const parsed = parseGhiChuDetails(orderData.ghi_chu);

        headerCard.innerHTML = `
            <div class="flex items-center justify-between pb-1.5 mb-1.5 border-b border-slate-100">
                <div class="flex items-center gap-2 min-w-0">
                    <span class="font-black text-sm text-blue-700 font-mono tracking-tight">${orderData.ma_nx || orderData.ma_don || orderData.ma_kho}</span>
                    <button type="button" id="btn-edit-order-header" class="p-1 text-blue-600 hover:text-blue-800 hover:bg-blue-50 active:scale-90 rounded-md transition-all flex items-center gap-1" title="Chỉnh sửa Mã NX, Số kiện, Ghi chú">
                        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"/></svg>
                        <span class="text-[11px] font-bold">Sửa</span>
                    </button>
                </div>
                <span class="text-[10px] px-2 py-0.5 rounded font-bold ${isNhap ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">
                    ${isNhap ? 'Phiếu Nhập' : 'Phiếu Xuất'}
                </span>
            </div>

            <!-- CHẾ ĐỘ XEM BÌNH THƯỜNG -->
            <div id="order-header-view-mode" class="space-y-1">
                <div class="grid grid-cols-2 gap-1 text-[11px] text-slate-600">
                    <div>Yêu cầu: <strong class="text-slate-900">${orderData.yeu_cau || '—'}</strong></div>
                    <div>Ngành: <strong class="text-slate-900">${orderData.nganh || '—'}</strong></div>
                </div>
                <!-- Mục đích: hiển thị đầy đủ, có thể xuống dòng -->
                <div class="text-[11px] text-slate-600 leading-relaxed">
                    Mục đích: <span class="italic text-slate-800 font-medium whitespace-pre-wrap">${orderData.muc_dich || '—'}</span>
                </div>
                <!-- Ghi chú: hiển thị đầy đủ, kèm số kiện y app chính -->
                <div class="text-[11px] text-slate-600 leading-relaxed pt-1 border-t border-slate-50">
                    <div class="flex items-center gap-2 mb-0.5">
                        <span class="font-medium">Ghi chú:</span>
                        ${totalKien > 0 ? `<span class="bg-blue-100 text-blue-800 text-[10px] px-2 py-0.2 rounded font-black border border-blue-200">Tổng : ${totalKien} Kiện</span>` : ''}
                    </div>
                    <div class="italic text-slate-800 font-medium whitespace-pre-wrap leading-relaxed select-text">
                        ${orderData.ghi_chu ? orderData.ghi_chu : '<span class="text-slate-400 not-italic font-normal">Chưa có ghi chú</span>'}
                    </div>
                </div>
            </div>

            <!-- CHẾ ĐỘ SỬA (Form chỉnh sửa Mã NX, Mục đích, Ghi chú giống app chính) -->
            <div id="order-header-edit-mode" class="hidden space-y-2 mt-2 bg-slate-50 p-2.5 rounded-xl border border-blue-200 text-xs">
                <div>
                    <label class="block text-[10px] uppercase font-bold text-slate-600 mb-0.5">Mã NX <span class="text-rose-500">*</span></label>
                    <input type="text" id="input-edit-ma-nx" class="w-full text-xs font-mono font-bold text-blue-700 p-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white" value="${orderData.ma_nx || ''}" placeholder="Nhập Mã NX...">
                </div>
                <div>
                    <label class="block text-[10px] uppercase font-bold text-slate-600 mb-0.5">Mục đích (Longtext)</label>
                    <textarea id="input-edit-muc-dich" rows="2" class="w-full text-xs text-slate-800 p-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white leading-relaxed resize-y select-text" placeholder="Nhập mục đích...">${orderData.muc_dich || ''}</textarea>
                </div>
                <div>
                    <div class="flex items-center justify-between mb-0.5">
                        <label class="block text-[10px] uppercase font-bold text-slate-600">Ghi chú (Số lượng kiện & Địa chỉ)</label>
                        <button type="button" id="btn-quick-add-kien" class="text-[10px] bg-blue-50 hover:bg-blue-100 text-blue-700 px-2 py-0.5 rounded font-bold border border-blue-200 active:scale-95 transition-all flex items-center gap-0.5" title="Thêm kiện mới">
                            <span>+ Thêm</span>
                        </button>
                    </div>
                    <textarea id="input-edit-ghi-chu" rows="4" class="w-full text-xs text-slate-800 p-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white leading-relaxed resize-y select-text font-mono text-[11px]" placeholder="Số Lượng : 1 Kiện&#10;Gửi : Địa chỉ người nhận...">${orderData.ghi_chu || ''}</textarea>
                </div>
                <div class="flex items-center justify-end gap-2 pt-1">
                    <button type="button" id="btn-cancel-header-edit" class="px-2.5 py-1.5 text-slate-600 hover:bg-slate-200 border border-slate-300 rounded-lg text-xs font-semibold active:scale-95 transition-all">
                        Hủy
                    </button>
                    <button type="button" id="btn-save-header-edit" class="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold active:scale-95 transition-all flex items-center gap-1 shadow-sm">
                        <svg class="w-3.5 h-3.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"/></svg>
                        <span>Lưu lại</span>
                    </button>
                </div>
            </div>
        `;

        // Bắt sự kiện chỉnh sửa Mã NX & Ghi chú
        const editBtn = headerCard.querySelector('#btn-edit-order-header');
        const viewMode = headerCard.querySelector('#order-header-view-mode');
        const editMode = headerCard.querySelector('#order-header-edit-mode');
        const maNxInput = headerCard.querySelector('#input-edit-ma-nx');
        const mucDichInput = headerCard.querySelector('#input-edit-muc-dich');
        const ghiChuInput = headerCard.querySelector('#input-edit-ghi-chu');
        const quickGuiBtn = headerCard.querySelector('#btn-quick-add-gui');
        const quickKienBtn = headerCard.querySelector('#btn-quick-add-kien');
        const cancelBtn = headerCard.querySelector('#btn-cancel-header-edit');
        const saveBtn = headerCard.querySelector('#btn-save-header-edit');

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
                viewMode.classList.add('hidden');
                editMode.classList.remove('hidden');
                editBtn.classList.add('hidden');
                if (maNxInput) maNxInput.focus();
            };
        }

        if (cancelBtn) {
            cancelBtn.onclick = () => {
                viewMode.classList.remove('hidden');
                editMode.classList.add('hidden');
                editBtn.classList.remove('hidden');
            };
        }

        if (saveBtn) {
            saveBtn.onclick = async () => {
                const newMaNx = maNxInput ? maNxInput.value.trim() : (orderData.ma_nx || '');
                const newMucDich = mucDichInput ? mucDichInput.value.trim() : (orderData.muc_dich || '');
                const newGhiChu = ghiChuInput ? ghiChuInput.value.trim() : '';

                saveBtn.disabled = true;
                saveBtn.textContent = 'Đang lưu...';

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

                    showToast("✓ Đã lưu Mã NX, Mục đích & Ghi chú lên hệ thống!");
                    renderHeader(orderData);
                } catch (err) {
                    console.error("Lỗi cập nhật đơn hàng:", err);
                    showToast("Lỗi cập nhật: " + err.message, true);
                    saveBtn.disabled = false;
                    saveBtn.textContent = 'Lưu lại';
                }
            };
        }
    };

    renderHeader(dh);

    // Đồng bộ tức thời ghi chú từ bảng don_hang của app chính
    try {
        const { data: freshDh } = await sb.from('don_hang').select('*').eq('ma_kho', maKho).maybeSingle();
        if (freshDh) {
            Object.assign(dh, freshDh);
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
        state.selectedDetailItemIds = new Set(state.currentOrderItems.map((i, idx) => (i.id !== undefined && i.id !== null ? i.id : `idx-${idx}`)));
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
            } catch (err) {
                console.warn("Lỗi nạp vị trí khay cho đơn:", err);
            }
        })();
    } catch (err) {
        itemsListEl.innerHTML = `<div class="text-center py-4 text-xs text-red-500 font-medium">Lỗi tải dữ liệu: ${err.message}</div>`;
    }
}

// Render các dòng vật tư trong phiếu lấy hàng (Có checkbox chọn để in & toggle trạng thái đã in)
function renderOrderDetailItems(dh, items) {
    const itemsListEl = document.getElementById('order-detail-items-list');
    if (!itemsListEl) return;

    if (!items || items.length === 0) {
        itemsListEl.innerHTML = `<div class="text-center py-6 text-xs text-slate-400 italic">Đơn hàng này không có chi tiết vật tư nào.</div>`;
        const selectAllChk = document.getElementById('chk-order-select-all');
        if (selectAllChk) { selectAllChk.checked = false; selectAllChk.disabled = true; }
        const countBadge = document.getElementById('order-total-labels-count');
        if (countBadge) countBadge.textContent = '0';
        return;
    }

    // Khởi tạo tập hợp id vật tư đã chọn nếu chưa có
    if (!state.selectedDetailItemIds) {
        state.selectedDetailItemIds = new Set(items.map((i, idx) => (i.id !== undefined && i.id !== null ? i.id : `idx-${idx}`)));
    }

    const isXuat = (dh?.ma_kho || '').startsWith('OUT') || dh?.loai_don === 'Xuat';
    const totalCount = items.length;
    const printedCount = items.filter(item => item.is_printed).length;
    const selectedCount = items.filter((item, idx) => {
        const id = item.id !== undefined && item.id !== null ? item.id : `idx-${idx}`;
        return state.selectedDetailItemIds.has(id);
    }).length;

    // Cập nhật các badge số liệu & text nút bấm
    const countBadge = document.getElementById('order-total-labels-count');
    if (countBadge) countBadge.textContent = selectedCount;
    const itemsCountBadge = document.getElementById('order-items-count-badge');
    if (itemsCountBadge) itemsCountBadge.textContent = totalCount;
    const printedProg = document.getElementById('order-printed-progress');
    if (printedProg) printedProg.textContent = `Đã in: ${printedCount}/${totalCount}`;

    const printBtnText = document.getElementById('btn-order-print-text');
    if (printBtnText) {
        printBtnText.textContent = selectedCount === totalCount ? 'In Hết Tem' : (selectedCount > 0 ? 'In Tem Chọn' : 'In Tem');
    }

    // Cập nhật trạng thái checkbox Chọn tất cả
    const selectAllChk = document.getElementById('chk-order-select-all');
    if (selectAllChk) {
        selectAllChk.disabled = false;
        selectAllChk.checked = (selectedCount === totalCount && totalCount > 0);
        selectAllChk.indeterminate = (selectedCount > 0 && selectedCount < totalCount);
        selectAllChk.onchange = (e) => {
            const isChecked = e.target.checked;
            if (isChecked) {
                state.selectedDetailItemIds = new Set(items.map((i, idx) => (i.id !== undefined && i.id !== null ? i.id : `idx-${idx}`)));
            } else {
                state.selectedDetailItemIds.clear();
            }
            renderOrderDetailItems(dh, items);
        };
    }

    // Render từng dòng
    itemsListEl.innerHTML = items.map((item, idx) => {
        const itemId = item.id !== undefined && item.id !== null ? item.id : `idx-${idx}`;
        const isSelected = state.selectedDetailItemIds.has(itemId);
        // Lấy đúng số lượng của vật tư: xuất kho lấy 'xuat', nhập kho lấy 'nhap'
        const sl = isXuat ? (item.xuat !== undefined && item.xuat !== null ? Number(item.xuat) : (item.sl !== undefined ? Number(item.sl) : 0)) : (item.nhap !== undefined && item.nhap !== null ? Number(item.nhap) : (item.sl !== undefined ? Number(item.sl) : 0));
        // Số lượng yêu cầu
        const yc_sl = (item.yc_sl !== undefined && item.yc_sl !== null) ? Number(item.yc_sl) : ((item.y_c !== undefined && item.y_c !== null) ? Number(item.y_c) : sl);
        const isPrinted = !!item.is_printed;
        const isZero = sl <= 0;

        return `
            <div class="p-2.5 flex items-center justify-between gap-2.5 transition-colors ${isSelected ? 'bg-blue-50/30' : ''} ${isPrinted ? 'bg-emerald-50/40' : 'bg-white'} hover:bg-slate-50">
                <!-- Checkbox chọn in tem -->
                <label class="flex items-center cursor-pointer flex-shrink-0 p-0.5" title="${isSelected ? 'Bỏ chọn in' : 'Chọn in tem này'}">
                    <input type="checkbox" class="chk-select-item w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer" data-id="${itemId}" data-index="${idx}" ${isSelected ? 'checked' : ''}>
                </label>

                <!-- Thông tin vật tư -->
                <div class="flex-1 min-w-0">
                    <div class="flex items-center gap-1.5 mb-0.5 flex-wrap">
                        <span class="text-[10px] text-slate-400 font-mono font-bold">${item.stt || (idx + 1)}.</span>
                        <span class="font-black text-xs text-slate-900 tracking-tight">${item.ma_vt || '—'}</span>
                        ${item.tray ? `<span class="bg-blue-50 text-blue-700 text-[9.5px] font-bold px-1.5 py-0.2 rounded border border-blue-200">Khay: ${item.tray}</span>` : ''}
                        <!-- Nút bấm đổi trạng thái Đã In / Chưa In -->
                        <button type="button" class="btn-toggle-printed text-[9px] font-bold px-1.5 py-0.2 rounded transition-all cursor-pointer ${isPrinted ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-800' : 'bg-slate-100 hover:bg-slate-200 text-slate-500'}" data-id="${item.id}" data-index="${idx}" title="Bấm để đổi trạng thái đã in">
                            ${isPrinted ? '✓ Đã in' : 'Chưa in'}
                        </button>
                    </div>
                    <p class="text-[11px] text-slate-600 truncate font-medium">${item.ten_vt || '—'}</p>
                    <div class="flex items-center gap-2.5 text-[10px] font-semibold text-slate-500 mt-0.5">
                        <span>LOT: <strong class="text-slate-800" title="${item.lot || ''}">${formatLotDisplay(item.lot, 5)}</strong></span>
                        <span>HSD: <strong class="text-slate-800">${item.date || '—'}</strong></span>
                        <span>YC: <strong class="text-slate-700">${yc_sl}</strong></span>
                        <span class="${isZero ? 'text-red-600 font-black' : 'text-blue-700 font-bold'}">SL: ${sl}</span>
                    </div>
                </div>

                <!-- Nút in tem nhỏ gọn tối ưu icon cho từng dòng -->
                <button class="btn-print-single-item flex-shrink-0 p-1.5 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg active:scale-90 transition-all shadow-2xs" data-index="${idx}" title="In tem vật tư này">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"></path></svg>
                </button>
            </div>
        `;
    }).join('');

    // Bắt sự kiện chọn từng item để in
    itemsListEl.querySelectorAll('.chk-select-item').forEach(chk => {
        chk.addEventListener('change', (e) => {
            const itemId = chk.dataset.id;
            if (e.target.checked) {
                state.selectedDetailItemIds.add(itemId);
            } else {
                state.selectedDetailItemIds.delete(itemId);
            }
            renderOrderDetailItems(dh, items);
        });
    });

    // Bắt sự kiện bấm nút đổi trạng thái đã in (✓ Đã in / Chưa in)
    itemsListEl.querySelectorAll('.btn-toggle-printed').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const itemId = btn.dataset.id;
            const idx = parseInt(btn.dataset.index, 10);
            const item = items[idx];
            if (!item) return;

            const isChecked = !item.is_printed;
            item.is_printed = isChecked;

            try {
                const now = isChecked ? new Date().toISOString() : null;
                await sb.from('chi_tiet').update({ is_printed: isChecked, print_time: now }).eq('id', itemId);
                if (dh && dh.ma_kho) {
                    if (!state.orderCounts) state.orderCounts = {};
                    state.orderCounts[dh.ma_kho] = {
                        total: items.length,
                        printed: items.filter(i => i.is_printed).length
                    };
                }
                renderOrderDetailItems(dh, items);
                showToast(isChecked ? "Đã đánh dấu đã in!" : "Đã hủy đánh dấu đã in!");
            } catch (err) {
                console.error("Lỗi cập nhật trạng thái in:", err);
                showToast("Lỗi cập nhật trạng thái: " + err.message, true);
            }
        });
    });

    // Bắt sự kiện In tem từng dòng
    itemsListEl.querySelectorAll('.btn-print-single-item').forEach(btn => {
        btn.addEventListener('click', () => {
            const idx = parseInt(btn.dataset.index, 10);
            const item = items[idx];
            if (item) openPrintModal(item, dh);
        });
    });

    // Bắt sự kiện In Các Tem Đã Chọn
    const printAllBtn = document.getElementById('btn-order-print-all-labels');
    if (printAllBtn) {
        printAllBtn.onclick = () => {
            const selectedItems = items.filter((item, idx) => {
                const id = item.id !== undefined && item.id !== null ? item.id : `idx-${idx}`;
                return state.selectedDetailItemIds && state.selectedDetailItemIds.has(id);
            });

            if (selectedItems.length === 0) {
                showToast("Vui lòng chọn ít nhất 1 vật tư để in!", true);
                return;
            }

            doPrintAllOrderItems(selectedItems, dh);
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

                    <!-- Cột Người nhận (chữ to rõ, chừa tối đa 4 dòng, dài quá thì ...) -->
                    <div class="sl-col-receiver">
                        <div style="font-size: 10px; font-weight: bold; text-transform: uppercase; color: #444; margin-bottom: 2px;">Người nhận:</div>
                        <div style="font-size: 13px; font-weight: 700; color: #000; line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; text-overflow: ellipsis; word-break: break-word;">${diaChi}</div>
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
    const row1H = Math.round(130 * scale);
    const row2H = Math.round(145 * scale);
    const row3H = Math.round(155 * scale);
    const rowFooterH = Math.round(65 * scale);
    const row4H = totalInnerH - (row1H + row2H + row3H + rowFooterH);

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
    // 2. KHỐI: Người gửi (1 phần) | Người nhận (2 phần)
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

    // Cột Người gửi (1 phần - chữ to, rõ, bỏ chữ Yêu cầu)
    ctx.fillStyle = '#000000';
    ctx.textAlign = 'left';
    ctx.font = 'bold 11.5px Arial, sans-serif';
    ctx.fillText('Người gửi:', marginSide + 8, currentY + 18);
    ctx.font = '900 15px Arial, sans-serif';
    ctx.fillText('WHB4' + (block.nganh ? ' - ' + block.nganh : ''), marginSide + 8, currentY + 38);
    if (block.yeu_cau) {
        ctx.font = 'bold 13px Arial, sans-serif';
        wrapCanvasText(ctx, block.yeu_cau, marginSide + 8, currentY + 58, colSenderW - 14, 18, 3);
    }

    // Cột Người nhận (2 phần - chữ to rõ, chừa tối đa 4 dòng, dài quá thì ...)
    ctx.font = 'bold 11.5px Arial, sans-serif';
    ctx.fillText('Người nhận:', divX + 10, currentY + 18);
    ctx.font = 'bold 13.5px Arial, sans-serif';
    wrapCanvasText(ctx, block.guiText || '—', divX + 10, currentY + 38, colReceiverW - 18, 19, 4);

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

    ctx.textAlign = 'center';
    ctx.font = 'bold 11.5px Arial, sans-serif';
    ctx.fillText('MÃ XUẤT KHO', midX, currentY + 16);

    const maNx = (block.ma_nx || block.ma_don || block.ma_kho || '').trim();
    let displayMaNx = maNx;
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

    // 4b. Cột QR Code (phải, 1/3 - chứa mã NX)
    const qrSize = Math.max(70, Math.min(colQrW - 16, row4H - 16));
    const qrX = divMdX + Math.round((colQrW - qrSize) / 2);
    const qrY = currentY + Math.round((row4H - qrSize) / 2);
    drawQrCodeOnCanvas(ctx, maNx || 'NX', qrX, qrY, qrSize);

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

    // Nếu tắt xem trước (state.settings.showPreview === false) -> In trực tiếp luôn
    if (state.settings.showPreview === false) {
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
    const isDirectAvailable = !!((window.AndroidPrinter && window.AndroidPrinter.printRaw) || (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.DirectPrinter));

    showToast(`Đang in phiếu vận chuyển đơn ${dh.ma_nx || dh.ma_kho || ''}...`);

    // 1. NẾU CÓ MÁY IN TRỰC TIẾP (APP ANDROID): BẮN LỆNH TSPL SOCKET
    if (ip && isDirectAvailable) {
        try {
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

            if (window.AndroidPrinter && window.AndroidPrinter.printRaw) {
                const res = window.AndroidPrinter.printRaw(ip, port, tsplPayload);
                if (res === "OK") {
                    playSuccessSoundAndVibrate();
                    showToast("✓ Đã in phiếu vận chuyển thành công!");
                    return;
                } else {
                    showToast("Lỗi máy in: " + res, true);
                }
            } else if (window.Capacitor?.Plugins?.DirectPrinter) {
                window.Capacitor.Plugins.DirectPrinter.printRaw({ ip, port, data: tsplPayload });
                playSuccessSoundAndVibrate();
                showToast("✓ Đã in phiếu vận chuyển thành công!");
                return;
            }
        } catch (e) {
            console.error("Lỗi in TSPL Phiếu VC:", e);
        }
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

    if (state.settings.showPreview === false) {
        executeDirectPrintBatchShipping(selectedOrders);
        return;
    }

    openShippingBatchPreviewModal(selectedOrders);
}

function executeDirectPrintBatchShipping(selectedOrders) {
    if (!selectedOrders || selectedOrders.length === 0) return;
    const ip = state.settings.ip || localStorage.getItem('printer_ip');
    const port = state.settings.port || 9100;
    const isDirectAvailable = !!((window.AndroidPrinter && window.AndroidPrinter.printRaw) || (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.DirectPrinter));

    showToast(`Đang in phiếu vận chuyển của ${selectedOrders.length} đơn đã chọn...`);

    // 1. IN TRỰC TIẾP QUA TSPL SOCKET
    if (ip && isDirectAvailable) {
        try {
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

            if (window.AndroidPrinter && window.AndroidPrinter.printRaw) {
                const res = window.AndroidPrinter.printRaw(ip, port, tsplPayload);
                if (res === "OK") {
                    playSuccessSoundAndVibrate();
                    showToast(`✓ Đã in phiếu vận chuyển của ${selectedOrders.length} đơn thành công!`);
                    return;
                }
            } else if (window.Capacitor?.Plugins?.DirectPrinter) {
                window.Capacitor.Plugins.DirectPrinter.printRaw({ ip, port, data: tsplPayload });
                playSuccessSoundAndVibrate();
                showToast(`✓ Đã in phiếu vận chuyển của ${selectedOrders.length} đơn thành công!`);
                return;
            }
        } catch (e) {
            console.error("Lỗi in batch TSPL Phiếu VC:", e);
        }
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
    if (subEl) subEl.textContent = `Khổ ${state.settings.vcWidth || 74}×${state.settings.vcHeight || 104}mm`;

    previewContainer.innerHTML = '<div class="text-xs text-slate-500 py-6 flex items-center justify-center gap-2"><div class="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div> Đang dựng hình ảnh phiếu...</div>';
    modal.classList.remove('hidden');

    setTimeout(() => {
        renderShippingPreview(dh);
    }, 40);
}

function openShippingBatchPreviewModal(selectedOrders) {
    const modal = document.getElementById('modal-shipping-preview');
    const titleEl = document.getElementById('shipping-preview-title');
    const subEl = document.getElementById('shipping-preview-sub');
    const previewContainer = document.getElementById('shipping-live-preview');
    if (!modal || !previewContainer) return;

    if (titleEl) titleEl.textContent = `Xem trước ${selectedOrders.length} Phiếu VC`;
    if (subEl) subEl.textContent = `Khổ ${state.settings.vcWidth || 74}×${state.settings.vcHeight || 104}mm`;

    previewContainer.innerHTML = '<div class="text-xs text-slate-500 py-6 flex items-center justify-center gap-2"><div class="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div> Đang dựng hình ảnh phiếu...</div>';
    modal.classList.remove('hidden');

    setTimeout(() => {
        previewContainer.innerHTML = '';
        selectedOrders.forEach(dh => {
            renderShippingPreviewInto(dh, previewContainer);
        });
    }, 40);
}

function renderShippingPreview(dh) {
    const previewContainer = document.getElementById('shipping-live-preview');
    if (!previewContainer) return;
    previewContainer.innerHTML = '';
    renderShippingPreviewInto(dh, previewContainer);
}

function renderShippingPreviewInto(dh, container) {
    if (!dh || !container) return;
    const rawGhiChu = (dh.ghi_chu || '').trim();
    const addressParts = rawGhiChu.split(/_{5,}/).map(p => p.trim()).filter(p => p.length > 0);
    if (addressParts.length === 0 && rawGhiChu) addressParts.push(rawGhiChu);
    if (addressParts.length === 0) addressParts.push('');

    const vcW = Number(state.settings.vcWidth) || 74;
    const vcH = Number(state.settings.vcHeight) || 104;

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
            const canvas = renderShippingLabelToCanvas(block, i, totalKien, vcW, vcH);
            const img = document.createElement('img');
            img.src = canvas.toDataURL('image/png');
            img.className = 'w-full max-w-[340px] shadow-lg rounded-xl border border-slate-300 bg-white mb-2';
            img.alt = `Phiếu VC kiện ${i}/${totalKien}`;
            container.appendChild(img);
        }
    });
}

function initShippingPreviewModalEvents() {
    const modal = document.getElementById('modal-shipping-preview');
    const closeBtn = document.getElementById('btn-close-shipping-preview');
    const cancelBtn = document.getElementById('btn-cancel-shipping-preview');
    const printBtn = document.getElementById('btn-execute-print-shipping');

    const closeModal = () => {
        if (modal) modal.classList.add('hidden');
    };

    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    if (cancelBtn) cancelBtn.addEventListener('click', closeModal);

    if (printBtn) {
        printBtn.addEventListener('click', () => {
            closeModal();
            if (state.currentShippingDh) {
                if (Array.isArray(state.currentShippingDh)) {
                    executeDirectPrintBatchShipping(state.currentShippingDh);
                } else {
                    executeDirectPrintShipping(state.currentShippingDh);
                }
            }
        });
    }
}
        playSuccessSoundAndVibrate();
        showToast(`Đã gửi lệnh in phiếu vận chuyển của ${selectedOrders.length} đơn!`);
    }, 250);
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
    return `${ma_vt}${lot}${date}`;
}

// Bộ sinh mã HTML Tem SP chuẩn 100% từ Canvas đồ họa (Xem trước Live Preview & in qua trình duyệt đồng nhất 1:1 với in nhiệt)
function generateLabelHTML(item, dh = null, isRelabel = false, customSl = null) {
    if (!item) return '';
    try {
        const canvas = renderLabelToCanvas(item, dh, isRelabel, customSl);
        const dataUrl = canvas.toDataURL('image/png');
        const wMm = (state.settings && state.settings.width) ? state.settings.width : 50;
        const hMm = (state.settings && state.settings.height) ? state.settings.height : 50;
        return `
            <div class="label-item" style="width: ${wMm}mm; height: ${hMm}mm; max-width: 290px; max-height: 290px; aspect-ratio: 1/1; padding: 0; background: #ffffff; display: flex; align-items: center; justify-content: center; border: 1px solid #000; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); margin: 0 auto; box-sizing: border-box;">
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


// Hàm vẽ chữ tự động xuống dòng theo từ ngữ (không bao giờ ngắt đôi từ)
function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 2) {
    if (!text) return;
    const words = text.toString().split(' ');
    let line = '';
    let currentY = y;
    let lineCount = 0;

    for (let n = 0; n < words.length; n++) {
        const testLine = line + (line ? ' ' : '') + words[n];
        const metrics = ctx.measureText(testLine);
        if (metrics.width > maxWidth && n > 0) {
            ctx.fillText(line, x, currentY);
            line = words[n];
            currentY += lineHeight;
            lineCount++;
            if (lineCount >= maxLines - 1) {
                const remaining = words.slice(n).join(' ');
                let truncLine = remaining;
                while (ctx.measureText(truncLine + '...').width > maxWidth && truncLine.length > 0) {
                    truncLine = truncLine.substring(0, truncLine.length - 1);
                }
                ctx.fillText(truncLine + (truncLine.length < remaining.length ? '...' : ''), x, currentY);
                return;
            }
        } else {
            line = testLine;
        }
    }
    if (line) {
        ctx.fillText(line, x, currentY);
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

// Render toàn bộ con tem lên Canvas đồ họa siêu nét chuẩn 100% như Ảnh 2 (đầy đủ dấu tiếng Việt, font chữ thanh lịch)
function renderLabelToCanvas(item, dh = null, isRelabel = false, customSl = null) {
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

    const isXuat = dh ? ((dh.ma_kho || '').startsWith('OUT') || dh.loai_don === 'Xuat') : ((item.ma_kho || '').startsWith('OUT'));
    const sl = customSl !== null ? customSl : (isXuat ? (item.xuat !== undefined && item.xuat !== null ? Number(item.xuat) : (item.sl || 0)) : (item.nhap !== undefined && item.nhap !== null ? Number(item.nhap) : (item.sl || item.ton_cuoi || 1)));
    const yc_sl = (item.yc_sl !== undefined && item.yc_sl !== null) ? Number(item.yc_sl) : ((item.y_c !== undefined && item.y_c !== null) ? Number(item.y_c) : sl);
    const trayVal = (item.tray || item.vi_tri || item.khay || dh?.tray || dh?.vi_tri || '').trim();

    // 1. Logo Johnson & Johnson
    drawLogoOnCanvas(ctx, 8, 8);

    // 2. Góc phải trên: YC, SL và VỊ TRÍ (NGAY DƯỚI SL)
    ctx.fillStyle = '#000000';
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

    // Hiển thị vị trí khay ngay dưới SL kèm biểu tượng ghim
    if (trayVal) {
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

// Tạo mảng lệnh TSPL cho từng con tem (hỗ trợ cả Khổ 50x50 và 74x72, có Logo & Mã VT to đậm)
function generateTsplParts(item, dh = null, isRelabel = false, copies = 1) {
    const isXuat = dh ? ((dh.ma_kho || '').startsWith('OUT') || dh.loai_don === 'Xuat') : ((item.ma_kho || '').startsWith('OUT'));
    const sl = isXuat ? (item.xuat !== undefined && item.xuat !== null ? Number(item.xuat) : (item.sl || 0)) : (item.nhap !== undefined && item.nhap !== null ? Number(item.nhap) : (item.sl || item.ton_cuoi || 1));
    const yc_sl = (item.yc_sl !== undefined && item.yc_sl !== null) ? Number(item.yc_sl) : ((item.y_c !== undefined && item.y_c !== null) ? Number(item.y_c) : sl);
    const ma_vt = (item.ma_vt || '').trim();
    const ten_vt = removeVietnameseTones(item.ten_vt || '');
    const lot = formatLotDisplay(item.lot, 5);
    const date = item.date || '';
    const tray = item.tray || '';
    const yeu_cau = removeVietnameseTones(dh?.yeu_cau || item.yeu_cau || '');
    const muc_dich = removeVietnameseTones(dh?.muc_dich || item.muc_dich || '');

    const labelW = Number(state.settings.width) || 50;
    const labelH = Number(state.settings.height) || 50;
    const is50x50 = (labelW <= 60 || labelH <= 60);

    // Căn lề động cả 4 phía (Trên, Dưới, Trái, Phải) từ Cài Đặt (mm sang dots: 8 dots/mm)
    const leftMm = Number(state.settings.marginLeft) || 0;
    const rightMm = Number(state.settings.marginRight) || 0;
    const topMm = Number(state.settings.marginTop) || 0;
    const bottomMm = Number(state.settings.marginBottom) || 0;

    const marginLeftDots = Math.round(leftMm * 8);
    const marginRightDots = Math.round(rightMm * 8);
    const marginTopDots = Math.round(topMm * 8);
    const marginBottomDots = Math.round(bottomMm * 8);

    const parts = [];
    parts.push(`SIZE ${labelW} mm,${labelH} mm\r\n`);
    parts.push(`GAP 3 mm,0 mm\r\n`);
    parts.push(`DIRECTION 0\r\n`);
    parts.push(`SET TEAR ON\r\n`);
    parts.push(`DENSITY 8\r\n`);
    // Dùng REFERENCE 0,0 và tự tính toạ độ tuyệt đối để Căn lề phải hoạt động 100%
    parts.push(`REFERENCE 0,0\r\n`);
    parts.push(`CLS\r\n`);

    if (is50x50) {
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

// In toàn bộ tem của một đơn hàng cùng lúc (Mỗi gói dán đúng 1 tem)
function doPrintAllOrderItems(items, dh) {
    if (!items || items.length === 0) return;
    const mode = state.settings.mode;

    if (mode === 'direct') {
        printAllViaDirectMode(items, dh);
    } else if (mode === 'rawbt') {
        printAllViaRawBT(items, dh);
    } else {
        printAllViaBrowserSpooler(items, dh);
    }
}

// In tất cả qua Socket Direct trên App
async function printAllViaDirectMode(items, dh) {
    if (window.AndroidPrinter && window.AndroidPrinter.printRaw) {
        try {
            showToast(`Đang in trực tiếp ${items.length} tem tới ${state.settings.ip}:${state.settings.port}...`);
            let allParts = [];
            items.forEach(item => {
                allParts = allParts.concat(generateTsplParts(item, dh, false, 1));
            });
            const allTspl = assembleTsplPayload(allParts);
            const res = window.AndroidPrinter.printRaw(state.settings.ip, state.settings.port || 9100, allTspl);
            if (res === "OK") {
                state.settings.connected = true;
                localStorage.setItem('printer_connected', 'true');
                showToast(`Đã in thành công toàn bộ ${items.length} tem!`);
                playSuccessSoundAndVibrate();
                markAllItemsPrinted(items, dh);
                return;
            } else {
                state.settings.connected = false;
                localStorage.setItem('printer_connected', 'false');
                throw new Error(res);
            }
        } catch (err) {
            state.settings.connected = false;
            localStorage.setItem('printer_connected', 'false');
            console.error("Lỗi socket AndroidPrinter:", err);
            showToast("Lỗi in socket: " + err.message, true);
            return;
        }
    }

    if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.DirectPrinter) {
        try {
            showToast(`Đang in trực tiếp ${items.length} tem tới ${state.settings.ip}:${state.settings.port}...`);
            let allParts = [];
            items.forEach(item => {
                allParts = allParts.concat(generateTsplParts(item, dh, false, 1));
            });
            const allTspl = assembleTsplPayload(allParts);
            await window.Capacitor.Plugins.DirectPrinter.printRaw({
                ip: state.settings.ip,
                port: state.settings.port,
                data: allTspl
            });
            showToast(`Đã in thành công toàn bộ ${items.length} tem!`);
            playSuccessSoundAndVibrate();
            markAllItemsPrinted(items, dh);
        } catch (err) {
            console.error("Lỗi socket:", err);
            showToast("Lỗi in socket: " + err.message, true);
        }
    } else {
        const isAndroid = /Android/i.test(navigator.userAgent);
        if (isAndroid) {
            showToast("Đang gửi in qua RawBT trên Android...");
            printAllViaRawBT(items, dh);
        } else {
            showToast("Chế độ Socket IP hoạt động khi cài APK. Đang mở hộp thoại in...");
            printAllViaBrowserSpooler(items, dh);
        }
    }
}

// In tất cả qua RawBT (1 chạm trên Android)
function printAllViaRawBT(items, dh) {
    const labelArea = document.getElementById('label-area');
    if (!labelArea) return;
    let htmlContent = '';
    items.forEach(item => {
        htmlContent += generateLabelHTML(item, dh, false);
    });
    labelArea.innerHTML = htmlContent;
    labelArea.style.display = 'block';
    html2canvas(labelArea, { scale: 2, useCORS: true }).then(canvas => {
        labelArea.style.display = 'none';
        labelArea.innerHTML = '';
        const base64Image = canvas.toDataURL('image/png').split(',')[1];
        window.location.href = `rawbt:data:image/png;base64,${base64Image}`;
        playSuccessSoundAndVibrate();
        markAllItemsPrinted(items, dh);
        showToast("Đã gửi tất cả tem sang RawBT!");
    }).catch(err => {
        labelArea.style.display = 'none';
        labelArea.innerHTML = '';
        printAllViaBrowserSpooler(items, dh);
    });
}

// In tất cả qua Trình duyệt
function printAllViaBrowserSpooler(items, dh) {
    const labelArea = document.getElementById('label-area');
    if (!labelArea) return;

    showToast(`Đang nạp tem để in toàn bộ đơn ${dh?.ma_kho || ''}...`);

    // Tự động kích hoạt khổ tem vật tư nhỏ (mặc định 50x50 mm)
    setPrintPageSize(`${state.settings.width || 50}mm`, `${state.settings.height || 50}mm`);
    applyPrinterMargins();

    let htmlContent = '';
    items.forEach(item => {
        htmlContent += generateLabelHTML(item, dh, false);
    });

    labelArea.innerHTML = htmlContent;
    document.body.classList.add('printing-labels');
    setTimeout(() => {
        window.print();
        document.body.classList.remove('printing-labels');
        labelArea.innerHTML = '';
        playSuccessSoundAndVibrate();
        showToast(`Đã gửi lệnh in tất cả tem của đơn ${dh?.ma_kho || ''}!`);
        markAllItemsPrinted(items, dh);
    }, 200);
}

// Đánh dấu tất cả vật tư là đã in trên Supabase
function markAllItemsPrinted(items, dh) {
    const itemIds = items.map(i => i.id).filter(Boolean);
    if (itemIds.length > 0) {
        items.forEach(i => i.is_printed = true);
        if (dh && dh.ma_kho && state.currentOrderItems) {
            if (!state.orderCounts) state.orderCounts = {};
            state.orderCounts[dh.ma_kho] = {
                total: state.currentOrderItems.length,
                printed: state.currentOrderItems.filter(i => i.is_printed).length
            };
        }
        sb.from('chi_tiet').update({ is_printed: true, print_time: new Date().toISOString() }).in('id', itemIds).then(() => {
            if (state.currentOrderItems) {
                renderOrderDetailItems(dh, state.currentOrderItems);
            }
        });
    }
}

// Đánh dấu vật tư hiện tại là đã in trên Supabase
function markCurrentItemPrinted() {
    if (state.selectedItem && state.selectedItem.id && state.selectedDh) {
        state.selectedItem.is_printed = true;
        if (state.currentOrderItems && state.selectedDh.ma_kho) {
            if (!state.orderCounts) state.orderCounts = {};
            state.orderCounts[state.selectedDh.ma_kho] = {
                total: state.currentOrderItems.length,
                printed: state.currentOrderItems.filter(i => i.is_printed).length
            };
        }
        sb.from('chi_tiet').update({ is_printed: true, print_time: new Date().toISOString() }).eq('id', state.selectedItem.id).then(() => {
            if (state.currentOrderItems) {
                renderOrderDetailItems(state.selectedDh, state.currentOrderItems);
            }
        });
    }
}

// Mở Bottom Sheet Modal In Tem
function openPrintModal(item, dh = null) {
    state.selectedItem = item;
    state.selectedDh = dh;

    // In tồn kho thì luôn luôn bật hàng mẫu
    const isFromInventory = !dh || state.activeTab === 'ton-kho';
    state.isRelabel = isFromInventory;

    // Tự động kiểm tra và bù vị trí khay nếu item chưa có
    if (!item.tray) {
        const found = (state.tonKhoList || []).find(t => (item.ma_vach && t.ma_vach === item.ma_vach) || (item.ma_vt && t.ma_vt === item.ma_vt && t.tray));
        if (found && found.tray) {
            item.tray = found.tray;
        } else if (item.ma_vach || item.ma_vt) {
            (async () => {
                try {
                    let q = sb.from('ton_kho_update').select('tray');
                    if (item.ma_vach) q = q.eq('ma_vach', item.ma_vach);
                    else q = q.eq('ma_vt', item.ma_vt);
                    const { data: tkData } = await q.not('tray', 'is', null).neq('tray', '').limit(1);
                    if (tkData && tkData.length > 0 && tkData[0].tray) {
                        item.tray = tkData[0].tray;
                        updateLivePreview();
                    }
                } catch (e) {
                    console.warn("Lỗi tra cứu vị trí khay:", e);
                }
            })();
        }
    }

    // Số lượng tem cần in mặc định luôn là 1 (mỗi gói dán đúng 1 tem)
    state.printQty = 1;

    // Nếu người dùng TẮT xem trước -> Ấn cái in luôn không mở popup!
    if (state.settings.showPreview === false) {
        doPrintItem();
        return;
    }

    const isXuat = dh ? ((dh.ma_kho || '').startsWith('OUT') || dh.loai_don === 'Xuat') : ((item.ma_kho || '').startsWith('OUT'));
    const itemSl = isXuat ? (item.xuat !== undefined && item.xuat !== null ? Number(item.xuat) : (item.sl || 0)) : (item.nhap !== undefined && item.nhap !== null ? Number(item.nhap) : (item.sl || item.ton_cuoi || 1));

    document.getElementById('print-modal-title').textContent = `${item.ma_vt || 'Vật tư'}`;
    const wMm = (state.settings && state.settings.width) ? state.settings.width : 50;
    const hMm = (state.settings && state.settings.height) ? state.settings.height : 50;
    document.getElementById('print-modal-sub').textContent = item.ten_vt || `Chuẩn khổ nhiệt ${wMm}x${hMm}mm`;
    document.getElementById('print-modal-max-qty').textContent = `SL trong gói: ${itemSl}`;
    document.getElementById('input-print-qty').value = state.printQty;
    const sampleChk = document.getElementById('chk-is-sample');
    if (sampleChk) sampleChk.checked = state.isRelabel;

    updateLivePreview();
    document.getElementById('modal-print-bottom-sheet').classList.remove('hidden');
}

// Cập nhật Live Preview Tem (Mẫu chuẩn 100% giống print-pkl.html)
function updateLivePreview() {
    const item = state.selectedItem;
    const previewEl = document.getElementById('label-live-preview');
    if (!item || !previewEl) return;

    // Tem thể hiện số lượng sản phẩm nằm trong gói
    previewEl.innerHTML = generateLabelHTML(item, state.selectedDh, state.isRelabel);
}

// Thực hiện lệnh in
async function doPrintItem() {
    const item = state.selectedItem;
    if (!item) return;

    const isDirectAvailable = !!((window.AndroidPrinter && window.AndroidPrinter.printRaw) || (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.DirectPrinter));
    const hasIp = !!(state.settings.ip || localStorage.getItem('printer_ip'));

    // Nếu đã cấu hình IP máy in và app có hỗ trợ Direct Socket -> Luôn ưu tiên in Socket trực tiếp
    if (hasIp && isDirectAvailable) {
        await printViaDirectMode();
        return;
    }

    const mode = state.settings.mode || 'direct';
    if (mode === 'direct' && isDirectAvailable) {
        await printViaDirectMode();
    } else if (mode === 'rawbt') {
        printViaRawBT();
    } else {
        printViaBrowserSpooler();
    }
}

// In trực tiếp qua Socket IP trên App (Không qua trình duyệt)
async function printViaDirectMode() {
    const ip = state.settings.ip || localStorage.getItem('printer_ip');
    const port = state.settings.port || parseInt(localStorage.getItem('printer_port') || '9100', 10);

    if (!ip) {
        showToast("Chưa cấu hình địa chỉ IP máy in!", true);
        return;
    }

    const tspl = generateTsplCommand(state.selectedItem, state.selectedDh, state.isRelabel, state.printQty);

    // 0. Nếu đang chạy trong APK có native AndroidPrinter
    if (window.AndroidPrinter && window.AndroidPrinter.printRaw) {
        try {
            showToast(`Đang gửi lệnh in socket tới ${ip}:${port}...`);
            const res = window.AndroidPrinter.printRaw(ip, port, tspl);
            if (res === "OK") {
                state.settings.connected = true;
                localStorage.setItem('printer_connected', 'true');
                updateHeaderStatus();
                showToast("✓ Đã in trực tiếp thành công!");
                playSuccessSoundAndVibrate();
                const modal = document.getElementById('modal-print-bottom-sheet');
                if (modal) modal.classList.add('hidden');
                markCurrentItemPrinted();
                return;
            } else {
                state.settings.connected = false;
                localStorage.setItem('printer_connected', 'false');
                updateHeaderStatus();
                showToast("Lỗi máy in: " + res, true);
                return;
            }
        } catch (err) {
            state.settings.connected = false;
            localStorage.setItem('printer_connected', 'false');
            updateHeaderStatus();
            console.error("Lỗi in trực tiếp socket qua AndroidPrinter:", err);
            showToast("Lỗi in trực tiếp: " + err.message, true);
            return;
        }
    }

    // 1. Nếu đang chạy trong APK có plugin DirectPrinter
    if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.DirectPrinter) {
        try {
            showToast(`Đang gửi lệnh in socket tới ${ip}:${port}...`);
            await window.Capacitor.Plugins.DirectPrinter.printRaw({
                ip: ip,
                port: port,
                data: tspl
            });
            showToast("✓ Đã in trực tiếp thành công!");
            playSuccessSoundAndVibrate();
            const modal = document.getElementById('modal-print-bottom-sheet');
            if (modal) modal.classList.add('hidden');
            markCurrentItemPrinted();
            return;
        } catch (err) {
            console.error("Lỗi in trực tiếp socket:", err);
            showToast("Lỗi in trực tiếp: " + err.message, true);
            return;
        }
    }

    // 2. Fallback khi test trên máy tính
    showToast("Chế độ Socket IP hoạt động khi cài APK. Đang mở hộp thoại in...");
    printViaBrowserSpooler();
}

// In chuẩn Browser Spooler (Tự động kích hoạt khi mở trên Android / PC)
function printViaBrowserSpooler() {
    const labelArea = document.getElementById('label-area');
    if (!labelArea || !state.selectedItem) return;

    // Tự động kích hoạt khổ tem vật tư nhỏ (mặc định 50x50 mm)
    setPrintPageSize(`${state.settings.width || 50}mm`, `${state.settings.height || 50}mm`);
    applyPrinterMargins();

    let htmlContent = '';
    const numCopies = Math.max(1, parseInt(state.printQty, 10) || 1);
    for (let i = 0; i < numCopies; i++) {
        htmlContent += generateLabelHTML(state.selectedItem, state.selectedDh, state.isRelabel);
    }
    labelArea.innerHTML = htmlContent;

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
    const previewEl = document.getElementById('label-live-preview');
    if (!previewEl) return;

    html2canvas(previewEl, { scale: 2, useCORS: true }).then(canvas => {
        const base64Image = canvas.toDataURL('image/png').split(',')[1];
        // Gọi URL scheme của RawBT
        const rawbtUrl = `rawbt:data:image/png;base64,${base64Image}`;
        window.location.href = rawbtUrl;
        playSuccessSoundAndVibrate();
        document.getElementById('modal-print-bottom-sheet').classList.add('hidden');
        showToast("Đã chuyển tiếp tới ứng dụng in RawBT!");
        markCurrentItemPrinted();
    }).catch(err => {
        console.error("Lỗi render hình tem:", err);
        printViaBrowserSpooler();
    });
}
