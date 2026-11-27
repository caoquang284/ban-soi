import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Bàn Soi · Lọc ảnh lỗi trước khi gửi khách",
  description:
    "Ứng dụng học máy tự động lọc ảnh lỗi trước khi gửi ảnh gốc cho khách. Mô hình chạy ngay trong trình duyệt, ảnh không được tải lên máy chủ.",
};

export const viewport: Viewport = { themeColor: "#f2ede3" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
