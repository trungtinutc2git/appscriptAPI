# Tài liệu hoạt động Apps Script

## 1. Mô hình dữ liệu

```text
SOURCE_ROOT_ID (DATA_GOC)
        |
        | checkDocumentsAndSaveStatus()
        v
STATUS_SHEET_FOLDER (sheet total)
        |
        | updateNotifications()
        v
STATUS_SHEET_NOTI
```

`DATA_COMPLETE` là kho lưu trữ các order đã đủ chứng từ. `STATUS_SHEET_SUMMARY` là spreadsheet nghiệp vụ có nhiều tab; luồng chứng từ không tự sửa Summary.

## 2. Cấu hình – `Config.js`

- `SOURCE_ROOT_ID`: folder gốc chứa các folder chứng từ.
- `STATUS_SHEET_FOLDER`: spreadsheet lưu trạng thái chứng từ.
- `STATUS_SHEET_SUMMARY`: spreadsheet nghiệp vụ nhiều tab.
- `STATUS_SHEET_NOTI`: spreadsheet lưu thông báo.
- `DATA_COMPLETE`: folder lưu order hoàn thành.
- `REQUIRED_DOCS`: danh sách chứng từ bắt buộc.
- `STAGES`: danh sách chứng từ theo giai đoạn.

Tên file cần có dạng:

```text
M028_PI.pdf
M028_INV.pdf
M028_BL.pdf
```

Phần trước dấu `_` là mã order. Folder chứa file quyết định loại chứng từ.

## 3. Đồng bộ DATA_GOC – `UpdateDataGoc.js`

### `updateDataGoc()`

Đây là hàm nên dùng để cập nhật lại dữ liệu chứng từ.

Trình tự:

1. Khóa tiến trình bằng `LockService` để tránh chạy đồng thời.
2. Gọi `checkDocumentsAndSaveStatus()`.
3. Hàm này cập nhật `STATUS_SHEET_FOLDER`.
4. Hàm này gọi tiếp `updateNotifications()` để cập nhật `STATUS_SHEET_NOTI`.
5. Trả về số order và thời gian cập nhật.
6. Luôn giải phóng lock trong `finally`.

Hàm không sửa Summary, không move file và không xóa file.

## 4. Kiểm tra chứng từ – `CheckDocument.js`

### `checkDocumentsAndSaveStatus()`

Hàm quét toàn bộ folder con của `SOURCE_ROOT_ID`.

Các bước xử lý:

1. Đọc dữ liệu cũ của sheet total.
2. Lưu riêng các dòng có `status = 1` vào `completedRows`.
3. Duyệt từng folder chứng từ.
4. So sánh tên folder với `REQUIRED_DOCS` để xác định mã chứng từ.
5. Duyệt file trong folder.
6. Tìm chuỗi `_PI`, `_INV`, `_BL`... trong tên file.
7. Lấy phần trước chuỗi đó làm mã order.
8. Nếu có nhiều file cùng loại, chọn file có `getLastUpdated()` mới nhất.
9. Ghi URL file vào cột tương ứng.
10. Nếu đủ mọi mã trong `REQUIRED_DOCS`, ghi `status = 1`; nếu thiếu, ghi `status = 0`.
11. Ghi lại sheet total.
12. Ghép lại các dòng `completedRows` để order đã hoàn thành không bị mất.
13. Gọi `updateNotifications()`.

Sheet total có cấu trúc:

```text
Order_code | PI | INV | BL | ... | status | date_time
```

Lưu ý: hàm có thể dùng `clearContents()` rồi ghi lại sheet, nhưng dòng `status = 1` đã được giữ lại trước đó.

## 5. Notification – `Notification.js`

### `updateNotifications()`

Đọc các cột chứng từ và `status` từ sheet total, sau đó ghi `STATUS_SHEET_NOTI`.

Các cột notification:

```text
name | order_code | type | mss_docs | status | update_by | date
```

Logic:

- `status = 1`: tạo thông báo `HOAN_THANH`.
- `status = 0`: duyệt `STAGES` để tìm chứng từ thiếu.
- Nếu đã có chứng từ ở giai đoạn sau nhưng giai đoạn trước còn thiếu, tạo `type = VUOT_LO_TRINH` và `name = DON VUOT LO TRINH`.
- Danh sách chứng từ còn thiếu được ghi trong `mss_docs`.
- Nội dung không đổi: giữ trạng thái đọc và ngày cũ.
- Nội dung thay đổi: đặt `status = 0`, cập nhật ngày mới.

## 6. Upload – `UploadDocument.js`

### `uploadDocument(e)`

Nhận `orderCode`, `documentCode`, `fileName`, `fileData` Base64 và hỗ trợ mọi loại file.

Trình tự:

1. Đọc dữ liệu từ form hoặc JSON body.
2. Kiểm tra mã order, mã chứng từ và dữ liệu file.
3. Đọc phần mở rộng và MIME type của file gốc.
4. Tìm folder chứng từ tương ứng trong `SOURCE_ROOT_ID`.
5. Đổi tên file thành `ORDER_CODE_DOCUMENT_CODE.đuôi_gốc`.
6. Tìm số phiên bản lớn nhất của order và loại chứng từ.
7. Đổi tên file thành `ORDER_CODE_DOCUMENT_CODE_N.ext`.
8. Tạo file mới trong folder đúng; không xóa file cũ.
9. Gọi `checkDocumentsAndSaveStatus()`.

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

## 7. Lưu trữ – `MoveComplete.js`

### `moveCompletedOrder(orderCode)`

1. Đọc order trong sheet total.
2. Kiểm tra `status`.
3. Nếu khác `1`, không làm gì.
4. Nếu bằng `1`, tạo/lấy folder `DATA_COMPLETE/orderCode`.
5. Tìm file bắt đầu bằng `orderCode + '_'` trong các folder chứng từ.
6. Dùng `file.moveTo()` để chuyển trực tiếp file.

Hàm không xóa dòng sheet total và không tạo bản sao file.

### `testMoveCompletedOrder()`

Hàm test gọi `moveCompletedOrder()` với mã order cố định trong code.

## 8. Hồ sơ lưu trữ – `GetFolder.js`

### `getFolderById(folderId)`

Trả về đối tượng Drive Folder theo ID để dùng nội bộ.

### `getFolderDataById(folderId)`

Trả về tên, URL, folder con và file trực tiếp trong folder.

### `getFolderRoot()` / `getFolderCode()`

Lấy thông tin folder gốc hoặc folder code theo cấu hình.

### `getPIFiles()`

Tìm folder PI và trả về danh sách file PI.

### `getArchivedDocuments(orderCode)`

Mở `DATA_COMPLETE/orderCode`, trả về `folderUrl` và danh sách toàn bộ file lưu trữ để UI hiển thị tab kho.

## 9. Đọc Sheet – `GetSheet.js`

### `getSheetDataById(sheetId, sheetName)`

Đọc spreadsheet theo ID. Có `sheetName` thì lấy đúng tab; không có thì lấy tab đầu tiên.

### `getSheetTotal()`

Đọc sheet total của `STATUS_SHEET_FOLDER`.

### `getSheetSummary()`

Đọc tab `XNK` của `STATUS_SHEET_SUMMARY`.

### `getSheetReturnItem()`

Đọc tab hàng trả/hạ rỗng nếu tồn tại.

### `getSheetNoti()`

Đọc sheet notification.

## 10. Sửa Summary

### `editSummary(e)`

Sửa hoặc thêm dữ liệu trong tab `XNK` theo order và các cột được gửi.

### `editReturnItem(e)`

Sửa hoặc thêm dữ liệu trong tab hàng trả/hạ rỗng.

### `editSummaryAll(e)`

Thêm dòng mới vào tab được truyền bằng `sheetName`. Không tìm dòng cũ và không dùng khóa.

Ví dụ:

```json
{
  "action": "editSummaryAll",
  "sheetName": "XNK",
  "data": {
    "Mã đơn hàng": "M028",
    "Mã nhà cung cấp": "NCC001",
    "Trạng thái": "Mới"
  }
}
```

## 11. API – `Api.js`

`doGet(e)` nhận request GET. `doPost(e)` nhận request POST. `handleRequest()` đọc `action`, gọi hàm tương ứng và trả JSON bằng `jsonResponse()`.

Các action chính:

```text
getSheetTotal
getSheetSummary
getSheetReturnItem
getSheetNoti
getFolderById
getArchivedDocuments
checkDocumentsAndSaveStatus
updateDataGoc
updateNotifications
uploadDocument
moveCompletedOrder
editSummary
editReturnItem
editSummaryAll
updateAll
```

Ví dụ đồng bộ toàn bộ DATA_GOC:

```text
GET {BASE_URL}?action=updateDataGoc
```

Ví dụ lấy hồ sơ lưu trữ:

```text
GET {BASE_URL}?action=getArchivedDocuments&orderCode=M028
```

## 12. Luồng Frontend đề xuất

Khi mở danh sách:

1. Gọi `getSheetTotal`.
2. Gọi `getSheetSummary`.
3. Gọi `getSheetNoti`.

Khi upload chứng từ:

1. Người dùng click chứng từ thiếu.
2. Chọn file chứng từ bất kỳ.
3. Chuyển file thành Base64.
4. Gọi `uploadDocument`.
5. Gọi lại `getSheetTotal` và `getSheetNoti`.

Khi lưu trữ:

1. Chỉ cho phép khi `status = 1`.
2. Gọi `moveCompletedOrder`.
3. Gọi `getArchivedDocuments`.
4. Hiển thị `folderUrl` và danh sách `files`.

## 13. Lưu ý vận hành

- Không chạy `moveCompletedOrder()` mà không truyền mã order.
- Tên tab phải đúng tuyệt đối.
- Folder chứng từ phải nằm trực tiếp dưới `SOURCE_ROOT_ID`.
- File upload phải có đuôi `.pdf`.
- Cấp quyền Google Drive và Google Sheets cho Web App.
- Dùng `updateDataGoc()` khi cần đồng bộ lại toàn bộ DATA_GOC, total và notification.
