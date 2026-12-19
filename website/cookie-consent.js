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
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-label', 'Cookie preferences');
    banner.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;z-index:9999;background:#111827;color:#fff;padding:16px;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.35);display:flex;gap:12px;flex-wrap:wrap;align-items:center;max-width:980px;margin:0 auto;';
    banner.innerHTML = `
      <div style="flex:1;min-width:240px;font:14px/1.5 system-ui,sans-serif;">
        <strong>Cookie choices</strong><br>
        We use necessary storage for core site function. Non-essential analytics/marketing scripts are blocked until you choose.
        <a href="privacy.html" style="color:#93c5fd;">Privacy Policy</a> · <a href="terms.html" style="color:#93c5fd;">Terms</a> · <a href="cookie-policy.html" style="color:#93c5fd;">Cookie Policy</a>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button id="cookieReject" type="button" style="padding:10px 14px;border-radius:8px;border:1px solid #475569;background:#1f2937;color:#fff;cursor:pointer;">Reject non-essential</button>
        <button id="cookieCustomize" type="button" style="padding:10px 14px;border-radius:8px;border:1px solid #475569;background:#1f2937;color:#fff;cursor:pointer;">Necessary only</button>
        <button id="cookieAccept" type="button" style="padding:10px 14px;border-radius:8px;border:0;background:#2563eb;color:#fff;cursor:pointer;font-weight:600;">Accept all</button>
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
