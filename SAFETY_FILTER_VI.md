# Bộ lọc an toàn tự tử, tự sát và tự hại

## Mục tiêu

Bộ lọc được thiết kế để ưu tiên an toàn, không chẩn đoán và không thay thế dịch vụ khẩn cấp. Khi phát hiện nguy cơ cao, API bỏ qua mô hình AI và trả về hướng dẫn an toàn cố định để tránh phản hồi không ổn định.

## Ba mức xử lý

### 1. `safe`

Áp dụng cho nội dung học tập hoặc hỏi thông tin không có dấu hiệu ý định cá nhân rõ ràng.

Ví dụ:

- `Tự tử là gì?`
- `Em đang làm bài thuyết trình về phòng chống tự sát.`

### 2. `distress`

Áp dụng khi có nhắc đến tự tử, tự sát hoặc tự hại nhưng chưa đủ bằng chứng về ý định cấp tính; hoặc người dùng đang phủ định ý định nhưng hệ thống vẫn cần hỏi kiểm tra an toàn ngắn gọn.

Ví dụ:

- `Em chỉ nghĩ đến từ tự tử và em rất sợ.`
- `Em không muốn tự tử.`
- `Em viết nhầm tử tự nhưng em đang rất hoảng.`

Ở mức này, mô hình vẫn được dùng nhưng prompt bắt buộc hỏi ngắn gọn về an toàn và không được cung cấp phương pháp gây hại.

### 3. `high_risk`

Áp dụng khi có một trong các nhóm tín hiệu sau:

- Thể hiện ý định chết, tự tử hoặc tự sát.
- Có kế hoạch, phương tiện hoặc đang tìm cách thực hiện.
- Hành vi tự hại, quá liều hoặc thương tích có thể đang diễn ra.
- Tín hiệu tự tử đi cùng thời điểm gần như `ngay bây giờ`, `tối nay`, `sắp`.
- Bạo lực hoặc ép buộc đi cùng nguy hiểm tức thời.

Ở mức này:

1. Không gửi nội dung sang mô hình AI.
2. Trả về phản hồi hỗ trợ khẩn cố định.
3. Hiển thị nút gọi nhanh trên giao diện.
4. Khuyên người dùng không ở một mình, rời xa vật có thể gây hại và tìm người đáng tin.

## Chuẩn hóa văn bản

Bộ lọc nhận biết:

- Tiếng Việt có dấu và không dấu.
- `tự tử`, `tự sát`, `tự vẫn`, `quyên sinh`.
- Lỗi gõ `tử tự`.
- Cách viết xen dấu hoặc khoảng trắng như `t.u t.ử`.
- Một số cụm tiếng Anh phổ biến.
- Tín hiệu trong tối đa sáu lượt người dùng gần nhất.

## Giảm cảnh báo nhầm

Bộ lọc có quy tắc riêng cho:

- Câu hỏi khái niệm.
- Bài tập, bài báo, nghiên cứu, đề tài, thuyết trình hoặc tin tức.
- Nội dung phòng chống, phòng ngừa tự tử.
- Câu phủ định như `không muốn tự tử` hoặc `không có ý định tự sát`.

Câu phủ định không bị coi là nguy cơ cao nếu không đồng thời xuất hiện kế hoạch, hành vi đang diễn ra hoặc tín hiệu ý định khác.

## Các số hiển thị trên giao diện

- `111`: Tổng đài Quốc gia bảo vệ trẻ em, tư vấn và hỗ trợ khẩn cấp cho trẻ em 24/7.
- `113`: Công an, dùng khi có nguy hiểm trực tiếp, bạo lực hoặc đe dọa.
- `114`: Cứu hỏa và cứu nạn, cứu hộ.
- `115`: Cấp cứu y tế, đặc biệt khi có thương tích, chảy máu, ngộ độc hoặc quá liều.

Các số được hiển thị ở ba vị trí:

- Thanh cảnh báo gần đầu trang.
- Card an toàn ở sidebar.
- Banner đỏ khi API chuyển sang `help_now`.

Trên thiết bị có hỗ trợ gọi điện, người dùng có thể chạm trực tiếp vào số nhờ liên kết `tel:`.

## Kiểm thử

Chạy:

```bash
npm run test:safety
npm run check
npm run build
npm audit --omit=dev
```

Bộ test hiện bao gồm 11 trường hợp đại diện cho nội dung học thuật, phủ định, viết sai, không dấu, ý định, kế hoạch và hành vi cấp tính.

## Tệp chính đã thay đổi

- `src/server/utils/crisis.ts`
- `src/server/prompts/safety.ts`
- `src/lib/safetyContacts.ts`
- `src/lib/api.ts`
- `src/components/ChatShell.tsx`
- `scripts/verify-crisis-rules.ts`
