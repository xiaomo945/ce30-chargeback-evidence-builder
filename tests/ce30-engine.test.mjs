import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { evaluateCE30, buildPacketText, extractFromPageText } = require('../ce30-engine.js');

// 1. Eligible CE 3.0 case (3 matching elements incl. IP, 180d & 240d prior)
const eligibleInput = {
  platform: 'Stripe Dashboard',
  merchant: 'Acme SaaS',
  disputed: {
    id: 'dp_1TestDispute001',
    date: '2026-12-20',
    amount: '$149.00',
    email: 'buyer@example.com',
    ip: '203.0.113.42',
    deviceId: 'dev_abc991',
    shippingAddress: '123 Main Street, Apt 4, Austin, TX 78701'
  },
  prior1: {
    id: 'ch_1PriorOne00001',
    date: '2026-06-23',
    amount: '$149.00',
    undisputed: true,
    email: 'buyer@example.com',
    ip: '203.0.113.42',
    deviceId: 'dev_abc991',
    shippingAddress: '123 Main St Apt 4 Austin TX 78701'
  },
  prior2: {
    id: 'ch_1PriorTwo00002',
    date: '2026-04-24',
    amount: '$99.00',
    undisputed: true,
    email: 'BUYER@example.com',
    ip: '203.0.113.42',
    deviceId: 'dev_old100',
    shippingAddress: '123 main st., apt 4, austin, tx 78701'
  }
};
const r1 = evaluateCE30(eligibleInput);
assert.equal(r1.eligible, true);
assert.equal(r1.status, 'ELIGIBLE');
assert.equal(r1.matched.length, 3);
assert.equal(r1.hasIpOrDevice, true);
assert.equal(r1.score, 100);

const draftLocked = buildPacketText(eligibleInput, r1, { unlocked: false });
assert.match(draftLocked, /FREE PREVIEW - WATERMARKED DRAFT/);
const draftClean = buildPacketText(eligibleInput, r1, { unlocked: true });
assert.doesNotMatch(draftClean, /WATERMARKED DRAFT/);

// 2. Date window boundary failure (119 days ago)
const r2 = evaluateCE30({
  ...eligibleInput,
  prior1: { ...eligibleInput.prior1, date: '2026-08-23' }
});
assert.equal(r2.eligible, false);
assert.equal(r2.windows.prior1.ok, false);
assert.equal(r2.windows.prior1.daysAgo, 119);

// 3. Date window boundary failure (366 days ago)
const r3 = evaluateCE30({
  ...eligibleInput,
  prior2: { ...eligibleInput.prior2, date: '2025-12-19' }
});
assert.equal(r3.eligible, false);
assert.equal(r3.windows.prior2.ok, false);
assert.equal(r3.windows.prior2.daysAgo, 366);

// 4. Missing IP/Device anchor (email + shipping match, no IP or Device)
const r4 = evaluateCE30({
  ...eligibleInput,
  prior1: { ...eligibleInput.prior1, ip: '198.51.100.1', deviceId: 'dev_x' },
  prior2: { ...eligibleInput.prior2, ip: '198.51.100.2', deviceId: 'dev_y' }
});
assert.equal(r4.eligible, false);
assert.equal(r4.matched.length, 2);
assert.equal(r4.hasIpOrDevice, false);

// 5. Stripe & Shopify mock DOM text extraction
const s = extractFromPageText(
  'https://dashboard.stripe.com/disputes/dp_1AbcDefGhij1234',
  'Dispute dp_1AbcDefGhij1234 Amount $249.00 Created 2026-12-18 Customer ops@client.io IP 192.0.2.55 Card •••• 4242'
);
assert.equal(s.platform, 'Stripe Dashboard');
assert.equal(s.id, 'dp_1AbcDefGhij1234');
assert.equal(s.amount, '$249.00');
assert.equal(s.email, 'ops@client.io');
assert.equal(s.ip, '192.0.2.55');
assert.equal(s.cardLast4, '4242');

const sh = extractFromPageText(
  'https://admin.shopify.com/store/demo/orders/123',
  'Order #10489 Total $89.50 2026-12-19 shop.buyer@domain.org IP 198.51.100.88 ending in 8899'
);
assert.equal(sh.platform, 'Shopify Admin');
assert.equal(sh.id, '#10489');
assert.equal(sh.email, 'shop.buyer@domain.org');
assert.equal(sh.cardLast4, '8899');

console.log('ALL_CE30_ENGINE_TESTS_PASS (5/5)');
