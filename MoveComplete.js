function moveCompletedOrder(orderCode) {
  orderCode = String(orderCode || '').trim().toUpperCase();
  if (!orderCode) throw apiError('MISSING_ORDER_CODE', 'Thiếu orderCode');
  let root, archiveRoot;
  try { root = DriveApp.getFolderById(SOURCE_ROOT_ID); } catch (error) { throw apiError('DRIVE_FOLDER_NOT_FOUND', 'Không tìm thấy thư mục gốc chứng từ', { orderCode: orderCode }); }
  try { archiveRoot = DriveApp.getFolderById(DATA_COMPLETE); } catch (error) { throw apiError('ARCHIVE_FOLDER_NOT_FOUND', 'Không tìm thấy thư mục lưu trữ', { orderCode: orderCode }); }
  let archive = findExactChildFolder(archiveRoot, orderCode);
  if (!archive) archive = archiveRoot.createFolder(orderCode);
  let movedFiles = 0;
  try {
    Object.keys(DOCUMENT_FOLDER_MAP).forEach(function(code) {
      const source = findExactChildFolder(root, DOCUMENT_FOLDER_MAP[code]); if (!source) return;
      const files = source.getFiles();
      while (files.hasNext()) {
        const file = files.next();
        const prefix = orderCode + '_';
        if (file.getName().substring(0, prefix.length).toUpperCase() !== prefix) continue;
        if (!archive.getFilesByName(file.getName()).hasNext()) { file.moveTo(archive); movedFiles++; }
      }
    });
  } catch (error) { throw apiError('ARCHIVE_MOVE_FAILED', 'Không thể di chuyển chứng từ vào kho lưu trữ', { orderCode: orderCode, reason: error.message }); }
  return { success: true, orderCode: orderCode, archived: true, folderId: archive.getId(), folderUrl: archive.getUrl(), movedFiles: movedFiles };
}
