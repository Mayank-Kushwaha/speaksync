// Runs before the stylesheet paints so the saved theme never flashes the
// wrong colours. A separate file (not inline) keeps the CSP free of
// 'unsafe-inline'.
(function () {
  var theme = 'dark';
  try {
    var saved = localStorage.getItem('speaksync:theme');
    if (saved === 'light' || saved === 'dark') theme = saved;
    else if (window.matchMedia('(prefers-color-scheme: light)').matches) theme = 'light';
  } catch (e) {
    /* storage blocked: keep dark */
  }
  document.documentElement.dataset.theme = theme;
})();
