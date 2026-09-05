/**
 * Cập nhật STATUS_SHEET_NOTI từ STATUS_SHEET_FOLDER.
 * Giữ logic thông báo chứng từ thiếu theo từng giai đoạn.
 */
function updateNotifications(forceOrderCode) {
  const forcedCode = String(forceOrderCode || '').trim().toUpperCase();
  const statusSheet = SpreadsheetApp.openById(STATUS_SHEET_FOLDER).getSheets()[0];
  const notificationSheet = SpreadsheetApp.openById(STATUS_SHEET_NOTI).getSheets()[0];
  const statusValues = statusSheet.getDataRange().getValues();
  const notificationHeaders = ['name', 'order_code', 'type', 'mss_docs', 'status', 'update_by', 'date'];

  if (!statusValues.length) {
    notificationSheet.clearContents();
    notificationSheet.getRange(1, 1, 1, notificationHeaders.length).setValues([notificationHeaders]);
    return { success: true, totalNotifications: 0 };
  }

  const statusHeaders = statusValues[0].map(function(header) {
    return String(header).trim().toLowerCase();
  });
  const orderIndex = statusHeaders.indexOf('order_code') !== -1
    ? statusHeaders.indexOf('order_code')
    : statusHeaders.indexOf('foldername');
  const statusIndex = statusHeaders.indexOf('status');

  if (orderIndex === -1 || statusIndex === -1) {
    throw new Error('STATUS_SHEET_FOLDER phải có cột Order_code và status');
  }

  const oldValues = notificationSheet.getDataRange().getValues();
  const oldHeaders = oldValues.length
    ? oldValues[0].map(function(header) { return String(header).trim().toLowerCase(); })
    : [];
  const oldOrderIndex = oldHeaders.indexOf('order_code');
  const oldNameIndex = oldHeaders.indexOf('name');
  const oldTypeIndex = oldHeaders.indexOf('type');
  const oldMissingIndex = oldHeaders.indexOf('mss_docs');
  const oldStatusIndex = oldHeaders.indexOf('status');
  const oldUpdateByIndex = oldHeaders.indexOf('update_by');
  const oldDateIndex = oldHeaders.indexOf('date');
  const oldByOrder = {};

  if (oldOrderIndex !== -1) {
    for (let i = 1; i < oldValues.length; i++) {
      const oldCode = String(oldValues[i][oldOrderIndex] || '').trim().toUpperCase();
      if (oldCode) oldByOrder[oldCode] = oldValues[i];
    }
  }

  const output = [notificationHeaders];
  let notificationCount = 0;

  for (let i = 1; i < statusValues.length; i++) {
    const row = statusValues[i];
    const orderCode = String(row[orderIndex] || '').trim().toUpperCase();
    if (!orderCode) continue;

    const found = {};
    REQUIRED_DOCS.forEach(function(documentCode) {
      const documentIndex = statusHeaders.indexOf(String(documentCode).toLowerCase());
      if (documentIndex !== -1 && String(row[documentIndex] || '').trim()) {
        found[String(documentCode).toUpperCase()] = true;
      }
    });

    let name = '';
    let type = '';
    let missingDocs = '';
    let updateBy = '';

    if (Number(row[statusIndex]) === 1) {
      name = 'GIAO HANG THANH CONG';
      type = 'HOAN_THANH';
    } else {
      for (let stageIndex = 0; stageIndex < STAGES.length; stageIndex++) {
        const stage = STAGES[stageIndex];
        const missing = (stage.docs || []).filter(function(documentCode) {
          return !found[String(documentCode).toUpperCase()];
        });
        const laterDocumentExists = STAGES.slice(stageIndex + 1).some(function(laterStage) {
          return (laterStage.docs || []).some(function(documentCode) {
            return !!found[String(documentCode).toUpperCase()];
          });
        });

        if (missing.length && laterDocumentExists) {
          name = 'DON VUOT LO TRINH - GIAI DOAN ' + stage.stage;
          type = 'VUOT_LO_TRINH';
          missingDocs = missing.join(', ');
          updateBy = stage.label || ('GIAI_DOAN_' + stage.stage);
          break;
        }
      }
    }

    if (!name) continue;
    notificationCount++;

    const oldRow = oldByOrder[orderCode];
    const oldContent = oldRow
      ? [
          oldNameIndex === -1 ? '' : oldRow[oldNameIndex],
          oldTypeIndex === -1 ? '' : oldRow[oldTypeIndex],
          oldMissingIndex === -1 ? '' : oldRow[oldMissingIndex],
          oldUpdateByIndex === -1 ? '' : oldRow[oldUpdateByIndex]
        ].join('|')
      : '';
    const newContent = [name, type, missingDocs, updateBy].join('|');
    const changed = !oldRow || oldContent !== newContent || forcedCode === orderCode;

    output.push([
      name,
      orderCode,
      type,
      missingDocs,
      changed || oldStatusIndex === -1 ? 0 : Number(oldRow[oldStatusIndex] || 0),
      updateBy,
      changed || oldDateIndex === -1 ? new Date() : oldRow[oldDateIndex]
    ]);
  }

  notificationSheet.clearContents();
  notificationSheet.getRange(1, 1, output.length, notificationHeaders.length).setValues(output);
  if (output.length > 1) {
    notificationSheet.getRange(2, 7, output.length - 1, 1).setNumberFormat('dd/MM/yyyy HH:mm:ss');
  }

  return {
    success: true,
    totalNotifications: notificationCount,
    updatedAt: new Date()
  };
}


/** Đánh dấu toàn bộ notification hiện có là đã xem. */
function markNotificationRead() {
  const sheet = SpreadsheetApp
    .openById(STATUS_SHEET_NOTI)
    .getSheets()[0];
  const values = sheet.getDataRange().getValues();

  if (values.length <= 1) {
    return {
      success: true,
      updated: false,
      updatedRows: 0,
      message: 'Chưa có notification'
    };
  }

  const headers = values[0].map(function(header) {
    return String(header).trim().toLowerCase();
  });
  const statusIndex = headers.indexOf('status');

  if (statusIndex === -1) {
    throw new Error('STATUS_SHEET_NOTI phải có cột status');
  }

  let updatedRows = 0;
  for (let i = 1; i < values.length; i++) {
    if (Number(values[i][statusIndex]) !== 1) {
      values[i][statusIndex] = 1;
      updatedRows++;
    }
  }

  sheet.getRange(1, 1, values.length, values[0].length).setValues(values);

  return {
    success: true,
    updated: true,
    updatedRows: updatedRows,
    status: 1
  };
}
