/* Sub Culture — homepage slideshow (no libraries).
   - Auto-advances every 6 seconds; pauses on hover, focus and touch; stays still if the visitor
     has "reduce motion" switched on in their device settings.
   - Arrows, dots, swipe and the left/right arrow keys all work.
   To add a slide, copy one <a class="sc-slide"> block in index.html. Nothing here needs changing. */
(function () {
  "use strict";
  var root = document.getElementById("scCarousel");
  if (!root) return;
  var track = root.querySelector(".sc-track");
  var slides = Array.prototype.slice.call(root.querySelectorAll(".sc-slide"));
  if (slides.length < 2) return;
  var INTERVAL = 6000, i = 0, timer = null, paused = false;
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var dotsWrap = root.querySelector(".sc-dots");
  slides.forEach(function (s, n) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "sc-dot";
    b.setAttribute("aria-label", "Go to slide " + (n + 1));
    b.addEventListener("click", function () { go(n); restart(); });
    dotsWrap.appendChild(b);
  });
  var dots = Array.prototype.slice.call(dotsWrap.children);

  function go(n) {
    i = (n + slides.length) % slides.length;
    track.style.transform = "translateX(" + (-100 * i) + "%)";
    slides.forEach(function (s, k) { s.setAttribute("aria-hidden", k === i ? "false" : "true"); s.tabIndex = k === i ? 0 : -1; });
    dots.forEach(function (d, k) { if (k === i) d.setAttribute("aria-current", "true"); else d.removeAttribute("aria-current"); });
  }
  function next() { go(i + 1); }
  function prev() { go(i - 1); }
  function start() { if (reduce || timer) return; timer = setInterval(function () { if (!paused) next(); }, INTERVAL); }
  function stop() { clearInterval(timer); timer = null; }
  function restart() { stop(); start(); }

  root.querySelector(".sc-next").addEventListener("click", function () { next(); restart(); });
  root.querySelector(".sc-prev").addEventListener("click", function () { prev(); restart(); });
  root.addEventListener("mouseenter", function () { paused = true; });
  root.addEventListener("mouseleave", function () { paused = false; });
  root.addEventListener("focusin", function () { paused = true; });
  root.addEventListener("focusout", function () { paused = false; });
  root.addEventListener("keydown", function (e) {
    if (e.key === "ArrowLeft") { prev(); restart(); }
    if (e.key === "ArrowRight") { next(); restart(); }
  });
  var x0 = null;
  root.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; paused = true; }, { passive: true });
  root.addEventListener("touchend", function (e) {
    if (x0 !== null) { var dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) { dx < 0 ? next() : prev(); } }
    x0 = null; paused = false; restart();
  });
  document.addEventListener("visibilitychange", function () { if (document.hidden) stop(); else start(); });
  go(0); start();
})();
