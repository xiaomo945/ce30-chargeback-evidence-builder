(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CE30Engine = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MIN_DAYS = 120;
  var MAX_DAYS = 365;

  function norm(val) {
    return String(val || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function normAddr(val) {
    return norm(val)
      .replace(/[.,#]/g, ' ')
      .replace(/\bstreet\b/g, 'st')
      .replace(/\bavenue\b/g, 'ave')
      .replace(/\broad\b/g, 'rd')
      .replace(/\bboulevard\b/g, 'blvd')
      .replace(/\bapartment\b/g, 'apt')
      .replace(/\bsuite\b/g, 'ste')
      .replace(/\bterrace\b/g, 'ter')
      .replace(/\bdrive\b/g, 'dr')
      .replace(/\blane\b/g, 'ln')
      .replace(/\bcourt\b/g, 'ct')
      .replace(/\bplace\b/g, 'pl')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function parseIsoDate(str) {
    if (!str) return null;
    var s = String(str).trim();
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (m) {
      var d = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
      return Number.isNaN(d) ? null : d;
    }
    var ts = Date.parse(s);
    return Number.isNaN(ts) ? null : ts;
  }

  function diffDays(laterMs, earlierMs) {
    return Math.floor((laterMs - earlierMs) / 86400000);
  }

  function checkWindow(disputedDateMs, priorTx) {
    var priorMs = parseIsoDate(priorTx && priorTx.date);
    if (disputedDateMs === null || priorMs === null) {
      return { ok: false, daysAgo: null, reason: 'Missing transaction date' };
    }
    var days = diffDays(disputedDateMs, priorMs);
    if (days < MIN_DAYS) {
      return { ok: false, daysAgo: days, reason: 'Too recent (' + days + 'd ago; Visa CE 3.0 requires >= ' + MIN_DAYS + 'd)' };
    }
    if (days > MAX_DAYS) {
      return { ok: false, daysAgo: days, reason: 'Too old (' + days + 'd ago; Visa CE 3.0 requires <= ' + MAX_DAYS + 'd)' };
    }
    if (priorTx.undisputed === false) {
      return { ok: false, daysAgo: days, reason: 'Prior transaction was previously disputed or refunded for fraud' };
    }
    return { ok: true, daysAgo: days, reason: days + ' days prior (inside 120-365d window)' };
  }

  function evaluateCE30(input) {
    var disputed = (input && input.disputed) || {};
    var prior1 = (input && input.prior1) || {};
    var prior2 = (input && input.prior2) || {};
    var disputedMs = parseIsoDate(disputed.date);

    var w1 = checkWindow(disputedMs, prior1);
    var w2 = checkWindow(disputedMs, prior2);

    var elements = [
      { key: 'email', label: 'Customer Email / Account ID', fn: norm, requireIpOrDevice: false },
      { key: 'deviceId', label: 'Device ID / Fingerprint', fn: norm, requireIpOrDevice: true },
      { key: 'ip', label: 'IP Address', fn: norm, requireIpOrDevice: true },
      { key: 'shippingAddress', label: 'Shipping Address', fn: normAddr, requireIpOrDevice: false }
    ];

    var matched = [];
    var partial = [];
    var missing = [];

    elements.forEach(function (el) {
      var dVal = el.fn(disputed[el.key]);
      var p1Val = el.fn(prior1[el.key]);
      var p2Val = el.fn(prior2[el.key]);
      if (dVal && p1Val && p2Val && dVal === p1Val && dVal === p2Val) {
        matched.push({ key: el.key, label: el.label, value: disputed[el.key], requireIpOrDevice: el.requireIpOrDevice });
      } else if (dVal && ((p1Val && dVal === p1Val) || (p2Val && dVal === p2Val))) {
        partial.push({ key: el.key, label: el.label, reason: 'Matches only 1 of 2 prior transactions' });
      } else {
        missing.push({ key: el.key, label: el.label, reason: !dVal ? 'Missing on disputed tx' : 'Does not match both prior txs' });
      }
    });

    var hasIpOrDevice = matched.some(function (m) { return m.requireIpOrDevice; });
    var coreCountOk = matched.length >= 2;
    var windowsOk = w1.ok && w2.ok;
    var eligible = windowsOk && coreCountOk && hasIpOrDevice;

    var gaps = [];
    if (!w1.ok) gaps.push('Prior Tx #1 window/status: ' + w1.reason);
    if (!w2.ok) gaps.push('Prior Tx #2 window/status: ' + w2.reason);
    if (!coreCountOk) gaps.push('Need >= 2 matching elements across all 3 transactions (currently ' + matched.length + '/4).');
    if (coreCountOk && !hasIpOrDevice) gaps.push('Visa CE 3.0 requires at least one matched element to be IP Address or Device ID.');

    var status = eligible ? 'ELIGIBLE' : (matched.length >= 1 && (w1.ok || w2.ok) ? 'PARTIAL' : 'NOT_ELIGIBLE');
    var score = Math.min(100, (w1.ok ? 20 : 0) + (w2.ok ? 20 : 0) + (matched.length * 20) + (hasIpOrDevice ? 10 : 0));
    if (matched.length === 2 && hasIpOrDevice && windowsOk) score = 90;
    if (matched.length >= 3 && hasIpOrDevice && windowsOk) score = 100;

    return {
      status: status,
      eligible: eligible,
      score: score,
      windows: { prior1: w1, prior2: w2 },
      matched: matched,
      partial: partial,
      missing: missing,
      hasIpOrDevice: hasIpOrDevice,
      gaps: gaps
    };
  }

  function buildPacketText(input, result, opts) {
    var watermark = !(opts && opts.unlocked);
    var d = input.disputed || {};
    var p1 = input.prior1 || {};
    var p2 = input.prior2 || {};
    var lines = [];
    if (watermark) {
      lines.push('[FREE PREVIEW - WATERMARKED DRAFT | TryOurAITools CE 3.0 Builder]');
      lines.push('[Upgrade for clean client-ready packet + CSV/JSON kit: https://tryouraitools.com/kit/]');
      lines.push('');
    }
    lines.push('VISA CE 3.0 (REASON CODE 10.4) REBUTTAL');
    lines.push('=========================================');
    lines.push('Platform: ' + (input.platform || 'Stripe / Shopify'));
    lines.push('Merchant / Store: ' + (input.merchant || 'Merchant Store'));
    lines.push('Readiness Verdict: ' + result.status + ' (Score: ' + result.score + '/100)');
    lines.push('');
    lines.push('1. DISPUTED TRANSACTION');
    lines.push('   - Reference ID: ' + (d.id || 'N/A'));
    lines.push('   - Date: ' + (d.date || 'N/A') + ' | Amount: ' + (d.amount || 'N/A'));
    lines.push('   - Card Last4 / AVS: ' + (d.cardLast4 || 'N/A') + ' | Email: ' + (d.email || 'N/A'));
    lines.push('   - IP: ' + (d.ip || 'N/A') + ' | Device ID: ' + (d.deviceId || 'N/A'));
    lines.push('   - Shipping Address: ' + (d.shippingAddress || 'N/A'));
    lines.push('   - Fulfillment / Tracking: ' + (d.tracking || 'N/A'));
    lines.push('');
    lines.push('2. TWO PRIOR UNDISPUTED TRANSACTIONS (120-365 DAY WINDOW)');
    [
      { label: 'Prior Tx #1', tx: p1, w: result.windows.prior1 },
      { label: 'Prior Tx #2', tx: p2, w: result.windows.prior2 }
    ].forEach(function (item) {
      lines.push('   [' + item.label + '] ' + (item.tx.id || 'N/A') + ' | ' + (item.tx.date || 'N/A') + ' (' + (item.w.daysAgo !== null ? item.w.daysAgo + 'd prior' : 'unknown') + ') | ' + (item.tx.amount || 'N/A'));
      lines.push('     Undisputed: ' + (item.tx.undisputed === false ? 'NO (DISQUALIFIED)' : 'YES') + ' | Email: ' + (item.tx.email || 'N/A'));
      lines.push('     IP: ' + (item.tx.ip || 'N/A') + ' | Device ID: ' + (item.tx.deviceId || 'N/A'));
      lines.push('     Shipping: ' + (item.tx.shippingAddress || 'N/A'));
    });
    lines.push('');
    lines.push('3. MATCHED CE 3.0 QUALIFYING DATA ELEMENTS (' + result.matched.length + '/4)');
    if (result.matched.length) {
      result.matched.forEach(function (m) {
        lines.push('   [PASS] ' + m.label + ': ' + m.value + (m.requireIpOrDevice ? ' [Anchor Element]' : ''));
      });
    } else {
      lines.push('   [NONE] No data element matched across all 3 transactions.');
    }
    if (result.gaps.length) {
      lines.push('');
      lines.push('4. EVIDENCE GAPS TO FIX BEFORE SUBMISSION');
      result.gaps.forEach(function (g) {
        lines.push('   [!] ' + g);
      });
    }
    lines.push('');
    lines.push('5. REBUTTAL STATEMENT SUMMARY');
    if (result.eligible) {
      lines.push('   This transaction qualifies under Visa Compelling Evidence 3.0 rules for Reason Code 10.4.');
      lines.push('   Two prior undisputed transactions on the same payment relationship occurred 120 to 365 days');
      lines.push('   earlier and share ' + result.matched.length + ' matching core data elements including an IP or Device ID anchor.');
      lines.push('   Per Visa CE 3.0 rules, liability shifts from the merchant to the card issuer.');
    } else {
      lines.push('   WARNING: This case does NOT yet meet strict Visa CE 3.0 automatic liability-shift criteria.');
      lines.push('   Supplement with AVS/3DS2 logs, signed delivery proof, and customer support correspondence.');
    }
    lines.push('');
    lines.push('Disclaimer: Local deterministic checklist only; not legal, network, or acquirer advice.');
    return lines.join('\n');
  }

  function extractFromPageText(url, bodyText) {
    var text = String(bodyText || '');
    var lowerUrl = String(url || '').toLowerCase();
    var platform = lowerUrl.indexOf('stripe.com') !== -1
      ? 'Stripe Dashboard'
      : lowerUrl.indexOf('shopify') !== -1
        ? 'Shopify Admin'
        : 'Manual / Web Order';
    var emailM = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.exec(text);
    var ipM = /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/.exec(text);
    var amtM = /\$\s?\d{1,3}(?:,\d{3})*(?:\.\d{2})?/.exec(text);
    var stripeIdM = /\b(?:dp|ch|pi|re)_[A-Za-z0-9]{10,32}\b/.exec(text);
    var shopifyIdM = /#\d{4,8}\b/.exec(text);
    var dateIsoM = /\b(202\d-\d{2}-\d{2})\b/.exec(text);
    var last4M = /(?:••••|ending in|\*\*\*\*|last\s*4[:\s]*)\s*(\d{4})/i.exec(text);
    return {
      platform: platform,
      id: (stripeIdM && stripeIdM[0]) || (shopifyIdM && shopifyIdM[0]) || '',
      date: (dateIsoM && dateIsoM[1]) || '',
      amount: (amtM && amtM[0].replace(/\s+/g, '')) || '',
      email: (emailM && emailM[0].toLowerCase()) || '',
      ip: (ipM && ipM[0]) || '',
      cardLast4: (last4M && last4M[1]) || ''
    };
  }

  return {
    MIN_DAYS: MIN_DAYS,
    MAX_DAYS: MAX_DAYS,
    evaluateCE30: evaluateCE30,
    buildPacketText: buildPacketText,
    extractFromPageText: extractFromPageText,
    parseIsoDate: parseIsoDate,
    normAddr: normAddr
  };
});
