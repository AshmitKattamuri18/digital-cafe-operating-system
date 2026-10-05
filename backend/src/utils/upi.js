const QRCode = require('qrcode');

function buildUpiUri({
  vpa,
  payeeName,
  amount,
  transactionId,
}) {
  const params = new URLSearchParams({
    pa: vpa,
    pn: payeeName,
    am: Number(amount).toFixed(2),
    cu: 'INR',
  });

  if (transactionId) {
    const qrTransactionId = transactionId.replace(/[^A-Za-z0-9]/g, '').slice(0, 35);
    params.set('tr', qrTransactionId);
  }

  return `upi://pay?${params.toString()}`;
}

async function generateUpiQrCode(options) {
  const upiUri = buildUpiUri(options);

  const qrDataUrl = await QRCode.toDataURL(upiUri, {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 300,
  });

  return {
    upiUri,
    qrDataUrl,
  };
}

module.exports = {
  buildUpiUri,
  generateUpiQrCode,
};
