import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ALL_56_PICKLES } from '../data/mock/pickleList';

const ROOT = process.cwd();

const PHASE4B_SQL_FILES = [
  'supabase/new_phase4b_rls_hardening.sql',
  'supabase/new_phase4b_function_security.sql',
  'supabase/new_phase4b_storage_security.sql',
  'supabase/new_phase4b_realtime_security.sql',
  'supabase/new_phase4b_security_tests.sql',
];

function stripSqlComments(sql: string): string {
  return sql
    .replace(/--[^\n]*/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '');
}

function assertBalancedSqlSyntax(sql: string, label: string) {
  const cleaned = stripSqlComments(sql);
  const dollars = cleaned.match(/\$\$/g) ?? [];
  assert.equal(dollars.length % 2, 0, `${label}: unbalanced $$ dollar quotes`);

  let depth = 0;
  let inSingle = false;
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === "'") {
      if (inSingle && cleaned[i + 1] === "'") {
        i++;
        continue;
      }
      inSingle = !inSingle;
      continue;
    }
    if (inSingle) continue;
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    assert.ok(depth >= 0, `${label}: unexpected closing ')' at index ${i}`);
  }
  assert.equal(inSingle, false, `${label}: unterminated single-quoted SQL string`);
  assert.equal(depth, 0, `${label}: unbalanced parentheses`);
}




test('Phase 4B: payment-confirming and stock RPCs are locked strictly to service_role (current SQL files)', () => {
  const orderSql = fs.readFileSync(path.join(ROOT, 'supabase/new_customer_05_order_rpcs.sql'), 'utf8');
  const b2bSql = fs.readFileSync(path.join(ROOT, 'supabase/new_mfg_01_procurement_chat.sql'), 'utf8');
  assert.match(orderSql, /new_mark_order_paid\(text, text, integer, text, text, boolean\)/i);
  assert.match(orderSql, /revoke all on function public\.%s from public, anon, authenticated/i);
  assert.match(orderSql, /grant execute on function public\.%s to service_role/i);
  assert.match(b2bSql, /revoke all on function public\.new_b2b_payment_mark_paid\([^)]*\) from public, anon, authenticated/i);
  assert.match(b2bSql, /grant execute on function public\.new_b2b_payment_mark_paid\([^)]*\) to service_role/i);
  assert.match(b2bSql, /revoke all on function public\.new_b2b_payment_register\([^)]*\) from public, anon, authenticated/i);
});




test('Phase 4B & Phase 6: Razorpay functions and shared modules remain, 56 pickles preserved, server.ts decommissioned', () => {
  assert.equal(ALL_56_PICKLES.length, 56);
  assert.equal(fs.existsSync(path.join(ROOT, 'server.ts')), false, 'server.ts must be decommissioned in Phase 6');
  for (const shared of ['newRazorpay.ts', 'newEdgeCommon.ts', 'newOrderLoad.ts']) {
    assert.ok(fs.existsSync(path.join(ROOT, 'supabase/functions/_shared', shared)));
  }
  const verifySrc = fs.readFileSync(path.join(ROOT, 'supabase/functions/verify-payment/index.ts'), 'utf8');
  const b2bSrc = fs.readFileSync(path.join(ROOT, 'supabase/functions/new-b2b-payments/index.ts'), 'utf8');
  assert.match(verifySrc, /verifyCheckoutSignature/);
  assert.match(verifySrc, /razorpayFetch/);
  assert.match(b2bSrc, /verifyCheckoutSignature/);
  assert.match(b2bSrc, /razorpayFetch/);
  assert.equal(fs.existsSync(path.join(ROOT, 'supabase/functions/new-razorpay-webhook')), false, 'no webhooks');
});

