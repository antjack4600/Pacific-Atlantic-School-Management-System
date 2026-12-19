(() => {
  const KEY = 'pasms_cookie_consent_v1';
  function read() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } }
  function write(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} }
  function apply(consent) {
    // No non-essential scripts are loaded by default. This gate is for future scripts.
    window.PASMS_CONSENT = consent;
    document.documentElement.dataset.cookieConsent = consent?.status || 'unset';
  }
  function ensureBanner() {
    if (document.getElementById('cookieBanner')) return;
    const banner = document.createElement('div');
    banner.id = 'cookieBanner';
    banner.className = 'cookie-banner';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-label', 'Cookie preferences');
    // classes only: the site CSP (style-src 'self') blocks inline styles.
    banner.innerHTML = `
      <div class="cookie-banner-text">
        <strong>Cookie choices</strong><br>
        We use necessary storage for core site function. Non-essential analytics/marketing scripts are blocked until you choose.
        <a href="privacy.html">Privacy Policy</a> · <a href="terms.html">Terms</a> · <a href="cookie-policy.html">Cookie Policy</a>
      </div>
      <div class="cookie-banner-actions">
        <button id="cookieReject" class="cookie-btn" type="button">Reject non-essential</button>
        <button id="cookieCustomize" class="cookie-btn" type="button">Necessary only</button>
        <button id="cookieAccept" class="cookie-btn primary" type="button">Accept all</button>
      </div>`;
    document.body.appendChild(banner);
    const close = (status) => { const v = { status, ts: new Date().toISOString() }; write(v); apply(v); banner.remove(); };
    banner.querySelector('#cookieAccept').onclick = () => close('accepted');
    banner.querySelector('#cookieReject').onclick = () => close('rejected');
    banner.querySelector('#cookieCustomize').onclick = () => close('necessary_only');
  }
  const existing = read();
  window.PASMS_OPEN_COOKIE_SETTINGS = () => { try { localStorage.removeItem(KEY); } catch {} ensureBanner(); };
  if (existing && existing.status) { apply(existing); return; }
  apply({ status: 'unset' });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ensureBanner);
  else ensureBanner();
})();
