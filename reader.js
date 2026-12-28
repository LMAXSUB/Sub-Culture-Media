/* Sub Culture Reader: reads the current page aloud.
   Add before </body> on any page: <script src="reader.js"></script> */
(function () {
  "use strict";
  var synth = window.speechSynthesis;
  if (!synth || !window.SpeechSynthesisUtterance || document.getElementById("scr")) return;

  var css = `
#scr{position:fixed;left:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:99998;font:500 14px 'Work Sans',Arial,sans-serif;color:#fff}
#scr button,#scr select{font:inherit;color:inherit;cursor:pointer}
#scr :focus-visible{outline:3px solid #FF4A1E;outline-offset:2px}
#scr [hidden]{display:none!important}
.scr-open{background:#0E0E0E;border:2px solid #fff;box-shadow:0 0 0 2px #0E0E0E;padding:12px 20px;font:400 17px Anton,'Arial Narrow',sans-serif!important;text-transform:uppercase;letter-spacing:.03em}
.scr-panel{width:min(340px,calc(100vw - 32px));background:#0E0E0E;border-top:5px solid #FF4A1E;box-shadow:0 16px 44px #0006;padding:14px 16px 16px}
.scr-head,.scr-row{display:flex;align-items:center;gap:8px}
.scr-head strong{flex:1;font:400 20px Anton,'Arial Narrow',sans-serif;text-transform:uppercase}
.scr-panel button{background:none;border:1px solid #fff5;min-height:44px;min-width:44px}
.scr-panel .scr-play{flex:1;background:#FF4A1E;border-color:#FF4A1E;color:#0E0E0E!important;font-weight:600}
.scr-bar{height:3px;background:#fff3;margin:12px 0}.scr-bar i{display:block;height:100%;width:0;background:#FF4A1E}
.scr-panel select{width:100%;min-width:0;background:#1C1C1C;border:1px solid #fff5;padding:9px;margin-top:8px}
.scr-status{margin:8px 0 0;font-size:12px;color:#bbb}
.scr-now{box-shadow:-10px 0 0 #fff,-15px 0 0 #FF4A1E;background:rgba(255,74,30,.12)}`;
  var font = document.createElement("link");
  font.rel = "stylesheet";
  font.href = "https://fonts.googleapis.com/css2?family=Anton&family=Work+Sans:wght@500;600&display=swap";
  document.head.appendChild(font);
  var style = document.createElement("style");
  style.textContent = css;
  document.head.appendChild(style);

  var root = document.createElement("div");
  root.id = "scr";
  root.innerHTML = `
<button type="button" class="scr-open">Listen</button>
<section class="scr-panel" aria-label="Page reader" hidden>
  <div class="scr-head"><strong>Sub Culture Reader</strong><button type="button" data-a="close" aria-label="Close reader">×</button></div>
  <div class="scr-bar"><i></i></div>
  <div class="scr-row">
    <button type="button" data-a="back" aria-label="Previous paragraph">⏮</button>
    <button type="button" data-a="play" class="scr-play">Play</button>
    <button type="button" data-a="next" aria-label="Next paragraph">⏭</button>
    <button type="button" data-a="speed" aria-label="Change speed">1×</button>
  </div>
  <select aria-label="Voice"></select>
  <p class="scr-status" role="status"></p>
</section>`;
  document.body.appendChild(root);

  var $ = function (s) { return root.querySelector(s); };
  var openBtn = $(".scr-open"), panel = $(".scr-panel"), playBtn = $(".scr-play"),
      select = $("select"), status = $(".scr-status"), bar = $(".scr-bar i");
  var blocks = [], at = 0, part = 0, playing = false, run = 0, rate = 1, voices = [];

  function collect() {
    var area = document.querySelector("main") || document.querySelector("article") || document.body;
    var skip = "nav,header.site-header,footer,aside,form,iframe,script,style,.sc-carousel,#scr,#sc-ai-panel,#live-scores,[data-no-read],figcaption,.twitter-tweet";
    var pick = "h1,h2,h3,h4,p,li,blockquote,tr";
    return Array.prototype.filter.call(area.querySelectorAll(pick), function (el) {
      return !el.closest(skip) && !el.querySelector(pick) && el.getClientRects().length && el.innerText.trim() &&
        !(el.querySelector("a") && el.querySelector("a").innerText.trim() === el.innerText.trim() && el.tagName === "P");
    });
  }

  // Table rows are read with the names of the columns.
  function textOf(el) {
    if (el.tagName === "H3") return el.innerText.replace(/\n+/g, ". ").replace(/^(Round \d+)\s*/i, "$1. ").replace(/\.\s*\./g, ".");
    if (el.tagName !== "TR") return el.innerText;
    var table = el.closest("table"), head = table.rows[0];
    var hasHead = !head.querySelector("td");
    if (hasHead && el === head) return "Columns: " + Array.prototype.map.call(head.cells, function (c) { return c.innerText; }).join(", ") + ".";
    var names = (table.getAttribute("data-names") || "").split("|");
    var title = el.querySelector("th"), n = 0;
    var cells = Array.prototype.map.call(el.cells, function (c, i) {
      if (c === title) return "";
      var name = hasHead ? head.cells[i].innerText : names[n++];
      return (name ? name + ": " : "") + c.innerText.replace(/\n+/g, ", ");
    }).filter(Boolean);
    return (title ? title.innerText + ". " : "") + cells.join(". ") + ".";
  }

  function loadVoices() {
    var all = synth.getVoices();
    voices = all.filter(function (v) { return /^en/i.test(v.lang); });
    var score = function (v) { return (/natural|online|neural/i.test(v.name) ? 2 : 0) + (/en[-_]ZA/i.test(v.lang) ? 1 : 0); };
    voices.sort(function (a, b) { return score(b) - score(a); });
    var keep = select.value;
    try { keep = keep || localStorage.getItem("scr-voice"); } catch (e) {}
    select.innerHTML = "";
    voices.forEach(function (v) { select.add(new Option(v.name, v.name)); });
    if (voices.some(function (v) { return v.name === keep; })) select.value = keep;
    select.hidden = !voices.length;
  }

  // Short pieces stop some browsers cutting off long paragraphs.
  function pieces(text) {
    var out = [""];
    text.replace(/\s+/g, " ").split(" ").forEach(function (w) {
      var last = out[out.length - 1];
      if (last.length > 180 || (last.length > 80 && /[.!?]["’”]?$/.test(last))) out.push(w);
      else out[out.length - 1] = (last + " " + w).trim();
    });
    return out;
  }

  function mark() {
    blocks.forEach(function (b, i) { b.classList.toggle("scr-now", i === at); });
    bar.style.width = (blocks.length ? at / blocks.length * 100 : 0) + "%";
    if (blocks[at]) blocks[at].scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  function speak() {
    var id = ++run;
    synth.cancel();
    if (!playing || !blocks[at]) return;
    var list = pieces(textOf(blocks[at]));
    var u = new SpeechSynthesisUtterance(list[part]);
    var v = voices.filter(function (x) { return x.name === select.value; })[0];
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "en-ZA";
    u.rate = rate;
    u.onend = function () {
      if (id !== run) return;
      if (++part >= list.length) {
        part = 0;
        if (++at >= blocks.length) { stop(); at = 0; bar.style.width = "100%"; status.textContent = "Finished."; return; }
        mark();
      }
      speak();
    };
    u.onerror = function (e) {
      if (id !== run) return;
      stop();
      if (e.error === "interrupted" || e.error === "canceled") return;
      status.textContent = "This voice didn’t play. Pick another and press Play.";
    };
    window.scrUtterance = u; // keeps Chrome from discarding it before onend
    synth.speak(u);
  }

  function setPlaying(on) {
    playing = on;
    playBtn.textContent = on ? "Pause" : "Play";
  }
  function stop() {
    run++;
    synth.cancel();
    setPlaying(false);
    blocks.forEach(function (b) { b.classList.remove("scr-now"); });
  }
  function play() {
    if (!blocks.length) blocks = collect();
    if (!blocks.length) { status.textContent = "There’s no text to read on this page."; return; }
    setPlaying(true);
    if (window.ScPlayer && window.ScPlayer.pause) window.ScPlayer.pause();
    status.textContent = "";
    mark();
    speak();
  }

  openBtn.onclick = function () {
    openBtn.hidden = true;
    panel.hidden = false;
    blocks = collect(); at = part = 0;
    loadVoices();
    play();
  };
  panel.onclick = function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    var a = b.dataset.a;
    if (a === "close") { stop(); panel.hidden = true; openBtn.hidden = false; openBtn.focus(); }
    if (a === "play") { if (playing) { run++; synth.cancel(); setPlaying(false); } else play(); }
    if (a === "back" || a === "next") {
      at = Math.max(0, Math.min(blocks.length - 1, at + (a === "next" ? 1 : -1)));
      part = 0; mark(); if (playing) speak();
    }
    if (a === "speed") {
      rate = rate === 1 ? 1.25 : rate === 1.25 ? 1.5 : rate === 1.5 ? 0.85 : 1;
      b.textContent = rate + "×"; if (playing) speak();
    }
  };
  select.onchange = function () {
    try { localStorage.setItem("scr-voice", select.value); } catch (e) {}
    if (playing) speak();
  };
  synth.onvoiceschanged = loadVoices;
  window.addEventListener("sc-music-play", function () { if (playing) { run++; synth.cancel(); setPlaying(false); } });
  window.addEventListener("pagehide", stop);
})();
