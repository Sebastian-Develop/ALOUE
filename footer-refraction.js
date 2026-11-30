export function attachFooterRefraction(sharedScene) {
  const lens = document.querySelector('.footer-credit-lens');
  if (!lens) return;
  const credit = lens.parentElement;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const reduceTransparency = window.matchMedia('(prefers-reduced-transparency: reduce)');
  let visible = false;
  let scene;
  let loading;
  let stopFrames;

  function update() {
    const active = visible && !reduceMotion.matches && !reduceTransparency.matches;
    credit.toggleAttribute('data-footer-glass-active', active);
    lens.toggleAttribute('data-lg-hidden', !active);
    if (!active) {
      stopFrames?.();
      stopFrames = undefined;
      scene?.requestFrame();
      return;
    }

    if (scene) {
      if (!stopFrames && !scene.error) stopFrames = scene.animate(() => !scene.error);
    } else if (!loading && 'transferControlToOffscreen' in HTMLCanvasElement.prototype) {
      loading = startScene().catch(() => {});
    }
  }

  async function startScene() {
    // The mobile header and footer can share one renderer and page capture.
    if (sharedScene && !sharedScene.error) {
      scene = sharedScene;
    } else {
      const { createGlassScene } = await import('./glass-sdk-0.0.3-beta.4.js');
      scene = createGlassScene({ root: credit, appearance: 'light', adaptive: false });
    }
    scene.addSurface(lens, { material: 'clear', radius: 'capsule', smoothing: 0, bleed: 1 });
    update();
  }

  for (const preference of [reduceMotion, reduceTransparency]) {
    if (preference.addEventListener) preference.addEventListener('change', update);
    else preference.addListener(update);
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    }).observe(credit);
  } else {
    visible = true;
    update();
  }
}
