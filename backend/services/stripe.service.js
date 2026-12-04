const Stripe = require("stripe");

const AppError = require("./utils/appError");

let client = null;

function getClient() {
  if (!process.env.STRIPE_SECRET_KEY) {
    throw new AppError(
      "Stripe no está configurado.",
      500,
      "STRIPE_NOT_CONFIGURED"
    );
  }

  if (!client) {
    client = new Stripe(process.env.STRIPE_SECRET_KEY);
  }

  return client;
}

function currency() {
  return (process.env.STRIPE_CURRENCY || "eur").toLowerCase();
}

function translateStripeError(error) {
  if (error instanceof AppError) return error;

  if (error?.type === "StripeInvalidRequestError") {
    return new AppError(
      "Stripe ha rechazado la solicitud de pago.",
      400,
      "STRIPE_INVALID_REQUEST"
    );
  }

  if (error?.type === "StripeAuthenticationError") {
    return new AppError(
      "La configuración de Stripe no es válida.",
      500,
      "STRIPE_AUTH_ERROR"
    );
  }

  if (
    error?.type === "StripeConnectionError" ||
    error?.type === "StripeAPIError"
  ) {
    return new AppError(
      "No se ha podido contactar con Stripe. Reintenta en unos instantes.",
      502,
      "STRIPE_UNAVAILABLE"
    );
  }

  return new AppError(
    "No se ha podido procesar el pago con Stripe.",
    502,
    "STRIPE_ERROR"
  );
}

async function createPaymentIntent({
  amountCents,
  currency: paymentCurrency,
  metadata,
  idempotencyKey
}) {
  try {
    return await getClient().paymentIntents.create(
      {
        amount: amountCents,
        currency: paymentCurrency || currency(),
        payment_method_types: ["card"],
        metadata
      },
      { idempotencyKey }
    );
  } catch (error) {
    throw translateStripeError(error);
  }
}

async function retrievePaymentIntent(paymentIntentId) {
  try {
    return await getClient().paymentIntents.retrieve(paymentIntentId);
  } catch (error) {
    throw translateStripeError(error);
  }
}

// Preparado para una futura ruta de webhooks. No se usa todavía.
function constructEvent(payload, signature) {
  if (!process.env.STRIPE_WEBHOOK_SECRET) {
    throw new AppError(
      "El webhook de Stripe no está configurado.",
      500,
      "STRIPE_WEBHOOK_NOT_CONFIGURED"
    );
  }

  return getClient().webhooks.constructEvent(
    payload,
    signature,
    process.env.STRIPE_WEBHOOK_SECRET
  );
}

module.exports = {
  currency,
  createPaymentIntent,
  retrievePaymentIntent,
  constructEvent
};
