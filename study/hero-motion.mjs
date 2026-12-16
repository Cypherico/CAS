const headline = document.querySelector('#hero-title');
const wordmark = document.querySelector('.wordmark');
const brandCurve = wordmark.querySelector('.brand-curve');
const brandPoint = wordmark.querySelector('.brand-point');
const rest = { x: brandPoint.cx.baseVal.value, y: brandPoint.cy.baseVal.value };
const curveLength = brandCurve.getTotalLength();
const canTrack = matchMedia('(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)');

for (const target of [headline, wordmark]) {
  let frame = 0;
  let position;
  function clearSpotlight() {
    cancelAnimationFrame(frame);
    frame = 0;
    target.removeAttribute('data-pointer');
    if (target === wordmark) {
      wordmark.style.removeProperty('--brand-tilt');
      brandPoint.style.removeProperty('transform');
    }
  }

  target.addEventListener('pointermove', event => {
    if (!canTrack.matches || event.pointerType === 'touch') return;
    position = { x: event.clientX, y: event.clientY };
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const { left, top, width } = target.getBoundingClientRect();
      const x = position.x - left, y = position.y - top;
      if (target === headline) {
        headline.style.setProperty('--headline-x', x + 'px');
        headline.style.setProperty('--headline-y', y + 'px');
      } else {
        const progress = Math.max(0, Math.min(1, x / width));
        const point = brandCurve.getPointAtLength(curveLength * progress);
        brandPoint.style.transform = 'translate(' + (point.x - rest.x) + 'px, ' + (point.y - rest.y) + 'px)';
        wordmark.style.setProperty('--brand-tilt', (2 * progress - 1) * 11 + 'deg');
      }
      target.setAttribute('data-pointer', '');
    });
  }, { passive: true });
  target.addEventListener('pointerleave', clearSpotlight);
  target.addEventListener('pointercancel', clearSpotlight);
  canTrack.addEventListener('change', clearSpotlight);
}
