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
        result = getSheetTotal();
        break;


      case 'getSheetSummary':
        result = getSheetSummary();
        break;

      case 'getSheetReturnItem':
        result = getSheetReturnItem();
        break;


      case 'getSheetNoti':
        result = getSheetNoti();
        break;

      case 'editSummary':
        result = editSummary(e);
        break;

      case 'editReturnItem':
        result = editReturnItem(e);
        break;


      // =========================
      // FOLDER
      // =========================

      case 'getFolderById':
        result = getFolderDataById(e.parameter.folderId || e.parameter.id);
        break;

      case 'checkDocumentsAndSaveStatus':
        result = checkDocumentsAndSaveStatus();
        break;

      case 'updateDataGoc':
        result = updateDataGoc();
        break;

      case 'updateNotifications':
        result = updateNotifications();
        break;

      case 'markNotificationRead':
        result = markNotificationRead();
        break;

      case 'markAllNotificationsRead':
        result = markNotificationRead();
        break;

      case 'moveCompletedOrder':
        result = moveCompletedOrder(e.parameter.orderCode || e.parameter.order_code);
        break;

      case 'testMoveCompletedOrder':
        result = testMoveCompletedOrder();
        break;

      case 'uploadDocument':
        result = uploadDocument(e);
        break;


      case 'getArchivedDocuments':
        result = getArchivedDocuments(
          e.parameter.orderCode || e.parameter.order_code
        );
        break;

      case 'testgetArchivedDocuments':
        result = testMoveCompletedOrder();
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



