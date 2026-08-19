/************************************************************
 * GET SHEET DATA BY ID
 ************************************************************/

function getSheetDataById(sheetId) {

  try {

    const ss =
      SpreadsheetApp.openById(sheetId);

    const sheet =
      ss.getSheets()[0];

    const data =
      sheet.getDataRange().getValues();


    if (data.length === 0) {

      return {
        success: true,
        sheetId: sheetId,
        spreadsheetName: ss.getName(),
        sheetName: sheet.getName(),
        totalRows: 0,
        totalColumns: 0,
        headers: [],
        data: []
      };

    }


    const headers = data[0];
    const result = [];


    for (let i = 1; i < data.length; i++) {

      const row = {};


      for (let j = 0; j < headers.length; j++) {

        row[String(headers[j])] = data[i][j];

      }


      result.push(row);

    }


    return {
      success: true,
      sheetId: sheetId,
      spreadsheetName: ss.getName(),
      sheetName: sheet.getName(),
      totalRows: result.length,
      totalColumns: headers.length,
      headers: headers,
      data: result
    };

  } catch (error) {

    return {
      success: false,
      message: error.message
    };

  }

}


/************************************************************
 * GET TOTAL
 ************************************************************/

function getSheetFolder() {

  return getSheetDataById(
    STATUS_SHEET_FOLDER
  );

}


/************************************************************
 * GET SUMMARY
 ************************************************************/

function getSheetSummary() {

  return getSheetDataById(
    STATUS_SHEET_SUMMARY
  );

}


/************************************************************
 * GET NOTIFICATION
 ************************************************************/

function getSheetNoti() {

  return getSheetDataById(
    STATUS_SHEET_NOTI
  );

}
