(function () {
  'use strict';

  function initServiceTabs() {
    const tablist = document.querySelector('.service-tabs[role="tablist"]') || document.querySelector('[role="tablist"]');
    if (!tablist) return;

    const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));
    const panels = tabs.map((tab) => document.getElementById(tab.getAttribute('aria-controls')));

    function activateTab(index, shouldFocus) {
      tabs.forEach((tab, idx) => {
        const active = idx === index;
        tab.setAttribute('aria-selected', String(active));
        tab.setAttribute('tabindex', active ? '0' : '-1');
        if (panels[idx]) {
          panels[idx].hidden = !active;
        }
      });
      if (shouldFocus && tabs[index]) {
        tabs[index].focus();
      }
      tablist.dispatchEvent(
        new CustomEvent('diadent:service-tab-change', {
          bubbles: true,
          detail: { index, tab: tabs[index], panel: panels[index] },
        })
      );
    }

    tabs.forEach((tab, idx) => {
      tab.addEventListener('click', () => activateTab(idx, false));
      tab.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowRight') {
          event.preventDefault();
          activateTab((idx + 1) % tabs.length, true);
        } else if (event.key === 'ArrowLeft') {
          event.preventDefault();
          activateTab((idx - 1 + tabs.length) % tabs.length, true);
        } else if (event.key === 'Home') {
          event.preventDefault();
          activateTab(0, true);
        } else if (event.key === 'End') {
          event.preventDefault();
          activateTab(tabs.length - 1, true);
        }
      });
    });

    // Deep link buttons from Hero, Pillars, or Quick Triage to specific service tab
    document.querySelectorAll('[data-open-service]').forEach((trigger) => {
      trigger.addEventListener('click', () => {
        const targetId = trigger.getAttribute('data-open-service');
        const idx = tabs.findIndex((t) => t.id === targetId);
        if (idx !== -1) {
          activateTab(idx, false);
        }
      });
    });
  }

  function initTriage() {
    const group = document.querySelector('.triage-pills');
    if (!group) return;

    const pills = Array.from(group.querySelectorAll('.triage-pill[data-triage]'));
    const panels = Array.from(document.querySelectorAll('.triage-result[data-triage-panel]'));
    if (!pills.length || !panels.length) return;

    function selectTriage(index, shouldFocus) {
      const activePill = pills[index];
      if (!activePill) return;

      const key = activePill.getAttribute('data-triage');
      let activePanel = null;

      pills.forEach((pill, idx) => {
        const isCurrent = idx === index;
        pill.classList.toggle('is-active', isCurrent);
        pill.setAttribute('aria-pressed', String(isCurrent));
      });

      panels.forEach((panel) => {
        const match = panel.getAttribute('data-triage-panel') === key;
        panel.hidden = !match;
        if (match) {
          activePanel = panel;
        }
      });

      if (shouldFocus) {
        activePill.focus();
      }

      document.dispatchEvent(
        new CustomEvent('diadent:triage-change', {
          detail: { key, pill: activePill, panel: activePanel },
        })
      );
    }

    pills.forEach((pill, idx) => {
      pill.addEventListener('click', () => selectTriage(idx, false));
      pill.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
          event.preventDefault();
          selectTriage((idx + 1) % pills.length, true);
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
          event.preventDefault();
          selectTriage((idx - 1 + pills.length) % pills.length, true);
        } else if (event.key === 'Home') {
          event.preventDefault();
          selectTriage(0, true);
        } else if (event.key === 'End') {
          event.preventDefault();
          selectTriage(pills.length - 1, true);
        }
      });
    });
  }

  function initFAQ() {
    const items = document.querySelectorAll('.faq-item');
    items.forEach((item) => {
      const btn = item.querySelector('.faq-trigger');
      const panel = item.querySelector('.faq-panel');
      if (!btn || !panel) return;

      btn.addEventListener('click', () => {
        const isOpen = btn.getAttribute('aria-expanded') === 'true';
        btn.setAttribute('aria-expanded', String(!isOpen));
        item.setAttribute('data-open', String(!isOpen));
        panel.hidden = isOpen;
      });
    });
  }

  function initMobileMenu() {
    const burger = document.getElementById('burger-btn');
    const menu = document.getElementById('mobile-menu');
    if (!burger || !menu) return;

    function setOpen(open) {
      burger.setAttribute('aria-expanded', String(open));
      menu.classList.toggle('is-open', open);
      menu.setAttribute('aria-hidden', String(!open));
      document.body.style.overflow = open ? 'hidden' : '';
    }

    burger.addEventListener('click', () => {
      const open = burger.getAttribute('aria-expanded') === 'true';
      setOpen(!open);
    });

    menu.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => setOpen(false));
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && menu.classList.contains('is-open')) {
        setOpen(false);
        burger.focus();
      }
    });
  }

  function initReveal() {
    const elements = document.querySelectorAll('.reveal');
    if (!elements.length) return;

    if (!('IntersectionObserver' in window)) {
      elements.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -30px 0px' }
    );

    elements.forEach((el) => observer.observe(el));
  }

  document.addEventListener('DOMContentLoaded', () => {
    initServiceTabs();
    initTriage();
    initFAQ();
    initMobileMenu();
    initReveal();
  });
})();
