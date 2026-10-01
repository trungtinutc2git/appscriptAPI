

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

  const extensionMatch = fileName.match(/\.([^.\\/]+)$/);
  const extension = extensionMatch ? extensionMatch[1].toLowerCase() : '';
  const allowedExtensions = [
    'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv', 'rtf',
    'jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'tif', 'tiff', 'heic', 'heif'
  ];
  if (!extension || !allowedExtensions.includes(extension)) {
    throw apiError('INVALID_FILE_TYPE', 'Định dạng file chưa được hỗ trợ', {
      orderCode: orderCode,
      documentCode: documentCode,
      allowedExtensions: allowedExtensions
    });
  }

  let bytes;
  try {
    const base64 = fileData.replace(/^data:[^;]+;base64,/i, '').replace(/\s/g, '');
    if (!base64 || !/^[A-Za-z0-9+/]*={0,2}$/.test(base64) || base64.length % 4 === 1) throw new Error('Invalid Base64');
    bytes = Utilities.base64Decode(base64);
  } catch (error) {
    throw apiError('INVALID_BASE64', 'fileData không phải Base64 hợp lệ', { orderCode: orderCode, documentCode: documentCode });
  }

  let root;
  try {
    root = DriveApp.getFolderById(SOURCE_ROOT_ID);
  } catch (error) {
    throw apiError('DRIVE_FOLDER_NOT_FOUND', 'Không tìm thấy thư mục gốc chứng từ', { orderCode: orderCode });
  }
  const folder = findExactChildFolder(root, DOCUMENT_FOLDER_MAP[documentCode]);
  if (!folder) {
    throw apiError('DRIVE_FOLDER_NOT_FOUND', 'Không tìm thấy thư mục chứng từ ' + DOCUMENT_FOLDER_MAP[documentCode], {
      orderCode: orderCode,
      documentCode: documentCode
    });
  }

  const baseName = orderCode + '_' + documentCode;
  const detectedMimeType = mimeType || getMimeTypeForExtension(extension);
  try {
    let newName = baseName + '.' + extension;
    let version = 0;
    while (folder.getFilesByName(newName).hasNext()) {
      version++;
      newName = baseName + '_' + version + '.' + extension;
    }
    const blob = Utilities.newBlob(bytes, detectedMimeType, newName);
    const file = folder.createFile(blob);
    return {
      success: true,
      orderCode: orderCode,
      documentCode: documentCode,
      fileId: file.getId(),
      fileName: file.getName(),
      fileUrl: file.getUrl(),
      targetFolderId: folder.getId(),
      targetFolderUrl: folder.getUrl()
    };
  } catch (error) {
    throw apiError('DRIVE_UPLOAD_FAILED', 'Không thể upload file lên Google Drive', {
      orderCode: orderCode,
      documentCode: documentCode,
      reason: error.message
    });
  }
}

function getMimeTypeForExtension(extension) {
  const types = {
    pdf: 'application/pdf',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ppt: 'application/vnd.ms-powerpoint',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    txt: 'text/plain', csv: 'text/csv', rtf: 'application/rtf',
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif',
    webp: 'image/webp', bmp: 'image/bmp', tif: 'image/tiff', tiff: 'image/tiff',
    heic: 'image/heic', heif: 'image/heif'
  };
  return types[extension] || 'application/octet-stream';
}

function resolveDocumentCode(input) {
  const keys = Object.keys(DOCUMENT_FOLDER_MAP);
  for (let i = 0; i < keys.length; i++) {
    if (input === keys[i] || input === String(DOCUMENT_FOLDER_MAP[keys[i]]).toUpperCase()) return keys[i];
  }
  return '';
}

function findExactChildFolder(parent, name) {
  const folders = parent.getFolders();
  while (folders.hasNext()) {
    const folder = folders.next();
    if (folder.getName().trim().toUpperCase() === String(name).trim().toUpperCase()) return folder;
  }
  return null;
}
