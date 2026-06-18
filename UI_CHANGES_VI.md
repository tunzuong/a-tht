# Thay đổi giao diện chatbot

## Mục tiêu

Tăng trọng tâm cho khu vực chat, làm rõ trạng thái an toàn, cải thiện khả năng đọc và tạo cảm giác gần gũi hơn cho học sinh mà không thay đổi logic backend.

## Các thay đổi chính

- Thu gọn hero và tăng diện tích, độ nổi bật của khung chat.
- Giới hạn độ rộng dòng chữ để dễ đọc trên màn hình lớn.
- Dùng xanh lá làm màu nhận diện chính; xanh dương cho người dùng/thông tin; vàng cho lưu ý; đỏ cho nguy cơ cao/lỗi.
- Phân cấp ba card sidebar bằng màu và nhãn chức năng khác nhau.
- Chia gợi ý nhanh thành bốn nhóm: Cảm xúc, Học tập, Gia đình, Cần hỗ trợ ngay.
- Tách rõ bong bóng của Bạn đồng hành học đường và người dùng bằng màu, vị trí, avatar và góc bo.
- Làm nổi thanh nhập liệu, thêm nút gửi có biểu tượng và trạng thái focus rõ ràng.
- Thêm mascot “Bạn đồng hành học đường” hoàn toàn bằng CSS, không cần tải ảnh ngoài.
- Thêm animation nhẹ: xuất hiện trang/card/tin nhắn, mascot nổi, mắt chớp, trạng thái online, typing indicator, hover/press.
- Hỗ trợ `prefers-reduced-motion` để giảm chuyển động theo cài đặt hệ điều hành.
- Giữ responsive cho desktop, tablet và mobile.

## Kiểm tra đã thực hiện

```bash
npm run check
npm run build
```

Kết quả: TypeScript đạt, Next.js production build thành công. Các route `/`, `/api/health`, `/api/roles`, `/api/chat`, và `/api/sessions/[sessionId]/messages` được build bình thường.


## Bổ sung bộ lọc và cảnh báo khẩn cấp

- Thêm thanh gọi nhanh 111, 113, 114 và 115 gần đầu trang.
- Thêm các nút gọi trong card an toàn và banner `help_now`.
- Tăng cường nhận biết tự tử, tự sát, tự hại, kế hoạch, thời điểm gần và hành vi đang xảy ra.
- Nhận biết tiếng Việt không dấu, lỗi gõ `tử tự` và cách viết xen dấu.
- Phân biệt câu hỏi học thuật với tín hiệu nguy cơ cá nhân.
- Thêm kiểm thử tự động bằng `npm run test:safety`.
