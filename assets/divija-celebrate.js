/* Scoped mobile swipe progress & arrow controls for Celebrate With Divija */
(function () {
  'use strict';

  function initCelebrateMobileNav() {
    const section = document.getElementById('shopify-section-template--29464148181361__divija_celebrate');
    if (!section) return;

    const track = section.querySelector('[data-celebrate-track]');
    const fill = section.querySelector('[data-celebrate-progress]');
    const prevBtn = section.querySelector('[data-celebrate-prev]');
    const nextBtn = section.querySelector('[data-celebrate-next]');
    const cards = Array.from(section.querySelectorAll('.divija-celebrate__card'));
    if (!track || !fill || !prevBtn || !nextBtn || !cards.length) return;

    let currentIdx = 0;

    const getStep = () => {
      const w = cards[0].getBoundingClientRect().width;
      return (w > 0 ? w : 255) + 16;
    };

    const syncIndexFromScroll = () => {
      const step = getStep();
      currentIdx = Math.max(0, Math.min(cards.length - 1, Math.round(track.scrollLeft / step)));
    };

    const updateUI = () => {
      const maxScroll = Math.max(1, track.scrollWidth - track.clientWidth);
      const ratio = Math.min(1, Math.max(0, track.scrollLeft / maxScroll));
      const pct = 28 + ratio * 72;
      fill.style.width = `${pct.toFixed(1)}%`;
      prevBtn.disabled = track.scrollLeft <= 4;
      nextBtn.disabled = track.scrollLeft >= maxScroll - 4;
    };

    const scrollToCard = (idx) => {
      currentIdx = Math.max(0, Math.min(cards.length - 1, idx));
      const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
      const targetLeft = Math.min(maxScroll, Math.max(0, Math.round(currentIdx * getStep())));
      track.style.scrollSnapType = 'none';
      track.style.scrollBehavior = 'auto';
      track.scrollLeft = targetLeft;
      updateUI();
      setTimeout(() => {
        track.style.scrollSnapType = '';
        track.style.scrollBehavior = '';
      }, 150);
    };

    prevBtn.addEventListener('click', () => {
      syncIndexFromScroll();
      scrollToCard(currentIdx - 1);
    });

    nextBtn.addEventListener('click', () => {
      syncIndexFromScroll();
      scrollToCard(currentIdx + 1);
    });

    track.addEventListener('scroll', () => {
      syncIndexFromScroll();
      updateUI();
    }, { passive: true });
    window.addEventListener('resize', updateUI, { passive: true });
    if ('ResizeObserver' in window) {
      new ResizeObserver(updateUI).observe(track);
    }
    updateUI();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCelebrateMobileNav);
  } else {
    initCelebrateMobileNav();
  }
})();
