# Google Apps Script – Drive chứng từ

Apps Script này chỉ thao tác file vật lý trên Google Drive. Toàn bộ dữ liệu đơn hàng, metadata, trạng thái và notification do PostgreSQL quản lý. Source không đọc hoặc ghi Google Sheet.

## Cấu hình

- `SOURCE_ROOT_ID`: thư mục `Data_goc` chứa các thư mục chứng từ.
- `DATA_COMPLETE`: thư mục lưu trữ đơn đã hoàn thành.
- `DOCUMENT_FOLDER_MAP`: ánh xạ mã chứng từ với tên thư mục Drive đầy đủ. Tên được so sánh chính xác, không dùng tìm chuỗi gần đúng. Vì vậy `CO` không thể nhầm với `TRA_CONG`.

Nếu tên thư mục thực tế khác mapping, chỉ sửa giá trị trong `Config.js`; không đổi cấu trúc Drive.

## API giữ lại

### `uploadDocument`

Nhận `orderCode`, `documentCode`, `fileName`, `fileData`. `documentCode` có thể là mã (`INV`) hoặc đúng tên mapping (`02. INV`). Hàm chỉ chấp nhận PDF, giải mã Base64, tìm đúng thư mục con và lưu với tên `ORDER_CODE_DOCUMENT_CODE.pdf`.

Nếu đã có đúng tên file, file cũ được đưa vào thùng rác rồi tạo file mới. Hàm không gọi xử lý Sheet, status hay notification nào. Response thành công luôn có `fileUrl`, `fileId`, `fileName`, `targetFolderId`, `targetFolderUrl`.

### `moveCompletedOrder`

Nhận `orderCode`, tạo hoặc dùng lại thư mục cùng tên trong `DATA_COMPLETE`, sau đó di chuyển các file có tiền tố `ORDER_CODE_` từ các thư mục chứng từ tương ứng. Backend phải kiểm tra đơn đủ chứng từ trước khi gọi hàm này. Hàm không đọc status và có thể gọi lại an toàn; file đã tồn tại trong kho sẽ không bị tạo bản sao.

### `getArchivedDocuments`

Nhận `orderCode`, chỉ đọc thư mục lưu trữ và trả `folderUrl` cùng danh sách `{fileId, fileName, fileUrl}`. Nếu chưa lưu trữ, trả `archived: false` và `files: []`.

## Request mẫu

```json
{"action":"uploadDocument","orderCode":"VTF008","documentCode":"INV","fileName":"invoice.pdf","fileData":"BASE64_FILE_DATA"}
```

```json
{"action":"moveCompletedOrder","orderCode":"VTF008"}
```

```text
GET .../exec?action=getArchivedDocuments&orderCode=VTF008
```

## Lỗi

Mọi request đều trả JSON, kể cả lỗi. Các mã chính: `MISSING_ORDER_CODE`, `MISSING_DOCUMENT_CODE`, `INVALID_DOCUMENT_CODE`, `INVALID_FILE_TYPE`, `INVALID_BASE64`, `DRIVE_FOLDER_NOT_FOUND`, `DRIVE_UPLOAD_FAILED`, `ARCHIVE_FOLDER_NOT_FOUND`, `ARCHIVE_MOVE_FAILED`.

## Đã xóa

Đã xóa phần phụ thuộc Google Sheet và notification: `CheckDocument.js`, `EditReturnItem.js`, `EditSummary.js`, `EditSummaryAll.js`, `GetSheet.js`, `Notification.js`, `UpdateAll.js`, `UpdateDataGoc.js`.

Source còn lại: `Api.js`, `Config.js`, `UploadDocument.js`, `MoveComplete.js`, `GetFolder.js`. Không còn `SpreadsheetApp`, `openById`, `getSheetByName` hoặc trigger đồng bộ Sheet.
