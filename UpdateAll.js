function checkDriveAndUpdate() {

  const props = PropertiesService.getScriptProperties();
  const PAGE_TOKEN_KEY = 'DRIVE_CHANGE_PAGE_TOKEN';

  Logger.log('========================================');
  Logger.log('CHECK DRIVE AND UPDATE');
  Logger.log('========================================');

  let pageToken = props.getProperty(PAGE_TOKEN_KEY);
  Logger.log('Page token hiện tại: ' + (pageToken || '[null]'));

  if (!pageToken) {
    const start = Drive.Changes.getStartPageToken();
    pageToken = start.startPageToken;
    props.setProperty(PAGE_TOKEN_KEY, pageToken);
    Logger.log('Đã khởi tạo page token ban đầu: ' + pageToken);

    return {
      success: true,
      changed: false,
      // message: 'Đã tạo page token ban đầu. Lần chạy đầu chưa kiểm tra updateAll().'
    };
  }

  const sourceRoot = DriveApp.getFolderById(SOURCE_ROOT_ID);
  Logger.log('Đang quét Drive Changes trong DATA_GOC: ' + sourceRoot.getName());
  const folderMap = getSourceDocumentFolderMap_(sourceRoot);
  const changeScan = scanDriveCreateChanges_(pageToken, folderMap);
  Logger.log('Tổng changes đọc được: ' + changeScan.totalChanges);
  Logger.log('Số order ảnh hưởng: ' + changeScan.affectedOrderCodes.length);

  if (changeScan.newStartPageToken) {
    props.setProperty(PAGE_TOKEN_KEY, changeScan.newStartPageToken);
    Logger.log('Đã cập nhật page token mới: ' + changeScan.newStartPageToken);
  }

  if (!changeScan.hasCreate) {
    Logger.log('Không có CREATE mới, dừng tại checkDriveAndUpdate()');
    return {
      success: true,
      changed: false,
      // message: 'Không có CREATE mới trong DATA_GOC, đã dừng để tiết kiệm quota.',
      totalChanges: changeScan.totalChanges,
      affectedOrders: []
    };
  }

  Logger.log('Có CREATE mới, bắt đầu chạy updateAll()');
  const updateResult = updateId(changeScan.affectedOrderCodes);
  Logger.log('updateAll() đã trả kết quả xong');

  return {
    success: true,
    changed: true,
    // message: 'Phát hiện CREATE mới trong DATA_GOC, đã chạy updateId().',
    totalChanges: changeScan.totalChanges,
    affectedOrders: changeScan.affectedOrderCodes,
    updateResult: updateResult
  };
}


function scanDriveCreateChanges_(pageToken, folderMap) {
  let currentPageToken = pageToken;
  let newStartPageToken = null;
  let totalChanges = 0;
  let hasCreate = false;
  const affectedOrders = {};

  while (true) {
    Logger.log('Đọc Drive.Changes.list với pageToken: ' + currentPageToken);
    const response = Drive.Changes.list(currentPageToken, {
      pageSize: 100,
      fields: 'changes(fileId,removed,time,file(id,name,parents,createdTime,modifiedTime,trashed,lastModifyingUser(displayName,emailAddress))),nextPageToken,newStartPageToken'
    });

    const changes = response.changes || [];
    Logger.log('Số change ở page hiện tại: ' + changes.length);

    for (let i = 0; i < changes.length; i++) {
      const change = changes[i];
      totalChanges++;

      if (!change.file || change.removed) {
        Logger.log('Bỏ qua change không có file hoặc removed=true, fileId=' + change.fileId);
        continue;
      }

      const file = change.file;
      if (!isFileInSourceFolder_(file.parents || [], folderMap)) {
        Logger.log('Bỏ qua file không thuộc DATA_GOC: ' + file.name);
        continue;
      }

      if (!isCreateChange_(file, change)) {
        Logger.log('Bỏ qua non-CREATE: ' + file.name);
        continue;
      }

      hasCreate = true;
      Logger.log('Phát hiện CREATE: ' + file.name);

      const orderCode = extractOrderCodeFromFileName_(file.name);
      if (!orderCode) {
        Logger.log('Không tách được orderCode từ file: ' + file.name);
        continue;
      }

      if (!affectedOrders[orderCode]) {
        affectedOrders[orderCode] = true;
        Logger.log('Order ảnh hưởng: ' + orderCode);
      }
    }

    if (response.nextPageToken) {
      currentPageToken = response.nextPageToken;
      continue;
    }

    if (response.newStartPageToken) {
      newStartPageToken = response.newStartPageToken;
    }
    break;
  }

  return {
    totalChanges: totalChanges,
    hasCreate: hasCreate,
    affectedOrderCodes: Object.keys(affectedOrders),
    newStartPageToken: newStartPageToken
  };
}


function updateAll() {
  const sourceRoot = DriveApp.getFolderById(SOURCE_ROOT_ID);
  const dataCodeRoot = DriveApp.getFolderById(DATA_CODE_ID);
  const statusSheet = SpreadsheetApp.openById(STATUS_SHEET_FOLDER).getSheets()[0];

  Logger.log('========================================');
  Logger.log('START updateAll()');
  Logger.log('SOURCE_ROOT: ' + sourceRoot.getName());
  Logger.log('DATA_CODE: ' + dataCodeRoot.getName());
  Logger.log('STATUS_SHEET: ' + statusSheet.getName());
  Logger.log('========================================');

  const sortedDocs = [...REQUIRED_DOCS].sort(function (a, b) {
    return String(b).length - String(a).length;
  });

  const copyStats = {
    totalSourceFiles: 0,
    copiedFiles: 0,
    updatedFiles: 0,
    invalidFiles: 0
  };

  const orderMap = buildOrderMapFromSource_(sourceRoot, dataCodeRoot, sortedDocs, copyStats);
  Logger.log('buildOrderMapFromSource_() xong');
  Logger.log('totalSourceFiles=' + copyStats.totalSourceFiles + ', copiedFiles=' + copyStats.copiedFiles + ', updatedFiles=' + copyStats.updatedFiles + ', invalidFiles=' + copyStats.invalidFiles);
  Logger.log('Tổng order tìm được: ' + Object.keys(orderMap).length);

  const sheetData = buildStatusRows_(orderMap, dataCodeRoot);
  Logger.log('buildStatusRows_() xong, số dòng sheet: ' + sheetData.length);

  writeStatusSheet_(
    statusSheet,
    sheetData,
    false
  );
  Logger.log('Đã ghi xong STATUS SHEET');
  syncNotificationSheet_(orderMap, sheetData);
  Logger.log('Đã sync xong NOTIFICATION SHEET');

  const result = {
    success: true,
    // message: 'Đã đồng bộ DATA_GOC → DATA_CODE → STATUS SHEET → NOTIFICATION SHEET',
    totalSourceFiles: copyStats.totalSourceFiles,
    copiedFiles: copyStats.copiedFiles,
    updatedFiles: copyStats.updatedFiles,
    invalidFiles: copyStats.invalidFiles,
    totalOrders: sheetData.length,
    updatedAt: new Date()
  };

  Logger.log(JSON.stringify(result, null, 2));
  return result;
}


function updateId(orderCodes) {
  const sourceRoot = DriveApp.getFolderById(SOURCE_ROOT_ID);
  const dataCodeRoot = DriveApp.getFolderById(DATA_CODE_ID);
  const statusSheet = SpreadsheetApp.openById(STATUS_SHEET_FOLDER).getSheets()[0];
  const targetSet = {};

  for (let i = 0; i < orderCodes.length; i++) {
    targetSet[String(orderCodes[i]).trim().toUpperCase()] = true;
  }

  Logger.log('========================================');
  Logger.log('START updateId()');
  Logger.log('Số order cần sync: ' + Object.keys(targetSet).length);
  Logger.log('========================================');

  const sortedDocs = [...REQUIRED_DOCS].sort(function (a, b) {
    return String(b).length - String(a).length;
  });

  const copyStats = {
    totalSourceFiles: 0,
    copiedFiles: 0,
    updatedFiles: 0,
    invalidFiles: 0
  };

  const orderMap = buildOrderMapFromSource_(sourceRoot, dataCodeRoot, sortedDocs, copyStats, targetSet);
  const sheetData = buildStatusRows_(orderMap, dataCodeRoot);

  Logger.log('updateId() build xong, order=' + Object.keys(orderMap).length);
  writeStatusSheet_(
    statusSheet,
    sheetData,
    true
  );
  syncNotificationSheet_(orderMap, sheetData);

  return {
    success: true,
    // message: 'Đã đồng bộ theo orderCode phát sinh CREATE mới',
    totalSourceFiles: copyStats.totalSourceFiles,
    copiedFiles: copyStats.copiedFiles,
    updatedFiles: copyStats.updatedFiles,
    invalidFiles: copyStats.invalidFiles,
    totalOrders: sheetData.length,
    updatedAt: new Date()
  };
}


function backupDataComplete() {
  const statusSheet = SpreadsheetApp.openById(STATUS_SHEET_FOLDER).getSheets()[0];
  const data = statusSheet.getDataRange().getValues();

  Logger.log('========================================');
  Logger.log('START backupDataComplete()');
  Logger.log('Số dòng status hiện tại: ' + data.length);

  if (data.length <= 1) {
    return {
      success: true,
      // message: 'STATUS SHEET chưa có dữ liệu để backup.',
      movedOrders: 0
    };
  }

  const headers = normalizeHeaders_(data[0]);
  const folderIndex = headers.indexOf('foldername');
  const statusIndex = headers.indexOf('status');
  const timeIndex = headers.indexOf('time_update');
  const folderUrlIndex = headers.indexOf('folder url');

  if (folderIndex === -1 || statusIndex === -1 || timeIndex === -1) {
    return {
      success: false,
      // message: 'Thiếu cột foldername/status/time_update trong STATUS SHEET'
    };
  }

  const cutoff = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
  const dataCodeRoot = DriveApp.getFolderById(DATA_CODE_ID);
  const backupRoot = DriveApp.getFolderById(DATA_COMPLETE);
  Logger.log('Cutoff backup: ' + cutoff);

  let movedOrders = 0;

  for (let i = 1; i < data.length; i++) {
    const orderCode = String(data[i][folderIndex] || '').trim();
    const statusValue = Number(data[i][statusIndex]);
    const timeValue = data[i][timeIndex];

    if (!orderCode || statusValue !== 1) {
      continue;
    }

    const updatedAt = new Date(timeValue);
    if (isNaN(updatedAt.getTime()) || updatedAt <= cutoff) {
      Logger.log('Bỏ qua backup ' + orderCode + ' vì chưa đủ 10 ngày hoặc time_update không hợp lệ');
      continue;
    }

    const sourceFolders = dataCodeRoot.getFoldersByName(orderCode);
    if (!sourceFolders.hasNext()) {
      Logger.log('Không tìm thấy folder trong DATA_CODE: ' + orderCode);
      continue;
    }

    const sourceFolder = sourceFolders.next();
    Logger.log('Backup folder: ' + orderCode + ' -> DATA_COMPLETE');
    const backupFolder = ensureFolderByName_(backupRoot, orderCode);
    moveAllFilesBetweenFolders_(sourceFolder, backupFolder);
    sourceFolder.setTrashed(true);
    movedOrders++;
    Logger.log('Đã backup xong: ' + orderCode);
  }

  return {
    success: true,
    // message: 'Đã backup các đơn status=1 sang DATA_COMPLETE.',
    movedOrders: movedOrders
  };
}


function buildOrderMapFromSource_(sourceRoot, dataCodeRoot, sortedDocs, copyStats, targetSet) {
  const orderMap = {};
  const documentRoots = sourceRoot.getFolders();
  Logger.log('Bắt đầu quét DATA_GOC để đồng bộ file');

  while (documentRoots.hasNext()) {
    const documentRoot = documentRoots.next();
    const documentCode = detectDocumentCode_(documentRoot.getName(), sortedDocs);

    if (!documentCode) {
      Logger.log('Bỏ qua folder không xác định documentCode: ' + documentRoot.getName());
      continue;
    }

    Logger.log('Đang quét folder chứng từ: ' + documentRoot.getName() + ' | code=' + documentCode);

    const files = documentRoot.getFiles();
    while (files.hasNext()) {
      const sourceFile = files.next();
      copyStats.totalSourceFiles++;

      const fileName = sourceFile.getName();
      const orderCode = extractOrderCodeByDocument_(fileName, documentCode);

      if (!orderCode) {
        copyStats.invalidFiles++;
        Logger.log('File không tách được orderCode: ' + fileName);
        continue;
      }

      if (targetSet && Object.keys(targetSet).length > 0 && !targetSet[String(orderCode).trim().toUpperCase()]) {
        continue;
      }

      const orderFolder = ensureFolderByName_(dataCodeRoot, orderCode);
      const syncResult = syncFileToFolder_(sourceFile, orderFolder);
      Logger.log('Sync file: ' + fileName + ' -> ' + orderCode + ' | ' + syncResult);
      if (syncResult === 'copied') {
        copyStats.copiedFiles++;
      } else if (syncResult === 'updated') {
        copyStats.updatedFiles++;
      }

      if (!orderMap[orderCode]) {
        orderMap[orderCode] = {
          foundDocs: [],
          latestUpdate: sourceFile.getLastUpdated()
        };
      }

      if (orderMap[orderCode].foundDocs.indexOf(documentCode) === -1) {
        orderMap[orderCode].foundDocs.push(documentCode);
      }

      if (sourceFile.getLastUpdated() > orderMap[orderCode].latestUpdate) {
        orderMap[orderCode].latestUpdate = sourceFile.getLastUpdated();
      }
    }
  }

  return orderMap;
}


function writeStatusSheet_(sheet, sheetData, replaceOnly) {

  Logger.log(
    'Ghi STATUS SHEET | rows=' +
    sheetData.length +
    ' | replaceOnly=' +
    replaceOnly
  );

  const headers = [
    'foldername',
    'folder url',
    'requist_docs',
    'total_docs',
    'mis_docs',
    'status',
    'time_update'
  ];


  /************************************************************
   * UPDATE ALL
   *
   * replaceOnly = false
   *
   * Ghi lại toàn bộ Total
   ************************************************************/

  if (!replaceOnly) {

    sheet.clearContents();

    sheet.getRange(1, 1, 1, headers.length)
      .setValues([headers]);

    if (sheetData.length > 0) {

      sheet.getRange(
        2,
        1,
        sheetData.length,
        headers.length
      ).setValues(sheetData);

      sheet.getRange(
        2,
        7,
        sheetData.length,
        1
      ).setNumberFormat('dd/MM/yyyy HH:mm:ss');
    }

    return;
  }


  /************************************************************
   * UPDATE ID
   *
   * replaceOnly = true
   *
   * Chỉ update order thay đổi
   * Không xóa order cũ
   ************************************************************/

  const lastRow = sheet.getLastRow();


  // Sheet chưa có dữ liệu
  if (lastRow === 0) {

    sheet.getRange(1, 1, 1, headers.length)
      .setValues([headers]);

    if (sheetData.length > 0) {

      sheet.getRange(
        2,
        1,
        sheetData.length,
        headers.length
      ).setValues(sheetData);

      sheet.getRange(
        2,
        7,
        sheetData.length,
        1
      ).setNumberFormat('dd/MM/yyyy HH:mm:ss');
    }

    return;
  }


  /************************************************************
   * ĐỌC TOTAL HIỆN TẠI
   ************************************************************/

  const currentData = sheet
    .getRange(
      1,
      1,
      lastRow,
      headers.length
    )
    .getValues();


  /************************************************************
   * TẠO MAP ORDER CODE
   *
   * ORDER_CODE -> INDEX DÒNG
   ************************************************************/

  const rowMap = {};

  for (let i = 1; i < currentData.length; i++) {

    const orderCode = String(
      currentData[i][0] || ''
    )
      .trim()
      .toUpperCase();

    if (orderCode) {
      rowMap[orderCode] = i;
    }
  }


  /************************************************************
   * MERGE DATA MỚI
   ************************************************************/

  for (let i = 0; i < sheetData.length; i++) {

    const newRow = sheetData[i];

    const orderCode = String(
      newRow[0] || ''
    )
      .trim()
      .toUpperCase();

    if (!orderCode) {
      continue;
    }


    // Order đã tồn tại
    if (rowMap.hasOwnProperty(orderCode)) {

      const rowIndex = rowMap[orderCode];

      currentData[rowIndex] = newRow;

      Logger.log(
        'UPDATE Total: ' +
        orderCode +
        ' | row=' +
        (rowIndex + 1)
      );

    }

    // Order mới
    else {

      currentData.push(newRow);

      Logger.log(
        'INSERT Total: ' +
        orderCode
      );
    }
  }


  /************************************************************
   * GHI LẠI TOTAL SAU KHI MERGE
   *
   * KHÔNG clearContents()
   ************************************************************/

  sheet
    .getRange(
      1,
      1,
      currentData.length,
      headers.length
    )
    .setValues(currentData);


  if (currentData.length > 1) {

    sheet
      .getRange(
        2,
        7,
        currentData.length - 1,
        1
      )
      .setNumberFormat('dd/MM/yyyy HH:mm:ss');
  }


  Logger.log(
    'Đã merge STATUS SHEET | tổng order=' +
    (currentData.length - 1)
  );
}


function buildStatusRows_(orderMap, dataCodeRoot) {
  const sheetData = [];
  const orderCodes = Object.keys(orderMap).sort();
  Logger.log('Bắt đầu buildStatusRows_, orderCodes=' + orderCodes.length);

  for (let i = 0; i < orderCodes.length; i++) {
    const orderCode = orderCodes[i];
    const orderData = orderMap[orderCode];
    const missingDocs = REQUIRED_DOCS.filter(function (doc) {
      return orderData.foundDocs.indexOf(doc) === -1;
    });
    const status = missingDocs.length === 0 ? 1 : 0;
    Logger.log('Order ' + orderCode + ' | docs=' + orderData.foundDocs.length + '/' + REQUIRED_DOCS.length + ' | missing=' + missingDocs.join(', ') + ' | status=' + status);

    sheetData.push([
      orderCode,
      getFolderUrlByName_(dataCodeRoot, orderCode),
      REQUIRED_DOCS.length,
      orderData.foundDocs.length,
      missingDocs.join(', '),
      status,
      orderData.latestUpdate
    ]);
  }

  return sheetData;
}


function syncNotificationSheet_(orderMap, sheetData) {

  Logger.log('syncNotificationSheet_ sheetData=' + sheetData.length);

  const notiSheet = SpreadsheetApp
    .openById(STATUS_SHEET_NOTI)
    .getSheets()[0];

  const currentNoti = notiSheet
    .getDataRange()
    .getValues();

  Logger.log('Bắt đầu syncNotificationSheet_()');

  Logger.log(
    'orderMap rows=' +
    Object.keys(orderMap).length +
    ', current noti rows=' +
    currentNoti.length
  );


  /************************************************************
   * HEADER
   ************************************************************/

  const notiHeaders = currentNoti.length > 0
    ? currentNoti[0]
    : [
        'id',
        'order_code',
        'type',
        'missing_docs',
        'message',
        'updated_by',
        'status',
        'created_at'
      ];


  const notiIndex = buildHeaderIndex_(notiHeaders);

  const statusIndexMap =
    buildSheetStatusIndexMap_(sheetData);

  const orderCodes =
    Object.keys(statusIndexMap).sort();

  const existingRowsByOrder =
    buildExistingNotificationMap_(
      currentNoti,
      notiIndex
    );


  /************************************************************
   * NOTIFICATION MỚI / THAY ĐỔI
   ************************************************************/

  const mergedRowsByOrder = {};


  for (let i = 0; i < orderCodes.length; i++) {

    const orderCode = orderCodes[i];

    const key = String(orderCode)
      .trim()
      .toUpperCase();


    /************************************************************
     * BUILD NOTIFICATION THEO DATA HIỆN TẠI
     ************************************************************/

    const newRow =
      createNotificationRowFromOrderMap_(
        orderCode,
        orderMap[orderCode],
        statusIndexMap[orderCode],
        notiIndex
      );


    // Không có notification mới cho order này
    if (!newRow) {

      Logger.log(
        'Không có notification mới cho order: ' +
        orderCode
      );

      continue;
    }


    /************************************************************
     * LẤY NOTIFICATION CŨ
     ************************************************************/

    const oldRow =
      existingRowsByOrder[key];


    /************************************************************
     * CASE 1: CHƯA TỪNG CÓ NOTIFICATION
     ************************************************************/

    if (!oldRow) {

      if (notiIndex.created_at !== -1) {

        newRow[notiIndex.created_at] =
          new Date();

      }


      // Notification mới luôn là chưa đọc
      if (notiIndex.status !== -1) {

        newRow[notiIndex.status] = 0;

      }


      mergedRowsByOrder[key] = newRow;


      Logger.log(
        'NOTI MỚI: ' +
        orderCode +
        ' | created_at=' +
        newRow[notiIndex.created_at]
      );


      continue;
    }


    /************************************************************
     * CASE 2: ĐÃ CÓ NOTIFICATION
     *
     * Kiểm tra nội dung có thực sự thay đổi không
     ************************************************************/

    const isChanged =
      isNotificationChanged_(
        oldRow,
        newRow,
        notiIndex
      );


    /************************************************************
     * KHÔNG THAY ĐỔI
     *
     * Giữ nguyên toàn bộ row cũ:
     *
     * - created_at cũ
     * - status đã đọc/chưa đọc
     * - các dữ liệu khác
     ************************************************************/

    if (!isChanged) {

      mergedRowsByOrder[key] = oldRow;


      Logger.log(
        'NOTI KHÔNG ĐỔI: ' +
        orderCode +
        ' | giữ nguyên created_at=' +
        (
          notiIndex.created_at !== -1
            ? oldRow[notiIndex.created_at]
            : ''
        )
      );


      continue;
    }


    /************************************************************
     * CASE 3: NOTIFICATION THAY ĐỔI
     *
     * Ví dụ:
     *
     * thiếu INV
     *
     * =>
     *
     * thiếu INV, DO
     *
     * Hoặc chuyển stage.
     ************************************************************/


    // Cập nhật thời gian hiện tại
    if (notiIndex.created_at !== -1) {

      newRow[notiIndex.created_at] =
        new Date();

    }


    // Có notification mới => đánh dấu chưa đọc
    if (notiIndex.status !== -1) {

      newRow[notiIndex.status] = 0;

    }


    mergedRowsByOrder[key] = newRow;


    Logger.log(
      'NOTI THAY ĐỔI: ' +
      orderCode +
      ' | reset status=0' +
      ' | created_at=' +
      (
        notiIndex.created_at !== -1
          ? newRow[notiIndex.created_at]
          : ''
      )
    );

  }


  /************************************************************
   * MERGE NOTIFICATION CŨ + MỚI
   ************************************************************/

  const finalRows = [
    notiHeaders
  ];

  const finalMap = {};


  /************************************************************
   * GIỮ TOÀN BỘ NOTIFICATION CŨ
   ************************************************************/

  Object.keys(
    existingRowsByOrder
  ).forEach(function (orderCode) {

    finalMap[orderCode] =
      existingRowsByOrder[orderCode];

  });


  /************************************************************
   * GHI ĐÈ NHỮNG ORDER CÓ THAY ĐỔI / MỚI
   ************************************************************/

  Object.keys(
    mergedRowsByOrder
  ).forEach(function (orderCode) {

    finalMap[orderCode] =
      mergedRowsByOrder[orderCode];

  });


  /************************************************************
   * BUILD ROW CUỐI
   ************************************************************/

  Object.keys(finalMap)
    .sort()
    .forEach(function (orderCode) {

      finalRows.push(
        finalMap[orderCode]
      );

    });


  /************************************************************
   * GHI SHEET
   ************************************************************/

  Logger.log(
    'Ghi notification cuối cùng, tổng dòng gồm header: ' +
    finalRows.length
  );


  notiSheet.clearContents();


  notiSheet
    .getRange(
      1,
      1,
      finalRows.length,
      finalRows[0].length
    )
    .setValues(finalRows);


  /************************************************************
   * FORMAT CREATED_AT
   ************************************************************/

  if (
    notiIndex.created_at !== -1 &&
    finalRows.length > 1
  ) {

    notiSheet
      .getRange(
        2,
        notiIndex.created_at + 1,
        finalRows.length - 1,
        1
      )
      .setNumberFormat(
        'dd/MM/yyyy HH:mm:ss'
      );

  }


  Logger.log(
    'Đã sync xong notification'
  );

}


// function createNotificationRowFromOrderMap_(orderCode, orderData, sheetRow, notiIndex) {
//   const stageResult = buildNotificationFromOrder_(orderCode, orderData.foundDocs, sheetRow);

//   if (!stageResult) {
//     Logger.log('Bỏ qua notification vì không xác định được stage cho order: ' + orderCode);
//     return null;
//   }

//   const row = new Array(notiHeadersLength_(notiIndex)).fill('');
//   const updatedAt = orderData.latestUpdate || new Date();

//   if (notiIndex.id !== -1) {
//     row[notiIndex.id] = stageResult.id;
//   }
//   if (notiIndex.order_code !== -1) {
//     row[notiIndex.order_code] = orderCode;
//   }
//   if (notiIndex.type !== -1) {
//     row[notiIndex.type] = stageResult.type;
//   }
//   if (notiIndex.missing_docs !== -1) {
//     row[notiIndex.missing_docs] = stageResult.missingDocs;
//   }
//   if (notiIndex.message !== -1) {
//     row[notiIndex.message] = stageResult.message;
//   }
//   if (notiIndex.updated_by !== -1) {
//     row[notiIndex.updated_by] = stageResult.updatedBy;
//   }
//   if (notiIndex.status !== -1) {
//     row[notiIndex.status] = stageResult.status;
//   }
//   if (notiIndex.created_at !== -1) {
//     row[notiIndex.created_at] = updatedAt;
//   }

//   Logger.log('Notification mới | order=' + orderCode + ' | type=' + stageResult.type + ' | message=' + stageResult.message);
//   return row;
// }
function createNotificationRowFromOrderMap_(
  orderCode,
  orderData,
  sheetRow,
  notiIndex
) {

  const stageResult =
    buildNotificationFromOrder_(
      orderCode,
      orderData.foundDocs,
      sheetRow
    );


  /************************************************************
   * KHÔNG XÁC ĐỊNH ĐƯỢC NOTIFICATION
   ************************************************************/

  if (!stageResult) {

    Logger.log(
      'Bỏ qua notification vì không xác định được stage cho order: ' +
      orderCode
    );

    return null;

  }


  /************************************************************
   * TẠO ROW
   ************************************************************/

  const row = new Array(
    notiHeadersLength_(notiIndex)
  ).fill('');


  /************************************************************
   * ID
   ************************************************************/

  if (notiIndex.id !== -1) {

    row[notiIndex.id] =
      stageResult.id;

  }


  /************************************************************
   * ORDER CODE
   ************************************************************/

  if (notiIndex.order_code !== -1) {

    row[notiIndex.order_code] =
      orderCode;

  }


  /************************************************************
   * TYPE
   ************************************************************/

  if (notiIndex.type !== -1) {

    row[notiIndex.type] =
      stageResult.type;

  }


  /************************************************************
   * MISSING DOCS
   ************************************************************/

  if (notiIndex.missing_docs !== -1) {

    row[notiIndex.missing_docs] =
      stageResult.missingDocs;

  }


  /************************************************************
   * MESSAGE
   ************************************************************/

  if (notiIndex.message !== -1) {

    row[notiIndex.message] =
      stageResult.message || '';

  }


  /************************************************************
   * UPDATED BY
   ************************************************************/

  if (notiIndex.updated_by !== -1) {

    row[notiIndex.updated_by] =
      stageResult.updatedBy;

  }


  /************************************************************
   * STATUS
   *
   * Notification mới mặc định chưa đọc
   ************************************************************/

  if (notiIndex.status !== -1) {

    row[notiIndex.status] = 0;

  }


  /************************************************************
   * KHÔNG SET created_at Ở ĐÂY
   *
   * syncNotificationSheet_()
   * sẽ quyết định:
   *
   * - notification mới       => new Date()
   * - notification thay đổi  => new Date()
   * - notification không đổi => giữ ngày cũ
   ************************************************************/


  Logger.log(
    'Build notification' +
    ' | order=' +
    orderCode +
    ' | type=' +
    stageResult.type +
    ' | missing=' +
    stageResult.missingDocs
  );


  return row;

}

function isNotificationChanged_(
  oldRow,
  newRow,
  notiIndex
) {

  /************************************************************
   * CHỈ SO SÁNH NỘI DUNG NOTIFICATION
   *
   * TUYỆT ĐỐI KHÔNG SO SÁNH:
   *
   * status
   * created_at
   *
   * Vì:
   *
   * status = trạng thái đọc/chưa đọc
   * created_at = thời điểm notification thay đổi
   ************************************************************/

  const fields = [
    'id',
    'type',
    'missing_docs',
    'message',
    'updated_by'
  ];


  for (let i = 0; i < fields.length; i++) {

    const field = fields[i];

    const index =
      notiIndex[field];


    /************************************************************
     * HEADER KHÔNG TỒN TẠI
     ************************************************************/

    if (
      index === undefined ||
      index === -1
    ) {

      continue;

    }


    /************************************************************
     * VALUE CŨ
     ************************************************************/

    const oldValue =
      String(
        oldRow[index] ?? ''
      )
        .trim();


    /************************************************************
     * VALUE MỚI
     ************************************************************/

    const newValue =
      String(
        newRow[index] ?? ''
      )
        .trim();


    /************************************************************
     * CÓ THAY ĐỔI
     ************************************************************/

    if (oldValue !== newValue) {

      Logger.log(
        'Notification thay đổi field=' +
        field +
        ' | old=[' +
        oldValue +
        '] | new=[' +
        newValue +
        ']'
      );

      return true;

    }

  }


  /************************************************************
   * KHÔNG CÓ FIELD NÀO THAY ĐỔI
   ************************************************************/

  return false;

}


function notiHeadersLength_(notiIndex) {
  var maxIndex = -1;
  Object.keys(notiIndex).forEach(function (key) {
    if (notiIndex[key] > maxIndex) {
      maxIndex = notiIndex[key];
    }
  });
  return maxIndex + 1;
}


function buildSheetStatusIndexMap_(sheetData) {
  const map = {};
  for (let i = 0; i < sheetData.length; i++) {
    const row = sheetData[i];
    const orderCode = String(row[0] || '').trim().toUpperCase();
    if (orderCode) {
      map[orderCode] = row;
    }
  }
  return map;
}


function buildExistingNotificationMap_(notiData, notiIndex) {
  const map = {};

  for (let i = 1; i < notiData.length; i++) {
    const row = notiData[i];
    const orderCode = String(row[notiIndex.order_code] || '').trim().toUpperCase();

    if (!orderCode) {
      continue;
    }

    if (!map[orderCode]) {
      map[orderCode] = row;
      continue;
    }

    const currentTime = getNotificationTimeValue_(map[orderCode], notiIndex);
    const rowTime = getNotificationTimeValue_(row, notiIndex);

    if (rowTime >= currentTime) {
      map[orderCode] = row;
    }
  }

  return map;
}


function getNotificationTimeValue_(row, notiIndex) {
  const value = row[notiIndex.created_at];
  const time = new Date(value).getTime();
  return isNaN(time) ? 0 : time;
}


function hasLaterStageDoc_(foundSet, startIndex) {
  for (let s = startIndex; s < STAGES.length; s++) {
    const docs = STAGES[s].docs || [];
    for (let d = 0; d < docs.length; d++) {
      if (foundSet[String(docs[d]).trim().toUpperCase()]) {
        return true;
      }
    }
  }
  return false;
}


function buildNotificationFromOrder_(orderCode, foundDocs, sheetRow) {
  const sheetStatus = Number(sheetRow[5]);
  if (sheetStatus === 1) {
    return {
      id: 'GIAO HANG THANH CONG',
      type: 'HOAN_THANH',
      status: 0,
      updatedBy: getOwnerFromTraCong_(orderCode),
      missingDocs: '',
      // message: 'Đơn hàng ' + orderCode + ' đã giao hàng thành công'
    };
  }

  const foundSet = {};
  for (let i = 0; i < foundDocs.length; i++) {
    foundSet[String(foundDocs[i]).trim().toUpperCase()] = true;
  }

  for (let i = 0; i < STAGES.length - 1; i++) {
    const stage = STAGES[i];
    const missingDocs = getMissingDocsForStage_(foundSet, stage.docs || []);

    if (missingDocs.length === 0) {
      continue;
    }

    if (hasLaterStageDoc_(foundSet, i + 1)) {
      return buildMissingStageNotification_(orderCode, stage, missingDocs);
    }
  }

  const finalStage = STAGES[STAGES.length - 1];
  const finalMissingDocs = getMissingDocsForStage_(foundSet, finalStage.docs || []);

  if (finalMissingDocs.length > 0 && arePreviousStagesComplete_(foundSet, STAGES.length - 1)) {
    return buildMissingStageNotification_(orderCode, finalStage, finalMissingDocs);
  }

  return null;
}


function getMissingDocsForStage_(foundSet, stageDocs) {
  const missing = [];
  for (let i = 0; i < stageDocs.length; i++) {
    const doc = String(stageDocs[i]).trim().toUpperCase();
    if (!foundSet[doc]) {
      missing.push(doc);
    }
  }
  return missing;
}


function arePreviousStagesComplete_(foundSet, uptoIndex) {
  for (let i = 0; i < uptoIndex; i++) {
    const docs = STAGES[i].docs || [];
    for (let d = 0; d < docs.length; d++) {
      const doc = String(docs[d]).trim().toUpperCase();
      if (!foundSet[doc]) {
        return false;
      }
    }
  }
  return true;
}


function buildMissingStageNotification_(orderCode, stage, missingDocs) {
  const shortLabel = stage.label || stage.key || 'GIAI_DOAN';
  const docsText = missingDocs.join(', ');

  return {
    id: 'BO SUNG CHUNG TU',
    type: 'THIEU_CHUNG_TU',
    status: 0,
    updatedBy: '',
    missingDocs: docsText,
    // message: 'Đơn ' + orderCode + ' thiếu ' + docsText + ' để chuyển sang giai đoạn kế tiếp: ' + shortLabel
  };
}


function getOwnerFromTraCong_(orderCode) {
  try {
    const sourceRoot = DriveApp.getFolderById(SOURCE_ROOT_ID);
    const folders = sourceRoot.getFolders();
    const targetFolderName = '20. TRA_CONG Trả công rỗng cho cảng'.toUpperCase();

    while (folders.hasNext()) {
      const folder = folders.next();
      if (folder.getName().trim().toUpperCase() !== targetFolderName) {
        continue;
      }

      const files = folder.getFiles();
      const prefix = orderCode.toUpperCase() + '_TRA_CONG';

      while (files.hasNext()) {
        const file = files.next();
        if (!file.getName().toUpperCase().startsWith(prefix)) {
          continue;
        }

        const owner = file.getOwner();
        if (owner) {
          return owner.getName() + (owner.getEmail() ? ' (' + owner.getEmail() + ')' : '');
        }
      }
    }
  } catch (error) {
    Logger.log('Lỗi lấy owner TRA_CONG: ' + error.message);
  }

  return 'Không xác định';
}


function getSourceDocumentFolderMap_(sourceRoot) {
  const map = {};
  const folders = sourceRoot.getFolders();
  while (folders.hasNext()) {
    const folder = folders.next();
    map[folder.getId()] = folder.getName();
  }
  return map;
}


function isFileInSourceFolder_(parents, folderMap) {
  for (let i = 0; i < parents.length; i++) {
    if (folderMap[parents[i]]) {
      return true;
    }
  }
  return false;
}


function isCreateChange_(file, change) {
  if (file.trashed === true) {
    return false;
  }

  if (!file.createdTime || !change.time) {
    return false;
  }

  const createdTime = new Date(file.createdTime).getTime();
  const changeTime = new Date(change.time).getTime();
  return Math.abs(changeTime - createdTime) <= 5 * 60 * 1000;
}


function extractOrderCodeFromFileName_(fileName) {
  const upperName = String(fileName || '').toUpperCase();
  const underscoreIndex = upperName.indexOf('_');
  if (underscoreIndex <= 0) {
    return '';
  }
  return String(fileName).substring(0, underscoreIndex).trim();
}


function detectDocumentCode_(folderName, sortedDocs) {
  const rootName = String(folderName || '').trim().toUpperCase();
  for (let i = 0; i < sortedDocs.length; i++) {
    const code = String(sortedDocs[i]).trim().toUpperCase();
    if (rootName.indexOf(code) !== -1) {
      return code;
    }
  }
  return '';
}


function extractOrderCodeByDocument_(fileName, documentCode) {
  const fileNameUpper = String(fileName || '').toUpperCase();
  const keyIndex = fileNameUpper.indexOf('_' + documentCode);
  if (keyIndex === -1) {
    return '';
  }
  return String(fileName).substring(0, keyIndex).trim();
}


function ensureFolderByName_(rootFolder, folderName) {
  const folders = rootFolder.getFoldersByName(folderName);
  if (folders.hasNext()) {
    return folders.next();
  }
  return rootFolder.createFolder(folderName);
}


function syncFileToFolder_(sourceFile, targetFolder) {
  const fileName = sourceFile.getName();
  const existingFiles = targetFolder.getFilesByName(fileName);
  const sourceUpdated = sourceFile.getLastUpdated().getTime();

  if (existingFiles.hasNext()) {
    const oldFile = existingFiles.next();
    const oldUpdated = oldFile.getLastUpdated().getTime();
    if (oldUpdated >= sourceUpdated) {
      return 'skipped';
    }
    oldFile.setTrashed(true);
    targetFolder.createFile(sourceFile.getBlob()).setName(fileName);
    return 'updated';
  }

  targetFolder.createFile(sourceFile.getBlob()).setName(fileName);
  return 'copied';
}


function moveAllFilesBetweenFolders_(sourceFolder, targetFolder) {
  const files = sourceFolder.getFiles();
  while (files.hasNext()) {
    const file = files.next();
    targetFolder.createFile(file.getBlob()).setName(file.getName());
    file.setTrashed(true);
  }

  const subFolders = sourceFolder.getFolders();
  while (subFolders.hasNext()) {
    const subFolder = subFolders.next();
    const copiedSub = ensureFolderByName_(targetFolder, subFolder.getName());
    moveAllFilesBetweenFolders_(subFolder, copiedSub);
    subFolder.setTrashed(true);
  }
}


function buildHeaderIndex_(headers) {
  const index = {};
  headers.forEach(function (header, i) {
    index[String(header).trim().toLowerCase()] = i;
  });
  return index;
}


function normalizeHeaders_(headers) {
  return headers.map(function (header) {
    return String(header).trim().toLowerCase();
  });
}


function getFolderUrlByName_(rootFolder, folderName) {
  const folders = rootFolder.getFoldersByName(folderName);
  if (folders.hasNext()) {
    return folders.next().getUrl();
  }
  return '';
}


/************************************************************
 * UPDATE STATUS 0 -> 1
 ************************************************************/
function updateStatusNotification() {

  try {

    const ss = SpreadsheetApp.openById(STATUS_SHEET_NOTI);
    const sheet = ss.getSheets()[0];

    const data = sheet.getDataRange().getValues();

    if (data.length <= 1) {
      return {
        success: true,
        updatedRows: 0
      };
    }

    const headers = data[0];

    const statusIndex = headers.findIndex(h =>
      String(h).trim().toLowerCase() === "status"
    );

    if (statusIndex === -1) {
      throw new Error("Không tìm thấy cột Status");
    }

    let updated = 0;

    for (let i = 1; i < data.length; i++) {

      if (String(data[i][statusIndex]) === "0") {
        data[i][statusIndex] = 1;
        updated++;
      }

    }

    sheet.getRange(1, 1, data.length, data[0].length).setValues(data);

    return {
      success: true,
      updatedRows: updated
    };

  } catch (error) {

    return {
      success: false,
      message: error.message
    };

  }

}
