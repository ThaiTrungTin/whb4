

import { sb, cache, currentUser, showLoading, showToast, showConfirm, DEFAULT_AVATAR_URL, updateSidebarAvatar, sanitizeFileName, onlineUsers } from './app.js';

let selectedAvatarFile = null;
let currentSearchTerm = '';
let cachedEnrichedNganh = [];

const AVAILABLE_VIEWS = [
    { id: 'view-phat-trien', label: 'Tổng Quan' },
    { id: 'view-san-pham', label: 'Sản Phẩm' },
    { id: 'view-ton-kho', label: 'Tồn Kho' },
    { id: 'view-don-hang', label: 'Đơn Hàng' },
    { id: 'view-chi-tiet', label: 'Chi Tiết' }
];

function removeVietnameseTones(str) {
    if (!str) return '';
    return String(str)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, m => (m === 'đ' ? 'd' : 'D'))
        .toLowerCase()
        .trim();
}

function escapeHtmlAttr(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatTimeAgo(isoString) {
    if (!isoString) return '';
    try {
        const then = new Date(isoString).getTime();
        if (isNaN(then)) return '';
        const diff = Math.max(0, Math.floor((Date.now() - then) / 1000));
        if (diff < 60) return `${diff}s trước`;
        const mins = Math.floor(diff / 60);
        if (mins < 60) return `${mins} phút trước`;
        const hours = Math.floor(mins / 60);
        if (hours < 24) return `${hours} giờ trước`;
        const days = Math.floor(hours / 24);
        return `${days} ngày trước`;
    } catch (e) {
        return '';
    }
}

function matchesUser(user, term) {
    if (!term) return true;
    const cleanTerm = removeVietnameseTones(term);
    const presence = onlineUsers.get(user.gmail);
    const status = presence ? (presence.status || 'online') : 'offline';
    const statusLabel = status === 'online' ? 'dang hoat dong online' : (status === 'away' ? 'vang mat away' : 'ngoai tuyen offline');
    const combined = [
        user.ho_ten,
        user.gmail,
        user.phan_quyen,
        user.stt || 'Chờ Duyệt',
        user.xem_view,
        user.xem_data,
        statusLabel
    ].map(v => removeVietnameseTones(v || '')).join(' ');
    return cleanTerm.split(/\s+/).filter(Boolean).every(tok => combined.includes(tok));
}

function openMultiSelectDroplist(button, options, currentSelected, onApply, title = 'Lựa chọn') {
    if (!button) return;
    const oldPopover = document.getElementById('settings-droplist-popover');
    if (oldPopover) oldPopover.remove();

    const popover = document.createElement('div');
    popover.id = 'settings-droplist-popover';
    const isMobile = window.innerWidth <= 768;

    popover.className = isMobile
        ? 'fixed inset-x-4 top-20 bottom-20 z-[100] bg-white border border-gray-200 rounded-xl shadow-xl p-3 flex flex-col'
        : 'fixed z-[100] bg-white border border-gray-200 rounded-xl shadow-xl p-3 flex flex-col w-[300px] text-xs';

    if (!isMobile) {
        const rect = button.getBoundingClientRect();
        let top = rect.bottom + 6;
        let left = rect.left;
        if (left + 300 > window.innerWidth) left = window.innerWidth - 315;
        if (top + 340 > window.innerHeight) top = rect.top - 340;
        popover.style.top = `${Math.max(10, top)}px`;
        popover.style.left = `${Math.max(10, left)}px`;
    }

    const selectedSet = new Set((currentSelected || []).map(s => String(s).trim()).filter(Boolean));

    popover.innerHTML = `
        <div class="flex items-center justify-between pb-2 mb-2 border-b border-gray-100">
            <span class="font-bold text-gray-800 text-xs">${escapeHtmlAttr(title)}</span>
            <button id="droplist-close" type="button" class="text-gray-400 hover:text-gray-600 p-0.5 rounded text-base leading-none">&times;</button>
        </div>
        <div class="relative mb-2">
            <input type="text" id="droplist-search" placeholder="Lọc nhanh..."
                class="w-full pl-7 pr-2 py-1 text-xs bg-gray-50 border border-gray-200 rounded-md outline-none focus:bg-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500">
            <svg class="w-3.5 h-3.5 text-gray-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path>
            </svg>
        </div>
        <div class="flex items-center justify-between text-[11px] text-gray-500 mb-1.5 px-0.5">
            <span>Đã chọn: <b class="text-blue-600" id="droplist-selected-count">${selectedSet.size}</b>/${options.length}</span>
            <div class="flex items-center gap-2">
                <button type="button" id="droplist-select-all" class="text-blue-600 hover:underline font-medium">Tất cả</button>
                <span class="text-gray-300">|</span>
                <button type="button" id="droplist-clear-all" class="text-gray-500 hover:text-red-600 font-medium">Bỏ chọn</button>
            </div>
        </div>
        <div id="droplist-items" class="max-h-[220px] overflow-y-auto space-y-0.5 border border-gray-100 rounded-md p-1 bg-gray-50/50">
            ${options.map(opt => `
                <label class="flex items-center px-2 py-1.5 hover:bg-blue-50/80 rounded cursor-pointer transition-colors text-xs text-gray-700">
                    <input type="checkbox" value="${escapeHtmlAttr(opt.id)}" class="droplist-cb w-3.5 h-3.5 rounded text-blue-600 border-gray-300 focus:ring-0 mr-2 cursor-pointer" ${selectedSet.has(opt.id) ? 'checked' : ''}>
                    <span class="flex-1 truncate font-medium">${escapeHtmlAttr(opt.label)}</span>
                    ${opt.subInfo ? `<span class="text-[10px] text-gray-400 ml-1.5 flex-shrink-0">${escapeHtmlAttr(opt.subInfo)}</span>` : ''}
                </label>
            `).join('')}
        </div>
        <div class="mt-2.5 pt-2 border-t border-gray-100 flex items-center justify-end gap-2">
            <button type="button" id="droplist-cancel" class="px-2.5 py-1 text-xs text-gray-500 hover:bg-gray-100 rounded-md font-medium">Hủy</button>
            <button type="button" id="droplist-apply" class="px-3.5 py-1 text-xs bg-blue-600 hover:bg-blue-700 text-white rounded-md font-semibold shadow-sm">Xác nhận</button>
        </div>
    `;

    document.body.appendChild(popover);

    const countEl = popover.querySelector('#droplist-selected-count');
    const updateCount = () => {
        const count = popover.querySelectorAll('.droplist-cb:checked').length;
        if (countEl) countEl.textContent = count;
    };
    popover.querySelectorAll('.droplist-cb').forEach(cb => cb.addEventListener('change', updateCount));

    const searchInput = popover.querySelector('#droplist-search');
    searchInput.focus();
    searchInput.oninput = (e) => {
        const term = removeVietnameseTones(e.target.value);
        popover.querySelectorAll('#droplist-items label').forEach(label => {
            const text = removeVietnameseTones(label.textContent);
            label.classList.toggle('hidden', !text.includes(term));
        });
    };

    popover.querySelector('#droplist-select-all').onclick = () => {
        popover.querySelectorAll('#droplist-items label:not(.hidden) .droplist-cb').forEach(cb => cb.checked = true);
        updateCount();
    };
    popover.querySelector('#droplist-clear-all').onclick = () => {
        popover.querySelectorAll('.droplist-cb').forEach(cb => cb.checked = false);
        updateCount();
    };
    popover.querySelector('#droplist-close').onclick = () => popover.remove();
    popover.querySelector('#droplist-cancel').onclick = () => popover.remove();
    popover.querySelector('#droplist-apply').onclick = () => {
        const checkedValues = Array.from(popover.querySelectorAll('.droplist-cb:checked')).map(cb => cb.value);
        onApply(checkedValues);
        popover.remove();
    };

    const closeHandler = (e) => {
        if (!isMobile && !popover.contains(e.target) && !button.contains(e.target)) {
            popover.remove();
            document.removeEventListener('mousedown', closeHandler);
        }
    };
    if (!isMobile) setTimeout(() => document.addEventListener('mousedown', closeHandler), 10);
}

async function handleProfileUpdate(e) {
    e.preventDefault();
    const ho_ten = document.getElementById('profile-ho-ten').value;
    const old_password = document.getElementById('profile-old-password').value.trim();
    const new_password = document.getElementById('profile-new-password').value.trim();
    const confirm_password = document.getElementById('profile-confirm-password').value.trim();
    let anh_dai_dien_url = document.getElementById('profile-current-avatar-url').value;
    const old_anh_dai_dien_url = currentUser.anh_dai_dien_url;

    showLoading(true);
    
    try {
        // Kiểm tra mật khẩu chính xác từ Database
        const { data: userFromDb, error: fetchError } = await sb
            .from('user')
            .select('mat_khau')
            .eq('gmail', currentUser.gmail)
            .single();

        if (fetchError || !userFromDb) {
            throw new Error("Không thể xác thực người dùng.");
        }

        if (userFromDb.mat_khau !== old_password) {
            showToast("Mật khẩu cũ không chính xác.", 'error');
            showLoading(false);
            return;
        }

        if (new_password && new_password !== confirm_password) {
            showToast("Mật khẩu mới không khớp.", 'error');
            showLoading(false);
            return;
        }
    
        if (ho_ten !== currentUser.ho_ten) {
            const { count, error } = await sb
                .from('user')
                .select('ho_ten', { count: 'exact', head: true })
                .eq('ho_ten', ho_ten)
                .neq('gmail', currentUser.gmail);

            if (error) {
                showToast(`Lỗi kiểm tra tên: ${error.message}`, 'error');
                showLoading(false);
                return;
            }

            if (count > 0) {
                showToast('Tên này đã được người dùng khác sử dụng.', 'error');
                showLoading(false);
                return;
            }
        }

        if (selectedAvatarFile) {
            const safeFileName = sanitizeFileName(`${currentUser.gmail}-${Date.now()}-${selectedAvatarFile.name}`);
            const filePath = `public/${safeFileName}`;

            const { error: uploadError } = await sb.storage.from('anh_dai_dien').upload(filePath, selectedAvatarFile);
            if (uploadError) throw new Error(`Lỗi tải ảnh lên: ${uploadError.message}`);

            const { data: urlData } = sb.storage.from('anh_dai_dien').getPublicUrl(filePath);
            anh_dai_dien_url = urlData.publicUrl;
        } 
        
        if ((selectedAvatarFile || !anh_dai_dien_url) && old_anh_dai_dien_url) {
             const oldFileName = old_anh_dai_dien_url.split('/').pop();
             await sb.storage.from('anh_dai_dien').remove([`public/${oldFileName}`]);
        }

        const updateData = { ho_ten, anh_dai_dien_url };
        if (new_password) {
            updateData.mat_khau = new_password;
        }

        const { data, error } = await sb.from('user').update(updateData).eq('gmail', currentUser.gmail).select().single();
        if (error) throw error;
        
        if (new_password) {
            showToast("Đổi mật khẩu thành công! Vui lòng đăng nhập lại.", "success");
            setTimeout(() => {
                sessionStorage.clear();
                window.location.href = 'login.html';
            }, 2000);
        } else {
            showToast("Cập nhật thông tin thành công!", "success");
            
            // Cập nhật dữ liệu vào Session và biến toàn cục
            sessionStorage.setItem('loggedInUser', JSON.stringify(data));
            Object.assign(currentUser, data); 
            
            // Cập nhật giao diện ngay lập tức
            const userHoTenEl = document.getElementById('user-ho-ten');
            if (userHoTenEl) userHoTenEl.textContent = data.ho_ten || 'User';
            
            document.getElementById('profile-form').reset();
            document.getElementById('profile-ho-ten').value = data.ho_ten;
            updateSidebarAvatar(data.anh_dai_dien_url);
            initProfileAvatarState();
        }

    } catch (error) {
        showToast(`Cập nhật thất bại: ${error.message}`, 'error');
    } finally {
        showLoading(false);
    }
}

async function fetchAllNganhEnriched() {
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
}

export async function fetchUsers() {
    const [{ data: users, error: userErr }, enrichedNganh] = await Promise.all([
        sb.from('user').select('*').order('ho_ten'),
        fetchAllNganhEnriched()
    ]);

    if (userErr) {
        showToast("Không thể tải danh sách nhân viên.", 'error');
        return;
    }

    cache.userList = users || [];
    cachedEnrichedNganh = enrichedNganh || [];

    const searchInput = document.getElementById('user-omni-search');
    if (searchInput && (searchInput.value === currentUser?.gmail || !currentSearchTerm)) {
        searchInput.value = '';
        currentSearchTerm = '';
        document.getElementById('user-omni-search-clear')?.classList.add('hidden');
    }

    filterAndRenderUsers();
}

export function filterAndRenderUsers() {
    const rawUsers = cache.userList || [];
    const term = currentSearchTerm.trim();
    const filteredUsers = term ? rawUsers.filter(u => matchesUser(u, term)) : rawUsers;
    renderUserList(filteredUsers, cachedEnrichedNganh, Boolean(term), rawUsers.length);
}

function renderUserList(users, allNganhEnriched = [], isSearching = false, totalCount = 0) {
    const container = document.getElementById('user-list-body');
    if (!container) return;
    container.innerHTML = '';

    const totalBadge = document.getElementById('user-total-badge');
    if (totalBadge) {
        totalBadge.textContent = isSearching ? `${users.length} / ${totalCount} thành viên` : `${users.length} thành viên`;
    }

    if (!users || users.length === 0) {
        container.innerHTML = `
            <tr>
                <td colspan="6" class="py-10 text-center text-gray-400">
                    <div class="flex flex-col items-center justify-center gap-1">
                        <span class="text-xs font-medium text-gray-500">Không tìm thấy thành viên nào phù hợp</span>
                    </div>
                </td>
            </tr>
        `;
        return;
    }

    const statusPriority = (gmail) => {
        const presence = onlineUsers.get(gmail);
        const status = presence ? (presence.status || 'online') : 'offline';
        if (status === 'online') return 0;
        if (status === 'away') return 1;
        return 2;
    };

    const myEmail = String(currentUser?.gmail || '').trim().toLowerCase();
    const sortedUsers = [...users].sort((a, b) => {
        const aIsMe = String(a.gmail || '').trim().toLowerCase() === myEmail;
        const bIsMe = String(b.gmail || '').trim().toLowerCase() === myEmail;
        if (aIsMe) return -1;
        if (bIsMe) return 1;
        const pDiff = statusPriority(a.gmail) - statusPriority(b.gmail);
        if (pDiff !== 0) return pDiff;
        return String(a.ho_ten || '').localeCompare(String(b.ho_ten || ''), 'vi');
    });

    sortedUsers.forEach(user => {
        const userEmail = String(user.gmail || '').trim().toLowerCase();
        const isMe = userEmail === myEmail;
        const viewCnt = (user.xem_view || '').split(',').map(s => s.trim()).filter(Boolean).length;
        const dataCnt = (user.xem_data || '').split(',').map(s => s.trim()).filter(Boolean).length;
        const isLocked = user.stt === 'Khóa';
        const isPending = !user.stt || user.stt === 'Chờ Duyệt';

        const presence = onlineUsers.get(user.gmail);
        const status = presence ? (presence.status || 'online') : 'offline';
        let statusDotClass = 'bg-gray-300';
        let statusBadgeText = 'Ngoại tuyến';
        let statusTextClass = 'text-gray-500';
        if (status === 'online') {
            statusDotClass = 'bg-green-500';
            statusBadgeText = 'Đang hoạt động';
            statusTextClass = 'text-green-600 font-medium';
        } else if (status === 'away') {
            statusDotClass = 'bg-yellow-400';
            statusBadgeText = 'Vắng mặt';
            statusTextClass = 'text-yellow-600 font-medium';
        }

        const lastSeenIso = (presence && presence.online_at) ? presence.online_at : (user.last_online_at || '');
        const lastSeenText = (status === 'offline' && lastSeenIso) ? ` • ${formatTimeAgo(lastSeenIso)}` : '';

        const tr = document.createElement('tr');
        tr.className = isMe
            ? 'bg-blue-50/50 hover:bg-blue-50/80 transition-colors'
            : (isLocked ? 'bg-red-50/40 hover:bg-red-50/60 transition-colors' : 'hover:bg-gray-50 transition-colors');

        const safeId = String(user.gmail || '').replace(/[^a-zA-Z0-9]/g, '');

        let statusActionBtnHtml = '';
        if (isLocked) {
            statusActionBtnHtml = `
                <button class="user-status-option flex items-center gap-2 w-full px-3 py-1.5 text-xs text-green-600 hover:bg-gray-50" data-gmail="${escapeHtmlAttr(user.gmail)}" data-status="Đã Duyệt">
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 11V7a4 4 0 118 0m-4 8v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z"></path></svg>
                    <span>Mở khóa</span>
                </button>`;
        } else {
            if (isPending) {
                statusActionBtnHtml += `
                <button class="user-status-option flex items-center gap-2 w-full px-3 py-1.5 text-xs text-green-600 hover:bg-gray-50" data-gmail="${escapeHtmlAttr(user.gmail)}" data-status="Đã Duyệt">
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg>
                    <span>Duyệt tài khoản</span>
                </button>`;
            }
            statusActionBtnHtml += `
                <button class="user-status-option flex items-center gap-2 w-full px-3 py-1.5 text-xs text-amber-600 hover:bg-gray-50" data-gmail="${escapeHtmlAttr(user.gmail)}" data-status="Khóa">
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path></svg>
                    <span>Khóa tài khoản</span>
                </button>`;
        }

        tr.innerHTML = `
            <td class="py-2.5 px-3 whitespace-nowrap">
                <div class="flex items-center gap-2.5">
                    <div class="relative flex-shrink-0">
                        <img src="${escapeHtmlAttr(user.anh_dai_dien_url || DEFAULT_AVATAR_URL)}" alt="Avatar" class="w-8 h-8 rounded-full object-cover border border-gray-200">
                        <span class="absolute -bottom-0.5 -right-0.5 block h-2.5 w-2.5 rounded-full ${statusDotClass} ring-2 ring-white"></span>
                    </div>
                    <div class="min-w-0">
                        <div class="flex items-center gap-1.5">
                            <span class="font-semibold text-gray-800 truncate">${escapeHtmlAttr(user.ho_ten || 'Chưa đặt tên')}</span>
                            ${isMe ? '<span class="text-[10px] bg-blue-100 text-blue-700 font-bold px-1.5 py-0 rounded">Bạn</span>' : ''}
                            ${isLocked ? '<span class="text-[10px] bg-red-100 text-red-600 font-bold px-1.5 py-0 rounded">Khóa</span>' : ''}
                            ${isPending && !isLocked ? '<span class="text-[10px] bg-yellow-100 text-yellow-700 font-bold px-1.5 py-0 rounded">Chờ duyệt</span>' : ''}
                        </div>
                        <p class="text-[11px] text-gray-400 truncate">${escapeHtmlAttr(user.gmail || '')}</p>
                    </div>
                </div>
            </td>
            <td class="py-2.5 px-2.5 whitespace-nowrap">
                <div class="flex items-center gap-1.5 ${statusTextClass}">
                    <span class="w-1.5 h-1.5 rounded-full ${statusDotClass}"></span>
                    <span>${statusBadgeText}${lastSeenText}</span>
                </div>
            </td>
            <td class="py-2.5 px-2.5 whitespace-nowrap">
                <select data-gmail="${escapeHtmlAttr(user.gmail)}" class="user-role-select bg-white border border-gray-200 rounded-md px-2 py-1 text-xs font-semibold text-gray-700 outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 cursor-pointer" ${isMe ? 'disabled' : ''}>
                    <option value="Admin" ${user.phan_quyen === 'Admin' ? 'selected' : ''}>Admin</option>
                    <option value="User" ${user.phan_quyen === 'User' ? 'selected' : ''}>User</option>
                    <option value="View" ${user.phan_quyen === 'View' ? 'selected' : ''}>View</option>
                </select>
            </td>
            <td class="py-2.5 px-2.5 whitespace-nowrap text-center">
                <button type="button" class="trigger-view-list inline-flex items-center gap-1 px-2 py-1 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-md font-medium text-xs transition-colors" data-gmail="${escapeHtmlAttr(user.gmail)}">
                    <span>${viewCnt} view</span>
                    <svg class="w-3 h-3 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M19 9l-7 7-7-7" stroke-width="2" stroke-linecap="round"></path></svg>
                </button>
            </td>
            <td class="py-2.5 px-2.5 whitespace-nowrap text-center">
                <button type="button" class="trigger-data-list inline-flex items-center gap-1 px-2 py-1 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-md font-medium text-xs transition-colors" data-gmail="${escapeHtmlAttr(user.gmail)}">
                    <span>${dataCnt > 0 ? `${dataCnt} ngành` : (user.phan_quyen === 'Admin' ? 'Tất cả' : '0 ngành')}</span>
                    <svg class="w-3 h-3 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M19 9l-7 7-7-7" stroke-width="2" stroke-linecap="round"></path></svg>
                </button>
            </td>
            <td class="py-2.5 px-2.5 whitespace-nowrap text-right relative">
                <button type="button" data-gmail="${escapeHtmlAttr(user.gmail)}" class="user-options-btn p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-md transition-colors" ${isMe ? 'disabled' : ''}>
                    <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path d="M10 6a2 2 0 110-4 2 2 0 010 4zM10 12a2 2 0 110-4 2 2 0 010 4zM10 18a2 2 0 110-4 2 2 0 010 4z"></path></svg>
                </button>
                <div id="options-popover-${safeId}" class="hidden absolute right-2 top-9 w-44 bg-white rounded-lg shadow-xl border border-gray-200 py-1 z-50 text-left">
                    <button class="change-name-btn flex items-center gap-2 w-full px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50" data-gmail="${escapeHtmlAttr(user.gmail)}" data-name="${escapeHtmlAttr(user.ho_ten || '')}">
                        <svg class="w-3.5 h-3.5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"></path></svg>
                        <span>Đổi tên</span>
                    </button>
                    <button class="reset-password-btn flex items-center gap-2 w-full px-3 py-1.5 text-xs text-indigo-600 hover:bg-gray-50" data-gmail="${escapeHtmlAttr(user.gmail)}">
                        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z"></path></svg>
                        <span>Đặt lại mật khẩu</span>
                    </button>
                    <div class="h-px bg-gray-100 my-1"></div>
                    ${statusActionBtnHtml}
                    <button class="user-delete-option flex items-center gap-2 w-full px-3 py-1.5 text-xs text-red-600 font-semibold hover:bg-red-50" data-gmail="${escapeHtmlAttr(user.gmail)}">
                        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                        <span>Xóa tài khoản</span>
                    </button>
                </div>
            </td>
        `;

        tr.querySelector('.trigger-view-list').onclick = (e) => {
            openMultiSelectDroplist(e.currentTarget, AVAILABLE_VIEWS, (user.xem_view || '').split(','), async (vals) => {
                showLoading(true);
                const { error } = await sb.from('user').update({ xem_view: vals.join(',') }).eq('gmail', user.gmail);
                showLoading(false);
                if (!error) {
                    user.xem_view = vals.join(',');
                    filterAndRenderUsers();
                    showToast("Đã cập nhật phân quyền view.", "success");
                } else {
                    showToast(`Lỗi cập nhật view: ${error.message}`, "error");
                }
            }, 'Phân quyền Menu View');
        };

        tr.querySelector('.trigger-data-list').onclick = (e) => {
            openMultiSelectDroplist(e.currentTarget, allNganhEnriched, (user.xem_data || '').split(','), async (vals) => {
                showLoading(true);
                const { error } = await sb.from('user').update({ xem_data: vals.join(',') }).eq('gmail', user.gmail);
                showLoading(false);
                if (!error) {
                    user.xem_data = vals.join(',');
                    filterAndRenderUsers();
                    showToast("Đã cập nhật phân quyền ngành.", "success");
                } else {
                    showToast(`Lỗi cập nhật ngành: ${error.message}`, "error");
                }
            }, 'Phân quyền Dữ liệu Ngành');
        };

        container.appendChild(tr);
    });
}

async function handleRoleChange(e) {
    const gmail = e.target.dataset.gmail;
    const newRole = e.target.value;
    const originalRole = cache.userList.find(u => u.gmail === gmail)?.phan_quyen;
    
    if (!originalRole) return;

    const confirmed = await showConfirm(`Bạn có muốn đổi quyền của ${gmail} thành ${newRole}?`);
    if (!confirmed) {
        e.target.value = originalRole; 
        return;
    }

    showLoading(true);
    const { error } = await sb.from('user').update({ phan_quyen: newRole }).eq('gmail', gmail);
    showLoading(false);
    if (error) {
        showToast("Đổi quyền thất bại.", 'error');
        e.target.value = originalRole;
    } else {
        showToast("Đổi quyền thành công.", 'success');
        fetchUsers();
    }
}

async function handleUpdateUserStatus(gmail, newStatus) {
    showLoading(true);
    const { error } = await sb.from('user').update({ stt: newStatus }).eq('gmail', gmail);
    showLoading(false);
    if (error) {
        showToast(`Thay đổi trạng thái thất bại: ${error.message}`, 'error');
    } else {
        showToast("Cập nhật trạng thái thành công.", 'success');
        fetchUsers(); // Refresh list to show new status
    }
}

async function handleDeleteUser(gmail) {
    const userToDelete = cache.userList.find(u => u.gmail === gmail);
    if (!userToDelete) return;
    
    const confirmed = await showConfirm(`Bạn có chắc muốn xóa vĩnh viễn tài khoản của ${userToDelete.ho_ten}? Hành động này không thể hoàn tác.`);
    if (!confirmed) return;

    showLoading(true);
    try {
        if (userToDelete.anh_dai_dien_url) {
            const oldFileName = userToDelete.anh_dai_dien_url.split('/').pop();
            await sb.storage.from('anh_dai_dien').remove([`public/${oldFileName}`]);
        }
        
        const { error } = await sb.from('user').delete().eq('gmail', gmail);
        if (error) throw error;
        
        showToast("Đã xóa tài khoản thành công.", 'success');
        fetchUsers();
    } catch (error) {
        showToast(`Lỗi khi xóa tài khoản: ${error.message}`, 'error');
    } finally {
        showLoading(false);
    }
}


function openPasswordResetModal(gmail) {
    document.getElementById('reset-user-gmail').value = gmail;
    document.getElementById('reset-user-gmail-display').textContent = gmail;
    document.getElementById('password-reset-modal').classList.remove('hidden');
}

async function handlePasswordReset(e) {
    e.preventDefault();
    const gmail = document.getElementById('reset-user-gmail').value;
    const new_password = document.getElementById('reset-new-password').value;
    
    showLoading(true);
    const { error } = await sb.from('user').update({ mat_khau: new_password }).eq('gmail', gmail);
    showLoading(false);
    
    if (error) {
        showToast("Đặt lại mật khẩu thất bại.", 'error');
    } else {
        showToast("Đặt lại mật khẩu thành công.", 'success');
        document.getElementById('password-reset-modal').classList.add('hidden');
        document.getElementById('password-reset-form').reset();
    }
}

async function handleBackupExcel() {
    const confirmed = await showConfirm("Bạn có muốn sao lưu toàn bộ dữ liệu ra tệp Excel không? Quá trình này có thể mất một lúc.", "Xác nhận sao lưu");
    if (!confirmed) return;

    showLoading(true);
    showToast("Đang chuẩn bị dữ liệu sao lưu...", "info");

    const tablesToBackup = ['user', 'san_pham', 'ton_kho', 'don_hang', 'chi_tiet'];
    try {
        const results = await Promise.all(
            tablesToBackup.map(table => sb.from(table).select('*').limit(50000)) 
        );

        const workbook = XLSX.utils.book_new();

        for (let i = 0; i < tablesToBackup.length; i++) {
            const tableName = tablesToBackup[i];
            const { data, error } = results[i];

            if (error) {
                throw new Error(`Lỗi khi lấy dữ liệu từ bảng ${tableName}: ${error.message}`);
            }

            if(data){
                const worksheet = XLSX.utils.json_to_sheet(data);
                XLSX.utils.book_append_sheet(workbook, worksheet, tableName);
            }
        }

        const today = new Date().toISOString().slice(0, 10);
        XLSX.writeFile(workbook, `JNJ_Backup_${today}.xlsx`);
        showToast("Sao lưu Excel thành công!", "success");

    } catch (error) {
        console.error("Backup failed:", error);
        showToast(`Sao lưu thất bại: ${error.message}`, "error");
    } finally {
        showLoading(false);
    }
}

function jsonToCsv(jsonData) {
    if (!jsonData || jsonData.length === 0) {
        return '';
    }
    const keys = Object.keys(jsonData[0]);
    const csvRows = [];
    csvRows.push(keys.join(','));

    for (const row of jsonData) {
        const values = keys.map(key => {
            let cell = row[key];
            if (typeof cell === 'object' && cell !== null) {
                cell = JSON.stringify(cell);
            }
            cell = cell === null || cell === undefined ? '' : String(cell);
            
            if (/[",\n]/.test(cell)) {
                cell = `"${cell.replace(/"/g, '""')}"`;
            }
            return cell;
        });
        csvRows.push(values.join(','));
    }
    return csvRows.join('\n');
}

async function handleBackupCsv() {
    const confirmed = await showConfirm("Bạn có muốn sao lưu toàn bộ dữ liệu ra tệp CSV (nén ZIP) không? Quá trình này có thể mất một lúc.", "Xác nhận sao lưu CSV");
    if (!confirmed) return;

    showLoading(true);
    showToast("Đang chuẩn bị dữ liệu CSV...", "info");

    const tablesToBackup = ['user', 'san_pham', 'ton_kho', 'don_hang', 'chi_tiet'];
    try {
        const results = await Promise.all(
            tablesToBackup.map(table => sb.from(table).select('*').limit(50000))
        );

        const zip = new JSZip();

        for (let i = 0; i < tablesToBackup.length; i++) {
            const tableName = tablesToBackup[i];
            const { data, error } = results[i];

            if (error) {
                throw new Error(`Lỗi khi lấy dữ liệu từ bảng ${tableName}: ${error.message}`);
            }

            if(data){
                const csvData = jsonToCsv(data);
                zip.file(`${tableName}.csv`, csvData);
            }
        }
        
        const zipContent = await zip.generateAsync({ type: "blob" });
        const today = new Date().toISOString().slice(0, 10);
        const link = document.createElement("a");
        link.href = URL.createObjectURL(zipContent);
        link.download = `JNJ_Backup_CSV_${today}.zip`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        showToast("Sao lưu CSV (ZIP) thành công!", "success");

    } catch (error) {
        console.error("CSV Backup failed:", error);
        showToast(`Sao lưu CSV thất bại: ${error.message}`, "error");
    } finally {
        showLoading(false);
    }
}

async function handleRestoreFromExcel(file) {
    if (!file) return;

    const fileNameEl = document.getElementById('restore-file-name');
    fileNameEl.textContent = `Tệp đã chọn: ${file.name}`;

    const confirmed = await showConfirm(
        "CẢNH BÁO: Hành động này sẽ XÓA TẤT CẢ dữ liệu hiện tại và thay thế bằng dữ liệu từ tệp. Hành động này không thể hoàn tác. Bạn có chắc chắn muốn tiếp tục không?",
        "XÁC NHẬN KHÔI PHỤC DỮ LIỆU"
    );
    if(confirmed) {
        const finalConfirm = await showConfirm("XÁC NHẬN LẦN CUỐI: Toàn bộ dữ liệu sẽ bị ghi đè. Vẫn tiếp tục?", "HÀNH ĐỘNG NGUY HIỂM");
        if(!finalConfirm) {
            fileNameEl.textContent = '';
            document.getElementById('restore-file-input').value = '';
            return;
        }
    } else {
        fileNameEl.textContent = '';
        document.getElementById('restore-file-input').value = '';
        return;
    }


    showLoading(true);
    showToast("Bắt đầu quá trình khôi phục...", "info");

    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const data = new Uint8Array(e.target.result);
            const workbook = XLSX.read(data, { type: 'array', cellDates: true });
            
            const requiredSheets = ['user', 'san_pham', 'ton_kho', 'don_hang', 'chi_tiet'];
            const presentSheets = workbook.SheetNames;
            
            for (const sheet of requiredSheets) {
                if (!presentSheets.includes(sheet)) {
                    throw new Error(`Tệp Excel bị thiếu sheet bắt buộc: "${sheet}"`);
                }
            }

            const deleteOrder = ['chi_tiet', 'don_hang', 'ton_kho', 'san_pham', 'user'];
            const insertOrder = ['user', 'san_pham', 'ton_kho', 'don_hang', 'chi_tiet'];
            const pkMap = { user: 'gmail', san_pham: 'ma_vt', ton_kho: 'ma_vach', don_hang: 'ma_kho', chi_tiet: 'id' };

            showToast("Đang xóa dữ liệu cũ...", "info");
            for (const tableName of deleteOrder) {
                const pk = pkMap[tableName];
                if (tableName === 'user') {
                    const { error } = await sb.from('user').delete().neq('gmail', currentUser.gmail);
                    if (error) throw new Error(`Lỗi khi xóa bảng ${tableName}: ${error.message}`);
                } else {
                    const { error } = await sb.from(tableName).delete().neq(pk, 'a-value-that-does-not-exist-12345');
                    if (error) throw new Error(`Lỗi khi xóa bảng ${tableName}: ${error.message}`);
                }
            }

            for (const tableName of insertOrder) {
                showToast(`Đang khôi phục bảng: ${tableName}...`, "info");
                const worksheet = workbook.Sheets[tableName];
                let jsonData = XLSX.utils.sheet_to_json(worksheet, { raw: false });

                if (tableName === 'user') {
                    jsonData = jsonData.filter(user => user.gmail !== currentUser.gmail);
                }

                const cleanedData = jsonData.map(row => {
                    const newRow = {};
                    for (const key in row) {
                        newRow[key] = (row[key] === "" || row[key] === undefined) ? null : row[key];
                    }
                    return newRow;
                });

                if (cleanedData.length > 0) {
                    const CHUNK_SIZE = 500;
                    for (let i = 0; i < cleanedData.length; i += CHUNK_SIZE) {
                        const chunk = cleanedData.slice(i, i + CHUNK_SIZE);
                        const { error } = await sb.from(tableName).insert(chunk);
                        if (error) {
                             throw new Error(`Lỗi khi chèn dữ liệu vào ${tableName} (dòng ${i}): ${error.message}`);
                        }
                    }
                }
            }

            showToast("Khôi phục dữ liệu thành công! Vui lòng đăng nhập lại.", "success");
            setTimeout(() => {
                sessionStorage.clear();
                window.location.href = 'login.html';
            }, 3000);

        } catch (error) {
            console.error("Restore failed:", error);
            showToast(`Khôi phục thất bại: ${error.message}`, "error");
            showToast("Đang cố gắng tải lại dữ liệu hiện tại...", "info");
            setTimeout(() => location.reload(), 3000); 
        } finally {
            showLoading(false);
            fileNameEl.textContent = '';
            document.getElementById('restore-file-input').value = '';
        }
    };
    reader.readAsArrayBuffer(file);
}

export function initProfileAvatarState() {
    selectedAvatarFile = null;
    const currentAvatarUrl = currentUser?.anh_dai_dien_url;
    const preview = document.getElementById('profile-image-preview');
    const removeBtn = document.getElementById('profile-remove-image-btn');
    const urlInput = document.getElementById('profile-current-avatar-url');
    
    preview.src = currentAvatarUrl || DEFAULT_AVATAR_URL;
    urlInput.value = currentAvatarUrl || '';
    removeBtn.classList.toggle('hidden', !currentAvatarUrl);
}

const TEMPLATE_CONFIGS = [
    { key: 'pnk', label: 'Phiếu Nhập Kho', bucket: 'pnk', fileName: 'Template_Phieu_Nhap_Kho.xlsx', legacyFileName: 'template.xlsx', statusElId: 'pnk-status', uploadBtnId: 'pnk-upload-btn', uploadInputId: 'pnk-upload', dirBtnId: 'pnk-dir-btn', askSaveCbId: 'pnk-ask-save-cb', dirStatusId: 'pnk-dir-status', dirClearBtnId: 'pnk-dir-clear-btn' },
    { key: 'pnt', label: 'Phiếu Nhập Trả', bucket: 'pnk', fileName: 'Template_Phieu_Nhap_Tra.xlsx', legacyFileName: 'template-nhap-tra.xlsx', statusElId: 'pnt-status', uploadBtnId: 'pnt-upload-btn', uploadInputId: 'pnt-upload', dirBtnId: 'pnt-dir-btn', askSaveCbId: 'pnt-ask-save-cb', dirStatusId: 'pnt-dir-status', dirClearBtnId: 'pnt-dir-clear-btn' },
    { key: 'pxk', label: 'Phiếu Xuất Kho', bucket: 'pxk', fileName: 'Template_Phieu_Xuat_Kho.xlsx', legacyFileName: 'template.xlsx', statusElId: 'pxk-status', uploadBtnId: 'pxk-upload-btn', uploadInputId: 'pxk-upload', dirBtnId: 'pxk-dir-btn', askSaveCbId: 'pxk-ask-save-cb', dirStatusId: 'pxk-dir-status', dirClearBtnId: 'pxk-dir-clear-btn' },
    { key: 'bctk', label: 'Báo Cáo Tồn Kho', bucket: 'pnk', fileName: 'Template_Bao_Cao_Ton_Kho.xlsx', legacyFileName: null, statusElId: 'bctk-status', uploadBtnId: 'bctk-upload-btn', uploadInputId: 'bctk-upload', dirBtnId: 'bctk-dir-btn', askSaveCbId: 'bctk-ask-save-cb', dirStatusId: 'bctk-dir-status', dirClearBtnId: 'bctk-dir-clear-btn' }
];

const EXPORT_DIR_DB_NAME = 'whb4_export_dirs';
const EXPORT_DIR_STORE_NAME = 'dirs';
const EXPORT_ASK_SAVE_PREFIX = 'whb4_export_ask_save_';

function isAskSaveEnabled(key) {
    try {
        return localStorage.getItem(EXPORT_ASK_SAVE_PREFIX + key) === '1';
    } catch (_) {
        return false;
    }
}

function setAskSaveEnabled(key, enabled) {
    try {
        if (enabled) localStorage.setItem(EXPORT_ASK_SAVE_PREFIX + key, '1');
        else localStorage.removeItem(EXPORT_ASK_SAVE_PREFIX + key);
    } catch (_) {}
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

async function getSavedExportDirHandle(key) {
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

async function saveExportDirHandle(key, handle) {
    const db = await openExportDirDb();
    return await new Promise((resolve, reject) => {
        const tx = db.transaction(EXPORT_DIR_STORE_NAME, 'readwrite');
        tx.objectStore(EXPORT_DIR_STORE_NAME).put(handle, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
    });
}

async function clearExportDirHandle(key) {
    const db = await openExportDirDb();
    return await new Promise((resolve, reject) => {
        const tx = db.transaction(EXPORT_DIR_STORE_NAME, 'readwrite');
        tx.objectStore(EXPORT_DIR_STORE_NAME).delete(key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
    });
}

async function refreshExportDirStatusUI() {
    const dirSupported = typeof window.showDirectoryPicker === 'function';
    const saveSupported = typeof window.showSaveFilePicker === 'function';
    for (const cfg of TEMPLATE_CONFIGS) {
        const statusEl = document.getElementById(cfg.dirStatusId);
        const clearBtn = document.getElementById(cfg.dirClearBtnId);
        const pickBtn = document.getElementById(cfg.dirBtnId);
        const askCb = document.getElementById(cfg.askSaveCbId);
        if (!statusEl) continue;

        if (pickBtn) pickBtn.disabled = !dirSupported;
        if (askCb) {
            askCb.disabled = !saveSupported;
            askCb.checked = saveSupported && isAskSaveEnabled(cfg.key);
        }

        if (!dirSupported && !saveSupported) {
            statusEl.textContent = 'Mặc định (trình duyệt không hỗ trợ)';
            statusEl.className = 'text-xs text-slate-400 italic pl-1';
            if (clearBtn) clearBtn.classList.add('hidden');
            continue;
        }

        if (saveSupported && isAskSaveEnabled(cfg.key)) {
            statusEl.textContent = '';
            statusEl.className = 'hidden';
            statusEl.title = '';
            if (clearBtn) clearBtn.classList.add('hidden');
            continue;
        }

        const handle = dirSupported ? await getSavedExportDirHandle(cfg.key) : null;
        if (handle && handle.name) {
            statusEl.textContent = `📁 ${handle.name}`;
            statusEl.className = 'text-xs text-emerald-700 font-semibold pl-1';
            statusEl.title = `Lưu tự động vào thư mục: ${handle.name}`;
            if (clearBtn) clearBtn.classList.remove('hidden');
        } else {
            statusEl.textContent = 'Mặc định (Downloads)';
            statusEl.className = 'text-xs text-slate-500 font-medium pl-1';
            statusEl.title = '';
            if (clearBtn) clearBtn.classList.add('hidden');
        }
    }
}

async function handlePickExportDirectory(cfg) {
    if (typeof window.showDirectoryPicker !== 'function') {
        showToast('Trình duyệt hiện tại không hỗ trợ chọn thư mục lưu trực tiếp. Vui lòng dùng Chrome hoặc Edge trên máy tính.', 'info');
        return;
    }
    try {
        const dirHandle = await window.showDirectoryPicker({
            id: `whb4-export-${cfg.key}`,
            mode: 'readwrite'
        });
        setAskSaveEnabled(cfg.key, false);
        await saveExportDirHandle(cfg.key, dirHandle);
        await refreshExportDirStatusUI();
        showToast(`Đã chọn thư mục "${dirHandle.name}" cho ${cfg.label}.`, 'success');
    } catch (err) {
        if (err && err.name === 'AbortError') return;
        console.error(`Lỗi chọn thư mục cho ${cfg.label}:`, err);
        showToast(`Không thể chọn thư mục: ${err.message}`, 'error');
    }
}

async function fetchAndDisplayTemplates() {
    for (const cfg of TEMPLATE_CONFIGS) {
        const statusEl = document.getElementById(cfg.statusElId);
        if (!statusEl) continue;

        statusEl.textContent = 'Đang kiểm tra...';
        statusEl.classList.remove('text-red-500');
        
        try {
            const { data: fileList, error: listError } = await sb.storage.from(cfg.bucket).list('', {
                limit: 50
            });

            if (listError) throw listError;
            
            const primaryFile = (fileList || []).find(f => f.name === cfg.fileName);
            const fallbackFile = !primaryFile && cfg.legacyFileName
                ? (fileList || []).find(f => f.name === cfg.legacyFileName)
                : null;
            const activeFile = primaryFile || fallbackFile;

            if (activeFile) {
                const { data: urlData } = sb.storage.from(cfg.bucket).getPublicUrl(activeFile.name);
                if (urlData.publicUrl) {
                    statusEl.innerHTML = `<a href="${urlData.publicUrl}?t=${Date.now()}" target="_blank" download="${activeFile.name}" class="text-blue-600 hover:underline font-medium">${activeFile.name}</a>`;
                } else {
                    statusEl.textContent = 'Lỗi lấy URL file template.';
                }
            } else {
                statusEl.textContent = 'Chưa có file template.';
            }
        } catch (error) {
            console.error(`Error fetching template ${cfg.bucket}/${cfg.fileName}:`, error);
            statusEl.textContent = 'Lỗi khi tải template.';
            statusEl.classList.add('text-red-500');
        }
    }
}

async function handleTemplateUpload(event, cfg) {
    const file = event.target.files[0];
    const input = event.target;
    
    if (!file) {
        input.value = '';
        return;
    }
    
    const allowedTypes = [
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
        'application/vnd.ms-excel' // .xls
    ];
    if (!/\.(xlsx|xls)$/i.test(file.name) && !allowedTypes.includes(file.type)) {
        showToast('Chỉ chấp nhận file Excel (.xlsx, .xls).', 'error');
        input.value = '';
        return;
    }

    const confirmed = await showConfirm(`Bạn có chắc muốn thay thế template "${cfg.label}" hiện tại bằng file "${file.name}"? File cũ sẽ bị ghi đè.`);

    if (!confirmed) {
        input.value = '';
        return;
    }
    
    showLoading(true);
    showToast(`Đang tải lên template cho ${cfg.label}...`, 'info');

    try {
        const { error } = await sb.storage
            .from(cfg.bucket)
            .upload(cfg.fileName, file, {
                cacheControl: '3600',
                upsert: true,
            });

        if (error) throw error;
        
        showToast(`Tải lên template ${cfg.label} thành công!`, 'success');
        await fetchAndDisplayTemplates();

    } catch (error) {
        showToast(`Tải lên thất bại: ${error.message}`, 'error');
        console.error('Template upload error:', error);
    } finally {
        showLoading(false);
        input.value = '';
    }
}

function initTemplateManagement() {
    for (const cfg of TEMPLATE_CONFIGS) {
        const uploadInput = document.getElementById(cfg.uploadInputId);
        const uploadBtn = document.getElementById(cfg.uploadBtnId);
        const dirBtn = document.getElementById(cfg.dirBtnId);
        const askCb = document.getElementById(cfg.askSaveCbId);
        const dirClearBtn = document.getElementById(cfg.dirClearBtnId);

        if (uploadBtn && uploadInput) {
            uploadBtn.addEventListener('click', () => uploadInput.click());
            uploadInput.addEventListener('change', (e) => handleTemplateUpload(e, cfg));
        }
        if (dirBtn) {
            dirBtn.addEventListener('click', () => handlePickExportDirectory(cfg));
        }
        if (askCb) {
            askCb.addEventListener('change', async () => {
                const checked = Boolean(askCb.checked);
                setAskSaveEnabled(cfg.key, checked);
                if (checked) {
                    try { await clearExportDirHandle(cfg.key); } catch (_) {}
                    showToast(`Đã bật "Hỏi nơi lưu (Desktop)" cho ${cfg.label}.`, 'success');
                } else {
                    showToast(`Đã tắt hỏi nơi lưu cho ${cfg.label}.`, 'info');
                }
                await refreshExportDirStatusUI();
            });
        }
        if (dirClearBtn) {
            dirClearBtn.addEventListener('click', async () => {
                setAskSaveEnabled(cfg.key, false);
                try { await clearExportDirHandle(cfg.key); } catch (_) {}
                await refreshExportDirStatusUI();
                showToast(`Đã đặt lại thư mục lưu mặc định cho ${cfg.label}.`, 'info');
            });
        }
    }
    
    fetchAndDisplayTemplates();
    refreshExportDirStatusUI();
}

export function initCaiDatView() {
    // Bộ lọc tìm kiếm đa năng nhân sự
    const searchInput = document.getElementById('user-omni-search');
    const searchClear = document.getElementById('user-omni-search-clear');
    if (searchInput) {
        searchInput.value = '';
        currentSearchTerm = '';
        if (searchClear) searchClear.classList.add('hidden');
        searchInput.addEventListener('input', (e) => {
            currentSearchTerm = e.target.value || '';
            if (searchClear) searchClear.classList.toggle('hidden', !currentSearchTerm);
            filterAndRenderUsers();
        });
        setTimeout(() => {
            if (searchInput.value === currentUser?.gmail || (!currentSearchTerm && searchInput.value.includes('@'))) {
                searchInput.value = '';
                currentSearchTerm = '';
                if (searchClear) searchClear.classList.add('hidden');
                filterAndRenderUsers();
            }
        }, 150);
    }
    if (searchClear) {
        searchClear.addEventListener('click', () => {
            if (searchInput) {
                searchInput.value = '';
                searchInput.focus();
            }
            currentSearchTerm = '';
            searchClear.classList.add('hidden');
            filterAndRenderUsers();
        });
    }

    document.getElementById('profile-form').addEventListener('submit', handleProfileUpdate);
    document.getElementById('user-list-body').addEventListener('change', e => {
        if (e.target.classList.contains('user-role-select')) handleRoleChange(e);
    });

    document.getElementById('user-list-body').addEventListener('click', e => {
        const optionsBtn = e.target.closest('.user-options-btn');
        if (optionsBtn) {
            e.stopPropagation();
            const gmail = optionsBtn.dataset.gmail;
            const popoverId = `options-popover-${String(gmail || '').replace(/[^a-zA-Z0-9]/g, '')}`;
            const popover = document.getElementById(popoverId);
            if (popover) {
                document.querySelectorAll('[id^="options-popover-"]').forEach(p => {
                    if (p.id !== popoverId) p.classList.add('hidden');
                });
                popover.classList.toggle('hidden');
            }
            return;
        }

        const changeNameBtn = e.target.closest('.change-name-btn');
        if (changeNameBtn) {
            const modal = document.getElementById('change-name-modal');
            if (modal) {
                document.getElementById('change-name-gmail').value = changeNameBtn.dataset.gmail || '';
                document.getElementById('change-name-gmail-display').textContent = changeNameBtn.dataset.gmail || '';
                document.getElementById('change-name-input').value = changeNameBtn.dataset.name || '';
                modal.classList.remove('hidden');
            }
            changeNameBtn.closest('[id^="options-popover-"]')?.classList.add('hidden');
            return;
        }

        const resetBtn = e.target.closest('.reset-password-btn');
        if (resetBtn) {
            openPasswordResetModal(resetBtn.dataset.gmail);
            resetBtn.closest('[id^="options-popover-"]')?.classList.add('hidden');
            return;
        }

        const statusBtn = e.target.closest('.user-status-option');
        if (statusBtn) {
            handleUpdateUserStatus(statusBtn.dataset.gmail, statusBtn.dataset.status);
            statusBtn.closest('[id^="options-popover-"]')?.classList.add('hidden');
            return;
        }

        const deleteBtn = e.target.closest('.user-delete-option');
        if (deleteBtn) {
            handleDeleteUser(deleteBtn.dataset.gmail);
            deleteBtn.closest('[id^="options-popover-"]')?.classList.add('hidden');
            return;
        }
    });

    document.addEventListener('click', (e) => {
        if (!e.target.closest('.user-options-btn') && !e.target.closest('[id^="options-popover-"]')) {
            document.querySelectorAll('[id^="options-popover-"]').forEach(p => p.classList.add('hidden'));
        }
    });

    const changeNameForm = document.getElementById('change-name-form');
    if (changeNameForm) {
        changeNameForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const gmail = document.getElementById('change-name-gmail').value;
            const newName = document.getElementById('change-name-input').value.trim();
            if (!newName) return;
            showLoading(true);
            const { error } = await sb.from('user').update({ ho_ten: newName }).eq('gmail', gmail);
            showLoading(false);
            if (!error) {
                showToast("Đã đổi tên thành công.", 'success');
                document.getElementById('change-name-modal').classList.add('hidden');
                fetchUsers();
            } else {
                showToast(`Lỗi đổi tên: ${error.message}`, 'error');
            }
        });
    }
    document.getElementById('cancel-change-name-btn')?.addEventListener('click', () => {
        document.getElementById('change-name-modal')?.classList.add('hidden');
    });

    document.getElementById('password-reset-form').addEventListener('submit', handlePasswordReset);
    document.getElementById('cancel-reset-btn').addEventListener('click', () => document.getElementById('password-reset-modal').classList.add('hidden'));

    const backupBtn = document.getElementById('backup-excel-btn');
    if (backupBtn) backupBtn.addEventListener('click', handleBackupExcel);
    
    const backupCsvBtn = document.getElementById('backup-csv-btn');
    if (backupCsvBtn) backupCsvBtn.addEventListener('click', handleBackupCsv);

    const restoreInput = document.getElementById('restore-file-input');
    if(restoreInput) restoreInput.addEventListener('change', (e) => {
        if (e.target.files && e.target.files.length > 0) {
            handleRestoreFromExcel(e.target.files[0]);
        }
    });

    const processAvatarFile = (file) => {
        if (file && file.type.startsWith('image/')) {
            selectedAvatarFile = file;
            const reader = new FileReader();
            reader.onload = (e) => {
                document.getElementById('profile-image-preview').src = e.target.result;
                document.getElementById('profile-remove-image-btn').classList.remove('hidden');
                document.getElementById('profile-current-avatar-url').value = 'temp-new-image';
            };
            reader.readAsDataURL(file);
        }
    };
    document.getElementById('profile-image-upload').addEventListener('change', (e) => processAvatarFile(e.target.files[0]));
    document.getElementById('profile-image-paste-area').addEventListener('paste', (e) => {
        e.preventDefault();
        const items = e.clipboardData.items;
        for (let i = 0; i < items.length; i++) {
            if (items[i].type.indexOf('image') !== -1) {
                processAvatarFile(items[i].getAsFile());
                return;
            }
        }
    });
    document.getElementById('profile-remove-image-btn').addEventListener('click', () => {
        selectedAvatarFile = null;
        document.getElementById('profile-image-upload').value = '';
        document.getElementById('profile-image-preview').src = DEFAULT_AVATAR_URL;
        document.getElementById('profile-remove-image-btn').classList.add('hidden');
        document.getElementById('profile-current-avatar-url').value = '';
    });
    
    initTemplateManagement();
}