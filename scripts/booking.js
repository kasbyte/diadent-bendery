(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DiadentBooking = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TIMEZONE = 'Europe/Chisinau';
  const OPEN_HOUR = 21;
  const CLOSE_HOUR = 22;
  // JS-style day index: 0 = Sun, 1 = Mon, 2 = Tue, 3 = Wed, 4 = Thu, 5 = Fri, 6 = Sat
  // Booking is strictly 21:00–22:00 every day EXCEPT Friday (5) and Saturday (6).
  const ALLOWED_DAYS = new Set([0, 1, 2, 3, 4]);

  const WEEKDAY_MAP = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };

  const DAY_NAMES_ACCUSATIVE = {
    0: 'в воскресенье',
    1: 'в понедельник',
    2: 'во вторник',
    3: 'в среду',
    4: 'в четверг',
    5: 'в пятницу',
    6: 'в субботу',
  };

  const DAY_NAMES_SHORT = {
    0: 'Вс',
    1: 'Пн',
    2: 'Вт',
    3: 'Ср',
    4: 'Чт',
    5: 'Пт',
    6: 'Сб',
  };

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  /**
   * Extract wall-clock date/time parts in Bendery (Europe/Chisinau).
   */
  function getBenderyParts(date) {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: TIMEZONE,
      weekday: 'short',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });

    const parts = {};
    for (const part of formatter.formatToParts(date)) {
      if (part.type !== 'literal') {
        parts[part.type] = part.value;
      }
    }

    const hour = Number(parts.hour) === 24 ? 0 : Number(parts.hour);

    return {
      year: Number(parts.year),
      month: Number(parts.month),
      day: Number(parts.day),
      hour,
      minute: Number(parts.minute),
      second: Number(parts.second),
      weekday: WEEKDAY_MAP[parts.weekday],
    };
  }

  /**
   * Add calendar days to a {year, month, day} tuple without local-TZ drift.
   */
  function addCalendarDays(year, month, day, deltaDays) {
    const utc = new Date(Date.UTC(year, month - 1, day + deltaDays));
    return {
      year: utc.getUTCFullYear(),
      month: utc.getUTCMonth() + 1,
      day: utc.getUTCDate(),
      weekday: utc.getUTCDay(),
    };
  }

  /**
   * Compute full booking status for a given Date instant.
   */
  function getBookingStatus(nowDate) {
    const now = nowDate instanceof Date ? nowDate : new Date();
    const local = getBenderyParts(now);
    const isAllowedToday = ALLOWED_DAYS.has(local.weekday);
    const secondsSinceMidnight = local.hour * 3600 + local.minute * 60 + local.second;
    const openSeconds = OPEN_HOUR * 3600;
    const closeSeconds = CLOSE_HOUR * 3600;

    const isOpen =
      isAllowedToday &&
      secondsSinceMidnight >= openSeconds &&
      secondsSinceMidnight < closeSeconds;

    if (isOpen) {
      const remainingSeconds = closeSeconds - secondsSinceMidnight;
      return {
        isOpen: true,
        local,
        remainingSeconds,
        nextTarget: {
          year: local.year,
          month: local.month,
          day: local.day,
          weekday: local.weekday,
          daysAhead: 0,
        },
        nextDayLabel: 'сегодня',
      };
    }

    // Find next valid booking day at 21:00
    let daysAhead = 0;
    if (isAllowedToday && secondsSinceMidnight < openSeconds) {
      daysAhead = 0;
    } else {
      daysAhead = 1;
      while (!ALLOWED_DAYS.has((local.weekday + daysAhead) % 7)) {
        daysAhead += 1;
      }
    }

    const targetDate = addCalendarDays(local.year, local.month, local.day, daysAhead);
    const remainingSeconds = daysAhead * 86400 + (openSeconds - secondsSinceMidnight);

    let nextDayLabel;
    if (daysAhead === 0) {
      nextDayLabel = 'сегодня';
    } else if (daysAhead === 1) {
      nextDayLabel = 'завтра';
    } else {
      nextDayLabel = DAY_NAMES_ACCUSATIVE[targetDate.weekday];
    }

    return {
      isOpen: false,
      local,
      remainingSeconds,
      nextTarget: {
        year: targetDate.year,
        month: targetDate.month,
        day: targetDate.day,
        weekday: targetDate.weekday,
        daysAhead,
      },
      nextDayLabel,
    };
  }

  function formatDuration(totalSeconds) {
    const safe = Math.max(0, Math.floor(totalSeconds));
    const days = Math.floor(safe / 86400);
    const hours = Math.floor((safe % 86400) / 3600);
    const minutes = Math.floor((safe % 3600) / 60);
    const seconds = safe % 60;

    if (days > 0) {
      return `${days} дн. ${hours} ч ${pad2(minutes)} мин`;
    }
    if (hours > 0) {
      return `${hours} ч ${pad2(minutes)} мин ${pad2(seconds)} сек`;
    }
    return `${minutes} мин ${pad2(seconds)} сек`;
  }

  /**
   * Build RFC 5545 .ics reminder for the next booking window (21:00–22:00 Bendery time).
   */
  function buildReminderICS(nowDate) {
    const status = getBookingStatus(nowDate);
    let target = status.nextTarget;

    // If the line is open right now, schedule the reminder for the NEXT booking day
    // so users who want a future reminder don't get an already-started event.
    if (status.isOpen) {
      let delta = 1;
      while (!ALLOWED_DAYS.has((status.local.weekday + delta) % 7)) {
        delta += 1;
      }
      target = addCalendarDays(
        status.local.year,
        status.local.month,
        status.local.day,
        delta
      );
    }

    const dateStamp = `${target.year}${pad2(target.month)}${pad2(target.day)}`;
    const nowUtc = (nowDate instanceof Date ? nowDate : new Date())
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}Z$/, 'Z');

    return [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Diadent Bendery//Booking Reminder//RU',
      'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      `UID:diadent-${dateStamp}-2100@diadent-bendery.local`,
      `DTSTAMP:${nowUtc}`,
      `DTSTART;TZID=${TIMEZONE}:${dateStamp}T210000`,
      `DTEND;TZID=${TIMEZONE}:${dateStamp}T220000`,
      'SUMMARY:Позвонить в стоматологию «Диадент» для записи',
      'DESCRIPTION:Окно записи на приём: строго с 21:00 до 22:00 (кроме пятницы и субботы).\\nТелефон записи: 0 (552) 2-25-93\\nМобильный: 0 (778) 65-796\\nАдрес: г. Бендеры (Борисовка), ул. 50 лет ВЛКСМ, 6А (напротив школы № 13).',
      'LOCATION:г. Бендеры, ул. 50 лет ВЛКСМ, 6А',
      'BEGIN:VALARM',
      'TRIGGER:-PT5M',
      'ACTION:DISPLAY',
      'DESCRIPTION:Через 5 минут открывается запись в стоматологию «Диадент» — 0 (552) 2-25-93',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
  }

  /**
   * Browser DOM binding.
   */
  function showToast(message) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('is-visible');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      toast.classList.remove('is-visible');
    }, 2800);
  }

  function updateDOM() {
    const status = getBookingStatus(new Date());
    const timeStr = `${pad2(status.local.hour)}:${pad2(status.local.minute)}`;
    const dayShort = DAY_NAMES_SHORT[status.local.weekday];

    // Hero mini status
    const heroDot = document.getElementById('hero-status-dot');
    const heroTitle = document.getElementById('hero-status-title');
    const heroMeta = document.getElementById('hero-status-meta');

    // Main booking widget
    const liveBadge = document.getElementById('booking-live-badge');
    const liveBadgeText = document.getElementById('booking-live-badge-text');
    const liveClock = document.getElementById('booking-bendery-clock');
    const countdownEl = document.getElementById('booking-countdown');
    const subEl = document.getElementById('booking-countdown-sub');

    // Sticky mobile bar
    const mobileBarTime = document.getElementById('mobile-bar-status');

    if (liveClock) {
      liveClock.textContent = `В Бендерах сейчас ${dayShort}, ${timeStr}`;
    }

    if (status.isOpen) {
      const leftText = formatDuration(status.remainingSeconds);

      if (heroDot) heroDot.classList.add('status-dot--open');
      if (heroTitle) heroTitle.textContent = 'Линия записи открыта прямо сейчас';
      if (heroMeta) {
        heroMeta.textContent = `Звоните 0 (552) 2-25-93 — до конца приёма звонков осталось ${leftText}.`;
      }

      if (liveBadge) liveBadge.classList.add('live-badge--open');
      if (liveBadgeText) liveBadgeText.textContent = 'Линия открыта сейчас';
      if (countdownEl) countdownEl.textContent = `До закрытия окна: ${leftText}`;
      if (subEl) subEl.textContent = 'Звоните по номеру 0 (552) 2-25-93 до 22:00.';

      if (mobileBarTime) mobileBarTime.textContent = 'Линия открыта до 22:00';
    } else {
      const waitText = formatDuration(status.remainingSeconds);

      if (heroDot) heroDot.classList.remove('status-dot--open');
      if (heroTitle) heroTitle.textContent = `Ближайшая запись — ${status.nextDayLabel} с 21:00 до 22:00`;
      if (heroMeta) {
        heroMeta.textContent = `Сейчас в Бендерах ${timeStr} (${dayShort}). До открытия линии: ${waitText}.`;
      }

      if (liveBadge) liveBadge.classList.remove('live-badge--open');
      if (liveBadgeText) liveBadgeText.textContent = 'Линия сейчас закрыта';
      if (countdownEl) countdownEl.textContent = `Откроется через ${waitText}`;
      if (subEl) {
        subEl.textContent = `Ближайшее окно записи: ${status.nextDayLabel} с 21:00 до 22:00 (кроме Пт и Сб).`;
      }

      if (mobileBarTime) mobileBarTime.textContent = `Запись ${status.nextDayLabel} 21:00–22:00`;
    }

    // Highlight today on 7-day strip
    const dayNodes = document.querySelectorAll('[data-weekday]');
    dayNodes.forEach((node) => {
      const dayIndex = Number(node.getAttribute('data-weekday'));
      node.classList.toggle('week-day--today', dayIndex === status.local.weekday);
    });
  }

  function initBrowser() {
    if (typeof document === 'undefined') return;

    updateDOM();
    setInterval(updateDOM, 1000);

    // Copy buttons
    document.querySelectorAll('[data-copy]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const value = btn.getAttribute('data-copy');
        const label = btn.getAttribute('data-copy-label') || 'Скопировано';
        try {
          if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(value);
          } else {
            const ta = document.createElement('textarea');
            ta.value = value;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
          }
          showToast(`${label}: ${value}`);
        } catch {
          showToast(`Номер: ${value}`);
        }
      });
    });

    // ICS download button
    const icsBtn = document.getElementById('download-ics-btn');
    if (icsBtn) {
      icsBtn.addEventListener('click', () => {
        const icsContent = buildReminderICS(new Date());
        const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'diadent-zapis-2100.ics';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast('Напоминание на 21:00 сохранено (.ics)');
      });
    }
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initBrowser);
    } else {
      initBrowser();
    }
  }

  return {
    getBenderyParts,
    getBookingStatus,
    formatDuration,
    buildReminderICS,
  };
});
