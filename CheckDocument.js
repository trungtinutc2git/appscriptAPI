/** Quét chứng từ trong SOURCE_ROOT_ID và cập nhật STATUS_SHEET_FOLDER. */
function checkDocumentsAndSaveStatus() {
  const sourceRoot = DriveApp.getFolderById(SOURCE_ROOT_ID);
  const sheet = SpreadsheetApp.openById(STATUS_SHEET_FOLDER).getSheets()[0];
  const codes = REQUIRED_DOCS.slice().sort(function(a, b) { return String(b).length - String(a).length; });
  const orders = {};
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
      const name = file.getName();
      const markerIndex = name.toUpperCase().indexOf('_' + documentCode);
      if (markerIndex <= 0) continue;
      const orderCode = name.substring(0, markerIndex).trim().toUpperCase();
      if (!orderCode) continue;
      if (!orders[orderCode]) orders[orderCode] = { documents: {}, latest: file.getLastUpdated() };
      const old = orders[orderCode].documents[documentCode];
      if (!old || file.getLastUpdated() > old.updatedAt) {
        orders[orderCode].documents[documentCode] = { url: file.getUrl(), updatedAt: file.getLastUpdated() };
      }
      if (file.getLastUpdated() > orders[orderCode].latest) orders[orderCode].latest = file.getLastUpdated();
    }
  }

  const headers = ['Order_code'].concat(REQUIRED_DOCS).concat(['status', 'date_time']);
  const rows = [headers];
  Object.keys(orders).sort().forEach(function(orderCode) {
    const order = orders[orderCode];
    const documents = REQUIRED_DOCS.map(function(code) {
      const document = order.documents[String(code).toUpperCase()];
      return document ? document.url : '';
    });
    const complete = REQUIRED_DOCS.every(function(code) {
      return !!order.documents[String(code).toUpperCase()];
    });
    rows.push([orderCode].concat(documents, [complete ? 1 : 0, order.latest || new Date()]));
  });

  sheet.clearContents();
  sheet.getRange(1, 1, rows.length, headers.length).setValues(rows);
  if (rows.length > 1) sheet.getRange(2, headers.length, rows.length - 1, 1).setNumberFormat('dd/MM/yyyy HH:mm:ss');
  updateNotifications();
  return { success: true, totalOrders: rows.length - 1, totalColumns: headers.length, updatedAt: new Date() };
}
