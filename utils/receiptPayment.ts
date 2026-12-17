import qrcode from 'qrcode-generator';

export const receiptBank = {
  name: 'Vietcombank',
  bin: '970436',
  account: '0071001201304',
  holder: 'LE TRUNG BICH THAO',
  branch: 'PGD Đồng Khởi',
};

const field = (id: string, value: string) => `${id}${String(value.length).padStart(2, '0')}${value}`;

function crc16(payload: string) {
  let crc = 0xffff;
  for (const char of payload) {
    crc ^= char.charCodeAt(0) << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = ((crc << 1) ^ (crc & 0x8000 ? 0x1021 : 0)) & 0xffff;
    }
  }
  return crc.toString(16).padStart(4, '0').toUpperCase();
}

export function createReceiptPaymentQr(amount: number, invoiceCode: string) {
  // A zero, fractional or invalid VND amount must never become an open-amount transfer.
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 9_999_999_999_999
    || !/^[A-Z0-9-]{1,12}$/.test(invoiceCode)) return null;

  const beneficiary = field('00', receiptBank.bin) + field('01', receiptBank.account);
  const accountTemplate = field('00', 'A000000727') + field('01', beneficiary) + field('02', 'QRIBFTTA');
  const payload = field('00', '01') + field('01', '12') + field('38', accountTemplate)
    + field('53', '704') + field('54', String(amount)) + field('58', 'VN')
    + field('62', field('08', `HD ${invoiceCode}`)) + '6304';

  const qr = qrcode(0, 'M');
  qr.addData(payload + crc16(payload), 'Alphanumeric');
  qr.make();
  const modulePixels = 6;
  return qr.createDataURL(modulePixels, 4 * modulePixels);
}
