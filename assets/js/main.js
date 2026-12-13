(function() {
  "use strict";

  /**
   * Easy selector helper function
   */
  const select = (el, all = false) => {
    el = el.trim();
    if (all) {
      return [...document.querySelectorAll(el)];
    } else {
      return document.querySelector(el);
    }
  };

  /**
   * Easy event listener function
   */
  const on = (type, el, listener, all = false) => {
    const selectEl = select(el, all);
    if (selectEl) {
      if (all && Array.isArray(selectEl)) {
        selectEl.forEach(e => e.addEventListener(type, listener));
      } else if (!all) {
        selectEl.addEventListener(type, listener);
      }
    }
  };

  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scrollBehavior = () => reducedMotion() ? 'auto' : 'smooth';

  // One cross-fade for every page/menu change; browsers without View Transitions switch instantly.
  const swap = (change) => document.startViewTransition && !reducedMotion() ? document.startViewTransition(change) : change();

  /**
   * Mobile nav toggle
   */
  const setMenuOpen = (open) => {
    const toggle = select('.mobile-nav-toggle');
    select('#navbar')?.classList.toggle('navbar-mobile', open);
    if (!toggle) return;
    toggle.setAttribute('aria-expanded', open);
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    toggle.querySelector('use')?.setAttribute('href', `#${open ? 'dismiss' : 'menu'}`);
  };

  on('click', '.mobile-nav-toggle', () => {
    swap(() => setMenuOpen(!select('#navbar')?.classList.contains('navbar-mobile')));
  });

  /**
   * Scroll with offset on links with a class name .nav-link
   */
  on('click', '#navbar .nav-link', function(e) {
    const section = select(this.hash);
    if (section) {
      e.preventDefault();

      const navbar = select('#navbar');
      const header = select('#header');
      const sections = select('section', true);
      const navlinks = select('#navbar .nav-link', true);

      swap(() => {
        navlinks?.forEach((item) => item.classList.toggle('active', item === this));
        if (navbar?.classList.contains('navbar-mobile')) setMenuOpen(false);
        header?.classList.toggle('header-top', this.hash !== '#header');
        sections?.forEach((item) => item.classList.toggle('section-show', item === section));
        window.scrollTo(0, 0);
      });
    }
  }, true);

  /**
   * Activate/show sections on load with hash links
   */
  window.addEventListener('load', () => {
    if (window.location.hash) {
      const initial_nav = select(window.location.hash);

      if (initial_nav) {
        const header = select('#header');
        const navlinks = select('#navbar .nav-link', true);

        header?.classList.add('header-top');

        navlinks?.forEach((item) => {
          if (item.getAttribute('href') === window.location.hash) {
            item.classList.add('active');
          } else {
            item.classList.remove('active');
          }
        });

        initial_nav.classList.add('section-show');
      }
    }
  });

  /**
   * Skills bars fill when they scroll into view
   */
  const skillsContent = select('.skills-content');
  if (skillsContent && 'IntersectionObserver' in window) {
    const skillsObserver = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      select('.progress .progress-bar', true).forEach((el) => {
        el.style.width = `${el.getAttribute('aria-valuenow')}%`;
      });
      skillsObserver.disconnect();
    }, { rootMargin: '0px 0px -20% 0px' });
    skillsObserver.observe(skillsContent);
  }

  /**
   * Portfolio filter
   */
  const quotes = select('.zquotes-slider');
  if (quotes) {
    const track = quotes.querySelector('.zquotes-track');
    for (const slide of [...track.children]) {
      const copy = slide.cloneNode(true);
      copy.setAttribute('aria-hidden', 'true');
      track.append(copy);
    }
    quotes.classList.add('is-marquee');
  }

  const filterButtons = select('#portfolio-flters button', true);
  filterButtons.forEach((button) => button.addEventListener('click', () => {
    filterButtons.forEach((el) => {
      el.classList.toggle('filter-active', el === button);
      el.setAttribute('aria-pressed', el === button);
    });
    select('.portfolio-item', true).forEach((item) => {
      item.hidden = !item.matches(button.dataset.filter);
    });
  }));

  /**
   * Portfolio image dialog
   */
  const lightbox = select('.lightbox');
  if (lightbox) {
    const lightboxImg = lightbox.querySelector('img');
    let opener = null;
    on('click', '.portfolio-lightbox', function(e) {
      e.preventDefault();
      opener = this;
      lightboxImg.src = this.getAttribute('href');
      lightbox.querySelector('figcaption').textContent = this.title;
      lightbox.showModal();
    }, true);
    lightbox.querySelector('.lightbox-close').addEventListener('click', () => lightbox.close());
    // a click on the backdrop lands on the dialog element itself
    lightbox.addEventListener('click', (e) => { if (e.target === lightbox) lightbox.close(); });
    lightbox.addEventListener('close', () => opener?.focus());
  }

  /**
   * Back to top button visibility and click handler
   */
  window.addEventListener('scroll', () => {
    const toTop = select('.zisToTop');
    if (!toTop) return;
    window.scrollY > 300 ? toTop.classList.add('show') : toTop.classList.remove('show');
  });

  on('click', '.zisToTop', (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
  });

})();