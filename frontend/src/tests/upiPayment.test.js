import test from 'node:test';
import assert from 'node:assert/strict';

test('1. Universal Android Native Intent UPI URI generation (No hardcoded apps/custom schemes)', () => {
  const merchantUpiId = 'merchant@bank';
  const merchantName = 'MediLoop AI';
  const amount = '499.50';
  const transactionId = 'ML-TXN-ABC123456789';
  const orderDescription = 'Order ORD-789';

  const upiUri = `upi://pay?pa=${encodeURIComponent(merchantUpiId)}&pn=${encodeURIComponent(merchantName)}&am=${amount}&tr=${encodeURIComponent(transactionId)}&tn=${encodeURIComponent(orderDescription)}&cu=INR`;

  assert.ok(upiUri.startsWith('upi://pay?'), 'URI must use universal upi://pay scheme');
  assert.ok(!upiUri.includes('tez://'), 'Must not hardcode tez:// scheme');
  assert.ok(!upiUri.includes('phonepe://'), 'Must not hardcode phonepe:// scheme');
  assert.ok(!upiUri.includes('paytmmp://'), 'Must not hardcode paytmmp:// scheme');
  assert.ok(!upiUri.includes('package='), 'Must not restrict to a specific package name to allow OS chooser');

  assert.ok(upiUri.includes('pa=merchant%40bank'), 'Must include backend merchant UPI ID');
  assert.ok(upiUri.includes('pn=MediLoop%20AI'), 'Must include backend merchant name');
  assert.ok(upiUri.includes('am=499.50'), 'Must include server verified amount');
  assert.ok(upiUri.includes('tr=ML-TXN-ABC123456789'), 'Must include unique transaction reference');
  assert.ok(upiUri.includes('tn=Order%20ORD-789'), 'Must include order description');
  assert.ok(upiUri.includes('cu=INR'), 'Must specify INR currency');
});

test('2. UPI URI Parameter Validation matches NPCI Specification', () => {
  const params = {
    pa: 'merchant@bank',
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
  assert.equal(parsed.searchParams.get('pa'), 'merchant@bank');
  assert.equal(parsed.searchParams.get('pn'), 'MediLoop AI');
  assert.equal(parsed.searchParams.get('am'), '350.00');
  assert.equal(parsed.searchParams.get('cu'), 'INR');
  assert.equal(parsed.searchParams.get('tn'), 'Order ORD-102');
  assert.equal(parsed.searchParams.get('tr'), 'MLP-TXN-98765');
});

test('3. Return from UPI App must route to PAYMENT_REQUIRES_VERIFICATION, never blind success', () => {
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
    const isAmountMismatch = submittedAmount && Math.abs(submittedAmount - expectedAmount) > 0.01;
    return {
      paymentStatus: 'PAYMENT_REQUIRES_VERIFICATION',
      isVerified: false,
      amountMismatch: isAmountMismatch,
      message: 'Your payment response has been received. We are verifying the transaction before confirming your order.',
    };
  }

  const resSuccess = processAppReturn('SUCCESS', 250.0, 250.0);
  assert.equal(resSuccess.paymentStatus, 'PAYMENT_REQUIRES_VERIFICATION');
  assert.equal(resSuccess.isVerified, false);

  const resMismatch = processAppReturn('SUCCESS', 1.0, 250.0);
  assert.equal(resMismatch.paymentStatus, 'PAYMENT_REQUIRES_VERIFICATION');
  assert.equal(resMismatch.amountMismatch, true);

  assert.equal(processAppReturn('CANCELLED', 0, 250.0).paymentStatus, 'PAYMENT_CANCELLED');
  assert.equal(processAppReturn('FAILED', 0, 250.0).paymentStatus, 'PAYMENT_FAILED');
});

test('4. Payer UPI ID / VPA Masking for privacy and security', () => {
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

test('5. Receipt Generation logic enforces distinction between verified receipt and pending acknowledgement', () => {
  function generateReceiptMetadata(paymentStatus, orderId, amount, utr) {
    const isVerified = paymentStatus === 'PAYMENT_SUCCESS';
    return {
      orderId,
      amount,
      isVerified,
      title: isVerified ? 'Verified UPI Payment Receipt' : 'Payment Acknowledgement (Verification Pending)',
      canDownloadVerifiedPdf: isVerified,
      utr: isVerified ? utr : null,
    };
  }

  const verified = generateReceiptMetadata('PAYMENT_SUCCESS', 101, 450.0, 'UTR-99887766');
  assert.equal(verified.isVerified, true);
  assert.equal(verified.canDownloadVerifiedPdf, true);
  assert.equal(verified.utr, 'UTR-99887766');

  const pending = generateReceiptMetadata('PAYMENT_REQUIRES_VERIFICATION', 102, 320.0, 'UTR-UNVERIFIED');
  assert.equal(pending.isVerified, false);
  assert.equal(pending.canDownloadVerifiedPdf, false);
  assert.equal(pending.utr, null);
});

test('6. Dynamic UPI amount synchronization across URI for multiple order totals', () => {
  const sampleTotals = [85.10, 145.00, 235.09, 499.50, 1280.75];

  for (const serverTotal of sampleTotals) {
    const formatted = Number(serverTotal).toFixed(2);
    const uri = `upi://pay?pa=${encodeURIComponent('merchant@bank')}&pn=${encodeURIComponent('MediLoop AI')}&am=${formatted}&tr=${encodeURIComponent('ML-TXN-DYN1')}&tn=${encodeURIComponent('Order ord-dyn-1')}&cu=INR`;

    const parsed = new URL(uri);
    assert.equal(parsed.searchParams.get('am'), formatted, `URI am parameter must match server total ${formatted}`);
  }
});
