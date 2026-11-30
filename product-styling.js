const section = document.querySelector('[data-product-styling]');
const data = document.querySelector('#shop-catalog');
const id = new URL(location.href).searchParams.get('artikel');

if (section && data && id) {
  const catalog = new Map(JSON.parse(data.textContent).map(product => [product.id, product]));
  const product = catalog.get(id);
  if (product) {
    const { mountModelPreviews, productStyling } = await import('./catalog-styling.js?v=aloue-looks');
    const styling = productStyling(product, catalog);
    if (styling) {
      mountModelPreviews(section, styling.outfit, styling.slot);
      if (location.hash === `#${section.id}`) section.scrollIntoView({ block: 'start' });
    }
  }
}
