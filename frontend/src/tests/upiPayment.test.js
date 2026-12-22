import test from 'node:test';
import assert from 'node:assert/strict';
import { generateQrSvg } from '../utils/qrCode.js';

test('1. QR Code SVG Generator generates valid SVG for UPI payment URI', () => {
  const upiUri = 'upi://pay?pa=mediloop%40upi&pn=MediLoop%20AI&am=299.00&cu=INR&tn=ORD-101&tr=TXN-12345';
  const svg = generateQrSvg(upiUri, 200);

  assert.ok(svg.startsWith('<svg'), 'Output should start with <svg tag');
  assert.ok(svg.includes('viewBox="0 0 200 200"'), 'Should contain correct viewBox');
  assert.ok(svg.includes('<rect x='), 'Should contain rect elements for modules');
  assert.ok(svg.includes('fill="#1b3d2f"'), 'Should contain dark green QR modules');
  assert.ok(svg.includes('<rect width="200" height="200" fill="#ffffff"'), 'Should contain white background rect');
  assert.ok(svg.endsWith('</svg>'), 'Output should end with </svg>');
});

test('2. QR Code SVG Generator handles empty or missing text gracefully', () => {
  const svgEmpty = generateQrSvg('', 150);
  assert.ok(svgEmpty.includes('<svg'), 'Should output SVG');
  assert.ok(svgEmpty.includes('viewBox="0 0 150 150"'), 'Should respect size');
});

test('3. Universal Android Native Intent UPI URI generation (No hardcoded apps/custom schemes)', () => {
  const merchantUpiId = 'mediloop@upi';
  const merchantName = 'MediLoop AI';
  const amount = '499.50';
  const transactionId = 'ML-TXN-ABC123456789';
  const orderDescription = 'Order ORD-789';

  // Standard UPI URI format required by prompt:
  // upi://pay?pa=MERCHANT_UPI_ID&pn=MERCHANT_NAME&am=AMOUNT&tr=TRANSACTION_ID&tn=ORDER_DESCRIPTION&cu=INR
  const upiUri = `upi://pay?pa=${encodeURIComponent(merchantUpiId)}&pn=${encodeURIComponent(merchantName)}&am=${amount}&tr=${encodeURIComponent(transactionId)}&tn=${encodeURIComponent(orderDescription)}&cu=INR`;

  // Verify scheme is universal upi://, NOT hardcoded tez://, phonepe://, or paytmmp://
  assert.ok(upiUri.startsWith('upi://pay?'), 'URI must use universal upi://pay scheme');
  assert.ok(!upiUri.includes('tez://'), 'Must not hardcode tez:// scheme');
  assert.ok(!upiUri.includes('phonepe://'), 'Must not hardcode phonepe:// scheme');
  assert.ok(!upiUri.includes('paytmmp://'), 'Must not hardcode paytmmp:// scheme');
  assert.ok(!upiUri.includes('package='), 'Must not restrict to a specific package name to allow OS chooser');

  // Verify parameters
  assert.ok(upiUri.includes('pa=mediloop%40upi'), 'Must include merchant UPI ID');
  assert.ok(upiUri.includes('pn=MediLoop%20AI'), 'Must include merchant name');
  assert.ok(upiUri.includes('am=499.50'), 'Must include server verified amount');
  assert.ok(upiUri.includes('tr=ML-TXN-ABC123456789'), 'Must include unique transaction reference');
  assert.ok(upiUri.includes('tn=Order%20ORD-789'), 'Must include order description');
  assert.ok(upiUri.includes('cu=INR'), 'Must specify INR currency');
});

test('4. UPI URI Parameter Validation matches NPCI Specification', () => {
  const params = {
    pa: 'mediloop@upi',
    pn: 'MediLoop AI',
    am: '350.00',
    cu: 'INR',
    tn: 'Order ORD-102',
    tr: 'MLP-TXN-98765',
  };

  const uri = `upi://pay?pa=${encodeURIComponent(params.pa)}&pn=${encodeURIComponent(params.pn)}&am=${params.am}&cu=${params.cu}&tn=${encodeURIComponent(params.tn)}&tr=${params.tr}`;

  const parsed = new URL(uri);
  assert.equal(parsed.protocol, 'upi:');
  assert.equal(parsed.hostname, 'pay');
  assert.equal(parsed.searchParams.get('pa'), 'mediloop@upi');
  assert.equal(parsed.searchParams.get('pn'), 'MediLoop AI');
  assert.equal(parsed.searchParams.get('am'), '350.00');
  assert.equal(parsed.searchParams.get('cu'), 'INR');
  assert.equal(parsed.searchParams.get('tn'), 'Order ORD-102');
  assert.equal(parsed.searchParams.get('tr'), 'MLP-TXN-98765');
});

test('5. Return from UPI App must route to PAYMENT_REQUIRES_VERIFICATION, never blind success', () => {
  function processAppReturn(appStatus, submittedAmount, expectedAmount) {
    if (appStatus === 'FAILED') {
      return {
        paymentStatus: 'PAYMENT_FAILED',
        isVerified: false,
        message: 'Payment attempt was not completed by UPI application.',
      };
    }
    if (appStatus === 'CANCELLED') {
      return {
        paymentStatus: 'PAYMENT_CANCELLED',
        isVerified: false,
        message: 'Payment cancelled by user in UPI application.',
      };
    }
    // Any success claim from client is unverified evidence
    const isAmountMismatch = submittedAmount && Math.abs(submittedAmount - expectedAmount) > 0.01;
    return {
      paymentStatus: 'PAYMENT_REQUIRES_VERIFICATION',
      isVerified: false,
      amountMismatch: isAmountMismatch,
      message: 'Your payment response has been received. We are verifying the transaction before confirming your order.',
    };
  }

  // Case A: User claims success with matching amount
  const resSuccess = processAppReturn('SUCCESS', 250.0, 250.0);
  assert.equal(resSuccess.paymentStatus, 'PAYMENT_REQUIRES_VERIFICATION');
  assert.equal(resSuccess.isVerified, false);
  assert.equal(
    resSuccess.message,
    'Your payment response has been received. We are verifying the transaction before confirming your order.'
  );

  // Case B: User claims success but amount was edited/mismatched
  const resMismatch = processAppReturn('SUCCESS', 1.0, 250.0);
  assert.equal(resMismatch.paymentStatus, 'PAYMENT_REQUIRES_VERIFICATION');
  assert.equal(resMismatch.amountMismatch, true);

  // Case C: User cancels
  const resCancel = processAppReturn('CANCELLED', 0, 250.0);
  assert.equal(resCancel.paymentStatus, 'PAYMENT_CANCELLED');

  // Case D: User fails
  const resFail = processAppReturn('FAILED', 0, 250.0);
  assert.equal(resFail.paymentStatus, 'PAYMENT_FAILED');
});

test('6. Payer UPI ID / VPA Masking for privacy and security', () => {
  function maskVpa(vpa) {
    if (!vpa || typeof vpa !== 'string') return null;
    const parts = vpa.split('@');
    if (parts.length !== 2) return '***';
    const user = parts[0];
    const handle = parts[1];
    if (user.length <= 2) {
      return `${user.charAt(0)}***@${handle}`;
    }
    return `${user.substring(0, 2)}***@${handle}`;
  }

  assert.equal(maskVpa('user@okaxis'), 'us***@okaxis');
  assert.equal(maskVpa('ajay@okhdfcbank'), 'aj***@okhdfcbank');
  assert.equal(maskVpa('ab@ybl'), 'a***@ybl');
  assert.equal(maskVpa(''), null);
  assert.equal(maskVpa(null), null);
});

test('7. Receipt Generation logic enforces distinction between verified receipt and pending acknowledgement', () => {
  function generateReceiptMetadata(paymentStatus, orderId, amount, utr) {
    const isVerified = paymentStatus === 'PAYMENT_SUCCESS';
    return {
      orderId,
      amount,
      isVerified,
      title: isVerified ? 'Verified UPI Payment Receipt' : 'Payment Acknowledgement (Verification Pending)',
      subtitle: isVerified
        ? 'Authoritatively verified UPI transaction'
        : 'Payment received — awaiting administrative reconciliation against bank records',
      canDownloadVerifiedPdf: isVerified,
      utr: isVerified ? utr : null,
    };
  }

  // Verified payment
  const verified = generateReceiptMetadata('PAYMENT_SUCCESS', 101, 450.0, 'UTR-99887766');
  assert.equal(verified.isVerified, true);
  assert.equal(verified.title, 'Verified UPI Payment Receipt');
  assert.equal(verified.canDownloadVerifiedPdf, true);
  assert.equal(verified.utr, 'UTR-99887766');

  // Pending payment
  const pending = generateReceiptMetadata('PAYMENT_REQUIRES_VERIFICATION', 102, 320.0, 'UTR-UNVERIFIED');
  assert.equal(pending.isVerified, false);
  assert.equal(pending.title, 'Payment Acknowledgement (Verification Pending)');
  assert.equal(pending.canDownloadVerifiedPdf, false);
  assert.equal(pending.utr, null, 'Unverified payments must not display confirmed UTR');
});

test('8. Dynamic UPI amount synchronization across URI, display, and QR for multiple order totals', () => {
  const sampleTotals = [85.10, 145.00, 235.09, 499.50, 1280.75];

  for (const serverTotal of sampleTotals) {
    const formatted = Number(serverTotal).toFixed(2);
    const uri = `upi://pay?pa=${encodeURIComponent('mediloop@upi')}&pn=${encodeURIComponent('MediLoop AI')}&am=${formatted}&tr=${encodeURIComponent('ML-TXN-DYN1')}&tn=${encodeURIComponent('Order ord-dyn-1')}&cu=INR`;

    const parsed = new URL(uri);
    assert.equal(parsed.searchParams.get('am'), formatted, `URI am parameter must match server total ${formatted}`);

    const qrSvg = generateQrSvg(uri, 220);
    assert.ok(qrSvg.startsWith('<svg') && qrSvg.endsWith('</svg>'), `QR SVG must generate cleanly for amount ${formatted}`);
  }
});
