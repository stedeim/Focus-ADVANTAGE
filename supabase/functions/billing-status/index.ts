import { getBillingStatus, identityFromJwt } from '../_shared/billingAccess.ts';
import { createBillingHandler } from './handler.ts';

Deno.serve(createBillingHandler({ authenticate: identityFromJwt, load: getBillingStatus }));
