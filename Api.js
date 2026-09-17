function doGet(e) {
  return routeRequest((e && e.parameter) || {});
}

function doPost(e) {
  const queryParams = (e && e.parameter) || {};
  const body = parseJsonBody(e);

  // Body được đặt sau query để khi trùng key, dữ liệu JSON được ưu tiên.
  const params = Object.assign({}, queryParams, body);
  return routeRequest(params);
}

// Giữ lại để có thể gọi nội bộ khi test thủ công.
function handleRequest(e) {
  if (e && e.postData) return doPost(e);
  return doGet(e);
}

function parseJsonBody(e) {
  if (!e || !e.postData || !e.postData.contents) return {};
  try {
    const body = JSON.parse(e.postData.contents);
    return body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  } catch (error) {
    // Không làm Apps Script crash khi body không phải JSON hợp lệ.
    return {};
  }
}

function routeRequest(params) {
  try {
    params = params || {};
    const action = String(
      params.action ||
      ((params.fileData || params.file_data) ? 'uploadDocument' :
        ((params.orderCode || params.order_code) ? 'getArchivedDocuments' : 'healthCheck'))
    ).trim();
    let result;

    if (action === 'healthCheck') result = healthCheck();
    else    if (action === 'uploadDocument') result = uploadDocument(params);
    else if (action === 'moveCompletedOrder') result = moveCompletedOrder(params.orderCode || params.order_code);
    else if (action === 'getArchivedDocuments') result = getArchivedDocuments(params.orderCode || params.order_code);
    else throw apiError('ACTION_NOT_FOUND', 'Action không được hỗ trợ', { action: action });

    return jsonResponse(result);
  } catch (error) {
    return jsonResponse({
      success: false,
      errorCode: error.code || 'INTERNAL_ERROR',
      message: error.message || String(error),
      detail: error.detail || {}
    });
  }
}

function apiError(code, message, detail) {
  const error = new Error(message);
  error.code = code;
  error.detail = detail || {};
  return error;
}

function jsonResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function healthCheck() {
  return {
    success: true,
    connected: true,
    service: 'drive-document-appscript',
    timestamp: new Date().toISOString()
  };
}
