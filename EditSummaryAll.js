/**
 * Thêm dữ liệu vào một tab bất kỳ trong STATUS_SHEET_SUMMARY.
 * Không sử dụng khóa và không tìm dòng cũ.
 *
 * Body mẫu:
 * {
 *   "action": "editSummaryAll",
 *   "sheetName": "XNK",
 *   "data": {
 *     "Mã đơn hàng": "M028",
 *     "Mã nhà cung cấp": "NCC001",
 *     "Ngày PI": "2026-08-28",
 *     "Tiền còn lại": 500000
 *   }
 * }
 *
 * data cũng có thể là mảng nhiều dòng:
 * "data": [
 *   {"Mã đơn hàng": "M028", "Trạng thái": "Đang xử lý"},
 *   {"Mã đơn hàng": "M029", "Trạng thái": "Mới"}
 * ]
 */
function editSummaryAll(e) {
  let params = e && e.parameter ? e.parameter : e || {};
  if (e && e.postData && e.postData.contents) {
    try {
      params = Object.assign({}, JSON.parse(e.postData.contents), params);
    } catch (error) {
      // Dùng dữ liệu form nếu body không phải JSON.
    }
  }

  const sheetName = String(params.sheetName || params.sheet || '').trim();
  let data = params.data || params.rows || params.values;

  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch (error) {
      throw new Error('data phải là JSON hợp lệ');
    }
  }

  if (!sheetName) throw new Error('Thiếu sheetName');
  if (!data || typeof data !== 'object') throw new Error('Thiếu data');

  const rowsToAdd = Array.isArray(data) ? data : [data];
  if (!rowsToAdd.length) throw new Error('data không có dòng nào');
  rowsToAdd.forEach(function(row) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) {
      throw new Error('Mỗi dòng data phải là object theo tên cột');
    }
  });

  const spreadsheet = SpreadsheetApp.openById(STATUS_SHEET_SUMMARY);
  const sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet) throw new Error('Không tìm thấy tab: ' + sheetName);

  const keys = [];
  rowsToAdd.forEach(function(row) {
    Object.keys(row).forEach(function(key) {
      if (keys.indexOf(key) === -1) keys.push(key);
    });
  });
  if (!keys.length) throw new Error('data không có cột nào');

  let lastColumn = sheet.getLastColumn();
  let headers = lastColumn > 0
    ? sheet.getRange(1, 1, 1, lastColumn).getValues()[0]
    : [];

  // Nếu sheet chưa có header, tạo header theo key JSON.
  if (!headers.length) {
    headers = keys.slice();
    lastColumn = headers.length;
    sheet.getRange(1, 1, 1, lastColumn).setValues([headers]);
  }

  // Tự bổ sung cột mới nếu JSON có key chưa tồn tại trong sheet.
  const normalizedHeaders = headers.map(function(header) {
    return String(header).trim().toLowerCase();
  });
  keys.forEach(function(key) {
    if (normalizedHeaders.indexOf(String(key).trim().toLowerCase()) === -1) {
      headers.push(key);
      normalizedHeaders.push(String(key).trim().toLowerCase());
    }
  });

  if (headers.length !== lastColumn) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    lastColumn = headers.length;
  }

  const values = rowsToAdd.map(function(row) {
    return headers.map(function(header) {
      const key = String(header).trim().toLowerCase();
      const originalKey = Object.keys(row).filter(function(item) {
        return String(item).trim().toLowerCase() === key;
      })[0];
      return originalKey === undefined ? '' : row[originalKey];
    });
  });

  const startRow = Math.max(sheet.getLastRow() + 1, 2);
  sheet.getRange(startRow, 1, values.length, headers.length).setValues(values);

  return {
    success: true,
    spreadsheetId: STATUS_SHEET_SUMMARY,
    sheetName: sheetName,
    addedRows: values.length,
    startRow: startRow,
    headers: headers,
    updatedAt: new Date()
  };
}
