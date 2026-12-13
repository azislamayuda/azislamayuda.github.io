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

  const scrollBehavior = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';

  /**
   * Scrolls to window top with smooth behavior
   */
  const scrollto = () => {
    window.scrollTo({
      top: 0,
      behavior: scrollBehavior()
    });
  };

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
    setMenuOpen(!select('#navbar')?.classList.contains('navbar-mobile'));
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

      navlinks?.forEach((item) => {
        item.classList.remove('active');
      });

      this.classList.add('active');

      if (navbar?.classList.contains('navbar-mobile')) setMenuOpen(false);

      if (this.hash === '#header') {
        header?.classList.remove('header-top');
        sections?.forEach((item) => {
          item.classList.remove('section-show');
        });
        return;
      }

      if (header && !header.classList.contains('header-top')) {
        header.classList.add('header-top');
        setTimeout(() => {
          sections?.forEach((item) => {
            item.classList.remove('section-show');
          });
          section.classList.add('section-show');
        }, 350);
      } else {
        sections?.forEach((item) => {
          item.classList.remove('section-show');
        });
        section?.classList.add('section-show');
      }

      scrollto();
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

        setTimeout(() => {
          initial_nav.classList.add('section-show');
        }, 350);

        scrollto();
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
  const quotesToggle = select('.zquotes-toggle');
  if (quotes && quotesToggle) {
    const track = quotes.querySelector('.zquotes-track');
    for (const slide of [...track.children]) {
      const copy = slide.cloneNode(true);
      copy.setAttribute('aria-hidden', 'true');
      track.append(copy);
    }
    quotes.classList.add('is-marquee');
    quotesToggle.hidden = false;
    quotesToggle.addEventListener('click', () => {
      const paused = quotes.classList.toggle('is-paused');
      quotesToggle.setAttribute('aria-label', paused ? 'Play quotes' : 'Pause quotes');
      quotesToggle.querySelector('use').setAttribute('href', paused ? '#play' : '#pause');
    });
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