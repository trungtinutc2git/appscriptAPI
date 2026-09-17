function uploadDocument(params) {
  params = params || {};
  const orderCode = String(params.orderCode || params.order_code || '').trim().toUpperCase();
  const inputCode = String(params.documentCode || params.document_code || '').trim().toUpperCase();
  const fileName = String(params.fileName || params.file_name || '').trim();
  const fileData = String(params.fileData || params.file_data || '').trim();
  const mimeType = String(params.mimeType || params.mime_type || '').trim().toLowerCase();
  if (!orderCode) throw apiError('MISSING_ORDER_CODE', 'Thiếu orderCode');
  if (!inputCode) throw apiError('MISSING_DOCUMENT_CODE', 'Thiếu documentCode', { orderCode: orderCode });
  const documentCode = resolveDocumentCode(inputCode);
  if (!documentCode) throw apiError('INVALID_DOCUMENT_CODE', 'Loại chứng từ không hợp lệ', { orderCode: orderCode, documentCode: inputCode });
  if (!fileName) throw apiError('MISSING_FILE_NAME', 'Thiếu fileName', { orderCode: orderCode, documentCode: documentCode });
  if (!fileData) throw apiError('MISSING_FILE_DATA', 'Thiếu fileData', { orderCode: orderCode, documentCode: documentCode });
  if (!/\.pdf$/i.test(fileName)) throw apiError('INVALID_FILE_TYPE', 'Chỉ chấp nhận file PDF', { orderCode: orderCode, documentCode: documentCode });
  if (mimeType && mimeType !== 'application/pdf') throw apiError('INVALID_FILE_TYPE', 'Chỉ chấp nhận MIME type application/pdf', { orderCode: orderCode, documentCode: documentCode, mimeType: mimeType });
  let bytes;
  try {
    const base64 = fileData.replace(/^data:[^;]+;base64,/i, '').replace(/\s/g, '');
    if (!base64 || !/^[A-Za-z0-9+/]*={0,2}$/.test(base64) || base64.length % 4 === 1) throw new Error('invalid base64');
    bytes = Utilities.base64Decode(base64);
  } catch (error) { throw apiError('INVALID_BASE64', 'fileData không phải Base64 hợp lệ', { orderCode: orderCode, documentCode: documentCode }); }
  let root;
  try { root = DriveApp.getFolderById(SOURCE_ROOT_ID); } catch (error) { throw apiError('DRIVE_FOLDER_NOT_FOUND', 'Không tìm thấy thư mục gốc chứng từ', { orderCode: orderCode }); }
  const folder = findExactChildFolder(root, DOCUMENT_FOLDER_MAP[documentCode]);
  if (!folder) throw apiError('DRIVE_FOLDER_NOT_FOUND', 'Không tìm thấy thư mục chứng từ ' + DOCUMENT_FOLDER_MAP[documentCode], { orderCode: orderCode, documentCode: documentCode });
  const newName = orderCode + '_' + documentCode + '.pdf';
  try {
    const old = folder.getFilesByName(newName);
    while (old.hasNext()) old.next().setTrashed(true);
    const file = folder.createFile(Utilities.newBlob(bytes, mimeType || 'application/pdf', newName));
    return { success: true, orderCode: orderCode, documentCode: documentCode, fileId: file.getId(), fileName: file.getName(), fileUrl: file.getUrl(), targetFolderId: folder.getId(), targetFolderUrl: folder.getUrl() };
  } catch (error) { throw apiError('DRIVE_UPLOAD_FAILED', 'Không thể upload file lên Google Drive', { orderCode: orderCode, documentCode: documentCode, reason: error.message }); }
}

function resolveDocumentCode(input) {
  const keys = Object.keys(DOCUMENT_FOLDER_MAP);
  for (let i = 0; i < keys.length; i++) if (input === keys[i] || input === String(DOCUMENT_FOLDER_MAP[keys[i]]).toUpperCase()) return keys[i];
  return '';
}
function findExactChildFolder(parent, name) {
  const folders = parent.getFolders();
  while (folders.hasNext()) { const folder = folders.next(); if (folder.getName().trim().toUpperCase() === String(name).trim().toUpperCase()) return folder; }
  return null;
}
