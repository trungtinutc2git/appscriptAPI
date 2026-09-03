/**
 * Quét chứng từ và cập nhật STATUS_SHEET_FOLDER.
 * Các dòng đã status = 1 được xem là lịch sử hoàn thành và không bị xóa.
 */
function checkDocumentsAndSaveStatus() {
  const sourceRoot = DriveApp.getFolderById(SOURCE_ROOT_ID);
  const sheet = SpreadsheetApp.openById(STATUS_SHEET_FOLDER).getSheets()[0];
  const headers = ['Order_code'].concat(REQUIRED_DOCS).concat(['status', 'date_time']);
  const codes = REQUIRED_DOCS.slice().sort(function(a, b) {
    return String(b).length - String(a).length;
  });
  const orders = {};

  // Đọc dữ liệu cũ để bảo toàn các order đã hoàn thành.
  const oldValues = sheet.getDataRange().getValues();
  const oldHeaders = oldValues.length
    ? oldValues[0].map(function(header) { return String(header).trim().toLowerCase(); })
    : [];
  const oldOrderIndex = oldHeaders.indexOf('order_code') !== -1
    ? oldHeaders.indexOf('order_code')
    : oldHeaders.indexOf('foldername');
  const oldStatusIndex = oldHeaders.indexOf('status');
  const completedRows = {};

  if (oldOrderIndex !== -1 && oldStatusIndex !== -1) {
    for (let i = 1; i < oldValues.length; i++) {
      const orderCode = String(oldValues[i][oldOrderIndex] || '').trim().toUpperCase();
      if (!orderCode || Number(oldValues[i][oldStatusIndex]) !== 1) continue;

      const oldRow = oldValues[i];
      completedRows[orderCode] = headers.map(function(header) {
        const oldIndex = oldHeaders.indexOf(String(header).toLowerCase());
        return oldIndex === -1 ? '' : oldRow[oldIndex];
      });
      completedRows[orderCode][0] = orderCode;
      completedRows[orderCode][headers.length - 2] = 1;
    }
  }

  // Quét các file đang nằm trong SOURCE_ROOT_ID.
  const folders = sourceRoot.getFolders();
  while (folders.hasNext()) {
    const folder = folders.next();
    const folderName = folder.getName().toUpperCase();
    let documentCode = '';

    for (let d = 0; d < codes.length; d++) {
      if (folderName.indexOf(String(codes[d]).toUpperCase()) !== -1) {
        documentCode = String(codes[d]).toUpperCase();
        break;
      }
    }
    if (!documentCode) continue;

    const files = folder.getFiles();
    while (files.hasNext()) {
      const file = files.next();
      const fileName = file.getName();
      const markerIndex = fileName.toUpperCase().indexOf('_' + documentCode);
      if (markerIndex <= 0) continue;

      const orderCode = fileName.substring(0, markerIndex).trim().toUpperCase();
      if (!orderCode) continue;
      if (!orders[orderCode]) orders[orderCode] = { documents: {}, latest: file.getLastUpdated() };

      const oldDocument = orders[orderCode].documents[documentCode];
      if (!oldDocument || file.getLastUpdated() > oldDocument.updatedAt) {
        orders[orderCode].documents[documentCode] = {
          url: file.getUrl(),
          updatedAt: file.getLastUpdated()
        };
      }
      if (file.getLastUpdated() > orders[orderCode].latest) orders[orderCode].latest = file.getLastUpdated();
    }
  }

  const rows = [headers];
  const allOrderCodes = {};
  Object.keys(completedRows).forEach(function(orderCode) { allOrderCodes[orderCode] = true; });
  Object.keys(orders).forEach(function(orderCode) { allOrderCodes[orderCode] = true; });

  Object.keys(allOrderCodes).sort().forEach(function(orderCode) {
    if (completedRows[orderCode]) {
      rows.push(completedRows[orderCode]);
      return;
    }

    const order = orders[orderCode];
    const documents = REQUIRED_DOCS.map(function(documentCode) {
      const document = order.documents[String(documentCode).toUpperCase()];
      return document ? document.url : '';
    });
    const complete = REQUIRED_DOCS.every(function(documentCode) {
      return !!order.documents[String(documentCode).toUpperCase()];
    });
    rows.push([orderCode].concat(documents, [complete ? 1 : 0, order.latest || new Date()]));
  });

  sheet.clearContents();
  sheet.getRange(1, 1, rows.length, headers.length).setValues(rows);
  if (rows.length > 1) sheet.getRange(2, headers.length, rows.length - 1, 1).setNumberFormat('dd/MM/yyyy HH:mm:ss');
  updateNotifications();

  return {
    success: true,
    totalOrders: rows.length - 1,
    completedOrdersPreserved: Object.keys(completedRows).length,
    updatedAt: new Date()
  };
}
