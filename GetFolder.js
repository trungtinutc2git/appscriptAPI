function getArchivedDocuments(orderCode) {
  orderCode = String(orderCode || '').trim().toUpperCase();
  if (!orderCode) throw apiError('MISSING_ORDER_CODE', 'Thiếu orderCode');
  let root;
  try { root = DriveApp.getFolderById(DATA_COMPLETE); } catch (error) { throw apiError('ARCHIVE_FOLDER_NOT_FOUND', 'Không tìm thấy thư mục lưu trữ', { orderCode: orderCode }); }
  const folder = findExactChildFolder(root, orderCode);
  if (!folder) return { success: true, archived: false, orderCode: orderCode, files: [] };
  const files = [], iterator = folder.getFiles();
  while (iterator.hasNext()) { const file = iterator.next(); files.push({ fileId: file.getId(), fileName: file.getName(), fileUrl: file.getUrl() }); }
  return { success: true, archived: true, orderCode: orderCode, folderId: folder.getId(), folderUrl: folder.getUrl(), files: files };
}
