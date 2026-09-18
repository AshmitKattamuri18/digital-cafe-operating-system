// Payment business logic. Handles payment initiation, verification, and
// table release after successful payment. Client-supplied amounts are
// never trusted — everything is derived from the authoritative Bill.total.

const prisma = require('../config/db');
const AppError = require('../utils/AppError');
const { SOCKET_EVENTS } = require('../sockets/events');
const { emitToKitchen, emitToOwner, emitToSession } = require('../sockets/emitters');

// --- money helpers (paise integers) ---------------------------------------
const toPaise = (decimal) => Math.round(Number(decimal) * 100);
const paiseToRupees = (paise) => paise / 100;

// --- payment initiation ----------------------------------------------------

async function initiatePayment({ sessionToken, method, providerReference }) {
  // Resolve session and bill
  const session = await prisma.diningSession.findUnique({
    where: { sessionToken },
    include: {
      table: { select: { id: true, tableNumber: true, status: true } },
      bills: {
        where: { status: { not: 'CANCELLED' } },
        orderBy: { generatedAt: 'desc' },
        take: 1,
      },
    },
  });

  if (!session) {
    throw new AppError('Invalid dining session.', 404);
  }

  if (session.status !== 'COMPLETED') {
    throw new AppError(
      `Cannot initiate payment for ${session.status} session. Bill must be finalized first.`,
      409,
      { code: 'SESSION_NOT_COMPLETED' }
    );
  }

  const bill = session.bills[0];
  if (!bill) {
    throw new AppError('No finalized bill found for this session.', 409, {
      code: 'BILL_NOT_FOUND',
    });
  }

  if (bill.status === 'PAID') {
    throw new AppError('Bill is already paid.', 409, { code: 'BILL_ALREADY_PAID' });
  }

  // Check for existing PENDING payment to prevent duplicates
  const existingPending = await prisma.payment.findFirst({
    where: { billId: bill.id, status: { in: ['PENDING', 'INITIATED'] } },
  });

  if (existingPending) {
    // Return existing pending payment for idempotency
    return {
      paymentId: existingPending.id,
      billId: bill.id,
      amount: Number(existingPending.amount),
      method: existingPending.method,
      status: existingPending.status,
      providerReference: existingPending.providerReference,
      initiatedAt: existingPending.initiatedAt,
      message: 'Existing pending payment returned.',
    };
  }

  // Create payment with amount from Bill (never trust client)
  const amountPaise = toPaise(bill.total);

  const payment = await prisma.payment.create({
    data: {
      billId: bill.id,
      amount: paiseToRupees(amountPaise),
      method: method || 'UPI', // default to UPI
      status: 'PENDING',
      providerReference: providerReference || null,
    },
  });

  // Emit after commit
  try {
    emitToSession(session.sessionToken, SOCKET_EVENTS.PAYMENT_INITIATED, {
      paymentId: payment.id,
      billId: bill.id,
      amount: Number(payment.amount),
      method: payment.method,
      status: payment.status,
      sessionToken: session.sessionToken,
      tableNumber: session.table?.tableNumber,
    });
    emitToKitchen(SOCKET_EVENTS.PAYMENT_INITIATED, {
      paymentId: payment.id,
      billId: bill.id,
      amount: Number(payment.amount),
      method: payment.method,
      status: payment.status,
      tableNumber: session.table?.tableNumber,
    });
    emitToOwner(SOCKET_EVENTS.PAYMENT_INITIATED, {
      paymentId: payment.id,
      billId: bill.id,
      amount: Number(payment.amount),
      method: payment.method,
      status: payment.status,
      tableNumber: session.table?.tableNumber,
    });
  } catch (err) {
    console.error('[socket emit] payment initiated:', err.message);
  }

  return {
    paymentId: payment.id,
    billId: bill.id,
    amount: Number(payment.amount),
    method: payment.method,
    status: payment.status,
    providerReference: payment.providerReference,
    initiatedAt: payment.initiatedAt,
    message: 'Payment initiated.',
  };
}

// --- payment verification --------------------------------------------------

async function verifyPayment({ sessionToken, transactionId, verifiedBy = 'development' }) {
  // Use a transaction for atomic payment + bill + table state changes
  let result = null;

  try {
    await prisma.$transaction(async (tx) => {
      // Resolve session and bill inside transaction
      const session = await tx.diningSession.findUnique({
        where: { sessionToken },
        include: {
          table: { select: { id: true, tableNumber: true, status: true } },
          bills: {
            where: { status: { not: 'CANCELLED' } },
            orderBy: { generatedAt: 'desc' },
            take: 1,
          },
        },
      });

      if (!session) {
        throw new AppError('Invalid dining session.', 404);
      }

      const bill = session.bills[0];
      if (!bill) {
        throw new AppError('No finalized bill found for this session.', 409, {
          code: 'BILL_NOT_FOUND',
        });
      }

      // Find the payment for this bill.
      // Always find the PENDING payment first, then optionally verify transactionId.
      // This allows verification with or without a pre-set transactionId.
      let payment = await tx.payment.findFirst({
        where: { billId: bill.id, status: 'PENDING' },
        orderBy: { initiatedAt: 'desc' },
      });

      if (!payment) {
        throw new AppError('No pending payment found for this bill.', 404, {
          code: 'PAYMENT_NOT_FOUND',
        });
      }

      // If a transactionId was provided, verify it matches the pending payment.
      // This prevents verifying a different pending payment with a mismatched ID.
      if (transactionId && payment.transactionId && payment.transactionId !== transactionId) {
        throw new AppError('Transaction ID mismatch for this bill.', 409, {
          code: 'TRANSACTION_ID_MISMATCH',
        });
      }

      // Check if already successfully paid (idempotency for repeated verification)
      if (payment.status === 'SUCCESSFUL') {
        result = {
          paymentId: payment.id,
          billId: bill.id,
          amount: Number(payment.amount),
          status: payment.status,
          transactionId: payment.transactionId,
          completedAt: payment.completedAt,
          message: 'Payment already verified.',
        };
        return;
      }

      // Development-safe verification
      // In production, this would call a real UPI gateway
      // For development, we accept verification but log it clearly
      const isDevelopment = process.env.NODE_ENV !== 'production';

      if (isDevelopment) {
        console.log('[DEVELOPMENT MODE] Payment verification simulated.', {
          paymentId: payment.id,
          billId: bill.id,
          transactionId,
          verifiedBy,
        });
      }

      // Update payment to SUCCESSFUL with unique transactionId
      // This will fail if another concurrent verification already succeeded
      const updatedPayment = await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: 'SUCCESSFUL',
          transactionId: transactionId || `dev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          completedAt: new Date(),
          providerReference: payment.providerReference || verifiedBy,
        },
      });

      // Update bill to PAID
      await tx.bill.update({
        where: { id: bill.id },
        data: { status: 'PAID', paidAt: new Date() },
      });

      // Release the table (only the table associated with this session)
      await tx.table.update({
        where: { id: session.tableId },
        data: { status: 'AVAILABLE' },
      });

      // Return results for socket emission
      result = {
        paymentId: updatedPayment.id,
        billId: bill.id,
        amount: Number(updatedPayment.amount),
        status: updatedPayment.status,
        transactionId: updatedPayment.transactionId,
        completedAt: updatedPayment.completedAt,
        tableNumber: session.table?.tableNumber,
        sessionToken: session.sessionToken,
      };
    });

    // Emit after successful commit
    if (result) {
      try {
        emitToSession(result.sessionToken, SOCKET_EVENTS.PAYMENT_VERIFIED, {
          paymentId: result.paymentId,
          billId: result.billId,
          amount: result.amount,
          status: result.status,
          transactionId: result.transactionId,
          completedAt: result.completedAt,
          tableNumber: result.tableNumber,
        });
        emitToKitchen(SOCKET_EVENTS.PAYMENT_VERIFIED, {
          paymentId: result.paymentId,
          billId: result.billId,
          amount: result.amount,
          status: result.status,
          tableNumber: result.tableNumber,
        });
        emitToOwner(SOCKET_EVENTS.PAYMENT_VERIFIED, {
          paymentId: result.paymentId,
          billId: result.billId,
          amount: result.amount,
          status: result.status,
          tableNumber: result.tableNumber,
        });
        // Table status changed event
        emitToSession(result.sessionToken, SOCKET_EVENTS.TABLE_STATUS_CHANGED, {
          tableNumber: result.tableNumber,
          status: 'AVAILABLE',
        });
        emitToKitchen(SOCKET_EVENTS.TABLE_STATUS_CHANGED, {
          tableNumber: result.tableNumber,
          status: 'AVAILABLE',
        });
        emitToOwner(SOCKET_EVENTS.TABLE_STATUS_CHANGED, {
          tableNumber: result.tableNumber,
          status: 'AVAILABLE',
        });
      } catch (err) {
        console.error('[socket emit] payment verified:', err.message);
      }
    }

    return result;
  } catch (err) {
    // Handle unique constraint violation on transactionId
    if (err && err.code === 'P2002' && err.meta?.target?.includes('transactionId')) {
      throw new AppError('Payment verification conflict - already processed.', 409, {
        code: 'PAYMENT_ALREADY_PROCESSED',
      });
    }
    throw err;
  }
}

// --- staff: get payment by bill id -----------------------------------------

async function getPaymentByBill({ restaurantId, billId }) {
  const bill = await prisma.bill.findFirst({
    where: { id: billId, restaurantId },
    select: { id: true },
  });

  if (!bill) throw new AppError('Bill not found.', 404);

  const payments = await prisma.payment.findMany({
    where: { billId },
    orderBy: { initiatedAt: 'desc' },
  });

  return payments.map(p => ({
    id: p.id,
    billId: p.billId,
    amount: Number(p.amount),
    method: p.method,
    status: p.status,
    transactionId: p.transactionId,
    providerReference: p.providerReference,
    initiatedAt: p.initiatedAt,
    completedAt: p.completedAt,
  }));
}

// --- staff: get payment by id ----------------------------------------------

async function getPaymentById({ restaurantId, paymentId }) {
  const payment = await prisma.payment.findFirst({
    where: {
      id: paymentId,
      bill: { restaurantId },
    },
    include: {
      bill: {
        select: { id: true, billNumber: true, diningSessionId: true },
      },
    },
  });

  if (!payment) throw new AppError('Payment not found.', 404);

  return {
    id: payment.id,
    billId: payment.billId,
    amount: Number(payment.amount),
    method: payment.method,
    status: payment.status,
    transactionId: payment.transactionId,
    providerReference: payment.providerReference,
    initiatedAt: payment.initiatedAt,
    completedAt: payment.completedAt,
  };
}

// --- failure/cancel handling -----------------------------------------------

async function cancelPayment({ sessionToken, paymentId }) {
  const session = await prisma.diningSession.findUnique({
    where: { sessionToken },
    include: {
      bills: {
        where: { status: { not: 'CANCELLED' } },
        orderBy: { generatedAt: 'desc' },
        take: 1,
      },
    },
  });

  if (!session) {
    throw new AppError('Invalid dining session.', 404);
  }

  const bill = session.bills[0];
  if (!bill) {
    throw new AppError('No bill found for this session.', 409, {
      code: 'BILL_NOT_FOUND',
    });
  }

  const payment = await prisma.payment.findFirst({
    where: { id: paymentId, billId: bill.id },
  });

  if (!payment) {
    throw new AppError('Payment not found for this session.', 404);
  }

  if (payment.status === 'SUCCESSFUL') {
    throw new AppError('Cannot cancel a successful payment.', 409, {
      code: 'PAYMENT_ALREADY_SUCCESSFUL',
    });
  }

  const updated = await prisma.payment.update({
    where: { id: payment.id },
    data: { status: 'CANCELLED' },
  });

  return {
    paymentId: updated.id,
    status: updated.status,
    message: 'Payment cancelled.',
  };
}

async function failPayment({ sessionToken, paymentId, reason }) {
  const session = await prisma.diningSession.findUnique({
    where: { sessionToken },
    include: {
      bills: {
        where: { status: { not: 'CANCELLED' } },
        orderBy: { generatedAt: 'desc' },
        take: 1,
      },
    },
  });

  if (!session) {
    throw new AppError('Invalid dining session.', 404);
  }

  const bill = session.bills[0];
  if (!bill) {
    throw new AppError('No bill found for this session.', 409, {
      code: 'BILL_NOT_FOUND',
    });
  }

  const payment = await prisma.payment.findFirst({
    where: { id: paymentId, billId: bill.id },
  });

  if (!payment) {
    throw new AppError('Payment not found for this session.', 404);
  }

  if (payment.status === 'SUCCESSFUL') {
    throw new AppError('Cannot mark a successful payment as failed.', 409, {
      code: 'PAYMENT_ALREADY_SUCCESSFUL',
    });
  }

  const updated = await prisma.payment.update({
    where: { id: payment.id },
    data: {
      status: 'FAILED',
      providerReference: reason || payment.providerReference,
    },
  });

  return {
    paymentId: updated.id,
    status: updated.status,
    message: 'Payment marked as failed.',
  };
}

module.exports = {
  initiatePayment,
  verifyPayment,
  getPaymentByBill,
  getPaymentById,
  cancelPayment,
  failPayment,
};