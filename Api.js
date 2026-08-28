function doGet(e) {
  return handleRequest(e, 'GET');
}


function doPost(e) {
  return handleRequest(e, 'POST');
}


/************************************************************
 * API ROUTER
 ************************************************************/

function handleRequest(e, method) {

  try {

    let body = {};
    if (e && e.postData && e.postData.contents) {
      try {
        body = JSON.parse(e.postData.contents);
      } catch (error) {
        body = {};
      }
    }

    const action =
      e &&
      e.parameter &&
      e.parameter.action
        ? String(e.parameter.action).trim()
        : body.action
          ? String(body.action).trim()
        : '';


    if (!action) {

      return jsonResponse({
        success: false,
        message: 'Thiếu action'
      });

    }


    let result;


    switch (action) {

      // =========================
      // SHEET
      // =========================

      case 'getSheetTotal':
        result = getSheetFolder();
        break;


      case 'getSheetSummary':
        result = getSheetSummary();
        break;

      case 'editSummary':
        result = editSummary(e);
        break;

      case 'editSummarySheet':
        result = editSummarySheet(e);
        break;

      case 'editSummaryAll':
        result = editSummaryAll(e);
        break;


      case 'getSheetNoti':
        result = getSheetNoti();
        break;


      // =========================
      // FOLDER
      // =========================

      case 'getFolderById':
        result = getFolderDataById(e.parameter.folderId || e.parameter.id);
        break;

      case 'getArchivedDocuments':
        result = getArchivedDocuments(
          e.parameter.orderCode || e.parameter.order_code
        );
        break;

      case 'checkDocumentsAndSaveStatus':
        result = checkDocumentsAndSaveStatus();
        break;

      case 'updateAll':
        result = updateAll();
        break;

      case 'uploadDocument':
        result = uploadDocument(e);
        break;

      case 'updateNotifications':
        result = updateNotifications();
        break;

      case 'moveCompletedOrder':
        result = moveCompletedOrder(e.parameter.orderCode || e.parameter.order_code);
        break;

      default:

        return jsonResponse({
          success: false,
          message: 'Action không tồn tại: ' + action
        });

    }


    return jsonResponse(result);


  } catch (error) {

    return jsonResponse({
      success: false,
      message: error.message,
      stack: error.stack || ''
    });

  }

}


/************************************************************
 * JSON RESPONSE
 ************************************************************/

function jsonResponse(data) {

  return ContentService
    .createTextOutput(
      JSON.stringify(data)
    )
    .setMimeType(
      ContentService.MimeType.JSON
    );

}



