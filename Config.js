/************************************************************
 * CONFIG
 ************************************************************/

const SOURCE_ROOT_ID =
  '1crv9Z_mDqENNymY446Sv9i1shGZHoqDz';

const DATA_CODE_ID =
  '11M7gfDgQPvKwY9ZEGdWKSAnqB77yZw1N';

const STATUS_SHEET_FOLDER =
  '1TXXY0_Al3vBBFEs8F-kicB-whu89XB8R';

const STATUS_SHEET_SUMMARY =
  '1RofuhyiZqF0jTjTiL14ukwQumM8IhvAO';

const STATUS_SHEET_NOTI =
  '1zKVL94c3vXBfFQ2HWyzDIYdj2h2Qd5qfV9-sElM23m4';

const DATA_COMPLETE = '1fyhVYmOiJQO62YNtBXGfkQXLs8loleg7';

const SKIP_DAYS = 15;


/************************************************************
 * REQUIRED DOCUMENTS
 ************************************************************/

const REQUIRED_DOCS = [
  'PI',
  'INV',
  'BL',
  'PKL',
  'CO',
  'HC',
  'DON_KD',
  'TK',
  'BB_LM',
  'PHI_TK',
  'THUE_NK',
  '15B',
  'QDTQ',
  'MV',
  'TRA_CONG'
];


/**
 * Sắp xếp để PHI_TK được kiểm tra
 * trước TK.
 */
const SORTED_DOCS = [
  ...REQUIRED_DOCS
].sort(function(a, b) {
  return String(b).length -
         String(a).length;
});


/************************************************************
 * XNK STAGES
 ************************************************************/

const STAGES = [

  {
    key: 'GIAI_DOAN_1',
    stage: 1,
    label: 'Lên đơn hàng',
    docs: ['PI']
  },

  {
    key: 'GIAI_DOAN_2',
    stage: 2,
    label: 'Đang vận chuyển biển',
    docs: [
      'INV',
      'PKL',
      'BL',
      'CO',
      'HC'
    ]
  },

  {
    key: 'GIAI_DOAN_3',
    stage: 3,
    label: 'Đã đến cảng',
    docs: [
      'DON_KD',
      'AN'
    ]
  },

  {
    key: 'GIAI_DOAN_4',
    stage: 4,
    label: 'Nộp tờ khai',
    docs: [
      'BB_LM',
      'PHI_TK',
      'THUE_NK'
    ]
  },

  {
    key: 'GIAI_DOAN_5',
    stage: 5,
    label: 'Mẫu 15B',
    docs: [
      '15B'
    ]
  },

  {
    key: 'GIAI_DOAN_6',
    stage: 6,
    label: 'Thông quan',
    docs: [
      'QDTQ',
      'MV'
    ]
  },

  {
    key: 'GIAI_DOAN_7',
    stage: 7,
    label: 'Giao hàng thành công',
    docs: [
      'TRA_CONG'
    ]
  }

];