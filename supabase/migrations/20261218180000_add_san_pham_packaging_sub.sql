-- =========================================================================
-- QUY CÁCH ĐÓNG GÓI 2 CẤP CHO BẢNG public.san_pham (Warehouse App — WHB4)
-- - Cấp ngoài (có sẵn): dong_goi (Thùng/Hộp/...), quy_cach (số EA cấp ngoài)
-- - Cấp nhỏ  (mới)    : dong_goi_nho (Hộp/Gói/Vỉ/...), quy_cach_nho (số EA cấp nhỏ)
-- - Để trống 2 cột mới nếu sản phẩm không có cấp đóng gói con bên trong
-- =========================================================================

alter table public.san_pham
    add column if not exists quy_cach_nho numeric null,
    add column if not exists dong_goi_nho text null;

comment on column public.san_pham.quy_cach_nho is 'Quy cách cấp nhỏ bên trong (số EA trên mỗi Hộp/Gói/Vỉ con; để trống nếu không có cấp con)';
comment on column public.san_pham.dong_goi_nho is 'Đơn vị đóng gói cấp nhỏ bên trong (vd: Hộp, Gói, Vỉ, Bịch...; để trống nếu không có cấp con)';

-- Làm mới schema cache của PostgREST để App nhận ngay 2 cột mới
notify pgrst, 'reload schema';
