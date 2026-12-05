import { handleStripeWebhook } from './handler.ts';

Deno.serve((request) => handleStripeWebhook(request));
