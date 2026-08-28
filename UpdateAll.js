/**
 * Cập nhật lại toàn bộ dữ liệu đang sử dụng.
 * Không di chuyển file và không xóa dữ liệu lưu trữ.
 *
 * Luồng:
 * 1. Quét lại SOURCE_ROOT_ID.
 * 2. Ghi lại STATUS_SHEET_FOLDER.
 * 3. Cập nhật STATUS_SHEET_NOTI.
 * 4. Kiểm tra tab XNK trong STATUS_SHEET_SUMMARY.
 */
function updateAll() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    const statusResult = checkDocumentsAndSaveStatus();
    const summarySpreadsheet = SpreadsheetApp.openById(STATUS_SHEET_SUMMARY);
    const summarySheet = summarySpreadsheet.getSheetByName('XNK');

    if (!summarySheet) {
      throw new Error('Không tìm thấy tab XNK trong STATUS_SHEET_SUMMARY');
    }

    const summaryValues = summarySheet.getDataRange().getValues();
    const notificationResult = updateNotifications();

    return {
      success: true,
      status: statusResult,
      notification: notificationResult,
      summary: {
        spreadsheetId: STATUS_SHEET_SUMMARY,
        sheetName: 'XNK',
        totalRows: Math.max(summaryValues.length - 1, 0),
        totalColumns: summaryValues.length ? summaryValues[0].length : 0
      },
      updatedAt: new Date()
    };
  } finally {
    lock.releaseLock();
  }
}
