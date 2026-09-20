const Payment = require('../models/Payment');
const Bill = require('../models/Bill');
const DiningSession = require('../models/DiningSession');
const Table = require('../models/Table');
const Restaurant = require('../models/Restaurant');
const Order = require('../models/Order');
const OrderItem = require('../models/OrderItem');
const AppError = require('../utils/AppError');

function receiptError(message, statusCode, code) {
  const error = new AppError(message, statusCode);
  error.code = code;
  return error;
}

function serializeOrderItem(item) {
  return {
    id: item.id,
    menuItemId: item.menu_item_id,
    name: item.name,
    quantity: item.quantity,
    unitPrice: Number(item.unit_price),
    specialRequest: item.special_request,
    imageUrl: item.image_url,
    lineTotal: Number(
      (Number(item.unit_price) * Number(item.quantity)).toFixed(2)
    ),
  };
}

async function getPaidReceipt(paymentId) {
  const payment = await Payment.findById(paymentId);

  if (!payment) {
    throw receiptError(
      'Payment not found',
      404,
      'PAYMENT_NOT_FOUND'
    );
  }

  if (payment.status !== 'SUCCESSFUL') {
    throw receiptError(
      'Receipt is available only for successful payments',
      409,
      'PAYMENT_NOT_SUCCESSFUL'
    );
  }

  const bill = await Bill.findById(payment.bill_id);

  if (!bill) {
    throw receiptError(
      'Bill not found',
      404,
      'BILL_NOT_FOUND'
    );
  }

  const session = await DiningSession.findById(bill.session_id);

  if (!session) {
    throw receiptError(
      'Dining session not found',
      404,
      'SESSION_NOT_FOUND'
    );
  }

  const table = await Table.findById(session.table_id);

  if (!table) {
    throw receiptError(
      'Table not found',
      404,
      'TABLE_NOT_FOUND'
    );
  }

  const restaurant = await Restaurant.findById(
    session.restaurant_id
  );

  if (!restaurant) {
    throw receiptError(
      'Restaurant not found',
      404,
      'RESTAURANT_NOT_FOUND'
    );
  }

  const orders = await Order.listByBillId(bill.id);

  const receiptOrders = await Promise.all(
    orders.map(async (order) => {
      const items = await OrderItem.listByOrder(order.id);

      return {
        id: order.id,
        orderNumber: order.order_number,
        status: order.status,
        subtotal: Number(order.subtotal),
        gstAmount: Number(order.gst_amount),
        total: Number(order.total),
        specialNotes: order.special_notes,
        createdAt: order.created_at,
        items: items.map(serializeOrderItem),
      };
    })
  );

  return {
    receipt: {
      payment: {
        id: payment.id,
        method: payment.method,
        status: payment.status,
        amount: Number(payment.amount),
        transactionId: payment.transaction_id,
        paidAt: payment.verified_at,
      },

      bill: {
        id: bill.id,
        billNumber: bill.bill_number,
        subtotal: Number(bill.subtotal),
        gstAmount: Number(bill.gst_amount),
        total: Number(bill.total),
        isFinal: bill.is_final,
        createdAt: bill.created_at,
      },

      restaurant: {
        id: restaurant.id,
        name: restaurant.name,
        address: restaurant.address,
        gstNumber: restaurant.gst_number,
      },

      table: {
        id: table.id,
        tableNumber: table.table_number,
      },

      session: {
        id: session.id,
        openedAt: session.opened_at,
        closedAt: session.closed_at,
        isActive: session.is_active,
      },

      orders: receiptOrders,
    },
  };
}

module.exports = {
  getPaidReceipt,
};
