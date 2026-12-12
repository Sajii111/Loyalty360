const { createPolar } = require('@polar-sh/sdk/2026-10');
const config = require('../config');
const { AppError } = require('../middleware/errors');

let polar;
function getPolar() {
  if (!polar) {
    if (!config.polar.accessToken) throw new AppError(500, 'POLAR_ACCESS_TOKEN is not configured');
    polar = createPolar({ accessToken: config.polar.accessToken, environment: 'sandbox' });
  }
  return polar;
}

// Server-side product mapping: the browser only says "premium", never a product id or price.
const PLAN_PRODUCTS = {
  premium: () => config.polar.premiumProductId,
};

async function createCheckout({ business, user, plan = 'premium' }) {
  const productId = PLAN_PRODUCTS[plan]?.();
  if (!productId) throw new AppError(400, 'Unknown plan or POLAR_PREMIUM_PRODUCT_ID missing');

  const checkout = await getPolar().checkouts.create({
    products: [productId],
    success_url: `${config.frontendUrl}/dashboard/billing?checkout=success&checkout_id={CHECKOUT_ID}`,
    return_url: `${config.frontendUrl}/dashboard/billing?checkout=canceled`,
    customer_email: user.email,
    external_customer_id: business._id.toString(), // lets the webhook map back to the business
    metadata: { businessId: business._id.toString(), plan },
  });
  return { url: checkout.url, id: checkout.id };
}

// Owner cancels Premium: Polar keeps it active until the period ends (cancel_at_period_end).
// Our subscription record changes only when the signed subscription.updated / canceled webhook arrives.
async function setCancelAtPeriodEnd(polarSubscriptionId, cancel, reason) {
  const body = { cancel_at_period_end: cancel };
  if (cancel && reason?.code) body.customer_cancellation_reason = reason.code;
  if (cancel && reason?.comment) body.customer_cancellation_comment = reason.comment;
  return getPolar().subscriptions.update(polarSubscriptionId, body);
}

// Used when the platform admin deletes a business: ends billing immediately
async function revokeSubscription(polarSubscriptionId) {
  return getPolar().subscriptions.revoke(polarSubscriptionId);
}

module.exports = { createCheckout, getPolar, setCancelAtPeriodEnd, revokeSubscription };
