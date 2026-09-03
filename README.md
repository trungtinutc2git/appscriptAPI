# Google Apps Script – Quản lý chứng từ XNK

Tài liệu này mô tả các hàm và API trong project. Hệ thống dùng Google Drive làm nơi lưu chứng từ, Google Sheets làm nơi lưu trạng thái/summary/notification và Apps Script Web App làm API cho Frontend/Backend.

## 1. Cấu hình

Các hằng số nằm trong `Config.js`:

| Hằng số | Chức năng |
|---|---|
| `SOURCE_ROOT_ID` | Folder gốc chứa các folder chứng từ đang xử lý |
| `STATUS_SHEET_FOLDER` | Spreadsheet lưu trạng thái chứng từ theo order |
| `STATUS_SHEET_SUMMARY` | Spreadsheet nghiệp vụ, có nhiều tab như `XNK`, `HẠ RỖNG` |
| `STATUS_SHEET_NOTI` | Spreadsheet lưu notification |
| `DATA_COMPLETE` | Folder lưu chứng từ của order đã hoàn thành |
| `REQUIRED_DOCS` | Danh sách chứng từ bắt buộc |
| `STAGES` | Các giai đoạn và chứng từ thuộc từng giai đoạn |

`STATUS_SHEET_FOLDER` hiện dùng các cột:

```text
Order_code | PI | INV | BL | ... | status | date_time
```

`status = 1` nghĩa là order đủ chứng từ. Các dòng đã `status = 1` được `checkDocumentsAndSaveStatus()` giữ lại kể cả sau khi file được chuyển sang kho lưu trữ.

## 2. API router – `Api.js`

### `doGet(e)`

Điểm vào cho request GET. Hàm chuyển request cho `handleRequest()`.

### `doPost(e)`

Điểm vào cho request POST. Hàm chuyển request cho `handleRequest()`.

### `handleRequest(e, method)`

Đọc `action`, gọi đúng hàm xử lý và trả JSON. Nếu có `postData.contents` là JSON, action cũng có thể nằm trong body.

Các action hiện có:

```text
getSheetTotal
getSheetSummary
getSheetReturnItem
getSheetNoti
getFolderById
checkDocumentsAndSaveStatus
updateNotifications
moveCompletedOrder
uploadDocument
getArchivedDocuments
editSummary
editReturnItem
editSummaryAll
updateAll
```

### `jsonResponse(data)`

Chuyển object kết quả thành `ContentService` JSON response.

## 3. Đọc Google Sheets – `GetSheet.js`

### `getSheetDataById(sheetId, sheetName)`

Mở spreadsheet theo ID và lấy dữ liệu của tab được truyền vào. Nếu không truyền `sheetName`, hàm lấy tab đầu tiên.

### `getSheetTotal()`

Lấy dữ liệu sheet đầu tiên của `STATUS_SHEET_FOLDER`.

### `getSheetSummary()`

Lấy dữ liệu tab `XNK` trong `STATUS_SHEET_SUMMARY`.

### `getSheetReturnItem()`

Lấy dữ liệu tab `HẠ RỖNG` trong `STATUS_SHEET_SUMMARY`.

### `getSheetNoti()`

Lấy dữ liệu sheet đầu tiên của `STATUS_SHEET_NOTI`.

### `getSheetSell()`

Đọc sheet bán hàng theo `STATUS_SHEET_BAN_HANG`. Hằng số này cần được khai báo trong `Config.js` trước khi sử dụng.

## 4. Đọc Google Drive – `GetFolder.js`

### `getFolderById(folderId)`

Lấy đối tượng Drive Folder theo ID để dùng trong Apps Script nội bộ.

### `getFolderDataById(folderId)`

Trả về thông tin folder, folder con và các file trực tiếp bên trong folder.

### `getFolderRoot()`

Lấy thông tin `SOURCE_ROOT_ID`.

### `getFolderCode()`

Lấy thông tin folder theo `DATA_CODE_ID`. Nếu dùng hàm này, `DATA_CODE_ID` phải tồn tại trong cấu hình.

### `getPIFiles()`

Tìm folder PI trong `SOURCE_ROOT_ID` và trả về danh sách file PI cùng thông tin owner.

### `getArchivedDocuments(orderCode)`

Tìm folder `DATA_COMPLETE/{orderCode}` và trả về URL folder cùng toàn bộ file chứng từ đã lưu trữ.

### `testgetArchivedDocuments()`

Hàm test lấy hồ sơ lưu trữ của order được viết cố định trong code.

## 5. Kiểm tra chứng từ – `CheckDocument.js`

### `checkDocumentsAndSaveStatus()`

Quét các folder chứng từ trong `SOURCE_ROOT_ID`.

Quy trình:

1. Xác định loại chứng từ từ tên folder.
2. Xác định mã order từ tên file trước dấu `_`.
3. Lưu URL file vào đúng cột chứng từ.
4. Nếu đủ `REQUIRED_DOCS`, đặt `status = 1`; ngược lại đặt `status = 0`.
5. Giữ nguyên các dòng cũ đã `status = 1`.
6. Ghi lại `STATUS_SHEET_FOLDER`.
7. Gọi `updateNotifications()`.

Tên file dự kiến:

```text
M028_PI.pdf
M028_INV.pdf
M028_BL.pdf
```

## 6. Notification – `Notification.js`

### `updateNotifications()`

Đọc `STATUS_SHEET_FOLDER` và ghi `STATUS_SHEET_NOTI` với các cột:

```text
name | order_code | type | mss_docs | status | update_by | date
```

Logic:

- `status = 1`: tạo notification hoàn thành.
- Nếu giai đoạn sau đã có chứng từ nhưng giai đoạn trước thiếu: tạo notification thiếu chứng từ.
- Notification không đổi: giữ `status` và `date` cũ.
- Notification đổi: đặt lại `status = 0` và cập nhật `date`.

## 7. Upload chứng từ – `UploadDocument.js`

### `uploadDocument(e)`

Nhận `orderCode`, `documentCode`, `fileName`, `fileData` Base64.

Hàm chỉ nhận PDF, tự đổi tên theo format:

```text
ORDER_CODE_DOCUMENT_CODE.pdf
```

Ví dụ:

```text
M028_INV.pdf
```

File được lưu vào folder chứng từ tương ứng trong `SOURCE_ROOT_ID`. File cùng tên cũ được đưa vào thùng rác trước khi tạo file mới để chỉ còn một file hiện hành.

Sau khi upload, hàm gọi lại `checkDocumentsAndSaveStatus()` để cập nhật status và notification.

Request mẫu:

```json
{
  "action": "uploadDocument",
  "orderCode": "M028",
  "documentCode": "INV",
  "fileName": "invoice.pdf",
  "fileData": "BASE64_DATA"
}
```

## 8. Lưu trữ order – `MoveComplete.js`

### `moveCompletedOrder(orderCode)`

Đọc `status` của order trong `STATUS_SHEET_FOLDER`.

- Nếu `status != 1`: không di chuyển.
- Nếu `status = 1`: tìm tất cả file order trong các folder chứng từ.
- Dùng `file.moveTo()` để chuyển file vào `DATA_COMPLETE/{orderCode}`.
- Không copy file và không tạo version mới.

### `testMoveCompletedOrder()`

Hàm test gọi `moveCompletedOrder()` với order cố định trong code.

## 9. Sửa dữ liệu Summary

### `editSummary(e)` – `EditSummary.js`

Sửa hoặc thêm dữ liệu trong tab `XNK`, tìm dòng theo cột `Số HĐ` và `orderCode`.

### `editReturnItem(e)` – `EditReturnItem.js`

Sửa hoặc thêm dữ liệu trong tab `HẠ RỖNG`, tìm dòng theo cột `Số HĐ`.

### `editSummaryAll(e)` – `EditSummaryAll.js`

Thêm dòng mới vào bất kỳ tab nào trong `STATUS_SHEET_SUMMARY`. Không dùng khóa và không tìm dòng cũ.

Request mẫu:

```json
{
  "action": "editSummaryAll",
  "sheetName": "XNK",
  "data": {
    "Mã đơn hàng": "M028",
    "Mã nhà cung cấp": "NCC001",
    "Ngày PI": "2026-08-28",
    "Trạng thái": "Mới"
  }
}
```

`data` cũng có thể là mảng nhiều dòng. Tên key trong JSON được đối chiếu với tên header trong sheet; key mới sẽ tạo thêm cột.

## 10. Cập nhật toàn bộ – `UpdateAll.js`

### `updateAll()`

Thực hiện đồng bộ lại toàn bộ dữ liệu đang sử dụng:

1. Gọi `checkDocumentsAndSaveStatus()`.
2. Cập nhật notification.
3. Kiểm tra tab `XNK` trong `STATUS_SHEET_SUMMARY`.
4. Không di chuyển file và không xóa dữ liệu kho lưu trữ.

Có sử dụng `LockService` để tránh hai tiến trình cập nhật đồng thời.

## 11. Luồng Frontend đề xuất

### Khi mở danh sách order

1. Gọi `getSheetTotal`.
2. Gọi `getSheetSummary`.
3. Gọi `getSheetNoti`.
4. Hiển thị URL chứng từ; ô rỗng là chứng từ thiếu.

### Khi upload chứng từ

1. Người dùng chọn file PDF.
2. Frontend chuyển file thành Base64.
3. Gọi `uploadDocument`.
4. Gọi lại `getSheetTotal` và `getSheetNoti`.

### Khi lưu trữ order

1. Chỉ hiển thị nút lưu trữ nếu `status = 1`.
2. Gọi `moveCompletedOrder`.
3. Gọi `getArchivedDocuments`.
4. Hiển thị `folderUrl` và danh sách file trong kho.

## 12. Kiểm tra trước khi deploy

- Tất cả ID trong `Config.js` phải đúng.
- Web App chọn `Execute as: Me`.
- Quyền truy cập phải cho phép Backend/Frontend gọi Web App.
- Các folder chứng từ phải nằm trực tiếp dưới `SOURCE_ROOT_ID`.
- Tên file phải bắt đầu bằng `ORDER_CODE_`.
- Tên tab phải đúng tuyệt đối, ví dụ `XNK` hoặc `HẠ RỖNG`.
- Khi test hàm có tác động ghi dữ liệu, nên tạo hàm test riêng và dùng mã order thử nghiệm.
