  /************************************************************
 * GET SHEET DATA BY ID + SHEET NAME
 ************************************************************/

function getSheetDataById(sheetId, sheetName) {

  try {

    /************************************************************
     * OPEN SPREADSHEET
     ************************************************************/

    const ss = SpreadsheetApp.openById(sheetId);

    let sheet;


    /************************************************************
     * GET SHEET
     *
     * Nếu có truyền sheetName
     * -> lấy đúng tab theo tên
     *
     * Nếu không truyền sheetName
     * -> mặc định lấy tab đầu tiên
     ************************************************************/

    if (sheetName) {

      sheet = ss.getSheetByName(sheetName);

      if (!sheet) {
        throw new Error(
          'Không tìm thấy trang tính "' +
          sheetName +
          '" trong file "' +
          ss.getName() +
          '"'
        );
      }

    } else {

      sheet = ss.getSheets()[0];

    }


    /************************************************************
     * GET DATA
     ************************************************************/

    const data = sheet.getDataRange().getValues();


    Logger.log('========================================');
    Logger.log('GET SHEET DATA BY ID');
    Logger.log('========================================');

    Logger.log('Spreadsheet ID: ' + sheetId);
    Logger.log('Spreadsheet: ' + ss.getName());
    Logger.log('Sheet: ' + sheet.getName());
    Logger.log('Raw data rows: ' + data.length);


    /************************************************************
     * SHEET EMPTY
     ************************************************************/

    if (
      data.length === 0 ||
      (
        data.length === 1 &&
        data[0].every(function(cell) {
          return cell === '';
        })
      )
    ) {

      const output = {

        success: true,

        sheetId: sheetId,

        spreadsheetName: ss.getName(),

        sheetName: sheet.getName(),

        totalRows: 0,

        totalColumns: 0,

        headers: [],

        data: []

      };


      Logger.log('SHEET KHÔNG CÓ DỮ LIỆU');

      Logger.log('OUTPUT:');

      Logger.log(
        JSON.stringify(
          output,
          null,
          2
        )
      );

      Logger.log('========================================');


      return output;

    }


    /************************************************************
     * GET HEADER
     ************************************************************/

    const headers = data[0];


    Logger.log('Headers:');

    Logger.log(
      JSON.stringify(headers)
    );


    /************************************************************
     * GET ROW DATA
     ************************************************************/

    const result = [];


    for (let i = 1; i < data.length; i++) {

      const row = {};


      for (let j = 0; j < headers.length; j++) {

        row[String(headers[j])] = data[i][j];

      }


      result.push(row);

    }


    /************************************************************
     * CREATE OUTPUT
     ************************************************************/

    const output = {

      success: true,

      sheetId: sheetId,

      spreadsheetName:
        ss.getName(),

      sheetName:
        sheet.getName(),

      totalRows:
        result.length,

      totalColumns:
        headers.length,

      headers:
        headers,

      data:
        result

    };


    /************************************************************
     * LOG OUTPUT
     ************************************************************/

    Logger.log('----------------------------------------');

    Logger.log(
      'Total Rows: ' +
      result.length
    );

    Logger.log(
      'Total Columns: ' +
      headers.length
    );


    Logger.log('DATA TỪ SHEET:');


    result.forEach(function(row, index) {

      Logger.log(
        'Row ' +
        (index + 2) +
        ': ' +
        JSON.stringify(row)
      );

    });


    Logger.log('----------------------------------------');

    Logger.log('OUTPUT OBJECT:');


    Logger.log(
      JSON.stringify(
        output,
        null,
        2
      )
    );


    Logger.log('========================================');


    return output;


  } catch (error) {

    Logger.log('========================================');
    Logger.log('ERROR getSheetDataById');
    Logger.log('Spreadsheet ID: ' + sheetId);
    Logger.log('Sheet Name: ' + sheetName);
    Logger.log('Error: ' + error.message);
    Logger.log('Stack: ' + error.stack);
    Logger.log('========================================');


    return {

      success: false,

      sheetId: sheetId,

      sheetName: sheetName || null,

      message: error.message

    };

  }

}


/************************************************************
 * GET TOTAL
 ************************************************************/

function getSheetTotal() {

  return getSheetDataById(
    STATUS_SHEET_FOLDER
  );

}


/************************************************************
 * GET SUMMARY
 *
 * STATUS_SHEET_SUMMARY có nhiều tab
 * nên chỉ định tên tab cần lấy
 ************************************************************/

function getSheetSummary() {

  return getSheetDataById(
    STATUS_SHEET_SUMMARY,
    'XNK'
  );

}

function getSheetReturnItem() {

  return getSheetDataById(
    STATUS_SHEET_SUMMARY,
    'HẠ RỖNG'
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


/************************************************************
 * GET SELL
 ************************************************************/

function getSheetSell() {

  return getSheetDataById(
    STATUS_SHEET_BAN_HANG
  );

}