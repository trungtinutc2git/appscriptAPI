/**
 * Đồng bộ dữ liệu từ DATA_GOC/SOURCE_ROOT_ID sang:
 * 1. STATUS_SHEET_FOLDER (sheet total)
 * 2. STATUS_SHEET_NOTI (notification)
 *
 * Không xử lý STATUS_SHEET_SUMMARY.
 * Không di chuyển hoặc xóa file trong Drive.
 */
function updateDataGoc() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    const result = checkDocumentsAndSaveStatus();

    return {
      success: true,
      sourceRootId: SOURCE_ROOT_ID,
      statusSheetId: STATUS_SHEET_FOLDER,
      notificationSheetId: STATUS_SHEET_NOTI,
      status: result,
      message: 'Đã cập nhật DATA_GOC sang sheet total và notification',
      updatedAt: new Date()
    };
  } finally {
    lock.releaseLock();
  }
}
