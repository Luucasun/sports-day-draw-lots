(function () {
  "use strict";

  var STORE_KEY = "sports-day-draw:v1";
  var GROUPS = ["m2", "m1"];
  var reduceMotion = window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var drawBtn = document.getElementById("draw");
  var copyBtn = document.getElementById("copy");
  var statusEl = document.getElementById("status");

  // ---------- 儲存 ----------
  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      return data && data.groups ? data : null;
    } catch (e) { return null; }
  }

  function save(data) {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(data));
      return true;
    } catch (e) { return false; }
  }

  // ---------- 抽籤 ----------
  function randInt(max) {
    if (window.crypto && crypto.getRandomValues) {
      var buf = new Uint32Array(1);
      var limit = Math.floor(0xFFFFFFFF / max) * max;
      do { crypto.getRandomValues(buf); } while (buf[0] >= limit);
      return buf[0] % max;
    }
    return Math.floor(Math.random() * max);
  }

  function shuffle(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = randInt(i + 1);
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function pairUp(names) {
    var s = shuffle(names);
    var pairs = [];
    for (var i = 0; i + 1 < s.length; i += 2) pairs.push([s[i], s[i + 1]]);
    return { pairs: pairs, solo: s.length % 2 ? s[s.length - 1] : null };
  }

  function drawAll() {
    var result = { at: Date.now(), groups: {} };
    GROUPS.forEach(function (g) { result.groups[g] = pairUp(ROSTER[g].names); });
    return result;
  }

  // ---------- 畫面 ----------
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function pad(n) { return n < 10 ? "0" + n : String(n); }

  function fmtTime(ts) {
    var d = new Date(ts);
    return (d.getMonth() + 1) + "/" + d.getDate() + " " +
      pad(d.getHours()) + ":" + pad(d.getMinutes());
  }

  function renderStartlist(g) {
    var field = document.getElementById(g + "-field");
    var names = ROSTER[g].names;
    field.innerHTML = "";
    var ul = el("ul", "startlist");
    ul.setAttribute("aria-label", ROSTER[g].label + "名單");
    names.forEach(function (n) { ul.appendChild(el("li", null, n)); });
    field.appendChild(ul);
    document.getElementById(g + "-count").textContent =
      names.length + " 人，等待抽籤";
  }

  function makeBib(no, names, solo) {
    var li = el("li", "bib" + (solo ? " solo" : ""));
    li.appendChild(el("div", "bib-no", solo ? "00" : pad(no)));
    if (solo) li.appendChild(el("div", "stamp", "落單"));
    var ul = el("ul", "bib-names");
    names.forEach(function (n) { ul.appendChild(el("li", null, n)); });
    li.appendChild(ul);
    li.setAttribute("aria-label", solo
      ? "落單：" + names[0]
      : "第 " + no + " 組：" + names.join("、"));
    return li;
  }

  function renderResult(g, res) {
    var field = document.getElementById(g + "-field");
    field.innerHTML = "";
    var ul = el("ul", "bibs");
    res.pairs.forEach(function (p, i) { ul.appendChild(makeBib(i + 1, p, false)); });
    if (res.solo) ul.appendChild(makeBib(0, [res.solo], true));
    field.appendChild(ul);
    document.getElementById(g + "-count").textContent =
      res.pairs.length + " 組" + (res.solo ? "，1 人落單" : "");
    return ul;
  }

  function setStatus(data, saved) {
    if (!data) { statusEl.textContent = ""; return; }
    statusEl.textContent = saved === false
      ? "抽籤完成，但這個瀏覽器無法儲存結果。重新整理後會消失，請先複製結果。"
      : fmtTime(data.at) + " 抽出，結果已存在這台裝置。";
  }

  function showDrawn() {
    drawBtn.textContent = "重新抽籤";
    copyBtn.hidden = false;
  }

  // 名字快速輪轉後，一張一張定格
  function animate(lists, done) {
    if (reduceMotion) { done(); return; }
    var bibs = [];
    lists.forEach(function (ul, gi) {
      var pool = ROSTER[GROUPS[gi]].names;
      Array.prototype.forEach.call(ul.children, function (bib) {
        var items = bib.querySelectorAll(".bib-names li");
        var finals = Array.prototype.map.call(items, function (x) { return x.textContent; });
        bib.classList.add("spinning");
        bibs.push({ bib: bib, items: items, finals: finals, pool: pool });
      });
    });

    var timer = setInterval(function () {
      bibs.forEach(function (b) {
        if (!b.bib.classList.contains("spinning")) return;
        Array.prototype.forEach.call(b.items, function (x) {
          x.textContent = b.pool[randInt(b.pool.length)];
        });
      });
    }, 60);

    var step = 110;
    var start = 500;
    bibs.forEach(function (b, i) {
      setTimeout(function () {
        Array.prototype.forEach.call(b.items, function (x, k) { x.textContent = b.finals[k]; });
        b.bib.classList.remove("spinning");
        b.bib.classList.add("landed");
      }, start + i * step);
    });
    setTimeout(function () { clearInterval(timer); done(); }, start + bibs.length * step + 50);
  }

  function resultText(data) {
    var lines = ["運動會分組（" + fmtTime(data.at) + " 抽出）"];
    GROUPS.forEach(function (g) {
      var r = data.groups[g];
      lines.push("", ROSTER[g].label);
      r.pairs.forEach(function (p, i) { lines.push("第 " + (i + 1) + " 組：" + p.join("、")); });
      if (r.solo) lines.push("落單：" + r.solo);
    });
    return lines.join("\n");
  }

  // ---------- 事件 ----------
  drawBtn.addEventListener("click", function () {
    if (load() && !window.confirm("重新抽籤會蓋掉目前存的結果。確定要重抽嗎？")) return;
    var data = drawAll();
    var saved = save(data);
    window.__lastDraw = data;
    drawBtn.disabled = true;
    statusEl.textContent = "抽籤中…";
    var lists = GROUPS.map(function (g) { return renderResult(g, data.groups[g]); });
    showDrawn();
    animate(lists, function () {
      drawBtn.disabled = false;
      setStatus(data, saved);
    });
  });

  copyBtn.addEventListener("click", function () {
    var data = load() || window.__lastDraw;
    if (!data) return;
    var text = resultText(data);
    function ok() { statusEl.textContent = "已複製結果，可以貼到群組了。"; }
    function fallback() {
      var ta = el("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); ok(); }
      catch (e) { statusEl.textContent = "無法自動複製，請手動選取畫面上的結果。"; }
      document.body.removeChild(ta);
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(ok, fallback);
    } else { fallback(); }
  });

  // ---------- 初始 ----------
  var existing = load();
  if (existing) {
    GROUPS.forEach(function (g) { renderResult(g, existing.groups[g]); });
    showDrawn();
    setStatus(existing, true);
  } else {
    GROUPS.forEach(renderStartlist);
  }
})();
