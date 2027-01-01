# Quy tắc làm việc với repo này

Chủ repo (Mondiro) là artist, không phải lập trình viên. Trả lời bằng tiếng Việt, giải thích dễ hiểu.

## Phiên bản và phát hành

- Được **tự do nâng `version`** trong `package.json` khi có thay đổi cần đưa tới máy khách
  (sửa lỗi nhỏ: tăng số cuối, ví dụ `2.0.4` → `2.0.5`). Không cần hỏi lại Mondiro.
- App không có bảng thông báo cập nhật và không tự kiểm tra bản mới, chỉ kiểm tra khi bấm nút. Đừng thêm lại.
  Ghi chú trên trang Releases lấy từ `release-notes.md` (tiêu đề `# v<version>` + các dòng bên dưới).
  **Tự viết** ngắn gọn bằng tiếng Việt, dễ hiểu cho người dùng (không chép commit message), hoặc ghi `- Fix bugs`.
  Nếu Mondiro có đưa nội dung note thì ghi đúng nội dung đó.
- Bản nào có thay đổi về **quyền sử dụng app, key, giới hạn số máy, quyền / mật khẩu Admin**, khóa app, đăng nhập
  hay bảo mật nói chung thì phần đó chỉ ghi đúng 1 dòng `- Update Admin`, không ghi thêm chi tiết gì
  (theo m-skill §6.1b). Nếu cùng bản có thay đổi khác thì các dòng đó vẫn ghi bình thường.
- Đổi `version` (hoặc `release-notes.md`) rồi push lên `main` thì GitHub Actions sẽ tự build và phát hành.
  App đã cài lên bản mới khi người dùng bấm nút Cập nhật.
- Nâng version bằng `npm version <x.y.z> --no-git-tag-version --ignore-scripts` (sửa cả `package-lock.json`
  cho đúng), không dùng tìm-thay thế, vì dễ đổi nhầm version của thư viện khác.

## Key

- Key dùng chung với Spine Preview: danh sách key nằm ở `access/keys.json` của repo `satthupc00/Spine_Preview`.
  Không đổi `REPO` trong `license.js` và không đổi tiền tố `spine-preview:` trong `hashKey`, nếu không key cũ sẽ hết dùng được.
- Dùng chung bộ quản lý key theo số máy với Mondiro Toolbox / Spine Preview: `license.js` lấy từ repo
  `satthupc00/mondiro_toolbox`. Giới hạn số máy (`maxDevices`) và danh sách máy nằm trên Firestore project
  `spine-preview` (collection `spv_seats`). Không đổi muối `spv-device:` của mã máy, nếu đổi thì 1 máy sẽ bị
  tính thành 2 chỗ. Sửa `license.js` ở đây thì nên sửa giống bên Toolbox.

## Bí mật

- Không ghi phím tắt mở bảng Admin vào bất kỳ file công khai nào (README, release notes, commit message, comment code).
  Repo đang để Public.
