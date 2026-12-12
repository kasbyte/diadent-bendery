(function () {
  'use strict';

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointerQuery = window.matchMedia('(hover: hover) and (pointer: fine)');

  function prefersReducedMotion() {
    return reducedMotionQuery.matches;
  }

  /* ========================================================================
     1 & 5. Shared rAF Scroll Pipeline: Progress Bar + Image Parallax
     ======================================================================== */
  function initScrollEffects() {
    let progressBar = document.querySelector('.scroll-progress');
    if (!progressBar) {
      progressBar = document.createElement('div');
      progressBar.className = 'scroll-progress';
      progressBar.setAttribute('aria-hidden', 'true');
      document.body.prepend(progressBar);
    }

    const parallaxFrames = prefersReducedMotion()
      ? []
      : Array.from(document.querySelectorAll('.hero__frame, .process-visual__frame')).filter(
          (frame) => frame.querySelector('img')
        );

    parallaxFrames.forEach((frame) => frame.classList.add('has-parallax'));

    let rafId = 0;

    function updateFrame() {
      rafId = 0;

      // Read phase (batched before DOM writes to prevent layout thrash)
      const scrollY = window.scrollY || window.pageYOffset || 0;
      const docEl = document.documentElement;
      const vh = window.innerHeight || docEl.clientHeight || 1;
      const maxScroll = Math.max(0, docEl.scrollHeight - vh);
      const progress = maxScroll > 0 ? Math.min(1, Math.max(0, scrollY / maxScroll)) : 0;

      const parallaxUpdates = [];
      if (parallaxFrames.length && !prefersReducedMotion()) {
        for (let i = 0; i < parallaxFrames.length; i += 1) {
          const frame = parallaxFrames[i];
          const rect = frame.getBoundingClientRect();
          if (rect.bottom < -80 || rect.top > vh + 80) continue;

          const centerOffset = rect.top + rect.height * 0.5 - vh * 0.5;
          const denom = vh * 0.5 + rect.height * 0.5;
          const normalized = Math.max(-1, Math.min(1, centerOffset / denom));
          const maxShift = Math.min(18, rect.height * 0.04);
          const translateY = (-normalized * maxShift).toFixed(2);
          const scale = (1.045 + Math.abs(normalized) * 0.03).toFixed(4);

          parallaxUpdates.push({ frame, translateY, scale });
        }
      }

      // Write phase
      progressBar.style.transform = 'scaleX(' + progress.toFixed(4) + ')';
      progressBar.classList.toggle('is-active', scrollY > 4);

      for (let i = 0; i < parallaxUpdates.length; i += 1) {
        const item = parallaxUpdates[i];
        item.frame.style.setProperty('--parallax-y', item.translateY + 'px');
        item.frame.style.setProperty('--parallax-scale', item.scale);
      }
    }

    function scheduleUpdate() {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateFrame);
      }
    }

    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });
    scheduleUpdate();
  }

  /* ========================================================================
     2. Staggered Scroll-Reveal Choreography
     ======================================================================== */
  function initRevealsAndStagger() {
    const revealNodes = document.querySelectorAll('.reveal, [data-reveal]');

    if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
      revealNodes.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' }
    );

    revealNodes.forEach((el) => {
      if (!el.classList.contains('is-visible')) {
        revealObserver.observe(el);
      }
    });

    const staggerGroups = [
      { container: '.pillars', item: '.pillar' },
      { container: '.steps', item: '.step-card' },
      { container: '.service-list', item: '.service-list__item' },
      { container: '.faq-list', item: '.faq-item' },
      { container: '.standards-grid', item: '.standard-card' },
      { container: '.week-strip', item: '.week-day' },
    ];

    const staggerObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-stagger-visible');
            staggerObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -20px 0px' }
    );

    staggerGroups.forEach(({ container, item }) => {
      document.querySelectorAll(container).forEach((groupEl) => {
        const children = Array.from(groupEl.children).filter((child) => child.matches(item));
        if (!children.length) return;

        children.forEach((child, idx) => {
          child.classList.add('stagger-item');
          child.style.setProperty('--stagger-index', String(idx));
        });

        groupEl.classList.add('stagger-ready');

        const hiddenPanel = groupEl.closest('.service-panel[hidden]');
        if (!hiddenPanel) {
          staggerObserver.observe(groupEl);
        }
      });
    });
  }

  /* ========================================================================
     3. Sliding Pill Indicator for .service-tabs
     ======================================================================== */
  function initServiceTabSlider() {
    const tablists = document.querySelectorAll('.service-tabs');
    if (!tablists.length || prefersReducedMotion()) return;

    tablists.forEach((tablist) => {
      const tabs = Array.from(tablist.querySelectorAll('.service-tab'));
      if (!tabs.length) return;

      let slider = tablist.querySelector('.service-tabs__slider');
      if (!slider) {
        slider = document.createElement('span');
        slider.className = 'service-tabs__slider is-instant';
        slider.setAttribute('aria-hidden', 'true');
        tablist.prepend(slider);
      }

      tablist.classList.add('has-slider');

      let syncRaf = 0;

      function positionSlider(instant) {
        const activeTab =
          tabs.find((tab) => tab.getAttribute('aria-selected') === 'true') || tabs[0];
        if (!activeTab) return;

        const x = activeTab.offsetLeft;
        const y = activeTab.offsetTop;
        const width = activeTab.offsetWidth;
        const height = activeTab.offsetHeight;

        if (width === 0 || height === 0) return;

        if (instant) {
          slider.classList.add('is-instant');
        }

        slider.style.width = width + 'px';
        slider.style.height = height + 'px';
        slider.style.transform = 'translate3d(' + x + 'px, ' + y + 'px, 0)';
        slider.classList.add('is-ready');

        if (instant) {
          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(() => {
              slider.classList.remove('is-instant');
            });
          });
        }
      }

      function scheduleSync(instant) {
        if (syncRaf) window.cancelAnimationFrame(syncRaf);
        syncRaf = window.requestAnimationFrame(() => {
          syncRaf = 0;
          positionSlider(instant);
        });
      }

      // Observe aria-selected updates (covers clicks, keyboard arrows, and [data-open-service] jumps)
      const attrObserver = new MutationObserver(() => scheduleSync(false));
      tabs.forEach((tab) => {
        attrObserver.observe(tab, { attributes: true, attributeFilter: ['aria-selected'] });
      });

      if ('ResizeObserver' in window) {
        const resizeObserver = new ResizeObserver(() => scheduleSync(true));
        resizeObserver.observe(tablist);
        tabs.forEach((tab) => resizeObserver.observe(tab));
      } else {
        window.addEventListener('resize', () => scheduleSync(true), { passive: true });
      }

      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => scheduleSync(true));
      }

      positionSlider(true);
    });
  }

  /* ========================================================================
     4. Smooth Panel Crossfade & Slide-Up (.service-panel & .triage-result)
     ======================================================================== */
  function initPanelTransitions() {
    if (prefersReducedMotion()) return;

    // Service panels
    const servicePanels = document.querySelectorAll('.service-panel');
    servicePanels.forEach((panel) => {
      let wasHidden = panel.hidden;

      const observer = new MutationObserver(() => {
        const isHidden = panel.hidden;
        if (wasHidden && !isHidden) {
          panel.classList.remove('is-panel-entering');
          const list = panel.querySelector('.service-list.stagger-ready');
          if (list) {
            list.classList.remove('is-stagger-visible');
          }

          window.requestAnimationFrame(() => {
            panel.classList.add('is-panel-entering');
            if (list) {
              list.classList.add('is-stagger-visible');
            }
          });
        }
        wasHidden = isHidden;
      });

      observer.observe(panel, { attributes: true, attributeFilter: ['hidden'] });
      panel.addEventListener('animationend', () => {
        panel.classList.remove('is-panel-entering');
      });
    });

    // Triage recommendation card
    const triageResults = document.querySelectorAll('.triage-result');
    triageResults.forEach((resultEl) => {
      let pendingRaf = 0;
      let isAnimatingSelf = false;

      function triggerTriageEnter() {
        if (resultEl.hidden) return;
        if (pendingRaf) window.cancelAnimationFrame(pendingRaf);

        isAnimatingSelf = true;
        resultEl.classList.remove('is-triage-entering');
        pendingRaf = window.requestAnimationFrame(() => {
          pendingRaf = 0;
          resultEl.classList.add('is-triage-entering');
          window.requestAnimationFrame(() => {
            isAnimatingSelf = false;
          });
        });
      }

      const observer = new MutationObserver(() => {
        if (isAnimatingSelf) return;
        triggerTriageEnter();
      });

      observer.observe(resultEl, {
        attributes: true,
        attributeFilter: ['hidden', 'data-state', 'data-active', 'data-triage'],
        childList: true,
        subtree: true,
        characterData: true,
      });

      resultEl.addEventListener('animationend', () => {
        isAnimatingSelf = true;
        resultEl.classList.remove('is-triage-entering');
        window.requestAnimationFrame(() => {
          isAnimatingSelf = false;
        });
      });
    });
  }

  /* ========================================================================
     6. Magnetic Subtle Hover Lift & Radial Cursor Sheen (Pointer Only)
     ======================================================================== */
  function initMagneticSheen() {
    if (prefersReducedMotion() || !finePointerQuery.matches) return;

    const selector = '.btn--primary, .step-card, .phone-card, .pillar, .standard-card';
    const elements = document.querySelectorAll(selector);

    elements.forEach((el) => {
      el.classList.add('is-magnetic');
      const isPrimaryBtn = el.classList.contains('btn--primary');
      const maxOffset = isPrimaryBtn ? 3 : 2;

      let pointerRaf = 0;
      let lastX = 0;
      let lastY = 0;

      function applyPointer() {
        pointerRaf = 0;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;

        const relX = lastX - rect.left;
        const relY = lastY - rect.top;
        const normX = (relX / rect.width - 0.5) * 2;
        const normY = (relY / rect.height - 0.5) * 2;

        const magX = Math.max(-maxOffset, Math.min(maxOffset, normX * maxOffset));
        const magY = Math.max(-maxOffset, Math.min(maxOffset, normY * maxOffset));

        el.style.setProperty('--mx', relX.toFixed(1) + 'px');
        el.style.setProperty('--my', relY.toFixed(1) + 'px');
        el.style.setProperty('--mag-x', magX.toFixed(2) + 'px');
        el.style.setProperty('--mag-y', magY.toFixed(2) + 'px');
      }

      el.addEventListener(
        'pointermove',
        (event) => {
          if (event.pointerType && event.pointerType !== 'mouse' && event.pointerType !== 'pen') {
            return;
          }
          lastX = event.clientX;
          lastY = event.clientY;
          if (!pointerRaf) {
            pointerRaf = window.requestAnimationFrame(applyPointer);
          }
        },
        { passive: true }
      );

      el.addEventListener(
        'pointerleave',
        () => {
          if (pointerRaf) {
            window.cancelAnimationFrame(pointerRaf);
            pointerRaf = 0;
          }
          el.style.setProperty('--mag-x', '0px');
          el.style.setProperty('--mag-y', '0px');
        },
        { passive: true }
      );
    });
  }

  /* ========================================================================
     7. Smooth Animated FAQ Panel Height/Opacity Reveal
     ======================================================================== */
  function initFAQMotion() {
    if (prefersReducedMotion()) return;

    const faqLists = document.querySelectorAll('.faq-list');
    faqLists.forEach((list) => {
      const panels = list.querySelectorAll('.faq-panel');
      if (!panels.length) return;

      panels.forEach((panel) => {
        if (panel.querySelector(':scope > .faq-panel__content')) return;
        const wrapper = document.createElement('div');
        wrapper.className = 'faq-panel__content';
        while (panel.firstChild) {
          wrapper.appendChild(panel.firstChild);
        }
        panel.appendChild(wrapper);
      });

      list.classList.add('has-faq-motion');
    });
  }

  /* ========================================================================
     Init
     ======================================================================== */
  function init() {
    initScrollEffects();
    initRevealsAndStagger();
    initServiceTabSlider();
    initPanelTransitions();
    initMagneticSheen();
    initFAQMotion();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
