/**
 * Upload một file chứng từ bất kỳ vào đúng folder chứng từ.
 * Tên file sau khi xử lý: ORDER_CODE_DOCUMENT_CODE.đuôi_gốc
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
  const documentCodeInput = String(params.documentCode || params.document_code || '')
    .trim()
    .toUpperCase();
  const documentCode = documentCodeInput
    .replace(/C\/O/g, 'CO')
    .replace(/^\s*\d+\s*[.)-]\s*/, '')
    .trim();
  const originalName = String(params.fileName || params.file_name || '').trim();
  const fileData = String(params.fileData || params.file_data || '').trim();

  if (!orderCode || !documentCode || !originalName || !fileData) {
    throw new Error('Thiếu orderCode, documentCode, fileName hoặc fileData');
  }

  if (REQUIRED_DOCS.indexOf(documentCode) === -1) {
    throw new Error('Loại chứng từ không hợp lệ: ' + documentCode);
  }

  const extensionMatch = originalName.match(/(\.[^./\\]+)$/);
  const extension = extensionMatch ? extensionMatch[1].toLowerCase() : '';

  const sourceRoot = DriveApp.getFolderById(SOURCE_ROOT_ID);
  const documentFolders = sourceRoot.getFolders();
  let targetFolder = null;
  let fallbackFolder = null;
  const fullFolderInput = documentCodeInput.replace(/C\/O/g, 'CO').trim();

  while (documentFolders.hasNext()) {
    const folder = documentFolders.next();
    const fullFolderName = folder.getName().trim().toUpperCase().replace(/C\/O/g, 'CO');

    // Nếu FE gửi đầy đủ tên folder, ví dụ "01. PI", ưu tiên so sánh nguyên tên.
    if (fullFolderName === fullFolderInput) {
      targetFolder = folder;
      break;
    }

    const folderName = fullFolderName
      .replace(/^\s*\d+\s*[.)-]\s*/, '')
      .trim();

    // Ưu tiên tên đầy đủ: "05. CO" chỉ khớp mã CO.
    if (folderName === documentCode) {
      targetFolder = folder;
      break;
    }

    // Cho phép các folder có mô tả sau mã, ví dụ "01. PI HỢP ĐỒNG MUA".
    if (!fallbackFolder && (
      folderName.indexOf(documentCode + ' ') === 0 ||
      folderName.indexOf(documentCode + '_') === 0
    )) {
      fallbackFolder = folder;
    }
  }

  if (!targetFolder) targetFolder = fallbackFolder;

  if (!targetFolder) {
    throw new Error('Không tìm thấy folder chứng từ: ' + documentCode);
  }

  const versionPrefix = orderCode + '_' + documentCode + '_';
  const versionPrefixUpper = versionPrefix.toUpperCase();
  let nextVersion = 1;
  const existingFiles = targetFolder.getFiles();

  while (existingFiles.hasNext()) {
    const existingFileName = existingFiles.next().getName();
    const existingFileNameUpper = existingFileName.toUpperCase();
    if (existingFileNameUpper.indexOf(versionPrefixUpper) !== 0) continue;

    const versionText = existingFileName.substring(versionPrefix.length)
      .replace(/\.[^./\\]+$/, '');
    const version = Number(versionText);
    if (!isNaN(version) && version >= nextVersion) nextVersion = version + 1;
  }

  const newName = versionPrefix + nextVersion + extension;
  const cleanBase64 = fileData.replace(/^data:.*?;base64,/, '');
  const blob = Utilities.newBlob(
    Utilities.base64Decode(cleanBase64),
    params.mimeType || params.mime_type || 'application/octet-stream',
    newName
  );

  const file = targetFolder.createFile(blob);

  // Cập nhật lại status và notification sau khi upload thành công.
  const statusResult = checkDocumentsAndSaveStatus();
  const notificationResult = updateNotifications(orderCode);

  return {
    success: true,
    orderCode: orderCode,
    documentCode: documentCode,
    fileId: file.getId(),
    fileName: file.getName(),
    fileUrl: file.getUrl(),
    targetFolderId: targetFolder.getId(),
    targetFolderUrl: targetFolder.getUrl(),
    version: nextVersion,
    statusResult: statusResult,
    notificationUpdated: true,
    notificationReset: true,
    notificationResult: notificationResult
  };
}
