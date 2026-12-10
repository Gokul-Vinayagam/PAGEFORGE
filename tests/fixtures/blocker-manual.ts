export {};

const fixtureStatus = document.getElementById('fixture-status');
const say = (text: string): void => {
  if (fixtureStatus) fixtureStatus.textContent = text;
};
document.getElementById('add-ad')?.addEventListener('click', () => {
  const ad = document.createElement('div');
  ad.className = 'advertisement';
  ad.textContent = 'Late advertising fixture';
  document.body.append(ad);
});
document.getElementById('spa')?.addEventListener('click', () => {
  history.pushState({}, '', location.pathname + '?route=' + Date.now());
  say('SPA route changed.');
});
document.getElementById('pixel')?.addEventListener('click', () => {
  const image = new Image();
  image.onload = () => say('Pixel loaded.');
  image.onerror = () => say('Pixel blocked or unavailable; confirm with extension diagnostics.');
  image.src = '/tests/fixtures/pixel.svg?tracking=' + Date.now();
});
document.getElementById('popup')?.addEventListener('click', () => {
  window.open('/tests/fixtures/pixel.svg', 'pageforge-popup-fixture', 'width=300,height=300');
});
document.getElementById('lock')?.addEventListener('click', () => {
  document.body.style.overflow = 'hidden';
  const overlay = document.createElement('div');
  overlay.className = 'promo-overlay';
  overlay.textContent = 'Fixed overlay fixture';
  document.body.append(overlay);
  say('Scroll locked.');
});
