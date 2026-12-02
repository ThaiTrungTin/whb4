-- =========================================================================
-- BẢNG LƯU KIỂM KHO THEO PHIÊN (Warehouse App — WHB4)
-- Chạy file này 1 lần trong Supabase Dashboard -> SQL Editor
-- =========================================================================

-- 1. Bảng Phiên Kiểm Kho
create table if not exists public.kiem_kho_phien (
    id uuid primary key default gen_random_uuid(),
    ma_phien text not null unique,
    ten_phien text not null default '',
    trang_thai text not null default 'dang_kiem' check (trang_thai in ('dang_kiem', 'hoan_thanh')),
    nguoi_tao text not null default '',
    ghi_chu text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    completed_at timestamptz
);

-- 2. Bảng Chi Tiết Kiểm Đếm theo từng Location & Mã QR (ma_vach đầy đủ Mã VT + LOT + Date)
create table if not exists public.kiem_kho_chi_tiet (
    id uuid primary key default gen_random_uuid(),
    phien_id uuid not null references public.kiem_kho_phien(id) on delete cascade,
    location text not null,
    ma_vach text not null,
    ma_vt text not null default '',
    ten_vt text not null default '',
    lot text not null default '',
    date text not null default '',
    tray_goc text not null default '',
    ton_he_thong numeric not null default 0,
    sl_thuc_te numeric not null default 0,
    lech_ke boolean not null default false,
    updated_at timestamptz not null default now(),
    constraint kiem_kho_chi_tiet_unique_row unique (phien_id, location, ma_vach)
);

create index if not exists idx_kk_ct_phien_loc on public.kiem_kho_chi_tiet (phien_id, location);
create index if not exists idx_kk_phien_status on public.kiem_kho_phien (trang_thai, created_at desc);

-- 3. Bật RLS & cấp quyền đọc/ghi cho app (đồng nhất với don_hang, chi_tiet, ton_kho)
alter table public.kiem_kho_phien enable row level security;
alter table public.kiem_kho_chi_tiet enable row level security;

drop policy if exists "Allow all kiem_kho_phien" on public.kiem_kho_phien;
create policy "Allow all kiem_kho_phien" on public.kiem_kho_phien
    for all using (true) with check (true);

drop policy if exists "Allow all kiem_kho_chi_tiet" on public.kiem_kho_chi_tiet;
create policy "Allow all kiem_kho_chi_tiet" on public.kiem_kho_chi_tiet
    for all using (true) with check (true);

-- 4. Bật Supabase Realtime để nhiều máy kiểm kho PDA đồng bộ chung 1 phiên tức thì
do $$
begin
    if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'kiem_kho_phien'
    ) then
        alter publication supabase_realtime add table public.kiem_kho_phien;
    end if;
    if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'kiem_kho_chi_tiet'
    ) then
        alter publication supabase_realtime add table public.kiem_kho_chi_tiet;
    end if;
end $$;
