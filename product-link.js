export function productUrl(id) {
  const url = new URL('./products/', import.meta.url);
  url.searchParams.set('artikel', id);
  return url.href;
}
