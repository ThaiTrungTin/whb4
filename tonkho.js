import { sb, currentUser, cache, viewStates, showLoading, showToast, showConfirm, debounce, renderPagination, filterButtonDefaultTexts, openAutocomplete, updateTonKhoToggleUI, openTonKhoFilterPopover, updateFilterButtonTexts, initResizableTable, showView, getTonKhoTinhTrangTextColor, getTonKhoTinhTrangWeight, compareTonKhoTinhTrang, formatTonKhoDisplay, formatTonKhoDisplayHtml, getLargestPackagingUnit, fetchSanPhamPackagingMap, isDuplicatePackagingUnit, getDefaultInnerPackagingUnit } from './app.js';
import { fetchSanPham } from './sanpham.js';
import { fetchChiTiet } from './chitiet.js';
import { openBaoCaoTonKhoModal } from './baocao-excel.js';

const sanPhamLookupCache = new Map();

const debouncedValidateMaVach = debounce(async (ma_vach) => {
    const statusEl = document.getElementById('ton-kho-modal-ma-vach-status');
    const saveBtn = document.getElementById('save-ton-kho-btn');
    if (!ma_vach) {
        statusEl.textContent = '';
        saveBtn.disabled = true;
        return;
    }

    const { data, error } = await sb.from('ton_kho').select('ma_vach').eq('ma_vach', ma_vach).single();
    
    if (data) {
        statusEl.textContent = 'Mã vạch đã tồn tại';
        statusEl.classList.remove('text-green-600');
        statusEl.classList.add('text-red-600');
        saveBtn.disabled = true;
    } else {
        statusEl.textContent = 'Hợp lệ';
        statusEl.classList.remove('text-red-600');
        statusEl.classList.add('text-green-600');
        saveBtn.disabled = false;
    }
}, 500);


function updateGeneratedMaVach() {
    const ma_vt = document.getElementById('ton-kho-modal-ma-vt').value.trim();
    const lot = document.getElementById('ton-kho-modal-lot').value.trim();
    const dateInput = document.getElementById('ton-kho-modal-date').value.trim();

    const dateParts = dateInput.split('/');
    const formattedDate = dateParts.length === 3 ? `${dateParts[0]}.${dateParts[1]}.${dateParts[2]}` : dateInput;

    const generatedMaVach = [ma_vt, lot, formattedDate].filter(Boolean).join('');
    
    document.getElementById('ton-kho-modal-ma-vach').value = generatedMaVach;
    document.getElementById('ton-kho-modal-ma-vach-display').textContent = generatedMaVach || '...';
    
    if (!document.getElementById('ton-kho-edit-mode-ma-vach').value) {
        debouncedValidateMaVach(generatedMaVach);
    }
}


function parseDate(dateString) { 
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


function updateTinhTrangField() {
    const dateInput = document.getElementById('ton-kho-modal-date').value;
    const container = document.getElementById('ton-kho-modal-tinh-trang-container');
    const dateValue = parseDate(dateInput);
    
    const today = new Date();
    today.setHours(0, 0, 0, 0); 

    const threeMonthsFromNow = new Date();
    threeMonthsFromNow.setMonth(threeMonthsFromNow.getMonth() + 3);

    let newElement;
    if (dateValue && dateValue <= today) {
        newElement = `<input type="text" id="ton-kho-modal-tinh-trang" value="Hết hạn sử dụng" readonly class="block w-full border rounded-md p-2 bg-gray-200">`;
    } else if (dateValue && dateValue > today && dateValue <= threeMonthsFromNow) {
        newElement = `<input type="text" id="ton-kho-modal-tinh-trang" value="Cận date" readonly class="block w-full border rounded-md p-2 bg-gray-200">`;
    } else { 
        newElement = `
            <select id="ton-kho-modal-tinh-trang" required class="block w-full border rounded-md p-2">
                <option value="Còn sử dụng">Còn sử dụng</option>
                <option value="Hàng hư">Hàng hư</option>
            </select>`;
    }
    container.innerHTML = newElement;
}

async function updateTonKhoHeaderCounts() {
    const state = viewStates['view-ton-kho'];
    const dauEl = document.getElementById('ton-kho-header-dau-count');
    const nhapEl = document.getElementById('ton-kho-header-nhap-count');
    const xuatEl = document.getElementById('ton-kho-header-xuat-count');
    const cuoiEl = document.getElementById('ton-kho-header-cuoi-count');

    if (!dauEl || !nhapEl || !xuatEl || !cuoiEl) return;

    [dauEl, nhapEl, xuatEl, cuoiEl].forEach(el => el.textContent = '(...)');

    try {
        const { data, error } = await sb.rpc('get_ton_kho_summary', {
            _search_term: state.searchTerm || '',
            _ma_vt_filter: state.filters.ma_vt || [],
            _lot_filter: state.filters.lot || [],
            _date_filter: state.filters.date || [],
            _tinh_trang_filter: state.filters.tinh_trang || [],
            _nganh_filter: state.filters.nganh || [],
            _phu_trach_filter: state.filters.phu_trach || [],
            _ton_cuoi_filter: state.stockAvailability === 'available' ? ['Còn Hàng'] : [],
            _user_role: currentUser?.phan_quyen || '',
            _user_ho_ten: currentUser?.ho_ten || ''
        });

        if (error) {
            console.error("Error fetching ton kho summary:", error);
            [dauEl, nhapEl, xuatEl, cuoiEl].forEach(el => el.textContent = '(lỗi)');
            return;
        }

        if (data && data.length > 0) {
            const totals = data[0];
            dauEl.textContent = `(${(totals.total_ton_dau || 0).toLocaleString()})`;
            nhapEl.textContent = `(${(totals.total_nhap || 0).toLocaleString()})`;
            xuatEl.textContent = `(${(totals.total_xuat || 0).toLocaleString()})`;
            
            const totalTonCuoi = totals.total_ton_cuoi || 0;
            cuoiEl.textContent = `(${totalTonCuoi.toLocaleString()})`;
            cuoiEl.classList.toggle('text-red-600', totalTonCuoi > 0);
            cuoiEl.classList.toggle('text-green-600', totalTonCuoi <= 0);
        } else {
             [dauEl, nhapEl, xuatEl, cuoiEl].forEach(el => el.textContent = '(0)');
             cuoiEl.classList.remove('text-red-600');
             cuoiEl.classList.add('text-green-600');
        }

    } catch (err) {
        console.error("updateTonKhoHeaderCounts exception:", err);
        [dauEl, nhapEl, xuatEl, cuoiEl].forEach(el => el.textContent = '(lỗi)');
    }
}

function buildTonKhoQuery() {
    const state = viewStates['view-ton-kho'];
    let query = sb.from('ton_kho_update').select('*', { count: 'exact' });

    if (currentUser?.phan_quyen === 'View') {
        query = query.eq('phu_trach', currentUser.ho_ten);
    }

    if (state.searchTerm) {
        query = query.or(`ma_vach.ilike.%${state.searchTerm}%,ma_vt.ilike.%${state.searchTerm}%,ten_vt.ilike.%${state.searchTerm}%,lot.ilike.%${state.searchTerm}%,tinh_trang.ilike.%${state.searchTerm}%,nganh.ilike.%${state.searchTerm}%,phu_trach.ilike.%${state.searchTerm}%,note.ilike.%${state.searchTerm}%`);
    }

    if (state.stockAvailability === 'available') {
        query = query.gt('ton_cuoi', 0);
    }

    if (state.filters.ma_vach?.length > 0) query = query.in('ma_vach', state.filters.ma_vach);
    if (state.filters.ma_vt?.length > 0) query = query.in('ma_vt', state.filters.ma_vt);
    if (state.filters.ten_vt?.length > 0) query = query.in('ten_vt', state.filters.ten_vt);
    if (state.filters.lot?.length > 0) query = query.in('lot', state.filters.lot);
    if (state.filters.date?.length > 0) query = query.in('date', state.filters.date);
    if (state.filters.ton_dau?.length > 0) query = query.in('ton_dau', state.filters.ton_dau);
    if (state.filters.nhap?.length > 0) query = query.in('nhap', state.filters.nhap);
    if (state.filters.xuat?.length > 0) query = query.in('xuat', state.filters.xuat);
    if (state.filters.ton_cuoi?.length > 0) query = query.in('ton_cuoi', state.filters.ton_cuoi);
    if (state.filters.tinh_trang?.length > 0) query = query.in('tinh_trang', state.filters.tinh_trang);
    if (state.filters.tray?.length > 0) query = query.in('tray', state.filters.tray);
    if (state.filters.nganh?.length > 0) query = query.in('nganh', state.filters.nganh);
    if (state.filters.phu_trach?.length > 0) query = query.in('phu_trach', state.filters.phu_trach);
    if (state.filters.note?.length > 0) query = query.in('note', state.filters.note);
    
    return query;
}

export async function fetchTonKho(page = viewStates['view-ton-kho'].currentPage, showLoader = true) {
    if (showLoader) showLoading(true);
    try {
        viewStates['view-ton-kho'].currentPage = page;
        const state = viewStates['view-ton-kho'];
        state.selected.clear();
        updateTonKhoActionButtonsState();
        updateTonKhoSelectionInfo();
        updateTonKhoToggleUI();

        const { itemsPerPage } = state;
        const from = (page - 1) * itemsPerPage;
        const to = from + itemsPerPage - 1;

        let sortBy = state.sortBy || 'ma_vach';
        let sortAsc = state.sortAsc !== false;

        let transData = [];
        if (state.dateTo) {
            const { data: transactions, error: transError } = await sb
                .from('chi_tiet')
                .select('ma_vach, nhap, xuat, thoi_gian')
                .gt('thoi_gian', state.dateTo + 'T23:59:59');
            
            if (!transError && transactions) transData = transactions;
        }

        updateTonKhoHeaderCounts().catch(e => console.warn("Header count error:", e));

        let data = [];
        let count = 0;
        let error = null;

        if (sortBy === 'tinh_trang') {
            // Khi sắp xếp theo Tình Trạng, cần lấy toàn bộ dữ liệu lọc để sắp xếp theo đúng chu kỳ nghiệp vụ trước khi phân trang
            const res = await buildTonKhoQuery().limit(10000);
            error = res.error;
            count = res.count || (res.data ? res.data.length : 0);
            const allData = res.data || [];

            if (allData.length > 0) {
                // Tính toán tồn đến ngày trước khi sắp xếp (nếu có)
                if (state.dateTo) {
                    const transMap = {};
                    transData.forEach(tr => {
                        if (!transMap[tr.ma_vach]) transMap[tr.ma_vach] = { nhap: 0, xuat: 0 };
                        transMap[tr.ma_vach].nhap += (tr.nhap || 0);
                        transMap[tr.ma_vach].xuat += (tr.xuat || 0);
                    });

                    allData.forEach(item => {
                        const diff = transMap[item.ma_vach] || { nhap: 0, xuat: 0 };
                        item.ton_den_ngay = (item.ton_cuoi || 0) - diff.nhap + diff.xuat;
                    });
                }

                // Sắp xếp toàn bộ dữ liệu theo đúng chuẩn nghiệp vụ hạn sử dụng
                allData.sort((a, b) => {
                    const comp = compareTonKhoTinhTrang(a.tinh_trang, b.tinh_trang, sortAsc);
                    if (comp !== 0) return comp;
                    return (a.ma_vt || '').localeCompare(b.ma_vt || '');
                });

                data = allData.slice(from, to + 1);
            }
        } else {
            let query = buildTonKhoQuery().order(sortBy, { ascending: sortAsc, nullsFirst: false }).range(from, to);
            const res = await query;
            error = res.error;
            count = res.count || 0;
            data = res.data || [];

            // Tính toán tồn đến ngày nếu có yêu cầu
            if (state.dateTo && data.length > 0) {
                const transMap = {};
                transData.forEach(tr => {
                    if (!transMap[tr.ma_vach]) transMap[tr.ma_vach] = { nhap: 0, xuat: 0 };
                    transMap[tr.ma_vach].nhap += (tr.nhap || 0);
                    transMap[tr.ma_vach].xuat += (tr.xuat || 0);
                });

                data.forEach(item => {
                    const diff = transMap[item.ma_vach] || { nhap: 0, xuat: 0 };
                    item.ton_den_ngay = (item.ton_cuoi || 0) - diff.nhap + diff.xuat;
                });
            }
        }

        if (error) {
            console.error("fetchTonKho error:", error);
            showToast("Không thể tải dữ liệu tồn kho: " + error.message, 'error');
            renderTonKhoTable([]);
        } else {
            // Nối quy_cach & dong_goi từ bảng san_pham cho toàn bộ mã VT trên trang hiện tại (đồng bộ app nhỏ)
            if (data && data.length > 0) {
                try {
                    const uniqueMaVts = [...new Set(data.map(r => (r.ma_vt || '').trim()).filter(Boolean))];
                    const specMap = new Map();
                    const chunkSize = 200;
                    const chunkTasks = [];
                    for (let i = 0; i < uniqueMaVts.length; i += chunkSize) {
                        const chunk = uniqueMaVts.slice(i, i + chunkSize);
                        chunkTasks.push(
                            sb.from('san_pham')
                                .select('ma_vt, dong_goi, quy_cach, dong_goi_nho, quy_cach_nho')
                                .in('ma_vt', chunk)
                        );
                    }
                    const chunkResults = await Promise.all(chunkTasks);
                    chunkResults.forEach(res => {
                        if (res?.data) {
                            res.data.forEach(sp => {
                                const key = String(sp.ma_vt || '').trim().toUpperCase();
                                if (!key) return;
                                const dg = (sp.dong_goi !== null && sp.dong_goi !== undefined && String(sp.dong_goi).trim() !== '') ? String(sp.dong_goi).trim() : null;
                                const qc = (sp.quy_cach !== null && sp.quy_cach !== undefined && String(sp.quy_cach).trim() !== '') ? Number(sp.quy_cach) : null;
                                const dgNho = (sp.dong_goi_nho !== null && sp.dong_goi_nho !== undefined && String(sp.dong_goi_nho).trim() !== '') ? String(sp.dong_goi_nho).trim() : null;
                                const qcNho = (sp.quy_cach_nho !== null && sp.quy_cach_nho !== undefined && String(sp.quy_cach_nho).trim() !== '') ? Number(sp.quy_cach_nho) : null;
                                if (!specMap.has(key) || dg || qc || dgNho || qcNho) {
                                    specMap.set(key, { dong_goi: dg, quy_cach: qc, dong_goi_nho: dgNho, quy_cach_nho: qcNho });
                                }
                            });
                        }
                    });
                    data.forEach(row => {
                        const key = String(row.ma_vt || '').trim().toUpperCase();
                        const spec = specMap.get(key);
                        const rowDg = (row.dong_goi !== null && row.dong_goi !== undefined && String(row.dong_goi).trim() !== '') ? String(row.dong_goi).trim() : null;
                        const rowQc = (row.quy_cach !== null && row.quy_cach !== undefined && String(row.quy_cach).trim() !== '') ? Number(row.quy_cach) : null;
                        row.dong_goi = spec ? spec.dong_goi : rowDg;
                        row.quy_cach = spec ? spec.quy_cach : rowQc;
                        row.dong_goi_nho = spec ? spec.dong_goi_nho : (row.dong_goi_nho || null);
                        row.quy_cach_nho = spec ? spec.quy_cach_nho : (row.quy_cach_nho ?? null);
                    });
                } catch (specErr) {
                    console.warn("Lỗi tải quy_cach/dong_goi cho tồn kho:", specErr);
                }
            }

            state.totalFilteredCount = count || 0;
            cache.tonKhoList = data || [];
            
            renderTonKhoTable(data || []);
            const table = document.getElementById('ton-kho-table');
            if (table) applyTonKhoColumnOrder(table);
            applyTonKhoColumnState();
            updateSortButtonUI();
            renderPagination('ton-kho', count || 0, from, to);
            updateTonKhoSelectionInfo();
            updateFilterButtonTexts('ton-kho');
        }
    } catch (globalErr) {
        console.error("fetchTonKho critical exception:", globalErr);
        showToast("Lỗi khi tải dữ liệu tồn kho", 'error');
        renderTonKhoTable([]);
    } finally {
        if (showLoader) showLoading(false);
    }
}

export const tonKhoTreeExpanded = new Set();
export const tonKhoTreeCollapsed = new Set();
export let isAllBranchesExpanded = true;

export function isTonKhoGroupOpen(maVt) {
    if (isAllBranchesExpanded) {
        return !tonKhoTreeCollapsed.has(maVt);
    } else {
        return tonKhoTreeExpanded.has(maVt);
    }
}

export function groupTonKhoByMaVT(data) {
    const groups = [];
    const groupMap = new Map();

    data.forEach(tk => {
        const maVt = tk.ma_vt || '(Chưa có mã)';
        if (!groupMap.has(maVt)) {
            const groupObj = {
                ma_vt: maVt,
                ten_vt: tk.ten_vt || '',
                nganh: tk.nganh || '',
                phu_trach: tk.phu_trach || '',
                dong_goi: tk.dong_goi || null,
                quy_cach: tk.quy_cach ?? null,
                dong_goi_nho: tk.dong_goi_nho || null,
                quy_cach_nho: tk.quy_cach_nho ?? null,
                items: [],
                ton_dau: 0,
                nhap: 0,
                xuat: 0,
                ton_cuoi: 0,
                ton_den_ngay: 0
            };
            groupMap.set(maVt, groupObj);
            groups.push(groupObj);
        }
        const g = groupMap.get(maVt);
        g.items.push(tk);
        g.ton_dau += (Number(tk.ton_dau) || 0);
        g.nhap += (Number(tk.nhap) || 0);
        g.xuat += (Number(tk.xuat) || 0);
        g.ton_cuoi += (Number(tk.ton_cuoi) || 0);
        if (tk.ton_den_ngay !== undefined) {
            g.ton_den_ngay += (Number(tk.ton_den_ngay) || 0);
        }
    });

    const state = viewStates['view-ton-kho'];
    const sortAsc = state ? state.sortAsc !== false : true;
    const isSortingTinhTrang = state && state.sortBy === 'tinh_trang';

    // 1. Sắp xếp các LOT con bên trong từng nhóm:
    // Mặc định (khi không ấn sắp xếp hoặc sắp xếp A-Z): date gần nằm TRÊN, date xa nằm DƯỚI CÙNG
    groups.forEach(g => {
        g.items.sort((a, b) => {
            if (isSortingTinhTrang) {
                return compareTonKhoTinhTrang(a.tinh_trang, b.tinh_trang, sortAsc);
            }
            // Mặc định trong nhánh: date gần lên trên, date xa xuống dưới cùng
            return compareTonKhoTinhTrang(a.tinh_trang, b.tinh_trang, true);
        });
    });

    if (isSortingTinhTrang) {
        // 2. Sắp xếp thứ tự các nhóm Mã VT theo trạng thái ưu tiên nhất của nhóm
        groups.sort((ga, gb) => {
            const minWeightA = ga.items.length > 0 ? Math.min(...ga.items.map(item => getTonKhoTinhTrangWeight(item.tinh_trang, sortAsc))) : 999;
            const minWeightB = gb.items.length > 0 ? Math.min(...gb.items.map(item => getTonKhoTinhTrangWeight(item.tinh_trang, sortAsc))) : 999;
            if (minWeightA !== minWeightB) return minWeightA - minWeightB;
            return (ga.ma_vt || '').localeCompare(gb.ma_vt || '');
        });
    }

    return groups;
}

function renderTonKhoTable(data) {
    const tkTableBody = document.getElementById('ton-kho-table-body') || document.querySelector('#view-ton-kho #ton-kho-table-body') || document.querySelector('#ton-kho-table tbody');
    if (!tkTableBody) {
        console.error("❌ Không tìm thấy phần tử #ton-kho-table-body trong DOM!");
        return;
    }

    const table = document.getElementById('ton-kho-table');
    if (table) {
        const thead = table.querySelector('thead');
        if (thead && thead.offsetHeight > 0) {
            table.style.setProperty('--thead-height', `${thead.offsetHeight}px`);
        }
    }

    const state = viewStates['view-ton-kho'];
    const hasDateTo = !!state.dateTo;
    const viewMode = state.viewMode || localStorage.getItem('tonKhoViewMode') || 'tree';
    state.viewMode = viewMode;
    
    // Cập nhật Header
    const dateToHeader = document.getElementById('ton-kho-col-date-to-header');
    const dateToHeaderText = document.getElementById('ton-kho-header-date-to-text');
    const dateToHeaderCount = document.getElementById('ton-kho-header-date-to-count');
    
    if (dateToHeader && dateToHeaderText) {
        dateToHeader.classList.toggle('hidden', !hasDateTo);
        if (hasDateTo) {
            const formattedDate = state.dateTo.split('-').reverse().join('/');
            dateToHeaderText.textContent = `(${formattedDate})`;
            
            (async () => {
                try {
                    const { data: summaryData } = await sb.rpc('get_chi_tiet_summary', {
                        _search_term: state.searchTerm || '',
                        _from_date: state.dateTo + 'T23:59:59',
                        _to_date: null,
                        _ma_kho_filter: [],
                        _ma_nx_filter: [],
                        _ma_vt_filter: state.filters.ma_vt || [],
                        _lot_filter: state.filters.lot || [],
                        _nganh_filter: state.filters.nganh || [],
                        _phu_trach_filter: state.filters.phu_trach || [],
                        _user_role: currentUser.phan_quyen,
                        _user_ho_ten: currentUser.ho_ten
                    });

                    let totalAdjNhap = 0;
                    let totalAdjXuat = 0;
                    if (summaryData && summaryData.length > 0) {
                        totalAdjNhap = summaryData[0].total_nhap || 0;
                        totalAdjXuat = summaryData[0].total_xuat || 0;
                    }

                    const cuoiText = document.getElementById('ton-kho-header-cuoi-count')?.textContent || '(0)';
                    const totalCuoi = parseInt(cuoiText.replace(/[^\d]/g, ''), 10) || 0;
                    
                    const globalTotalTonDenNgay = totalCuoi - totalAdjNhap + totalAdjXuat;
                    if (dateToHeaderCount) dateToHeaderCount.textContent = `(${(globalTotalTonDenNgay).toLocaleString()})`;
                } catch (err) {
                    console.error("Error calculating global ton_den_ngay:", err);
                    if (dateToHeaderCount) dateToHeaderCount.textContent = '(lỗi)';
                }
            })();
        } else {
            if (dateToHeaderCount) dateToHeaderCount.textContent = '';
        }
    }

    if (!data || data.length === 0) {
        const colSpan = hasDateTo ? 16 : 15;
        tkTableBody.innerHTML = `<tr><td colspan="${colSpan}" class="text-center py-4 text-gray-500">Không có dữ liệu tồn kho</td></tr>`;
        applyTonKhoColumnOrder(document.getElementById('ton-kho-table'));
        applyTonKhoColumnState();
        return;
    }

    if (viewMode === 'tree') {
        const groups = groupTonKhoByMaVT(data);
        
        // Cập nhật trạng thái nút Thu gọn / Mở tất cả
        const toggleText = document.getElementById('ton-kho-toggle-all-text');
        const toggleIcon = document.getElementById('ton-kho-toggle-all-icon');
        if (toggleText) toggleText.textContent = isAllBranchesExpanded ? 'Thu gọn tất cả' : 'Mở tất cả';
        if (toggleIcon) toggleIcon.style.transform = isAllBranchesExpanded ? 'rotate(180deg)' : 'rotate(0deg)';

        let fullHtml = '';

        groups.forEach(g => {
            const isOpen = isTonKhoGroupOpen(g.ma_vt);
            const allItemsSelected = g.items.length > 0 && g.items.every(item => state.selected.has(item.ma_vach));
            const someItemsSelected = !allItemsSelected && g.items.some(item => state.selected.has(item.ma_vach));
            const tonCuoiGroupClass = g.ton_cuoi > 0 ? 'text-red-600 font-bold' : 'text-green-600 font-bold';
            const tonDenNgayGroupHtml = hasDateTo ? `<td class="px-2 py-2 text-sm font-bold border border-gray-300 text-center bg-blue-50 text-blue-900" data-col="ton_den_ngay">${g.ton_den_ngay.toLocaleString()}</td>` : '';

            // 1. Group Header Row (Mã VT Chính - Nổi Bật & In Đậm)
            fullHtml += `
                <tr data-group-mavt="${g.ma_vt}" class="ton-kho-group-header cursor-pointer select-none bg-slate-200 hover:bg-slate-300 transition-colors">
                    <td class="px-1 py-2 border-t-2 border-b-2 border-gray-400 text-center" data-col="select">
                        <input type="checkbox" class="ton-kho-group-select cursor-pointer w-4 h-4 rounded" data-group-mavt="${g.ma_vt}" ${allItemsSelected ? 'checked' : ''} ${someItemsSelected ? 'data-indeterminate="true"' : ''}>
                    </td>
                    <td class="px-1.5 py-2 text-sm border-t-2 border-b-2 border-gray-400 text-left font-black" data-col="ma_vach">
                        <div class="flex items-center gap-1.5 ton-kho-group-toggle" data-group-mavt="${g.ma_vt}">
                            <span class="tree-chevron-icon ${isOpen ? 'is-open' : ''} text-teal-800 pointer-events-none">
                                <svg class="w-4 h-4 stroke-[3]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>
                            </span>
                            <span class="bg-teal-700 text-white text-[11px] px-2.5 py-0.5 rounded-full font-black shadow-sm tracking-wide whitespace-nowrap">${g.items.length} LOT</span>
                        </div>
                    </td>
                    <td class="px-2 py-2 text-sm border-t-2 border-b-2 border-gray-400 text-left font-black" data-col="ma_vt">
                        <div class="flex items-center justify-between group">
                            <span class="cursor-pointer text-blue-900 hover:underline ton-kho-view-details-btn font-black text-[13px] tracking-wide" data-ma-vt="${g.ma_vt}">${g.ma_vt}</span>
                            <div class="flex items-center">
                                <button class="ton-kho-copy-ma-vt-btn p-1 text-gray-500 hover:text-blue-700" data-ma-vt="${g.ma_vt}" title="Copy mã VT">
                                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"></path></svg>
                                </button>
                            </div>
                        </div>
                    </td>
                    <td class="px-2 py-2 text-sm text-gray-950 font-black truncate border-t-2 border-b-2 border-gray-400 text-left" title="${g.ten_vt}" data-col="ten_vt">${g.ten_vt}</td>
                    <td class="px-1 py-2 text-xs text-gray-800 font-extrabold border-t-2 border-b-2 border-gray-400 text-center" data-col="lot">Tổng (${g.items.length} LOT)</td>
                    <td class="px-1 py-2 text-xs text-gray-400 border-t-2 border-b-2 border-gray-400 text-center font-bold" data-col="date">-</td>
                    <td class="px-2 py-2 text-sm font-black border-t-2 border-b-2 border-gray-400 text-center" style="color: #000000 !important;" data-col="ton_dau">${g.ton_dau.toLocaleString()}</td>
                    <td class="px-2 py-2 text-sm font-black border-t-2 border-b-2 border-gray-400 text-center" style="color: #16a34a !important;" data-col="nhap">${g.nhap.toLocaleString()}</td>
                    <td class="px-2 py-2 text-sm font-black border-t-2 border-b-2 border-gray-400 text-center" style="color: #dc2626 !important;" data-col="xuat">${g.xuat.toLocaleString()}</td>
                    <td class="px-2 py-2 text-sm border-t-2 border-b-2 border-gray-400 text-center font-black whitespace-nowrap" style="color: ${g.ton_cuoi > 0 ? '#dc2626' : '#16a34a'} !important;" data-col="ton_cuoi">${formatTonKhoDisplayHtml(g.ton_cuoi, g.dong_goi, g.quy_cach, g.dong_goi_nho, g.quy_cach_nho)}</td>
                    ${hasDateTo ? `<td class="px-2 py-2 text-sm font-black border-t-2 border-b-2 border-gray-400 text-center" style="color: #1e40af !important;" data-col="ton_den_ngay">${g.ton_den_ngay.toLocaleString()}</td>` : ''}
                    <td class="px-1 py-2 border-t-2 border-b-2 border-gray-400 text-center text-xs text-gray-400 font-bold" data-col="tinh_trang">-</td>
                    <td class="px-1 py-2 text-xs text-gray-400 border-t-2 border-b-2 border-gray-400 text-center font-bold" data-col="tray">-</td>
                    <td class="ton-kho-col-nganh px-1 py-2 text-sm font-bold text-gray-800 border-t-2 border-b-2 border-gray-400 text-center" data-col="nganh">${g.nganh || ''}</td>
                    <td class="ton-kho-col-phu-trach px-1 py-2 text-sm font-bold text-gray-800 border-t-2 border-b-2 border-gray-400 text-center" data-col="phu_trach">${g.phu_trach || ''}</td>
                    <td class="px-1 py-2 border-t-2 border-b-2 border-gray-400 text-center text-xs text-gray-400 font-bold" data-col="note">-</td>
                </tr>
            `;

            // 2. Child Rows (Các nhánh LOT con)
            g.items.forEach(tk => {
                const isSelected = state.selected.has(tk.ma_vach);
                const tonCuoiClass = tk.ton_cuoi > 0 ? 'text-red-600 font-bold' : 'text-green-600 font-bold';
                const tonDenNgayHtml = hasDateTo ? `<td class="px-2 py-2 text-sm border border-gray-300 text-center font-bold bg-blue-50 text-blue-800" data-col="ton_den_ngay">${tk.ton_den_ngay ?? 0}</td>` : '';
                
                const tinhTrangTextColor = getTonKhoTinhTrangTextColor(tk.tinh_trang);

                const noteHtml = tk.note ? `
                    <div class="group relative flex justify-center items-center h-full">
                        <svg class="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path></svg>
                        <div class="absolute bottom-full right-full mb-2 mr-2 w-max max-w-xs scale-0 transform rounded bg-gray-800 p-2 text-sm text-white transition-all group-hover:scale-100 origin-bottom-right pointer-events-none z-20 whitespace-pre-wrap">
                            ${tk.note}
                        </div>
                    </div>
                ` : '';

                fullHtml += `
                    <tr data-id="${tk.ma_vach}" data-parent-mavt="${g.ma_vt}" class="ton-kho-child-row hover:bg-teal-50/50 ${isSelected ? 'bg-blue-100' : ''} ${isOpen ? '' : 'hidden'}">
                        <td class="px-1 py-2 border border-gray-300 text-center" data-col="select"><input type="checkbox" class="ton-kho-select-row cursor-pointer" data-id="${tk.ma_vach}" data-parent-mavt="${g.ma_vt}" ${isSelected ? 'checked' : ''}></td>
                        <td class="px-1 py-2 text-sm font-medium text-gray-900 border border-gray-300 text-left" data-col="ma_vach">
                            <div class="flex items-center pl-2">
                                <span class="tree-branch-icon">└──</span>
                                <span class="cursor-pointer text-blue-600 hover:underline ma-vach-cell font-mono font-medium">${tk.ma_vach}</span>
                            </div>
                        </td>
                        <td class="px-1 py-2 text-xs font-normal text-gray-500 border border-gray-300 text-left" data-col="ma_vt">
                            <div class="flex items-center justify-between group pl-2">
                                <span class="cursor-pointer hover:underline ton-kho-view-details-btn text-gray-600" data-ma-vt="${tk.ma_vt}">↳ ${tk.ma_vt}</span>
                                <div class="flex items-center">
                                    <button class="ton-kho-print-label-btn p-1 text-gray-400 hover:text-purple-600" data-ma-vach="${tk.ma_vach}" title="In nhãn">
                                        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"></path></svg>
                                    </button>
                                </div>
                            </div>
                        </td>
                        <td class="px-2 py-2 text-xs text-gray-500 truncate border border-gray-300 text-left" title="${tk.ten_vt}" data-col="ten_vt">${tk.ten_vt}</td>
                        <td class="px-1 py-2 text-sm text-gray-700 border border-gray-300 text-center font-semibold" data-col="lot">
                            <div class="flex items-center justify-center group gap-1">
                                <span class="cursor-pointer text-blue-600 hover:underline ton-kho-view-lot-details-btn" data-ma-vt="${tk.ma_vt}" data-lot="${tk.lot || ''}">${tk.lot || ''}</span>
                                ${tk.lot ? `
                                <button class="ton-kho-copy-lot-btn p-1 text-gray-400 hover:text-blue-600" data-lot="${tk.lot}" title="Copy LOT">
                                    <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"></path></svg>
                                </button>
                                ` : ''}
                            </div>
                        </td>
                        <td class="px-1 py-2 text-sm text-gray-600 border border-gray-300 text-center" data-col="date">${tk.date || ''}</td>
                        <td class="px-2 py-2 text-sm text-black font-medium border border-gray-300 text-center" data-col="ton_dau">${tk.ton_dau}</td>
                        <td class="px-2 py-2 text-sm text-green-600 border border-gray-300 text-center" data-col="nhap">${tk.nhap}</td>
                        <td class="px-2 py-2 text-sm text-red-600 border border-gray-300 text-center" data-col="xuat">${tk.xuat}</td>
                        <td class="px-2 py-2 text-sm border border-gray-300 text-center whitespace-nowrap ${tonCuoiClass}" data-col="ton_cuoi">${formatTonKhoDisplayHtml(tk.ton_cuoi, tk.dong_goi, tk.quy_cach, tk.dong_goi_nho, tk.quy_cach_nho)}</td>
                        ${tonDenNgayHtml}
                        <td class="px-1 py-2 border border-gray-300 text-center whitespace-nowrap text-xs ${tinhTrangTextColor}" data-col="tinh_trang">${tk.tinh_trang || ''}</td>
                        <td class="px-1 py-2 text-sm text-gray-600 border border-gray-300 text-center" data-col="tray">${tk.tray || ''}</td>
                        <td class="ton-kho-col-nganh px-1 py-2 text-sm text-gray-500 border border-gray-300 text-center" data-col="nganh">${tk.nganh || ''}</td>
                        <td class="ton-kho-col-phu-trach px-1 py-2 text-sm text-gray-500 border border-gray-300 text-center" data-col="phu_trach">${tk.phu_trach || ''}</td>
                        <td class="px-1 py-2 border border-gray-300 text-center" data-col="note">${noteHtml}</td>
                    </tr>
                `;
            });
        });

        tkTableBody.innerHTML = fullHtml;

        // Apply indeterminate states to parent checkboxes
        tkTableBody.querySelectorAll('input.ton-kho-group-select[data-indeterminate="true"]').forEach(cb => {
            cb.indeterminate = true;
        });

    } else {
        // Flat List View
        const html = data.map(tk => {
            const isSelected = state.selected.has(tk.ma_vach);
            const tonCuoiClass = tk.ton_cuoi > 0 ? 'text-red-600 font-bold' : 'text-green-600 font-bold';
            const tonDenNgayHtml = hasDateTo ? `<td class="px-2 py-2 text-sm border border-gray-300 text-center font-bold bg-blue-50 text-blue-800" data-col="ton_den_ngay">${tk.ton_den_ngay ?? 0}</td>` : '';
            
            const tinhTrangTextColor = getTonKhoTinhTrangTextColor(tk.tinh_trang);

            const noteHtml = tk.note ? `
                <div class="group relative flex justify-center items-center h-full">
                    <svg class="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path></svg>
                    <div class="absolute bottom-full right-full mb-2 mr-2 w-max max-w-xs scale-0 transform rounded bg-gray-800 p-2 text-sm text-white transition-all group-hover:scale-100 origin-bottom-right pointer-events-none z-20 whitespace-pre-wrap">
                        ${tk.note}
                    </div>
                </div>
            ` : '';
            
            return `
                <tr data-id="${tk.ma_vach}" class="hover:bg-gray-50 ${isSelected ? 'bg-blue-100' : ''}">
                    <td class="px-1 py-2 border border-gray-300 text-center" data-col="select"><input type="checkbox" class="ton-kho-select-row" data-id="${tk.ma_vach}" ${isSelected ? 'checked' : ''}></td>
                    <td class="px-1 py-2 text-sm font-medium text-gray-900 border border-gray-300 text-left cursor-pointer text-blue-600 hover:underline ma-vach-cell" data-col="ma_vach">${tk.ma_vach}</td>
                    <td class="px-1 py-2 text-sm font-medium text-gray-900 border border-gray-300 text-left" data-col="ma_vt">
                        <div class="flex items-center justify-between group">
                            <span class="cursor-pointer text-blue-600 font-bold hover:underline ton-kho-view-details-btn" data-ma-vt="${tk.ma_vt}">${tk.ma_vt}</span>
                            <div class="flex items-center">
                                <button class="ton-kho-print-label-btn p-1 text-gray-400 hover:text-purple-600" data-ma-vach="${tk.ma_vach}" title="In nhãn">
                                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"></path></svg>
                                </button>
                                <button class="ton-kho-copy-ma-vt-btn p-1 text-gray-400 hover:text-blue-600" data-ma-vt="${tk.ma_vt}" title="Copy mã">
                                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"></path></svg>
                                </button>
                            </div>
                        </div>
                    </td>
                    <td class="px-2 py-2 text-sm text-gray-700 truncate border border-gray-300 text-left" title="${tk.ten_vt}" data-col="ten_vt">${tk.ten_vt}</td>
                    <td class="px-1 py-2 text-sm text-gray-600 border border-gray-300 text-center" data-col="lot">
                        <div class="flex items-center justify-center group gap-1">
                            <span class="cursor-pointer text-blue-600 hover:underline ton-kho-view-lot-details-btn" data-ma-vt="${tk.ma_vt}" data-lot="${tk.lot || ''}">${tk.lot || ''}</span>
                            ${tk.lot ? `
                            <button class="ton-kho-copy-lot-btn p-1 text-gray-400 hover:text-blue-600" data-lot="${tk.lot}" title="Copy LOT">
                                <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"></path></svg>
                            </button>
                            ` : ''}
                        </div>
                    </td>
                    <td class="px-1 py-2 text-sm text-gray-600 border border-gray-300 text-center" data-col="date">${tk.date || ''}</td>
                    <td class="px-2 py-2 text-sm text-black font-bold border border-gray-300 text-center" data-col="ton_dau">${tk.ton_dau}</td>
                    <td class="px-2 py-2 text-sm text-green-600 border border-gray-300 text-center" data-col="nhap">${tk.nhap}</td>
                    <td class="px-2 py-2 text-sm text-red-600 border border-gray-300 text-center" data-col="xuat">${tk.xuat}</td>
                    <td class="px-2 py-2 text-sm border border-gray-300 text-center whitespace-nowrap ${tonCuoiClass}" data-col="ton_cuoi">${formatTonKhoDisplayHtml(tk.ton_cuoi, tk.dong_goi, tk.quy_cach, tk.dong_goi_nho, tk.quy_cach_nho)}</td>
                    ${tonDenNgayHtml}
                    <td class="px-1 py-2 border border-gray-300 text-center whitespace-nowrap text-xs ${tinhTrangTextColor}" data-col="tinh_trang">${tk.tinh_trang || ''}</td>
                    <td class="px-1 py-2 text-sm text-gray-600 border border-gray-300 text-center" data-col="tray">${tk.tray || ''}</td>
                    <td class="ton-kho-col-nganh px-1 py-2 text-sm text-gray-600 border border-gray-300 text-center" data-col="nganh">${tk.nganh || ''}</td>
                    <td class="ton-kho-col-phu-trach px-1 py-2 text-sm text-gray-600 border border-gray-300 text-center" data-col="phu_trach">${tk.phu_trach || ''}</td>
                    <td class="px-1 py-2 border border-gray-300 text-center" data-col="note">${noteHtml}</td>
                </tr>
            `;
        }).join('');
        tkTableBody.innerHTML = html;
    }

    applyTonKhoColumnOrder(document.getElementById('ton-kho-table'));
    applyTonKhoColumnState();
}

function updateTonKhoSelectionInfo() {
    const state = viewStates['view-ton-kho'];
    const selectedCount = state.selected.size;
    const totalCount = state.totalFilteredCount;
    const selectionText = `${selectedCount} / ${totalCount} hàng được chọn`;
    
    const selectionInfoEl = document.getElementById('ton-kho-selection-info');
    if (selectionInfoEl) {
        selectionInfoEl.textContent = selectionText;
    }
}

function updateTonKhoActionButtonsState() {
    const selectedCount = viewStates['view-ton-kho'].selected.size;
    document.getElementById('ton-kho-btn-edit').disabled = selectedCount !== 1;
    document.getElementById('ton-kho-btn-delete').disabled = selectedCount === 0;
}

let initialTonKhoFormData = null;
let currentTonKhoModalMode = 'add';

function captureTonKhoFormSnapshot() {
    const getVal = (id) => (document.getElementById(id)?.value ?? '').toString().trim();
    return {
        ma_vt: getVal('ton-kho-modal-ma-vt'),
        ten_vt: getVal('ton-kho-modal-ten-vt'),
        lot: getVal('ton-kho-modal-lot'),
        date: getVal('ton-kho-modal-date'),
        ton_dau: getVal('ton-kho-modal-ton-dau'),
        nhap: getVal('ton-kho-modal-nhap'),
        xuat: getVal('ton-kho-modal-xuat'),
        tinh_trang: getVal('ton-kho-modal-tinh-trang'),
        tray: getVal('ton-kho-modal-tray'),
        nganh: getVal('ton-kho-modal-nganh'),
        phu_trach: getVal('ton-kho-modal-phu-trach'),
        note: getVal('ton-kho-modal-note')
    };
}

function hasTonKhoFormChanges() {
    if (currentTonKhoModalMode === 'view' || !initialTonKhoFormData) return false;
    const current = captureTonKhoFormSnapshot();
    return Object.keys(initialTonKhoFormData).some(k => current[k] !== initialTonKhoFormData[k]);
}

async function openTonKhoModal(tk = null, mode = 'add') {
    const modal = document.getElementById('ton-kho-modal');
    const form = document.getElementById('ton-kho-form');
    form.reset();
    document.getElementById('ton-kho-modal-date').classList.remove('border-red-500');
    currentTonKhoModalMode = mode;

    if (cache.sanPhamList.length === 0) await fetchSanPham(1, false);
    
    const isViewMode = mode === 'view';
    form.querySelectorAll('input, select, textarea').forEach(el => el.disabled = isViewMode);

    document.getElementById('save-ton-kho-btn').classList.toggle('hidden', isViewMode);
    document.getElementById('cancel-ton-kho-btn').classList.toggle('hidden', isViewMode);
    document.getElementById('close-ton-kho-view-btn').classList.toggle('hidden', !isViewMode);
    document.getElementById('ton-kho-modal-ma-vach-display-container').classList.toggle('hidden', mode === 'edit');
    const switchExcelBtn = document.getElementById('ton-kho-modal-switch-excel-btn');
    if (switchExcelBtn) switchExcelBtn.classList.toggle('hidden', mode !== 'add');
    
    const maVachStatusEl = document.getElementById('ton-kho-modal-ma-vach-status');
    maVachStatusEl.textContent = '';

    if (mode === 'add') {
        document.getElementById('ton-kho-modal-title').textContent = 'Thêm Tồn Kho Mới';
        document.getElementById('ton-kho-edit-mode-ma-vach').value = '';
        updateGeneratedMaVach();
        updateTinhTrangField(); 
    } else { 
        document.getElementById('ton-kho-modal-title').textContent = isViewMode ? 'Xem Chi Tiết Tồn Kho' : 'Sửa Tồn Kho';
        document.getElementById('ton-kho-edit-mode-ma-vach').value = tk.ma_vach;
        Object.keys(tk).forEach(key => {
            const input = document.getElementById(`ton-kho-modal-${key.replace(/_/g, '-')}`);
            if (input) input.value = tk[key] || '';
        });
        updateTinhTrangField(); 
        document.getElementById('ton-kho-modal-tinh-trang').value = tk.tinh_trang;
    }

    initialTonKhoFormData = isViewMode ? null : captureTonKhoFormSnapshot();
    modal.classList.remove('hidden');
}

async function handleSaveTonKho(e) {
    e.preventDefault();
    const ma_vach_orig = document.getElementById('ton-kho-edit-mode-ma-vach').value;
    const isEdit = !!ma_vach_orig;
    
    const tonKhoData = {
        ma_vach: document.getElementById('ton-kho-modal-ma-vach').value.trim(),
        ma_vt: document.getElementById('ton-kho-modal-ma-vt').value.trim(),
        ten_vt: document.getElementById('ton-kho-modal-ten-vt').value.trim(),
        lot: document.getElementById('ton-kho-modal-lot').value.trim(),
        date: document.getElementById('ton-kho-modal-date').value.trim(),
        ton_dau: parseInt(document.getElementById('ton-kho-modal-ton-dau').value, 10) || 0,
        nhap: parseInt(document.getElementById('ton-kho-modal-nhap').value, 10) || 0,
        xuat: parseInt(document.getElementById('ton-kho-modal-xuat').value, 10) || 0,
        tinh_trang: document.getElementById('ton-kho-modal-tinh-trang').value.trim(),
        tray: document.getElementById('ton-kho-modal-tray').value.trim(),
        nganh: document.getElementById('ton-kho-modal-nganh').value.trim(),
        phu_trach: document.getElementById('ton-kho-modal-phu-trach').value.trim(),
        note: document.getElementById('ton-kho-modal-note').value.trim(),
    };

    if (!tonKhoData.ma_vt || !tonKhoData.ten_vt || !tonKhoData.tinh_trang || tonKhoData.ton_dau === null) {
        showToast("Mã VT, Tên VT, Tình Trạng và Tồn Đầu là bắt buộc.", 'error');
        return;
    }
     if (!isEdit && !tonKhoData.ma_vach) {
        showToast("Mã vạch không được để trống.", 'error');
        return;
    }

    showLoading(true);
    try {
        const { error } = isEdit
            ? await sb.from('ton_kho').update(tonKhoData).eq('ma_vach', ma_vach_orig)
            : await sb.from('ton_kho').insert(tonKhoData);

        if (error) throw error;
        showToast(`Lưu tồn kho thành công!`, 'success');
        document.getElementById('ton-kho-modal').classList.add('hidden');
        fetchTonKho(viewStates['view-ton-kho'].currentPage, false);
    } catch (error) {
        if (error.code === '23505') showToast(`Mã vạch "${tonKhoData.ma_vach}" đã tồn tại.`, 'error');
        else showToast(`Lỗi: ${error.message}`, 'error');
    } finally {
        showLoading(false);
    }
}

async function handleDeleteMultipleTonKho() {
    const selectedIds = [...viewStates['view-ton-kho'].selected];
    if (selectedIds.length === 0) return;

    showLoading(true);
    try {
        const { count, error: checkError } = await sb
            .from('chi_tiet')
            .select('ma_vach', { count: 'exact', head: true })
            .in('ma_vach', selectedIds);

        if (checkError) throw checkError;

        if (count > 0) {
            showToast('Không thể xóa. Một hoặc nhiều mã tồn kho đã có giao dịch Nhập/Xuất.', 'error');
            return; 
        }
        
        showLoading(false); 
        const confirmed = await showConfirm(`Bạn có chắc muốn xóa ${selectedIds.length} mục tồn kho?`);
        if (!confirmed) return;

        showLoading(true); 
        const { error } = await sb.from('ton_kho').delete().in('ma_vach', selectedIds);
        if (error) throw error;
        showToast(`Đã xóa ${selectedIds.length} mục.`, 'success');
        fetchTonKho(1, false);

    } catch (error) {
        showToast(`Lỗi khi xóa: ${error.message}`, 'error');
    } finally {
        showLoading(false);
    }
}

async function handleTonKhoExcelExport() {
    const modal = document.getElementById('excel-export-modal');
    modal.classList.remove('hidden');

    const exportAndClose = async (exportAll) => {
        modal.classList.add('hidden');
        showLoading(true);
        try {
            const state = viewStates['view-ton-kho'];
            const query = exportAll ? sb.from('ton_kho_update').select('*') : buildTonKhoQuery().select('*');
            const { data, error } = await query.order('ma_vach').limit(50000);
            
            if (error) throw error;
            if (!data || data.length === 0) {
                showToast("Không có dữ liệu để xuất.", 'info');
                return;
            }

            const dateTo = state.dateTo;
            const formattedDateHeader = dateTo ? dateTo.split('-').reverse().join('/') : new Date().toLocaleDateString('vi-VN');
            const dateSuffix = dateTo ? dateTo.split('-').reverse().join('_') : new Date().toISOString().slice(0, 10).split('-').reverse().join('_');

            const spPkgMap = await fetchSanPhamPackagingMap(data.map(r => r.ma_vt));
            const attachLargestPkg = (item, tonVal) => {
                const sp = spPkgMap.get(String(item.ma_vt || '').trim().toUpperCase()) || null;
                const largest = getLargestPackagingUnit(sp);
                const tonQuyDoi = sp
                    ? formatTonKhoDisplay(tonVal, sp.dong_goi, sp.quy_cach, sp.dong_goi_nho, sp.quy_cach_nho)
                    : String(tonVal ?? 0);
                return {
                    ...item,
                    don_vi: largest.don_vi,
                    quy_cach: largest.quy_cach,
                    ton_quy_doi: tonQuyDoi,
                    [`Tồn đến (${formattedDateHeader})`]: tonVal
                };
            };

            // Nếu có lọc ngày, cần tính toán tồn tại ngày đó
            let finalData = data;
            if (dateTo) {
                const { data: transData, error: transError } = await sb
                    .from('chi_tiet')
                    .select('ma_vach, nhap, xuat')
                    .gt('thoi_gian', dateTo + 'T23:59:59');
                
                if (!transError && transData) {
                    const transMap = {};
                    transData.forEach(tr => {
                        if (!transMap[tr.ma_vach]) transMap[tr.ma_vach] = { nhap: 0, xuat: 0 };
                        transMap[tr.ma_vach].nhap += (tr.nhap || 0);
                        transMap[tr.ma_vach].xuat += (tr.xuat || 0);
                    });

                    finalData = data.map(item => {
                        const adj = transMap[item.ma_vach] || { nhap: 0, xuat: 0 };
                        const tonDenNgay = (item.ton_cuoi || 0) - adj.nhap + adj.xuat;
                        return attachLargestPkg(item, tonDenNgay);
                    });
                } else {
                    finalData = data.map(item => attachLargestPkg(item, item.ton_cuoi || 0));
                }
            } else {
                // Nếu không có ngày lọc, vẫn thêm cột "Tồn đến (Ngày hiện tại)" là chính số tồn cuối
                finalData = data.map(item => attachLargestPkg(item, item.ton_cuoi || 0));
            }

            const worksheet = XLSX.utils.json_to_sheet(finalData);
            const workbook = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(workbook, worksheet, "TonKho");

            // Xây dựng tên file
            let filename = `TonKho_${dateSuffix}`;
            if (!exportAll) {
                const f = state.filters;
                let suffix = "";
                if (state.searchTerm) suffix += `_${state.searchTerm}`;
                ['ma_vt', 'lot', 'nganh', 'phu_trach', 'tinh_trang'].forEach(k => {
                    if (f[k] && f[k].length > 0) suffix += `_${f[k].join('-')}`;
                });
                if (suffix) filename += suffix.substring(0, 150);
            }
            
            const safeFilename = filename.replace(/[^a-z0-9àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ\s\-_]/gi, '_');
            XLSX.writeFile(workbook, `${safeFilename}.xlsx`);
            showToast("Xuất Excel thành công!", 'success');
        } catch (err) {
            showToast(`Lỗi khi xuất Excel: ${err.message}`, 'error');
        } finally {
            showLoading(false);
        }
    };
    document.getElementById('excel-export-filtered-btn').onclick = () => exportAndClose(false);
    document.getElementById('excel-export-all-btn').onclick = () => exportAndClose(true);
    document.getElementById('excel-export-cancel-btn').onclick = () => modal.classList.add('hidden');
}

const TON_KHO_COLUMNS = [
    { key: 'select', label: 'Chọn (Checkbox)', default: true, locked: true },
    { key: 'ma_vach', label: 'Code + Lot + EXP', default: true },
    { key: 'ma_vt', label: 'Mã VT', default: true },
    { key: 'ten_vt', label: 'Tên VT', default: true },
    { key: 'lot', label: 'Lot', default: true },
    { key: 'date', label: 'Date', default: true },
    { key: 'ton_dau', label: 'Tồn Đầu', default: true },
    { key: 'nhap', label: 'Nhập', default: true },
    { key: 'xuat', label: 'Xuất', default: true },
    { key: 'ton_cuoi', label: 'Tồn Cuối', default: true },
    { key: 'tinh_trang', label: 'Tình Trạng', default: true },
    { key: 'tray', label: 'Tray', default: true },
    { key: 'nganh', label: 'Ngành', default: false },
    { key: 'phu_trach', label: 'Phụ Trách', default: false },
    { key: 'note', label: 'Ghi Chú', default: true }
];

export function getTonKhoColumnVisibility() {
    try {
        const stored = localStorage.getItem('tonKhoColumnVisibility');
        if (stored) {
            const parsed = JSON.parse(stored);
            const visibility = {};
            TON_KHO_COLUMNS.forEach(col => {
                visibility[col.key] = parsed[col.key] !== undefined ? parsed[col.key] : col.default;
            });
            return visibility;
        }
    } catch (e) {
        console.error("Error reading column visibility:", e);
    }
    const defaultVis = {};
    TON_KHO_COLUMNS.forEach(col => {
        defaultVis[col.key] = col.default;
    });
    return defaultVis;
}

export function saveTonKhoColumnVisibility(visibility) {
    try {
        localStorage.setItem('tonKhoColumnVisibility', JSON.stringify(visibility));
    } catch (e) {
        console.error("Error saving column visibility:", e);
    }
}

export function applyTonKhoColumnState() {
    const table = document.getElementById('ton-kho-table') || document.querySelector('#view-ton-kho table');
    if (!table) return;

    const visibility = getTonKhoColumnVisibility();

    TON_KHO_COLUMNS.forEach(col => {
        if (col.locked) return;
        const isVisible = visibility[col.key] !== false;
        const thElements = table.querySelectorAll(`th[data-col="${col.key}"]`);
        const tdElements = table.querySelectorAll(`td[data-col="${col.key}"]`);

        thElements.forEach(el => el.classList.toggle('hidden', !isVisible));
        tdElements.forEach(el => el.classList.toggle('hidden', !isVisible));
    });

    const btn = document.getElementById('ton-kho-toggle-cols');
    if (btn) btn.remove();
}

export function updateSortButtonUI() {
    const state = viewStates['view-ton-kho'];
    if (!state) return;
    const currentSort = state.sortBy || 'ma_vach';
    const isAsc = state.sortAsc !== false;

    const table = document.getElementById('ton-kho-table') || document.querySelector('#view-ton-kho table');
    if (!table) return;

    table.querySelectorAll('.sort-btn').forEach(btn => {
        const sortKey = btn.dataset.sortKey;
        if (sortKey === currentSort) {
            if (isAsc) {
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

function initTonKhoColumnsModal() {
    const modal = document.getElementById('ton-kho-columns-modal');
    const openBtn = document.getElementById('ton-kho-btn-columns');
    const closeBtn = document.getElementById('ton-kho-columns-modal-close');
    const cancelBtn = document.getElementById('ton-kho-columns-cancel-btn');
    const applyBtn = document.getElementById('ton-kho-columns-apply-btn');
    const selectAllBtn = document.getElementById('ton-kho-columns-select-all');
    const resetDefaultBtn = document.getElementById('ton-kho-columns-reset-default');
    const listContainer = document.getElementById('ton-kho-columns-checkbox-list');

    if (!modal || !openBtn) return;

    const renderCheckboxes = (visibility) => {
        if (!listContainer) return;
        listContainer.innerHTML = TON_KHO_COLUMNS.filter(c => !c.locked).map(col => `
            <label class="flex items-center gap-2 p-2 rounded hover:bg-gray-100 cursor-pointer border border-transparent hover:border-gray-200 transition-all select-none">
                <input type="checkbox" data-col-key="${col.key}" ${visibility[col.key] !== false ? 'checked' : ''} class="w-4 h-4 text-indigo-600 rounded border-gray-300 focus:ring-indigo-500 cursor-pointer">
                <span class="font-medium text-gray-800">${col.label}</span>
            </label>
        `).join('');
    };

    openBtn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const currentVis = getTonKhoColumnVisibility();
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
            TON_KHO_COLUMNS.forEach(c => defaults[c.key] = c.default);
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
            TON_KHO_COLUMNS.filter(c => c.locked).forEach(c => {
                newVis[c.key] = true;
            });
            saveTonKhoColumnVisibility(newVis);
            applyTonKhoColumnState();
            closeModal();
            showToast('Đã lưu cấu hình cột hiển thị!', 'success');
        };
    }
}

export function getTonKhoColumnOrder() {
    const userKey = currentUser?.gmail || currentUser?.ho_ten || 'default';
    try {
        const stored = localStorage.getItem('tonKhoColOrder_' + userKey);
        if (stored) {
            const parsed = JSON.parse(stored);
            if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
    } catch (e) {
        console.error("Error reading col order:", e);
    }
    return null;
}

export function saveTonKhoColumnOrder(colOrder) {
    const userKey = currentUser?.gmail || currentUser?.ho_ten || 'default';
    try {
        localStorage.setItem('tonKhoColOrder_' + userKey, JSON.stringify(colOrder));
    } catch (e) {
        console.error("Error saving col order:", e);
    }
}

export function reorderTableBodyCells(table, colOrder) {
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

        // Always keep select first
        if (cellsMap['select']) {
            tr.appendChild(cellsMap['select']);
        }

        colOrder.forEach(colKey => {
            if (colKey !== 'select' && cellsMap[colKey]) {
                tr.appendChild(cellsMap[colKey]);
            }
        });
    });
}

export function applyTonKhoColumnOrder(table) {
    if (!table) table = document.getElementById('ton-kho-table') || document.querySelector('#view-ton-kho table');
    if (!table) return;

    const colOrder = getTonKhoColumnOrder();
    if (!colOrder) return;

    const theadTr = table.querySelector('thead tr');
    if (theadTr) {
        const thsMap = {};
        theadTr.querySelectorAll('th').forEach(th => {
            if (th.dataset.col) thsMap[th.dataset.col] = th;
        });

        // Always keep select column first
        if (thsMap['select']) {
            theadTr.appendChild(thsMap['select']);
        }

        colOrder.forEach(colKey => {
            if (colKey !== 'select' && thsMap[colKey]) {
                theadTr.appendChild(thsMap[colKey]);
            }
        });
    }

    reorderTableBodyCells(table, colOrder);
}

export function initSortableColumns(table) {
    if (!table || typeof Sortable === 'undefined') return;
    const theadTr = table.querySelector('thead tr');
    if (!theadTr) return;

    if (theadTr._sortableInstance) {
        theadTr._sortableInstance.destroy();
    }

    theadTr._sortableInstance = Sortable.create(theadTr, {
        animation: 200,
        draggable: 'th:not(.no-drag):not([data-col="select"])',
        filter: '.col-resizer, .filter-btn, .sort-btn, input, .no-drag, [data-col="select"]',
        preventOnFilter: false,
        ghostClass: 'sortable-ghost',
        chosenClass: 'sortable-chosen',
        dragClass: 'sortable-drag',
        onEnd: function () {
            const colOrder = Array.from(theadTr.querySelectorAll('th')).map(th => th.dataset.col).filter(Boolean);
            saveTonKhoColumnOrder(colOrder);
            reorderTableBodyCells(table, colOrder);
            showToast('Đã lưu thứ tự cột cho tài khoản ' + (currentUser?.ho_ten || ''), 'success');
        }
    });
}

export function initTonKhoView() {
    const viewContainer = document.getElementById('view-ton-kho');
    const role = currentUser?.phan_quyen;
    const isAdminOrUser = role === 'Admin' || role === 'User';
    viewContainer.querySelectorAll('.tk-admin-only').forEach(el => el.classList.toggle('hidden', !isAdminOrUser));
    
    const table = document.getElementById('ton-kho-table');
    applyTonKhoColumnOrder(table);
    initTonKhoColumnsModal();
    applyTonKhoColumnState();
    updateSortButtonUI();
    initResizableTable(table, 'ton_kho_col_widths');
    initSortableColumns(table);

    const searchInput = document.getElementById('ton-kho-search');
    if (searchInput) {
        searchInput.addEventListener('input', debounce(() => {
            viewStates['view-ton-kho'].searchTerm = searchInput.value;
            updateFilterButtonTexts('ton-kho');
            fetchTonKho(1);
        }, 500));
    }
    
    if (viewContainer) {
        viewContainer.addEventListener('click', e => {
            const filterBtn = e.target.closest('.filter-btn');
            if (filterBtn) {
                e.stopPropagation();
                openTonKhoFilterPopover(filterBtn, 'view-ton-kho');
                return;
            }

            const sortBtn = e.target.closest('.sort-btn');
            if (sortBtn) {
                e.stopPropagation();
                const sortKey = sortBtn.dataset.sortKey;
                if (!sortKey) return;

                const state = viewStates['view-ton-kho'];
                if (state.sortBy === sortKey) {
                    if (state.sortAsc === true) {
                        state.sortAsc = false;
                    } else {
                        state.sortBy = 'ma_vach';
                        state.sortAsc = true;
                    }
                } else {
                    state.sortBy = sortKey;
                    state.sortAsc = true;
                }
                updateSortButtonUI();
                fetchTonKho(1);
                return;
            }
        });
    }

    const toggleAvailableBtn = document.getElementById('ton-kho-toggle-available');
    const toggleAllBtn = document.getElementById('ton-kho-toggle-all');
    const state = viewStates['view-ton-kho'];

    const handleToggleClick = (e) => {
        const mode = e.currentTarget.dataset.stockMode;
        if (state.stockAvailability !== mode) {
            state.stockAvailability = mode;
            sessionStorage.setItem('tonKhoStockAvailability', mode);
            updateTonKhoToggleUI();
            fetchTonKho(1);
        }
    };
    
    if (toggleAvailableBtn) toggleAvailableBtn.addEventListener('click', handleToggleClick);
    if (toggleAllBtn) toggleAllBtn.addEventListener('click', handleToggleClick);
    
    state.stockAvailability = sessionStorage.getItem('tonKhoStockAvailability') || 'available';
    updateTonKhoToggleUI();

    // --- TREE VIEW (NHÁNH LOT) CONTROLS ---
    function updateTonKhoViewModeUI() {
        const mode = state.viewMode || localStorage.getItem('tonKhoViewMode') || 'tree';
        state.viewMode = mode;
        const btnTree = document.getElementById('ton-kho-mode-tree');
        const btnFlat = document.getElementById('ton-kho-mode-flat');
        const btnToggleAll = document.getElementById('ton-kho-btn-toggle-all-branches');

        if (btnTree && btnFlat) {
            if (mode === 'tree') {
                btnTree.className = 'px-3 py-1 rounded-full font-bold transition-all bg-teal-700 text-white shadow-sm flex items-center gap-1';
                btnFlat.className = 'px-3 py-1 rounded-full font-medium transition-all text-teal-800 hover:text-black flex items-center gap-1';
                if (btnToggleAll) btnToggleAll.classList.remove('hidden');
            } else {
                btnFlat.className = 'px-3 py-1 rounded-full font-bold transition-all bg-teal-700 text-white shadow-sm flex items-center gap-1';
                btnTree.className = 'px-3 py-1 rounded-full font-medium transition-all text-teal-800 hover:text-black flex items-center gap-1';
                if (btnToggleAll) btnToggleAll.classList.add('hidden');
            }
        }
    }

    const btnModeTree = document.getElementById('ton-kho-mode-tree');
    if (btnModeTree) {
        btnModeTree.addEventListener('click', () => {
            if (state.viewMode !== 'tree') {
                state.viewMode = 'tree';
                localStorage.setItem('tonKhoViewMode', 'tree');
                updateTonKhoViewModeUI();
                renderTonKhoTable(cache.tonKhoList || []);
            }
        });
    }

    const btnModeFlat = document.getElementById('ton-kho-mode-flat');
    if (btnModeFlat) {
        btnModeFlat.addEventListener('click', () => {
            if (state.viewMode !== 'flat') {
                state.viewMode = 'flat';
                localStorage.setItem('tonKhoViewMode', 'flat');
                updateTonKhoViewModeUI();
                renderTonKhoTable(cache.tonKhoList || []);
            }
        });
    }

    const btnToggleAllBranches = document.getElementById('ton-kho-btn-toggle-all-branches');
    if (btnToggleAllBranches) {
        btnToggleAllBranches.addEventListener('click', () => {
            isAllBranchesExpanded = !isAllBranchesExpanded;
            tonKhoTreeExpanded.clear();
            tonKhoTreeCollapsed.clear();

            const allChildRows = document.querySelectorAll('tr.ton-kho-child-row');
            const allChevronIcons = document.querySelectorAll('.tree-chevron-icon');
            const toggleText = document.getElementById('ton-kho-toggle-all-text');
            const toggleIcon = document.getElementById('ton-kho-toggle-all-icon');

            if (isAllBranchesExpanded) {
                allChildRows.forEach(r => r.classList.remove('hidden'));
                allChevronIcons.forEach(icon => icon.classList.add('is-open'));
                if (toggleText) toggleText.textContent = 'Thu gọn tất cả';
                if (toggleIcon) toggleIcon.style.transform = 'rotate(180deg)';
            } else {
                allChildRows.forEach(r => r.classList.add('hidden'));
                allChevronIcons.forEach(icon => icon.classList.remove('is-open'));
                if (toggleText) toggleText.textContent = 'Mở tất cả';
                if (toggleIcon) toggleIcon.style.transform = 'rotate(0deg)';
            }
        });
    }

    updateTonKhoViewModeUI();
    // --- END TREE VIEW CONTROLS ---

    const resetFiltersBtn = document.getElementById('ton-kho-reset-filters');
    if (resetFiltersBtn) {
        resetFiltersBtn.addEventListener('click', () => {
            const searchInput = document.getElementById('ton-kho-search');
            if (searchInput) searchInput.value = '';
            state.searchTerm = '';
            state.filters = { ma_vach: [], ma_vt: [], ten_vt: [], lot: [], date: [], ton_dau: [], nhap: [], xuat: [], ton_cuoi: [], tinh_trang: [], tray: [], nganh: [], phu_trach: [], note: [] };
            updateFilterButtonTexts('ton-kho');
            const dateToInput = document.getElementById('ton-kho-date-to');
            if (dateToInput) dateToInput.value = '';
            state.dateTo = '';
            
            state.stockAvailability = 'available';
            sessionStorage.setItem('tonKhoStockAvailability', 'available');
            updateTonKhoToggleUI();
            fetchTonKho(1);
        });
    }

    const dateToInput = document.getElementById('ton-kho-date-to');
    if (dateToInput) {
        dateToInput.addEventListener('change', (e) => {
            viewStates['view-ton-kho'].dateTo = e.target.value;
            fetchTonKho(1);
        });
    }

    const tableBody = document.getElementById('ton-kho-table-body');
    if (tableBody) {
        tableBody.addEventListener('click', async e => {
            // 1. Group Select Checkbox
            const groupSelectCb = e.target.closest('.ton-kho-group-select');
            if (groupSelectCb) {
                e.stopPropagation();
                const maVt = groupSelectCb.dataset.groupMavt;
                const isChecked = groupSelectCb.checked;
                const childRows = tableBody.querySelectorAll(`tr.ton-kho-child-row[data-parent-mavt="${CSS.escape(maVt)}"]`);
                childRows.forEach(row => {
                    const rowId = row.dataset.id;
                    const cb = row.querySelector('.ton-kho-select-row');
                    if (cb) cb.checked = isChecked;
                    row.classList.toggle('bg-blue-100', isChecked);
                    if (isChecked) {
                        state.selected.add(rowId);
                    } else {
                        state.selected.delete(rowId);
                    }
                });
                groupSelectCb.indeterminate = false;
                updateTonKhoActionButtonsState();
                updateTonKhoSelectionInfo();
                return;
            }

            // 2. Group Expand / Collapse Toggle
            const groupRow = e.target.closest('.ton-kho-group-header');
            if (groupRow && (e.target.closest('.ton-kho-group-toggle') || e.target.closest('td[data-col="ma_vach"]') || (!e.target.closest('button') && !e.target.closest('a') && !e.target.closest('input')))) {
                e.stopPropagation();
                const maVt = groupRow.dataset.groupMavt;
                if (!maVt) return;

                const isOpen = isTonKhoGroupOpen(maVt);
                const chevron = groupRow.querySelector('.tree-chevron-icon');
                const childRows = tableBody.querySelectorAll(`tr.ton-kho-child-row[data-parent-mavt="${CSS.escape(maVt)}"]`);

                if (isOpen) {
                    if (isAllBranchesExpanded) {
                        tonKhoTreeCollapsed.add(maVt);
                    } else {
                        tonKhoTreeExpanded.delete(maVt);
                    }
                    if (chevron) chevron.classList.remove('is-open');
                    childRows.forEach(r => r.classList.add('hidden'));
                } else {
                    if (isAllBranchesExpanded) {
                        tonKhoTreeCollapsed.delete(maVt);
                    } else {
                        tonKhoTreeExpanded.add(maVt);
                    }
                    if (chevron) chevron.classList.add('is-open');
                    childRows.forEach(r => r.classList.remove('hidden'));
                }
                return;
            }

            // Copy Mã VT
            const copyBtn = e.target.closest('.ton-kho-copy-ma-vt-btn');
            if (copyBtn) {
                e.stopPropagation();
                const maVt = copyBtn.dataset.maVt;
                navigator.clipboard.writeText(maVt).then(() => {
                    showToast(`Đã copy mã VT: ${maVt}`, 'success');
                });
                return;
            }

            // Copy LOT
            const copyLotBtn = e.target.closest('.ton-kho-copy-lot-btn');
            if (copyLotBtn) {
                e.stopPropagation();
                const lot = copyLotBtn.dataset.lot;
                navigator.clipboard.writeText(lot).then(() => {
                    showToast(`Đã copy LOT: ${lot}`, 'success');
                });
                return;
            }

            // Xem thẻ kho (Cửa sổ Chi Tiết -> Lọc Mã VT)
            const viewDetailsBtn = e.target.closest('.ton-kho-view-details-btn');
            if (viewDetailsBtn) {
                e.stopPropagation();
                const ma_vt = viewDetailsBtn.dataset.maVt;
                if (!ma_vt) return;

                const chiTietState = viewStates['view-chi-tiet'];
                chiTietState.searchTerm = '';
                chiTietState.currentPage = 1;
                chiTietState.filters = { from_date: '', to_date: '', ma_kho: [], ma_nx: [], ma_vt: [ma_vt], lot: [], nganh: [], phu_trach: [] };
                
                await showView('view-chi-tiet');
                updateFilterButtonTexts('chi-tiet');
                fetchChiTiet(1);
                return;
            }

            // Xem chi tiết LOT (Cửa sổ Chi Tiết -> Lọc Mã VT + LOT)
            const viewLotDetailsBtn = e.target.closest('.ton-kho-view-lot-details-btn');
            if (viewLotDetailsBtn) {
                e.stopPropagation();
                const ma_vt = viewLotDetailsBtn.dataset.maVt;
                const lot = viewLotDetailsBtn.dataset.lot;
                if (!ma_vt) return;

                const chiTietState = viewStates['view-chi-tiet'];
                chiTietState.searchTerm = '';
                chiTietState.currentPage = 1;
                chiTietState.filters = { 
                    from_date: '', to_date: '', ma_kho: [], ma_nx: [], 
                    ma_vt: [ma_vt], 
                    lot: lot ? [lot] : [], 
                    nganh: [], phu_trach: [] 
                };
                
                await showView('view-chi-tiet');
                updateFilterButtonTexts('chi-tiet');
                fetchChiTiet(1);
                return;
            }

            // In nhãn tồn kho
            const printBtn = e.target.closest('.ton-kho-print-label-btn');
            if (printBtn) {
                e.stopPropagation();
                handleTonKhoPrintIndividual(printBtn.dataset.maVach);
                return;
            }

            const row = e.target.closest('tr');
            if (!row || !row.dataset.id) return;
            const id = row.dataset.id;
            
            if (e.target.closest('.ma-vach-cell')) {
                const { data } = await sb.from('ton_kho').select('*').eq('ma_vach', id).single();
                if(data) openTonKhoModal(data, 'view');
                return;
            }

            const checkbox = row.querySelector('.ton-kho-select-row');
            if (checkbox) {
                if (e.target.type !== 'checkbox') {
                    checkbox.checked = !checkbox.checked;
                }
                
                viewStates['view-ton-kho'].selected[checkbox.checked ? 'add' : 'delete'](id);
                row.classList.toggle('bg-blue-100', checkbox.checked);

                // Update parent group checkbox state if in tree mode
                const parentMavt = row.dataset.parentMavt;
                if (parentMavt) {
                    const parentGroupRow = tableBody.querySelector(`tr.ton-kho-group-header[data-group-mavt="${CSS.escape(parentMavt)}"]`);
                    const parentCb = parentGroupRow?.querySelector('.ton-kho-group-select');
                    if (parentCb) {
                        const siblingRows = tableBody.querySelectorAll(`tr.ton-kho-child-row[data-parent-mavt="${CSS.escape(parentMavt)}"]`);
                        const allChecked = Array.from(siblingRows).every(r => r.querySelector('.ton-kho-select-row')?.checked);
                        const someChecked = !allChecked && Array.from(siblingRows).some(r => r.querySelector('.ton-kho-select-row')?.checked);
                        parentCb.checked = allChecked;
                        parentCb.indeterminate = someChecked;
                    }
                }

                updateTonKhoActionButtonsState();
                updateTonKhoSelectionInfo();
            }
        });
    }

    const selectAllCb = document.getElementById('ton-kho-select-all');
    if (selectAllCb) {
        selectAllCb.addEventListener('click', (e) => {
        const isChecked = e.target.checked;
        document.querySelectorAll('.ton-kho-select-row').forEach(cb => {
            if(cb.checked !== isChecked) {
                 const row = cb.closest('tr');
                 const id = row.dataset.id;
                 viewStates['view-ton-kho'].selected[isChecked ? 'add' : 'delete'](id);
                 row.classList.toggle('bg-blue-100', isChecked);
                 cb.checked = isChecked;
            }
        });
        document.querySelectorAll('.ton-kho-group-select').forEach(cb => {
            cb.checked = isChecked;
            cb.indeterminate = false;
        });
        updateTonKhoActionButtonsState();
        updateTonKhoSelectionInfo();
    });
    }
    
    const btnAdd = document.getElementById('ton-kho-btn-add');
    if (btnAdd) btnAdd.addEventListener('click', () => openTonKhoModal(null, 'add'));

    const btnExcelImport = document.getElementById('ton-kho-btn-excel-import');
    if (btnExcelImport) btnExcelImport.addEventListener('click', openTonKhoExcelModal);

    const switchExcelBtn = document.getElementById('ton-kho-modal-switch-excel-btn');
    if (switchExcelBtn) {
        switchExcelBtn.addEventListener('click', () => {
            const singleModal = document.getElementById('ton-kho-modal');
            if (singleModal) singleModal.classList.add('hidden');
            openTonKhoExcelModal();
        });
    }
    initTonKhoExcelModalEvents();
    
    const btnEdit = document.getElementById('ton-kho-btn-edit');
    if (btnEdit) {
        btnEdit.addEventListener('click', async () => {
            const ma_vach = [...viewStates['view-ton-kho'].selected][0];
            const { data } = await sb.from('ton_kho').select('*').eq('ma_vach', ma_vach).single();
            if(data) openTonKhoModal(data, 'edit');
        });
    }

    const btnDelete = document.getElementById('ton-kho-btn-delete');
    if (btnDelete) btnDelete.addEventListener('click', handleDeleteMultipleTonKho);

    const btnExcel = document.getElementById('ton-kho-btn-excel');
    if (btnExcel) btnExcel.addEventListener('click', handleTonKhoExcelExport);

    const btnBaoCao = document.getElementById('ton-kho-btn-bao-cao');
    if (btnBaoCao) btnBaoCao.addEventListener('click', () => openBaoCaoTonKhoModal('ton-kho'));

    const formTonKho = document.getElementById('ton-kho-form');
    if (formTonKho) formTonKho.addEventListener('submit', handleSaveTonKho);
    
    const closeModalForce = () => {
        initialTonKhoFormData = null;
        const modal = document.getElementById('ton-kho-modal');
        if (modal) modal.classList.add('hidden');
    };

    const requestCloseTonKhoModal = async () => {
        if (hasTonKhoFormChanges()) {
            const confirmed = await showConfirm('Bạn có chắc muốn đóng? Mọi thay đổi chưa lưu sẽ bị mất.');
            if (!confirmed) return;
        }
        closeModalForce();
    };
    
    const cancelBtn = document.getElementById('cancel-ton-kho-btn');
    if (cancelBtn) cancelBtn.addEventListener('click', requestCloseTonKhoModal);
    
    const closeViewBtn = document.getElementById('close-ton-kho-view-btn');
    if (closeViewBtn) closeViewBtn.addEventListener('click', closeModalForce);

    const tonKhoModalEl = document.getElementById('ton-kho-modal');
    if (tonKhoModalEl) {
        tonKhoModalEl.addEventListener('click', (e) => {
            if (e.target === tonKhoModalEl) {
                if (currentTonKhoModalMode === 'view') closeModalForce();
                else requestCloseTonKhoModal();
            }
        });
    }

    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        const confirmModal = document.getElementById('confirm-modal');
        if (confirmModal && !confirmModal.classList.contains('hidden')) return;
        const tkModal = document.getElementById('ton-kho-modal');
        if (tkModal && !tkModal.classList.contains('hidden')) {
            e.preventDefault();
            if (currentTonKhoModalMode === 'view') closeModalForce();
            else requestCloseTonKhoModal();
        }
    });
    
    const tkModalMaVt = document.getElementById('ton-kho-modal-ma-vt');
    if (tkModalMaVt) {
        async function autoFillSanPhamFields(selectedMaVt) {
            if (!selectedMaVt) return;
            let sanPham = sanPhamLookupCache.get(selectedMaVt);
            if (!sanPham) {
                const { data } = await sb.from('san_pham')
                    .select('ma_vt, ten_vt, nganh, phu_trach')
                    .eq('ma_vt', selectedMaVt)
                    .maybeSingle();
                if (data) {
                    sanPham = data;
                    sanPhamLookupCache.set(selectedMaVt, data);
                }
            }

            const tenVtInput = document.getElementById('ton-kho-modal-ten-vt');
            const nganhInput = document.getElementById('ton-kho-modal-nganh');
            const phuTrachInput = document.getElementById('ton-kho-modal-phu-trach');
            
            if (tenVtInput) tenVtInput.value = sanPham?.ten_vt || '';
            if (nganhInput) nganhInput.value = sanPham?.nganh || '';
            if (phuTrachInput) phuTrachInput.value = sanPham?.phu_trach || '';
            updateGeneratedMaVach();
        }

        const handleMaVtInput = async () => {
            const inputValue = tkModalMaVt.value.trim();
            let query = sb.from('san_pham').select('ma_vt, ten_vt, nganh, phu_trach');
            
            if (inputValue) {
                query = query.or(`ma_vt.ilike.%${inputValue}%,ten_vt.ilike.%${inputValue}%`);
            }
            
            query = query.order('ma_vt', { ascending: true }).limit(50);
            
            const { data, error } = await query;
            if (error) {
                console.error("Lỗi tìm kiếm sản phẩm:", error);
                return;
            }

            if (data) {
                data.forEach(p => {
                    sanPhamLookupCache.set(p.ma_vt, p);
                });
            }

            openAutocomplete(tkModalMaVt, data || [], {
                valueKey: 'ma_vt',
                primaryTextKey: 'ma_vt',
                secondaryTextKey: 'ten_vt',
                width: '450px',
                onSelect: async (selectedValue) => {
                    tkModalMaVt.value = selectedValue;
                    await autoFillSanPhamFields(selectedValue);
                }
            });
        };
        
        tkModalMaVt.addEventListener('focus', handleMaVtInput);
        tkModalMaVt.addEventListener('input', debounce(handleMaVtInput, 200)); 
        
        tkModalMaVt.addEventListener('change', () => { 
            autoFillSanPhamFields(tkModalMaVt.value.trim());
        });
    }

    const lotInput = document.getElementById('ton-kho-modal-lot');
    if (lotInput) lotInput.addEventListener('input', updateGeneratedMaVach);

    const dateInput = document.getElementById('ton-kho-modal-date');
    if (dateInput) {
        dateInput.addEventListener('input', updateGeneratedMaVach);
        dateInput.addEventListener('change', (e) => {
            const input = e.target;
            const dateValue = parseDate(input.value);
            if (input.value && !dateValue) {
                showToast('Ngày không hợp lệ. Vui lòng nhập đúng dd/mm/yyyy.', 'error');
                input.classList.add('border-red-500');
                input.value = '';
                updateGeneratedMaVach();
            } else {
                input.classList.remove('border-red-500');
            }
            updateTinhTrangField();
        });
    }

    const itemsPerPageSelect = document.getElementById('ton-kho-items-per-page');
    if (itemsPerPageSelect) {
        itemsPerPageSelect.addEventListener('change', (e) => {
            viewStates['view-ton-kho'].itemsPerPage = parseInt(e.target.value, 10);
            fetchTonKho(1);
        });
    }

    const prevPageBtn = document.getElementById('ton-kho-prev-page');
    if (prevPageBtn) prevPageBtn.addEventListener('click', () => fetchTonKho(viewStates['view-ton-kho'].currentPage - 1));

    const nextPageBtn = document.getElementById('ton-kho-next-page');
    if (nextPageBtn) nextPageBtn.addEventListener('click', () => fetchTonKho(viewStates['view-ton-kho'].currentPage + 1));
    
    const pageInput = document.getElementById('ton-kho-page-input');
    if (pageInput) {
        const handlePageJump = () => {
            const state = viewStates['view-ton-kho'];
            let targetPage = parseInt(pageInput.value, 10);
            const totalPages = Math.ceil(state.totalFilteredCount / state.itemsPerPage);

            if (isNaN(targetPage) || targetPage < 1) targetPage = 1;
            else if (targetPage > totalPages && totalPages > 0) targetPage = totalPages;
            else if (totalPages === 0) targetPage = 1;
            
            pageInput.value = targetPage;
            if (targetPage !== state.currentPage) fetchTonKho(targetPage);
        };
        pageInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); handlePageJump(); e.target.blur(); }
        });
        pageInput.addEventListener('change', handlePageJump);
    }
}

async function handleTonKhoPrintIndividual(maVach) {
    const tk = cache.tonKhoList.find(t => t.ma_vach === maVach);
    if (!tk) return;

    const modal = document.getElementById('ton-kho-print-modal');
    const qtyInput = document.getElementById('ton-kho-print-custom-qty');
    const allBtn = document.getElementById('ton-kho-print-all-btn');
    const customBtn = document.getElementById('ton-kho-print-custom-btn');
    const cancelBtn = document.getElementById('ton-kho-print-cancel-btn');

    qtyInput.value = tk.ton_cuoi;
    modal.classList.remove('hidden');
    setTimeout(() => qtyInput.select(), 100);

    const doPrint = (qty) => {
        modal.classList.add('hidden');
        printSingleTonKhoLabel(tk, qty);
    };

    allBtn.onclick = () => doPrint(tk.ton_cuoi);
    customBtn.onclick = () => doPrint(qtyInput.value);
    qtyInput.onkeydown = (e) => { if (e.key === 'Enter') doPrint(qtyInput.value); };
    cancelBtn.onclick = () => modal.classList.add('hidden');
}

function printSingleTonKhoLabel(tk, sl) {
    const labelArea = document.getElementById('label-area');
    if (!labelArea) return;

    const logoUrl = "https://mondialbrand.com/wp-content/uploads/2024/01/Mau_thiet_ke_logo_thuong_hieu_cong_ty_JOHNSON-JOHNSON-3.jpg";
    const pad = (n) => n.toString().padStart(2, '0');
    const d = new Date();
    const formattedPrintTime = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;

    const ma_vt_len = (tk.ma_vt || '').length;
    const maVtFontSize = Math.min(36, Math.max(14, Math.floor(280 / ma_vt_len)));

    labelArea.innerHTML = `
        <div class="label-item">
            <div class="absolute inset-0 border border-black z-50 pointer-events-none"></div>
            
            <img src="${logoUrl}" class="absolute -top-4 left-1.5 w-40 h-auto object-contain z-0" alt="Logo">
            
            <div class="relative z-10 h-full flex flex-col">
                <div class="flex justify-between items-start border-b border-black pb-1 mb-2">
                    <div class="flex flex-col flex-grow overflow-hidden">
                        <div class="h-10 w-full"></div> 
                        <span class="font-black tracking-tight leading-none whitespace-nowrap text-black" style="font-size: ${maVtFontSize}px;">${tk.ma_vt}</span>
                    </div>
                    <div class="text-right text-xs leading-tight min-w-[50px] mt-1 bg-white uppercase">
                        <div>SL: <span class="font-bold text-base text-black">${sl}</span></div>
                        <div class="flex items-center justify-end gap-1 mt-0.5">
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3" viewBox="0 0 20 20" fill="currentColor">
                                <path fill-rule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clip-rule="evenodd" />
                            </svg>
                            <span class="font-bold text-sm text-black">${tk.tray || ''}</span>
                        </div>
                    </div>
                </div>
                
                <div class="grid grid-cols-2 font-bold mb-2 pb-1 border-b border-black border-dashed text-black">
                    <div class="text-left whitespace-nowrap overflow-hidden text-ellipsis pr-1 text-lg">LOT: ${tk.lot || ''}</div>
                    <div class="text-right whitespace-nowrap overflow-hidden text-ellipsis pl-1 text-xs mt-1">DATE: ${tk.date || ''}</div>
                </div>
                
                <!-- Ô Tên vật tư: Giảm xuống h-6 (~1.1-1.2 lần font), giới hạn 2 dòng, căn giữa dọc -->
                <div class="flex items-center text-left text-black h-6 mb-1">
                    <div class="text-sm font-semibold leading-tight line-clamp-2 overflow-hidden">
                        ${tk.ten_vt}
                    </div>
                </div>
                
                <!-- Nội dung (Hàng Mẫu): Tối đa 4 dòng, tự động co dãn nhưng giới hạn 4 dòng -->
                <div class="mt-1 pt-1 text-black border-t border-black line-clamp-4 overflow-hidden text-center flex flex-col justify-center items-center text-[11px] font-bold not-italic flex-grow mb-2">
                    <div class="w-full flex flex-col justify-center items-center gap-1.5 mt-1.5 text-black">
                        <div class="text-[9.8px] font-black uppercase tracking-tight leading-none whitespace-nowrap">HÀNG MẪU KHÔNG BÁN - KHÔNG DÙNG TRÊN NGƯỜI</div>
                        <div class="text-[9.8px] font-black uppercase tracking-tight leading-none whitespace-nowrap mt-0.5">SAMPLE NOT FOR SALE - NOT FOR HUMAN USE</div>
                    </div>
                </div>

                <!-- Thời gian in & Text ghép -->
                <div class="absolute bottom-1 left-2 right-2 flex justify-between items-end text-[10px] italic text-black">
                    <span>1/1</span>
                    <span>${formattedPrintTime}</span>
                </div>
            </div>
        </div>
    `;

    document.body.classList.add('printing-labels');
    window.print();
    document.body.classList.remove('printing-labels');
    labelArea.innerHTML = '';
}

// ============================================================================
// NHẬP TỒN KHO HÀNG LOẠT KIỂU EXCEL (HỖ TRỢ DÁN TRỰC TIẾP & TỰ TẠO MÃ VT MỚI)
// ============================================================================

const TK_EXCEL_FIELDS = [
    'ma_vt', 'ten_vt', 'lot', 'date', 'ton_dau',
    'quy_cach', 'dong_goi', 'quy_cach_nho', 'dong_goi_nho', 'tray', 'nganh', 'phu_trach',
    'tinh_trang', 'note'
];

const TK_EXCEL_PACKAGING_PRESETS = [
    'Hộp', 'Thùng', 'Kiện', 'Khay', 'Lốc', 'Bao', 'Bọc',
    'Gói', 'Túi', 'Bịch', 'Vỉ', 'Tép', 'Típ', 'Ống', 'Chai', 'Lọ', 'Hũ', 'Lon', 'Can', 'Bình',
    'Cái', 'Chiếc', 'Cây', 'Thanh', 'Que', 'Kim', 'Sợi', 'Dây', 'Đôi', 'Cặp', 'Bộ', 'Set', 'Kit', 'Máy', 'Đầu',
    'Miếng', 'Tấm', 'Tờ', 'Cuốn', 'Quyển', 'Sấp', 'Xấp', 'Tập', 'Cuộn',
    'Viên', 'Hạt', 'Cục', 'Xi-lanh', 'Mét', 'Kg', 'Gram', 'Lít', 'ml'
];

const tkExcelState = {
    eventsBound: false,
    spByKey: new Map(),           // UPPER(ma_vt) -> { ma_vt, ten_vt, nganh, phu_trach, dong_goi, quy_cach }
    nganhOwnerMap: new Map(),     // lower(nganh) -> { nganh, phu_trach }
    dongGoiList: [...TK_EXCEL_PACKAGING_PRESETS],
    nganhList: [],
    phuTrachList: [],
    existingMaVachSet: new Set(), // ma_vach already in public.ton_kho
    checkedMaVachSet: new Set(),  // ma_vach already queried from DB
    isSaving: false,
    dropdown: {
        el: null,
        input: null,
        field: null,
        items: [],
        activeIdx: -1
    },
    fillHandle: {
        el: null,
        td: null,
        input: null,
        isDragging: false
    }
};

function normalizeTkExcelDate(val) {
    if (val === null || val === undefined) return '';
    const str = String(val).trim();
    if (!str) return '';

    // Excel serial date (e.g. 40000 - 70000)
    if (/^\d{5}$/.test(str)) {
        const num = parseInt(str, 10);
        if (num >= 20000 && num <= 80000) {
            const excelEpoch = new Date(1899, 11, 30);
            const target = new Date(excelEpoch.getTime() + num * 86400000);
            if (!isNaN(target.getTime())) {
                const d = String(target.getDate()).padStart(2, '0');
                const m = String(target.getMonth() + 1).padStart(2, '0');
                const y = target.getFullYear();
                return `${d}/${m}/${y}`;
            }
        }
    }

    // YYYY-MM-DD / YYYY/MM/DD / YYYY.MM.DD (with optional time suffix)
    const ymd = str.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/);
    if (ymd) {
        const y = ymd[1];
        const m = String(ymd[2]).padStart(2, '0');
        const d = String(ymd[3]).padStart(2, '0');
        return `${d}/${m}/${y}`;
    }

    // DD/MM/YYYY / D/M/YYYY / DD.MM.YYYY / DD-MM-YYYY
    const dmy = str.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
    if (dmy) {
        const d = String(dmy[1]).padStart(2, '0');
        const m = String(dmy[2]).padStart(2, '0');
        const y = dmy[3];
        return `${d}/${m}/${y}`;
    }

    // DD/MM/YY / D/M/YY
    const dmyShort = str.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2})$/);
    if (dmyShort) {
        const d = String(dmyShort[1]).padStart(2, '0');
        const m = String(dmyShort[2]).padStart(2, '0');
        const y = `20${dmyShort[3]}`;
        return `${d}/${m}/${y}`;
    }

    return str;
}

function buildTkExcelMaVach(maVt, lot, dateStr) {
    const cleanMaVt = String(maVt || '').trim();
    const cleanLot = String(lot || '').trim();
    const cleanDate = String(dateStr || '').trim();
    const parts = cleanDate.split('/');
    const formattedDate = parts.length === 3 ? `${parts[0]}.${parts[1]}.${parts[2]}` : cleanDate;
    return [cleanMaVt, cleanLot, formattedDate].filter(Boolean).join('');
}

function computeTkExcelTinhTrang(dateStr) {
    const dateValue = parseDate(dateStr);
    if (!dateValue) return { value: 'Còn sử dụng', locked: false };

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const threeMonthsFromNow = new Date();
    threeMonthsFromNow.setMonth(threeMonthsFromNow.getMonth() + 3);

    if (dateValue <= today) {
        return { value: 'Hết hạn sử dụng', locked: true };
    }
    if (dateValue > today && dateValue <= threeMonthsFromNow) {
        return { value: 'Cận date', locked: true };
    }
    return { value: 'Còn sử dụng', locked: false };
}

function parseExcelClipboardTSV(text) {
    const rows = [];
    let currentRow = [];
    let currentCell = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (inQuotes) {
            if (ch === '"') {
                if (text[i + 1] === '"') {
                    currentCell += '"';
                    i++;
                } else {
                    inQuotes = false;
                }
            } else {
                currentCell += ch;
            }
        } else {
            if (ch === '"' && currentCell === '') {
                inQuotes = true;
            } else if (ch === '\t') {
                currentRow.push(currentCell);
                currentCell = '';
            } else if (ch === '\r') {
                if (text[i + 1] === '\n') i++;
                currentRow.push(currentCell);
                rows.push(currentRow);
                currentRow = [];
                currentCell = '';
            } else if (ch === '\n') {
                currentRow.push(currentCell);
                rows.push(currentRow);
                currentRow = [];
                currentCell = '';
            } else {
                currentCell += ch;
            }
        }
    }
    if (currentCell !== '' || currentRow.length > 0) {
        currentRow.push(currentCell);
        rows.push(currentRow);
    }

    // Trim trailing completely empty rows
    while (rows.length > 0 && rows[rows.length - 1].every(c => String(c || '').trim() === '')) {
        rows.pop();
    }
    return rows;
}

function normalizeHeaderToken(raw) {
    return String(raw || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/[*()[\]:]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function detectTkExcelHeaderMapping(firstRowCells) {
    const aliasToField = {
        'ma vt': 'ma_vt', 'mavt': 'ma_vt', 'ma vat tu': 'ma_vt', 'ma sp': 'ma_vt', 'masp': 'ma_vt',
        'ma san pham': 'ma_vt', 'ma hang': 'ma_vt', 'code': 'ma_vt', 'item code': 'ma_vt', 'sku': 'ma_vt',

        'ten vt': 'ten_vt', 'tenvt': 'ten_vt', 'ten vat tu': 'ten_vt', 'ten sp': 'ten_vt', 'tensp': 'ten_vt',
        'ten san pham': 'ten_vt', 'ten hang': 'ten_vt', 'name': 'ten_vt', 'description': 'ten_vt',

        'lot': 'lot', 'so lo': 'lot', 'lo': 'lot', 'batch': 'lot', 'ma lo': 'lot',

        'date': 'date', 'exp': 'date', 'hsd': 'date', 'han su dung': 'date', 'han dung': 'date',
        'ngay het han': 'date', 'expiry': 'date', 'date dd/mm/yyyy': 'date', 'date dd/mm/yy': 'date',

        'ton dau': 'ton_dau', 'dau': 'ton_dau', 'ton': 'ton_dau', 'sl': 'ton_dau', 'so luong': 'ton_dau',
        'qty': 'ton_dau', 'quantity': 'ton_dau', 'ton cuoi': 'ton_dau',

        'quy cach': 'quy_cach', 'qc': 'quy_cach', 'sl/hop': 'quy_cach', 'sl/thung': 'quy_cach',
        'dinh muc': 'quy_cach', 'pack size': 'quy_cach', 'quy cach dong goi': 'quy_cach',

        'dong goi': 'dong_goi', 'dvt': 'dong_goi', 'don vi': 'dong_goi', 'don vi tinh': 'dong_goi',
        'unit': 'dong_goi', 'packaging': 'dong_goi', 'quy cach goi': 'dong_goi',

        'quy cach nho': 'quy_cach_nho', 'qc nho': 'quy_cach_nho', 'ea nho': 'quy_cach_nho', 'sl/hop con': 'quy_cach_nho',
        'dong goi nho': 'dong_goi_nho', 'dg nho': 'dong_goi_nho', 'dvt nho': 'dong_goi_nho',

        'tray': 'tray', 'vi tri': 'tray', 'ke': 'tray', 'location': 'tray', 'loc': 'tray', 'bin': 'tray',

        'nganh': 'nganh', 'nganh hang': 'nganh', 'category': 'nganh', 'bu': 'nganh',

        'phu trach': 'phu_trach', 'nguoi phu trach': 'phu_trach', 'pic': 'phu_trach', 'owner': 'phu_trach',

        'tinh trang': 'tinh_trang', 't.trang': 'tinh_trang', 'trang thai': 'tinh_trang', 'status': 'tinh_trang',

        'ghi chu': 'note', 'note': 'note', 'notes': 'note', 'remark': 'note'
    };

    const mapped = firstRowCells.map(cell => {
        const token = normalizeHeaderToken(cell);
        return aliasToField[token] || null;
    });

    const matchCount = mapped.filter(Boolean).length;
    if (matchCount >= 2) {
        return mapped;
    }
    return null;
}

async function loadTkExcelMasterData() {
    tkExcelState.spByKey.clear();
    tkExcelState.nganhOwnerMap.clear();
    tkExcelState.existingMaVachSet.clear();
    tkExcelState.checkedMaVachSet.clear();

    const dongGoiList = [...TK_EXCEL_PACKAGING_PRESETS];
    const dongGoiSeen = new Set(dongGoiList.map(v => v.toLowerCase()));
    const addDongGoi = (val) => {
        const clean = String(val || '').trim();
        if (!clean) return;
        const k = clean.toLowerCase();
        if (dongGoiSeen.has(k)) return;
        dongGoiSeen.add(k);
        dongGoiList.push(clean);
    };
    const nganhSet = new Set();
    const phuTrachSet = new Set((cache.userList || []).map(u => u.ho_ten).filter(Boolean));
    if (currentUser?.ho_ten) phuTrachSet.add(currentUser.ho_ten);

    const pageSize = 1000;
    let from = 0;
    while (true) {
        const { data, error } = await sb
            .from('san_pham')
            .select('ma_vt, ten_vt, nganh, phu_trach, dong_goi, quy_cach, dong_goi_nho, quy_cach_nho')
            .order('ma_vt', { ascending: true })
            .range(from, from + pageSize - 1);

        if (error) {
            console.error('Lỗi tải danh mục sản phẩm cho bảng Excel:', error);
            break;
        }
        if (!data || data.length === 0) break;

        data.forEach(sp => {
            if (!sp.ma_vt) return;
            const key = String(sp.ma_vt).trim().toUpperCase();
            const normalizedSp = {
                ma_vt: String(sp.ma_vt).trim(),
                ten_vt: sp.ten_vt ? String(sp.ten_vt).trim() : '',
                nganh: sp.nganh ? String(sp.nganh).trim() : '',
                phu_trach: sp.phu_trach ? String(sp.phu_trach).trim() : '',
                dong_goi: (sp.dong_goi !== null && sp.dong_goi !== undefined && String(sp.dong_goi).trim() !== '') ? String(sp.dong_goi).trim() : '',
                quy_cach: (sp.quy_cach !== null && sp.quy_cach !== undefined && String(sp.quy_cach).trim() !== '' && Number(sp.quy_cach) > 0) ? Number(sp.quy_cach) : null,
                dong_goi_nho: (sp.dong_goi_nho !== null && sp.dong_goi_nho !== undefined && String(sp.dong_goi_nho).trim() !== '') ? String(sp.dong_goi_nho).trim() : '',
                quy_cach_nho: (sp.quy_cach_nho !== null && sp.quy_cach_nho !== undefined && String(sp.quy_cach_nho).trim() !== '' && Number(sp.quy_cach_nho) > 0) ? Number(sp.quy_cach_nho) : null
            };
            tkExcelState.spByKey.set(key, normalizedSp);
            sanPhamLookupCache.set(normalizedSp.ma_vt, normalizedSp);

            if (normalizedSp.dong_goi) addDongGoi(normalizedSp.dong_goi);
            if (normalizedSp.dong_goi_nho) addDongGoi(normalizedSp.dong_goi_nho);
            if (normalizedSp.nganh) {
                nganhSet.add(normalizedSp.nganh);
                if (normalizedSp.phu_trach) {
                    tkExcelState.nganhOwnerMap.set(normalizedSp.nganh.toLowerCase(), {
                        nganh: normalizedSp.nganh,
                        phu_trach: normalizedSp.phu_trach
                    });
                }
            }
            if (normalizedSp.phu_trach) phuTrachSet.add(normalizedSp.phu_trach);
        });

        if (data.length < pageSize) break;
        from += pageSize;
    }

    tkExcelState.dongGoiList = dongGoiList;
    tkExcelState.nganhList = Array.from(nganhSet).sort((a, b) => a.localeCompare(b, 'vi'));
    tkExcelState.phuTrachList = Array.from(phuTrachSet).sort((a, b) => a.localeCompare(b, 'vi'));
}

function escapeTkDropdownHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function closeTkExcelDropdown() {
    const dd = tkExcelState.dropdown;
    if (dd.el) {
        dd.el.classList.add('hidden');
        dd.el.innerHTML = '';
    }
    dd.input = null;
    dd.field = null;
    dd.items = [];
    dd.activeIdx = -1;
}

function ensureTkExcelDropdownEl() {
    if (tkExcelState.dropdown.el && document.body.contains(tkExcelState.dropdown.el)) {
        return tkExcelState.dropdown.el;
    }
    const el = document.createElement('div');
    el.id = 'tk-excel-dropdown-popover';
    el.className = 'hidden fixed z-[9999] bg-white border border-[#556b82] rounded-[2px] shadow-md overflow-y-auto py-0.5 text-xs';
    el.style.maxHeight = '230px';
    document.body.appendChild(el);

    el.addEventListener('mousedown', (e) => {
        const opt = e.target.closest('.tk-excel-dd-item');
        if (!opt) return;
        e.preventDefault();
        e.stopPropagation();
        const idx = parseInt(opt.dataset.idx, 10);
        selectTkExcelDropdownItem(idx);
    });

    tkExcelState.dropdown.el = el;
    return el;
}

function selectTkExcelDropdownItem(idx) {
    const dd = tkExcelState.dropdown;
    if (!dd.input || !dd.field || idx < 0 || idx >= dd.items.length) {
        closeTkExcelDropdown();
        return;
    }
    const picked = dd.items[idx];
    const input = dd.input;
    const field = dd.field;
    const tr = input.closest('tr.tk-excel-row');

    input.value = picked.value;
    closeTkExcelDropdown();

    if (tr) {
        if (field === 'nganh') {
            const matched = tkExcelState.nganhOwnerMap.get(picked.value.trim().toLowerCase());
            const ptEl = tr.querySelector('[data-field="phu_trach"]');
            if (matched?.phu_trach && ptEl && !ptEl.value.trim()) {
                ptEl.value = matched.phu_trach;
            }
            propagateNewProductFieldToSiblings(tr, 'nganh');
        } else if (['dong_goi', 'dong_goi_nho', 'phu_trach'].includes(field)) {
            propagateNewProductFieldToSiblings(tr, field);
        }
        refreshTkExcelGridState();
    }
}

function renderTkExcelDropdownItems() {
    const dd = tkExcelState.dropdown;
    if (!dd.el || !dd.input) return;

    const currentVal = String(dd.input.value || '').trim();
    if (dd.items.length === 0) {
        dd.el.innerHTML = `<div class="px-2.5 py-2 text-slate-400 italic text-center">Không tìm thấy gợi ý</div>`;
        return;
    }

    dd.el.innerHTML = dd.items.map((item, idx) => {
        const isSelected = currentVal !== '' && currentVal.toLowerCase() === item.value.toLowerCase();
        const isActive = idx === dd.activeIdx;
        const rowBg = isActive
            ? 'bg-teal-50 text-teal-900'
            : isSelected
                ? 'bg-emerald-50/70 text-emerald-900 font-semibold'
                : 'text-slate-700 hover:bg-slate-100';
        const emptyStyle = item.isClear ? 'text-slate-400 italic border-b border-slate-100' : '';
        return `
            <div class="tk-excel-dd-item px-2.5 py-1.5 cursor-pointer flex items-center justify-between gap-2 transition-colors ${rowBg} ${emptyStyle}" data-idx="${idx}">
                <span class="truncate">${escapeTkDropdownHtml(item.label)}</span>
                <span class="flex items-center gap-1 flex-shrink-0">
                    ${item.sub ? `<span class="text-[10px] text-slate-400 truncate max-w-[110px]">${escapeTkDropdownHtml(item.sub)}</span>` : ''}
                    ${isSelected ? `<svg class="w-3.5 h-3.5 text-teal-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"></path></svg>` : ''}
                </span>
            </div>
        `;
    }).join('');

    if (dd.activeIdx >= 0) {
        const activeEl = dd.el.querySelector(`.tk-excel-dd-item[data-idx="${dd.activeIdx}"]`);
        if (activeEl) activeEl.scrollIntoView({ block: 'nearest' });
    }
}

function positionTkExcelDropdown(el, input) {
    const rect = input.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.max(rect.width, 155);
    const maxWidth = Math.min(280, vw - 16);
    const finalW = Math.min(width, maxWidth);

    el.style.width = `${finalW}px`;
    el.style.maxWidth = `${maxWidth}px`;

    // Tạm hiển thị để đo chiều cao thực
    el.classList.remove('hidden');
    const popH = Math.min(el.scrollHeight || 180, 230);

    const spaceBelow = vh - rect.bottom - 8;
    const spaceAbove = rect.top - 8;
    let top;
    if (spaceBelow >= popH || spaceBelow >= spaceAbove) {
        top = rect.bottom + 2;
        el.style.maxHeight = `${Math.max(90, Math.min(230, spaceBelow))}px`;
    } else {
        const usedH = Math.min(popH, Math.max(90, spaceAbove));
        el.style.maxHeight = `${usedH}px`;
        top = rect.top - usedH - 2;
    }

    let left = rect.left;
    if (left + finalW > vw - 8) {
        left = Math.max(8, vw - finalW - 8);
    }

    el.style.top = `${Math.max(8, top)}px`;
    el.style.left = `${Math.max(8, left)}px`;
}

function openTkExcelDropdown(input, { filterByInput = true } = {}) {
    if (!input || input.disabled) {
        closeTkExcelDropdown();
        return;
    }
    const field = input.dataset.field;
    if (!['dong_goi', 'dong_goi_nho', 'nganh', 'phu_trach', 'tinh_trang'].includes(field)) {
        closeTkExcelDropdown();
        return;
    }

    const rawQuery = filterByInput ? normalizeHeaderToken(input.value) : '';
    let items = [];

    if (field === 'dong_goi' || field === 'dong_goi_nho') {
        const rowEl = input.closest('tr.tk-excel-row');
        const oppField = field === 'dong_goi' ? 'dong_goi_nho' : 'dong_goi';
        const oppVal = (rowEl?.querySelector(`[data-field="${oppField}"]`)?.value || '').trim().toLowerCase();
        if (!rawQuery && input.value.trim()) {
            items.push({ value: '', label: '— Để trống —', isClear: true });
        }
        tkExcelState.dongGoiList.forEach(v => {
            if (oppVal && v.toLowerCase() === oppVal) return;
            if (!rawQuery || normalizeHeaderToken(v).includes(rawQuery)) {
                items.push({ value: v, label: v });
            }
        });
    } else if (field === 'nganh') {
        if (!rawQuery && input.value.trim()) {
            items.push({ value: '', label: '— Để trống —', isClear: true });
        }
        tkExcelState.nganhList.forEach(n => {
            const owner = tkExcelState.nganhOwnerMap.get(n.toLowerCase())?.phu_trach || '';
            if (!rawQuery || normalizeHeaderToken(n).includes(rawQuery) || normalizeHeaderToken(owner).includes(rawQuery)) {
                items.push({ value: n, label: n, sub: owner });
            }
        });
    } else if (field === 'phu_trach') {
        if (!rawQuery && input.value.trim()) {
            items.push({ value: '', label: '— Để trống —', isClear: true });
        }
        tkExcelState.phuTrachList.forEach(p => {
            if (!rawQuery || normalizeHeaderToken(p).includes(rawQuery)) {
                items.push({ value: p, label: p });
            }
        });
    } else if (field === 'tinh_trang') {
        items = [
            { value: 'Còn sử dụng', label: 'Còn sử dụng' },
            { value: 'Hàng hư', label: 'Hàng hư' }
        ];
    }

    const el = ensureTkExcelDropdownEl();
    tkExcelState.dropdown.input = input;
    tkExcelState.dropdown.field = field;
    tkExcelState.dropdown.items = items;
    tkExcelState.dropdown.activeIdx = -1;

    renderTkExcelDropdownItems();
    positionTkExcelDropdown(el, input);
}

function createTkExcelRowElement(initialData = {}) {
    const tr = document.createElement('tr');
    tr.className = 'tk-excel-row hover:bg-slate-50/80 transition-colors';
    tr.dataset.spMode = '';

    tr.innerHTML = `
        <td class="p-0.5 border border-slate-200 text-center text-slate-400 bg-slate-50/50 tk-excel-stt select-none"></td>
        <td class="p-0.5 border border-slate-200">
            <div class="relative flex items-center">
                <input type="text" data-field="ma_vt" autocomplete="off"
                    class="tk-excel-input w-full px-1.5 py-0.5 pr-7 border border-transparent focus:border-teal-500 rounded-sm outline-none font-mono font-semibold text-slate-800 text-xs">
                <span class="tk-excel-sp-tag hidden absolute right-1 text-[10px] font-semibold pointer-events-none select-none"></span>
            </div>
        </td>
        <td class="p-0.5 border border-slate-200">
            <input type="text" data-field="ten_vt" autocomplete="off"
                class="tk-excel-input w-full px-1.5 py-0.5 border border-transparent focus:border-teal-500 rounded-sm outline-none text-slate-800 text-xs">
        </td>
        <td class="p-0.5 border border-slate-200">
            <input type="text" data-field="lot" autocomplete="off"
                class="tk-excel-input w-full px-1.5 py-0.5 border border-transparent focus:border-teal-500 rounded-sm outline-none font-mono text-slate-800 text-xs">
        </td>
        <td class="p-0.5 border border-slate-200">
            <input type="text" data-field="date" autocomplete="off" maxlength="10"
                class="tk-excel-input w-full px-1.5 py-0.5 border border-transparent focus:border-teal-500 rounded-sm outline-none font-mono text-slate-800 text-xs">
        </td>
        <td class="p-0.5 border border-slate-200">
            <input type="number" data-field="ton_dau" min="0" step="1"
                class="tk-excel-input w-full px-1 py-0.5 border border-transparent focus:border-teal-500 rounded-sm outline-none text-center font-semibold text-slate-800 text-xs">
        </td>
        <td class="p-0.5 border border-slate-200">
            <input type="number" data-field="quy_cach" min="1" step="1"
                class="tk-excel-input w-full px-1 py-0.5 border border-transparent focus:border-teal-500 rounded-sm outline-none text-center text-slate-800 text-xs">
        </td>
        <td class="p-0.5 border border-slate-200">
            <div class="relative flex items-center">
                <input type="text" data-field="dong_goi" autocomplete="off"
                    class="tk-excel-input tk-excel-has-dd w-full px-1.5 py-0.5 pr-4 border border-transparent focus:border-teal-500 rounded-sm outline-none text-slate-800 text-xs">
                <svg class="w-3 h-3 text-slate-400 absolute right-1 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg>
            </div>
        </td>
        <td class="p-0.5 border border-slate-200">
            <input type="number" data-field="quy_cach_nho" min="1" step="1"
                class="tk-excel-input w-full px-1 py-0.5 border border-transparent focus:border-emerald-500 rounded-sm outline-none text-center text-emerald-700 text-xs">
        </td>
        <td class="p-0.5 border border-slate-200">
            <div class="relative flex items-center">
                <input type="text" data-field="dong_goi_nho" autocomplete="off"
                    class="tk-excel-input tk-excel-has-dd w-full px-1.5 py-0.5 pr-4 border border-transparent focus:border-emerald-500 rounded-sm outline-none text-slate-800 text-xs">
                <svg class="w-3 h-3 text-slate-400 absolute right-1 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg>
            </div>
        </td>
        <td class="p-0.5 border border-slate-200">
            <input type="text" data-field="tray" autocomplete="off"
                class="tk-excel-input w-full px-1.5 py-0.5 border border-transparent focus:border-teal-500 rounded-sm outline-none font-mono uppercase text-slate-800 text-xs">
        </td>
        <td class="p-0.5 border border-slate-200">
            <div class="relative flex items-center">
                <input type="text" data-field="nganh" autocomplete="off"
                    class="tk-excel-input tk-excel-has-dd w-full px-1.5 py-0.5 pr-4 border border-transparent focus:border-teal-500 rounded-sm outline-none text-slate-800 text-xs">
                <svg class="w-3 h-3 text-slate-400 absolute right-1 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg>
            </div>
        </td>
        <td class="p-0.5 border border-slate-200">
            <div class="relative flex items-center">
                <input type="text" data-field="phu_trach" autocomplete="off"
                    class="tk-excel-input tk-excel-has-dd w-full px-1.5 py-0.5 pr-4 border border-transparent focus:border-teal-500 rounded-sm outline-none text-slate-800 text-xs">
                <svg class="w-3 h-3 text-slate-400 absolute right-1 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg>
            </div>
        </td>
        <td class="p-0.5 border border-slate-200">
            <div class="relative flex items-center">
                <input type="text" data-field="tinh_trang" value="Còn sử dụng" readonly autocomplete="off"
                    class="tk-excel-input tk-excel-has-dd w-full px-1.5 py-0.5 pr-4 border border-transparent focus:border-teal-500 rounded-sm outline-none text-slate-800 text-xs bg-white cursor-pointer">
                <svg class="w-3 h-3 text-slate-400 absolute right-1 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg>
            </div>
        </td>
        <td class="p-0.5 border border-slate-200">
            <input type="text" data-field="note" autocomplete="off"
                class="tk-excel-input w-full px-1.5 py-0.5 border border-transparent focus:border-teal-500 rounded-sm outline-none text-slate-800 text-xs">
        </td>
        <td class="p-0.5 border border-slate-200 text-center">
            <div class="flex items-center justify-between gap-1 px-1">
                <span class="tk-excel-status flex-grow text-center text-[11px] font-medium truncate text-slate-300">—</span>
                <button type="button" class="tk-excel-del-row-btn text-slate-400 hover:text-rose-600 px-0.5 text-sm leading-none flex-shrink-0" title="Xóa dòng">&times;</button>
            </div>
        </td>
    `;

    TK_EXCEL_FIELDS.forEach(field => {
        if (initialData[field] !== undefined && initialData[field] !== null) {
            const el = tr.querySelector(`[data-field="${field}"]`);
            if (el) el.value = String(initialData[field]);
        }
    });

    return tr;
}

function addTkExcelRows(count = 1) {
    const tbody = document.getElementById('tk-excel-table-body');
    if (!tbody) return null;
    let firstAdded = null;
    const frag = document.createDocumentFragment();
    for (let i = 0; i < count; i++) {
        const tr = createTkExcelRowElement();
        if (!firstAdded) firstAdded = tr;
        frag.appendChild(tr);
    }
    tbody.appendChild(frag);
    refreshTkExcelGridState();
    return firstAdded;
}

function getTkExcelRowData(tr) {
    const getVal = (field) => {
        const el = tr.querySelector(`[data-field="${field}"]`);
        return el ? String(el.value || '').trim() : '';
    };
    const ma_vt = getVal('ma_vt');
    const ten_vt = getVal('ten_vt');
    const lot = getVal('lot');
    const date = getVal('date');
    const tonDauRaw = getVal('ton_dau');
    const quyCachRaw = getVal('quy_cach');
    const dong_goi = getVal('dong_goi');
    const quyCachNhoRaw = getVal('quy_cach_nho');
    const dong_goi_nho = getVal('dong_goi_nho');
    const tray = getVal('tray').toUpperCase();
    const nganh = getVal('nganh');
    const phu_trach = getVal('phu_trach');
    const tinh_trang = getVal('tinh_trang') || 'Còn sử dụng';
    const note = getVal('note');

    const isEmpty = !ma_vt && !ten_vt && !lot && !date && !tonDauRaw && !quyCachRaw && !dong_goi && !quyCachNhoRaw && !dong_goi_nho && !tray && !nganh && !phu_trach && !note;

    let ton_dau = 0;
    let tonDauValid = true;
    if (tonDauRaw !== '') {
        const parsed = Number(tonDauRaw);
        if (isNaN(parsed) || parsed < 0 || !Number.isInteger(parsed)) {
            tonDauValid = false;
        } else {
            ton_dau = parsed;
        }
    }

    let quy_cach = null;
    let quyCachValid = true;
    if (quyCachRaw !== '') {
        const parsedQc = Number(quyCachRaw);
        if (isNaN(parsedQc) || parsedQc <= 0 || !Number.isInteger(parsedQc)) {
            quyCachValid = false;
        } else {
            quy_cach = parsedQc;
        }
    }

    let quy_cach_nho = null;
    let quyCachNhoValid = true;
    if (quyCachNhoRaw !== '') {
        const parsedQcNho = Number(quyCachNhoRaw);
        if (isNaN(parsedQcNho) || parsedQcNho <= 0 || !Number.isInteger(parsedQcNho) || (quy_cach !== null && parsedQcNho >= quy_cach)) {
            quyCachNhoValid = false;
        } else {
            quy_cach_nho = parsedQcNho;
        }
    }

    const ma_vach = buildTkExcelMaVach(ma_vt, lot, date);

    return {
        isEmpty,
        ma_vt,
        ten_vt,
        lot,
        date,
        ton_dau,
        tonDauRaw,
        tonDauValid,
        quy_cach,
        quyCachRaw,
        quyCachValid,
        dong_goi,
        quy_cach_nho,
        quyCachNhoRaw,
        quyCachNhoValid,
        dong_goi_nho,
        tray,
        nganh,
        phu_trach,
        tinh_trang,
        note,
        ma_vach
    };
}

function syncTkExcelRowTinhTrang(tr, explicitValue = null) {
    const dateEl = tr.querySelector('[data-field="date"]');
    const ttEl = tr.querySelector('[data-field="tinh_trang"]');
    if (!ttEl) return;

    const dateStr = dateEl ? dateEl.value.trim() : '';
    const computed = computeTkExcelTinhTrang(dateStr);

    if (computed.locked) {
        ttEl.value = computed.value;
        ttEl.disabled = true;
        ttEl.classList.add('bg-slate-100', 'text-slate-600', 'cursor-not-allowed');
        ttEl.classList.remove('bg-white', 'text-slate-800', 'cursor-pointer');
        if (tkExcelState.dropdown.input === ttEl) closeTkExcelDropdown();
    } else {
        ttEl.disabled = false;
        ttEl.classList.remove('bg-slate-100', 'text-slate-600', 'cursor-not-allowed');
        ttEl.classList.add('bg-white', 'text-slate-800', 'cursor-pointer');

        if (explicitValue === 'Hàng hư' || ttEl.value === 'Hàng hư') {
            ttEl.value = 'Hàng hư';
        } else {
            ttEl.value = 'Còn sử dụng';
        }
    }
}

function syncTkExcelRowSanPham(tr, { preserveUserValues = false, fromMaVtChange = false } = {}) {
    const maVtEl = tr.querySelector('[data-field="ma_vt"]');
    const tenVtEl = tr.querySelector('[data-field="ten_vt"]');
    const qcEl = tr.querySelector('[data-field="quy_cach"]');
    const dgEl = tr.querySelector('[data-field="dong_goi"]');
    const qcNhoEl = tr.querySelector('[data-field="quy_cach_nho"]');
    const dgNhoEl = tr.querySelector('[data-field="dong_goi_nho"]');
    const nganhEl = tr.querySelector('[data-field="nganh"]');
    const ptEl = tr.querySelector('[data-field="phu_trach"]');
    const tagEl = tr.querySelector('.tk-excel-sp-tag');

    if (!maVtEl || !tenVtEl) return;
    const prevMode = tr.dataset.spMode || '';
    const rawMaVt = maVtEl.value.trim();

    if (!rawMaVt) {
        tr.dataset.spMode = '';
        tenVtEl.readOnly = false;
        tenVtEl.className = 'tk-excel-input w-full px-1.5 py-0.5 border border-transparent focus:border-teal-500 rounded-sm outline-none text-slate-800 text-xs';
        tenVtEl.title = '';
        if (tagEl) tagEl.classList.add('hidden');
        return;
    }

    const sp = tkExcelState.spByKey.get(rawMaVt.toUpperCase());
    if (sp) {
        if (maVtEl.value.trim() !== sp.ma_vt) {
            maVtEl.value = sp.ma_vt;
        }
        tr.dataset.spMode = 'old';
        tenVtEl.value = sp.ten_vt || '';
        tenVtEl.readOnly = true;
        tenVtEl.className = 'tk-excel-input w-full px-1.5 py-0.5 border border-transparent rounded-sm bg-transparent text-slate-600 text-xs outline-none cursor-default';
        tenVtEl.title = 'Tên VT lấy từ Sản Phẩm';

        if (qcEl && (!preserveUserValues || !qcEl.value.trim())) {
            qcEl.value = sp.quy_cach !== null ? String(sp.quy_cach) : '';
        }
        if (dgEl && (!preserveUserValues || !dgEl.value.trim())) {
            dgEl.value = sp.dong_goi || '';
        }
        if (qcNhoEl && (!preserveUserValues || !qcNhoEl.value.trim())) {
            qcNhoEl.value = sp.quy_cach_nho !== null && sp.quy_cach_nho !== undefined ? String(sp.quy_cach_nho) : '';
        }
        if (dgNhoEl && (!preserveUserValues || !dgNhoEl.value.trim())) {
            dgNhoEl.value = sp.dong_goi_nho || '';
        }
        if (nganhEl && (!preserveUserValues || !nganhEl.value.trim())) {
            nganhEl.value = sp.nganh || '';
        }
        if (ptEl && (!preserveUserValues || !ptEl.value.trim())) {
            ptEl.value = sp.phu_trach || '';
        }

        if (tagEl) {
            tagEl.textContent = 'Cũ';
            tagEl.className = 'tk-excel-sp-tag absolute right-1 text-[10px] font-semibold pointer-events-none select-none text-emerald-600';
        }
    } else {
        tr.dataset.spMode = 'new';
        tenVtEl.readOnly = false;
        tenVtEl.className = 'tk-excel-input w-full px-1.5 py-0.5 border border-transparent focus:border-teal-500 rounded-sm outline-none text-slate-900 text-xs';
        tenVtEl.title = 'Mã VT mới';

        if (fromMaVtChange && prevMode === 'old' && !preserveUserValues) {
            tenVtEl.value = '';
            if (qcEl) qcEl.value = '';
            if (dgEl) dgEl.value = '';
            if (qcNhoEl) qcNhoEl.value = '';
            if (dgNhoEl) dgNhoEl.value = '';
            if (nganhEl) nganhEl.value = '';
            if (ptEl) ptEl.value = '';
        }

        const tbody = document.getElementById('tk-excel-table-body');
        if (tbody) {
            const keyUpper = rawMaVt.toUpperCase();
            for (const otherTr of tbody.querySelectorAll('tr.tk-excel-row')) {
                if (otherTr === tr) continue;
                const otherMa = (otherTr.querySelector('[data-field="ma_vt"]')?.value || '').trim().toUpperCase();
                if (otherMa === keyUpper) {
                    const copyIfBlank = (field) => {
                        const myEl = tr.querySelector(`[data-field="${field}"]`);
                        const otherEl = otherTr.querySelector(`[data-field="${field}"]`);
                        if (myEl && otherEl && !myEl.value.trim() && otherEl.value.trim()) {
                            myEl.value = otherEl.value.trim();
                        }
                    };
                    copyIfBlank('ten_vt');
                    copyIfBlank('quy_cach');
                    copyIfBlank('dong_goi');
                    copyIfBlank('quy_cach_nho');
                    copyIfBlank('dong_goi_nho');
                    copyIfBlank('nganh');
                    copyIfBlank('phu_trach');
                    break;
                }
            }
        }

        if (tagEl) {
            tagEl.textContent = 'Mới';
            tagEl.className = 'tk-excel-sp-tag absolute right-1 text-[10px] font-semibold pointer-events-none select-none text-amber-600';
        }
    }
}

function propagateNewProductFieldToSiblings(sourceTr, field) {
    if (sourceTr.dataset.spMode !== 'new') return;
    if (!['ten_vt', 'quy_cach', 'dong_goi', 'quy_cach_nho', 'dong_goi_nho', 'nganh', 'phu_trach'].includes(field)) return;

    const maVt = (sourceTr.querySelector('[data-field="ma_vt"]')?.value || '').trim().toUpperCase();
    const val = (sourceTr.querySelector(`[data-field="${field}"]`)?.value || '').trim();
    if (!maVt || !val) return;

    const tbody = document.getElementById('tk-excel-table-body');
    if (!tbody) return;
    tbody.querySelectorAll('tr.tk-excel-row').forEach(tr => {
        if (tr === sourceTr) return;
        const otherMa = (tr.querySelector('[data-field="ma_vt"]')?.value || '').trim().toUpperCase();
        if (otherMa === maVt) {
            const targetEl = tr.querySelector(`[data-field="${field}"]`);
            if (targetEl && !targetEl.value.trim()) {
                targetEl.value = val;
            }
        }
    });
}

function refreshTkExcelGridState() {
    const tbody = document.getElementById('tk-excel-table-body');
    if (!tbody) return { rows: [], validCount: 0, errorCount: 0, newSpCount: 0 };

    const rowEls = Array.from(tbody.querySelectorAll('tr.tk-excel-row'));
    const maVachCounts = new Map();
    const parsedRows = rowEls.map((tr, idx) => {
        const sttEl = tr.querySelector('.tk-excel-stt');
        if (sttEl) sttEl.textContent = idx + 1;

        const data = getTkExcelRowData(tr);
        if (!data.isEmpty && data.ma_vach) {
            maVachCounts.set(data.ma_vach, (maVachCounts.get(data.ma_vach) || 0) + 1);
        }
        return { tr, data };
    });

    let nonEmptyCount = 0;
    let validCount = 0;
    let errorCount = 0;
    const uniqueNewSpSet = new Set();

    parsedRows.forEach(({ tr, data }) => {
        const statusEl = tr.querySelector('.tk-excel-status');
        const dateEl = tr.querySelector('[data-field="date"]');
        const maVtEl = tr.querySelector('[data-field="ma_vt"]');
        const tenVtEl = tr.querySelector('[data-field="ten_vt"]');
        const tonDauEl = tr.querySelector('[data-field="ton_dau"]');
        const qcEl = tr.querySelector('[data-field="quy_cach"]');
        const qcNhoEl = tr.querySelector('[data-field="quy_cach_nho"]');
        const dgNhoEl = tr.querySelector('[data-field="dong_goi_nho"]');

        [dateEl, maVtEl, tenVtEl, tonDauEl, qcEl, qcNhoEl, dgNhoEl].forEach(el => {
            if (el) el.classList.remove('border-rose-500');
        });

        if (data.isEmpty) {
            tr.dataset.rowError = '';
            if (statusEl) {
                statusEl.textContent = '—';
                statusEl.title = '';
                statusEl.className = 'tk-excel-status flex-grow text-center text-[11px] font-medium truncate text-slate-300';
            }
            return;
        }

        nonEmptyCount++;
        const errors = [];

        if (!data.ma_vt) {
            errors.push('Thiếu Mã VT');
            maVtEl?.classList.add('border-rose-500');
        }
        if (!data.ten_vt) {
            errors.push('Thiếu Tên VT');
            tenVtEl?.classList.add('border-rose-500');
        }
        if (data.date && !parseDate(data.date)) {
            errors.push('Date sai');
            dateEl?.classList.add('border-rose-500');
        }
        if (!data.tonDauValid) {
            errors.push('Tồn sai');
            tonDauEl?.classList.add('border-rose-500');
        }
        if (!data.quyCachValid) {
            errors.push('QC sai');
            qcEl?.classList.add('border-rose-500');
        }
        if (!data.quyCachNhoValid) {
            errors.push('QC nhỏ sai');
            qcNhoEl?.classList.add('border-rose-500');
        }
        if (isDuplicatePackagingUnit(data.dong_goi, data.dong_goi_nho)) {
            errors.push('ĐG nhỏ trùng ĐG');
            dgNhoEl?.classList.add('border-rose-500');
        }
        if (!data.ma_vach) {
            errors.push('Thiếu mã');
        } else {
            if ((maVachCounts.get(data.ma_vach) || 0) > 1) {
                errors.push(`Trùng bảng (${data.ma_vach})`);
            }
            if (tkExcelState.existingMaVachSet.has(data.ma_vach)) {
                errors.push(`Trùng DB (${data.ma_vach})`);
            }
        }

        const isNewSp = data.ma_vt && !tkExcelState.spByKey.has(data.ma_vt.toUpperCase());
        if (isNewSp) uniqueNewSpSet.add(data.ma_vt.toUpperCase());

        if (errors.length > 0) {
            errorCount++;
            tr.dataset.rowError = errors.join(' • ');
            if (statusEl) {
                const shortMsg = errors[0].startsWith('Trùng bảng')
                    ? 'Trùng bảng'
                    : errors[0].startsWith('Trùng DB')
                        ? 'Trùng DB'
                        : errors[0];
                statusEl.textContent = shortMsg;
                statusEl.title = errors.join('\n');
                statusEl.className = 'tk-excel-status flex-grow text-center text-[11px] font-semibold truncate text-rose-600';
            }
        } else {
            validCount++;
            tr.dataset.rowError = '';
            if (statusEl) {
                if (isNewSp) {
                    statusEl.textContent = 'SP mới';
                    statusEl.title = data.ma_vach;
                    statusEl.className = 'tk-excel-status flex-grow text-center text-[11px] font-semibold truncate text-amber-600';
                } else {
                    statusEl.textContent = 'Hợp lệ';
                    statusEl.title = data.ma_vach;
                    statusEl.className = 'tk-excel-status flex-grow text-center text-[11px] font-semibold truncate text-emerald-600';
                }
            }
        }
    });

    const statTotal = document.getElementById('tk-excel-stat-total');
    const statValid = document.getElementById('tk-excel-stat-valid');
    const statNewSp = document.getElementById('tk-excel-stat-newsp');
    const statErr = document.getElementById('tk-excel-stat-err');
    const saveBtn = document.getElementById('tk-excel-save-btn');
    const saveBtnText = document.getElementById('tk-excel-save-btn-text');

    if (statTotal) statTotal.textContent = nonEmptyCount;
    if (statValid) statValid.textContent = validCount;
    if (statNewSp) statNewSp.textContent = uniqueNewSpSet.size;
    if (statErr) statErr.textContent = errorCount;
    if (saveBtn) saveBtn.disabled = tkExcelState.isSaving || nonEmptyCount === 0;
    if (saveBtnText) {
        saveBtnText.textContent = nonEmptyCount > 0 ? `Lưu ${nonEmptyCount} dòng tồn kho` : 'Lưu Tồn Kho';
    }

    return { rows: parsedRows, nonEmptyCount, validCount, errorCount, newSpCount: uniqueNewSpSet.size };
}

async function checkTkExcelExistingMaVach(forceAll = false) {
    const tbody = document.getElementById('tk-excel-table-body');
    if (!tbody) return;

    const toCheck = new Set();
    tbody.querySelectorAll('tr.tk-excel-row').forEach(tr => {
        const d = getTkExcelRowData(tr);
        if (!d.isEmpty && d.ma_vach) {
            if (forceAll || !tkExcelState.checkedMaVachSet.has(d.ma_vach)) {
                toCheck.add(d.ma_vach);
            }
        }
    });

    if (toCheck.size === 0) return;

    const list = Array.from(toCheck);
    const chunkSize = 200;
    for (let i = 0; i < list.length; i += chunkSize) {
        const chunk = list.slice(i, i + chunkSize);
        const { data, error } = await sb
            .from('ton_kho')
            .select('ma_vach')
            .in('ma_vach', chunk);

        if (error) {
            console.error('Lỗi kiểm tra trùng mã vạch:', error);
            continue;
        }
        chunk.forEach(mv => tkExcelState.checkedMaVachSet.add(mv));
        if (data) {
            data.forEach(row => tkExcelState.existingMaVachSet.add(row.ma_vach));
        }
    }

    refreshTkExcelGridState();
}

const debouncedCheckTkExcelDb = debounce(() => {
    checkTkExcelExistingMaVach(false);
}, 350);

async function openTonKhoExcelModal() {
    const modal = document.getElementById('ton-kho-excel-modal');
    const tbody = document.getElementById('tk-excel-table-body');
    if (!modal || !tbody) return;

    showLoading(true);
    try {
        await loadTkExcelMasterData();
    } finally {
        showLoading(false);
    }

    tbody.innerHTML = '';
    addTkExcelRows(10);
    modal.classList.remove('hidden');

    const tableEl = document.getElementById('tk-excel-table');
    if (tableEl) {
        initResizableTable(tableEl, 'ton_kho_excel_col_widths');
    }

    setTimeout(() => {
        const firstInput = tbody.querySelector('tr.tk-excel-row input[data-field="ma_vt"]');
        if (firstInput) firstInput.focus();
    }, 80);
}

function closeTonKhoExcelModal() {
    closeTkExcelDropdown();
    hideTkExcelFillHandle();
    const modal = document.getElementById('ton-kho-excel-modal');
    if (modal) modal.classList.add('hidden');
}

function hasTkExcelUnsavedData() {
    const tbody = document.getElementById('tk-excel-table-body');
    if (!tbody) return false;
    return Array.from(tbody.querySelectorAll('tr.tk-excel-row')).some(tr => !getTkExcelRowData(tr).isEmpty);
}

async function requestCloseTonKhoExcelModal() {
    closeTkExcelDropdown();
    if (hasTkExcelUnsavedData()) {
        const confirmed = await showConfirm('Bạn có chắc muốn đóng? Mọi thay đổi chưa lưu sẽ bị mất.');
        if (!confirmed) return;
    }
    closeTonKhoExcelModal();
}

async function handleTkExcelPaste(e) {
    const targetEl = e.target;
    if (!targetEl || !targetEl.classList.contains('tk-excel-input')) return;

    const pasteText = e.clipboardData?.getData('text');
    if (!pasteText) return;

    // Nếu dán nội dung đơn 1 ô không có tab/xuống dòng thì để trình duyệt dán bình thường (chỉ xử lý chuẩn hóa sau đó)
    const isMultiCell = pasteText.includes('\t') || pasteText.includes('\n') || pasteText.includes('\r');
    if (!isMultiCell) {
        return;
    }

    e.preventDefault();
    const matrix = parseExcelClipboardTSV(pasteText);
    if (matrix.length === 0) return;

    const tbody = document.getElementById('tk-excel-table-body');
    if (!tbody) return;

    let rowEls = Array.from(tbody.querySelectorAll('tr.tk-excel-row'));
    const startTr = targetEl.closest('tr.tk-excel-row');
    const startRowIdx = rowEls.indexOf(startTr);
    const startField = targetEl.dataset.field;
    let startColIdx = TK_EXCEL_FIELDS.indexOf(startField);
    if (startColIdx === -1) startColIdx = 0;

    // Kiểm tra xem dòng đầu tiên có phải dòng tiêu đề Excel không
    const headerFieldMap = detectTkExcelHeaderMapping(matrix[0]);
    const dataRows = headerFieldMap ? matrix.slice(1) : matrix;

    if (dataRows.length === 0) {
        showToast('Chỉ thấy dòng tiêu đề, không có dữ liệu để dán.', 'info');
        return;
    }

    let pastedCount = 0;
    for (let r = 0; r < dataRows.length; r++) {
        const cells = dataRows[r];
        if (cells.every(c => String(c || '').trim() === '')) continue;

        const targetRowIdx = startRowIdx + pastedCount;
        if (targetRowIdx >= rowEls.length) {
            const newTr = createTkExcelRowElement();
            tbody.appendChild(newTr);
            rowEls.push(newTr);
        }

        const tr = rowEls[targetRowIdx];
        let explicitTinhTrang = null;

        for (let c = 0; c < cells.length; c++) {
            const fieldName = headerFieldMap
                ? headerFieldMap[c]
                : TK_EXCEL_FIELDS[startColIdx + c];

            if (!fieldName) continue;
            const input = tr.querySelector(`[data-field="${fieldName}"]`);
            if (!input) continue;

            let val = String(cells[c] ?? '').trim();

            if (fieldName === 'date') {
                val = normalizeTkExcelDate(val);
            } else if (fieldName === 'tray') {
                val = val.toUpperCase();
            } else if (fieldName === 'ton_dau') {
                // Hỗ trợ định dạng số có dấu phẩy/chấm ngăn cách nghìn nếu có
                const cleaned = val.replace(/[,\s]/g, '');
                if (cleaned !== '' && !isNaN(Number(cleaned))) {
                    val = String(Math.round(Number(cleaned)));
                }
            } else if (fieldName === 'quy_cach' || fieldName === 'quy_cach_nho') {
                const cleaned = val.replace(/[,\s]/g, '');
                if (cleaned !== '' && !isNaN(Number(cleaned))) {
                    val = String(Math.round(Number(cleaned)));
                }
            } else if (fieldName === 'tinh_trang') {
                const lower = normalizeHeaderToken(val);
                if (lower.includes('hu')) explicitTinhTrang = 'Hàng hư';
                else if (lower.includes('het han')) explicitTinhTrang = 'Hết hạn sử dụng';
                else if (lower.includes('can')) explicitTinhTrang = 'Cận date';
                else explicitTinhTrang = 'Còn sử dụng';
                continue;
            }

            // Gán giá trị (tạm bỏ readonly nếu cần gán trước khi sync SP)
            const wasReadonly = input.readOnly;
            if (wasReadonly) input.readOnly = false;
            input.value = val;
            if (wasReadonly) input.readOnly = true;
        }

        // Tự truy xuất SP cũ (ghi đè Tên VT chuẩn từ SP, giữ Quy cách/Đóng gói/Ngành/Phụ trách nếu người dùng dán bổ sung)
        syncTkExcelRowSanPham(tr, { preserveUserValues: true, fromMaVtChange: false });

        // Nếu có Ngành mà chưa có Phụ trách -> gợi ý từ nganhOwnerMap
        const nganhVal = (tr.querySelector('[data-field="nganh"]')?.value || '').trim();
        const ptEl = tr.querySelector('[data-field="phu_trach"]');
        if (nganhVal && ptEl && !ptEl.value.trim()) {
            const matched = tkExcelState.nganhOwnerMap.get(nganhVal.toLowerCase());
            if (matched?.phu_trach) ptEl.value = matched.phu_trach;
        }

        syncTkExcelRowTinhTrang(tr, explicitTinhTrang);
        pastedCount++;
    }

    // Đồng bộ trường SP mới cho các dòng cùng mã VT mới trong lần dán
    rowEls.forEach(tr => {
        if (tr.dataset.spMode === 'new') {
            ['ten_vt', 'quy_cach', 'dong_goi', 'quy_cach_nho', 'dong_goi_nho', 'nganh', 'phu_trach'].forEach(f => propagateNewProductFieldToSiblings(tr, f));
        }
    });

    refreshTkExcelGridState();
    await checkTkExcelExistingMaVach(false);

    showToast(
        headerFieldMap
            ? `Đã tự nhận diện tiêu đề & dán ${pastedCount} dòng từ Excel!`
            : `Đã dán ${pastedCount} dòng dữ liệu từ Excel!`,
        'success'
    );
}

function handleTkExcelKeydown(e) {
    const targetEl = e.target;
    if (!targetEl || !targetEl.classList.contains('tk-excel-input')) return;

    const tr = targetEl.closest('tr.tk-excel-row');
    const tbody = document.getElementById('tk-excel-table-body');
    if (!tr || !tbody) return;

    const dd = tkExcelState.dropdown;
    const isDdOpen = dd.input === targetEl && dd.el && !dd.el.classList.contains('hidden');

    if (e.key === 'Escape' && isDdOpen) {
        e.preventDefault();
        e.stopPropagation();
        closeTkExcelDropdown();
        return;
    }

    if (e.key === 'Tab' && isDdOpen) {
        closeTkExcelDropdown();
        return;
    }

    if (isDdOpen && dd.items.length > 0) {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            dd.activeIdx = (dd.activeIdx + 1) % dd.items.length;
            renderTkExcelDropdownItems();
            return;
        }
        if (e.key === 'ArrowUp') {
            e.preventDefault();
            dd.activeIdx = dd.activeIdx <= 0 ? dd.items.length - 1 : dd.activeIdx - 1;
            renderTkExcelDropdownItems();
            return;
        }
        if (e.key === 'Enter' && dd.activeIdx >= 0) {
            e.preventDefault();
            selectTkExcelDropdownItem(dd.activeIdx);
            return;
        }
    }

    const rowEls = Array.from(tbody.querySelectorAll('tr.tk-excel-row'));
    const rowIdx = rowEls.indexOf(tr);
    const field = targetEl.dataset.field;
    const colIdx = TK_EXCEL_FIELDS.indexOf(field);
    const isSelect = targetEl.tagName === 'SELECT';

    // Ctrl+D: điền từ trên xuống kiểu Excel
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        closeTkExcelDropdown();
        const curVal = String(targetEl.value || '').trim();
        if (!curVal && rowIdx > 0) {
            // Ô hiện tại trống -> copy từ ô ngay phía trên xuống
            const aboveEl = rowEls[rowIdx - 1].querySelector(`[data-field="${field}"]`);
            if (aboveEl && String(aboveEl.value || '').trim()) {
                applyTkExcelFillDown(rowEls[rowIdx - 1], field, aboveEl.value, [tr]);
            }
        } else if (curVal) {
            // Ô hiện tại có giá trị -> fill xuống các dòng có dữ liệu bên dưới (hoặc toàn bộ dòng bên dưới nếu đều trống)
            const targetRows = getTkExcelAutoFillTargets(rowEls, rowIdx);
            if (targetRows.length > 0) {
                applyTkExcelFillDown(tr, field, targetEl.value, targetRows);
            }
        }
        return;
    }

    const focusCell = (rIdx, fName) => {
        closeTkExcelDropdown();
        const destRow = rowEls[rIdx];
        if (!destRow) return;
        const destInput = destRow.querySelector(`[data-field="${fName}"]`);
        if (destInput && !destInput.disabled) {
            destInput.focus();
            if (destInput.select && destInput.tagName === 'INPUT') destInput.select();
        }
    };

    if (e.key === 'Enter') {
        e.preventDefault();
        if (rowIdx < rowEls.length - 1) {
            focusCell(rowIdx + 1, field);
        } else {
            const newTr = addTkExcelRows(1);
            const destInput = newTr?.querySelector(`[data-field="${field}"]`);
            if (destInput) destInput.focus();
        }
        return;
    }

    if (e.key === 'ArrowDown' && !isSelect) {
        if (rowIdx < rowEls.length - 1) {
            e.preventDefault();
            focusCell(rowIdx + 1, field);
        }
        return;
    }

    if (e.key === 'ArrowUp' && !isSelect) {
        if (rowIdx > 0) {
            e.preventDefault();
            focusCell(rowIdx - 1, field);
        }
        return;
    }

    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !isSelect) {
        const isNumber = targetEl.type === 'number';
        const len = (targetEl.value || '').length;
        const atStart = isNumber || targetEl.selectionStart === 0;
        const atEnd = isNumber || targetEl.selectionEnd === len;

        if (e.key === 'ArrowRight' && atEnd && colIdx < TK_EXCEL_FIELDS.length - 1) {
            for (let nextCol = colIdx + 1; nextCol < TK_EXCEL_FIELDS.length; nextCol++) {
                const candidate = tr.querySelector(`[data-field="${TK_EXCEL_FIELDS[nextCol]}"]`);
                if (candidate && !candidate.disabled) {
                    e.preventDefault();
                    candidate.focus();
                    candidate.select?.();
                    break;
                }
            }
        } else if (e.key === 'ArrowLeft' && atStart && colIdx > 0) {
            for (let prevCol = colIdx - 1; prevCol >= 0; prevCol--) {
                const candidate = tr.querySelector(`[data-field="${TK_EXCEL_FIELDS[prevCol]}"]`);
                if (candidate && !candidate.disabled) {
                    e.preventDefault();
                    candidate.focus();
                    candidate.select?.();
                    break;
                }
            }
        }
    }
}

function downloadTkExcelTemplate() {
    if (typeof XLSX === 'undefined') {
        showToast('Thư viện xuất Excel chưa sẵn sàng.', 'error');
        return;
    }
    const sampleRows = [
        {
            'Mã VT': 'VD_MA_MOI_01',
            'Tên VT': 'Tên vật tư mới (nếu mã đã có trong SP sẽ tự lấy tên)',
            'LOT': 'LOT2026A',
            'Date': '31/12/2027',
            'Tồn đầu': 12,
            'Quy cách': 6,
            'Đóng gói': 'Hộp',
            'Tray': 'A1-01',
            'Ngành': '',
            'Phụ trách': currentUser?.ho_ten || '',
            'Tình trạng': 'Còn sử dụng',
            'Ghi chú': 'Dòng mẫu - xóa trước khi dán'
        }
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    ws['!cols'] = [
        { wch: 16 }, { wch: 42 }, { wch: 14 }, { wch: 13 }, { wch: 10 },
        { wch: 10 }, { wch: 12 }, { wch: 12 }, { wch: 14 }, { wch: 18 },
        { wch: 16 }, { wch: 24 }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'NhapTonKho');
    XLSX.writeFile(wb, 'Mau_Nhap_Ton_Kho.xlsx');
    showToast('Đã tải file mẫu Mau_Nhap_Ton_Kho.xlsx', 'success');
}

async function handleSaveTonKhoExcel() {
    if (tkExcelState.isSaving) return;

    const tbody = document.getElementById('tk-excel-table-body');
    if (!tbody) return;

    // Chuẩn hóa lại lần cuối các ô date & tray trước khi validate
    tbody.querySelectorAll('tr.tk-excel-row').forEach(tr => {
        const dateEl = tr.querySelector('[data-field="date"]');
        if (dateEl && dateEl.value.trim()) {
            dateEl.value = normalizeTkExcelDate(dateEl.value);
            syncTkExcelRowTinhTrang(tr);
        }
        const trayEl = tr.querySelector('[data-field="tray"]');
        if (trayEl && trayEl.value.trim()) {
            trayEl.value = trayEl.value.trim().toUpperCase();
        }
    });

    tkExcelState.isSaving = true;
    showLoading(true);
    try {
        // Kiểm tra trùng DB trực tiếp ngay trước khi lưu
        await checkTkExcelExistingMaVach(true);
        const state = refreshTkExcelGridState();

        if (state.nonEmptyCount === 0) {
            showToast('Chưa có dữ liệu tồn kho nào để lưu.', 'error');
            return;
        }

        if (state.errorCount > 0) {
            const firstErrRow = state.rows.find(r => r.tr.dataset.rowError);
            if (firstErrRow) {
                firstErrRow.tr.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            showToast(`Có ${state.errorCount} dòng bị lỗi hoặc trùng mã vạch. Vui lòng kiểm tra các dòng tô đỏ!`, 'error');
            return;
        }

        const validRows = state.rows.filter(r => !r.data.isEmpty).map(r => r.data);

        // 1. Gom các Mã VT mới cần tạo trong bảng san_pham
        const newSpMap = new Map();
        // 2. Gom các Mã VT cũ có bổ sung/cập nhật quy_cach hoặc dong_goi
        const updateSpMap = new Map();

        validRows.forEach(row => {
            const key = row.ma_vt.toUpperCase();
            const existingSp = tkExcelState.spByKey.get(key);
            if (!existingSp) {
                if (!newSpMap.has(key)) {
                    newSpMap.set(key, {
                        ma_vt: row.ma_vt,
                        ten_vt: row.ten_vt,
                        nganh: row.nganh || '',
                        phu_trach: row.phu_trach || '',
                        dong_goi: row.dong_goi || null,
                        quy_cach: row.quy_cach !== null ? row.quy_cach : null,
                        dong_goi_nho: row.quy_cach_nho !== null
                            ? (row.dong_goi_nho || getDefaultInnerPackagingUnit(row.dong_goi, row.quy_cach_nho) || null)
                            : (row.dong_goi_nho || null),
                        quy_cach_nho: row.quy_cach_nho !== null ? row.quy_cach_nho : null
                    });
                } else {
                    const prev = newSpMap.get(key);
                    if (!prev.nganh && row.nganh) prev.nganh = row.nganh;
                    if (!prev.phu_trach && row.phu_trach) prev.phu_trach = row.phu_trach;
                    if (!prev.dong_goi && row.dong_goi) prev.dong_goi = row.dong_goi;
                    if (prev.quy_cach === null && row.quy_cach !== null) prev.quy_cach = row.quy_cach;
                    if (!prev.dong_goi_nho && row.dong_goi_nho) prev.dong_goi_nho = row.dong_goi_nho;
                    if (prev.quy_cach_nho === null && row.quy_cach_nho !== null) prev.quy_cach_nho = row.quy_cach_nho;
                }
            } else {
                const dgChanged = row.dong_goi && row.dong_goi !== (existingSp.dong_goi || '');
                const qcChanged = row.quy_cach !== null && row.quy_cach !== existingSp.quy_cach;
                const dgNhoChanged = row.dong_goi_nho && row.dong_goi_nho !== (existingSp.dong_goi_nho || '');
                const qcNhoChanged = row.quy_cach_nho !== null && row.quy_cach_nho !== existingSp.quy_cach_nho;
                if (dgChanged || qcChanged || dgNhoChanged || qcNhoChanged) {
                    const patch = updateSpMap.get(existingSp.ma_vt) || {};
                    if (dgChanged) patch.dong_goi = row.dong_goi;
                    if (qcChanged) patch.quy_cach = row.quy_cach;
                    if (qcNhoChanged) {
                        patch.quy_cach_nho = row.quy_cach_nho;
                        const activeOuterDg = patch.dong_goi || existingSp.dong_goi || row.dong_goi || '';
                        if (!existingSp.dong_goi_nho && !dgNhoChanged) {
                            const cand = row.dong_goi_nho || getDefaultInnerPackagingUnit(activeOuterDg, row.quy_cach_nho);
                            if (cand && !isDuplicatePackagingUnit(activeOuterDg, cand)) patch.dong_goi_nho = cand;
                        }
                    }
                    if (dgNhoChanged) patch.dong_goi_nho = row.dong_goi_nho;
                    updateSpMap.set(existingSp.ma_vt, patch);
                }
            }
        });

        // Bước A: Tạo các sản phẩm mới vào bảng san_pham
        const newSpList = Array.from(newSpMap.values());
        const chunkSize = 200;
        if (newSpList.length > 0) {
            for (let i = 0; i < newSpList.length; i += chunkSize) {
                const chunk = newSpList.slice(i, i + chunkSize);
                const { error: spErr } = await sb
                    .from('san_pham')
                    .upsert(chunk, { onConflict: 'ma_vt', ignoreDuplicates: true });
                if (spErr) throw new Error(`Lỗi tạo mã sản phẩm mới: ${spErr.message}`);
            }
        }

        // Bước B: Cập nhật dong_goi / quy_cach cho sản phẩm cũ nếu người dùng có điền/thay đổi
        if (updateSpMap.size > 0) {
            const updateTasks = Array.from(updateSpMap.entries()).map(([maVt, patch]) =>
                sb.from('san_pham').update(patch).eq('ma_vt', maVt)
            );
            const updateResults = await Promise.all(updateTasks);
            for (const res of updateResults) {
                if (res.error) throw new Error(`Lỗi cập nhật quy cách/đóng gói SP: ${res.error.message}`);
            }
        }

        // Bước C: Thêm toàn bộ các dòng tồn kho vào bảng ton_kho
        const tonKhoPayloads = validRows.map(row => ({
            ma_vach: row.ma_vach,
            ma_vt: row.ma_vt,
            ten_vt: row.ten_vt,
            lot: row.lot,
            date: row.date,
            ton_dau: row.ton_dau,
            nhap: 0,
            xuat: 0,
            tinh_trang: row.tinh_trang,
            tray: row.tray,
            nganh: row.nganh,
            phu_trach: row.phu_trach,
            note: row.note
        }));

        for (let i = 0; i < tonKhoPayloads.length; i += chunkSize) {
            const chunk = tonKhoPayloads.slice(i, i + chunkSize);
            const { error: tkErr } = await sb.from('ton_kho').insert(chunk);
            if (tkErr) throw new Error(`Lỗi lưu tồn kho: ${tkErr.message}`);
        }

        sanPhamLookupCache.clear();
        closeTonKhoExcelModal();

        const summaryParts = [`Đã lưu ${tonKhoPayloads.length} dòng tồn kho`];
        if (newSpList.length > 0) summaryParts.push(`tạo mới ${newSpList.length} mã SP`);
        if (updateSpMap.size > 0) summaryParts.push(`cập nhật QC/ĐG ${updateSpMap.size} mã SP`);
        showToast(`${summaryParts.join(' · ')}!`, 'success');

        fetchTonKho(1, false);
        if (newSpList.length > 0 || updateSpMap.size > 0) {
            fetchSanPham(viewStates['view-san-pham']?.currentPage || 1, false);
        }
    } catch (err) {
        console.error('Lỗi lưu nhập tồn kho Excel:', err);
        showToast(err.message || 'Đã xảy ra lỗi khi lưu dữ liệu.', 'error');
    } finally {
        tkExcelState.isSaving = false;
        showLoading(false);
        refreshTkExcelGridState();
    }
}

function initTonKhoExcelModalEvents() {
    if (tkExcelState.eventsBound) return;
    const modal = document.getElementById('ton-kho-excel-modal');
    const tbody = document.getElementById('tk-excel-table-body');
    if (!modal || !tbody) return;
    tkExcelState.eventsBound = true;

    const closeBtn = document.getElementById('tk-excel-close-btn');
    const cancelBtn = document.getElementById('tk-excel-cancel-btn');
    const addRowBtn = document.getElementById('tk-excel-add-row-btn');
    const add10Btn = document.getElementById('tk-excel-add-10-btn');
    const cleanEmptyBtn = document.getElementById('tk-excel-clean-empty-btn');
    const clearAllBtn = document.getElementById('tk-excel-clear-all-btn');
    const downloadTplBtn = document.getElementById('tk-excel-download-tpl-btn');
    const saveBtn = document.getElementById('tk-excel-save-btn');

    initTkExcelModalResizeAndDrag();

    if (closeBtn) closeBtn.addEventListener('click', requestCloseTonKhoExcelModal);
    if (cancelBtn) cancelBtn.addEventListener('click', requestCloseTonKhoExcelModal);
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        const confirmModal = document.getElementById('confirm-modal');
        if (confirmModal && !confirmModal.classList.contains('hidden')) return;
        const ddEl = tkExcelState.dropdown.el;
        if (ddEl && !ddEl.classList.contains('hidden')) return;
        if (!modal.classList.contains('hidden')) {
            e.preventDefault();
            requestCloseTonKhoExcelModal();
        }
    });
    if (addRowBtn) {
        addRowBtn.addEventListener('click', () => {
            const newTr = addTkExcelRows(1);
            newTr?.querySelector('[data-field="ma_vt"]')?.focus();
        });
    }
    if (add10Btn) add10Btn.addEventListener('click', () => addTkExcelRows(10));
    if (downloadTplBtn) downloadTplBtn.addEventListener('click', downloadTkExcelTemplate);
    if (saveBtn) saveBtn.addEventListener('click', handleSaveTonKhoExcel);

    if (cleanEmptyBtn) {
        cleanEmptyBtn.addEventListener('click', () => {
            const rows = Array.from(tbody.querySelectorAll('tr.tk-excel-row'));
            let removed = 0;
            rows.forEach(tr => {
                if (getTkExcelRowData(tr).isEmpty) {
                    tr.remove();
                    removed++;
                }
            });
            if (tbody.querySelectorAll('tr.tk-excel-row').length === 0) {
                addTkExcelRows(5);
            } else {
                refreshTkExcelGridState();
            }
            if (removed > 0) showToast(`Đã xóa ${removed} dòng trống.`, 'info');
        });
    }

    if (clearAllBtn) {
        clearAllBtn.addEventListener('click', async () => {
            const nonEmpty = Array.from(tbody.querySelectorAll('tr.tk-excel-row')).filter(tr => !getTkExcelRowData(tr).isEmpty).length;
            if (nonEmpty > 0) {
                const ok = await showConfirm(`Xóa toàn bộ ${nonEmpty} dòng đang nhập trong bảng?`);
                if (!ok) return;
            }
            tbody.innerHTML = '';
            addTkExcelRows(10);
            tbody.querySelector('tr.tk-excel-row input[data-field="ma_vt"]')?.focus();
        });
    }

    // Event delegation trong tbody
    tbody.addEventListener('paste', (e) => {
        closeTkExcelDropdown();
        handleTkExcelPaste(e);
    });
    tbody.addEventListener('keydown', handleTkExcelKeydown);

    // Mở dropdown nội bộ của app & hiện nút kéo fill xuống kiểu Excel (■) khi focus ô
    tbody.addEventListener('focus', (e) => {
        const el = e.target;
        if (!el || !el.classList.contains('tk-excel-input')) return;
        showTkExcelFillHandle(el);
        if (el.classList.contains('tk-excel-has-dd')) {
            openTkExcelDropdown(el, { filterByInput: false });
        } else {
            closeTkExcelDropdown();
        }
    }, true);

    tbody.addEventListener('click', (e) => {
        const delBtn = e.target.closest('.tk-excel-del-row-btn');
        if (delBtn) {
            closeTkExcelDropdown();
            const tr = delBtn.closest('tr.tk-excel-row');
            if (tr) tr.remove();
            if (tbody.querySelectorAll('tr.tk-excel-row').length === 0) {
                addTkExcelRows(5);
            } else {
                refreshTkExcelGridState();
            }
            return;
        }
        const ddInput = e.target.closest('.tk-excel-has-dd');
        if (ddInput && !ddInput.disabled) {
            openTkExcelDropdown(ddInput, { filterByInput: false });
        }
    });

    // Đóng dropdown khi cuộn bảng, đổi kích thước cửa sổ hoặc click ra ngoài
    const gridScrollBox = document.getElementById('tk-excel-table')?.closest('.overflow-auto');
    if (gridScrollBox) {
        gridScrollBox.addEventListener('scroll', closeTkExcelDropdown, { passive: true });
    }
    window.addEventListener('resize', closeTkExcelDropdown, { passive: true });
    document.addEventListener('mousedown', (e) => {
        const dd = tkExcelState.dropdown;
        if (!dd.el || dd.el.classList.contains('hidden')) return;
        if (dd.el.contains(e.target) || (dd.input && dd.input.contains(e.target))) return;
        closeTkExcelDropdown();
    });

    tbody.addEventListener('input', (e) => {
        const el = e.target;
        if (!el || !el.classList.contains('tk-excel-input')) return;
        const tr = el.closest('tr.tk-excel-row');
        if (!tr) return;
        const field = el.dataset.field;

        if (field === 'tray') {
            const pos = el.selectionStart;
            const upper = el.value.toUpperCase();
            if (el.value !== upper) {
                el.value = upper;
                try { el.setSelectionRange(pos, pos); } catch (_) {}
            }
        } else if (field === 'ma_vt') {
            syncTkExcelRowSanPham(tr, { preserveUserValues: false, fromMaVtChange: true });
            debouncedCheckTkExcelDb();
        } else if (field === 'lot') {
            debouncedCheckTkExcelDb();
        } else if (field === 'date') {
            syncTkExcelRowTinhTrang(tr);
            debouncedCheckTkExcelDb();
        } else if (field === 'nganh') {
            const matched = tkExcelState.nganhOwnerMap.get(el.value.trim().toLowerCase());
            const ptEl = tr.querySelector('[data-field="phu_trach"]');
            if (matched?.phu_trach && ptEl && !ptEl.value.trim()) {
                ptEl.value = matched.phu_trach;
            }
            propagateNewProductFieldToSiblings(tr, 'nganh');
            openTkExcelDropdown(el, { filterByInput: true });
        } else if (['dong_goi', 'dong_goi_nho', 'phu_trach'].includes(field)) {
            propagateNewProductFieldToSiblings(tr, field);
            openTkExcelDropdown(el, { filterByInput: true });
        } else if (['ten_vt', 'quy_cach', 'quy_cach_nho'].includes(field)) {
            propagateNewProductFieldToSiblings(tr, field);
        }

        refreshTkExcelGridState();
    });

    tbody.addEventListener('blur', (e) => {
        const el = e.target;
        if (!el || !el.classList.contains('tk-excel-input')) return;
        const tr = el.closest('tr.tk-excel-row');
        if (!tr) return;
        const field = el.dataset.field;

        if (tkExcelState.dropdown.input === el) {
            closeTkExcelDropdown();
        }

        if (field === 'date' && el.value.trim()) {
            const norm = normalizeTkExcelDate(el.value);
            if (norm !== el.value) el.value = norm;
            syncTkExcelRowTinhTrang(tr);
            refreshTkExcelGridState();
            debouncedCheckTkExcelDb();
        } else if (field === 'tray' && el.value.trim()) {
            el.value = el.value.trim().toUpperCase();
        } else if (field === 'ma_vt' && el.value.trim()) {
            syncTkExcelRowSanPham(tr, { preserveUserValues: true, fromMaVtChange: false });
            refreshTkExcelGridState();
            debouncedCheckTkExcelDb();
        }
    }, true);

    tbody.addEventListener('change', (e) => {
        const el = e.target;
        if (!el || !el.classList.contains('tk-excel-input')) return;
        refreshTkExcelGridState();
    });
}

function initTkExcelModalResizeAndDrag() {
    const box = document.getElementById('tk-excel-modal-box');
    const header = document.getElementById('tk-excel-header');
    const handleRight = document.getElementById('tk-excel-resize-right');
    const handleBottom = document.getElementById('tk-excel-resize-bottom');
    const handleCorner = document.getElementById('tk-excel-resize-corner');
    if (!box) return;

    // Kéo header để di chuyển khung bảng
    if (header) {
        header.addEventListener('mousedown', (e) => {
            if (e.target.closest('button')) return;
            e.preventDefault();
            closeTkExcelDropdown();

            const rect = box.getBoundingClientRect();
            const startX = e.clientX;
            const startY = e.clientY;
            const initLeft = rect.left;
            const initTop = rect.top;

            box.style.position = 'fixed';
            box.style.margin = '0';
            box.style.left = `${initLeft}px`;
            box.style.top = `${initTop}px`;
            box.style.width = `${rect.width}px`;
            box.style.height = `${rect.height}px`;

            const onMove = (ev) => {
                const maxL = Math.max(8, window.innerWidth - box.offsetWidth - 8);
                const maxT = Math.max(8, window.innerHeight - box.offsetHeight - 8);
                const newL = Math.max(8, Math.min(initLeft + (ev.clientX - startX), maxL));
                const newT = Math.max(8, Math.min(initTop + (ev.clientY - startY), maxT));
                box.style.left = `${newL}px`;
                box.style.top = `${newT}px`;
            };
            const onUp = () => {
                document.removeEventListener('mousemove', onMove);
                document.removeEventListener('mouseup', onUp);
            };
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        });

        // Double-click header để phóng to / thu về mặc định
        header.addEventListener('dblclick', (e) => {
            if (e.target.closest('button')) return;
            closeTkExcelDropdown();
            const isMax = box.dataset.maximized === 'true';
            if (isMax) {
                box.dataset.maximized = 'false';
                box.style.position = '';
                box.style.left = '';
                box.style.top = '';
                box.style.width = 'min(1300px, 96vw)';
                box.style.height = '82vh';
            } else {
                box.dataset.maximized = 'true';
                box.style.position = '';
                box.style.left = '';
                box.style.top = '';
                box.style.width = '98vw';
                box.style.height = '95vh';
            }
        });
    }

    // Kéo cạnh phải / cạnh đáy / góc phải-dưới để kéo dãn hoặc thu hẹp khung bảng
    const bindResize = (handle, dirX, dirY) => {
        if (!handle) return;
        handle.addEventListener('mousedown', (e) => {
            e.preventDefault();
            e.stopPropagation();
            closeTkExcelDropdown();

            const rect = box.getBoundingClientRect();
            const startX = e.clientX;
            const startY = e.clientY;
            const startW = rect.width;
            const startH = rect.height;

            box.style.position = 'fixed';
            box.style.margin = '0';
            box.style.left = `${rect.left}px`;
            box.style.top = `${rect.top}px`;
            box.style.width = `${startW}px`;
            box.style.height = `${startH}px`;
            box.dataset.maximized = 'false';
            document.body.style.userSelect = 'none';

            const onMove = (ev) => {
                if (dirX) {
                    const maxW = window.innerWidth - rect.left - 8;
                    const nextW = Math.max(640, Math.min(startW + (ev.clientX - startX), maxW));
                    box.style.width = `${nextW}px`;
                }
                if (dirY) {
                    const maxH = window.innerHeight - rect.top - 8;
                    const nextH = Math.max(340, Math.min(startH + (ev.clientY - startY), maxH));
                    box.style.height = `${nextH}px`;
                }
            };
            const onUp = () => {
                document.body.style.userSelect = '';
                document.removeEventListener('mousemove', onMove);
                document.removeEventListener('mouseup', onUp);
            };
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        });
    };

    bindResize(handleRight, true, false);
    bindResize(handleBottom, false, true);
    bindResize(handleCorner, true, true);
}

// ============================================================================
// EXCEL FILL-DOWN HANDLE (■ KÉO XUỐNG / NHÁY ĐÚP / CTRL+D)
// ============================================================================

function getTkExcelAutoFillTargets(rowEls, startRowIdx) {
    if (startRowIdx < 0 || startRowIdx >= rowEls.length - 1) return [];
    let lastDataIdx = -1;
    for (let i = startRowIdx + 1; i < rowEls.length; i++) {
        if (!getTkExcelRowData(rowEls[i]).isEmpty) {
            lastDataIdx = i;
        }
    }
    const endIdx = lastDataIdx > startRowIdx ? lastDataIdx : rowEls.length - 1;
    return rowEls.slice(startRowIdx + 1, endIdx + 1);
}

function applyTkExcelFillDown(sourceTr, field, rawValue, targetRows) {
    if (!field || !targetRows || targetRows.length === 0) return 0;

    let fillVal = String(rawValue ?? '').trim();
    if (field === 'date') fillVal = normalizeTkExcelDate(fillVal);
    if (field === 'tray') fillVal = fillVal.toUpperCase();

    let filledCount = 0;
    targetRows.forEach(tr => {
        const targetEl = tr.querySelector(`[data-field="${field}"]`);
        if (!targetEl) return;

        // Không ghi đè Tên VT của SP cũ hoặc Tình trạng đang bị khóa theo hạn dùng
        if (field === 'ten_vt' && targetEl.readOnly) return;
        if (field === 'tinh_trang' && targetEl.disabled) return;

        const wasReadonly = targetEl.readOnly;
        if (field === 'tinh_trang' && wasReadonly) targetEl.readOnly = false;
        targetEl.value = fillVal;
        if (field === 'tinh_trang' && wasReadonly) targetEl.readOnly = true;

        if (field === 'ma_vt') {
            syncTkExcelRowSanPham(tr, { preserveUserValues: true, fromMaVtChange: false });
        } else if (field === 'date') {
            syncTkExcelRowTinhTrang(tr);
        } else if (field === 'tinh_trang') {
            syncTkExcelRowTinhTrang(tr, fillVal);
        } else if (field === 'nganh') {
            const matched = tkExcelState.nganhOwnerMap.get(fillVal.toLowerCase());
            const ptEl = tr.querySelector('[data-field="phu_trach"]');
            if (matched?.phu_trach && ptEl && !ptEl.value.trim()) {
                ptEl.value = matched.phu_trach;
            }
            propagateNewProductFieldToSiblings(tr, 'nganh');
        } else if (['ten_vt', 'quy_cach', 'dong_goi', 'quy_cach_nho', 'dong_goi_nho', 'phu_trach'].includes(field)) {
            propagateNewProductFieldToSiblings(tr, field);
        }

        filledCount++;
    });

    if (filledCount > 0) {
        refreshTkExcelGridState();
        if (['ma_vt', 'lot', 'date'].includes(field)) {
            debouncedCheckTkExcelDb();
        }
        showToast(`Đã điền xuống ${filledCount} dòng`, 'success');
    }
    return filledCount;
}

function hideTkExcelFillHandle() {
    const fh = tkExcelState.fillHandle;
    if (fh.el && fh.el.parentNode) {
        fh.el.parentNode.removeChild(fh.el);
    }
    if (fh.td) {
        fh.td.style.position = '';
    }
    fh.td = null;
    fh.input = null;
}

function ensureTkExcelFillHandleEl() {
    const fh = tkExcelState.fillHandle;
    if (fh.el) return fh.el;

    const handle = document.createElement('div');
    handle.id = 'tk-excel-fill-handle';
    handle.title = 'Kéo xuống hoặc nháy đúp để điền giống nhau xuống các dòng dưới (Ctrl+D)';
    handle.style.cssText = 'position:absolute; right:-3px; bottom:-3px; width:8px; height:8px; background:#0a6ed1; border:1px solid #fff; border-radius:1px; cursor:crosshair; z-index:15; box-shadow:0 0 0 1px rgba(10,110,209,0.35);';

    // Nháy đúp góc vuông ■ -> tự fill xuống hết các dòng dữ liệu bên dưới
    handle.addEventListener('dblclick', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const srcInput = fh.input;
        if (!srcInput) return;
        const tbody = document.getElementById('tk-excel-table-body');
        const srcTr = srcInput.closest('tr.tk-excel-row');
        if (!tbody || !srcTr) return;
        const rowEls = Array.from(tbody.querySelectorAll('tr.tk-excel-row'));
        const startIdx = rowEls.indexOf(srcTr);
        const targets = getTkExcelAutoFillTargets(rowEls, startIdx);
        if (targets.length > 0) {
            applyTkExcelFillDown(srcTr, srcInput.dataset.field, srcInput.value, targets);
        }
    });

    // Kéo chuột từ góc vuông ■ xuống các dòng bên dưới
    handle.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        closeTkExcelDropdown();

        const srcInput = fh.input;
        if (!srcInput) return;
        const tbody = document.getElementById('tk-excel-table-body');
        const srcTr = srcInput.closest('tr.tk-excel-row');
        if (!tbody || !srcTr) return;

        const field = srcInput.dataset.field;
        const rowEls = Array.from(tbody.querySelectorAll('tr.tk-excel-row'));
        const startIdx = rowEls.indexOf(srcTr);
        if (startIdx < 0) return;

        fh.isDragging = true;
        document.body.style.cursor = 'crosshair';
        document.body.style.userSelect = 'none';

        let currentEndIdx = startIdx;
        let highlightedTds = [];

        const clearPreview = () => {
            highlightedTds.forEach(td => {
                td.style.outline = '';
                td.style.outlineOffset = '';
                td.style.backgroundColor = '';
            });
            highlightedTds = [];
        };

        const updatePreview = (endIdx) => {
            clearPreview();
            currentEndIdx = Math.max(startIdx, Math.min(endIdx, rowEls.length - 1));
            for (let i = startIdx + 1; i <= currentEndIdx; i++) {
                const targetInput = rowEls[i].querySelector(`[data-field="${field}"]`);
                const td = targetInput?.closest('td');
                if (td) {
                    td.style.outline = '1.5px dashed #0a6ed1';
                    td.style.outlineOffset = '-1.5px';
                    td.style.backgroundColor = 'rgba(10, 110, 209, 0.08)';
                    highlightedTds.push(td);
                }
            }
        };

        const onMouseMove = (ev) => {
            let hitIdx = startIdx;
            for (let i = startIdx; i < rowEls.length; i++) {
                const rRect = rowEls[i].getBoundingClientRect();
                if (ev.clientY >= rRect.top) {
                    hitIdx = i;
                } else {
                    break;
                }
            }
            if (hitIdx !== currentEndIdx) {
                updatePreview(hitIdx);
            }
        };

        const onMouseUp = () => {
            fh.isDragging = false;
            document.body.style.cursor = '';
            document.body.style.userSelect = '';
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);
            clearPreview();

            if (currentEndIdx > startIdx) {
                const targets = rowEls.slice(startIdx + 1, currentEndIdx + 1);
                applyTkExcelFillDown(srcTr, field, srcInput.value, targets);
            }
        };

        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
    });

    fh.el = handle;
    return handle;
}

function showTkExcelFillHandle(input) {
    if (!input || input.disabled) {
        hideTkExcelFillHandle();
        return;
    }
    const td = input.closest('td');
    if (!td) return;

    const fh = tkExcelState.fillHandle;
    if (fh.td && fh.td !== td) {
        fh.td.style.position = '';
    }

    td.style.position = 'relative';
    const handle = ensureTkExcelFillHandleEl();
    td.appendChild(handle);
    fh.td = td;
    fh.input = input;
}
