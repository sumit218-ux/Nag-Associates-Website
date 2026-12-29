(function () {
  /* Menu */
  var menu = document.querySelector('.menu'), nav = document.getElementById('nav');
  function setMenu(open) { nav.classList.toggle('open', open); menu.setAttribute('aria-expanded', open); }
  menu.addEventListener('click', function () { setMenu(!nav.classList.contains('open')); });
  nav.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); menu.focus(); } });

  /* Drawings that play once, when first seen */
  var plays = document.querySelectorAll('#traverse, #plotter');
  if ('IntersectionObserver' in window) {
    var seen = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('play'); seen.unobserve(e.target); } });
    }, { threshold: 0.15 });
    plays.forEach(function (el) { seen.observe(el); });
  } else plays.forEach(function (el) { el.classList.add('play'); });

  /* Services: one open at a time. On phones the open one can be closed again. */
  var items = [].slice.call(document.querySelectorAll('#svc > li'));
  var wide = window.matchMedia('(min-width: 900px)');
  function pick(li, open) {
    items.forEach(function (x) {
      var on = x === li && open;
      x.classList.toggle('on', on);
      x.firstElementChild.setAttribute('aria-expanded', on);
    });
  }
  items.forEach(function (li) {
    var b = li.firstElementChild;
    b.addEventListener('click', function () { pick(li, wide.matches || !li.classList.contains('on')); });
    b.addEventListener('pointerenter', function (e) { if (wide.matches && e.pointerType === 'mouse' && !li.classList.contains('on')) pick(li, true); });
  });
  wide.addEventListener('change', function () { if (wide.matches && !document.querySelector('#svc > .on')) pick(items[0], true); });

  /* Enquiry form: opens WhatsApp or email with the details filled in */
  var form = document.getElementById('contactForm'), note = document.getElementById('formNote');
  var needed = { name: 'Enter your name.', phone: 'Enter your phone number so we can call you back.' };
  function mark(el, bad) {
    el.setAttribute('aria-invalid', bad);
    document.getElementById(el.name + 'Err').textContent = bad ? needed[el.name] : '';
  }
  form.addEventListener('input', function (e) { if (needed[e.target.name] && e.target.value.trim()) mark(e.target, false); });
  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var d = new FormData(form), missing = null;
    Object.keys(needed).forEach(function (n) {
      var el = form.elements[n], bad = !el.value.trim();
      mark(el, bad);
      if (bad && !missing) missing = el;
    });
    if (missing) { note.textContent = ''; missing.focus(); return; }
    var text = 'Enquiry from website\nName: ' + d.get('name').trim() + '\nPhone: ' + d.get('phone').trim() + '\nService: ' + d.get('service') + '\nMessage: ' + d.get('message');
    if (d.get('via') === 'email') {
      note.textContent = 'Your email app is opening. Press send there to finish.';
      window.location.href = 'mailto:nag_associates@outlook.com?subject=' + encodeURIComponent('Website enquiry: ' + d.get('service')) + '&body=' + encodeURIComponent(text);
    } else {
      note.textContent = 'WhatsApp is opening. Press send there to finish.';
      window.open('https://wa.me/919564295656?text=' + encodeURIComponent(text), '_blank', 'noopener');
    }
  });

  /* The round WhatsApp button steps aside where it would cover the form or footer */
  var wa = document.querySelector('.wa'), near = [];
  if ('IntersectionObserver' in window) {
    var aside = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        near = near.filter(function (x) { return x !== e.target; });
        if (e.isIntersecting) near.push(e.target);
      });
      wa.classList.toggle('away', near.length > 0);
    }, { rootMargin: '0px 0px -25% 0px' });
    [document.getElementById('contact'), document.querySelector('.footer')].forEach(function (el) { aside.observe(el); });
  }

  document.getElementById('year').textContent = new Date().getFullYear();
})();
