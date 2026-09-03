function testMoveCompletedOrder() {
  return moveCompletedOrder('VTF008');
}
function moveCompletedOrder(orderCode) {
  const code = String(orderCode || '').trim().toUpperCase();
  if (!code) {
    throw new Error('Thiếu orderCode');
  }

  const statusSheet = SpreadsheetApp
    .openById(STATUS_SHEET_FOLDER)
    .getSheets()[0];

  const values = statusSheet.getDataRange().getValues();
  if (values.length <= 1) {
    return {
      success: false,
      moved: false,
      message: 'STATUS_SHEET_FOLDER chưa có dữ liệu'
    };
  }

  const headers = values[0].map(function(header) {
    return String(header).trim().toLowerCase();
  });

  const orderIndex = headers.indexOf('order_code') !== -1
    ? headers.indexOf('order_code')
    : headers.indexOf('foldername');
  const statusIndex = headers.indexOf('status');

  if (orderIndex === -1 || statusIndex === -1) {
    throw new Error('STATUS_SHEET_FOLDER phải có cột Order_code và status');
  }

  let orderStatus = null;
  for (let i = 1; i < values.length; i++) {
    const currentCode = String(values[i][orderIndex] || '')
      .trim()
      .toUpperCase();

    if (currentCode === code) {
      orderStatus = Number(values[i][statusIndex]);
      break;
    }
  }

  if (orderStatus !== 1) {
    return {
      success: false,
      moved: false,
      orderCode: code,
      status: orderStatus || 0,
      message: 'Order chưa đủ chứng từ hoặc status chưa bằng 1'
    };
  }

  const sourceRoot = DriveApp.getFolderById(SOURCE_ROOT_ID);
  const completeRoot = DriveApp.getFolderById(DATA_COMPLETE);
  const targetFolders = completeRoot.getFoldersByName(code);
  const targetFolder = targetFolders.hasNext()
    ? targetFolders.next()
    : completeRoot.createFolder(code);

  let movedFiles = 0;
  const sourceFolders = sourceRoot.getFolders();

  while (sourceFolders.hasNext()) {
    const sourceFolder = sourceFolders.next();
    const folderName = sourceFolder.getName().toUpperCase();
    const isDocumentFolder = REQUIRED_DOCS.some(function(documentCode) {
      return folderName.indexOf(String(documentCode).toUpperCase()) !== -1;
    });

    if (!isDocumentFolder) {
      continue;
    }

    const files = sourceFolder.getFiles();
    while (files.hasNext()) {
      const file = files.next();
      const fileName = file.getName().toUpperCase();
      const prefix = code + '_';

      if (fileName.indexOf(prefix) !== 0) {
        continue;
      }

      file.moveTo(targetFolder);
      movedFiles++;
    }
  }

  return {
    success: true,
    moved: true,
    orderCode: code,
    movedFiles: movedFiles,
    targetFolderId: targetFolder.getId(),
    targetFolderUrl: targetFolder.getUrl()
  };
}
