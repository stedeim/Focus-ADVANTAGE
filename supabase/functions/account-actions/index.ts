import { adminClient, env, cors, json, stripe } from '../_shared/server.ts';
import { systeme } from '../_shared/systeme.ts';
import { createAccountHandler } from './handler.ts';
import { hasApplePremium } from '../_shared/appleSubscriptions.ts';
Deno.serve(createAccountHandler({ adminClient, env, cors, json, stripe, systeme, hasApplePremium }));
