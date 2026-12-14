(function () {
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* theme toggle: dark (default) / light, persisted */
  var themeBtn = document.getElementById("themeBtn");
  function syncThemeBtn() {
    if (!themeBtn) return;
    var light = document.documentElement.dataset.theme === "light";
    themeBtn.textContent = light ? "Dark" : "Light";
    themeBtn.setAttribute("aria-pressed", String(light));
    themeBtn.setAttribute("aria-label", light ? "Switch to dark mode" : "Switch to light mode");
  }
  syncThemeBtn();
  if (themeBtn) {
    themeBtn.addEventListener("click", function () {
      var light = document.documentElement.dataset.theme === "light";
      if (light) { delete document.documentElement.dataset.theme; }
      else { document.documentElement.dataset.theme = "light"; }
      try { localStorage.setItem("cccode-theme", light ? "dark" : "light"); } catch (e) {}
      syncThemeBtn();
    });
  }

  /* header border on scroll */
  var head = document.querySelector(".site-head");
  function onScroll() { head.classList.toggle("scrolled", window.scrollY > 4); }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* mobile nav */
  var menuBtn = document.getElementById("menuBtn");
  var mobileNav = document.getElementById("mobileNav");
  if (menuBtn && mobileNav) {
    menuBtn.addEventListener("click", function () {
      var open = mobileNav.hidden;
      mobileNav.hidden = !open;
      menuBtn.setAttribute("aria-expanded", String(open));
      menuBtn.setAttribute("aria-label", open ? "Close menu" : "Menu");
    });
    mobileNav.addEventListener("click", function (e) {
      if (e.target.closest("a")) {
        mobileNav.hidden = true;
        menuBtn.setAttribute("aria-expanded", "false");
        menuBtn.setAttribute("aria-label", "Menu");
      }
    });
  }

  /* copy buttons */
  function writeClipboard(text) {
    var fallback = function () {
      return new Promise(function (resolve) {
        var ta = document.createElement("textarea");
        ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        try { document.execCommand("copy"); } catch (e) {}
        ta.remove(); resolve();
      });
    };
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(fallback);
    }
    return fallback();
  }
  document.querySelectorAll("[data-copy]").forEach(function (btn) {
    var label = btn.querySelector(".copy-label") || btn;
    var original = label.textContent;
    var timer = null;
    btn.addEventListener("click", function () {
      writeClipboard(btn.getAttribute("data-copy")).then(function () {
        label.textContent = "Copied";
        btn.classList.add("is-done");
        clearTimeout(timer);
        timer = setTimeout(function () { label.textContent = original; btn.classList.remove("is-done"); }, 1600);
      });
    });
  });

  /* tabs (prove + install) */
  function initTabs(tablist, onChange) {
    if (!tablist) return;
    var tabs = Array.prototype.slice.call(tablist.querySelectorAll('[role="tab"]'));
    function select(tab, focus) {
      tabs.forEach(function (t) {
        var active = t === tab;
        t.setAttribute("aria-selected", String(active));
        t.tabIndex = active ? 0 : -1;
        var panel = document.getElementById(t.getAttribute("data-panel"));
        if (panel) panel.hidden = !active;
      });
      if (onChange) onChange(tab);
      if (focus) tab.focus();
    }
    tabs.forEach(function (tab, i) {
      tab.addEventListener("click", function () { select(tab, false); });
      tab.addEventListener("keydown", function (e) {
        var idx = null;
        if (e.key === "ArrowRight") idx = (i + 1) % tabs.length;
        else if (e.key === "ArrowLeft") idx = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === "Home") idx = 0;
        else if (e.key === "End") idx = tabs.length - 1;
        if (idx !== null) { e.preventDefault(); select(tabs[idx], true); }
      });
    });
  }

  var proveTitle = document.getElementById("proveTitle");
  document.querySelectorAll('.prove-tabs[role="tablist"]').forEach(function (list) {
    initTabs(list, function (tab) {
      if (proveTitle) proveTitle.textContent = "cccode " + tab.textContent.trim();
    });
  });
  document.querySelectorAll('.install-tabs[role="tablist"]').forEach(function (list) { initTabs(list, null); });

  /* hero terminal typing */
  var termBody = document.getElementById("heroTerm");
  if (!termBody) return;
  var term = termBody.closest(".term");
  var lines = Array.prototype.slice.call(termBody.children);
  var timers = [];

  function wait(ms, fn) {
    if (reduceMotion) { fn(); return; }
    timers.push(setTimeout(fn, ms));
  }
  function typeInto(el, done) {
    var text = el.getAttribute("data-type") || "";
    if (reduceMotion) { el.textContent = text; done(); return; }
    var i = 0;
    (function step() {
      i += 1;
      el.textContent = text.slice(0, i);
      if (i < text.length) timers.push(setTimeout(step, 26 + Math.random() * 22));
      else wait(300, done);
    })();
  }
  function play() {
    var idx = 0;
    (function next() {
      if (idx >= lines.length) { term.classList.add("played"); return; }
      var line = lines[idx]; idx += 1;
      var typer = line.querySelector(".t-type");
      /* hide cursor on previous command lines */
      termBody.querySelectorAll(".t-cursor:not(.t-cursor-final)").forEach(function (c) { c.style.visibility = "hidden"; });
      if (typer) {
        line.classList.add("show");
        wait(reduceMotion ? 0 : 260, function () {
          typeInto(typer, function () {
            var cur = line.querySelector(".t-cursor");
            if (cur) cur.style.visibility = "hidden";
            next();
          });
        });
      } else {
        wait(reduceMotion ? 0 : 380, function () { line.classList.add("show"); next(); });
      }
    })();
    if (reduceMotion) term.classList.add("played");
  }

  if ("IntersectionObserver" in window && !reduceMotion) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { io.disconnect(); play(); }
      });
    }, { threshold: 0.25 });
    io.observe(termBody);
  } else {
    play();
  }
})();
