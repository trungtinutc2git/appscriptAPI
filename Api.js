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

    const action =
      e &&
      e.parameter &&
      e.parameter.action
        ? String(e.parameter.action).trim()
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


      case 'getSheetNoti':
        result = getSheetNoti();
        break;


      // =========================
      // FOLDER
      // =========================

      case 'getFolderRoot':
        result = getFolderRoot();
        break;

      case 'getFolderCode':
        result = getFolderCode();
        break;


      case 'getPIFiles':
        result = getPIFiles();
        break;

      // =========================
      // UPDATE
      // =========================

      case 'updateAll':
        result = updateAll();
        break;

      case 'checkDriveAndUpdate':
        result = checkDriveAndUpdate();
        break;

      case 'backupDataComplete':
        result = backupDataComplete();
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



