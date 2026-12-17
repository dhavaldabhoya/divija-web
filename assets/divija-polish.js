/* Divija polish: Motion (https://motion.dev, MIT) for scroll progress + hero parallax. Fails silently if offline. */
(async function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  try {
    const { animate, scroll, inView, stagger } = await import('https://cdn.jsdelivr.net/npm/motion@11.18.2/+esm');
    const bar = document.createElement('div');
    bar.className = 'dv-progress';
    document.body.appendChild(bar);
    scroll(animate(bar, { scaleX: [0, 1] }, { ease: 'linear' }));
    const hero = document.querySelector('.divija-hero__media');
    if (hero) scroll(animate(hero, { y: [0, 60] }, { ease: 'linear' }), { target: hero, offset: ['start start', 'end start'] });
    document.querySelectorAll('.divija-section-header__headline').forEach(h => inView(h, () => { h.classList.add('dv-in'); }));
    document.querySelectorAll('.product-grid, .grid--4-col-desktop').forEach(grid => {
      const cards = grid.querySelectorAll('.card-wrapper');
      if (!cards.length) return;
      cards.forEach(c => (c.style.opacity = 0));
      inView(grid, () => { animate(cards, { opacity: [0, 1], y: [24, 0] }, { delay: stagger(0.07), duration: 0.7, ease: [0.22, 0.61, 0.36, 1] }); });
    });
  } catch (e) { document.querySelectorAll('.card-wrapper').forEach(c => (c.style.opacity = '')); }
})();
