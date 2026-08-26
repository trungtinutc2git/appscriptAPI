function getFolderById(folderId) {

  return DriveApp.getFolderById(
    folderId
  );

}


function getFolderDataById(folderId) {

  try {

    const folder =
      getFolderById(folderId);

    const subFolders =
      folder.getFolders();

    const files =
      folder.getFiles();

    const subFolderList = [];
    const fileList = [];


    while (subFolders.hasNext()) {

      const item = subFolders.next();

      subFolderList.push({
        id: item.getId(),
        name: item.getName()
      });

    }


    while (files.hasNext()) {

      const item = files.next();

      fileList.push({
        id: item.getId(),
        name: item.getName(),
        mimeType: item.getMimeType()
      });

    }


    return {
      success: true,
      folderId: folderId,
      folderName: folder.getName(),
      url: folder.getUrl(),
      totalSubFolders: subFolderList.length,
      totalFiles: fileList.length,
      subFolders: subFolderList,
      files: fileList
    };

  } catch (error) {

    return {
      success: false,
      message: error.message
    };

  }

}


function getFolderRoot() {

  return getFolderDataById(
    SOURCE_ROOT_ID
  );

}


function getFolderCode() {

  return getFolderDataById(
    DATA_CODE_ID
  );
}


function getPIFiles() {

  try {

    const sourceRoot =
      DriveApp.getFolderById(
        SOURCE_ROOT_ID
      );

    const folders =
      sourceRoot.getFolders();

    let piFolder = null;


    while (folders.hasNext()) {

      const folder = folders.next();

      const folderName =
        folder.getName()
          .trim()
          .toUpperCase();


      if (folderName === '01. PI HỢP ĐỒNG MUA') {

        piFolder = folder;
        break;

      }

    }


    if (!piFolder) {

      Logger.log('Không tìm thấy folder 01. PI Hợp đồng mua');

      return {
        success: false,
        message: 'Không tìm thấy folder 01. PI Hợp đồng mua'
      };

    }


    Logger.log(
      'Đã tìm thấy folder: ' +
      piFolder.getName()
    );

    Logger.log(
      'Folder ID: ' +
      piFolder.getId()
    );


    const files = piFolder.getFiles();
    const result = [];


    while (files.hasNext()) {

      const file = files.next();

      const owner = file.getOwner();

      const data = {
        fileId: file.getId(),
        fileName: file.getName(),
        fileUrl: file.getUrl(),
        createdTime: file.getDateCreated(),
        updatedTime: file.getLastUpdated(),
        ownerEmail: owner ? owner.getEmail() : null,
        ownerName: owner ? owner.getName() : null
      };

      result.push(data);

      Logger.log(
        'File: ' + file.getName()
      );

      Logger.log(
        'Owner: ' +
        data.ownerName +
        ' - ' +
        data.ownerEmail
      );

    }


    const response = {
      success: true,
      folderName: piFolder.getName(),
      folderId: piFolder.getId(),
      folderUrl: piFolder.getUrl(),
      totalFiles: result.length,
      files: result
    };

    Logger.log(
      JSON.stringify(
        response,
        null,
        2
      )
    );

    return response;

  } catch (error) {

    return {
      success: false,
      message: error.message
    };

  }

}


/**
 * Lấy toàn bộ chứng từ của một order đã được lưu trữ trong DATA_COMPLETE.
 */
function getArchivedDocuments(orderCode) {
  try {
    const code = String(orderCode || '').trim().toUpperCase();
    if (!code) {
      return {
        success: false,
        message: 'Thiếu orderCode'
      };
    }

    const completeRoot = DriveApp.getFolderById(DATA_COMPLETE);
    const folders = completeRoot.getFoldersByName(code);

    if (!folders.hasNext()) {
      return {
        success: false,
        archived: false,
        orderCode: code,
        message: 'Không tìm thấy hồ sơ lưu trữ của order'
      };
    }

    const folder = folders.next();
    const files = folder.getFiles();
    const result = [];

    while (files.hasNext()) {
      const file = files.next();
      result.push({
        fileId: file.getId(),
        fileName: file.getName(),
        fileUrl: file.getUrl(),
        mimeType: file.getMimeType(),
        createdTime: file.getDateCreated(),
        updatedTime: file.getLastUpdated()
      });
    }

    return {
      success: true,
      archived: true,
      orderCode: code,
      folderId: folder.getId(),
      folderName: folder.getName(),
      folderUrl: folder.getUrl(),
      totalFiles: result.length,
      files: result
    };
  } catch (error) {
    return {
      success: false,
      message: error.message
    };
  }
}
