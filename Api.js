function doGet(e) { return handleRequest(e); }
function doPost(e) { return handleRequest(e); }

function handleRequest(e) {
  try {
    const p = getRequestParams(e);
    const action = String(p.action || (p.orderCode || p.order_code ? 'getArchivedDocuments' : '')).trim();
    let result;
    if (action === 'uploadDocument') result = uploadDocument(p);
    else if (action === 'moveCompletedOrder') result = moveCompletedOrder(p.orderCode);
    else if (action === 'getArchivedDocuments') result = getArchivedDocuments(p.orderCode);
    else throw apiError('ACTION_NOT_FOUND', 'Action không được hỗ trợ', { action: action });
    return jsonResponse(result);
  } catch (error) {
    return jsonResponse({ success: false, code: error.code || 'INTERNAL_ERROR', message: error.message || String(error), detail: error.detail || {} });
  }
}

function getRequestParams(e) {
  const p = {};
  if (e && e.parameter) Object.keys(e.parameter).forEach(function(k) { p[k] = e.parameter[k]; });
  if (e && e.postData && e.postData.contents) {
    try { const body = JSON.parse(e.postData.contents); if (body) Object.keys(body).forEach(function(k) { p[k] = body[k]; }); } catch (ignore) {}
  }
  if (e && !e.parameter && !e.postData && typeof e === 'object') Object.keys(e).forEach(function(k) { p[k] = e[k]; });
  return p;
}

function apiError(code, message, detail) { const e = new Error(message); e.code = code; e.detail = detail || {}; return e; }
function jsonResponse(data) { return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON); }
