/* ============================================================
   에고너츠 — 웹 발제문 흐름 (「회피와 화해」 회차 폴더)
   표지 → 목차 → (질문 → 곁에 두는 참고)… → 이름 → 봉인된 편지 → 카드 덱
   - 회차 설정: 이 폴더의 round.json. 경로는 페이지 주소 기준(어느 주소에 올려도 동작).
   - 질문에 답을 써야 다음(참고 자료)으로 진행
   - 답과 필체 측정값은 이 기기(localStorage)에만 저장. 서버로 보내지 않는다.
   - 4세대: 회차 오브젝트(여섯 획) · 나만의 필체 · Cormorant 숫자 · 핵심 낱말 밑줄 · 봉인된 편지
   ============================================================ */
(function () {
  "use strict";

  var BASE = location.pathname.replace(/[^/]*$/, "");
  var STORE_KEY = "egonuts-stack-on-avoidance";

  // 관리자 모드: 주소에 ?admin=1 을 붙여 한 번 열면 이 기기에서 켜지고, ?admin=0 이면 꺼진다.
  // 공개된 발제문 내용만 다루는 숨김 스위치일 뿐, 보안 장치는 아니다.
  var ADMIN_KEY = "egonuts-stack-on-avoidance-admin";
  var adminParam = new URLSearchParams(location.search).get("admin");
  try {
    if (adminParam === "1") localStorage.setItem(ADMIN_KEY, "1");
    else if (adminParam === "0") localStorage.removeItem(ADMIN_KEY);
  } catch (e) {}
  function isAdmin() {
    try { return localStorage.getItem(ADMIN_KEY) === "1"; } catch (e) { return adminParam === "1"; }
  }

  var MAST = "EGONUTS";
  var app = document.getElementById("app");
  var root = document.documentElement;
  var R, PAL, QUESTIONS, STEPS, LAST, NQ, FIRST_Q;
  var idx = 0;
  var textCache = {};
  var seen = {}; // 한 번 본 화면은 다시 와도 애니메이션 없이
  var REDUCED = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var TOUCH = window.matchMedia && window.matchMedia("(hover: none) and (pointer: coarse)").matches;

  // --- 진행도 → 바탕색: 안개 낀 밤 → 새벽 살구 → 크림 종이 (지침 §3-4) ---
  // 흰 글자도 검은 글자도 대비가 모자란 중간 밝기는 화면이 걸리지 않는 0.66~0.72 사이로 몰았다.
  var SKY = [[0, "#0f1419"], [0.20, "#161d24"], [0.42, "#1e2730"], [0.66, "#2f3c48"], [0.72, "#e3a587"], [0.86, "#f1ddce"], [1, "#f6f0e6"]];
  function hexRgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }
  function skyAt(p) {
    for (var i = 1; i < SKY.length; i++) {
      if (p <= SKY[i][0]) {
        var a = SKY[i - 1], b = SKY[i], t = (p - a[0]) / (b[0] - a[0]), ca = hexRgb(a[1]), cb = hexRgb(b[1]);
        return ca.map(function (v, k) { return Math.round(v + (cb[k] - v) * t); });
      }
    }
    return hexRgb(SKY[SKY.length - 1][1]);
  }
  function setProgress(p) {
    p = Math.max(0, Math.min(1, p));
    root.style.setProperty("--p", String(p));
    paintSky(skyAt(p));
  }
  // 바탕 한 색을 칠하고, 그 밝기로 글자색 모드(dark · mid)와 브라우저 상단 색을 맞춘다
  function paintSky(c) {
    var lum = (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
    root.style.setProperty("--sky", "rgb(" + c.join(",") + ")");
    document.body.classList.toggle("dark", lum < 0.55);
    document.body.classList.toggle("mid", lum >= 0.55 && lum < 0.84);
    var mt = document.querySelector('meta[name="theme-color"]');
    if (mt) mt.setAttribute("content", "rgb(" + c.join(",") + ")");
  }
  function qProgress(qi) { return 0.1 + 0.9 * (NQ > 1 ? qi / (NQ - 1) : 0) * 0.92; }
  function delay(el, s) { el.style.animationDelay = s + "s"; return el; }
  function numText(i) { return (i < 9 ? "0" : "") + (i + 1); }

  var state = { name: "", to: "", answers: {}, metrics: {}, opened: false };
  var fieldName = function (q, qi, fi) { return EgoCards.fieldName(q, qi, fi); };

  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
      if (s) {
        state.answers = s.answers || {}; state.name = s.name || ""; state.to = s.to || "";
        state.metrics = s.metrics || {}; state.opened = !!s.opened;
      }
    } catch (e) {}
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {}
  }
  function clearDraft() {
    state = { name: "", to: "", answers: {}, metrics: {}, opened: false };
    try { localStorage.removeItem(STORE_KEY); } catch (e) {}
  }
  function hasDraft() {
    return Object.keys(state.answers).some(function (k) { return (state.answers[k] || "").trim(); });
  }

  // --- 나만의 필체: 질문마다 길이 · 머문 시간 · 고친 횟수 (지침 §13-1) ---
  function mkey(qi) { return "q" + (qi + 1); }
  function metricOf(qi) {
    var k = mkey(qi);
    return (state.metrics[k] = state.metrics[k] || { len: 0, ms: 0, edits: 0 });
  }
  function answerText(qi) {
    var q = QUESTIONS[qi];
    return (q.fields || [{}]).map(function (f, fi) { return state.answers[fieldName(q, qi, fi)] || ""; }).join("\n");
  }
  var focusQ = null, focusAt = 0;
  function startFocus(qi) { stopFocus(); focusQ = qi; focusAt = Date.now(); }
  function stopFocus(keep) {
    if (focusQ != null && focusAt) { metricOf(focusQ).ms += Date.now() - focusAt; save(); }
    focusAt = 0;
    if (!keep) focusQ = null;
  }
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) stopFocus(true);
    else if (focusQ != null && document.activeElement && document.activeElement.tagName === "TEXTAREA") focusAt = Date.now();
  });
  function mineList(upto) {
    var list = [];
    for (var i = 0; i < Math.min(upto, R.object.strokes.length); i++) list.push(PPDraw.mine(R, i, answerText(i), state.metrics[mkey(i)]));
    return list;
  }
  function baseList() { return R.object.strokes.map(function (d, i) { return PPDraw.base(R, i); }); }

  // --- DOM 헬퍼 ---
  function n(tag, props, kids) {
    var e = document.createElement(tag);
    if (props) for (var k in props) {
      if (k === "class") e.className = props[k];
      else if (k === "text") e.textContent = props[k];
      else if (k === "html") e.innerHTML = props[k];
      else if (k === "onclick") e.addEventListener("click", props[k]);
      else if (props[k] === true) e.setAttribute(k, "");
      else if (props[k] !== false && props[k] != null) e.setAttribute(k, props[k]);
    }
    (kids || []).forEach(function (c) { if (c) e.appendChild(c); });
    return e;
  }
  function autoGrow(ta) { ta.style.height = "auto"; ta.style.height = ta.scrollHeight + "px"; }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmt(s) { return escapeHtml(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>"); }
  function plain(s) { return String(s || "").replace(/\*\*(.+?)\*\*/g, "$1"); }
  function lines(s) { return escapeHtml(s).replace(/\n/g, "<br/>"); }
  function url(p) { return /^(https?:)?\//.test(p) ? p : BASE + p; }
  function lat(text, cls) { return n("span", { class: "lat" + (cls ? " " + cls : ""), text: text }); }
  // 머리표: EGONUTS · 날짜(Cormorant)
  function mast(cls) {
    return n("p", { class: cls }, [
      n("span", { class: "mast-long", text: MAST }),
      n("span", { class: "mast-short", text: MAST }),
      R.date ? n("span", { text: " · " }) : null,
      R.date ? lat(R.date) : null
    ]);
  }

  function paint(render) {
    if (pageCleanup) { pageCleanup(); pageCleanup = null; }
    stopFocus();
    document.body.classList.remove("typing");
    app.innerHTML = ""; app.className = "app";
    var t = STEPS[idx] && STEPS[idx].t;
    document.body.classList.toggle("is-cover", t === "cover");
    document.body.classList.toggle("is-photo", t === "photo");
    document.body.classList.toggle("is-done", t === "done" && render === renderCurrent);
    window.scrollTo(0, 0);
    render();
  }
  var navToken = 0;
  function transition(render) {
    var my = ++navToken; // 연달아 눌러도 마지막 이동만 그린다
    if (REDUCED) { paint(render); return; }
    app.classList.add("fade-out");
    setTimeout(function () { if (my === navToken) paint(render); }, 170);
  }

  // --- 방문 기록: 휴대폰 뒤로가기 = 이전 단계, 새로고침하면 보던 단계에서 ---
  var pageCleanup = null;
  function remember(step, replace) {
    try {
      var st = history.state, cur = st && st.egoStep;
      if (replace) history.replaceState({ egoStep: step, prev: null }, "");
      else if (cur === step) return;
      else history.pushState({ egoStep: step, prev: cur == null ? null : cur }, "");
    } catch (e) {}
  }
  function go(i) {
    idx = Math.max(0, Math.min(LAST, i));
    remember(idx);
    transition(renderCurrent);
  }
  function backTo(i) {
    var st = history.state;
    if (st && st.prev === i && st.egoStep === idx) { history.back(); return; }
    go(i);
  }
  window.addEventListener("popstate", function (e) {
    if (!STEPS) return;
    var s = e.state && e.state.egoStep;
    if (s === "full") { transition(renderFullExport); return; }
    idx = typeof s === "number" ? Math.max(0, Math.min(LAST, s)) : 0;
    transition(renderCurrent);
  });

  // 입력 중(휴대폰 키보드가 올라온 동안)에는 하단 고정 버튼을 제자리로
  function isField(el) { return !!el && /^(TEXTAREA|INPUT)$/.test(el.tagName); }
  document.addEventListener("focusin", function (e) { if (isField(e.target)) document.body.classList.add("typing"); });
  document.addEventListener("focusout", function () {
    setTimeout(function () { if (!isField(document.activeElement)) document.body.classList.remove("typing"); }, 0);
  });
  function renderCurrent() {
    var s = STEPS[idx];
    if (s.t === "cover") return renderCover();
    if (s.t === "intro") return renderIntro();
    if (s.t === "q") return renderQuestion(s.i);
    if (s.t === "m") return renderMaterial(s.i);
    if (s.t === "photo") return renderPhoto();
    if (s.t === "name") return renderName();
    return renderDone();
  }

  function progress(labelKids, pct) {
    var span = n("span"); span.style.width = pct + "%";
    return n("div", { class: "progress" }, [
      n("div", { class: "count" }, labelKids),
      n("div", { class: "bar" }, [span]),
      logo()
    ]);
  }
  function logo() { return n("span", { class: "top-logo", role: "img", "aria-label": "에고너츠" }); }
  function kakaoNotice() {
    if (!EgoExport.isKakao()) return null;
    return n("div", { class: "notice-bar fade-up" }, [
      n("span", { text: "카카오톡 안에서 열었어요. 여기서는 카드 저장이 안 될 수 있어요. 기본 브라우저에서 열고 시작해 주세요." }),
      n("button", { text: "기본 브라우저로 열기 →", onclick: EgoExport.openExternal })
    ]);
  }

  // --- 표지: 머리 → 오브젝트가 한 획씩 → 제목 → 선 → 핵심 질문 한 줄씩 (지침 §5-1 · §6①) ---
  function renderCover() {
    setProgress(0);
    app.className = "app full";
    var intro = R.intro || {};
    var coreLines = intro.coreQuestionLines || [];
    var titleHtml = escapeHtml(R.title).replace(/(\S+)$/, "<em>$1</em>");

    var core = n("p", { class: "cover-core" });
    var t0 = 1.45, gap = 0.55;
    coreLines.forEach(function (l, i) { core.appendChild(delay(n("span", { class: "line rise", text: l }), t0 + i * gap)); });
    var footDelay = t0 + coreLines.length * gap + 0.3;

    var obj = PPDraw.svg({ list: baseList(), cls: "cover-obj", draw: true, t0: 0.2, step: 0.35, dur: 0.6 });

    var cover = n("section", { class: "cover", role: "button", tabindex: "0", "aria-label": "발제문 시작하기" }, [
      n("div", { class: "cover-inner" }, [
        delay(n("div", { class: "cover-mast rise" }, [
          mast("eyebrow"),
          n("span", { class: "cover-word lat", text: "EgoNuts" })
        ]), 0.1),
        n("div", { class: "cover-obj-wrap" }, [obj]),
        delay(n("h1", { class: "cover-title rise", html: titleHtml }), 0.35),
        delay(n("hr", { class: "cover-rule draw" }), 0.95),
        coreLines.length ? delay(n("p", { class: "eyebrow cover-core-label rise", text: intro.coreLabel || "핵심 질문" }), 1.15) : null,
        coreLines.length ? core : null,
        R.source ? delay(n("p", { class: "cover-src rise", text: "참고 · " + R.source }), footDelay - 0.15) : null
      ]),
      delay(n("div", { class: "cover-foot rise" }, [
        n("span", { text: TOUCH ? "밀어 올리거나 눌러서 시작" : "스크롤하거나 눌러서 시작" }),
        n("span", { class: "cover-chev", "aria-hidden": "true" })
      ]), footDelay)
    ]);
    app.appendChild(cover);
    if (REDUCED || seen.cover) app.classList.add("instant");
    seen.cover = true;

    var started = false, touchY = null;
    function start() {
      if (started) return; started = true; cleanup();
      function enter() { if (STEPS[idx].t !== "cover") return; idx = 1; remember(1); paint(renderCurrent); }
      if (REDUCED) { enter(); return; }
      cover.classList.add("exit");
      setTimeout(enter, 650);
    }
    function onWheel(e) { if (e.deltaY > 8) start(); }
    function onKey(e) { if (["Enter", " ", "ArrowDown", "PageDown"].indexOf(e.key) >= 0) { e.preventDefault(); start(); } }
    function onTs(e) { touchY = e.touches[0].clientY; }
    function onTm(e) { if (touchY != null && touchY - e.touches[0].clientY > 30) start(); }
    function cleanup() {
      window.removeEventListener("wheel", onWheel); window.removeEventListener("keydown", onKey);
      window.removeEventListener("touchstart", onTs); window.removeEventListener("touchmove", onTm);
    }
    pageCleanup = cleanup;
    cover.addEventListener("click", start);
    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("keydown", onKey);
    window.addEventListener("touchstart", onTs, { passive: true });
    window.addEventListener("touchmove", onTm, { passive: true });
  }

  // --- 목차 ---
  function renderIntro() {
    setProgress(0.04);
    var instant = REDUCED || seen.intro;
    seen.intro = true;
    if (instant) app.classList.add("instant");
    var notice = kakaoNotice();
    if (notice) app.appendChild(notice);
    app.appendChild(delay(n("div", { class: "top-row rise" }, [mast("kicker"), logo()]), 0));
    app.appendChild(delay(n("p", { class: "lead rise", text: R.title }), 0.08));
    app.appendChild(delay(n("hr", { class: "toc-rule draw" }), 0.2));

    var intro = R.intro || {};
    if (intro.coreQuestionLines) {
      app.appendChild(delay(n("div", { class: "intro-core rise" }, [
        n("p", { class: "core-label", text: intro.coreLabel || "핵심 질문" }),
        n("p", { class: "core-q", html: intro.coreQuestionLines.map(escapeHtml).join("<br/>") })
      ]), 0.24));
    }
    if (intro.sub) app.appendChild(delay(n("p", { class: "sub intro-sub rise", html: lines(intro.sub) }), 0.28));

    var toc = n("ol", { class: "toc" });
    QUESTIONS.forEach(function (q, i) {
      var label = (q.short || plain(q.text) || "").trim();
      toc.appendChild(delay(n("li", { class: "rise" }, [
        n("span", { class: "num lat", text: numText(i) }),
        n("span", { class: "t", text: label || "질문 " + (i + 1) })
      ]), 0.34 + i * 0.07));
    });
    app.appendChild(toc);
    var after = 0.34 + QUESTIONS.length * 0.07 + 0.1;
    if (R.source) app.appendChild(delay(n("p", { class: "cover-source fade-in", text: "참고 · " + R.source }), after));

    var draft = hasDraft();
    var left = draft
      ? n("button", { class: "btn-text", text: "처음부터 새로 쓰기", onclick: function () {
          if (confirm("이 기기에 저장된 답을 지우고 새로 쓸까요?")) { clearDraft(); seen = {}; go(1); }
        } })
      : n("button", { class: "btn-back", text: "← 표지", onclick: function () { backTo(0); } });
    var start = n("button", { class: "btn-start", onclick: function () { go(FIRST_Q); } }, [
      n("span", { class: "arrow", text: "→" }),
      n("span", { text: draft ? "이어서 쓰기" : "시작하기" })
    ]);
    app.appendChild(delay(n("div", { class: "nav fade-in" }, [left, start]), after));
    if (isAdmin()) {
      app.appendChild(delay(n("div", { class: "admin-row fade-in" }, [
        n("button", { class: "btn-text", text: "관리자 · 발제문 전체 카드 추출", onclick: function () { remember("full"); transition(renderFullExport); } })
      ]), after));
    }
  }

  // --- 질문 ---
  function renderQuestion(qi) {
    var q = QUESTIONS[qi];
    var pct = Math.round((idx / LAST) * 100);
    var text = (q.text || "").trim();
    var key = "q" + qi;
    var instant = REDUCED || seen[key];
    seen[key] = true;
    if (instant) app.classList.add("instant");
    setProgress(qProgress(qi));

    var nudge = n("p", { class: "nudge", text: "먼저 당신의 생각을 한 줄이라도 적어 주세요." });
    nudge.style.display = "none";

    // 큰 번호(Cormorant) + 소제목, 오른쪽에 내 그림 (지난 획 = 나의 필체, 이번 획 = 점선)
    var num = n("span", { class: "sec-num lat", text: numText(qi) });
    var sec = n("h2", { class: "sec" }, [
      num,
      q.short ? delay(n("span", { class: "sec-label fade-in", text: q.short }), 0.7) : null
    ]);
    var mini = PPDraw.svg({ list: mineList(qi), placeholder: { d: R.object.strokes[qi], last: qi === NQ - 1 }, cls: "mini-obj" });
    var head = n("div", { class: "q-head" }, [sec, delay(n("div", { class: "mini-wrap fade-in" }, [mini]), 0.5)]);
    var rule = delay(n("hr", { class: "sec-rule draw" }), 0.8);

    // 배경 · 격언 · 장면 목록 (있을 때만)
    var pre = [];
    if (q.lead) pre.push(delay(n("p", { class: "q-lead fade-in", text: q.lead }), 0.85));
    if (q.quote) pre.push(delay(n("blockquote", { class: "q-quote fade-in" }, [
      n("p", { text: "“" + q.quote.text + "”" }),
      q.quote.by ? n("cite", { text: "— " + q.quote.by }) : null
    ]), 0.85));
    if (q.scenes && q.scenes.length) pre.push(delay(n("ul", { class: "scenes fade-in" }, q.scenes.map(function (s) {
      var m = /^(\S+)\s*·\s*(.+)$/.exec(s);
      return n("li", {}, m ? [n("span", { class: "scene-k", text: m[1] }), n("span", { text: m[2] })] : [n("span", { text: s })]);
    })), 0.85));
    var preDelay = pre.length ? 0.35 : 0;

    // 질문 문장은 낱말 단위로 드러나고, 끝나면 핵심 낱말에 형광 밑줄
    var qText = n("p", { class: "question" + (text ? "" : " empty") });
    var w0 = 0.9 + preDelay, afterWords = w0;
    if (text) {
      var words = text.split(/\s+/);
      var step = Math.min(0.05, 1.4 / words.length);
      // 강조 **…**가 띄어쓰기를 넘어도(예: **어두운 얼굴**) 낱말마다 이어서 칠한다
      var inKw = false;
      function wordHtml(w) {
        return w.split("**").map(function (part, pi) {
          if (pi > 0) inKw = !inKw;
          if (!part) return "";
          return inKw ? '<span class="kw">' + escapeHtml(part) + "</span>" : escapeHtml(part);
        }).join("");
      }
      words.forEach(function (w, i) {
        qText.appendChild(delay(n("span", { class: "w", html: wordHtml(w) }), w0 + i * step));
        if (i < words.length - 1) qText.appendChild(document.createTextNode(" "));
      });
      afterWords = w0 + words.length * step + 0.25;
      qText.style.setProperty("--kd", (afterWords + 0.1).toFixed(2) + "s");
    } else {
      qText.textContent = "질문 " + (qi + 1);
    }

    // 입력 자리는 움직이지 않는다 — 1초 안에 조용히 나타날 뿐
    var inputAt = Math.min(afterWords, 1.0 + preDelay);
    var block = delay(n("div", { class: "qblock fade-in" }), inputAt);
    if (q.hint) block.appendChild(n("p", { class: "hint", text: q.hint }));

    var fields = q.fields || [{}];
    var m = metricOf(qi);
    function chars() {
      return fields.reduce(function (sum, f, fi) { return sum + (state.answers[fieldName(q, qi, fi)] || "").replace(/\s/g, "").length; }, 0);
    }
    var saveNote = n("span", { text: chars() ? "이 기기에 저장돼 있어요" : "쓰는 대로 이 기기에 자동 저장돼요" });
    var saveTimer;
    fields.forEach(function (f, fi) {
      var key = fieldName(q, qi, fi);
      if (f.label) block.appendChild(n("label", { class: "field-label", text: f.label }));
      var ta = n("textarea", { rows: "2", placeholder: f.placeholder || "" });
      ta.value = state.answers[key] || "";
      var prevLen = ta.value.length, lastDel = 0;
      ta.addEventListener("focus", function () { startFocus(qi); });
      ta.addEventListener("blur", function () { stopFocus(); });
      ta.addEventListener("input", function () {
        var now = Date.now();
        if (ta.value.length < prevLen) { if (now - lastDel > 800) m.edits += 1; lastDel = now; }
        prevLen = ta.value.length;
        state.answers[key] = ta.value; m.len = chars();
        if (state.opened) state.opened = false; // 답을 고치면 봉투는 다시 봉인
        save(); autoGrow(ta); nudge.style.display = "none";
        clearTimeout(saveTimer);
        saveTimer = setTimeout(function () {
          var d = new Date();
          saveNote.textContent = "자동 저장됨 · " + d.getHours() + ":" + String(d.getMinutes()).padStart(2, "0");
        }, 400);
      });
      block.appendChild(ta);
      setTimeout(function () { autoGrow(ta); }, 0);
    });
    block.appendChild(n("p", { class: "save-state" }, [saveNote]));
    block.appendChild(nudge);

    var back = n("button", { class: "btn-back", text: "← 뒤로", onclick: function () { backTo(idx - 1); } });
    var busy = false;
    var next = n("button", { class: "btn-next", text: "다음 →", onclick: function () {
      if (busy) return;
      var filled = fields.some(function (f, fi) { return (state.answers[fieldName(q, qi, fi)] || "").trim().length > 0; });
      if (!filled) {
        nudge.style.display = "block";
        var first = block.querySelector("textarea");
        if (first) first.scrollIntoView({ block: "center", behavior: REDUCED ? "auto" : "smooth" });
        return;
      }
      stopFocus();
      m.len = chars(); save();
      // 이번 획을 나의 필체로 긋고(0.9s) 넘어간다
      var ph = mini.querySelector(".st-ph");
      if (ph && !REDUCED) {
        var st = PPDraw.mine(R, qi, answerText(qi), m);
        ph.setAttribute("d", st.d);
        ph.style.strokeWidth = st.w + "px";
        ph.style.opacity = st.op;
        ph.setAttribute("class", "st" + (st.last ? " st-last" : "") + " st-ink");
        busy = true;
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
        mini.parentNode.scrollIntoView({ block: "nearest", behavior: "smooth" });
        setTimeout(function () { busy = false; go(idx + 1); }, 950);
        return;
      }
      go(idx + 1);
    } });

    app.appendChild(progress([n("span", { text: "질문 " }), lat((qi + 1) + " / " + NQ)], pct));
    app.appendChild(head);
    app.appendChild(rule);
    pre.forEach(function (el) { app.appendChild(el); });
    app.appendChild(n("div", { class: "q-wrap" }, [qText]));
    app.appendChild(block);
    app.appendChild(delay(n("div", { class: "nav dock fade-in" }, [back, next]), inputAt));

    if (!instant) {
      // 번호 FLIP: 화면 가운데에서 1.7배로 나타나 제자리로
      var r = num.getBoundingClientRect();
      var ss = 1.7;
      var sx = (window.innerWidth - r.width * ss) / 2 - r.left;
      var sy = window.innerHeight * 0.38 - r.top - (r.height * ss) / 2;
      num.style.setProperty("--ss", ss.toFixed(3));
      num.style.setProperty("--sx", sx.toFixed(1) + "px");
      num.style.setProperty("--sy", sy.toFixed(1) + "px");
      num.classList.add("enter");
    }
  }

  // --- 곁에 두는 참고: 종이 카드 위쪽에 그림, 아래로 격언 ---
  function renderMaterial(qi) {
    var m = QUESTIONS[qi].material;
    var pct = Math.round((idx / LAST) * 100);
    var key = "m" + qi;
    var instant = REDUCED || seen[key];
    seen[key] = true;
    if (instant) app.classList.add("instant");
    setProgress(qProgress(qi) + 0.04);

    var mLabel = m.label || (m.source ? "함께 읽은 책" : "곁에 두는 참고");
    app.appendChild(progress([n("span", { text: "질문 " }), lat(String(qi + 1)), n("span", { text: " · " + mLabel })], pct));
    app.appendChild(n("div", { class: "m-head" }, [
      n("p", { class: "eyebrow m-eyebrow" }, [n("span", { text: "질문 " }), lat(String(qi + 1)), n("span", { text: " · " + mLabel })])
    ]));
    var paper = n("article", { class: "paper" + (instant ? "" : " unfold") });
    app.appendChild(n("div", { class: "paper-stage" }, [paper]));
    if (m.img) {
      var img = n("img", { class: "m-img", src: url(m.img), alt: (m.credit && m.credit.text) || ("질문 " + (qi + 1) + " 참고 그림") });
      img.addEventListener("load", function () { img.classList.add("shown"); });
      var imgWrap = n("div", { class: "m-imgwrap" }, [img]);
      var imgRule = n("hr", { class: "point-rule tight" });
      img.addEventListener("error", function () { imgWrap.remove(); imgRule.remove(); });
      setTimeout(function () { if (img.complete && img.naturalWidth) img.classList.add("shown"); }, 40);
      paper.appendChild(imgWrap);
      paper.appendChild(imgRule);
    }
    var textWrap = n("div", { class: "m-text" }, [n("p", { class: "m-loading", text: "자료를 불러오는 중…" })]);
    paper.appendChild(textWrap);
    if (m.credit) paper.appendChild(n("p", { class: "m-credit" }, [
      m.credit.url ? n("a", { href: m.credit.url, target: "_blank", rel: "noopener noreferrer", text: m.credit.text }) : n("span", { text: m.credit.text })
    ]));
    if (R.materialNote) app.appendChild(delay(n("p", { class: "m-wait fade-in", text: R.materialNote }), instant ? 0 : 1.2));

    var back = n("button", { class: "btn-back", text: "← 내 답 보기", onclick: function () { backTo(idx - 1); } });
    var next = n("button", { class: "btn-next", text: "다음 →", onclick: function () { go(idx + 1); } });
    app.appendChild(delay(n("div", { class: "nav dock fade-in" }, [back, next]), instant ? 0 : 1.0));

    if (!m.txt) { textWrap.innerHTML = ""; return; }
    loadText(url(m.txt), function (parsed, err) {
      textWrap.innerHTML = "";
      if (err) { textWrap.appendChild(n("p", { class: "m-loading", text: "(자료 텍스트를 불러오지 못했어요)" })); return; }
      renderText(textWrap, parsed, instant);
    });
  }

  function loadText(u, cb) {
    if (textCache[u]) { cb(textCache[u]); return; }
    fetch(u).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(function (t) { var p = parseText(t); textCache[u] = p; cb(p); })
      .catch(function (e) { cb(null, e); });
  }
  // 첫 줄 = 제목, "·“로 시작 = 인용, —로 시작 = 출처, §로 시작 = 머리표, 나머지 = 문단
  // 마지막 문단은 질문으로 돌아가는 한 문장(m-back)
  function parseText(text) {
    var ls = text.replace(/\r/g, "").split("\n").map(function (s) { return s.trim(); }).filter(function (s) { return s.length; });
    var pre = [];
    while (ls.length && /^§/.test(ls[0])) pre.push(ls.shift().replace(/^§\s*/, ""));
    var title = "";
    if (ls.length && !/^—/.test(ls[0]) && !/^—/.test(ls[1] || "")) title = ls.shift() || "";
    var blocks = ls.map(function (line) {
      if (/^§/.test(line)) return { t: "part", text: line.replace(/^§\s*/, "") };
      if (/^—/.test(line)) return { t: "cite", text: line.replace(/^—\s*/, "") };
      if (/^["“]/.test(line)) return { t: "quote", text: line };
      var sm = /^(.+?)\s+—\s+(.+)$/.exec(line);
      if (sm) return { t: "saying", text: sm[1], by: sm[2] };
      return { t: "p", text: line };
    });
    if (blocks.length && blocks[blocks.length - 1].t === "p") blocks[blocks.length - 1].t = "back";
    return { title: title, pre: pre, blocks: blocks };
  }
  function renderText(wrap, parsed, instant) {
    (parsed.pre || []).forEach(function (t) { wrap.appendChild(n("p", { class: "m-part", text: t })); });
    if (parsed.title) wrap.appendChild(n("h2", { class: "m-title", text: parsed.title }));
    var reveal = [];
    parsed.blocks.forEach(function (b) {
      var el;
      if (b.t === "part") el = n("p", { class: "m-part m-part-inline", text: b.text });
      else if (b.t === "quote") { el = n("blockquote", { class: "m-quote", html: fmt(b.text) }); reveal.push(el); }
      else if (b.t === "cite") { el = n("p", { class: "m-cite", text: "— " + b.text }); reveal.push(el); }
      else if (b.t === "saying") { el = n("p", { class: "m-saying" }, [n("span", { class: "s-t", text: b.text }), n("span", { class: "s-by", text: b.by })]); reveal.push(el); }
      else if (b.t === "back") el = n("p", { class: "m-back", html: fmt(b.text) });
      else el = n("p", { class: "m-p", html: fmt(b.text) });
      wrap.appendChild(el);
    });
    // 인용과 출처는 화면에 들어올 때 한 덩어리씩 떠오른다 (한 번만)
    if (instant || REDUCED || !("IntersectionObserver" in window)) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
      });
    }, { threshold: 0.2 });
    reveal.forEach(function (el) { el.classList.add("reveal"); io.observe(el); });
  }

  // --- 인증샷: 휴대폰을 테이블에 모아 위에서 찍을 때 띄우는 한 장 (지침 §17) ---
  // 바탕은 그날의 메인 컬러, 가운데 주제 · 선 · 질문 하나, 뒤에 로고 워터마크.
  // 버튼은 잠시 뒤 사라지고 화면을 누르면 돌아온다. 모으는 동안 화면이 꺼지지 않게 한다.
  var wakeLock = null;
  function keepAwake(on) {
    if (!on) { if (wakeLock) { wakeLock.release().catch(function () {}); wakeLock = null; } return; }
    if (wakeLock || !navigator.wakeLock || document.hidden) return;
    navigator.wakeLock.request("screen").then(function (w) {
      wakeLock = w; w.addEventListener("release", function () { if (wakeLock === w) wakeLock = null; });
    }).catch(function () {});
  }
  function renderPhoto() {
    var P = R.photo || {}, C = R.colors || {};
    var main = C.main || "#26303a", point = C.point || "#e3a587";
    root.style.setProperty("--p", "0.975");
    paintSky(hexRgb(main));
    app.className = "app full";
    var instant = REDUCED || seen.photo;
    seen.photo = true;
    if (instant) app.classList.add("instant");

    var titleHtml = escapeHtml(R.title).replace(/(\S+)$/, "<em>$1</em>");
    var qLines = P.lines || (R.intro && R.intro.coreQuestionLines) || [];
    var q = n("p", { class: "photo-q" });
    qLines.forEach(function (l, i) { q.appendChild(delay(n("span", { class: "line rise", text: l }), 1.0 + i * 0.32)); });
    var tail = 1.0 + qLines.length * 0.32;

    var navKids = [n("button", { class: "btn-back", text: "← 뒤로", onclick: function () { backTo(idx - 1); } })];
    if (document.fullscreenEnabled && document.documentElement.requestFullscreen) {
      navKids.push(n("button", { class: "btn-text photo-fs", text: "전체 화면", onclick: function () {
        if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
        else document.documentElement.requestFullscreen().catch(function () {});
      } }));
    }
    navKids.push(n("button", { class: "btn-next", text: "다음 →", onclick: function () { go(idx + 1); } }));
    // 등장 애니메이션(안쪽)과 숨김(바깥쪽)을 나눠야 숨김의 opacity가 애니메이션에 덮이지 않는다
    var ctl = n("div", { class: "photo-ctl" }, [delay(n("div", { class: "photo-ctl-in fade-in" }, [
      n("p", { class: "photo-tip", text: "버튼은 잠시 뒤 사라져요 · 화면을 누르면 다시 나와요" }),
      n("div", { class: "photo-nav" }, navKids)
    ]), instant ? 0 : tail)]);

    var photo = n("section", { class: "photo", style: "--photo-bg:" + main + ";--photo-point:" + point, "aria-label": "인증샷 화면" }, [
      n("span", { class: "photo-mark", "aria-hidden": "true" }),
      n("div", { class: "photo-inner" }, [
        delay(mast("eyebrow photo-mast rise"), 0.1),
        n("div", { class: "photo-body" }, [
          delay(n("h1", { class: "photo-title rise", html: titleHtml }), 0.3),
          delay(n("hr", { class: "photo-rule draw" }), 0.7),
          qLines.length ? delay(n("p", { class: "photo-label rise", text: P.label || "오늘의 질문" }), 0.85) : null,
          qLines.length ? q : null
        ]),
        delay(n("p", { class: "photo-word lat rise", text: "EgoNuts" }), tail)
      ]),
      ctl
    ]);
    app.appendChild(photo);

    var hideT = 0;
    function showCtl(ms) {
      photo.classList.remove("calm");
      clearTimeout(hideT);
      hideT = setTimeout(function () { photo.classList.add("calm"); }, ms || 4500);
    }
    photo.addEventListener("click", function (e) { if (!e.target.closest("button")) showCtl(); });
    showCtl((instant ? 0 : tail * 1000) + 4500);
    keepAwake(true);
    function onVis() { if (!document.hidden) keepAwake(true); }
    document.addEventListener("visibilitychange", onVis);
    pageCleanup = function () {
      clearTimeout(hideT);
      document.removeEventListener("visibilitychange", onVis);
      keepAwake(false);
      if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
    };
  }

  // --- 이름 + 받는 이 ---
  function renderName() {
    var input = n("input", { type: "text", class: "name-input", maxlength: "20", placeholder: "이름 또는 닉네임", autocomplete: "nickname", enterkeyhint: "next" });
    input.value = state.name || "";
    input.addEventListener("input", function () { state.name = input.value; save(); });
    var to = n("input", { type: "text", class: "name-input to-input", maxlength: "28", placeholder: "예: 2027년 6월의 나에게", enterkeyhint: "done" });
    to.value = state.to || "";
    to.addEventListener("input", function () { state.to = to.value; save(); });
    input.addEventListener("keydown", function (e) { if (e.key === "Enter") to.focus(); });
    to.addEventListener("keydown", function (e) { if (e.key === "Enter") make(); });
    function make() { state.name = input.value.trim(); state.to = to.value.trim(); state.opened = false; save(); go(idx + 1); }
    paintMain();

    app.appendChild(progress([n("span", { text: "봉투에 담기" })], Math.round((idx / LAST) * 100)));
    app.appendChild(n("div", { class: "qblock fade-up" }, [
      n("p", { class: "question", text: "카드에 표시할 이름" }),
      n("p", { class: "hint", text: "비워 두면 이름 없이 만들어요." }),
      input,
      n("label", { class: "field-label to-label", text: "언제의 나에게 보낼까요? (비워 둬도 돼요)" }),
      to
    ]));
    app.appendChild(n("div", { class: "nav dock" }, [
      n("button", { class: "btn-back", text: "← 뒤로", onclick: function () { backTo(idx - 1); } }),
      n("button", { class: "btn-next", text: "봉투에 담기 →", onclick: make })
    ]));
  }

  // --- 완료: 봉인된 편지 → 개봉 → 카드 덱 (지침 §15) ---
  function recipientLine() {
    if (state.to) return state.to;
    return (state.name ? state.name + "의 토론 로그" : "나의 토론 로그") + (R.date ? " · " + R.date : "");
  }
  // 마무리(인증샷 다음 이름 · 봉인 · 카드 덱)는 그날의 메인 컬러 한 색 위에서 (지침 §15)
  function paintMain() {
    root.style.setProperty("--p", "1");
    root.style.setProperty("--tone-point", (R.colors && R.colors.point) || "#e3a587");
    paintSky(hexRgb((R.colors && R.colors.main) || "#26303a"));
  }
  // 봉투에 들어가는 카드 세 장 = 실제로 저장될 카드 양식(답은 비운 채): 첫 질문 · 표지 · 마지막 질문
  var tplJob = null, tplSig = "";
  function templateCards() {
    var sig = JSON.stringify([state.answers, state.metrics, state.name, state.to]);
    if (tplJob && tplSig === sig) return tplJob;
    tplSig = sig;
    tplJob = EgoCards.build(R, {}, state.name, PAL, { drawing: mineList(NQ), to: state.to }).then(function (cards) {
      return [cards[1], cards[0], cards[cards.length - 1]].map(function (cd) {
        var c = document.createElement("canvas");
        c.width = 540; c.height = 675;
        var x = c.getContext("2d");
        x.imageSmoothingQuality = "high";
        x.drawImage(cd.canvas, 0, 0, c.width, c.height);
        return c;
      });
    });
    tplJob.catch(function () { tplJob = null; });
    return tplJob;
  }
  function cloneCanvas(src) {
    var c = document.createElement("canvas");
    c.width = src.width; c.height = src.height;
    c.getContext("2d").drawImage(src, 0, 0);
    return c;
  }
  function deckBase() {
    return "egonuts_" + EgoExport.safeName(R.title) + (state.name ? "_" + EgoExport.safeName(state.name) : "");
  }
  var deckJob = null, deckSig = "";
  function buildDeck() {
    var sig = JSON.stringify([state.answers, state.metrics, state.name, state.to]);
    if (deckJob && deckSig === sig) return deckJob;
    deckSig = sig;
    deckJob = EgoCards.build(R, state.answers, state.name, PAL, { drawing: mineList(NQ), to: state.to }).then(function (cards) {
      return EgoExport.images(cards, deckBase() + "_철학카드");
    });
    deckJob.catch(function () { deckJob = null; });
    return deckJob;
  }
  // 아포리즘 카드: 참고 페이지(그림 · 격언 · 출처)를 한 장씩. 답과 상관없어 한 번만 만든다
  var aphJob = null;
  function paperStrong() {
    var probe = n("article", { class: "paper", style: "position:absolute;visibility:hidden" });
    document.body.appendChild(probe);
    var c = getComputedStyle(probe).getPropertyValue("--strong").trim();
    probe.remove();
    return c || PAL.strong;
  }
  function buildAphorismDeck() {
    if (aphJob) return aphJob;
    var ps = paperStrong();
    aphJob = loadMats().then(function (list) {
      return EgoCards.buildAphorisms(R, list, PAL, { paperStrong: ps });
    }).then(function (cards) {
      return EgoExport.images(cards, "egonuts_" + EgoExport.safeName(R.title) + "_아포리즘");
    });
    aphJob.catch(function () { aphJob = null; });
    return aphJob;
  }

  function renderDone() {
    paintMain();
    if (state.opened) return renderDeck();
    renderSeal(false);
  }

  // 봉투: 크림 종이(서브색이 아주 옅게 밴다) · 날개 세 장이 겹친 앞면 · 덮개 · 입체 밀랍 도장
  function envelope(sealed) {
    var V = "http://www.w3.org/2000/svg";
    function sv(tag, attrs, kids) {
      var e = document.createElementNS(V, tag);
      for (var k in attrs) e.setAttribute(k, attrs[k]);
      (kids || []).forEach(function (c) { e.appendChild(c); });
      return e;
    }
    function shape(points, cls) {
      return sv("svg", { viewBox: "0 0 100 100", preserveAspectRatio: "none", "aria-hidden": "true" },
        points.map(function (p, i) { return sv("polygon", { points: p, class: cls[i], "vector-effect": "non-scaling-stroke" }); }));
    }
    var front = shape(["0,0 49,55 0,100", "100,0 51,55 100,100", "0,100 50,47 100,100"], ["f-side", "f-side f-right", "f-bottom"]);
    // 덮개: 바깥면은 종이, 뒤집히면 안감이 보인다
    var flapOut = shape(["0,0 100,0 50,100"], ["f-flap"]), flapIn = shape(["0,100 100,100 50,0"], ["f-flap-in"]);
    flapOut.setAttribute("class", "flap-out"); flapIn.setAttribute("class", "flap-in");
    var wax = PPSeal.render(mineList(NQ), {
      point: (R.colors && R.colors.point) || "#b8924a", size: 420,
      seed: PPDraw.hash(R.title + "|" + (state.name || "")) || 7, cls: "seal-wax"
    });
    var cards = [1, 2, 3].map(function (i) { return n("div", { class: "env-card c" + i }); });
    var env = n("div", { class: "env" + (sealed ? " sealed" : " waiting"), style: "--env-tint:" + ((R.colors && R.colors.point) || "#b8924a") + ";--env-card:" + PAL.bg },
      [n("div", { class: "env-back" })].concat(cards, [
        n("div", { class: "env-front" }, [front, n("div", { class: "env-tex env-tex-front" })]),
        n("div", { class: "env-flap" }, [flapOut, flapIn,
          n("p", { class: "env-mark", text: "EgoNuts" }),
          n("div", { class: "env-tex env-tex-flap" })]),
        n("div", { class: "env-seal" }, [wax])
      ]));
    env.cards = cards;
    return env;
  }

  function renderSeal(again) {
    document.body.classList.add("is-done");
    paintMain();
    var instant = REDUCED || again || seen.seal;
    seen.seal = true;
    buildDeck(); buildAphorismDeck(); // 봉투를 보는 사이에 카드를 미리 만든다
    var env = envelope(instant);
    var stage = n("div", { class: "env-stage", role: "button", tabindex: "0", "aria-label": "봉투 열기" }, [env]);
    app.appendChild(n("div", { class: "seal-screen" }, [
      n("p", { class: "eyebrow seal-eyebrow fade-up", text: "나의 토론 로그" }),
      stage,
      n("p", { class: "seal-to fade-up", text: recipientLine() }),
      n("p", { class: "seal-hint fade-up", text: "눌러서 봉투 열기" })
    ]));
    app.appendChild(n("div", { class: "nav" }, [
      n("button", { class: "btn-back", text: "← 답 고치기", onclick: function () { go(FIRST_Q); } }),
      n("span", { class: "spacer" })
    ]));
    // 실제 카드 양식을 봉투 속 카드 자리에 넣고, 준비되면(늦어도 2.5초 뒤) 봉인을 시작한다
    var started = instant;
    function begin() {
      if (started) return; started = true;
      env.classList.remove("waiting"); env.classList.add("sealing");
    }
    templateCards().then(function (list) {
      env.cards.forEach(function (slot, i) { if (list[i]) slot.appendChild(cloneCanvas(list[i])); });
      begin();
    }).catch(begin);
    if (!instant) setTimeout(begin, 2500);

    var opening = false;
    function open() {
      if (opening) return; opening = true;
      state.opened = true; save();
      if (REDUCED) { paint(renderDeck); return; }
      env.classList.remove("sealing", "sealed", "waiting");
      env.classList.add("opening");
      setTimeout(function () { paint(renderDeck); }, 1700);
    }
    stage.addEventListener("click", open);
    stage.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
  }

  function renderDeck() {
    document.body.classList.add("is-done");
    paintMain();
    var notice = kakaoNotice();
    if (notice) app.appendChild(notice);
    app.appendChild(n("p", { class: "kicker fade-up", text: state.name ? state.name + " 님" : MAST }));
    app.appendChild(n("p", { class: "lead fade-up", text: "나의 토론 로그" }));
    app.appendChild(n("p", { class: "sub fade-up", text: "카드를 넘겨 보고, 사진으로 받거나 카카오톡으로 보내 보세요." }));

    // 묶음 하나 = 제목 · 카드 넘겨보기 · 받기 버튼 두 개
    function deckSection(title, desc, job, fan, note, name) {
      var viewer = n("div", { class: "viewer fade-up" }, [n("p", { class: "m-loading", text: "카드를 만드는 중…" })]);
      var actions = n("div", { class: "actions" });
      var status = n("p", { class: "actions-status" });
      app.appendChild(n("div", { class: "deck-head fade-up" }, [
        n("h2", { class: "deck-title", text: title }),
        n("p", { class: "deck-desc", text: desc })
      ]));
      app.appendChild(viewer);
      if (note) app.appendChild(n("p", { class: "hand-note fade-up", text: note }));
      app.appendChild(actions);
      app.appendChild(status);
      job().then(function (imgs) {
        showViewer(viewer, imgs, fan);
        shareActions(actions, status, imgs, name);
      }).catch(function (e) {
        viewer.innerHTML = "";
        viewer.appendChild(n("p", { class: "error", text: "카드를 만들지 못했어요: " + (e && e.message ? e.message : e) }));
      });
    }
    deckSection("나만의 철학카드", "내 답이 담긴 카드", buildDeck, true,
      "이 그림은 당신이 쓴 답의 길이와 머문 시간, 고쳐 쓴 흔적으로 그려졌어요.", "나만의 철학카드");
    app.appendChild(n("hr", { class: "point-rule deck-gap" }));
    deckSection("아포리즘 카드", "질문마다 곁에 둔 그림과 한 문장", buildAphorismDeck, false, "", "아포리즘 카드");

    var closingText = (R.closing && R.closing.text) ||
      "이것으로 에고너츠 《" + R.title + "》 토론을 마치겠습니다!\n함께 자리해주셔서 감사합니다!";
    app.appendChild(n("div", { class: "nav" }, [
      n("button", { class: "btn-back", text: "← 답 고치기", onclick: function () { go(FIRST_Q); } }),
      n("button", { class: "btn-text", text: "봉투 다시 보기", onclick: function () { paint(function () { renderSeal(true); }); } })
    ]));
    app.appendChild(n("hr", { class: "point-rule" }));
    app.appendChild(n("p", { class: "closing closing--end fade-up", html: lines(closingText) }));
  }

  // 받기 버튼: 카톡으로 받기(휴대폰 공유 시트 → 카카오톡 '나와의 채팅') · PNG 이미지 받기
  function shareActions(actions, status, imgs, name) {
    actions.innerHTML = "";
    function say(t) { status.textContent = t || ""; }
    actions.appendChild(n("button", { class: "primary", text: "카톡으로 받기", onclick: function () {
      say("");
      if (EgoExport.canShare(imgs)) {
        EgoExport.share(imgs, R.title + " · " + name).catch(function (e) {
          if (!e || e.name !== "AbortError") say("보내지 못했어요. PNG 이미지 받기를 이용해 주세요.");
        });
      } else if (EgoExport.isKakao()) {
        say("카카오톡 안에서는 보낼 수 없어요. 기본 브라우저로 연 뒤 다시 눌러 주세요.");
      } else {
        say("휴대폰에서 열면 카카오톡 '나와의 채팅'으로 바로 보낼 수 있어요. 여기서는 PNG 이미지로 받아 주세요.");
      }
    } }));
    actions.appendChild(n("button", { text: "PNG 이미지 받기", onclick: function () {
      say("이미지를 저장하는 중…");
      EgoExport.downloadAll(imgs).then(function () { say(name + " " + imgs.length + "장을 저장했어요"); });
    } }));
  }

  // --- 관리자: 발제문 전체(표지 · 질문 · 참고 자료)를 카드로 ---
  function loadImg(src) {
    return new Promise(function (resolve) {
      var im = new Image();
      im.onload = function () { resolve(im); };
      im.onerror = function () { resolve(null); };
      im.src = src;
    });
  }
  // 질문마다 자료(격언 텍스트 · 그림 · 책 표지)를 불러 둔다 → [{ parsed, img, cover } | null]
  function loadMats() {
    return Promise.all(QUESTIONS.map(function (q) {
      var m = q.material;
      if (!m) return Promise.resolve(null);
      return Promise.all([
        m.txt ? new Promise(function (res) { loadText(url(m.txt), function (p, err) { res(err ? null : p); }); }) : null,
        m.img ? loadImg(url(m.img)) : null,
        m.source && m.source.cover ? loadImg(url(m.source.cover)) : null
      ]).then(function (r) { return { parsed: r[0], img: r[1], cover: r[2] }; });
    }));
  }
  function renderFullExport() {
    paintMain();
    document.body.classList.add("is-done");
    app.appendChild(n("p", { class: "kicker fade-up", text: "관리자" }));
    app.appendChild(n("p", { class: "lead fade-up", text: "발제문 전체 카드" }));
    app.appendChild(n("p", { class: "sub fade-up", text: "표지 · 질문 · 참고 자료를 모두 카드로 만들어요. 답변은 들어가지 않아요." }));
    var viewer = n("div", { class: "viewer fade-up" }, [n("p", { class: "m-loading", text: "카드를 만드는 중…" })]);
    var actions = n("div", { class: "actions" });
    var status = n("p", { class: "actions-status" });
    app.appendChild(viewer);
    app.appendChild(actions);
    app.appendChild(status);
    app.appendChild(n("div", { class: "nav" }, [
      n("button", { class: "btn-back", text: "← 목차로", onclick: function () { backTo(1); } }),
      n("span", { class: "spacer" })
    ]));

    var base = "egonuts_" + EgoExport.safeName(R.title) + "_발제문";
    loadMats().then(function (list) {
      return EgoCards.buildFull(R, list, PAL, { drawing: baseList() });
    }).then(function (cards) {
      return EgoExport.images(cards, base).then(function (imgs) {
        showViewer(viewer, imgs, false);
        return EgoExport.pdf(cards, base).catch(function (e) { return e; }).then(function (pdf) { showActions(actions, status, imgs, pdf); });
      });
    }).catch(function (e) {
      viewer.innerHTML = "";
      viewer.appendChild(n("p", { class: "error", text: "카드를 만들지 못했어요: " + (e && e.message ? e.message : e) }));
    });
  }

  function showViewer(viewer, imgs, fan) {
    viewer.innerHTML = "";
    var track = n("div", { class: "track" + (fan && !REDUCED ? " fan-in" : "") });
    imgs.forEach(function (f, i) {
      var im = n("img", { src: URL.createObjectURL(f), alt: "카드 " + (i + 1) + " / " + imgs.length });
      im.style.setProperty("--i", String(i));
      track.appendChild(im);
    });
    var count = lat("1 / " + imgs.length, "count");
    function at() { return Math.round(track.scrollLeft / (track.clientWidth + 14)); }
    function to(i) {
      i = Math.max(0, Math.min(imgs.length - 1, i));
      track.scrollTo({ left: i * (track.clientWidth + 14), behavior: "smooth" });
    }
    track.addEventListener("scroll", function () { count.textContent = (at() + 1) + " / " + imgs.length; }, { passive: true });
    viewer.appendChild(track);
    viewer.appendChild(n("div", { class: "viewer-bar" }, [
      n("button", { text: "‹", "aria-label": "이전 카드", onclick: function () { to(at() - 1); } }),
      count,
      n("button", { text: "›", "aria-label": "다음 카드", onclick: function () { to(at() + 1); } })
    ]));
    viewer.appendChild(n("p", { class: "viewer-tip", text: "좌우로 넘겨 보세요 · 카드를 길게 누르면 사진으로 저장할 수 있어요" }));
  }

  function showActions(actions, status, imgs, pdf) {
    actions.innerHTML = "";
    var pdfOk = pdf instanceof File;
    var shareImgs = EgoExport.canShare(imgs);
    var sharePdf = pdfOk && EgoExport.canShare([pdf]);
    function say(t) { status.textContent = t || ""; }
    function onShareErr(e) { if (!e || e.name !== "AbortError") say("공유하지 못했어요. 저장 버튼을 이용해 주세요."); }

    if (pdfOk) {
      actions.appendChild(n("button", { class: "primary" + (sharePdf ? "" : " wide"), text: "PDF 카드 저장", onclick: function () {
        EgoExport.download(pdf); say("PDF 카드를 저장했어요 (" + imgs.length + "쪽)");
      } }));
      if (sharePdf) actions.appendChild(n("button", { class: "primary", text: "카카오톡 나에게로", onclick: function () {
        say(""); EgoExport.share([pdf], R.title).catch(onShareErr);
      } }));
    } else {
      say(pdf && pdf.message ? pdf.message : "PDF를 만들지 못했어요.");
    }
    actions.appendChild(n("button", { class: shareImgs ? "" : "wide", text: "PNG 이미지로 저장", onclick: function () {
      say("이미지를 저장하는 중…");
      EgoExport.downloadAll(imgs).then(function () { say("PNG 이미지 " + imgs.length + "장을 저장했어요"); });
    } }));
    if (shareImgs) actions.appendChild(n("button", { text: "이미지 공유", onclick: function () {
      say(""); EgoExport.share(imgs, R.title).catch(onShareErr);
    } }));
  }

  function renderMissing() {
    setProgress(1);
    app.appendChild(n("div", { class: "center" }, [
      n("p", { class: "lead", text: "회차를 찾을 수 없어요" }),
      n("p", { class: "sub", text: "주소를 다시 확인해 주세요." })
    ]));
  }

  // --- 시작 ---
  fetch(BASE + "round.json").then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (data) {
      R = data;
      QUESTIONS = R.questions || [];
      NQ = QUESTIONS.length;
      PAL = EgoTheme.palette(R.colors); // 카드 덱 색 (페이지 글자색은 style.css가 진행도에 따라 정한다)
      document.title = R.title + " — 에고너츠";

      STEPS = [{ t: "cover" }, { t: "intro" }];
      FIRST_Q = STEPS.length;
      QUESTIONS.forEach(function (q, i) {
        STEPS.push({ t: "q", i: i });
        if (q.material) STEPS.push({ t: "m", i: i });
      });
      if (R.photo) STEPS.push({ t: "photo" }); // 마지막 참고 다음, 휴대폰을 모아 찍는 인증샷 화면
      STEPS.push({ t: "name" }, { t: "done" });
      LAST = STEPS.length - 1;

      load();
      var st = history.state;
      if (st && typeof st.egoStep === "number" && st.egoStep <= LAST) idx = st.egoStep;
      else remember(0, true);
      try { history.scrollRestoration = "manual"; } catch (e) {}
      paint(renderCurrent);
    })
    .catch(function (e) { if (window.console) console.error(e); renderMissing(); });
})();
