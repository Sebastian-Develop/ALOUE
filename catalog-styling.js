import { renderOutfitPreview } from './outfit-preview.js?v=beige-wool-plate';

const outerCuts = { wendewesten: 'gilet', wendejacken: 'reversible-jacket', kapuzenjacken: 'parka' };

export function catalogSlot(product) {
  if (product.collections.includes('hosen-shorts')) return 'trousers';
  if (product.collections.includes('t-shirts-longsleeves')) return 'shirt';
  if (product.collections.some(category => category === 'jacken' || Object.hasOwn(outerCuts, category))) return 'jacket';
  return null;
}

function stylingGarment(product, slot, face) {
  if (!product) return null;
  const outerCategory = product.collections.find(category => Object.hasOwn(outerCuts, category));
  const kind = slot === 'jacket' ? outerCuts[outerCategory] || 'wool-jacket'
    : product.id.includes('-long-sleeves-') ? 'longsleeve' : 't-shirt';
  const side = product.swatches?.[face];
  return {
    id: product.id,
    kind,
    src: new URL(product.image, import.meta.url).href,
    swatches: side ? [side] : product.swatches,
  };
}

export function productStyling(product, catalog) {
  const slot = catalogSlot(product);
  if (!slot) return null;
  const lightTone = /^(Beige|Kit|Cloud Blue)/.test(product.tone);
  const shirt = catalog.get(lightTone ? 'men-cotton-t-shirt-black' : 'men-cotton-t-shirt-kit');
  const trousers = catalog.get('men-trousers-l32-dark-grey');
  return { outfit: { shirt, trousers, [slot]: product }, slot };
}

export function mountModelPreviews(section, outfit, featuredSlot) {
  const status = section.querySelector('[data-style-status]');
  const figures = [...section.querySelectorAll('[data-style-model]')];
  const [frontTone, reverseTone] = outfit[featuredSlot]?.tone.split(' / ') || [];
  const showBothSides = reverseTone && outfit[featuredSlot].swatches?.[1];
  if (showBothSides) {
    figures[0].querySelector('figcaption').textContent = `Model 1 · ${frontTone}`;
    figures[1].querySelector('figcaption').textContent = `Model 2 · ${reverseTone}`;
  }

  async function load() {
    const painted = await Promise.allSettled(figures.map(async (figure, index) => {
      const canvas = figure.querySelector('canvas');
      const model = { id: figure.dataset.styleModel };
      const garments = Object.fromEntries(Object.entries(outfit).map(([slot, product]) => [
        slot, stylingGarment(product, slot, showBothSides && slot === featuredSlot ? index : undefined),
      ]));
      await renderOutfitPreview(canvas, { model, ...garments });
      const label = figure.querySelector('figcaption').textContent;
      canvas.setAttribute('aria-label', `${label} in der ALOUÉ Styling-Vorschau`);
      canvas.hidden = false;
    }));
    status.hidden = painted.every(result => result.status === 'fulfilled');
    if (!status.hidden) status.textContent = 'Ein Stylingbild ist gerade nicht verfügbar.';
    figures.forEach((figure, index) => { figure.hidden = painted[index].status === 'rejected'; });
  }

  section.hidden = false;
  if (!('IntersectionObserver' in window)) return void load();
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    load();
  }, { rootMargin: '120px' });
  observer.observe(section);
}
