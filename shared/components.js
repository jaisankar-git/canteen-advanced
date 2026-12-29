(() => {
  "use strict";

  const CONFIG = { cgst: 0.025, sgst: 0.025, packaging: 10, delivery: 20, maxQty: 20 };
  const KEYS = { cart: "cb_cart_v1", mode: "cb_mode_v1", notes: "cb_notes_v1", order: "cb_order_v1" };
  const CATEGORIES = ["All", "Breakfast", "Meals", "Snacks", "Beverages", "Combos"];
  const TITLES = { home: "Order food", cart: "Your cart", bill: "Bill" };
  const MENU = [
    ["b1","Masala Dosa","Breakfast",true,50,4.6,10,"🥞"],
    ["b2","Idli Vada Plate","Breakfast",true,40,4.4,5,"🍘"],
    ["b3","Puttu & Kadala Curry","Breakfast",true,45,4.5,8,"🥥"],
    ["m1","Veg Meals","Meals",true,70,4.3,7,"🍛"],
    ["m2","Chicken Biryani","Meals",false,130,4.7,15,"🍗"],
    ["m3","Egg Fried Rice","Meals",false,80,4.2,12,"🍳"],
    ["s1","Samosa (2 pcs)","Snacks",true,30,4.3,3,"🥟"],
    ["s2","Chicken Puff","Snacks",false,25,4.1,2,"🥐"],
    ["v1","Masala Chai","Beverages",true,12,4.8,4,"☕"],
    ["v2","Cold Coffee","Beverages",true,45,4.5,5,"🥤"],
    ["v3","Fresh Lime Juice","Beverages",true,20,4.4,3,"🍋"],
    ["c1","Dosa + Chai Combo","Combos",true,55,4.6,10,"🍽️"],
    ["c2","Porotta + Chicken Curry","Combos",false,110,4.7,12,"🍲"]
  ].map(([id,name,category,veg,price,rating,mins,icon]) =>
    ({ id, name, category, veg, price, rating, mins, icon }));

  const byId = id => MENU.find(item => item.id === id);
  const $ = sel => document.querySelector(sel);
  const $$ = sel => document.querySelectorAll(sel);
  const money = n => "₹" + Number(n).toFixed(2);
  const esc = text => String(text).replace(/[&<>"']/g,
    c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const view = () => ["cart", "bill"].includes(location.hash.slice(1)) ? location.hash.slice(1) : "home";

  // Storage with an in-memory fallback for sandboxed or private contexts
  const memory = {};
  const store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        if (raw !== null) return JSON.parse(raw);
      } catch (e) { /* use memory below */ }
      return key in memory ? memory[key] : fallback;
    },
    set(key, value) {
      memory[key] = value;
      try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* memory only */ }
    }
  };

  function getCart() {
    const saved = store.get(KEYS.cart, {}) || {};
    const cart = {};
    for (const [id, qty] of Object.entries(saved)) {
      if (byId(id) && Number.isInteger(qty) && qty > 0) cart[id] = Math.min(qty, CONFIG.maxQty);
    }
    return cart;
  }

  function setQty(id, qty) {
    if (!byId(id)) return;
    const cart = getCart();
    if (qty > 0) cart[id] = Math.min(qty, CONFIG.maxQty);
    else delete cart[id];
    store.set(KEYS.cart, cart);
    refresh();
  }

  const getLines = () => Object.entries(getCart()).map(([id, qty]) => {
    const item = byId(id);
    return { id, name: item.name, veg: item.veg, price: item.price, qty, total: item.price * qty };
  });
  const getMode = () => store.get(KEYS.mode, "pickup") === "delivery" ? "delivery" : "pickup";
  const getNotes = () => String(store.get(KEYS.notes, "") || "");
  const setNotes = text => store.set(KEYS.notes, String(text).slice(0, 200));

  function totals(lines = getLines(), mode = getMode()) {
    const count = lines.reduce((n, l) => n + l.qty, 0);
    const sub = lines.reduce((n, l) => n + l.total * 100, 0); // paise
    const cgst = Math.round(sub * CONFIG.cgst);
    const sgst = Math.round(sub * CONFIG.sgst);
    const packaging = count ? CONFIG.packaging * 100 : 0;
    const delivery = count && mode === "delivery" ? CONFIG.delivery * 100 : 0;
    return {
      count, subtotal: sub / 100, cgst: cgst / 100, sgst: sgst / 100,
      packaging: packaging / 100, delivery: delivery / 100,
      total: (sub + cgst + sgst + packaging + delivery) / 100
    };
  }

  function createOrder() {
    const lines = getLines();
    if (!lines.length) return null;
    const now = new Date();
    const order = {
      id: "CB-" + now.getTime().toString(36).toUpperCase(),
      createdAt: now.toISOString(),
      mode: getMode(), notes: getNotes(), lines,
      rates: { cgst: CONFIG.cgst, sgst: CONFIG.sgst },
      totals: totals(lines)
    };
    store.set(KEYS.order, order);
    return order;
  }

  const stepper = (id, qty) => {
    const name = byId(id).name;
    return `<span class="stepper">
      <button data-action="dec" data-id="${id}" aria-label="Remove one ${name}">−</button>
      <output>${qty}</output>
      <button data-action="inc" data-id="${id}" aria-label="Add one ${name}">+</button></span>`;
  };
  const control = (id, qty) => qty ? stepper(id, qty)
    : `<button class="btn ghost" data-action="inc" data-id="${id}" aria-label="Add ${byId(id).name}">Add</button>`;
  const mark = veg => `<span class="mark ${veg ? "" : "nonveg"}" role="img" aria-label="${veg ? "Vegetarian" : "Non-vegetarian"}"></span>`;

  const row = (label, value) => `<div class="row"><span>${label}</span><span>${money(value)}</span></div>`;
  const chargeRows = (t, rates = CONFIG) =>
    row("Subtotal", t.subtotal)
    + row(`CGST (${rates.cgst * 100}%)`, t.cgst)
    + row(`SGST (${rates.sgst * 100}%)`, t.sgst)
    + row("Packaging charge", t.packaging)
    + (t.delivery ? row("Delivery charge", t.delivery) : "")
    + `<div class="row line"><strong>Grand total</strong><strong>${money(t.total)}</strong></div>`;

  function mountLayout() {
    const link = (key, label) => `<a href="#${key}" data-nav="${key}">${label}</a>`;
    $("#cb-header").innerHTML = `<div class="header"><div class="wrap">
      <a class="brand" href="#home">CampusBites</a>
      <nav class="nav" aria-label="Main">${link("home","Menu")}${link("cart","Cart")}${link("bill","Bill")}</nav>
      <button class="btn ghost" data-action="open-cart">Cart <span class="badge" id="cb-badge">0</span></button>
    </div></div>`;
    // The wrapper must not limit the sticky header's scroll range
    $("#cb-header").style.display = "contents";
    $("#cb-footer").innerHTML = `<div class="footer"><div class="wrap">
      <strong>CampusBites Canteen</strong><br>Fresh food for students, faculty and staff. Menu prices exclude GST.</div></div>`;
    document.body.insertAdjacentHTML("beforeend", `
      <dialog class="drawer" id="cb-drawer" aria-label="Your cart"></dialog>
      <dialog id="cb-confirm" aria-label="Confirm order"></dialog>`);
  }

  function renderDialogs() {
    const lines = getLines(), t = totals(lines);
    const close = `<button class="btn ghost" data-action="close">Close</button>`;
    $("#cb-drawer").innerHTML = `<div class="row"><h2>Your cart</h2>${close}</div>` + (lines.length
      ? lines.map(l => `<div class="line"><div>${mark(l.veg)}${l.name}</div>
          <div class="row">${stepper(l.id, l.qty)}<span>${money(l.total)}</span></div></div>`).join("")
        + chargeRows(t)
        + `<p class="actions"><button class="btn" data-action="buy">Buy Now</button><a href="#cart">View full cart</a></p>`
      : `<p>Your cart is empty. Add something from the menu.</p>`);
    $("#cb-confirm").innerHTML = `<h2>Confirm your ${getMode()} order</h2>`
      + lines.map(l => `<div class="row"><span>${l.qty} × ${l.name}</span><span>${money(l.total)}</span></div>`).join("")
      + `<hr>` + chargeRows(t)
      + `<p class="actions"><button class="btn" data-action="confirm">Generate bill</button>${close}</p>`;
  }

  function renderHome() {
    const t = totals(), cart = getCart();
    $$("[data-ctrl]").forEach(el => { el.innerHTML = control(el.dataset.ctrl, cart[el.dataset.ctrl]); });
    $("#cb-bar").hidden = !t.count;
    $("#cb-bar-text").textContent = `${t.count} item${t.count === 1 ? "" : "s"}, ${money(t.total)} incl. charges`;
  }

  function renderCart() {
    const lines = getLines(), notes = $("#cb-notes");
    $("#cb-empty-cart").hidden = lines.length > 0;
    $("#cb-cart-layout").hidden = !lines.length;
    $("#cb-lines").innerHTML = lines.map(l => `<div class="line">
      <div class="row"><strong>${mark(l.veg)}${l.name}</strong><strong>${money(l.total)}</strong></div>
      <div class="row"><span>${money(l.price)} each</span>
        <span>${stepper(l.id, l.qty)}
        <button class="link" data-action="remove" data-id="${l.id}" aria-label="Remove ${l.name}">Remove</button></span>
      </div></div>`).join("");
    $("#cb-totals").innerHTML = chargeRows(totals(lines));
    if (document.activeElement !== notes) notes.value = getNotes();
  }

  function renderBill() {
    const order = store.get(KEYS.order, null);
    const valid = Boolean(order && order.lines?.length && order.totals && order.rates);
    $("#cb-no-bill").hidden = valid;
    $("#cb-bill").hidden = !valid;
    $("#cb-bill-actions").hidden = !valid;
    if (!valid) return;

    const when = new Date(order.createdAt).toLocaleString("en-IN",
      { dateStyle: "medium", timeStyle: "short" });
    $("#cb-bill").innerHTML = `
      <h1>CampusBites Canteen</h1>
      <p class="center">Tax invoice</p>
      <div class="row"><span>Order ID</span><strong>${esc(order.id)}</strong></div>
      <div class="row"><span>Date and time</span><span>${esc(when)}</span></div>
      <div class="row"><span>Order type</span><span>${order.mode === "delivery" ? "Delivery" : "Pickup"}</span></div>
      <div class="table-scroll"><table>
        <thead><tr><th>Item</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr></thead>
        <tbody>${order.lines.map(l => `<tr><td>${esc(l.name)}</td><td>${Number(l.qty)}</td>
          <td>${money(l.price)}</td><td>${money(l.total)}</td></tr>`).join("")}</tbody>
      </table></div>
      ${chargeRows(order.totals, order.rates)}
      ${order.notes ? `<p><strong>Notes:</strong> ${esc(order.notes)}</p>` : ""}
      <p class="center">Thank you. Enjoy your meal!</p>`;
  }

  function refresh() {
    const active = document.activeElement;
    const { action, id } = active?.dataset || {};
    const scope = active?.closest("dialog, [data-view]");
    const mode = getMode();

    $("#cb-badge").textContent = totals().count;
    $$('[data-action="mode"]').forEach(b => b.setAttribute("aria-pressed", b.dataset.mode === mode));
    renderDialogs();
    renderHome();
    renderCart();
    renderBill();

    // Keep keyboard focus after buttons are redrawn
    if (id && scope && !active.isConnected) {
      (scope.querySelector(`[data-action="${action}"][data-id="${id}"]`)
        || scope.querySelector(`[data-id="${id}"]`)
        || scope.querySelector("button"))?.focus();
    }
  }

  function route() {
    const current = view();
    $$("dialog[open]").forEach(d => d.close());
    $$("[data-view]").forEach(el => { el.hidden = el.dataset.view !== current; });
    $$("[data-nav]").forEach(a => {
      if (a.dataset.nav === current) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    document.title = `CampusBites Canteen: ${TITLES[current]}`;
    window.scrollTo(0, 0);
    refresh();
  }

  function initMenu() {
    let category = "All";
    const grid = $("#cb-grid"), search = $("#cb-search"), pills = $("#cb-pills");
    pills.innerHTML = CATEGORIES.map(c =>
      `<button class="pill" data-cat="${c}" aria-pressed="${c === category}">${c}</button>`).join("");

    const draw = () => {
      const q = search.value.trim().toLowerCase();
      const items = MENU.filter(i => (category === "All" || i.category === category)
        && `${i.name} ${i.category}`.toLowerCase().includes(q));
      grid.innerHTML = items.map(i => `<article class="card">
        <div class="thumb" aria-hidden="true">${i.icon}</div>
        <div class="card-body">
          <h3>${mark(i.veg)}${i.name}</h3>
          <div class="meta"><span>★ ${i.rating}</span><span>${i.mins} min</span></div>
          <div class="row"><strong>₹${i.price}</strong><span data-ctrl="${i.id}"></span></div>
        </div></article>`).join("");
      $("#cb-empty").hidden = items.length > 0;
      renderHome();
    };

    search.addEventListener("input", draw);
    pills.addEventListener("click", e => {
      const pill = e.target.closest("[data-cat]");
      if (!pill) return;
      category = pill.dataset.cat;
      pills.querySelectorAll(".pill").forEach(p => p.setAttribute("aria-pressed", p === pill));
      draw();
    });
    draw();
  }

  function showBill() {
    if (view() === "bill") route();
    else location.hash = "bill";
  }

  function onClick(e) {
    if (e.target.tagName === "DIALOG") return e.target.close(); // backdrop or padding
    const el = e.target.closest("[data-action]");
    if (!el) return;
    const { action, id, mode } = el.dataset;
    if (action === "inc") setQty(id, (getCart()[id] || 0) + 1);
    if (action === "dec") setQty(id, (getCart()[id] || 0) - 1);
    if (action === "remove") setQty(id, 0);
    if (action === "mode") { store.set(KEYS.mode, mode); refresh(); }
    if (action === "open-cart") $("#cb-drawer").showModal();
    if (action === "close") el.closest("dialog").close();
    if (action === "buy" && getLines().length) {
      $("#cb-drawer").close();
      $("#cb-confirm").showModal();
    }
    if (action === "confirm" && createOrder()) showBill();
    if (action === "generate") {
      setNotes($("#cb-notes").value);
      if (createOrder()) showBill();
    }
    if (action === "print") window.print();
    if (action === "new-order") {
      store.set(KEYS.cart, {});
      store.set(KEYS.notes, "");
      store.set(KEYS.order, null);
      $("#cb-notes").value = "";
      location.hash = "home";
    }
  }

  window.CB = { CONFIG, KEYS, MENU, getLines, totals, createOrder, store };

  document.addEventListener("DOMContentLoaded", () => {
    mountLayout();
    initMenu();
    document.addEventListener("click", onClick);
    $("#cb-notes").addEventListener("input", e => setNotes(e.target.value));
    window.addEventListener("hashchange", route);
    window.addEventListener("storage", refresh);
    window.addEventListener("pageshow", e => { if (e.persisted) refresh(); });
    route();
  });
})();
