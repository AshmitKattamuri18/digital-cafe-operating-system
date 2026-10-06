const {
    cashfreeBaseUrl,
    cashfreeApiVersion,
    cashfreeClientId,
    cashfreeClientSecret,
} = require('../config/env');

function cashfreeError(message, statusCode, details = null) {
    const error = new Error(message);
    error.statusCode = statusCode;
    error.code = 'CASHFREE_API_ERROR';
    error.details = details;
    return error;
}

function assertConfigured() {
    if (
        !cashfreeBaseUrl ||
        !cashfreeApiVersion ||
        !cashfreeClientId ||
        !cashfreeClientSecret
    ) {
        throw cashfreeError(
            'Cashfree is not configured correctly',
            503
        );
    }
}

async function cashfreeRequest(path, options = {}) {
    assertConfigured();

    const response = await fetch(
        `${cashfreeBaseUrl}${path}`,
        {
            ...options,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'x-api-version': cashfreeApiVersion,
                'x-client-id': cashfreeClientId,
                'x-client-secret': cashfreeClientSecret,
                ...(options.headers || {}),
            },
        }
    );

    const text = await response.text();

    let data = null;

    try {
        data = text ? JSON.parse(text) : null;
    } catch {
        data = text;
    }

    if (!response.ok) {
        throw cashfreeError(
            data?.message ||
            data?.message?.toString() ||
            `Cashfree API request failed with status ${response.status}`,
            response.status,
            data
        );
    }

    return data;
}

async function createOrder({
    orderId,
    orderAmount,
    customerId,
    customerPhone,
    returnUrl,
    notifyUrl,
}) {
    if (!orderId) {
        throw cashfreeError('Cashfree order ID is required', 400);
    }

    if (!Number.isFinite(Number(orderAmount)) || Number(orderAmount) <= 0) {
        throw cashfreeError('Invalid Cashfree order amount', 400);
    }

    if (!customerId) {
        throw cashfreeError('Cashfree customer ID is required', 400);
    }

    if (!customerPhone) {
        throw cashfreeError('Cashfree customer phone is required', 400);
    }

    return cashfreeRequest('/orders', {
        method: 'POST',
        body: JSON.stringify({
            order_id: orderId,
            order_amount: Number(orderAmount),
            order_currency: 'INR',
            customer_details: {
                customer_id: customerId,
                customer_phone: customerPhone,
            },
            order_meta: {
                ...(returnUrl ? { return_url: returnUrl } : {}),
                ...(notifyUrl ? { notify_url: notifyUrl } : {}),
            },
        }),
    });
}

async function getOrderPayments(orderId) {
    if (!orderId) {
        throw cashfreeError('Cashfree order ID is required', 400);
    }

    return cashfreeRequest(
        `/orders/${encodeURIComponent(orderId)}/payments`,
        {
            method: 'GET',
        }
    );
}

module.exports = {
    createOrder,
    getOrderPayments,
};