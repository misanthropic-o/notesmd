/* =========================================================================
   demo.js — ИНТЕРАКТИВНОСТЬ ТОЛЬКО ДЛЯ ДЕМО.
   Здесь НЕТ реальной логики приложения: ни таймера, ни поиска, ни пагинации,
   ни обнаружения офлайна. Это просто показ/скрытие готовых блоков дизайна,
   чтобы можно было посмотреть состояния и убирать модалки/баннеры.
   Настоящую функциональность вы напишете сами.
   ========================================================================= */
(function () {
  function ready(fn) {
    if (document.readyState !== "loading") fn();
    else document.addEventListener("DOMContentLoaded", fn);
  }

  ready(function () {
    var $ = function (s, r) { return (r || document).querySelector(s); };

    /* ============ МОБИЛЬНАЯ НАВИГАЦИЯ (гамбургер + выезжающее меню) ============ */
    var app    = $(".app");
    var topbar = $(".topbar");
    var sidebar= $(".sidebar");
    if (app && topbar && sidebar) {
      var burger = document.createElement("button");
      burger.className = "menu-toggle";
      burger.setAttribute("aria-label", "Меню");
      burger.textContent = "☰";
      topbar.insertBefore(burger, topbar.firstChild);

      var backdrop = document.createElement("div");
      backdrop.className = "nav-backdrop";
      app.appendChild(backdrop);

      burger.addEventListener("click", function () { app.classList.toggle("nav-open"); });
      backdrop.addEventListener("click", function () { app.classList.remove("nav-open"); });
      /* закрывать меню при выборе страницы на мобильном */
      sidebar.addEventListener("click", function (e) {
        if (e.target.closest("a")) app.classList.remove("nav-open");
      });
    }

    /* ============ ТАБЫ ВХОД / РЕГИСТРАЦИЯ (auth.html) ============ */
    var authTabs = document.querySelectorAll(".auth-tab");
    if (authTabs.length) {
      [].forEach.call(authTabs, function (tab) {
        tab.addEventListener("click", function () {
          var name = tab.getAttribute("data-tab");
          [].forEach.call(authTabs, function (t) {
            t.classList.toggle("is-active", t === tab);
          });
          [].forEach.call(document.querySelectorAll(".auth-form"), function (f) {
            f.hidden = f.getAttribute("data-form") !== name;
          });
        });
      });
    }

    var banner    = $(".net-banner");
    var overlay   = $(".modal-overlay");
    var dot       = $(".activity-dot");
    var filterMenu= $(".filter-menu");
    var filterBtn = $(".filter-btn");
    var expWrap   = $(".export-wrap");
    var expMenu   = $(".export-menu");
    var expBtn    = expWrap ? expWrap.querySelector(".btn") : null;

    /* --- стартовые состояния: чисто, без раскрытых меню и модалок --- */
    if (overlay)    overlay.hidden = true;
    if (filterMenu) filterMenu.hidden = true;
    if (expMenu)    expMenu.hidden = true;

    /* --- баннер офлайна: кнопка закрытия (×) --- */
    if (banner) {
      var bx = document.createElement("button");
      bx.className = "banner-x";
      bx.setAttribute("aria-label", "Скрыть");
      bx.textContent = "×";
      bx.addEventListener("click", function () { banner.hidden = true; });
      banner.appendChild(bx);
    }

    /* --- модалка простоя: закрытие по фону, кнопкам и Esc --- */
    if (overlay) {
      overlay.addEventListener("click", function (e) {
        if (e.target === overlay || e.target.closest(".btn")) overlay.hidden = true;
      });
      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape") overlay.hidden = true;
      });
    }

    /* --- меню экспорта: открывается по кнопке, закрывается по клику вне --- */
    if (expWrap && expMenu && expBtn) {
      expBtn.addEventListener("click", function (e) {
        e.stopPropagation();
        expMenu.hidden = !expMenu.hidden;
      });
      document.addEventListener("click", function (e) {
        if (!expWrap.contains(e.target)) expMenu.hidden = true;
      });
    }

    /* --- панель фильтров: разворачивается по шестерёнке --- */
    if (filterBtn && filterMenu) {
      filterBtn.addEventListener("click", function () {
        filterMenu.hidden = !filterMenu.hidden;
      });
    }

    /* --- табы-чипы тегов и кнопки пагинации: визуальное переключение --- */
    [].forEach.call(document.querySelectorAll(".chip"), function (chip) {
      chip.addEventListener("click", function () { chip.classList.toggle("is-on"); });
    });
    [].forEach.call(document.querySelectorAll(".pg-num"), function (n) {
      n.addEventListener("click", function () {
        var sib = n.parentNode.querySelectorAll(".pg-num");
        [].forEach.call(sib, function (s) { s.classList.remove("is-current"); });
        n.classList.add("is-current");
      });
    });

    /* ================= ПАНЕЛЬ ДЕМО (правый нижний угол) ================= */
    var panel = document.createElement("div");
    panel.className = "demo-panel";
    var title = document.createElement("div");
    title.className = "demo-title";
    title.textContent = "Демо · переключатели";
    panel.appendChild(title);

    function add(label, fn) {
      var b = document.createElement("button");
      b.textContent = label;
      b.addEventListener("click", fn);
      panel.appendChild(b);
    }

    if (banner) add("Баннер офлайна", function () { banner.hidden = !banner.hidden; });
    if (overlay) add("Модалка простоя", function () { overlay.hidden = !overlay.hidden; });
    if (dot) add("Активность / Простой", function () {
      dot.classList.toggle("is-idle");
      var idle = dot.classList.contains("is-idle");
      dot.lastChild.textContent = idle ? " Простой" : " Активность";
      dot.title = idle ? "Простой" : "Вы активны";
    });

    /* сворачивание самой панели */
    var collapse = document.createElement("button");
    collapse.className = "demo-collapse";
    collapse.textContent = "–";
    collapse.title = "Свернуть";
    var collapsed = false;
    collapse.addEventListener("click", function () {
      collapsed = !collapsed;
      panel.classList.toggle("is-collapsed", collapsed);
      collapse.textContent = collapsed ? "+" : "–";
    });
    title.appendChild(collapse);

    document.body.appendChild(panel);
  });
})();
