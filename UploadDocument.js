/**
 * Upload một chứng từ PDF vào đúng folder chứng từ.
 * Tên file sau khi xử lý: ORDER_CODE_DOCUMENT_CODE.pdf
 *
 * Tham số:
 * - orderCode hoặc order_code
 * - documentCode hoặc document_code
 * - fileName hoặc file_name
 * - fileData hoặc file_data: Base64, có thể kèm tiền tố data:...
 */
function uploadDocument(e) {
  let params = e && e.parameter ? e.parameter : e || {};
  if ((!params.fileData && !params.file_data) && e && e.postData && e.postData.contents) {
    try {
      params = JSON.parse(e.postData.contents);
    } catch (error) {
      // Giữ params hiện tại nếu request không phải JSON.
    }
  }
  const orderCode = String(params.orderCode || params.order_code || '')
    .trim()
    .toUpperCase();
  const documentCode = String(params.documentCode || params.document_code || '')
    .trim()
    .toUpperCase();
  const originalName = String(params.fileName || params.file_name || '').trim();
  const fileData = String(params.fileData || params.file_data || '').trim();

  if (!orderCode || !documentCode || !originalName || !fileData) {
    throw new Error('Thiếu orderCode, documentCode, fileName hoặc fileData');
  }

  if (REQUIRED_DOCS.indexOf(documentCode) === -1) {
    throw new Error('Loại chứng từ không hợp lệ: ' + documentCode);
  }

  const extension = originalName.toLowerCase().match(/\.([a-z0-9]+)$/);
  if (!extension || extension[1] !== 'pdf') {
    throw new Error('Chỉ được upload file PDF');
  }

  const sourceRoot = DriveApp.getFolderById(SOURCE_ROOT_ID);
  const documentFolders = sourceRoot.getFolders();
  let targetFolder = null;

  while (documentFolders.hasNext()) {
    const folder = documentFolders.next();
    const folderName = folder.getName().trim().toUpperCase();
    if (folderName.indexOf(documentCode) !== -1) {
      targetFolder = folder;
      break;
    }
  }

  if (!targetFolder) {
    throw new Error('Không tìm thấy folder chứng từ: ' + documentCode);
  }

  const newName = orderCode + '_' + documentCode + '.pdf';
  const cleanBase64 = fileData.replace(/^data:.*?;base64,/, '');
  const blob = Utilities.newBlob(
    Utilities.base64Decode(cleanBase64),
    MimeType.PDF,
    newName
  );

  // Chỉ giữ một file hiện hành cho mỗi order và loại chứng từ.
  const oldFiles = targetFolder.getFilesByName(newName);
  let removedOldFiles = 0;
  while (oldFiles.hasNext()) {
    oldFiles.next().setTrashed(true);
    removedOldFiles++;
  }

  const file = targetFolder.createFile(blob);

  // Cập nhật lại status và notification sau khi upload thành công.
  const statusResult = checkDocumentsAndSaveStatus();

  return {
    success: true,
    orderCode: orderCode,
    documentCode: documentCode,
    fileId: file.getId(),
    fileName: file.getName(),
    fileUrl: file.getUrl(),
    targetFolderId: targetFolder.getId(),
    targetFolderUrl: targetFolder.getUrl(),
    removedOldFiles: removedOldFiles,
    statusResult: statusResult
  };
}
