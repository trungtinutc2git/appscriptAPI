/**
 * Sửa hoặc thêm dữ liệu trong tab HẠ RỖNG của STATUS_SHEET_SUMMARY.
 *
 * Body mẫu:
 * {
 *   "action": "editSummary",
 *   "orderCode": "M028",
 *   "data": {
 *     "Nha_cung_cap": "ABC",
 *     "Ma_tau": "EVERGREEN",
 *     "Gia": 12000
 *   }
 * }
 */
function editReturnItem(e) {
  let params = e && e.parameter ? e.parameter : e || {};
  if (e && e.postData && e.postData.contents) {
    try {
      params = Object.assign({}, JSON.parse(e.postData.contents), params);
    } catch (error) {
      // Dùng dữ liệu form nếu body không phải JSON.
    }
  }

  const orderCode = String(params.orderCode || params.order_code || '').trim();
  let changes = params.data || params.updates || {};

  if (typeof changes === 'string') {
    try {
      changes = JSON.parse(changes);
    } catch (error) {
      throw new Error('data/updates phải là JSON hợp lệ');
    }
  }

  if (!orderCode) throw new Error('Thiếu orderCode');
  if (!changes || typeof changes !== 'object' || Array.isArray(changes)) {
    throw new Error('Thiếu dữ liệu cần cập nhật');
  }

  const spreadsheet = SpreadsheetApp.openById(STATUS_SHEET_SUMMARY);
  const sheet = spreadsheet.getSheetByName('HẠ RỖNG');
  if (!sheet) throw new Error('Không tìm thấy tab HẠ RỖNG');

  const lastColumn = sheet.getLastColumn();
  const headers = lastColumn > 0
    ? sheet.getRange(1, 1, 1, lastColumn).getValues()[0]
    : [];
  if (!headers.length) throw new Error('Tab HẠ RỖNG chưa có header');

  const normalizedHeaders = headers.map(function(header) {
    return String(header).trim().toLowerCase();
  });
  const orderIndex = normalizedHeaders.indexOf('số hđ') !== -1
    ? normalizedHeaders.indexOf('số hđ')
    : normalizedHeaders.indexOf('order_code') !== -1
      ? normalizedHeaders.indexOf('order_code')
      : normalizedHeaders.indexOf('order code');
  if (orderIndex === -1) throw new Error('Tab HẠ RỖNG phải có cột Số HĐ');

  const lastRow = sheet.getLastRow();
  const rows = lastRow > 1
    ? sheet.getRange(2, 1, lastRow - 1, lastColumn).getValues()
    : [];
  const wantedCode = orderCode.toUpperCase();
  let rowNumber = -1;

  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][orderIndex] || '').trim().toUpperCase() === wantedCode) {
      rowNumber = i + 2;
      break;
    }
  }

  let row;
  const added = rowNumber === -1;
  if (added) {
    rowNumber = lastRow + 1;
    row = new Array(lastColumn).fill('');
    row[orderIndex] = orderCode;
  } else {
    row = rows[rowNumber - 2];
  }

  const updatedFields = [];
  Object.keys(changes).forEach(function(field) {
    const fieldIndex = normalizedHeaders.indexOf(String(field).trim().toLowerCase());
    if (fieldIndex === -1) {
      throw new Error('Không tìm thấy cột trong tab HẠ RỖNG: ' + field);
    }
    row[fieldIndex] = changes[field];
    updatedFields.push(headers[fieldIndex]);
  });

  if (added) {
    sheet.getRange(rowNumber, 1, 1, lastColumn).setValues([row]);
  } else {
    sheet.getRange(rowNumber, 1, 1, lastColumn).setValues([row]);
  }

  return {
    success: true,
    sheetName: 'HẠ RỖNG',
    orderCode: orderCode,
    added: added,
    rowNumber: rowNumber,
    updatedFields: updatedFields,
    updatedAt: new Date()
  };
}
