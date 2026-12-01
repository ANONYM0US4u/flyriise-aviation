(function () {
  window.__fx = true;

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var header = document.getElementById('header');
  if (header) {
    var onScroll = function () { header.classList.toggle('is-stuck', window.scrollY > 8); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  var items = document.querySelectorAll('.reveal');
  if (reduce || !('IntersectionObserver' in window)) {
    items.forEach(function (el) { el.classList.add('is-in'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    items.forEach(function (el, i) { el.style.transitionDelay = (i % 3) * 70 + 'ms'; io.observe(el); });
  }

  var mnav = document.getElementById('mnav');
  var burger = document.querySelector('.burger');
  function openMnav() {
    if (!mnav) return;
    mnav.classList.add('is-open');
    mnav.setAttribute('aria-hidden', 'false');
    if (burger) burger.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
  }
  function closeMnav() {
    if (!mnav) return;
    mnav.classList.remove('is-open');
    mnav.setAttribute('aria-hidden', 'true');
    if (burger) burger.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
  }
  if (burger) burger.addEventListener('click', openMnav);
  if (mnav) mnav.querySelectorAll('[data-mclose], .mnav__links a, .mnav__actions a').forEach(function (b) {
    b.addEventListener('click', closeMnav);
  });

  var modal = document.getElementById('enquiry');
  var lastFocus = null;

  function openModal() {
    closeMnav();
    lastFocus = document.activeElement;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    var f = modal.querySelector('input, select');
    if (f) setTimeout(function () { f.focus(); }, 60);
  }

  function closeModal() {
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    if (lastFocus) lastFocus.focus();
  }

  document.querySelectorAll('.js-enquire').forEach(function (b) {
    b.addEventListener('click', function () {
      if (modal) {
        openModal();
        return;
      }
      var form = document.querySelector('form.js-lead-form');
      if (!form) return;
      var top = form.getBoundingClientRect().top + window.scrollY - 120;
      window.scrollTo({ top: top, behavior: reduce ? 'auto' : 'smooth' });
      var f = form.querySelector('input, select');
      if (f) setTimeout(function () { f.focus({ preventScroll: true }); }, reduce ? 0 : 420);
    });
  });

  if (modal) {
    modal.setAttribute('aria-hidden', 'true');
    modal.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', closeModal); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && modal.classList.contains('is-open')) closeModal();
      if (e.key === 'Tab' && modal.classList.contains('is-open')) {
        var f = modal.querySelectorAll('input, select, button, a[href]');
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
  }

  function successPanel(form) {
    var wrap = document.createElement('div');
    wrap.style.cssText = 'text-align:center;padding:26px 4px';
    wrap.innerHTML =
      '<div style="width:52px;height:52px;border-radius:50%;background:#EAF7F1;display:grid;place-items:center;margin:0 auto 16px">' +
      '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#12805C" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m20 6-11 11-5-5"/></svg></div>' +
      '<h3 style="font-size:18px;margin-bottom:8px">Enquiry received</h3>' +
      '<p style="font-size:14px;color:#4A5A70;line-height:1.6">A counsellor will call you within one working day. For anything urgent, WhatsApp us on ' +
      '<a href="' + (form.dataset.wa || '#') + '" style="color:#A9853F;font-weight:600">WhatsApp</a>.</p>';
    form.replaceWith(wrap);
    wrap.setAttribute('role', 'status');
    wrap.setAttribute('tabindex', '-1');
    wrap.focus();
  }

  document.querySelectorAll('form.js-lead-form').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (typeof form.reportValidity === 'function' && !form.reportValidity()) return;

      var btn = form.querySelector('button[type=submit]');
      var err = form.querySelector('.form-error');
      var original = btn ? btn.innerHTML : '';
      if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }
      if (err) err.hidden = true;

      var body = new URLSearchParams();
      new FormData(form).forEach(function (value, key) { body.append(key, value); });

      fetch('/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString()
      })
        .then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          successPanel(form);
        })
        .catch(function () {
          if (btn) { btn.disabled = false; btn.innerHTML = original; }
          if (err) err.hidden = false;
        });
    });
  });
})();
