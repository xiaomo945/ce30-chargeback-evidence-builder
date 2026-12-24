(function () {
  'use strict';

  // Live Track B Creem checkout URLs (swap dedicated $19 / $49-yr SKUs here once minted by Creem v3).
  var PRICING_CONFIG = {
    singleVaultUrl: 'https://www.creem.io/product/prod_1Yu0ovWjQBSHSy9dkpXvCK?discount_code=EARLY2027',
    starterPackUrl: 'https://www.creem.io/product/prod_4PLpRylHKkJvatLkeJQiUX',
    claimPortalUrl: 'https://tryouraitools.com/kit/'
  };

  var STORAGE_KEY = 'ce30_state_v1';
  var UNLOCK_KEY = 'ce30_license_key_v1';
  var FIELDS = [
    'd_id', 'd_date', 'd_amount', 'd_last4', 'd_email', 'd_ip', 'd_device', 'd_addr', 'd_tracking',
    'p1_id', 'p1_date', 'p1_amount', 'p1_email', 'p1_ip', 'p1_device', 'p1_addr',
    'p2_id', 'p2_date', 'p2_amount', 'p2_email', 'p2_ip', 'p2_device', 'p2_addr'
  ];

  var SAMPLE_CASE = {
    platform: 'Stripe Dashboard',
    d_id: 'dp_1QSampleDispute99',
    d_date: '2026-12-20',
    d_amount: '$249.00',
    d_last4: '4242',
    d_email: 'alex.morgan@example.com',
    d_ip: '203.0.113.42',
    d_device: 'dev_fp_8831a',
    d_addr: '742 Evergreen Terrace, Apt 2B, Austin, TX 78701',
    d_tracking: 'UPS 1Z999AA10123456784 (Delivered 2026-12-03)',
    p1_id: 'ch_1QPriorOrder180d',
    p1_date: '2026-06-23',
    p1_amount: '$249.00',
    p1_undisputed: true,
    p1_email: 'alex.morgan@example.com',
    p1_ip: '203.0.113.42',
    p1_device: 'dev_fp_8831a',
    p1_addr: '742 Evergreen Ter, Apt 2B, Austin, TX 78701',
    p2_id: 'ch_1QPriorOrder240d',
    p2_date: '2026-04-24',
    p2_amount: '$149.00',
    p2_undisputed: true,
    p2_email: 'alex.morgan@example.com',
    p2_ip: '203.0.113.42',
    p2_device: 'dev_fp_1120c',
    p2_addr: '742 Evergreen Terrace Apt 2B Austin TX 78701'
  };

  var isUnlocked = false;
  var currentPlatform = 'Manual / Web Order';

  function $(id) { return document.getElementById(id); }

  function hasChromeStorage() {
    return typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  }

  function isValidKeyFormat(raw) {
    return /^(DK12|BP1|DKB|CE3)\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}$/.test(String(raw || '').trim());
  }

  function switchTab(name) {
    document.querySelectorAll('.tab').forEach(function (t) {
      t.classList.toggle('is-active', t.getAttribute('data-tab') === name);
    });
    document.querySelectorAll('.panel').forEach(function (p) {
      p.classList.toggle('is-active', p.id === 'tab-' + name);
    });
  }

  function readInput() {
    return {
      platform: currentPlatform,
      merchant: 'Merchant Store',
      disputed: {
        id: $('d_id').value.trim(),
        date: $('d_date').value.trim(),
        amount: $('d_amount').value.trim(),
        cardLast4: $('d_last4').value.trim(),
        email: $('d_email').value.trim(),
        ip: $('d_ip').value.trim(),
        deviceId: $('d_device').value.trim(),
        shippingAddress: $('d_addr').value.trim(),
        tracking: $('d_tracking').value.trim()
      },
      prior1: {
        id: $('p1_id').value.trim(),
        date: $('p1_date').value.trim(),
        amount: $('p1_amount').value.trim(),
        undisputed: $('p1_undisputed').checked,
        email: $('p1_email').value.trim(),
        ip: $('p1_ip').value.trim(),
        deviceId: $('p1_device').value.trim(),
        shippingAddress: $('p1_addr').value.trim()
      },
      prior2: {
        id: $('p2_id').value.trim(),
        date: $('p2_date').value.trim(),
        amount: $('p2_amount').value.trim(),
        undisputed: $('p2_undisputed').checked,
        email: $('p2_email').value.trim(),
        ip: $('p2_ip').value.trim(),
        deviceId: $('p2_device').value.trim(),
        shippingAddress: $('p2_addr').value.trim()
      }
    };
  }

  function applyState(st) {
    if (!st) return;
    currentPlatform = st.platform || currentPlatform;
    FIELDS.forEach(function (id) {
      if (st[id] !== undefined) $(id).value = st[id];
    });
    if (st.p1_undisputed !== undefined) $('p1_undisputed').checked = !!st.p1_undisputed;
    if (st.p2_undisputed !== undefined) $('p2_undisputed').checked = !!st.p2_undisputed;
  }

  function saveState() {
    var st = { platform: currentPlatform, p1_undisputed: $('p1_undisputed').checked, p2_undisputed: $('p2_undisputed').checked };
    FIELDS.forEach(function (id) { st[id] = $(id).value; });
    if (hasChromeStorage()) chrome.storage.local.set({ ce30_state_v1: st });
  }

  function renderVerdict() {
    var input = readInput();
    var res = window.CE30Engine.evaluateCE30(input);
    var banner = $('verdictBanner');
    banner.className = 'verdict-card ' + (res.eligible ? 'is-ok' : res.status === 'PARTIAL' ? 'is-warn' : 'is-fail');
    $('verdictTitle').textContent = res.eligible
      ? 'CE 3.0 ELIGIBLE (' + res.score + '/100)'
      : res.status === 'PARTIAL'
        ? 'PARTIAL MATCH (' + res.score + '/100)'
        : 'NOT YET ELIGIBLE (' + res.score + '/100)';
    $('verdictSub').textContent = res.eligible
      ? 'Liability shift criteria met: 2 prior undisputed txs (120-365d) + ' + res.matched.length + '/4 matches incl. IP/Device.'
      : res.gaps[0] || 'Add 2 prior undisputed orders and >=2 matching elements (at least 1 IP or Device ID).';

    var winHtml = '';
    [['Prior Tx #1', res.windows.prior1], ['Prior Tx #2', res.windows.prior2]].forEach(function (pair) {
      var cls = pair[1].ok ? 'tag-pass' : 'tag-fail';
      winHtml += '<div class="row-item"><span>' + pair[0] + ': ' + pair[1].reason + '</span><span class="' + cls + '">' + (pair[1].ok ? 'PASS' : 'FAIL') + '</span></div>';
    });
    $('windowChecks').innerHTML = winHtml;

    var elHtml = '';
    res.matched.forEach(function (m) {
      elHtml += '<div class="row-item"><span>' + m.label + (m.requireIpOrDevice ? ' [Anchor]' : '') + '</span><span class="tag-pass">MATCH</span></div>';
    });
    res.partial.forEach(function (m) {
      elHtml += '<div class="row-item"><span>' + m.label + '</span><span class="tag-warn">1/2 ONLY</span></div>';
    });
    res.missing.forEach(function (m) {
      elHtml += '<div class="row-item"><span>' + m.label + '</span><span class="tag-fail">MISS</span></div>';
    });
    $('elementChecks').innerHTML = elHtml;

    var gapsCard = $('gapsCard');
    if (res.gaps.length) {
      gapsCard.hidden = false;
      $('gapsList').innerHTML = res.gaps.map(function (g) {
        return '<li>' + g.replace(/</g, '&lt;') + '</li>';
      }).join('');
    } else {
      gapsCard.hidden = true;
    }

    $('draftMode').textContent = isUnlocked ? 'Clean Export Active' : 'Watermarked Preview';
    $('packetPreview').value = window.CE30Engine.buildPacketText(input, res, { unlocked: isUnlocked });
    return { input: input, res: res };
  }

  function showNotice(msg) {
    var el = $('scanNotice');
    el.textContent = msg;
    el.hidden = false;
  }

  function scanActiveTab() {
    if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.scripting) {
      showNotice('Tab scanning runs inside Chrome/Edge extension mode. Use Load Sample Case to preview.');
      return;
    }
    chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
      var tab = tabs && tabs[0];
      if (!tab || !tab.id) {
        showNotice('No active tab detected.');
        return;
      }
      chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: function () { return { url: location.href, text: (document.body && document.body.innerText) || '' }; }
      }, function (results) {
        if (chrome.runtime.lastError || !results || !results[0] || !results[0].result) {
          showNotice('Could not read this page (restricted browser page). Paste details or click Load Sample Case.');
          return;
        }
        var payload = results[0].result;
        var parsed = window.CE30Engine.extractFromPageText(payload.url, payload.text);
        currentPlatform = parsed.platform;
        if (parsed.id) $('d_id').value = parsed.id;
        if (parsed.date) $('d_date').value = parsed.date;
        if (parsed.amount) $('d_amount').value = parsed.amount;
        if (parsed.email) $('d_email').value = parsed.email;
        if (parsed.ip) $('d_ip').value = parsed.ip;
        if (parsed.cardLast4) $('d_last4').value = parsed.cardLast4;
        saveState();
        renderVerdict();
        showNotice('Scanned ' + parsed.platform + ': extracted ' + Object.keys(parsed).filter(function (k) { return k !== 'platform' && parsed[k]; }).length + ' fields locally.');
      });
    });
  }

  function downloadFile(filename, content, mime) {
    var blob = new Blob([content], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  $('ctaSingle').href = PRICING_CONFIG.singleVaultUrl;
  $('ctaStarter').href = PRICING_CONFIG.starterPackUrl;

  document.querySelectorAll('.tab').forEach(function (t) {
    t.addEventListener('click', function () {
      var name = t.getAttribute('data-tab');
      if (name === 'verdict' || name === 'packet') renderVerdict();
      switchTab(name);
    });
  });

  $('btnScanTab').addEventListener('click', scanActiveTab);
  $('btnLoadSample').addEventListener('click', function () {
    applyState(SAMPLE_CASE);
    saveState();
    renderVerdict();
    showNotice('Loaded sample eligible Stripe 10.4 dispute (3/4 matching elements, 180d & 240d prior).');
  });
  $('btnClear').addEventListener('click', function () {
    FIELDS.forEach(function (id) { $(id).value = ''; });
    $('p1_undisputed').checked = true;
    $('p2_undisputed').checked = true;
    saveState();
    renderVerdict();
    showNotice('Cleared local workspace.');
  });
  $('btnEvaluate').addEventListener('click', function () {
    saveState();
    renderVerdict();
    switchTab('verdict');
  });
  $('btnToPacket').addEventListener('click', function () {
    renderVerdict();
    switchTab('packet');
  });

  $('btnCopy').addEventListener('click', function () {
    var txt = $('packetPreview').value;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () {
        $('btnCopy').textContent = 'Copied!';
        setTimeout(function () { $('btnCopy').textContent = 'Copy Summary'; }, 1400);
      });
    }
  });
  $('btnDownloadTxt').addEventListener('click', function () {
    var pack = renderVerdict();
    var id = (pack.input.disputed.id || 'draft').replace(/[^a-z0-9_-]/gi, '');
    downloadFile('ce30-evidence-' + id + '.txt', $('packetPreview').value, 'text/plain;charset=utf-8');
  });
  $('btnDownloadJson').addEventListener('click', function () {
    var pack = renderVerdict();
    var id = (pack.input.disputed.id || 'draft').replace(/[^a-z0-9_-]/gi, '');
    downloadFile('ce30-evidence-' + id + '.json', JSON.stringify({ watermarked: !isUnlocked, input: pack.input, evaluation: pack.res }, null, 2), 'application/json');
  });

  $('btnUnlock').addEventListener('click', function () {
    var k = $('licenseKey').value.trim();
    if (!isValidKeyFormat(k)) {
      $('unlockMsg').textContent = 'Invalid key format. Use a DK12., BP1., DKB., or CE3. license key.';
      return;
    }
    isUnlocked = true;
    if (hasChromeStorage()) chrome.storage.local.set({ ce30_license_key_v1: k });
    $('unlockMsg').textContent = 'Clean unwatermarked export enabled locally.';
    renderVerdict();
  });

  FIELDS.forEach(function (id) { $(id).addEventListener('input', saveState); });
  $('p1_undisputed').addEventListener('change', saveState);
  $('p2_undisputed').addEventListener('change', saveState);

  if (hasChromeStorage()) {
    chrome.storage.local.get([STORAGE_KEY, UNLOCK_KEY], function (data) {
      if (data && data[STORAGE_KEY]) applyState(data[STORAGE_KEY]);
      if (data && data[UNLOCK_KEY] && isValidKeyFormat(data[UNLOCK_KEY])) {
        isUnlocked = true;
        $('licenseKey').value = data[UNLOCK_KEY];
        $('unlockMsg').textContent = 'Saved key active.';
      }
      renderVerdict();
    });
  } else {
    renderVerdict();
  }
})();
