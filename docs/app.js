/* Revenue Analytics dashboard. Reads data.json and draws everything in the browser. */
(function () {
  "use strict";

  var D, charts = {}, state = { i0: 0, i1: 0, on: {}, mode: "total", cmp: "prev" };
  var SLOTS = ["--s1", "--s2", "--s3", "--s4", "--s5", "--s6"];
  var WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  var $ = function (id) { return document.getElementById(id); };

  // ---------- formatting ----------
  function money(v, short) {
    if (v == null || !isFinite(v)) return "–";
    var a = Math.abs(v);
    if (short !== false && a >= 1e6) return "$" + (v / 1e6).toFixed(a >= 1e7 ? 1 : 2) + "M";
    if (short !== false && a >= 1e4) return "$" + (v / 1e3).toFixed(a >= 1e5 ? 0 : 1) + "K";
    return "$" + v.toLocaleString("en-US", { maximumFractionDigits: a < 100 ? 2 : 0, minimumFractionDigits: a < 100 ? 2 : 0 });
  }
  // Axis ticks: one style down the whole axis ($0, $5K, $10K, $1.5M), not "$8,000" next to "$14.0K".
  function axisMoney(v) {
    var a = Math.abs(v);
    if (!a) return "$0";
    if (a >= 1e6) return "$" + +(v / 1e6).toFixed(2) + "M";
    if (a >= 1e3) return "$" + +(v / 1e3).toFixed(1) + "K";
    return "$" + v.toLocaleString("en-US", { maximumFractionDigits: 0 });
  }
  function num(v) {
    if (v == null || !isFinite(v)) return "–";
    if (Math.abs(v) >= 1e6) return (v / 1e6).toFixed(2) + "M";
    if (Math.abs(v) >= 1e4) return (v / 1e3).toFixed(1) + "K";
    return Math.round(v).toLocaleString("en-US");
  }
  function pct(v, d) { return v == null || !isFinite(v) ? "–" : (v * 100).toFixed(d == null ? 1 : d) + "%"; }
  function dateLabel(s) {
    var d = new Date(s + "T12:00:00");
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }
  function monthLabel(m) {
    var d = new Date(m + "-15T12:00:00");
    return d.toLocaleDateString("en-US", { month: "short" }) + " \u2019" + String(d.getFullYear()).slice(2);
  }
  function shortDay(s) { return new Date(s + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }); }
  function css(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
  function color(ch) { return css(SLOTS[D.channels.indexOf(ch)]); }

  // ---------- data helpers ----------
  function chosen() { return D.channels.filter(function (c) { return state.on[c]; }); }
  function sumRange(ch, key, i0, i1) {
    var a = D.daily[ch][key]; if (!a) return 0;
    var s = 0; for (var i = i0; i <= i1; i++) s += a[i]; return s;
  }
  function total(key, i0, i1, chans) {
    var s = 0; (chans || chosen()).forEach(function (c) { s += sumRange(c, key, i0, i1); }); return s;
  }
  function series(key, i0, i1, chans) {
    var out = new Array(i1 - i0 + 1).fill(0);
    (chans || chosen()).forEach(function (c) {
      var a = D.daily[c][key]; if (!a) return;
      for (var i = i0; i <= i1; i++) out[i - i0] += a[i];
    });
    return out;
  }
  function monthSpan() {
    var m0 = D.months.indexOf(D.days[state.i0].slice(0, 7));
    var m1 = D.months.indexOf(D.days[state.i1].slice(0, 7));
    return [m0, m1];
  }
  function gridSum(grid, m0, m1) {
    var out = {};
    Object.keys(grid).forEach(function (k) {
      var s = 0;
      chosen().forEach(function (c) { for (var m = m0; m <= m1; m++) s += grid[k][c][m]; });
      out[k] = s;
    });
    return out;
  }
  // The period the numbers are compared with: the same number of days just before, or the same
  // days 52 weeks earlier (364 days, so Mondays line up with Mondays). Null when the data doesn't reach back.
  var YEAR = 364;
  function compareRange() {
    var len = state.i1 - state.i0 + 1;
    var r = state.cmp === "year"
      ? { p0: state.i0 - YEAR, p1: state.i1 - YEAR, name: "the same days a year before", short: "A year before" }
      : { p0: state.i0 - len, p1: state.i0 - 1, name: "the previous " + len + " days", short: "Previous " + len + " days" };
    return r.p0 >= 0 ? r : null;
  }
  function paidChosen() { return chosen().filter(function (c) { return D.paid.indexOf(c) >= 0; }); }

  function metrics(i0, i1) {
    var rev = total("revenue", i0, i1), orders = total("orders", i0, i1), sessions = total("sessions", i0, i1);
    var paid = paidChosen(), spend = total("spend", i0, i1, paid), paidRev = total("revenue", i0, i1, paid);
    return {
      revenue: rev, orders: orders, sessions: sessions, aov: orders ? rev / orders : null,
      conv: sessions ? orders / sessions : null, spend: paid.length ? spend : null,
      roas: paid.length && spend ? paidRev / spend : null,
      newc: total("new_customers", i0, i1), margin: total("margin", i0, i1),
    };
  }

  // ---------- chart setup ----------
  function base() {
    var text = css("--text"), muted = css("--muted"), grid = css("--grid"), card = css("--card-2"), line = css("--line");
    return {
      textStyle: { fontFamily: css("--font") || "system-ui", color: muted },
      animationDuration: 500, animationDurationUpdate: 400,
      tooltip: {
        confine: true, backgroundColor: card, borderColor: line, borderWidth: 1, padding: [8, 12],
        textStyle: { color: text, fontSize: 12 }, extraCssText: "border-radius:10px;box-shadow:0 8px 28px rgba(0,0,0,.35);",
      },
      grid: { left: 8, right: 12, top: 18, bottom: 8, containLabel: true },
      axis: {
        axisLine: { lineStyle: { color: line } }, axisTick: { show: false },
        axisLabel: { color: muted, fontSize: 11 }, splitLine: { lineStyle: { color: grid } },
      },
    };
  }
  function axis(extra) { return Object.assign({}, base().axis, extra || {}); }
  function chart(id) {
    if (!charts[id]) {
      charts[id] = echarts.init($(id), null, { renderer: "canvas" });
      // the card can still change width after the first draw (fonts, scrollbar, phone layout)
      if (window.ResizeObserver) new ResizeObserver(function () { charts[id].resize(); }).observe($(id));
    }
    return charts[id];
  }
  function glow(c, a) { return "rgba(" + parseInt(c.slice(1, 3), 16) + "," + parseInt(c.slice(3, 5), 16) + "," + parseInt(c.slice(5, 7), 16) + "," + a + ")"; }

  // ---------- KPI tiles (flip for details) ----------
  var FLIP = '<svg class="flip-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 15.5-6.3L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.5 6.3L3 16"/><path d="M3 21v-5h5"/></svg>';
  function byChannel(fn, chans) {
    return (chans || chosen()).map(function (c) { return { ch: c, v: fn(c) }; }).sort(function (a, z) { return z.v - a.v; });
  }
  function backList(rows, fmt, max) {
    var top = Math.max.apply(null, rows.map(function (r) { return Math.abs(r.v); }).concat([1e-9]));
    return '<ul class="bk">' + rows.slice(0, max || 4).map(function (r) {
      return '<li><span>' + r.ch + '</span><b>' + fmt(r.v) + '</b><i style="--c:' + color(r.ch) + ';width:' + Math.max(3, Math.abs(r.v) / top * 100).toFixed(0) + '%"></i></li>';
    }).join("") + '</ul>';
  }
  function kpis() {
    var i0 = state.i0, i1 = state.i1, len = i1 - i0 + 1, cr = compareRange();
    var cur = metrics(i0, i1), prev = cr ? metrics(cr.p0, cr.p1) : null;
    var paid = paidChosen();
    var rev = series("revenue", i0, i1), best = rev.indexOf(Math.max.apply(null, rev));
    var prevTxt = function (v) { return prev ? cr.short + ": " + v : "No earlier data to compare with"; };
    var tiles = [
      { key: "revenue", label: "Revenue", v: money(cur.revenue), sub: "Avg order " + money(cur.aov), spark: "revenue", c: "--s1",
        back: function () { return '<div class="label">Revenue by channel</div>' + backList(byChannel(function (c) { return sumRange(c, "revenue", i0, i1); }), money, 3) +
          '<div class="foot-note">Best day ' + shortDay(D.days[i0 + best]) + ': ' + money(rev[best]) + '</div>'; } },
      { key: "orders", label: "Orders", v: num(cur.orders), sub: num(cur.orders / len) + " a day", spark: "orders", c: "--s3",
        back: function () { var nc = cur.newc, ret = cur.orders - nc;
          return '<div class="label">Who ordered</div><ul class="bk"><li><span>New customers</span><b>' + num(nc) + ' · ' + pct(nc / cur.orders, 0) + '</b><i style="--c:var(--s3);width:' + (nc / cur.orders * 100).toFixed(0) + '%"></i></li><li><span>Returning customers</span><b>' + num(ret) + ' · ' + pct(ret / cur.orders, 0) + '</b><i style="--c:var(--s1);width:' + (ret / cur.orders * 100).toFixed(0) + '%"></i></li></ul>' +
            '<div class="foot-note">' + prevTxt(prev ? num(prev.orders) : "") + '</div>'; } },
      { key: "conv", label: "Conversion rate", v: pct(cur.conv, 2), sub: num(cur.sessions) + " sessions", spark: "conv", c: "--s6",
        back: function () { return '<div class="label">Orders per session</div>' + backList(byChannel(function (c) { var s = sumRange(c, "sessions", i0, i1); return s ? sumRange(c, "orders", i0, i1) / s : 0; }), function (v) { return pct(v, 2); }) +
          '<div class="foot-note">' + prevTxt(prev ? pct(prev.conv, 2) : "") + '</div>'; } },
      { key: "spend", label: "Ad spend", v: money(cur.spend), sub: paid.length === 2 ? "Search + Social ads" : paid.length ? paid[0] + " only" : "No paid channel selected", spark: "spend", c: "--s2", invert: true,
        back: function () { if (!paid.length) return '<div class="label">Ad spend</div><p class="hint" style="margin-top:8px">Select Paid Search or Paid Social to see spend.</p>';
          return '<div class="label">Spend &amp; per click</div>' + backList(byChannel(function (c) { return sumRange(c, "spend", i0, i1); }, paid), money) +
            '<ul class="bk">' + paid.map(function (c) { var cl = sumRange(c, "sessions", i0, i1); return '<li><span>' + c + ' per click</span><b>' + money(cl ? sumRange(c, "spend", i0, i1) / cl : null, false) + '</b></li>'; }).join("") + '</ul>'; } },
      { key: "roas", label: "Return on ad spend", v: cur.roas == null ? "–" : cur.roas.toFixed(2) + "x", sub: cur.roas == null ? "Select a paid channel" : money(cur.roas, false).replace(/\.\d+$/, "") + " back per $1", spark: "roas", c: "--s4",
        back: function () { if (!paid.length) return '<div class="label">Return on ad spend</div><p class="hint" style="margin-top:8px">Select a paid channel.</p>';
          return '<div class="label">Per $1 of ads</div>' + backList(byChannel(function (c) { var sp = sumRange(c, "spend", i0, i1); return sp ? sumRange(c, "revenue", i0, i1) / sp : 0; }, paid), function (v) { return v.toFixed(2) + "x"; }) +
            '<div class="foot-note">' + prevTxt(prev && prev.roas ? prev.roas.toFixed(2) + "x" : "–") + '</div>'; } },
      { key: "newc", label: "New customers", v: num(cur.newc), sub: cur.spend && cur.newc ? "Ad cost " + money(cur.spend / Math.max(1, total("new_customers", i0, i1, paid))) + " each" : pct(cur.orders ? cur.newc / cur.orders : null, 0) + " of orders", spark: "new_customers", c: "--s5",
        back: function () { return '<div class="label">First orders by channel</div>' + backList(byChannel(function (c) { return sumRange(c, "new_customers", i0, i1); }), num) +
          '<div class="foot-note">' + prevTxt(prev ? num(prev.newc) : "") + '</div>'; } },
    ];
    var host = $("kpis");
    if (!host.children.length) {
      host.innerHTML = tiles.map(function (t) {
        return '<div class="kpi" style="--k:var(' + t.c + ')" data-key="' + t.key + '" role="button" tabindex="0" aria-pressed="false" aria-label="' + t.label + ', press to flip for details"><div class="inner">' +
          '<div class="face front">' + FLIP + '<div class="label">' + t.label + '</div><div class="value" id="kv-' + t.key +
          '"></div><div class="row"><span id="ks-' + t.key + '"></span><span class="delta" id="kd-' + t.key + '"></span></div><div class="spark" id="sp-' + t.key + '" aria-hidden="true"></div></div>' +
          '<div class="face back" id="kb-' + t.key + '"></div></div></div>';
      }).join("");
      var flip = function (el) { el.classList.toggle("flipped"); el.setAttribute("aria-pressed", String(el.classList.contains("flipped"))); };
      host.addEventListener("click", function (e) { var k = e.target.closest(".kpi"); if (k) flip(k); });
      host.addEventListener("keydown", function (e) { var k = e.target.closest(".kpi"); if (k && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); flip(k); } });
    }
    tiles.forEach(function (t) {
      $("kv-" + t.key).textContent = t.v;
      $("ks-" + t.key).textContent = t.sub;
      $("kb-" + t.key).innerHTML = t.back() + FLIP;
      var d = $("kd-" + t.key), a = cur[t.key], b = prev && prev[t.key];
      if (a == null || b == null || !b) { d.textContent = ""; d.className = "delta"; }
      else {
        var ch = a / b - 1, good = t.invert ? ch < 0 : ch > 0;
        d.textContent = (ch >= 0 ? "▲ " : "▼ ") + Math.abs(ch * 100).toFixed(1) + "%";
        d.className = "delta " + (Math.abs(ch) < 0.005 ? "flat" : good ? "up" : "down");
        d.title = "Compared with " + cr.name;
      }
      sparkline("sp-" + t.key, t.spark, css(t.c));
    });
  }

  // ---------- smart insights (rules over the numbers on the page) ----------
  function insights() {
    var i0 = state.i0, i1 = state.i1, len = i1 - i0 + 1, cr = compareRange(), has = !!cr, out = [];
    var p0 = has ? cr.p0 : 0, p1 = has ? cr.p1 : 0;
    var cur = metrics(i0, i1);
    if (has) {
      var prev = metrics(p0, p1), ch = cur.revenue / prev.revenue - 1;
      var drivers = byChannel(function (c) { return sumRange(c, "revenue", i0, i1) - sumRange(c, "revenue", p0, p1); });
      var top = Math.abs(drivers[0].v) >= Math.abs(drivers[drivers.length - 1].v) ? drivers[0] : drivers[drivers.length - 1];
      out.push({ t: ch >= 0 ? "good" : "bad", tag: ch >= 0 ? "Growing" : "Slowing",
        p: 'Revenue is <b>' + (ch >= 0 ? "up " : "down ") + pct(Math.abs(ch)) + '</b> on ' + cr.name + '. <b>' + top.ch + '</b> moved it most (' + (top.v >= 0 ? "+" : "−") + money(Math.abs(top.v)) + ').',
        go: function () { openChannel(top.ch); } });
    } else {
      var sh = byChannel(function (c) { return sumRange(c, "revenue", i0, i1); });
      out.push({ t: "note", tag: "Biggest channel", p: '<b>' + sh[0].ch + '</b> brings ' + pct(sh[0].v / cur.revenue, 0) + ' of revenue over the whole period.', go: function () { openChannel(sh[0].ch); } });
    }
    var paid = paidChosen();
    if (paid.length) {
      var pr = D.paid.filter(function (c) { return state.on[c]; }).map(function (c) {
        var sp = sumRange(c, "spend", i0, i1), nc = sumRange(c, "new_customers", i0, i1);
        return { ch: c, roas: sp ? sumRange(c, "revenue", i0, i1) / sp : 0, cac: nc ? sp / nc : 0, ltv: D.ltv_180[c] };
      }).sort(function (a, z) { return z.roas - a.roas; });
      var w = pr[pr.length - 1];
      out.push({ t: w.ltv / w.cac >= 3 ? "good" : "note", tag: "Ad money",
        p: pr.length > 1 ? '<b>' + pr[0].ch + '</b> returns <b>' + pr[0].roas.toFixed(1) + 'x</b> per ad dollar vs ' + w.roas.toFixed(1) + 'x for ' + w.ch + '. A new ' + w.ch + ' customer costs ' + money(w.cac) + ' and spends ' + money(w.ltv) + ' in 180 days.'
          : '<b>' + w.ch + '</b> returns <b>' + w.roas.toFixed(1) + 'x</b>; a new customer costs ' + money(w.cac) + ' and spends ' + money(w.ltv) + ' in 180 days.',
        go: function () { openChannel(w.ch); } });
    }
    var st = [["sessions", "views", "product view"], ["views", "carts", "add to cart"], ["carts", "checkouts", "checkout"], ["checkouts", "orders", "order"]];
    var rates = st.map(function (s) { var a = total(s[0], i0, i1); return a ? total(s[1], i0, i1) / a : 1; });
    var wi = rates.indexOf(Math.min.apply(null, rates));
    var fp = "";
    if (has) { var a2 = total(st[wi][0], p0, p1), pv = a2 ? total(st[wi][1], p0, p1) / a2 : null; if (pv) fp = ' (' + (rates[wi] >= pv ? "better" : "worse") + ' than ' + pct(pv, 1) + (state.cmp === "year" ? ' a year before)' : ' before)'); }
    out.push({ t: "bad", tag: "Biggest leak", p: 'Only <b>' + pct(rates[wi], 1) + '</b> move on to <b>' + st[wi][2] + '</b>' + fp + '. Fixing this step lifts every channel.',
      go: function () { scrollToCard("funnel"); } });
    var ms = monthSpan(), cur3 = gridSum(D.products, ms[0], ms[1]);
    var span = ms[1] - ms[0] + 1, q0 = ms[0] - span;
    var prodRows = Object.keys(cur3).map(function (k) { return { p: k, v: cur3[k] }; }).sort(function (a, z) { return z.v - a.v; });
    if (q0 >= 0) {
      var before = gridSum(D.products, q0, ms[0] - 1);
      var g = Object.keys(cur3).filter(function (k) { return before[k] > 2000; }).map(function (k) { return { p: k, g: cur3[k] / before[k] - 1 }; }).sort(function (a, z) { return z.g - a.g; })[0];
      out.push({ t: "good", tag: "Rising product", p: '<b>' + g.p + '</b> sales are up <b>' + pct(g.g, 0) + '</b> on the months before. Top seller overall: ' + prodRows[0].p + '.', go: function () { openProduct(g.p); } });
    } else out.push({ t: "note", tag: "Top product", p: '<b>' + prodRows[0].p + '</b> leads with ' + money(prodRows[0].v) + ' in these months.', go: function () { openProduct(prodRows[0].p); } });
    var grid = [0, 0, 0, 0, 0, 0, 0].map(function () { return new Array(24).fill(0); });
    chosen().forEach(function (c) { D.heat[c].forEach(function (row, d) { row.forEach(function (v, h) { grid[d][h] += v; }); }); });
    var best = { d: 0, h: 0, v: -1 }, wk = 0, all = 0;
    grid.forEach(function (row, d) { row.forEach(function (v, h) { all += v; if (d >= 5) wk += v; if (v > best.v) best = { d: d, h: h, v: v }; }); });
    out.push({ t: "note", tag: "Best time", p: 'Orders peak on <b>' + WEEK[best.d] + ' ' + hour(best.h) + '–' + hour(best.h + 1) + '</b>. Weekends bring ' + pct(wk / all, 0) + ' of orders; schedule emails and ad boosts for the evening.',
      go: function () { scrollToCard("c-heat"); } });
    var host = $("insights");
    host.innerHTML = out.map(function (o, i) { return '<div class="ins"><span class="tag2 ' + o.t + '">' + o.tag + '</span><p>' + o.p + '</p><button type="button" data-i="' + i + '">Show me →</button></div>'; }).join("");
    host.onclick = function (e) { var b = e.target.closest("button[data-i]"); if (b) out[+b.dataset.i].go(); };
  }
  function scrollToCard(id) {
    var el = $(id).closest(".card"); el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.animate([{ boxShadow: "0 0 0 2px " + css("--accent") }, { boxShadow: "0 0 0 0 transparent" }], { duration: 1600 });
  }

  // ---------- drill-through drawer ----------
  var lastFocus = null;
  function drawer(o) {
    $("dr-kicker").textContent = o.kicker; $("dr-title").textContent = o.title; $("dr-sub").textContent = o.sub || "";
    $("dr-stats").innerHTML = o.stats.map(function (s) { return '<div><span>' + s[0] + '</span><b>' + s[1] + '</b></div>'; }).join("");
    $("dr-c1-title").textContent = o.c1t; $("dr-c2-title").textContent = o.c2t;
    $("dr-list-wrap").hidden = !o.list; $("dr-list-title").textContent = o.listT || ""; $("dr-list").innerHTML = o.list || "";
    $("dr-actions").innerHTML = (o.actions || []).map(function (a, i) { return '<button type="button" class="' + (i === 0 ? "primary" : "") + '" data-a="' + i + '">' + a[0] + '</button>'; }).join("") + '<button type="button" data-close>Close</button>';
    $("dr-actions").onclick = function (e) { var b = e.target.closest("button"); if (!b) return; if (b.hasAttribute("data-close")) return closeDrawer(); o.actions[+b.dataset.a][1](); };
    lastFocus = document.activeElement;
    var dr = $("drawer"), sc = $("scrim");
    sc.hidden = false; requestAnimationFrame(function () { sc.classList.add("on"); dr.classList.add("open"); });
    dr.setAttribute("aria-hidden", "false"); dr.setAttribute("aria-modal", "true"); dr.scrollTop = 0;
    // the page behind the drawer can't be tabbed into or read out while it is open
    behind().forEach(function (el) { el.inert = true; });
    setTimeout(function () {
      chart("dr-c1").setOption(o.c1(), true); chart("dr-c2").setOption(o.c2(), true);
      chart("dr-c1").resize(); chart("dr-c2").resize(); $("dr-close").focus();
    }, 60);
  }
  function behind() { return Array.prototype.slice.call(document.querySelectorAll("body > header.top, #main, body > footer.foot, .skip")); }
  // Tab and Shift+Tab go round the drawer's own buttons and links
  function trapTab(e) {
    if (e.key !== "Tab" || !$("drawer").classList.contains("open")) return;
    var f = Array.prototype.filter.call($("drawer").querySelectorAll("button, a[href], [tabindex]:not([tabindex='-1'])"), function (el) { return !el.disabled && el.offsetParent !== null; });
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || !$("drawer").contains(document.activeElement))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (document.activeElement === last || !$("drawer").contains(document.activeElement))) { e.preventDefault(); first.focus(); }
  }
  function closeDrawer() {
    var dr = $("drawer"), sc = $("scrim");
    if (!dr.classList.contains("open")) return;
    dr.classList.remove("open"); sc.classList.remove("on"); dr.setAttribute("aria-hidden", "true"); dr.removeAttribute("aria-modal");
    behind().forEach(function (el) { el.inert = false; });
    setTimeout(function () { sc.hidden = true; }, 260);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function lineOpt(labels, values, col, fmt, mark) {
    var b = base();
    return { textStyle: b.textStyle,
      tooltip: Object.assign({}, b.tooltip, { trigger: "axis", formatter: function (p) { return '<b>' + p[0].axisValue + '</b><br>' + p.map(function (s) { return s.marker + s.seriesName + ': <b>' + fmt(s.value) + '</b>'; }).join("<br>"); } }),
      grid: Object.assign({}, b.grid, { top: 12 }),
      xAxis: axis({ type: "category", data: labels, boundaryGap: false, splitLine: { show: false }, axisLabel: Object.assign({}, b.axis.axisLabel, { hideOverlap: true }) }),
      yAxis: axis({ type: "value", axisLabel: Object.assign({}, b.axis.axisLabel, { formatter: axisMoney }) }),
      series: [{ name: values.name || "Revenue", type: "line", data: values, smooth: 0.3, symbol: "none", lineStyle: { width: 2.5, color: col },
        areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: glow(col, 0.4) }, { offset: 1, color: glow(col, 0.02) }]) },
        markArea: mark ? { silent: true, itemStyle: { color: glow(css("--accent"), 0.08) }, data: [[{ xAxis: mark[0] }, { xAxis: mark[1] }]] } : undefined }] };
  }
  function barOpt(names, values, cols, fmt) {
    var b = base();
    return { textStyle: b.textStyle,
      tooltip: Object.assign({}, b.tooltip, { trigger: "item", formatter: function (p) { return '<b>' + p.name + '</b><br>' + fmt(p.value); } }),
      grid: { left: 8, right: 60, top: 4, bottom: 4, containLabel: true },
      xAxis: { type: "value", show: false },
      yAxis: axis({ type: "category", data: names, inverse: true, axisLine: { show: false }, axisLabel: { color: css("--text"), fontSize: 12 } }),
      series: [{ type: "bar", barWidth: 14, data: values.map(function (v, i) { return { value: v, itemStyle: { color: cols[i], borderRadius: [0, 4, 4, 0] } }; }),
        label: { show: true, position: "right", color: css("--muted"), fontSize: 11, formatter: function (p) { return fmt(p.value); } } }] };
  }
  function openChannel(ch) {
    var i0 = state.i0, i1 = state.i1, col = color(ch), isPaid = D.paid.indexOf(ch) >= 0;
    var rev = sumRange(ch, "revenue", i0, i1), o = sumRange(ch, "orders", i0, i1), s = sumRange(ch, "sessions", i0, i1), sp = isPaid ? sumRange(ch, "spend", i0, i1) : 0, nc = sumRange(ch, "new_customers", i0, i1);
    var stats = [["Revenue", money(rev)], ["Orders", num(o)], ["Conversion", pct(s ? o / s : null, 2)], ["Avg order", money(o ? rev / o : null)], ["New customers", num(nc)]];
    stats.push(isPaid ? ["Return on ads", (sp ? rev / sp : 0).toFixed(2) + "x"] : ["Share of revenue", pct(rev / metrics(i0, i1).revenue, 0)]);
    var days = D.days.slice(i0, i1 + 1), d = D.daily[ch].revenue.slice(i0, i1 + 1);
    var steps = [["Sessions", "sessions"], ["Viewed", "views"], ["Cart", "carts"], ["Checkout", "checkouts"], ["Ordered", "orders"]];
    var ms = monthSpan(), prods = Object.keys(D.products).map(function (p) { var v = 0; for (var m = ms[0]; m <= ms[1]; m++) v += D.products[p][ch][m]; return { p: p, v: v }; }).sort(function (a, z) { return z.v - a.v; }).slice(0, 5);
    drawer({ kicker: isPaid ? "Paid channel" : "Channel", title: ch, sub: $("range-label").textContent, stats: stats,
      c1t: "Daily revenue", c1: function () { return lineOpt(days.map(shortDay), d, col, function (v) { return money(v); }); },
      c2t: "Funnel for " + ch, c2: function () { return barOpt(steps.map(function (x) { return x[0]; }), steps.map(function (x) { return sumRange(ch, x[1], i0, i1); }), steps.map(function (_, i) { return glow(col, 1 - i * 0.15); }), num); },
      listT: "Top products from " + ch,
      list: '<table><tbody>' + prods.map(function (r) { return '<tr class="click-row" data-p="' + r.p + '"><td>' + r.p + ' <span class="cat">' + D.product_category[r.p] + '</span></td><td>' + money(r.v) + '</td></tr>'; }).join("") + '</tbody></table>',
      actions: [["Show only " + ch, function () { D.channels.forEach(function (c) { state.on[c] = c === ch; }); syncChips(); closeDrawer(); draw(); }]] });
    $("dr-list").onclick = function (e) { var r = e.target.closest("tr[data-p]"); if (r) openProduct(r.dataset.p); };
  }
  function openProduct(p) {
    var ms = monthSpan(), rev = 0, u = 0, col = css("--s1");
    chosen().forEach(function (c) { for (var m = ms[0]; m <= ms[1]; m++) { rev += D.products[p][c][m]; u += D.product_units[p][c][m]; } });
    var monthly = D.months.map(function (_, m) { var v = 0; chosen().forEach(function (c) { v += D.products[p][c][m]; }); return v; });
    var chans = chosen().map(function (c) { var v = 0; for (var m = ms[0]; m <= ms[1]; m++) v += D.products[p][c][m]; return { ch: c, v: v }; }).sort(function (a, z) { return z.v - a.v; });
    var all = gridSum(D.products, ms[0], ms[1]), rank = Object.keys(all).sort(function (a, z) { return all[z] - all[a]; }).indexOf(p) + 1;
    drawer({ kicker: "Product · " + D.product_category[p], title: p, sub: monthLabel(D.months[ms[0]]) + " – " + monthLabel(D.months[ms[1]]), stats: [["Revenue", money(rev)], ["Units", num(u)], ["Avg price", money(u ? rev / u : null)], ["Rank", "#" + rank + " of " + Object.keys(all).length], ["Best month", monthLabel(D.months[monthly.indexOf(Math.max.apply(null, monthly))])], ["Category", D.product_category[p]]],
      c1t: "Monthly revenue, whole period (selected months shaded)", c1: function () { return lineOpt(D.months.map(monthLabel), monthly, col, function (v) { return money(v); }, [monthLabel(D.months[ms[0]]), monthLabel(D.months[ms[1]])]); },
      c2t: "Which channels sell it", c2: function () { return barOpt(chans.map(function (r) { return r.ch; }), chans.map(function (r) { return r.v; }), chans.map(function (r) { return color(r.ch); }), function (v) { return money(v); }); },
      actions: [] });
  }
  function openRegion(r) {
    var ms = monthSpan(), rev = 0, col = D.region_country[r] === "Canada" ? css("--geo-ca") : css("--geo-us");
    var monthly = D.months.map(function (_, m) { var v = 0; chosen().forEach(function (c) { v += D.regions[r][c][m]; }); return v; });
    var chans = chosen().map(function (c) { var v = 0; for (var m = ms[0]; m <= ms[1]; m++) v += D.regions[r][c][m]; return { ch: c, v: v }; }).sort(function (a, z) { return z.v - a.v; });
    chans.forEach(function (x) { rev += x.v; });
    var all = gridSum(D.regions, ms[0], ms[1]), t = 0; Object.keys(all).forEach(function (k) { t += all[k]; });
    var a = monthly.slice(ms[0], ms[1] + 1), grow = a.length > 1 && a[0] ? a[a.length - 1] / a[0] - 1 : null;
    drawer({ kicker: D.region_country[r], title: r, sub: monthLabel(D.months[ms[0]]) + " – " + monthLabel(D.months[ms[1]]), stats: [["Revenue", money(rev)], ["Share", pct(t ? rev / t : null, 1)], ["First to last month", grow == null ? "–" : (grow >= 0 ? "+" : "") + pct(grow, 0)]],
      c1t: "Monthly revenue, whole period (selected months shaded)", c1: function () { return lineOpt(D.months.map(monthLabel), monthly, col, function (v) { return money(v); }, [monthLabel(D.months[ms[0]]), monthLabel(D.months[ms[1]])]); },
      c2t: "Revenue by channel", c2: function () { return barOpt(chans.map(function (x) { return x.ch; }), chans.map(function (x) { return x.v; }), chans.map(function (x) { return color(x.ch); }), function (v) { return money(v); }); },
      actions: [] });
  }
  function openDay(i) {
    var rows = chosen().map(function (c) { return { ch: c, v: D.daily[c].revenue[i], o: D.daily[c].orders[i], s: D.daily[c].sessions[i] }; }).sort(function (a, z) { return z.v - a.v; });
    var rev = 0, o = 0, s = 0; rows.forEach(function (r) { rev += r.v; o += r.o; s += r.s; });
    var w0 = Math.max(0, i - 13), w1 = Math.min(D.days.length - 1, i + 7), around = [], labels = [];
    for (var k = w0; k <= w1; k++) { var v = 0; chosen().forEach(function (c) { v += D.daily[c].revenue[k]; }); around.push(k === i ? { value: v, itemStyle: { color: css("--s4") } } : v); labels.push(shortDay(D.days[k])); }
    var b = base();
    drawer({ kicker: new Date(D.days[i] + "T12:00:00").toLocaleDateString("en-US", { weekday: "long" }), title: dateLabel(D.days[i]), sub: "One day, selected channels", stats: [["Revenue", money(rev)], ["Orders", num(o)], ["Conversion", pct(s ? o / s : null, 2)]],
      c1t: "The days around it", c1: function () { return { textStyle: b.textStyle, tooltip: Object.assign({}, b.tooltip, { trigger: "axis", formatter: function (p) { return '<b>' + p[0].axisValue + '</b><br>' + money(typeof p[0].value === "number" ? p[0].value : p[0].data.value, false); } }), grid: Object.assign({}, b.grid, { top: 12 }),
        xAxis: axis({ type: "category", data: labels, axisLabel: Object.assign({}, b.axis.axisLabel, { hideOverlap: true }) }), yAxis: axis({ type: "value", axisLabel: Object.assign({}, b.axis.axisLabel, { formatter: axisMoney }) }),
        series: [{ type: "bar", data: around, barWidth: "60%", itemStyle: { color: glow(css("--s1"), 0.6), borderRadius: [3, 3, 0, 0] } }] }; },
      c2t: "Revenue by channel that day", c2: function () { return barOpt(rows.map(function (r) { return r.ch; }), rows.map(function (r) { return r.v; }), rows.map(function (r) { return color(r.ch); }), function (v) { return money(v); }); },
      actions: [] });
  }
  function syncChips() { document.querySelectorAll(".chip[data-ch]").forEach(function (c) { c.setAttribute("aria-pressed", String(!!state.on[c.dataset.ch])); }); }

  function weekly(arr) {
    var out = []; for (var i = 0; i < arr.length; i += 7) { var s = 0; for (var j = i; j < Math.min(i + 7, arr.length); j++) s += arr[j]; out.push(s); } return out;
  }
  function sparkline(id, key, c) {
    var i0 = state.i0, i1 = state.i1, data;
    if (key === "conv") {
      var o = weekly(series("orders", i0, i1)), s = weekly(series("sessions", i0, i1));
      data = o.map(function (v, i) { return s[i] ? v / s[i] : 0; });
    } else if (key === "roas") {
      var p = paidChosen(); if (!p.length) { chart(id).clear(); return; }
      var r = weekly(series("revenue", i0, i1, p)), sp = weekly(series("spend", i0, i1, p));
      data = r.map(function (v, i) { return sp[i] ? v / sp[i] : 0; });
    } else if (key === "spend") {
      var pp = paidChosen(); if (!pp.length) { chart(id).clear(); return; }
      data = weekly(series("spend", i0, i1, pp));
    } else data = weekly(series(key, i0, i1));
    if (i1 - i0 < 45) data = key === "conv" || key === "roas" ? data : series(key === "spend" ? "spend" : key, i0, i1, key === "spend" ? paidChosen() : null);
    chart(id).setOption({
      animation: false, grid: { left: 0, right: 0, top: 4, bottom: 0 },
      xAxis: { type: "category", show: false, boundaryGap: false, data: data.map(function (_, i) { return i; }) },
      yAxis: { type: "value", show: false, scale: true },
      series: [{ type: "line", data: data, smooth: 0.35, symbol: "none", lineStyle: { width: 2, color: c },
        areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: glow(c, 0.35) }, { offset: 1, color: glow(c, 0) }]) } }],
    }, true);
  }

  // ---------- 30-day forecast ----------
  // Same days last year (52 weeks back, so weekdays line up, 3-day average to calm the noise),
  // scaled by how the last 8 weeks compare with the same 8 weeks a year before.
  // The band comes from running the same method on the 30 days before the end and seeing
  // how far off it was: 80% of those days fell inside it.
  var AHEAD = 30, BACK = 364, RECENT = 56;
  function lastYear(rev, t) {
    var s = 0, n = 0;
    for (var j = t - BACK - 1; j <= t - BACK + 1; j++) if (j >= 0 && j < rev.length) { s += rev[j]; n++; }
    return n ? s / n : null;
  }
  function growth(rev, end) {
    var now = 0, then = 0;
    for (var i = end - RECENT + 1; i <= end; i++) { now += rev[i]; then += rev[i - BACK]; }
    return then ? now / then : null;
  }
  function quantile(a, q) { var b = a.slice().sort(function (x, y) { return x - y; }); var k = (b.length - 1) * q, f = Math.floor(k); return b[f] + (b[Math.min(f + 1, b.length - 1)] - b[f]) * (k - f); }
  function forecast() {
    var rev = series("revenue", 0, D.days.length - 1), end = rev.length - 1;
    if (end - AHEAD - RECENT - BACK - 1 < 0) return null;
    // backtest: pretend the data stopped 30 days earlier
    var g0 = growth(rev, end - AHEAD), err = [];
    for (var t = end - AHEAD + 1; t <= end; t++) { var f0 = lastYear(rev, t) * g0; if (f0 > 0) err.push(rev[t] / f0); }
    var lo = quantile(err, 0.1), hi = quantile(err, 0.9), g = growth(rev, end), out = { days: [], mid: [], lo: [], hi: [], growth: g, lo_r: lo, hi_r: hi };
    var last = new Date(D.days[end] + "T12:00:00");
    for (var k = 1; k <= AHEAD; k++) {
      var d = new Date(last.getTime() + k * 864e5), f = lastYear(rev, end + k) * g;
      out.days.push(d.toISOString().slice(0, 10)); out.mid.push(f); out.lo.push(f * lo); out.hi.push(f * hi);
    }
    return out;
  }

  // ---------- revenue trend ----------
  function trend() {
    var i0 = state.i0, i1 = state.i1, b = base(), days = D.days.slice(i0, i1 + 1), len = days.length;
    var c = css("--s1"), opt;
    if (state.mode === "total") {
      var rev = series("revenue", i0, i1);
      var avg = rev.map(function (_, i) { var s = 0, n = 0; for (var j = Math.max(0, i - 6); j <= i; j++) { s += rev[j]; n++; } return s / n; });
      var peak = rev.indexOf(Math.max.apply(null, rev));
      var fc = i1 === D.days.length - 1 && chosen().length ? forecast() : null, pad = function (a) { return fc ? a.concat(new Array(fc.days.length).fill(null)) : a; };
      var lead = fc ? new Array(len - 1).fill(null).concat([rev[len - 1]]) : null, axisDays = fc ? days.concat(fc.days) : days;
      // The comparison period drawn as its own 7-day average, lined up day by day with the chosen dates.
      var cr = compareRange(), crRev = cr ? series("revenue", cr.p0, cr.p1) : null;
      var crAvg = crRev ? crRev.map(function (_, i) { var s = 0, n = 0; for (var j = Math.max(0, i - 6); j <= i; j++) { s += crRev[j]; n++; } return s / n; }) : null;
      opt = {
        tooltip: Object.assign({}, b.tooltip, { trigger: "axis", axisPointer: { type: "line", lineStyle: { color: css("--faint") } },
          formatter: function (p) {
            if (p[0].dataIndex >= len) {
              var f = p[0].dataIndex - len;
              return '<div style="min-width:200px"><b>' + new Date(fc.days[f] + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }) + '</b><br>' +
                'Forecast: <b>' + money(fc.mid[f], false) + '</b><br><span style="opacity:.75">80% band ' + money(fc.lo[f]) + ' – ' + money(fc.hi[f]) + '</span>' +
                '<br><span style="opacity:.6;font-size:11px">Same day last year × ' + fc.growth.toFixed(2) + ' (last 8 weeks vs a year before)</span></div>';
            }
            p = p.filter(function (s) { return s.seriesIndex < 2; });
            var k = i0 + p[0].dataIndex, ord = 0, top = null;
            chosen().forEach(function (c) { ord += D.daily[c].orders[k]; if (!top || D.daily[c].revenue[k] > D.daily[top].revenue[k]) top = c; });
            var wk = k - 7 >= 0 ? chosen().reduce(function (s, c) { return s + D.daily[c].revenue[k - 7]; }, 0) : null, v = rev[p[0].dataIndex];
            var vs = wk ? '<span style="color:' + (v >= wk ? css("--good") : css("--bad")) + '">' + (v >= wk ? "▲ " : "▼ ") + pct(Math.abs(v / wk - 1), 0) + '</span> vs a week before' : "";
            return '<div style="min-width:200px"><b>' + new Date(days[p[0].dataIndex] + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }) + '</b><br>' +
              p.map(function (s) { return s.marker + s.seriesName + ': <b>' + money(s.value, false) + '</b>'; }).join("<br>") +
              (crRev ? '<br><span style="opacity:.75">' + cr.short + ' (' + shortDay(D.days[cr.p0 + p[0].dataIndex]) + '): ' + money(crRev[p[0].dataIndex], false) + '</span>' : "") +
              '<br><span style="opacity:.75">' + num(ord) + ' orders · top channel ' + top + '</span>' + (vs ? '<br>' + vs : "") +
              '<br><span style="opacity:.6;font-size:11px">Click for this day\'s details</span></div>';
          } }),
        grid: b.grid,
        xAxis: axis({ type: "category", data: axisDays, boundaryGap: false, axisLabel: Object.assign({}, b.axis.axisLabel, { formatter: function (v) { return axisDays.length <= 130 ? shortDay(v) : monthLabel(v.slice(0, 7)); }, hideOverlap: true }), splitLine: { show: false } }),
        yAxis: axis({ type: "value", axisLabel: Object.assign({}, b.axis.axisLabel, { formatter: axisMoney }) }),
        series: [
          { name: "Daily revenue", type: "line", data: pad(rev), symbol: "none", itemStyle: { color: c }, lineStyle: { width: 1, color: glow(c, 0.55) },
            areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: glow(c, 0.45) }, { offset: 1, color: glow(c, 0.02) }]) },
            markPoint: { symbol: "circle", symbolSize: 9, itemStyle: { color: c, borderColor: css("--card"), borderWidth: 2 },
              label: { show: true, position: peak > len * 0.75 ? "left" : "top", distance: 8, color: css("--text"), fontSize: 11, formatter: function () { return "Peak " + money(rev[peak]) + " · " + shortDay(days[peak]); } },
              data: [{ coord: [peak, rev[peak]] }] } },
          { name: "7-day average", type: "line", data: pad(avg), symbol: "none", smooth: 0.3, itemStyle: { color: css("--text") }, lineStyle: { width: 2.5, color: css("--text"), opacity: 0.85 } },
        ].concat(fc ? [
          { name: "Band low", type: "line", stack: "band", data: lead.concat(fc.lo), symbol: "none", lineStyle: { opacity: 0 }, silent: true, tooltip: { show: false } },
          { name: "80% band", type: "line", stack: "band", data: lead.map(function (v) { return v == null ? null : 0; }).concat(fc.hi.map(function (h, i) { return h - fc.lo[i]; })),
            symbol: "none", lineStyle: { opacity: 0 }, areaStyle: { color: glow(c, 0.16) }, silent: true },
          { name: "Forecast", type: "line", data: lead.concat(fc.mid), symbol: "none", smooth: 0.3, lineStyle: { width: 2, type: [5, 4], color: c }, itemStyle: { color: c },
            markLine: { silent: true, symbol: "none", label: { formatter: "Forecast →", color: css("--muted"), fontSize: 11, position: "end", distance: 4 },
              lineStyle: { color: css("--faint"), type: "solid", width: 1 }, data: [{ xAxis: len - 1 }] } },
        ] : []).concat(crAvg ? [
          { name: "7-day average, " + cr.short.toLowerCase(), type: "line", data: pad(crAvg), symbol: "none", smooth: 0.3, z: 1,
            itemStyle: { color: css("--muted") }, lineStyle: { width: 1.5, type: [2, 3], color: css("--muted"), opacity: 0.9 }, tooltip: { show: false } },
        ] : []),
      };
      $("trend-hint").textContent = "Daily revenue with its 7-day average · click a day for details" + (fc ? " · dashed: next 30 days, shaded: 80% band" : "") +
        (crAvg ? " · dotted grey: " + cr.short.toLowerCase() : "");
    } else {
      // by channel: weekly stacked areas so the shape stays readable
      var weeks = [], labels = [];
      for (var i = 0; i < len; i += 7) labels.push(days[i]);
      var ser = chosen().map(function (ch) {
        var w = weekly(series("revenue", i0, i1, [ch])), col = color(ch);
        return { name: ch, type: "line", stack: "rev", data: w, symbol: "none", smooth: 0.25, lineStyle: { width: 1.5, color: col },
          itemStyle: { color: col }, areaStyle: { color: glow(col, 0.35) }, emphasis: { focus: "series" } };
      });
      opt = {
        tooltip: Object.assign({}, b.tooltip, { trigger: "axis", formatter: function (p) {
          var t = 0; p.forEach(function (s) { t += s.value; });
          return '<b>Week of ' + dateLabel(labels[p[0].dataIndex]) + '</b><br>' + p.slice().reverse().map(function (s) {
            return s.marker + s.seriesName + ': <b>' + money(s.value) + '</b> <span style="opacity:.7">' + pct(s.value / t, 0) + '</span>';
          }).join("<br>") + '<br>Total: <b>' + money(t) + '</b>';
        } }),
        legend: { top: 0, right: 0, icon: "circle", itemWidth: 8, itemHeight: 8, textStyle: { color: css("--muted"), fontSize: 11 } },
        grid: Object.assign({}, b.grid, { top: 34 }),
        xAxis: axis({ type: "category", data: labels, boundaryGap: false, axisLabel: Object.assign({}, b.axis.axisLabel, { formatter: function (v) { return monthLabel(v.slice(0, 7)); }, hideOverlap: true }), splitLine: { show: false } }),
        yAxis: axis({ type: "value", axisLabel: Object.assign({}, b.axis.axisLabel, { formatter: axisMoney }) }),
        series: ser,
      };
      $("trend-hint").textContent = "Weekly revenue, stacked by channel";
    }
    chart("c-trend").setOption(Object.assign({ textStyle: b.textStyle, animationDurationUpdate: 400 }, opt), true);
    $("c-trend").setAttribute("aria-label", "Revenue " + dateLabel(days[0]) + " to " + dateLabel(days[len - 1]) + ": " + money(total("revenue", i0, i1)));
  }

  // ---------- channel share ----------
  function share() {
    var b = base(), rows = chosen().map(function (ch) { return { ch: ch, v: sumRange(ch, "revenue", state.i0, state.i1) }; })
      .sort(function (a, z) { return a.v - z.v; });
    var t = rows.reduce(function (s, r) { return s + r.v; }, 0);
    chart("c-share").setOption({
      textStyle: b.textStyle,
      tooltip: Object.assign({}, b.tooltip, { trigger: "item", formatter: function (p) { return p.marker + p.name + ': <b>' + money(p.value, false) + '</b> (' + pct(p.value / t) + ')'; } }),
      grid: { left: 8, right: 70, top: 8, bottom: 4, containLabel: true },
      xAxis: { type: "value", show: false, max: Math.max.apply(null, rows.map(function (r) { return r.v; }).concat([1])) },
      yAxis: axis({ type: "category", data: rows.map(function (r) { return r.ch; }), axisLine: { show: false }, axisLabel: { color: css("--text"), fontSize: 12 } }),
      series: [{ type: "bar", barWidth: 16, data: rows.map(function (r) {
        var c = color(r.ch);
        return { value: r.v, name: r.ch, itemStyle: { borderRadius: [0, 4, 4, 0], color: new echarts.graphic.LinearGradient(0, 0, 1, 0, [{ offset: 0, color: glow(c, 0.35) }, { offset: 1, color: c }]), shadowBlur: 12, shadowColor: glow(c, 0.45) } };
      }), label: { show: true, position: "right", color: css("--muted"), fontSize: 11, formatter: function (p) { return pct(p.value / t, 0) + "  " + money(p.value); } },
        showBackground: true, backgroundStyle: { color: css("--card-2"), borderRadius: 4 } }],
    }, true);
  }

  // ---------- funnel ----------
  function funnel() {
    var steps = [["Sessions", "sessions"], ["Viewed a product", "views"], ["Added to cart", "carts"], ["Started checkout", "checkouts"], ["Ordered", "orders"]];
    var v = steps.map(function (s) { return total(s[1], state.i0, state.i1); });
    var host = $("funnel");
    var html = steps.map(function (s, i) {
      var w = v[0] ? Math.max(4, v[i] / v[0] * 100) : 0;
      var rate = i === 0 ? "" : '<strong>' + pct(v[i - 1] ? v[i] / v[i - 1] : null, 1) + '</strong><span>of step before</span>';
      return '<div class="fstep"><span class="name">' + s[0] + '</span><div class="bar" title="' + num(v[i]) + '"><div class="fill" style="width:' + w.toFixed(1) +
        '%"></div><b' + (w < 34 ? ' class="out" style="left:calc(' + w.toFixed(1) + '% + 8px)"' : '') + '>' + v[i].toLocaleString("en-US") + '</b></div><span class="rate">' + rate + '</span></div>';
    }).join("");
    var worst = 1, at = 1;
    for (var i = 1; i < v.length; i++) { var r = v[i - 1] ? v[i] / v[i - 1] : 1; if (r < worst) { worst = r; at = i; } }
    html += '<p class="overall">Overall <strong>' + pct(v[0] ? v[4] / v[0] : null, 2) + '</strong> of sessions end in an order. Biggest drop: <strong>' +
      steps[at - 1][0].toLowerCase() + ' → ' + steps[at][0].toLowerCase() + '</strong> (' + pct(1 - worst, 0) + ' leave).</p>';
    host.innerHTML = html;
    $("funnel-hint").textContent = "Selected channels, " + (state.i1 - state.i0 + 1) + " days";
  }

  // ---------- paid channels ----------
  function paid() {
    var b = base(), rows = D.paid.map(function (ch) {
      var sp = sumRange(ch, "spend", state.i0, state.i1), rev = sumRange(ch, "revenue", state.i0, state.i1);
      var nc = sumRange(ch, "new_customers", state.i0, state.i1), imp = sumRange(ch, "impressions", state.i0, state.i1), cl = sumRange(ch, "sessions", state.i0, state.i1);
      return { ch: ch, spend: sp, rev: rev, roas: sp ? rev / sp : 0, cac: nc ? sp / nc : 0, nc: nc, ltv: D.ltv_180[ch], ctr: imp ? cl / imp : 0, on: !!state.on[ch] };
    });
    var cats = rows.map(function (r) { return r.ch; });
    chart("c-paid").setOption({
      textStyle: b.textStyle,
      tooltip: Object.assign({}, b.tooltip, { trigger: "axis", axisPointer: { type: "shadow", shadowStyle: { color: glow(css("--accent"), 0.06) } },
        formatter: function (p) { var r = rows[p[0].dataIndex]; return '<b>' + r.ch + '</b><br>' + p.map(function (s) { return s.marker + s.seriesName + ': <b>' + money(s.value, false) + '</b>'; }).join("<br>") + '<br>Return: <b>' + r.roas.toFixed(2) + 'x</b>'; } }),
      legend: { top: 0, right: 0, icon: "roundRect", itemWidth: 10, itemHeight: 10, textStyle: { color: css("--muted"), fontSize: 11 } },
      grid: Object.assign({}, b.grid, { top: 30 }),
      xAxis: axis({ type: "category", data: cats, axisLabel: { color: css("--text"), fontSize: 12 } }),
      yAxis: axis({ type: "value", axisLabel: Object.assign({}, b.axis.axisLabel, { formatter: axisMoney }) }),
      series: [
        { name: "Ad spend", type: "bar", barGap: "12%", barWidth: 34, data: rows.map(function (r) { return { value: r.spend, itemStyle: { opacity: r.on ? 1 : 0.35 } }; }),
          itemStyle: { color: css("--s2"), borderRadius: [4, 4, 0, 0] }, label: { show: true, position: "top", color: css("--muted"), fontSize: 11, formatter: function (p) { return money(p.value); } } },
        { name: "Revenue from it", type: "bar", barWidth: 34, data: rows.map(function (r) { return { value: r.rev, itemStyle: { opacity: r.on ? 1 : 0.35 } }; }),
          itemStyle: { color: css("--s1"), borderRadius: [4, 4, 0, 0], shadowBlur: 14, shadowColor: glow(css("--s1"), 0.4) }, label: { show: true, position: "top", color: css("--text"), fontSize: 11, formatter: function (p) { return money(p.value) + "  ·  " + rows[p.dataIndex].roas.toFixed(1) + "x"; } } },
      ],
    }, true);
    $("paid-table").innerHTML = '<table><thead><tr><th>Channel</th><th>Click rate</th><th>New customers</th><th>Cost per new customer</th><th>180-day value</th></tr></thead><tbody>' +
      rows.map(function (r) {
        var ratio = r.cac ? r.ltv / r.cac : 0;
        return '<tr' + (r.on ? '' : ' style="opacity:.5"') + '><td><span class="dot" style="--c:' + color(r.ch) + '"></span>' + r.ch + '</td><td>' + pct(r.ctr, 2) + '</td><td>' + num(r.nc) +
          '</td><td>' + money(r.cac) + '</td><td>' + money(r.ltv) + ' <span class="delta ' + (ratio >= 3 ? "up" : ratio >= 1.5 ? "flat" : "down") + '" title="180-day value divided by cost per new customer">' + ratio.toFixed(1) + 'x</span></td></tr>';
      }).join("") + '</tbody></table>';
  }

  // ---------- cohorts ----------
  function cohort() {
    var b = base(), rows = D.cohorts, ages = [], cells = [];
    for (var k = 1; k <= 12; k++) ages.push("M" + k);
    rows.forEach(function (r, y) {
      for (var k = 1; k <= 12; k++) { var v = r.active[k]; if (v != null) cells.push([k - 1, y, +(v * 100).toFixed(1)]); }
    });
    var max = Math.max.apply(null, cells.map(function (c) { return c[2]; }));
    chart("c-cohort").setOption({
      textStyle: b.textStyle,
      tooltip: Object.assign({}, b.tooltip, { formatter: function (p) {
        var r = rows[p.value[1]]; return '<b>' + monthLabel(r.month) + ' cohort</b> · ' + num(r.customers) + ' new customers<br>' + (p.value[0] + 1) + ' month' + (p.value[0] ? 's' : '') + ' later: <b>' + p.value[2].toFixed(1) + '%</b> ordered again';
      } }),
      grid: { left: 8, right: 8, top: 8, bottom: 40, containLabel: true },
      xAxis: axis({ type: "category", data: ages, position: "top", splitArea: { show: false }, axisLine: { show: false } }),
      yAxis: axis({ type: "category", data: rows.map(function (r) { return monthLabel(r.month); }), inverse: true, axisLine: { show: false },
        axisLabel: Object.assign({}, b.axis.axisLabel, { formatter: function (v, i) { return v + "  " + num(rows[i].customers); } }) }),
      visualMap: { min: 0, max: Math.ceil(max), calculable: false, orient: "horizontal", left: "center", bottom: 0, itemHeight: 140, itemWidth: 10,
        text: ["more come back", "fewer"], textStyle: { color: css("--muted"), fontSize: 11 },
        inRange: { color: [css("--heat-0"), css("--heat-1"), css("--heat-2"), css("--heat-3"), css("--heat-4")] } },
      series: [{ type: "heatmap", data: cells, itemStyle: { borderColor: css("--card"), borderWidth: 2, borderRadius: 3 },
        label: { show: window.innerWidth > 900, fontSize: 9, color: css("--text"), formatter: function (p) { return p.value[2].toFixed(1); } },
        emphasis: { itemStyle: { borderColor: css("--text"), borderWidth: 1 } } }],
    }, true);
  }

  // ---------- weekday x hour ----------
  function heat() {
    var b = base(), grid = [], cells = [];
    for (var d = 0; d < 7; d++) { grid.push(new Array(24).fill(0)); }
    chosen().forEach(function (ch) { D.heat[ch].forEach(function (row, d) { row.forEach(function (v, h) { grid[d][h] += v; }); }); });
    grid.forEach(function (row, d) { row.forEach(function (v, h) { cells.push([h, d, v]); }); });
    var max = Math.max.apply(null, cells.map(function (c) { return c[2]; }).concat([1]));
    var best = cells.reduce(function (a, c) { return c[2] > a[2] ? c : a; }, [0, 0, -1]);
    chart("c-heat").setOption({
      textStyle: b.textStyle,
      tooltip: Object.assign({}, b.tooltip, { formatter: function (p) { var h = p.value[0]; return '<b>' + WEEK[p.value[1]] + ' ' + hour(h) + '–' + hour(h + 1) + '</b><br>' + num(p.value[2]) + ' orders'; } }),
      grid: { left: 8, right: 8, top: 8, bottom: 40, containLabel: true },
      xAxis: axis({ type: "category", data: Array.from({ length: 24 }, function (_, h) { return h; }), axisLine: { show: false },
        axisLabel: Object.assign({}, b.axis.axisLabel, { interval: 2, formatter: function (h) { return hour(+h); } }) }),
      yAxis: axis({ type: "category", data: WEEK, inverse: true, axisLine: { show: false } }),
      visualMap: { min: 0, max: max, show: true, orient: "horizontal", left: "center", bottom: 0, itemHeight: 140, itemWidth: 10, calculable: false,
        text: ["busy", "quiet"], textStyle: { color: css("--muted"), fontSize: 11 },
        inRange: { color: [css("--heat-0"), glow(css("--s5"), 0.55), css("--s5"), css("--heat-hot")] } },
      series: [{ type: "heatmap", data: cells, itemStyle: { borderColor: css("--card"), borderWidth: 2, borderRadius: 3 },
        markPoint: { symbol: "pin", symbolSize: 0, label: { show: false }, data: [] } }],
    }, true);
    $("c-heat").setAttribute("aria-label", "Busiest hour: " + WEEK[best[1]] + " " + hour(best[0]));
  }
  function hour(h) { h = h % 24; return h === 0 ? "12a" : h < 12 ? h + "a" : h === 12 ? "12p" : (h - 12) + "p"; }

  // ---------- products ----------
  function products() {
    var ms = monthSpan(), rev = gridSum(D.products, ms[0], ms[1]), units = gridSum(D.product_units, ms[0], ms[1]);
    var rows = Object.keys(rev).map(function (k) { return { p: k, v: rev[k], u: units[k] }; }).sort(function (a, z) { return z.v - a.v; }).slice(0, 8);
    var top = rows.length ? rows[0].v : 1;
    $("products").innerHTML = '<table><thead><tr><th>Product</th><th>Units</th><th>Revenue</th></tr></thead><tbody>' + rows.map(function (r, i) {
      return '<tr class="click-row" data-p="' + r.p + '" tabindex="0"><td>' + (i + 1) + '. ' + r.p + ' <span class="cat">' + D.product_category[r.p] + '</span><span class="pbar" style="width:' + (r.v / top * 100).toFixed(1) + '%"></span></td><td>' + num(r.u) + '</td><td>' + money(r.v) + '</td></tr>';
    }).join("") + '</tbody></table>';
  }

  // ---------- categories ----------
  function categories() {
    var b = base(), ms = monthSpan(), cats = Object.keys(D.categories).sort();
    var months = D.months.slice(ms[0], ms[1] + 1);
    var pal = ["--s1", "--s3", "--s4", "--s5", "--s2"];
    var ser = cats.map(function (cat, i) {
      var data = months.map(function (_, j) { var s = 0; chosen().forEach(function (c) { s += D.categories[cat][c][ms[0] + j]; }); return s; });
      var col = css(pal[i % pal.length]);
      return { name: cat, type: "bar", stack: "c", data: data, barMaxWidth: 38, itemStyle: { color: col, borderColor: css("--card"), borderWidth: 1.5, borderRadius: i === cats.length - 1 ? [4, 4, 0, 0] : 0 }, emphasis: { focus: "series" } };
    });
    chart("c-cat").setOption({
      textStyle: b.textStyle,
      tooltip: Object.assign({}, b.tooltip, { trigger: "axis", axisPointer: { type: "shadow", shadowStyle: { color: glow(css("--accent"), 0.06) } },
        formatter: function (p) { var t = 0; p.forEach(function (s) { t += s.value; }); return '<b>' + monthLabel(months[p[0].dataIndex]) + '</b> · ' + money(t) + '<br>' + p.slice().reverse().map(function (s) { return s.marker + s.seriesName + ': <b>' + money(s.value) + '</b> ' + pct(s.value / t, 0); }).join("<br>"); } }),
      legend: { top: 0, right: 0, icon: "roundRect", itemWidth: 10, itemHeight: 10, textStyle: { color: css("--muted"), fontSize: 11 } },
      grid: Object.assign({}, b.grid, { top: 32 }),
      xAxis: axis({ type: "category", data: months.map(monthLabel), splitLine: { show: false } }),
      yAxis: axis({ type: "value", axisLabel: Object.assign({}, b.axis.axisLabel, { formatter: axisMoney }) }),
      series: ser,
    }, true);
  }

  // ---------- regions ----------
  function regions() {
    var b = base(), ms = monthSpan(), rev = gridSum(D.regions, ms[0], ms[1]);
    var rows = Object.keys(rev).map(function (k) { return { r: k, v: rev[k], c: D.region_country[k] }; }).sort(function (a, z) { return z.v - a.v; });
    var t = rows.reduce(function (s, r) { return s + r.v; }, 0), ca = rows.filter(function (r) { return r.c === "Canada"; }).reduce(function (s, r) { return s + r.v; }, 0);
    var cc = { Canada: css("--geo-ca"), USA: css("--geo-us") };
    var phone = window.innerWidth <= 640, title = "Canada " + pct(t ? ca / t : null, 0) + "  ·  USA " + pct(t ? 1 - ca / t : null, 0);
    var names = rows.map(function (r) { return r.r; });
    var bars = rows.map(function (r) {
      var c = cc[r.c], g = phone ? [1, 0, 0, 0] : [0, 0, 0, 1];
      return { value: r.v, itemStyle: { color: new echarts.graphic.LinearGradient(g[0], g[1], g[2], g[3], [{ offset: 0, color: c }, { offset: 1, color: glow(c, 0.35) }]), borderRadius: phone ? [0, 4, 4, 0] : [4, 4, 0, 0] } };
    });
    var valAxis = axis({ type: "value", axisLabel: Object.assign({}, b.axis.axisLabel, { formatter: axisMoney }) });
    // phones: one row per region, largest at the top, so names stay level and readable
    var catAxis = phone
      ? axis({ type: "category", inverse: true, data: names, axisTick: { show: false }, axisLabel: { color: css("--muted"), fontSize: 11, interval: 0, width: 92, overflow: "truncate" } })
      : axis({ type: "category", data: names, axisLabel: { color: css("--muted"), fontSize: 11, interval: 0, rotate: window.innerWidth < 1300 ? 40 : 0, hideOverlap: false, formatter: function (v) { return v === "British Columbia" && window.innerWidth >= 1300 ? "British Col." : v; } } });
    if (phone) { valAxis.splitNumber = 4; valAxis.axisLabel = { show: false }; } // each bar carries its own figure
    chart("c-region").setOption({
      textStyle: b.textStyle,
      title: { text: title, right: 0, top: phone ? 22 : 0, textStyle: { color: css("--muted"), fontSize: 12, fontWeight: 500 } },
      tooltip: Object.assign({}, b.tooltip, { trigger: "item", formatter: function (p) { var r = rows[p.dataIndex]; return '<b>' + r.r + '</b>, ' + r.c + '<br>' + money(r.v, false) + ' · ' + pct(r.v / t) + ' of revenue'; } }),
      grid: Object.assign({}, b.grid, phone ? { top: 50, bottom: 4, right: 52 } : { top: 30, bottom: 4 }),
      xAxis: phone ? valAxis : catAxis,
      yAxis: phone ? catAxis : valAxis,
      series: [{ type: "bar", barMaxWidth: phone ? 18 : 36, data: bars,
        label: { show: phone || window.innerWidth > 900, position: phone ? "right" : "top", color: css("--muted"), fontSize: 10, formatter: function (p) { return money(p.value); } } },
        { type: "bar", name: "Canada", data: [], itemStyle: { color: cc.Canada } }, { type: "bar", name: "USA", data: [], itemStyle: { color: cc.USA } }],
      legend: { top: 0, left: 0, icon: "roundRect", itemWidth: 10, itemHeight: 10, data: ["Canada", "USA"], textStyle: { color: css("--muted"), fontSize: 11 } },
    }, true);
  }

  // ---------- controls ----------
  function setRange(i0, i1) {
    state.i0 = Math.max(0, Math.min(i0, D.days.length - 1));
    state.i1 = Math.max(state.i0, Math.min(i1, D.days.length - 1));
    $("from").value = D.days[state.i0]; $("to").value = D.days[state.i1];
    $("range-label").textContent = dateLabel(D.days[state.i0]) + " – " + dateLabel(D.days[state.i1]);
  }
  function preset(p) {
    var last = D.days.length - 1;
    if (p === "all") setRange(0, last);
    else if (p === "ytd") setRange(D.days.indexOf(D.days[last].slice(0, 4) + "-01-01"), last);
    else setRange(last - (+p) + 1, last);
    document.querySelectorAll("#presets button").forEach(function (b) { b.classList.toggle("on", b.dataset.days === String(p)); });
  }
  function chips() {
    var host = $("channels");
    host.innerHTML = D.channels.map(function (ch, i) {
      return '<button class="chip" type="button" aria-pressed="true" data-ch="' + ch + '" style="--c:var(' + SLOTS[i] + ')"><i></i>' + ch + '</button>';
    }).join("") + '<button class="chip all" type="button" id="all-ch">All channels</button>';
    host.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      if (b.id === "all-ch") D.channels.forEach(function (c) { state.on[c] = true; });
      else {
        var ch = b.dataset.ch, n = chosen().length;
        if (n === D.channels.length) { D.channels.forEach(function (c) { state.on[c] = c === ch; }); }   // first click isolates
        else if (state.on[ch] && n === 1) { D.channels.forEach(function (c) { state.on[c] = true; }); }
        else state.on[ch] = !state.on[ch];
      }
      syncChips();
      draw();
    });
  }
  // ---------- CSV of what's on screen ----------
  // one row per day and channel for the chosen dates and channels, so it opens straight into Excel or Power BI
  var CSV_COLS = [["sessions", "sessions"], ["product_views", "views"], ["add_to_cart", "carts"], ["checkouts", "checkouts"],
    ["orders", "orders"], ["revenue", "revenue"], ["margin", "margin"], ["discount", "discount"],
    ["new_customers", "new_customers"], ["ad_spend", "spend"]];
  function csvText() {
    var rows = [["date", "channel"].concat(CSV_COLS.map(function (c) { return c[0]; })).join(",")];
    for (var i = state.i0; i <= state.i1; i++) {
      chosen().forEach(function (ch) {
        var d = D.daily[ch];
        rows.push([D.days[i], '"' + ch + '"'].concat(CSV_COLS.map(function (c) {
          var a = d[c[1]]; return a ? +a[i].toFixed(2) : "";
        })).join(","));
      });
    }
    return rows.join("\r\n") + "\r\n";
  }
  var toastTimer;
  function status(msg) {
    $("status").textContent = msg;
    var t = $("toast"); t.textContent = msg; t.hidden = false;
    requestAnimationFrame(function () { t.classList.add("show"); });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("show"); setTimeout(function () { t.hidden = true; }, 250); }, 3500);
  }
  function downloadCsv() {
    if (!chosen().length) { status("Pick at least one channel to download."); return; }
    var name = "northlake-sample_" + D.days[state.i0] + "_to_" + D.days[state.i1] + ".csv";
    var url = URL.createObjectURL(new Blob([csvText()], { type: "text/csv;charset=utf-8" }));
    var a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    status("Downloaded " + name + ": " + ((state.i1 - state.i0 + 1) * chosen().length).toLocaleString("en-US") + " rows (one per day and channel).");
  }

  function themeButton() {
    var b = $("theme"), dark = document.documentElement.dataset.theme === "dark";
    b.innerHTML = dark
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
    b.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
  }

  function draw() {
    kpis(); insights(); trend(); share(); funnel(); paid(); cohort(); heat(); products(); categories(); regions();
    var m = metrics(state.i0, state.i1);
    $("status").textContent = "Showing " + chosen().length + " channels, " + $("range-label").textContent + ": revenue " + money(m.revenue) + ", " + num(m.orders) + " orders.";
  }

  function init(data) {
    D = data;
    D.channels.forEach(function (c) { state.on[c] = true; });
    chips(); themeButton(); preset(90);
    $("from").min = $("to").min = D.days[0]; $("from").max = $("to").max = D.days[D.days.length - 1];
    $("presets").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) { preset(b.dataset.days === "all" || b.dataset.days === "ytd" ? b.dataset.days : +b.dataset.days); draw(); } });
    ["from", "to"].forEach(function (id) {
      $(id).addEventListener("change", function () {
        var a = D.days.indexOf($("from").value), z = D.days.indexOf($("to").value);
        if (a < 0 || z < 0) return;
        if (a > z) { if (id === "from") z = a; else a = z; }
        setRange(a, z);
        document.querySelectorAll("#presets button").forEach(function (b) { b.classList.remove("on"); });
        draw();
      });
    });
    $("trend-mode").addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return; state.mode = b.dataset.mode;
      this.querySelectorAll("button").forEach(function (x) { x.classList.toggle("on", x === b); }); trend();
    });
    $("cmp").addEventListener("change", function () { state.cmp = this.value; draw(); });
    $("csv").addEventListener("click", downloadCsv);
    $("theme").addEventListener("click", function () {
      var t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = t;
      try { localStorage.setItem("ra-theme", t); } catch (e) {}
      themeButton(); draw();
    });
    chart("c-share").on("click", function (p) { if (p.name) openChannel(p.name); });
    chart("c-paid").on("click", function (p) { openChannel(D.paid[p.dataIndex]); });
    chart("c-region").on("click", function (p) { if (p.seriesIndex === 0) openRegion(p.name); });
    chart("c-trend").getZr().on("click", function (e) {
      if (state.mode !== "total") return;
      var pt = chart("c-trend").convertFromPixel({ seriesIndex: 0 }, [e.offsetX, e.offsetY]);
      if (pt && pt[0] >= 0 && pt[0] <= state.i1 - state.i0) openDay(state.i0 + Math.round(pt[0]));
    });
    $("products").addEventListener("click", function (e) { var r = e.target.closest("tr[data-p]"); if (r) openProduct(r.dataset.p); });
    $("products").addEventListener("keydown", function (e) { var r = e.target.closest("tr[data-p]"); if (r && e.key === "Enter") openProduct(r.dataset.p); });
    $("scrim").addEventListener("click", closeDrawer); $("dr-close").addEventListener("click", closeDrawer);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeDrawer(); trapTab(e); });
    var t, wasPhone = window.innerWidth <= 640; window.addEventListener("resize", function () { clearTimeout(t); t = setTimeout(function () { var ph = window.innerWidth <= 640; if (ph !== wasPhone) { wasPhone = ph; regions(); } Object.keys(charts).forEach(function (k) { charts[k].resize(); }); }, 120); });
    draw();
  }

  fetch("data.json").then(function (r) { return r.json(); }).then(init).catch(function (e) {
    document.getElementById("main").insertAdjacentHTML("afterbegin", '<p class="card">Could not load data.json (' + e.message + ').</p>');
  });
})();
