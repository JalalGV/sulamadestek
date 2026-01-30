let leafletMap; // global

window.addEventListener("load", () => {
  const mapEl = document.getElementById("map");
  if (!mapEl) return;

  const lat = 37.87, lng = 32.48; // örnek
  leafletMap = L.map("map").setView([lat, lng], 13);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "© OpenStreetMap"
  }).addTo(leafletMap);

  L.marker([lat, lng]).addTo(leafletMap).bindPopup("Tarla Konumu").openPopup();

  // İlk çizimde de düzelt
  setTimeout(() => leafletMap.invalidateSize(), 300);
});


// ===== Helpers =====
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// ===== Year =====
$("#year").textContent = new Date().getFullYear();

// ===== Mobile Menu =====
const hamburger = $("#hamburger");
const mobileMenu = $("#mobileMenu");

hamburger.addEventListener("click", () => {
  mobileMenu.classList.toggle("open");
});

$$(".mobile__link").forEach((a) => {
  a.addEventListener("click", () => mobileMenu.classList.remove("open"));
});

// ===== Slider =====
const slidesEl = $("#slider .slides");
const slides = $$("#slider .slide");
const dotsEl = $("#dots");
let current = 0;

function renderDots() {
  dotsEl.innerHTML = "";
  slides.forEach((_, i) => {
    const d = document.createElement("button");
    d.className = "dot" + (i === current ? " active" : "");
    d.type = "button";
    d.addEventListener("click", () => goTo(i));
    dotsEl.appendChild(d);
  });
}

function goTo(index) {
  current = (index + slides.length) % slides.length;
  slidesEl.style.transform = `translateX(-${current * 100}%)`;
  renderDots();

  // ✅ Slider transform sonrası Leaflet tekrar hesaplasın
  if (leafletMap) setTimeout(() => leafletMap.invalidateSize(), 220);
}



$("#prevBtn").addEventListener("click", () => goTo(current - 1));
$("#nextBtn").addEventListener("click", () => goTo(current + 1));

renderDots();
setInterval(() => goTo(current + 1), 4500);

// ===== Stats Counter (on view) =====
const counters = $$(".stat__num");
let counted = false;

const io = new IntersectionObserver((entries) => {
  entries.forEach((e) => {
    if (e.isIntersecting && !counted) {
      counted = true;
      counters.forEach((el) => animateCount(el));
    }
  });
}, { threshold: 0.35 });

if (counters[0]) io.observe(counters[0]);

function animateCount(el) {
  const target = Number(el.dataset.count || "0");
  const duration = 900;
  const start = performance.now();

  function step(now) {
    const p = Math.min(1, (now - start) / duration);
    const val = Math.round(target * p);
    el.textContent = String(val);
    if (p < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

// ===== Contact Form (demo) =====
const form = $("#contactForm");
const formNote = $("#formNote");

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(form).entries());

  if (!isValidEmail(data.email)) {
    formNote.textContent = "Lütfen geçerli bir e-posta gir.";
    return;
  }

  formNote.textContent = "Mesaj alındı (demo). Backend bağlayınca mail/CRM'e düşer.";
  form.reset();
});

// ===== Newsletter (footer + popup) =====
const newsletterBtn = $("#newsletterBtn");
const newsletterEmail = $("#newsletterEmail");
const newsletterNote = $("#newsletterNote");

newsletterBtn.addEventListener("click", () => {
  const email = newsletterEmail.value.trim();
  if (!isValidEmail(email)) {
    newsletterNote.textContent = "Geçerli bir e-posta gir.";
    return;
  }
  newsletterNote.textContent = "Kaydoldun (demo).";
  newsletterEmail.value = "";
});

// Popup logic
const modal = $("#modal");
const modalBackdrop = $("#modalBackdrop");
const modalClose = $("#modalClose");
const modalEmail = $("#modalEmail");
const modalJoin = $("#modalJoin");
const modalNote = $("#modalNote");

function openModal() { modal.classList.add("open"); }
function closeModal() { modal.classList.remove("open"); }

modalBackdrop.addEventListener("click", closeModal);
modalClose.addEventListener("click", closeModal);

modalJoin.addEventListener("click", () => {
  const email = modalEmail.value.trim();
  if (!isValidEmail(email)) {
    modalNote.textContent = "Geçerli bir e-posta gir.";
    return;
  }
  modalNote.textContent = "Kaydoldun (demo).";
  modalEmail.value = "";
});

// Show popup once per session after 8s
const seen = sessionStorage.getItem("newsletter_seen");
if (!seen) {
  setTimeout(() => {
    openModal();
    sessionStorage.setItem("newsletter_seen", "1");
  }, 8000);
}

// ===== Sticky header shadow on scroll =====
const header = $("#header");
window.addEventListener("scroll", () => {
  if (window.scrollY > 8) header.style.boxShadow = "0 10px 25px rgba(2,6,23,.06)";
  else header.style.boxShadow = "none";
});

// ===== Tasks (Duolingo-like / TOGGLE) =====
const taskCards = document.querySelectorAll(".task");

function getDoneTasks() {
  return JSON.parse(localStorage.getItem("sude_done_tasks") || "{}");
}

function setDoneTasks(done) {
  localStorage.setItem("sude_done_tasks", JSON.stringify(done));
}

function loadTasks() {
  const done = getDoneTasks();

  taskCards.forEach(card => {
    const id = card.dataset.id;
    const btn = card.querySelector(".task__btn");

    if (done[id]) {
      card.classList.add("completed");
      if (btn) btn.textContent = "Tamamlandı ✔";
    } else {
      card.classList.remove("completed");
      if (btn) btn.textContent = "Tamamladım";
    }
  });
}

taskCards.forEach(card => {
  const btn = card.querySelector(".task__btn");
  if (!btn) return;

  btn.addEventListener("click", () => {
    const id = card.dataset.id;
    const done = getDoneTasks();

    if (card.classList.contains("completed")) {
      // 🔁 GERİ AL (Tamamlanmadı)
      card.classList.remove("completed");
      btn.textContent = "Tamamladım";
      delete done[id];
    } else {
      // ✅ TAMAMLA
      card.classList.add("completed");
      btn.textContent = "Tamamlandı ✔";
      done[id] = true;
    }

    setDoneTasks(done);
  });
});

loadTasks();

// ===== Show More / Less (Tasks) =====
const toggleBtn = document.getElementById("toggleTasksBtn");
const allTasks = Array.from(document.querySelectorAll(".task"));

let expanded = false;

function applyTaskVisibility() {
  allTasks.forEach((card, index) => {
    if (index < 3) {
      card.classList.remove("hidden-task");
    } else {
      card.classList.toggle("hidden-task", !expanded);
    }
  });

  if (toggleBtn) {
    toggleBtn.textContent = expanded ? "Daha Az" : "Daha Fazla";
  }
}

// İlk yüklemede uygula
applyTaskVisibility();

if (toggleBtn) {
  toggleBtn.addEventListener("click", () => {
    expanded = !expanded;
    applyTaskVisibility();
  });
}

const tips = [
  "Diş fırçalarken musluğu açık bırakmak, dakikada 6–10 litre suyun boşa akmasına neden olur. Bu, bir insanın günlük içme suyundan daha fazladır.",
  "Sadece 1 damla saniyede akan bir musluk, yılda 15.000 litreden fazla su kaybına yol açar.",
  "Küçük görünen bireysel tasarruflar, şehir ölçeğinde düşünüldüğünde baraj seviyelerini belirleyecek kadar etkili olabilir.",
  "Su sıkıntısı yaşayan ülkelerde ilk etkilenen alan genellikle gıda üretimi olur — bu da fiyat artışlarını tetikler.",
  "Su tasarrufu yapmak, “az kullanmak” değil; doğru zamanda, doğru miktarda kullanmaktır.",
  "Tarım, dünya genelinde kullanılan tatlı suyun yaklaşık %70’ini tüketir, Bu yüzden küçük tasarruflar bile büyük fark yaratır."
];

let idx = 0;
const t = document.getElementById("thinkText");

setInterval(() => {
  if (!t) return;
  idx = (idx + 1) % tips.length;
  t.textContent = tips[idx];
}, 8000);

document.addEventListener("DOMContentLoaded", () => {
  const el = (id) => document.getElementById(id);

  const fields = ["cropType","plantingDate","irrigationMethod","heterogeneity","waterToday","waterUnit"];

  function loadFarm(){
    const data = JSON.parse(localStorage.getItem("sude_farm") || "{}");
    fields.forEach(k => { if (el(k) && data[k] != null) el(k).value = data[k]; });
  }

  function saveFarm(){
    const data = {};
    fields.forEach(k => data[k] = el(k)?.value || "");
    localStorage.setItem("sude_farm", JSON.stringify(data));
    if (el("farmNote")) el("farmNote").textContent = "✅ Kaydedildi";
    setTimeout(()=>{ if (el("farmNote")) el("farmNote").textContent = ""; }, 2000);
  }

  function clearFarm(){
    localStorage.removeItem("sude_farm");
    fields.forEach(k => { if (el(k)) el(k).value = ""; });
    if (el("farmNote")) el("farmNote").textContent = "🧹 Temizlendi";
    setTimeout(()=>{ if (el("farmNote")) el("farmNote").textContent = ""; }, 2000);
  }

  el("saveFarmBtn")?.addEventListener("click", saveFarm);
  el("clearFarmBtn")?.addEventListener("click", clearFarm);

  loadFarm();
});
