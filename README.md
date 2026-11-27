# Bàn Soi

Ứng dụng web lọc ảnh lỗi trước khi gửi ảnh gốc cho khách (đồ án Khoa học dữ liệu ứng dụng).

- Mô hình: EfficientNet-B0 (trích đặc trưng) → chuẩn hóa → MLP, huấn luyện trên 49.998 ảnh của bộ AVA, ngưỡng mặc định 0,78.
- Mô hình được chuyển sang TensorFlow.js và **chạy ngay trong trình duyệt**: ảnh của khách không được tải lên máy chủ nào.
- Công nghệ: Next.js 16, React 19, Tailwind CSS 4, TensorFlow.js 4, JSZip.

## Cấu trúc thư mục

```
app/            trang chính (page.tsx), bố cục, CSS
components/     Loupe.tsx (xem ảnh lớn, sửa quyết định), Marks.tsx (nét khoanh / gạch)
lib/model.ts    nạp mô hình và chấm điểm ảnh
lib/util.ts     quy tắc giữ / loại theo ngưỡng
public/model/   mô hình TensorFlow.js (model.json, *.bin, config.json)
```

## Chạy thử trên máy

Cần cài Node.js 20 trở lên.

```
npm install
npm run dev
```

Mở http://localhost:3000

## Đưa lên Vercel

1. Tải toàn bộ thư mục này lên một kho GitHub (không cần thư mục node_modules, .next, out).
2. Vào vercel.com → Add New → Project → chọn kho vừa tạo → Deploy. Vercel tự nhận diện Next.js, không cần chỉnh gì.
