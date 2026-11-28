import { hasApplePremium } from './appleSubscriptions.ts';
import { adminClient } from './server.ts';

type BillingStatusRow = {
  email: string;
  premium_active: boolean;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  current_period_end: string | null;
};

const normalizeEmail = (value: unknown): string | null => {
  if (typeof value !== 'string') {
    return null;
  }
  const email = value.trim().toLowerCase();
  return email.includes('@') ? email : null;
};

const emptyStatus = (email: string): BillingStatusRow => ({
  email,
  premium_active: false,
  stripe_customer_id: null,
  stripe_subscription_id: null,
  current_period_end: null,
});

export async function identityFromJwt(request: Request): Promise<{ email: string; id: string } | null> {
  const token = request.headers.get('Authorization')?.match(/^Bearer\s+(.+)$/i)?.[1].trim();
  if (!token) {
    return null;
  }

  try {
    const supabase = adminClient();
    const { data, error } = await supabase.auth.getUser(token);
    if (error) {
      return null;
    }
    const email = normalizeEmail(data.user?.email);
    return email && data.user?.email_confirmed_at ? { email, id: data.user.id } : null;
  } catch {
    return null;
  }
}

export async function getBillingStatus(identity: { email: string; id: string }): Promise<BillingStatusRow> {
  const supabase = adminClient();
  const email = identity.email;
  let customerId: string | null = null;
  if (Deno.env.get('ACCOUNT_BILLING_LINKS_ENABLED') === 'true') {
    const { data: binding, error } = await supabase.from('account_billing_links').select('stripe_customer_id').eq('user_id', identity.id).maybeSingle();
    if (error) throw new Error('Could not verify billing account.');
    customerId = binding?.stripe_customer_id ?? null;
  }
  let query = supabase
    .from('billing_statuses')
    .select('email, premium_active, stripe_customer_id, stripe_subscription_id, current_period_end')
  ;
  query = customerId ? query.eq('stripe_customer_id', customerId) : query.eq('email', email);
  const { data, error } = await query.order('updated_at', { ascending: false }).limit(1).maybeSingle();

  if (error) {
    throw new Error(`Supabase lookup failed: ${error.message}`);
  }

  if (!data?.premium_active && await hasApplePremium(supabase, identity.id)) {
    return { ...emptyStatus(email), premium_active: true };
  }
  if (!data) return emptyStatus(email);

  return {
    email,
    premium_active: data.premium_active === true,
    stripe_customer_id: typeof data.stripe_customer_id === 'string' ? data.stripe_customer_id : null,
    stripe_subscription_id: typeof data.stripe_subscription_id === 'string' ? data.stripe_subscription_id : null,
    current_period_end: typeof data.current_period_end === 'string' ? data.current_period_end : null,
  };
}
