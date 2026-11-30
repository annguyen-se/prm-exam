---
name: add-exam-subject
description: >-
  Quy trình chuẩn để thu thập, chuẩn hóa, kiểm định dữ liệu câu hỏi trắc nghiệm
  cho một môn học mới và tích hợp vào ứng dụng Exam Master (prm-app).
  Dùng khi người dùng yêu cầu thêm môn học mới, nạp bộ đề mới, hoặc chuẩn hóa
  file JSON câu hỏi cho prm-app.
---

# Quy trình lấy và tích hợp dữ liệu môn học mới

## 1. Thu thập & trích xuất dữ liệu nguồn
1. Xác định mã môn (vd: `PRM393`, `ITE302c`), tên mô tả ngắn (`subtitle`), và số câu chuẩn cho một đề thi thử (`randomCount`, mặc định `50`, riêng `ITE302c` là `60`).
2. Gom đề theo từng mã đề chuẩn: `<MÃ_MÔN> - <KỲ> - <LOẠI_ĐỀ>` (vd: `ITE302c - FA24 - FE - RE`).
3. Trích xuất câu hỏi từ nguồn (PDF, ảnh chụp đề, web, hoặc file text):
   - Giữ nguyên văn nội dung `question` và các lựa chọn `options` (`A`, `B`, `C`, `D`).
   - Hỗ trợ cả câu 1 đáp án (`"B"`) và nhiều đáp án (`"AD"`, sắp xếp chữ cái tăng dần).
   - Nếu giữ ảnh gốc đề thi: chuyển sang `.webp` để tối ưu dung lượng và đặt tại `public/<exam>/<file>.webp`. Nếu không dùng ảnh gốc, bỏ hẳn trường `image`.

## 2. Chuẩn hóa schema JSON
Lưu dataset tại `src/data/<subject_lower>_questions.json` theo cấu trúc mảng object:

```json
[
  {
    "id": "ite302c___fa24___fe___re_001",
    "exam": "ITE302c - FA24 - FE - RE",
    "questionNumber": 1,
    "question": "Nội dung câu hỏi...",
    "options": {
      "A": "Lựa chọn A",
      "B": "Lựa chọn B",
      "C": "Lựa chọn C",
      "D": "Lựa chọn D"
    },
    "correctAnswer": "B",
    "explanation": "Giải thích tiếng Việt rõ ràng vì sao đáp án đúng và các phương án khác sai.",
    "image": "ITE302c - FA24 - FE - RE/ITE302c FA24 FE RE_001.webp"
  }
]
```

**Quy tắc bắt buộc:**
- `id`: duy nhất toàn bộ file, format `<subject_lower>___<exam_slug>_<001>`.
- `correctAnswer`: chỉ chứa các ký tự `A`, `B`, `C`, `D` có mặt trong `options`.
- `explanation`: tiếng Việt, giải thích bản chất (tối thiểu 50 ký tự, không dùng mẫu chung chung như `"Đáp án tham khảo"`).
- `image` (tùy chọn): đường dẫn tương đối tính từ `public/`; không có ảnh thì bỏ key này.

## 3. Kiểm định dữ liệu (Validation)
Chạy script Node kiểm tra trước khi tích hợp:
- Không trùng `id`.
- Đủ trường bắt buộc (`id`, `exam`, `question`, `options`, `correctAnswer`, `explanation`).
- Mỗi `correctAnswer` hợp lệ và khớp key trong `options`.
- Nếu có `image`, xác nhận file tồn tại trong `public/`.

## 4. Tích hợp vào ứng dụng `prm-app`
1. **Đăng ký môn học** trong `src/utils/questionUtils.js`:
   - Import JSON từ `src/data/<subject_lower>_questions.json`.
   - Thêm entry mới vào object `SUBJECTS` gồm `code`, `subtitle`, `placeholder`, `questions`.
2. **Cấu hình số câu thi thử** trong `src/components/QuizView.jsx`:
   - Nếu môn mới không dùng mặc định `50` câu, cập nhật logic tính `randomCount`.
3. **Metadata** trong `index.html`:
   - Cập nhật `<title>` nếu muốn hiển thị tên môn mới.

## 5. Build & xác nhận
1. Chạy `npm run build` để kiểm tra không lỗi import/JSON.
2. Kiểm tra nhanh trên giao diện cả 3 chế độ (`Luyện đề`, `Flashcard`, `Ngân hàng`) và nút `Ảnh gốc` (nếu có ảnh).
3. Commit và push code khi hoàn tất.
