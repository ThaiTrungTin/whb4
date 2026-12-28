-- =========================================================================
-- THÊM CỘT created_at (GIỜ:PHÚT:GIÂY) CHO public.don_hang & public.chi_tiet
-- Giúp sắp xếp chính xác các đơn hàng tạo trong cùng một ngày theo thời gian
-- thực tế (HH:mm:ss) trong khi giao diện vẫn hiển thị gọn chỉ Ngày (dd/mm/yyyy)
-- =========================================================================

alter table public.don_hang
    add column if not exists created_at timestamptz not null default now();

alter table public.chi_tiet
    add column if not exists created_at timestamptz not null default now();

-- Backfill dữ liệu cũ của don_hang: bám theo ngày thoi_gian + thứ tự ma_nx/ma_kho
-- để các đơn cũ trong cùng 1 ngày (vd DO-...-096, DO-...-097) có thứ tự nhất quán
with ranked_dh as (
    select
        ma_kho,
        coalesce(
            (thoi_gian::timestamp at time zone 'Asia/Ho_Chi_Minh'),
            now()
        ) + (
            row_number() over (
                partition by thoi_gian
                order by ma_nx asc nulls last, ma_kho asc
            ) * interval '1 second'
        ) as backfilled_ts
    from public.don_hang
)
update public.don_hang dh
set created_at = r.backfilled_ts
from ranked_dh r
where dh.ma_kho = r.ma_kho;

-- Đồng bộ created_at của chi_tiet theo đơn hàng cha (ma_kho)
update public.chi_tiet ct
set created_at = dh.created_at
from public.don_hang dh
where ct.ma_kho = dh.ma_kho;

-- Index tối ưu truy vấn sắp xếp theo Ngày + Giờ tạo
create index if not exists idx_don_hang_thoi_gian_created_at
    on public.don_hang (thoi_gian desc, created_at desc);

create index if not exists idx_chi_tiet_thoi_gian_created_at
    on public.chi_tiet (thoi_gian desc, created_at desc, ma_kho asc, stt asc);

comment on column public.don_hang.created_at is 'Thời điểm tạo đơn chính xác (giờ:phút:giây) phục vụ sắp xếp đơn trong cùng ngày';
comment on column public.chi_tiet.created_at is 'Thời điểm tạo đơn hàng cha (giờ:phút:giây) phục vụ sắp xếp chi tiết cùng ngày';

-- Làm mới schema cache của PostgREST
notify pgrst, 'reload schema';
