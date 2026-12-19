/* Link behaviour for the 1990s pages.
   - #anchor links are real: they scroll the page.
   - links marked data-real go to a real page of this site.
   - absolute http(s) links are real external links (unless marked data-dead).
   - every other link is "dead": it goes to 404.html, which looks like a genuine server error page. */
(function () {
  document.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('a') : null;
    if (!a) return;
    var href = a.getAttribute('href') || '';
    if (href.charAt(0) === '#' && href.length > 1) return;                       // in-page
    if (a.hasAttribute('data-real')) return;                                      // real page of this site
    if (/^https?:\/\//i.test(href) && !a.hasAttribute('data-dead')) return;       // genuine external
    e.preventDefault();
    location.href = '404.html?u=' + encodeURIComponent(href);
  });

  /* fake hit counter */
  var c = document.getElementById('counter');
  if (c) {
    var v = 412 + Math.floor(Math.random() * 60);
    c.textContent = ('000000' + v).slice(-6);
  }
})();
