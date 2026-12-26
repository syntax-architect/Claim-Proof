(function () {
  var el = document.getElementById('requested-path');
  if (el) {
    var full = window.location.pathname + window.location.search + window.location.hash;
    if (full.length > 200) {
      full = full.slice(0, 200) + '…';
    }
    el.textContent = full || '/';
  }
})();
