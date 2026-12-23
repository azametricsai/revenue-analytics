/* Revenue Analytics dashboard. Reads data.json and draws everything in the browser. */
(function () {
  "use strict";

  var D, charts = {}, state = { i0: 0, i1: 0, on: {}, mode: "total" };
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
    return d.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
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
        backgroundColor: card, borderColor: line, borderWidth: 1, padding: [8, 12],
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
    if (!charts[id]) charts[id] = echarts.init($(id), null, { renderer: "canvas" });
    return charts[id];
  }
  function glow(c, a) { return "rgba(" + parseInt(c.slice(1, 3), 16) + "," + parseInt(c.slice(3, 5), 16) + "," + parseInt(c.slice(5, 7), 16) + "," + a + ")"; }

  // ---------- KPI tiles ----------
  function kpis() {
    var len = state.i1 - state.i0 + 1, p1 = state.i0 - 1, p0 = state.i0 - len;
    var cur = metrics(state.i0, state.i1), prev = p0 >= 0 ? metrics(p0, p1) : null;
    var paid = paidChosen();
    var tiles = [
      { key: "revenue", label: "Revenue", v: money(cur.revenue), sub: "Avg order " + money(cur.aov), spark: "revenue", c: "--s1" },
      { key: "orders", label: "Orders", v: num(cur.orders), sub: num(cur.orders / len) + " a day", spark: "orders", c: "--s3" },
      { key: "conv", label: "Conversion rate", v: pct(cur.conv, 2), sub: num(cur.sessions) + " sessions", spark: "conv", c: "--s6" },
      { key: "spend", label: "Ad spend", v: money(cur.spend), sub: paid.length ? paid.join(" + ") : "No paid channel selected", spark: "spend", c: "--s2", invert: true },
      { key: "roas", label: "Return on ad spend", v: cur.roas == null ? "–" : cur.roas.toFixed(2) + "x", sub: cur.roas == null ? "Select a paid channel" : money(cur.roas, false).replace(/\.\d+$/, "") + " back per $1", spark: "roas", c: "--s4" },
      { key: "newc", label: "New customers", v: num(cur.newc), sub: cur.spend && cur.newc ? "Ad cost " + money(cur.spend / Math.max(1, total("new_customers", state.i0, state.i1, paid))) + " each" : pct(cur.orders ? cur.newc / cur.orders : null, 0) + " of orders", spark: "new_customers", c: "--s5" },
    ];
    var host = $("kpis");
    if (!host.children.length) {
      host.innerHTML = tiles.map(function (t) {
        return '<div class="kpi" style="--k:var(' + t.c + ')"><div class="label">' + t.label + '</div><div class="value" id="kv-' + t.key +
          '"></div><div class="row"><span id="ks-' + t.key + '"></span><span class="delta" id="kd-' + t.key + '"></span></div><div class="spark" id="sp-' + t.key + '" aria-hidden="true"></div></div>';
      }).join("");
    }
    tiles.forEach(function (t) {
      $("kv-" + t.key).textContent = t.v;
      $("ks-" + t.key).textContent = t.sub;
      var d = $("kd-" + t.key), a = cur[t.key], b = prev && prev[t.key];
      if (a == null || b == null || !b) { d.textContent = ""; d.className = "delta"; }
      else {
        var ch = a / b - 1, good = t.invert ? ch < 0 : ch > 0;
        d.textContent = (ch >= 0 ? "▲ " : "▼ ") + Math.abs(ch * 100).toFixed(1) + "%";
        d.className = "delta " + (Math.abs(ch) < 0.005 ? "flat" : good ? "up" : "down");
        d.title = "Compared with the " + len + " days before";
      }
      sparkline("sp-" + t.key, t.spark, css(t.c));
    });
  }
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

  // ---------- revenue trend ----------
  function trend() {
    var i0 = state.i0, i1 = state.i1, b = base(), days = D.days.slice(i0, i1 + 1), len = days.length;
    var c = css("--s1"), opt;
    if (state.mode === "total") {
      var rev = series("revenue", i0, i1);
      var avg = rev.map(function (_, i) { var s = 0, n = 0; for (var j = Math.max(0, i - 6); j <= i; j++) { s += rev[j]; n++; } return s / n; });
      var peak = rev.indexOf(Math.max.apply(null, rev));
      opt = {
        tooltip: Object.assign({}, b.tooltip, { trigger: "axis", axisPointer: { type: "line", lineStyle: { color: css("--faint") } },
          formatter: function (p) {
            return '<b>' + dateLabel(days[p[0].dataIndex]) + '</b><br>' + p.map(function (s) {
              return s.marker + s.seriesName + ': <b>' + money(s.value, false) + '</b>';
            }).join("<br>");
          } }),
        grid: b.grid,
        xAxis: axis({ type: "category", data: days, boundaryGap: false, axisLabel: Object.assign({}, b.axis.axisLabel, { formatter: function (v) { return len <= 100 ? shortDay(v) : monthLabel(v.slice(0, 7)); }, hideOverlap: true }), splitLine: { show: false } }),
        yAxis: axis({ type: "value", axisLabel: Object.assign({}, b.axis.axisLabel, { formatter: function (v) { return money(v); } }) }),
        series: [
          { name: "Daily revenue", type: "line", data: rev, symbol: "none", lineStyle: { width: 1, color: glow(c, 0.55) },
            areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: glow(c, 0.45) }, { offset: 1, color: glow(c, 0.02) }]) },
            markPoint: { symbol: "circle", symbolSize: 9, itemStyle: { color: c, borderColor: css("--card"), borderWidth: 2 },
              label: { show: true, position: peak > len * 0.75 ? "left" : "top", distance: 8, color: css("--text"), fontSize: 11, formatter: function () { return "Peak " + money(rev[peak]) + " · " + shortDay(days[peak]); } },
              data: [{ coord: [peak, rev[peak]] }] } },
          { name: "7-day average", type: "line", data: avg, symbol: "none", smooth: 0.3, lineStyle: { width: 2.5, color: css("--text"), opacity: 0.85 } },
        ],
      };
      $("trend-hint").textContent = "Daily revenue with its 7-day average";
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
        yAxis: axis({ type: "value", axisLabel: Object.assign({}, b.axis.axisLabel, { formatter: function (v) { return money(v); } }) }),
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
        '%"></div><b>' + v[i].toLocaleString("en-US") + '</b></div><span class="rate">' + rate + '</span></div>';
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
      yAxis: axis({ type: "value", axisLabel: Object.assign({}, b.axis.axisLabel, { formatter: function (v) { return money(v); } }) }),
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
      return '<tr><td>' + (i + 1) + '. ' + r.p + ' <span class="cat">' + D.product_category[r.p] + '</span><span class="pbar" style="width:' + (r.v / top * 100).toFixed(1) + '%"></span></td><td>' + num(r.u) + '</td><td>' + money(r.v) + '</td></tr>';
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
      yAxis: axis({ type: "value", axisLabel: Object.assign({}, b.axis.axisLabel, { formatter: function (v) { return money(v); } }) }),
      series: ser,
    }, true);
  }

  // ---------- regions ----------
  function regions() {
    var b = base(), ms = monthSpan(), rev = gridSum(D.regions, ms[0], ms[1]);
    var rows = Object.keys(rev).map(function (k) { return { r: k, v: rev[k], c: D.region_country[k] }; }).sort(function (a, z) { return z.v - a.v; });
    var t = rows.reduce(function (s, r) { return s + r.v; }, 0), ca = rows.filter(function (r) { return r.c === "Canada"; }).reduce(function (s, r) { return s + r.v; }, 0);
    var cc = { Canada: css("--s5"), USA: css("--s1") };
    chart("c-region").setOption({
      textStyle: b.textStyle,
      title: { text: "Canada " + pct(t ? ca / t : null, 0) + "  ·  USA " + pct(t ? 1 - ca / t : null, 0), right: 0, top: 0, textStyle: { color: css("--muted"), fontSize: 12, fontWeight: 500 } },
      tooltip: Object.assign({}, b.tooltip, { trigger: "item", formatter: function (p) { var r = rows[p.dataIndex]; return '<b>' + r.r + '</b>, ' + r.c + '<br>' + money(r.v, false) + ' · ' + pct(r.v / t) + ' of revenue'; } }),
      grid: Object.assign({}, b.grid, { top: 30, bottom: 4 }),
      xAxis: axis({ type: "category", data: rows.map(function (r) { return r.r; }), axisLabel: { color: css("--muted"), fontSize: 11, interval: 0, rotate: window.innerWidth < 1300 ? 40 : 0, hideOverlap: false, formatter: function (v) { return v === "British Columbia" && window.innerWidth >= 1300 ? "British Col." : v; } } }),
      yAxis: axis({ type: "value", axisLabel: Object.assign({}, b.axis.axisLabel, { formatter: function (v) { return money(v); } }) }),
      series: [{ type: "bar", barMaxWidth: 36, data: rows.map(function (r) { var c = cc[r.c]; return { value: r.v, itemStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: c }, { offset: 1, color: glow(c, 0.35) }]), borderRadius: [4, 4, 0, 0] } }; }),
        label: { show: window.innerWidth > 900, position: "top", color: css("--muted"), fontSize: 10, formatter: function (p) { return money(p.value); } } },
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
      host.querySelectorAll(".chip[data-ch]").forEach(function (c) { c.setAttribute("aria-pressed", String(!!state.on[c.dataset.ch])); });
      draw();
    });
  }
  function themeButton() {
    var b = $("theme"), dark = document.documentElement.dataset.theme === "dark";
    b.innerHTML = dark
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
    b.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
  }

  function draw() {
    kpis(); trend(); share(); funnel(); paid(); cohort(); heat(); products(); categories(); regions();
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
    $("theme").addEventListener("click", function () {
      var t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = t;
      try { localStorage.setItem("ra-theme", t); } catch (e) {}
      themeButton(); draw();
    });
    var t; window.addEventListener("resize", function () { clearTimeout(t); t = setTimeout(function () { Object.keys(charts).forEach(function (k) { charts[k].resize(); }); }, 120); });
    draw();
  }

  fetch("data.json").then(function (r) { return r.json(); }).then(init).catch(function (e) {
    document.getElementById("main").insertAdjacentHTML("afterbegin", '<p class="card">Could not load data.json (' + e.message + ').</p>');
  });
})();
