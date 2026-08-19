function checkDriveAndUpdate() {

  const props =
    PropertiesService.getScriptProperties();

  const PAGE_TOKEN_KEY =
    'DRIVE_CHANGE_PAGE_TOKEN';


  Logger.log('========================================');
  Logger.log('CHECK DRIVE AND UPDATE');
  Logger.log('========================================');


  /**********************************************************
   * 1. LẤY PAGE TOKEN
   **********************************************************/

  let pageToken =
    props.getProperty(PAGE_TOKEN_KEY);


  /*
   * Lần đầu chạy:
   * chỉ tạo token.
   */

  if (!pageToken) {

    const start =
      Drive.Changes.getStartPageToken();

    pageToken =
      start.startPageToken;

    props.setProperty(
      PAGE_TOKEN_KEY,
      pageToken
    );

    Logger.log(
      'Đã tạo PAGE TOKEN ban đầu: ' +
      pageToken
    );

    return {

      success: true,

      message:
        'Đã tạo page token. Lần chạy sau sẽ kiểm tra CREATE / DELETE.'

    };

  }


  Logger.log(
    'Page Token: ' +
    pageToken
  );


  /**********************************************************
   * 2. LẤY DATA GỐC
   **********************************************************/

  const sourceRoot =
    DriveApp.getFolderById(
      SOURCE_ROOT_ID
    );


  Logger.log(
    'DATA GOC: ' +
    sourceRoot.getName()
  );


  /*
   * Map:
   *
   * folderId
   *     ↓
   * tên folder chứng từ
   */

  const sourceDocumentFolders = {};


  const documentRoots =
    sourceRoot.getFolders();


  while (
    documentRoots.hasNext()
  ) {

    const documentFolder =
      documentRoots.next();


    sourceDocumentFolders[
      documentFolder.getId()
    ] =
      documentFolder.getName();

  }


  Logger.log(
    'Số folder chứng từ: ' +
    Object.keys(
      sourceDocumentFolders
    ).length
  );


  /**********************************************************
   * 3. ĐỌC DRIVE CHANGE LOG
   **********************************************************/

  let currentPageToken =
    pageToken;

  let totalChanges =
    0;

  let newStartPageToken =
    null;


  /*
   * Lưu các order bị ảnh hưởng
   */

  const affectedOrders = {};


  while (true) {

    const response =
      Drive.Changes.list(
        currentPageToken,
        {

          pageSize: 100,

          fields:
            'changes(fileId,removed,time,file(id,name,mimeType,parents,createdTime,modifiedTime,trashed,lastModifyingUser(displayName,emailAddress))),nextPageToken,newStartPageToken'

        }
      );


    const changes =
      response.changes || [];


    /******************************************************
     * DUYỆT CHANGE
     ******************************************************/

    for (
      let i = 0;
      i < changes.length;
      i++
    ) {

      const change =
        changes[i];


      totalChanges++;


      Logger.log(
        '----------------------------------------'
      );

      Logger.log(
        'CHANGE #' +
        totalChanges
      );

      Logger.log(
        'File ID: ' +
        change.fileId
      );


      /****************************************************
       * DELETE VĨNH VIỄN
       ****************************************************/

      if (
        change.removed &&
        !change.file
      ) {

        Logger.log(
          'DELETE VĨNH VIỄN - Không còn thông tin file'
        );

        continue;

      }


      if (!change.file) {

        Logger.log(
          'BỎ QUA - Không có thông tin file'
        );

        continue;

      }


      const file =
        change.file;


      const fileId =
        change.fileId;


      const fileName =
        file.name || '';


      const parents =
        file.parents || [];


      Logger.log(
        'Tên file: ' +
        fileName
      );


      Logger.log(
        'Trashed: ' +
        file.trashed
      );


      /****************************************************
       * 4. KIỂM TRA FILE CÓ THUỘC DATA GỐC
       ****************************************************/

      let dataGocInfo =
        null;


      for (
        let p = 0;
        p < parents.length;
        p++
      ) {

        const parentId =
          parents[p];


        if (
          sourceDocumentFolders[parentId]
        ) {

          dataGocInfo = {

            folderId:
              parentId,

            folderName:
              sourceDocumentFolders[
              parentId
              ]

          };

          break;

        }

      }


      if (!dataGocInfo) {

        Logger.log(
          'BỎ QUA - Không thuộc DATA_GOC: ' +
          fileName
        );

        continue;

      }


      Logger.log(
        'CHANGE LIÊN QUAN DATA GOC'
      );


      /****************************************************
       * 5. CHỈ NHẬN CREATE / DELETE
       ****************************************************/

      let changeType =
        null;


      /*
       * DELETE
       */

      if (
        file.trashed === true
      ) {

        changeType =
          'DELETE';

      }


      /*
       * CREATE
       */

      else if (
        file.createdTime &&
        change.time
      ) {

        const createdTime =
          new Date(
            file.createdTime
          ).getTime();


        const changeTime =
          new Date(
            change.time
          ).getTime();


        const diff =
          Math.abs(
            changeTime -
            createdTime
          );


        if (
          diff <=
          5 * 60 * 1000
        ) {

          changeType =
            'CREATE';

        }

      }


      /*
       * UPDATE
       * bỏ qua
       */

      if (!changeType) {

        Logger.log(
          'BỎ QUA UPDATE: ' +
          fileName
        );

        continue;

      }


      /****************************************************
       * 6. LẤY ORDER CODE
       ****************************************************/

      const upperName =
        fileName.toUpperCase();


      const underscoreIndex =
        upperName.indexOf('_');


      if (
        underscoreIndex <= 0
      ) {

        Logger.log(
          'Không xác định được ORDER: ' +
          fileName
        );

        continue;

      }


      const orderCode =
        fileName
          .substring(
            0,
            underscoreIndex
          )
          .trim();


      if (!orderCode) {

        continue;

      }


      /****************************************************
       * 7. LẤY NGƯỜI THỰC HIỆN
       ****************************************************/

      let updatedBy =
        'Không xác định';


      if (
        file.lastModifyingUser
      ) {

        if (
          file.lastModifyingUser.emailAddress
        ) {

          updatedBy =
            file.lastModifyingUser.emailAddress;

        }

        else if (
          file.lastModifyingUser.displayName
        ) {

          updatedBy =
            file.lastModifyingUser.displayName;

        }

      }


      /*
       * Nếu không lấy được
       * thử owner
       */

      if (
        updatedBy ===
        'Không xác định'
      ) {

        try {

          const driveFile =
            DriveApp.getFileById(
              fileId
            );


          const owner =
            driveFile.getOwner();


          if (owner) {

            updatedBy =
              owner.getEmail();

          }

        }
        catch (error) {

          Logger.log(
            'Không lấy được owner: ' +
            error.message
          );

        }

      }


      Logger.log(
        'Order: ' +
        orderCode
      );

      Logger.log(
        'Loại: ' +
        changeType
      );

      Logger.log(
        'Người thực hiện: ' +
        updatedBy
      );


      /****************************************************
       * 8. LƯU ORDER BỊ ẢNH HƯỞNG
       ****************************************************/

      if (
        !affectedOrders[orderCode]
      ) {

        affectedOrders[orderCode] = {

          orderCode:
            orderCode,

          changes: []

        };

      }


      affectedOrders[
        orderCode
      ].changes.push({

        type:
          changeType,

        fileId:
          fileId,

        fileName:
          fileName,

        updatedBy:
          updatedBy,

        folderName:
          dataGocInfo.folderName,

        changeTime:
          change.time ||
          new Date().toISOString()

      });

    }


    /******************************************************
     * PAGE TIẾP THEO
     ******************************************************/

    if (
      response.nextPageToken
    ) {

      currentPageToken =
        response.nextPageToken;

      continue;

    }


    /******************************************************
     * LƯU PAGE TOKEN MỚI
     ******************************************************/

    if (
      response.newStartPageToken
    ) {

      newStartPageToken =
        response.newStartPageToken;

    }


    break;

  }


  /**********************************************************
   * 9. CẬP NHẬT PAGE TOKEN
   **********************************************************/

  if (
    newStartPageToken
  ) {

    props.setProperty(
      PAGE_TOKEN_KEY,
      newStartPageToken
    );


    Logger.log(
      'New Page Token: ' +
      newStartPageToken
    );

  }


  /**********************************************************
   * 10. ORDER BỊ ẢNH HƯỞNG
   **********************************************************/

  const affectedOrderCodes =
    Object.keys(
      affectedOrders
    );


  Logger.log(
    '========================================'
  );

  Logger.log(
    'TỔNG CHANGE: ' +
    totalChanges
  );

  Logger.log(
    'ORDER BỊ ẢNH HƯỞNG: ' +
    affectedOrderCodes.length
  );


  /**********************************************************
   * 11. KHÔNG CÓ CREATE / DELETE
   **********************************************************/

  if (
    affectedOrderCodes.length === 0
  ) {

    Logger.log(
      'Không có CREATE / DELETE trong DATA_GOC'
    );


    return {

      success: true,

      message:
        'Không có CREATE / DELETE trong DATA_GOC',

      totalChanges:
        totalChanges,

      affectedOrders:
        [],

      updatedAt:
        new Date()

    };

  }


  /**********************************************************
   * 12. UPDATE DATA CODE + SHEET
   **********************************************************/

  Logger.log(
    '========================================'
  );

  Logger.log(
    'PHÁT HIỆN CREATE / DELETE'
  );

  Logger.log(
    'Chạy updateAll()'
  );


  const updateResult =
    updateAll();


  Logger.log(
    'updateAll() hoàn thành'
  );


  /**********************************************************
   * 13. ĐỌC LẠI SHEET TOTAL
   **********************************************************/

  const totalResult =
    getSheetTotal();


  if (
    !totalResult.success
  ) {

    throw new Error(
      'Không đọc được TOTAL: ' +
      totalResult.message
    );

  }


  const totalRows =
    totalResult.data || [];


  /**********************************************************
   * 14. MAP TOTAL THEO ORDER
   **********************************************************/

  const totalMap = {};


  totalRows.forEach(
    function (row) {

      const orderCode =
        String(
          row.foldername || ''
        )
          .trim();


      if (
        orderCode
      ) {

        totalMap[
          orderCode
        ] = row;

      }

    }
  );


  /**********************************************************
   * 15. MỞ SHEET NOTI
   **********************************************************/

  const notiSS =
    SpreadsheetApp.openById(
      STATUS_SHEET_NOTI
    );


  const notiSheet =
    notiSS.getSheets()[0];


  let notiData =
    notiSheet
      .getDataRange()
      .getValues();


  /**********************************************************
   * 16. TẠO HEADER NẾU CHƯA CÓ
   **********************************************************/

  const defaultHeaders = [
    'id',
    'order_code',
    'type',
    'missing_docs',
    'message',
    'updated_by',
    'status',
    'created_at'
  ];


  if (
    notiData.length === 0
  ) {

    notiSheet
      .getRange(
        1,
        1,
        1,
        8
      )
      .setValues([
        defaultHeaders
      ]);


    notiData = [
      defaultHeaders
    ];

  }


  /**********************************************************
   * 17. ĐỌC HEADER
   **********************************************************/

  const notiHeaders =
    notiData[0];


  const notiIndex = {};


  notiHeaders.forEach(
    function (header, index) {

      notiIndex[
        String(header)
          .trim()
          .toLowerCase()
      ] = index;

    }
  );


  /**********************************************************
   * 18. XÓA / GHI ĐÈ NOTIFICATION CỦA ORDER
   *
   * QUAN TRỌNG:
   *
   * Không giữ notification cũ.
   *
   * Order nào vừa được update:
   *
   *     DELETE notification cũ
   *             ↓
   *     tính trạng thái mới
   *             ↓
   *     tạo notification mới nếu cần
   *
   **********************************************************/

  const affectedOrderSet = {};


  affectedOrderCodes.forEach(
    function (orderCode) {

      affectedOrderSet[
        orderCode.toUpperCase()
      ] = true;

    }
  );


  /*
   * Giữ lại notification
   * của những order KHÔNG bị ảnh hưởng.
   */

  const remainingRows = [];


  for (
    let i = 1;
    i < notiData.length;
    i++
  ) {

    const row =
      notiData[i];


    const rowOrderCode =
      String(
        row[
        notiIndex.order_code
        ] || ''
      )
        .trim()
        .toUpperCase();


    /*
     * Nếu order này vừa được update
     * thì bỏ notification cũ.
     *
     * Sau đó sẽ tạo notification
     * mới dựa trên trạng thái mới nhất.
     */

    if (
      affectedOrderSet[
      rowOrderCode
      ]
    ) {

      Logger.log(
        'XÓA NOTI CŨ: ' +
        rowOrderCode
      );

      continue;

    }


    /*
     * Order không bị ảnh hưởng
     * giữ nguyên.
     */

    remainingRows.push(
      row
    );

  }



  const notificationStages = [

    {
      key:
        'GIAI_DOAN_1',

      label:
        'Lên đơn',

      docs: [
        'PI'
      ]

    },

    {
      key:
        'GIAI_DOAN_2',

      label:
        'Vận chuyển trên biển',

      docs: [
        'INV',
        'PKL',
        'CO',
        'HC',
        'BL'
      ]

    },

    {
      key:
        'GIAI_DOAN_3',

      label:
        'Đã đến cảng',

      docs: [
        'DON_KD',
        'AN'
      ]

    },

    {
      key:
        'GIAI_DOAN_4',

      label:
        'Nộp tờ khai',

      docs: [
        'BB_LM',
        'PHI_TK',
        'THUE_NL'
      ]

    },

    {
      key:
        'GIAI_DOAN_5',

      label:
        '15B',

      docs: [
        '15B'
      ]

    },

    {
      key:
        'GIAI_DOAN_6',

      label:
        'Thông quan',

      docs: [
        'MV',
        'QDTQ'
      ]

    },

    {
      key:
        'GIAI_DOAN_7',

      label:
        'Giao thành công',

      docs: [
        'TRA_CONG'
      ]

    }

  ];


  /**********************************************************
   * 20. TẠO NOTIFICATION MỚI
   **********************************************************/

  const newNotiRows = [];


  affectedOrderCodes.forEach(
    function (orderCode) {

      const totalRow =
        totalMap[
        orderCode
        ];


      if (!totalRow) {

        Logger.log(
          'Không tìm thấy TOTAL cho: ' +
          orderCode
        );

        return;

      }


      /******************************************************
       * LẤY FILE ĐÃ CÓ
       ******************************************************/

      const totalDocsText =
        String(
          totalRow.total_docs || ''
        )
          .trim();


      /*
       * Vì total_docs trong Sheet
       * hiện tại chỉ là số lượng,
       * nên cần đọc trực tiếp folder
       * Data Code để xác định chính xác
       * những chứng từ đang tồn tại.
       */

      const dataCodeRoot =
        DriveApp.getFolderById(
          DATA_CODE_ID
        );


      const orderFolders =
        dataCodeRoot.getFoldersByName(
          orderCode
        );


      if (
        !orderFolders.hasNext()
      ) {

        Logger.log(
          'Không tìm thấy folder Data Code: ' +
          orderCode
        );

        return;

      }


      const orderFolder =
        orderFolders.next();


      const existingDocs = {};


      const orderFiles =
        orderFolder.getFiles();


      while (
        orderFiles.hasNext()
      ) {

        const file =
          orderFiles.next();


        const fileName =
          file
            .getName()
            .toUpperCase();


        /*
         * Xác định document code
         * bằng prefix:
         *
         * ORDER_PI
         * ORDER_INV
         * ...
         */

        for (
          let s = 0;
          s < notificationStages.length;
          s++
        ) {

          const stage =
            notificationStages[s];


          let found =
            false;


          for (
            let d = 0;
            d < stage.docs.length;
            d++
          ) {

            const doc =
              stage.docs[d]
                .toUpperCase();


            const prefix =
              orderCode.toUpperCase() +
              '_' +
              doc;


            if (
              fileName.startsWith(
                prefix
              )
            ) {

              existingDocs[
                doc
              ] = true;


              found = true;

              break;

            }

          }


          if (found) {
            break;
          }

        }

      }


      /******************************************************
       * XÁC ĐỊNH GIAI ĐOẠN
       *
       * QUAN TRỌNG:
       *
       * Chỉ kiểm tra:
       *
       * Giai đoạn hiện tại
       *          ↓
       * Giai đoạn kế tiếp
       *
       * Không nhảy qua giai đoạn.
       ******************************************************/

      let notificationStage =
        null;


      let notificationMissingDocs =
        [];


      for (
        let i = 0;
        i < notificationStages.length - 1;
        i++
      ) {

        const currentStage =
          notificationStages[i];


        const nextStage =
          notificationStages[i + 1];


        /**************************************************
         * KIỂM TRA GIAI ĐOẠN HIỆN TẠI
         **************************************************/

        const currentMissing =
          currentStage.docs.filter(
            function (doc) {

              return !existingDocs[
                doc.toUpperCase()
              ];

            }
          );


        /*
         * Nếu giai đoạn hiện tại
         * chưa đủ thì chưa kết luận ngay.
         *
         * Phải kiểm tra xem
         * GIAI ĐOẠN KẾ TIẾP
         * đã có file chưa.
         */

        if (
          currentMissing.length === 0
        ) {

          /*
           * Giai đoạn hiện tại đã đủ.
           *
           * Chuyển sang kiểm tra
           * giai đoạn kế tiếp.
           */

          continue;

        }


        /**************************************************
         * KIỂM TRA GIAI ĐOẠN KẾ TIẾP
         **************************************************/

        const nextStageHasFile =
          nextStage.docs.some(
            function (doc) {

              return !!existingDocs[
                doc.toUpperCase()
              ];

            }
          );


        /*
         * Giai đoạn kế tiếp chưa có file.
         *
         * => Chưa cần cảnh báo.
         */

        if (
          !nextStageHasFile
        ) {

          continue;

        }


        /*
         * Giai đoạn kế tiếp đã có file
         * nhưng giai đoạn hiện tại
         * vẫn thiếu.
         *
         * => PHẢI THÔNG BÁO
         */

        notificationStage =
          currentStage;


        notificationMissingDocs =
          currentMissing;


        break;

      }


      /******************************************************
       * KHÔNG CÓ LỖI
       ******************************************************/

      if (
        !notificationStage
      ) {

        Logger.log(
          'Không cần thông báo: ' +
          orderCode
        );

        return;

      }


      /******************************************************
       * LẤY NGƯỜI THỰC HIỆN
       ******************************************************/

      let updatedBy =
        'Không xác định';


      const changes =
        affectedOrders[
          orderCode
        ].changes || [];


      if (
        changes.length > 0
      ) {

        const lastChange =
          changes[
          changes.length - 1
          ];


        updatedBy =
          lastChange.updatedBy ||
          'Không xác định';

      }


      /******************************************************
       * TYPE
       ******************************************************/

      const type =
        notificationStage.key;


      /******************************************************
       * MISSING DOCS
       ******************************************************/

      const missingDocs =
        notificationMissingDocs.join(
          ', '
        );


      /******************************************************
       * MESSAGE
       ******************************************************/

      const message =
        'Đơn ' +
        orderCode +
        ' đang ở giai đoạn "' +
        notificationStage.label +
        '" nhưng đang thiếu: ' +
        missingDocs +
        '. Đã phát sinh chứng từ của giai đoạn tiếp theo, cần bổ sung đầy đủ chứng từ trước khi tiếp tục.';


      /******************************************************
       * TẠO ROW
       ******************************************************/

      const newRow =
        new Array(
          notiHeaders.length
        ).fill('');


      if (
        notiIndex.id !== undefined
      ) {

        newRow[
          notiIndex.id
        ] =
          Utilities.getUuid();

      }


      if (
        notiIndex.order_code !== undefined
      ) {

        newRow[
          notiIndex.order_code
        ] =
          orderCode;

      }


      if (
        notiIndex.type !== undefined
      ) {

        newRow[
          notiIndex.type
        ] =
          type;

      }


      if (
        notiIndex.missing_docs !== undefined
      ) {

        newRow[
          notiIndex.missing_docs
        ] =
          missingDocs;

      }


      if (
        notiIndex.message !== undefined
      ) {

        newRow[
          notiIndex.message
        ] =
          message;

      }


      if (
        notiIndex.updated_by !== undefined
      ) {

        newRow[
          notiIndex.updated_by
        ] =
          updatedBy;

      }


      if (
        notiIndex.status !== undefined
      ) {

        /*
         * 0 = chưa xử lý
         */

        newRow[
          notiIndex.status
        ] =
          0;

      }


      if (
        notiIndex.created_at !== undefined
      ) {

        newRow[
          notiIndex.created_at
        ] =
          new Date();

      }


      newNotiRows.push(
        newRow
      );


      Logger.log(
        '========================================'
      );

      Logger.log(
        'TẠO NOTIFICATION MỚI'
      );

      Logger.log(
        'Order: ' +
        orderCode
      );

      Logger.log(
        'Giai đoạn: ' +
        notificationStage.label
      );

      Logger.log(
        'Thiếu: ' +
        missingDocs
      );

      Logger.log(
        'Người thực hiện: ' +
        updatedBy
      );

      Logger.log(
        '========================================'
      );

    }
  );


  /**********************************************************
   * 21. GHI LẠI TOÀN BỘ SHEET NOTI
   *
   * Đây chính là phần GHI ĐÈ.
   *
   * Không append notification cũ.
   *
   * Sheet sau khi chạy sẽ phản ánh
   * trạng thái mới nhất.
   **********************************************************/

  /*
   * Xóa toàn bộ nội dung cũ
   */

  notiSheet.clearContents();


  /*
   * Ghi lại header
   */

  notiSheet
    .getRange(
      1,
      1,
      1,
      notiHeaders.length
    )
    .setValues([
      notiHeaders
    ]);


  /*
   * Kết hợp:
   *
   * notification của order không bị ảnh hưởng
   * +
   * notification mới của order bị ảnh hưởng
   */

  const finalNotiRows = [];


  /*
   * Notification cũ
   * của order không bị ảnh hưởng
   */

  remainingRows.forEach(
    function (row) {

      finalNotiRows.push(
        row
      );

    }
  );


  /*
   * Notification mới
   */

  newNotiRows.forEach(
    function (row) {

      finalNotiRows.push(
        row
      );

    }
  );


  /**********************************************************
   * 22. GHI DATA
   **********************************************************/

  if (
    finalNotiRows.length > 0
  ) {

    notiSheet
      .getRange(
        2,
        1,
        finalNotiRows.length,
        notiHeaders.length
      )
      .setValues(
        finalNotiRows
      );


    /*
     * Format created_at
     */

    if (
      notiIndex.created_at !== undefined
    ) {

      notiSheet
        .getRange(
          2,
          notiIndex.created_at + 1,
          finalNotiRows.length,
          1
        )
        .setNumberFormat(
          'dd/MM/yyyy HH:mm:ss'
        );

    }

  }


  /**********************************************************
   * 23. KẾT QUẢ
   **********************************************************/

  Logger.log(
    '========================================'
  );

  Logger.log(
    'HOÀN TẤT CHECK DRIVE AND UPDATE'
  );

  Logger.log(
    'Tổng CHANGE: ' +
    totalChanges
  );

  Logger.log(
    'Order bị ảnh hưởng: ' +
    affectedOrderCodes.length
  );

  Logger.log(
    'Notification mới: ' +
    newNotiRows.length
  );

  Logger.log(
    'Tổng notification hiện tại: ' +
    finalNotiRows.length
  );

  Logger.log(
    '========================================'
  );


  return {

    success: true,

    message:
      'Đã kiểm tra CREATE / DELETE và cập nhật Data Code + Sheet + Notification mới nhất',

    totalChanges:
      totalChanges,

    affectedOrders:
      affectedOrderCodes,

    newNotifications:
      newNotiRows.length,

    totalNotifications:
      finalNotiRows.length,

    updateResult:
      updateResult,

    updatedAt:
      new Date()

  };

} 

function updateAll() {

  /**********************************************************
   * CONFIG / ROOT
   **********************************************************/

  const sourceRoot =
    DriveApp.getFolderById(
      SOURCE_ROOT_ID
    );

  const dataCodeRoot =
    DriveApp.getFolderById(
      DATA_CODE_ID
    );

  const ss =
    SpreadsheetApp.openById(
      STATUS_SHEET_FOLDER
    );

  const sheet =
    ss.getSheets()[0];


  /**********************************************************
   * ĐỌC STATUS CŨ
   *
   * Dùng cho cơ chế SKIP 15 NGÀY.
   *
   * Lưu ý:
   * Chỉ dùng status cũ để quyết định có đồng bộ
   * DATA_GOC → DATA_CODE hay không.
   *
   * KHÔNG dùng status cũ để cập nhật Sheet.
   **********************************************************/

  const oldStatus = {};

  const oldData =
    sheet.getDataRange().getValues();


  if (oldData.length > 1) {

    const headers =
      oldData[0];

    let folderIndex = -1;
    let statusIndex = -1;
    let timeIndex = -1;


    for (
      let i = 0;
      i < headers.length;
      i++
    ) {

      const header =
        String(
          headers[i]
        )
          .trim()
          .toLowerCase();


      if (
        header === 'foldername'
      ) {

        folderIndex = i;

      }


      if (
        header === 'status'
      ) {

        statusIndex = i;

      }


      if (
        header === 'time_update'
      ) {

        timeIndex = i;

      }

    }


    if (
      folderIndex !== -1 &&
      statusIndex !== -1 &&
      timeIndex !== -1
    ) {

      for (
        let i = 1;
        i < oldData.length;
        i++
      ) {

        const orderCode =
          String(
            oldData[i][folderIndex]
          ).trim();


        if (!orderCode) {

          continue;

        }


        oldStatus[orderCode] = {

          status:
            Number(
              oldData[i][statusIndex]
            ),

          timeUpdate:
            oldData[i][timeIndex]

        };

      }

    }

  }


  /**********************************************************
   * 15 NGÀY
   **********************************************************/

  const now =
    new Date();


  const fifteenDaysAgo =
    new Date(
      now.getTime() -
      SKIP_DAYS *
      24 *
      60 *
      60 *
      1000
    );


  /**********************************************************
   * THỐNG KÊ
   **********************************************************/

  let totalSourceFiles = 0;

  let copiedFiles = 0;

  let updatedFiles = 0;

  let skippedFiles = 0;

  let skippedOrders = 0;

  let invalidFiles = 0;


  /**********************************************************
   * SẮP XẾP REQUIRED_DOCS
   *
   * Ví dụ:
   *
   * PHI_TK
   * TK
   *
   * PHI_TK phải đứng trước TK.
   **********************************************************/

  const sortedDocs =
    [...REQUIRED_DOCS].sort(
      function (a, b) {

        return (
          String(b).length -
          String(a).length
        );

      }
    );


  /**********************************************************
   * ========================================================
   * BƯỚC 1
   *
   * DATA GỐC → DATA CODE
   * ========================================================
   **********************************************************/

  Logger.log(
    '================================'
  );

  Logger.log(
    'BƯỚC 1: ĐỒNG BỘ DATA GỐC → DATA CODE'
  );

  Logger.log(
    '================================'
  );


  const documentRoots =
    sourceRoot.getFolders();


  while (
    documentRoots.hasNext()
  ) {

    const documentRoot =
      documentRoots.next();


    const documentRootName =
      documentRoot
        .getName()
        .trim()
        .toUpperCase();


    /******************************************************
     * XÁC ĐỊNH MÃ CHỨNG TỪ
     ******************************************************/

    let documentCode = '';


    for (
      let i = 0;
      i < sortedDocs.length;
      i++
    ) {

      const code =
        String(
          sortedDocs[i]
        )
          .trim()
          .toUpperCase();


      if (
        documentRootName.includes(code)
      ) {

        documentCode =
          code;

        break;

      }

    }


    if (!documentCode) {

      Logger.log(
        'Bỏ qua folder không xác định chứng từ: ' +
        documentRoot.getName()
      );

      continue;

    }


    Logger.log(
      '--------------------------------'
    );

    Logger.log(
      'Folder chứng từ: ' +
      documentRoot.getName()
    );

    Logger.log(
      'Mã chứng từ: ' +
      documentCode
    );


    /******************************************************
     * LẤY FILE TRỰC TIẾP
     ******************************************************/

    const files =
      documentRoot.getFiles();


    while (
      files.hasNext()
    ) {

      const sourceFile =
        files.next();


      totalSourceFiles++;


      const fileName =
        sourceFile.getName();


      const fileNameUpper =
        fileName.toUpperCase();


      /****************************************************
       * XÁC ĐỊNH MÃ ĐƠN
       *
       * Ví dụ:
       *
       * VTF008_PHI_TK108454690300.pdf
       *
       * documentCode = PHI_TK
       *
       * key = _PHI_TK
       *
       * orderCode = VTF008
       ****************************************************/

      const key =
        '_' +
        documentCode;


      const keyIndex =
        fileNameUpper.indexOf(
          key
        );


      if (
        keyIndex === -1
      ) {

        invalidFiles++;


        Logger.log(
          'Không xác định được mã đơn: ' +
          fileName
        );


        continue;

      }


      let orderCode =
        fileName
          .substring(
            0,
            keyIndex
          )
          .trim();


      if (!orderCode) {

        invalidFiles++;


        Logger.log(
          'Mã đơn rỗng: ' +
          fileName
        );


        continue;

      }


      /****************************************************
       * KIỂM TRA CACHE 15 NGÀY
       *
       * CHỈ SKIP VIỆC ĐỒNG BỘ DATA CODE.
       *
       * Không ảnh hưởng tới việc quét lại DATA GỐC
       * ở bước 2.
       ****************************************************/

      const old =
        oldStatus[orderCode];


      if (
        old &&
        old.status === 1 &&
        old.timeUpdate
      ) {

        const oldTime =
          new Date(
            old.timeUpdate
          );


        if (
          !isNaN(
            oldTime.getTime()
          ) &&
          oldTime > fifteenDaysAgo
        ) {

          skippedOrders++;


          Logger.log(
            'Bỏ qua đồng bộ đơn ' +
            orderCode +
            ' - status = 1 và chưa quá ' +
            SKIP_DAYS +
            ' ngày'
          );


          continue;

        }

      }


      /****************************************************
       * TÌM FOLDER MÃ ĐƠN TRONG DATA CODE
       ****************************************************/

      let orderFolder = null;


      const existingFolders =
        dataCodeRoot.getFoldersByName(
          orderCode
        );


      if (
        existingFolders.hasNext()
      ) {

        orderFolder =
          existingFolders.next();

      } else {

        orderFolder =
          dataCodeRoot.createFolder(
            orderCode
          );


        Logger.log(
          'Tạo folder đơn hàng: ' +
          orderCode
        );

      }


      /****************************************************
       * TÌM FILE CÙNG TÊN
       ****************************************************/

      const targetFiles =
        orderFolder.getFilesByName(
          fileName
        );


      let fileExists = false;


      while (
        targetFiles.hasNext()
      ) {

        const targetFile =
          targetFiles.next();


        fileExists = true;


        const sourceTime =
          sourceFile
            .getLastUpdated()
            .getTime();


        const targetTime =
          targetFile
            .getLastUpdated()
            .getTime();


        /**************************************************
         * DATA GỐC MỚI HƠN
         **************************************************/

        if (
          sourceTime >
          targetTime
        ) {

          targetFile.setTrashed(
            true
          );


          sourceFile.makeCopy(
            fileName,
            orderFolder
          );


          updatedFiles++;


          Logger.log(
            'Cập nhật file: ' +
            fileName
          );


        } else {

          skippedFiles++;


          Logger.log(
            'Không thay đổi: ' +
            fileName
          );

        }


        break;

      }


      /****************************************************
       * FILE CHƯA CÓ TRONG DATA CODE
       ****************************************************/

      if (!fileExists) {

        sourceFile.makeCopy(
          fileName,
          orderFolder
        );


        copiedFiles++;


        Logger.log(
          'Copy file mới: ' +
          fileName
        );

      }

    }

  }


  /**********************************************************
   * ========================================================
   * BƯỚC 2
   *
   * QUÉT LẠI TRỰC TIẾP DATA GỐC
   * ĐỂ CẬP NHẬT SHEET
   *
   * CỰC KỲ QUAN TRỌNG:
   *
   * Từ đây trở xuống KHÔNG dùng DATA CODE
   * để xác định status.
   *
   * DATA GỐC = SOURCE OF TRUTH
   * ========================================================
   **********************************************************/

  Logger.log(
    '================================'
  );

  Logger.log(
    'BƯỚC 2: QUÉT LẠI DATA GỐC → SHEET'
  );

  Logger.log(
    '================================'
  );


  const orderMap = {};


  /**********************************************************
   * QUÉT TẤT CẢ FOLDER CHỨNG TỪ TRONG DATA GỐC
   **********************************************************/

  const sourceDocumentRoots =
    sourceRoot.getFolders();


  while (
    sourceDocumentRoots.hasNext()
  ) {

    const documentRoot =
      sourceDocumentRoots.next();


    const documentRootName =
      documentRoot
        .getName()
        .trim()
        .toUpperCase();


    /******************************************************
     * XÁC ĐỊNH MÃ CHỨNG TỪ
     ******************************************************/

    let documentCode = '';


    for (
      let i = 0;
      i < sortedDocs.length;
      i++
    ) {

      const code =
        String(
          sortedDocs[i]
        )
          .trim()
          .toUpperCase();


      if (
        documentRootName.includes(code)
      ) {

        documentCode =
          code;

        break;

      }

    }


    if (!documentCode) {

      Logger.log(
        'Bỏ qua folder khi quét Sheet: ' +
        documentRoot.getName()
      );


      continue;

    }


    Logger.log(
      'Quét lại: ' +
      documentRoot.getName() +
      ' → ' +
      documentCode
    );


    /******************************************************
     * LẤY FILE DATA GỐC
     ******************************************************/

    const files =
      documentRoot.getFiles();


    while (
      files.hasNext()
    ) {

      const file =
        files.next();


      const fileName =
        file.getName();


      const fileNameUpper =
        fileName.toUpperCase();


      /****************************************************
       * TÌM MÃ ĐƠN
       ****************************************************/

      const key =
        '_' +
        documentCode;


      const keyIndex =
        fileNameUpper.indexOf(
          key
        );


      if (
        keyIndex === -1
      ) {

        Logger.log(
          'Không xác định được mã đơn khi quét Sheet: ' +
          fileName
        );


        continue;

      }


      const orderCode =
        fileName
          .substring(
            0,
            keyIndex
          )
          .trim();


      if (!orderCode) {

        continue;

      }


      /****************************************************
       * TẠO OBJECT ĐƠN
       ****************************************************/

      if (
        !orderMap[orderCode]
      ) {

        orderMap[orderCode] = {

          foundDocs: [],

          latestUpdate:
            file.getLastUpdated()

        };

      }


      /****************************************************
       * GHI NHẬN CHỨNG TỪ
       *
       * Một loại chứng từ chỉ tính 1 lần.
       ****************************************************/

      if (
        orderMap[orderCode]
          .foundDocs
          .indexOf(documentCode) === -1
      ) {

        orderMap[orderCode]
          .foundDocs
          .push(documentCode);

      }


      /****************************************************
       * CẬP NHẬT TIME UPDATE
       *
       * Lấy file mới nhất trong DATA GỐC.
       ****************************************************/

      const fileTime =
        file.getLastUpdated();


      if (
        fileTime >
        orderMap[orderCode]
          .latestUpdate
      ) {

        orderMap[orderCode]
          .latestUpdate =
          fileTime;

      }

    }

  }


  /**********************************************************
   * ========================================================
   * BƯỚC 3
   *
   * XÓA SHEET CŨ
   * VÀ TẠO LẠI TRẠNG THÁI MỚI
   * ========================================================
   **********************************************************/

  Logger.log(
    '================================'
  );

  Logger.log(
    'BƯỚC 3: CẬP NHẬT SHEET'
  );

  Logger.log(
    '================================'
  );


  const sheetData = [];


  /**********************************************************
   * XÓA DATA CŨ
   **********************************************************/

  sheet.clearContents();


  /**********************************************************
   * HEADER
   **********************************************************/

  sheet
    .getRange(
      1,
      1,
      1,
      7
    )
    .setValues([[
      'foldername',
      'folder url',
      'requist_docs',
      'total_docs',
      'mis_docs',
      'status',
      'time_update'
    ]]);


  /**********************************************************
   * DANH SÁCH ĐƠN
   **********************************************************/

  const orderCodes =
    Object.keys(
      orderMap
    ).sort();


  /**********************************************************
   * XỬ LÝ TỪNG ĐƠN
   **********************************************************/

  for (
    let orderIndex = 0;
    orderIndex < orderCodes.length;
    orderIndex++
  ) {

    const orderCode =
      orderCodes[orderIndex];


    const orderData =
      orderMap[orderCode];


    const foundDocs =
      orderData.foundDocs;


    /******************************************************
     * TÌM CHỨNG TỪ THIẾU
     ******************************************************/

    const missingDocs =
      REQUIRED_DOCS.filter(
        function (doc) {

          return (
            foundDocs.indexOf(
              doc
            ) === -1
          );

        }
      );


    /******************************************************
     * STATUS
     *
     * 1 = đủ tất cả REQUIRED_DOCS
     * 0 = thiếu ít nhất 1 chứng từ
     ******************************************************/

    const status =
      missingDocs.length === 0
        ? 1
        : 0;


    /******************************************************
     * TÌM FOLDER DATA CODE
     *
     * Chỉ lấy URL.
     *
     * KHÔNG lấy file từ DATA CODE
     * để tính status.
     ******************************************************/

    let folderUrl = '';


    const existingFolders =
      dataCodeRoot.getFoldersByName(
        orderCode
      );


    if (
      existingFolders.hasNext()
    ) {

      const orderFolder =
        existingFolders.next();


      folderUrl =
        orderFolder.getUrl();

    }


    /******************************************************
     * GHI DATA SHEET
     ******************************************************/

    sheetData.push([

      orderCode,

      folderUrl,

      REQUIRED_DOCS.length,

      foundDocs.length,

      missingDocs.join(', '),

      status,

      orderData.latestUpdate

    ]);


    /******************************************************
     * LOG
     ******************************************************/

    Logger.log(
      'Đơn ' +
      orderCode +
      ': ' +
      foundDocs.length +
      '/' +
      REQUIRED_DOCS.length +
      ' | Thiếu: ' +
      missingDocs.join(', ') +
      ' | Status=' +
      status
    );


    /********************************************************
     * ======================================================
     * NOTIFICATION
     *
     * Chỉ tạo khi status = 1
     * ======================================================
     ********************************************************/

    if (
      status === 1
    ) {

      try {

        const notiSS =
          SpreadsheetApp.openById(
            STATUS_SHEET_NOTI
          );


        const notiSheet =
          notiSS.getSheets()[0];


        /****************************************************
         * ĐỌC SHEET NOTI
         ****************************************************/

        const notiData =
          notiSheet
            .getDataRange()
            .getValues();


        let notiHeaders = [];


        if (
          notiData.length > 0
        ) {

          notiHeaders =
            notiData[0];

        }


        /****************************************************
         * TÌM INDEX CỘT
         ****************************************************/

        let idIndex = -1;

        let orderCodeIndex = -1;

        let typeIndex = -1;

        let missingDocsIndex = -1;

        let messageIndex = -1;

        let updatedByIndex = -1;

        let statusIndexNoti = -1;

        let createdAtIndex = -1;


        for (
          let i = 0;
          i < notiHeaders.length;
          i++
        ) {

          const header =
            String(
              notiHeaders[i]
            )
              .trim()
              .toLowerCase();


          if (
            header === 'id'
          ) {

            idIndex = i;

          }


          if (
            header === 'order_code'
          ) {

            orderCodeIndex = i;

          }


          if (
            header === 'type'
          ) {

            typeIndex = i;

          }


          if (
            header === 'missing_docs'
          ) {

            missingDocsIndex = i;

          }


          if (
            header === 'message'
          ) {

            messageIndex = i;

          }


          if (
            header === 'updated_by'
          ) {

            updatedByIndex = i;

          }


          if (
            header === 'status'
          ) {

            statusIndexNoti = i;

          }


          if (
            header === 'created_at'
          ) {

            createdAtIndex = i;

          }

        }


        /****************************************************
         * KIỂM TRA ĐÃ THÔNG BÁO CHƯA
         ****************************************************/

        let alreadyNotified = false;


        if (
          notiData.length > 1 &&
          orderCodeIndex !== -1 &&
          typeIndex !== -1
        ) {

          for (
            let i = 1;
            i < notiData.length;
            i++
          ) {

            const oldOrderCode =
              String(
                notiData[i][orderCodeIndex]
              )
                .trim()
                .toUpperCase();


            const oldType =
              String(
                notiData[i][typeIndex]
              )
                .trim()
                .toUpperCase();


            if (
              oldOrderCode ===
              orderCode.toUpperCase() &&
              oldType ===
              'GIAO_THANH_CONG'
            ) {

              alreadyNotified =
                true;


              break;

            }

          }

        }


        /****************************************************
         * NẾU CHƯA CÓ → TẠO NOTIFICATION
         ****************************************************/

        if (
          !alreadyNotified
        ) {

          /**************************************************
           * TÌM OWNER FILE TRA_CONG
           **************************************************/

          let updatedBy =
            'Không xác định';


          const traCongFolderName =
            '20. TRA_CONG Trả công rỗng cho cảng';


          const sourceRootForNoti =
            DriveApp.getFolderById(
              SOURCE_ROOT_ID
            );


          const rootFolders =
            sourceRootForNoti
              .getFolders();


          let traCongFolder = null;


          while (
            rootFolders.hasNext()
          ) {

            const folder =
              rootFolders.next();


            const folderName =
              folder
                .getName()
                .trim()
                .toUpperCase();


            if (
              folderName ===
              traCongFolderName.toUpperCase()
            ) {

              traCongFolder =
                folder;


              break;

            }

          }


          /**************************************************
           * TÌM FILE TRA_CONG
           **************************************************/

          if (
            traCongFolder
          ) {

            const traCongFiles =
              traCongFolder
                .getFiles();


            const orderPrefix =
              orderCode.toUpperCase() +
              '_TRA_CONG';


            while (
              traCongFiles.hasNext()
            ) {

              const traCongFile =
                traCongFiles.next();


              const fileName =
                traCongFile
                  .getName()
                  .toUpperCase();


              if (
                fileName.startsWith(
                  orderPrefix
                )
              ) {

                try {

                  const owner =
                    traCongFile.getOwner();


                  if (
                    owner
                  ) {

                    updatedBy =
                      owner.getName();


                    if (
                      owner.getEmail()
                    ) {

                      updatedBy +=
                        ' (' +
                        owner.getEmail() +
                        ')';

                    }

                  }

                } catch (
                ownerError
                ) {

                  Logger.log(
                    'Không lấy được owner TRA_CONG: ' +
                    ownerError.message
                  );

                }


                break;

              }

            }

          }


          /**************************************************
           * TẠO ID
           **************************************************/

          const notificationId =
            'NOTI_' +
            orderCode +
            '_GIAO_THANH_CONG_' +
            new Date().getTime();


          /**************************************************
           * MESSAGE
           **************************************************/

          const message =
            'Đơn hàng ' +
            orderCode +
            ' đã giao hàng thành công';


          /**************************************************
           * STATUS NOTIFICATION
           *
           * 0 = chưa xử lý
           **************************************************/

          const notiStatus = 0;


          /**************************************************
           * CREATED AT
           **************************************************/

          const createdAt =
            new Date();


          /**************************************************
           * TẠO ROW
           **************************************************/

          const newRow =
            new Array(
              notiHeaders.length
            ).fill('');


          if (
            idIndex !== -1
          ) {

            newRow[idIndex] =
              notificationId;

          }


          if (
            orderCodeIndex !== -1
          ) {

            newRow[orderCodeIndex] =
              orderCode;

          }


          if (
            typeIndex !== -1
          ) {

            newRow[typeIndex] =
              'GIAO_THANH_CONG';

          }


          if (
            missingDocsIndex !== -1
          ) {

            newRow[missingDocsIndex] =
              '';

          }


          if (
            messageIndex !== -1
          ) {

            newRow[messageIndex] =
              message;

          }


          if (
            updatedByIndex !== -1
          ) {

            newRow[updatedByIndex] =
              updatedBy;

          }


          if (
            statusIndexNoti !== -1
          ) {

            newRow[statusIndexNoti] =
              notiStatus;

          }


          if (
            createdAtIndex !== -1
          ) {

            newRow[createdAtIndex] =
              createdAt;

          }


          /**************************************************
           * GHI NOTIFICATION
           **************************************************/

          notiSheet.appendRow(
            newRow
          );


          Logger.log(
            '================================'
          );


          Logger.log(
            'TẠO THÔNG BÁO GIAO THÀNH CÔNG'
          );


          Logger.log(
            'Đơn hàng: ' +
            orderCode
          );


          Logger.log(
            'Người thực hiện: ' +
            updatedBy
          );


          Logger.log(
            'Message: ' +
            message
          );


          Logger.log(
            '================================'
          );


        } else {

          Logger.log(
            'Đã có thông báo giao thành công cho ' +
            orderCode +
            ' → không ghi trùng'
          );

        }


      } catch (
      notiError
      ) {

        Logger.log(
          'LỖI GHI NOTI: ' +
          notiError.message
        );

      }

    }

  }


  /**********************************************************
   * ========================================================
   * GHI SHEET
   * ========================================================
   **********************************************************/

  if (
    sheetData.length > 0
  ) {

    sheet
      .getRange(
        2,
        1,
        sheetData.length,
        7
      )
      .setValues(
        sheetData
      );

  }


  /**********************************************************
   * FORMAT TIME
   **********************************************************/

  if (
    sheetData.length > 0
  ) {

    sheet
      .getRange(
        2,
        7,
        sheetData.length,
        1
      )
      .setNumberFormat(
        'dd/MM/yyyy HH:mm:ss'
      );

  }


  /**********************************************************
   * ========================================================
   * KẾT QUẢ
   * ========================================================
   **********************************************************/

  const result = {

    success: true,

    message:
      'Đã đồng bộ Data Code và quét lại Data Gốc để cập nhật Sheet',

    totalSourceFiles:
      totalSourceFiles,

    copiedFiles:
      copiedFiles,

    updatedFiles:
      updatedFiles,

    skippedFiles:
      skippedFiles,

    skippedOrders:
      skippedOrders,

    invalidFiles:
      invalidFiles,

    totalOrders:
      sheetData.length,

    updatedAt:
      new Date()

  };


  /**********************************************************
   * LOG KẾT QUẢ
   **********************************************************/

  Logger.log(
    '================================'
  );


  Logger.log(
    JSON.stringify(
      result,
      null,
      2
    )
  );


  Logger.log(
    'HOÀN TẤT'
  );


  return result;

}