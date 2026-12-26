// Progressive enhancement: without this script the page still shows every section,
// the photo of Akash in place of the dot face, and the chart's numbers as a table.
document.documentElement.classList.remove("no-js");

var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Benchmark grid: v1 marks the cases an agent doing nothing passes; v2 clears them.
(function () {
  var grid = document.querySelector(".grid");
  var toggles = Array.prototype.slice.call(document.querySelectorAll("[data-version]"));
  if (!grid) return;
  toggles.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var v = btn.getAttribute("data-version");
      grid.setAttribute("data-state", v);
      toggles.forEach(function (b) { b.setAttribute("aria-pressed", b === btn ? "true" : "false"); });
      document.querySelectorAll(".state-text").forEach(function (s) { s.hidden = s.getAttribute("data-for") !== v; });
    });
  });
})();

// Dot face: every dot has a home. The pointer pushes nearby dots away with a little jitter,
// and a damped spring brings them back. With reduced motion the face stays still.
(function () {
  var canvas = document.getElementById("face");
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext("2d");
  var PAD = 4, MAX = 3, REACH = 6, PUSH = 0.45, SPRING = 0.08, DAMP = 0.78;
  var pts = [], gw = 1, gh = 1, cell = 1, dpr = 1, pointer = null, running = false, t = 0;
  var colour = getComputedStyle(document.documentElement).getPropertyValue("--foam").trim() || "#f5f1e8";

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = colour;
    ctx.beginPath();
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i], r = p.r * cell;
      ctx.moveTo(p.x * cell + r, p.y * cell);
      ctx.arc(p.x * cell, p.y * cell, r, 0, 6.2832);
    }
    ctx.fill();
  }

  function resize() {
    dpr = window.devicePixelRatio || 1;
    var w = canvas.clientWidth;
    cell = w / gw;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(w * gh / gw * dpr);
    draw();
  }

  function step() {
    t += 0.016;
    var moving = false;
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i];
      var ax = (p.hx - p.x) * SPRING, ay = (p.hy - p.y) * SPRING;
      if (pointer) {
        var dx = p.hx - pointer.x, dy = p.hy - pointer.y;
        var dist = Math.sqrt(dx * dx + dy * dy) || 0.001;
        if (dist < REACH) {
          var f = Math.pow(1 - dist / REACH, 2) * PUSH;
          ax += (dx / dist) * f + Math.sin(t * 9 + p.seed) * f * 0.9;
          ay += (dy / dist) * f + Math.cos(t * 7 + p.seed) * f * 0.9;
        }
      }
      p.vx = (p.vx + ax) * DAMP;
      p.vy = (p.vy + ay) * DAMP;
      p.x += p.vx;
      p.y += p.vy;
      var ox = p.x - p.hx, oy = p.y - p.hy, off = Math.sqrt(ox * ox + oy * oy);
      if (off > MAX) { p.x = p.hx + ox * MAX / off; p.y = p.hy + oy * MAX / off; p.vx *= 0.5; p.vy *= 0.5; }
      if (Math.abs(p.vx) + Math.abs(p.vy) > 0.002 || Math.abs(ox) + Math.abs(oy) > 0.01) moving = true;
    }
    draw();
    if (moving || pointer) requestAnimationFrame(step); else running = false;
  }
  function kick() { if (!running) { running = true; requestAnimationFrame(step); } }
  function toGrid(e) {
    var rect = canvas.getBoundingClientRect();
    return { x: (e.clientX - rect.left) / cell, y: (e.clientY - rect.top) / cell };
  }

  async function start() {
    var dots;
    try {
      var res = await fetch("assets/face-dots.json");
      if (!res.ok) throw new Error("HTTP " + res.status);
      dots = await res.json();
    } catch (err) {
      // Without the dots, show the photo instead of an empty space.
      document.documentElement.classList.add("no-js");
      return;
    }
    var maxX = 0, maxY = 0;
    dots.forEach(function (d) { maxX = Math.max(maxX, d[0]); maxY = Math.max(maxY, d[1]); });
    gw = maxX + 1 + PAD * 2;
    gh = maxY + 1 + PAD * 2;
    canvas.style.aspectRatio = gw + " / " + gh;
    pts = dots.map(function (d) {
      var hx = d[0] + PAD + 0.5, hy = d[1] + PAD + 0.5;
      return { hx: hx, hy: hy, x: hx, y: hy, vx: 0, vy: 0, r: d[2], seed: Math.random() * 6.2832 };
    });
    var hint = canvas.parentNode.querySelector("figcaption");
    if (reduceMotion) {
      if (hint) hint.textContent = "Drawn in " + pts.length.toLocaleString("en-IN") + " dots.";
    } else {
      canvas.addEventListener("pointermove", function (e) { pointer = toGrid(e); kick(); });
      canvas.addEventListener("pointerdown", function (e) { pointer = toGrid(e); kick(); });
      canvas.addEventListener("pointerleave", function () { pointer = null; kick(); });
      canvas.addEventListener("pointercancel", function () { pointer = null; kick(); });
      canvas.addEventListener("pointerup", function (e) { if (e.pointerType !== "mouse") { pointer = null; kick(); } });
    }
    window.addEventListener("resize", resize);
    resize();
  }
  start();
})();

// Commit chart: point at any week to read its number. The table under "See the numbers" has them all.
(function () {
  var chart = document.getElementById("pulse-chart");
  var source = document.getElementById("pulse-data");
  if (!chart || !source) return;
  var data = JSON.parse(source.textContent);
  var read = chart.querySelector(".pulse-read");
  var cursor = document.createElement("i");
  cursor.className = "pulse-cursor";
  cursor.hidden = true;
  chart.appendChild(cursor);
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var weeks = data.hist.map(function (h) { return { d: h[0], v: h[1] }; })
    .concat(data.fc.map(function (f) { return { d: f[0], lo: f[1], mid: f[2], hi: f[3] }; }));
  function fmt(d) { var a = d.split("-"); return Number(a[2]) + " " + MONTHS[Number(a[1]) - 1] + " " + a[0]; }

  function show(e) {
    var r = chart.getBoundingClientRect();
    var i = Math.round(((e.clientX - r.left) / r.width) * data.n);
    i = Math.max(0, Math.min(weeks.length - 1, i));
    var w = weeks[i], pct = (i / data.n) * 100;
    read.textContent = w.v !== undefined
      ? "Week to " + fmt(w.d) + ": " + w.v + (w.v === 1 ? " commit" : " commits")
      : "Week to " + fmt(w.d) + ": Yug median " + w.mid + ", range " + w.lo + " to " + w.hi;
    read.style.left = Math.max(14, Math.min(86, pct)) + "%";
    read.hidden = false;
    cursor.style.left = pct + "%";
    cursor.hidden = false;
  }
  function hide() { read.hidden = true; cursor.hidden = true; }
  chart.addEventListener("pointermove", show);
  chart.addEventListener("pointerdown", show);
  chart.addEventListener("pointerleave", hide);
  chart.addEventListener("pointercancel", hide);
})();

// Copy buttons for the install command and the email address.
(function () {
  Array.prototype.forEach.call(document.querySelectorAll(".copy"), function (btn) {
    btn.setAttribute("aria-live", "polite");
    btn.addEventListener("click", async function () {
      var label = btn.textContent;
      try {
        await navigator.clipboard.writeText(btn.getAttribute("data-copy"));
        btn.textContent = "Copied";
      } catch (err) {
        // Select the text so one keystroke copies it.
        var target = btn.previousElementSibling;
        if (target) { var range = document.createRange(); range.selectNodeContents(target); var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range); }
        btn.textContent = "Selected, press Ctrl+C";
      }
      setTimeout(function () { btn.textContent = label; }, 1800);
    });
  });
})();

// Yug model card: toggle, keep inside the viewport, close on Escape or outside click.
(function () {
  var toggle = document.querySelector(".hf-toggle");
  if (!toggle) return;
  var card = document.getElementById(toggle.getAttribute("aria-controls"));
  var wrap = toggle.parentNode;
  function place() {
    card.style.left = "0px";
    var r = card.getBoundingClientRect();
    var overflow = r.right - (document.documentElement.clientWidth - 16);
    if (overflow > 0) card.style.left = -overflow + "px";
  }
  function set(open) {
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    card.hidden = !open;
    if (open) place();
  }
  toggle.addEventListener("click", function () { set(card.hidden); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !card.hidden) { set(false); toggle.focus(); }
  });
  document.addEventListener("click", function (e) {
    if (!card.hidden && !wrap.contains(e.target)) set(false);
  });
  window.addEventListener("resize", function () { if (!card.hidden) place(); });
})();

// Photo deck: instant prints in a loose stack. The top print develops from dots, like the face up top,
// then every few seconds it is tossed and tucks under the stack. Tapping the deck, flicking a print or
// the arrow keys move it on and stop the autoplay; hovering or focusing the deck pauses it; reduced
// motion keeps it still. Without this script every print shows side by side.
(function () {
  var deck = document.getElementById("deck");
  var cap = document.getElementById("deck-cap");
  if (!deck || !cap) return;
  var prints = Array.prototype.slice.call(deck.querySelectorAll(".print"));
  var n = prints.length;
  if (n < 2) return;
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var DWELL = 3000, TOSS = 760, FLICK = 70;
  // Where each depth in the stack sits: x, y in px and a turn in degrees.
  var SLOTS = [[0, 0, -2], [12, -8, 5], [-14, 6, -6], [18, 10, 8], [-8, 14, -9]];
  var css = getComputedStyle(document.documentElement);
  var foam = css.getPropertyValue("--foam").trim() || "#f5f1e8";
  var ground = css.getPropertyValue("--tide-deep").trim() || "#2a0f2f";
  var order = prints.slice();
  var canWatch = "IntersectionObserver" in window;
  var stopped = false, hover = false, focused = false, inView = !canWatch, busy = false, wait = null, shown = false;

  deck.setAttribute("tabindex", "0");
  deck.setAttribute("role", "button");
  deck.setAttribute("aria-label", "Show the next photo");
  deck.setAttribute("aria-describedby", "deck-cap");

  function label(d) { var a = d.split("-"); return MONTHS[Number(a[1]) - 1] + " " + a[0]; }
  // On a narrow deck the pile spreads less, so it stays inside the panel.
  var spread = 1;
  function measure() { spread = Math.max(0.35, Math.min(1, deck.clientWidth / 540)); }
  function slot(k) {
    var s = SLOTS[Math.min(k, SLOTS.length - 1)];
    return "translate(" + s[0] * spread + "px, " + s[1] * spread + "px) rotate(" + s[2] * spread + "deg)";
  }
  // Only the top print is exposed and carries the timer line and focus ring.
  function mark() {
    order.forEach(function (el, k) {
      el.classList.toggle("is-top", k === 0);
      if (k === 0) el.removeAttribute("aria-hidden"); else el.setAttribute("aria-hidden", "true");
    });
  }
  function place() {
    order.forEach(function (el, k) { el.style.zIndex = String(n - k); el.style.transform = slot(k); });
    mark();
  }
  // The caption is announced only once the autoplay is paused or stopped, never on every turn.
  function live() { cap.setAttribute("aria-live", stopped || focused ? "polite" : "off"); }
  function caption() {
    var el = order[0];
    live();
    cap.querySelector(".deck-date").textContent = label(el.getAttribute("data-date"));
    cap.querySelector(".deck-place").textContent = el.getAttribute("data-place");
    cap.querySelector(".deck-text").textContent = el.getAttribute("data-text");
    cap.querySelector(".deck-n").textContent = (prints.indexOf(el) + 1) + " of " + n;
  }

  // Sample the photo once into a grid of brightness values, then draw it as dots.
  function dotsOf(el) {
    if (el.dots !== undefined) return el.dots;
    var img = el.querySelector("img"), cols = 48, rows = 36, off = document.createElement("canvas"), px;
    off.width = cols;
    off.height = rows;
    try {
      var octx = off.getContext("2d");
      octx.drawImage(img, 0, 0, cols, rows);
      px = octx.getImageData(0, 0, cols, rows).data;
    } catch (err) {
      el.dots = null; // a page opened from disk cannot read its own pixels; show the photo as it is
      return null;
    }
    var cells = new Float32Array(cols * rows);
    for (var i = 0; i < cols * rows; i++) cells[i] = (0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2]) / 255;
    el.dots = { cols: cols, rows: rows, cells: cells };
    return el.dots;
  }
  function drawDots(el, grow) {
    var d = el.dots, canvas = el.querySelector("canvas"), dpr = window.devicePixelRatio || 1;
    var w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    var ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = foam;
    ctx.beginPath();
    var cw = w / d.cols, ch = h / d.rows, c = Math.min(cw, ch);
    for (var y = 0; y < d.rows; y++) {
      for (var x = 0; x < d.cols; x++) {
        var r = (0.06 + 0.44 * Math.pow(d.cells[y * d.cols + x], 1.25)) * c * grow;
        if (r < 0.3) continue;
        var cx = (x + 0.5) * cw, cy = (y + 0.5) * ch;
        ctx.moveTo(cx + r, cy);
        ctx.arc(cx, cy, r, 0, 6.2832);
      }
    }
    ctx.fill();
  }
  function snap(el, prop, value) { el.style.transition = "none"; el.style[prop] = value; void el.offsetWidth; el.style.transition = ""; }
  // Develop: dots grow in, then the photo fades up through them.
  function develop(el) {
    var img = el.querySelector("img"), canvas = el.querySelector("canvas");
    if (reduceMotion) return;
    if (!img.complete) {
      snap(img, "opacity", "0"); // still loading: keep it dark, then develop as it arrives
      img.addEventListener("load", function () { if (order[0] === el) develop(el); else img.style.opacity = ""; }, { once: true });
      img.addEventListener("error", function () { img.style.opacity = ""; }, { once: true });
      return;
    }
    if (!img.naturalWidth || !dotsOf(el)) { img.style.opacity = ""; return; }
    snap(img, "opacity", "0");
    snap(canvas, "opacity", "1");
    var t0 = performance.now();
    (function grow(now) {
      var k = Math.min(1, Math.max(0, now - t0) / 520);
      drawDots(el, 1 - Math.pow(1 - k, 3));
      if (k < 1) { requestAnimationFrame(grow); return; }
      setTimeout(function () { img.style.opacity = "1"; canvas.style.opacity = "0"; }, 160);
    })(t0);
  }

  function canRun() { return !reduceMotion && !stopped && !hover && !focused && inView && !busy && !document.hidden; }
  function stopTimer() {
    clearTimeout(wait);
    prints.forEach(function (el) { el.querySelector(".print-timer").classList.remove("is-running"); });
  }
  function schedule() {
    stopTimer();
    if (!canRun()) return;
    var bar = order[0].querySelector(".print-timer");
    void bar.offsetWidth; // restart the timer line
    bar.classList.add("is-running");
    wait = setTimeout(function () { toss(1, null, false); }, DWELL);
  }
  function takeOver() { stopped = true; stopTimer(); live(); }

  // Forward: the top print flies off and tucks under the stack.
  function toss(dir, from, byReader) {
    if (busy) return;
    busy = true;
    if (byReader) takeOver(); else stopTimer();
    var top = order[0], w = deck.clientWidth;
    var out = "translate(" + dir * w * 1.1 + "px, " + -w * 0.08 + "px) rotate(" + dir * 24 + "deg)";
    order.push(order.shift());
    order.forEach(function (el, k) { if (el !== top) { el.style.zIndex = String(n - k); el.style.transform = slot(k); } });
    mark();
    caption();
    develop(order[0]);
    if (reduceMotion) { place(); busy = false; schedule(); return; }
    top.style.transition = "none";
    var anim = top.animate([{ transform: from || slot(0) }, { transform: out, offset: 0.45 }, { transform: slot(n - 1) }],
      { duration: TOSS, easing: "cubic-bezier(0.3, 0.7, 0.3, 1)" });
    setTimeout(function () { top.style.zIndex = "0"; }, TOSS * 0.45);
    anim.onfinish = function () {
      snap(top, "transform", slot(n - 1));
      place();
      busy = false;
      schedule();
    };
  }
  // Back: the bottom print comes out from the left and lands on top.
  function back() {
    if (busy) return;
    busy = true;
    takeOver();
    var last = order[n - 1], w = deck.clientWidth;
    var out = "translate(" + -w * 1.1 + "px, " + -w * 0.08 + "px) rotate(-24deg)";
    order.unshift(order.pop());
    order.forEach(function (el, k) { if (el !== last) { el.style.zIndex = String(n - k); el.style.transform = slot(k); } });
    mark();
    caption();
    develop(last);
    if (reduceMotion) { place(); busy = false; return; }
    last.style.transition = "none";
    var anim = last.animate([{ transform: slot(n - 1) }, { transform: out, offset: 0.5 }, { transform: slot(0) }],
      { duration: TOSS, easing: "cubic-bezier(0.3, 0.7, 0.3, 1)" });
    setTimeout(function () { last.style.zIndex = String(n + 1); }, TOSS * 0.5);
    anim.onfinish = function () {
      snap(last, "transform", slot(0));
      place();
      busy = false;
    };
  }

  // Flick the top print either way. A plain tap or click, or a screen reader's activation, is a click.
  var drag = null, dragEnd = -1e9;
  deck.addEventListener("pointerdown", function (e) {
    if (busy || e.button > 0) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, moved: false };
    deck.setPointerCapture(e.pointerId);
  });
  deck.addEventListener("pointermove", function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    drag.dx = e.clientX - drag.x;
    drag.dy = e.clientY - drag.y;
    if (!drag.moved && Math.abs(drag.dx) > 6) {
      drag.moved = true;
      takeOver();
      order[0].style.transition = "none";
    }
    if (drag.moved) order[0].style.transform = "translate(" + drag.dx + "px, " + drag.dy * 0.25 + "px) rotate(" + (SLOTS[0][2] * spread + drag.dx * 0.06) + "deg)";
  });
  function release(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var d = drag, top = order[0];
    drag = null;
    if (!d.moved) return;
    dragEnd = performance.now(); // the click that follows a drag is not a tap
    if (e.type === "pointerup" && Math.abs(d.dx) > FLICK) { toss(d.dx > 0 ? 1 : -1, top.style.transform, true); return; }
    top.style.transition = "";
    top.style.transform = slot(0);
  }
  deck.addEventListener("pointerup", release);
  deck.addEventListener("pointercancel", release);
  deck.addEventListener("click", function () {
    if (performance.now() - dragEnd < 400) return;
    toss(1, null, true);
  });
  deck.addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.key === " " || e.key === "ArrowRight") { e.preventDefault(); toss(1, null, true); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); back(); }
  });

  deck.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") { hover = true; stopTimer(); } });
  deck.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") { hover = false; schedule(); } });
  deck.addEventListener("focus", function () { focused = true; live(); stopTimer(); });
  deck.addEventListener("blur", function () { focused = false; live(); schedule(); });
  document.addEventListener("visibilitychange", schedule);
  if (reduceMotion) cap.querySelector(".deck-hint").textContent = "Tap the deck or use the arrow keys for the next photo.";

  measure();
  place();
  live();
  var resized = null;
  window.addEventListener("resize", function () {
    clearTimeout(resized);
    resized = setTimeout(function () { var was = spread; measure(); if (spread !== was && !busy && !drag) place(); }, 150);
  });
  if (canWatch) {
    // Keep the top print dark until the deck is in view, so it develops in front of the reader.
    if (!reduceMotion) snap(order[0].querySelector("img"), "opacity", "0");
    new IntersectionObserver(function (entries) {
      var e = entries[0];
      inView = e.isIntersecting && e.intersectionRatio >= 0.34;
      if (inView && !shown) { shown = true; develop(order[0]); }
      schedule();
    }, { threshold: [0, 0.35] }).observe(deck);
  } else {
    schedule();
  }
})();
