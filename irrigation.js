/* irrigation.js — SuDe sulama öneri motoru (yaklaşık)
   ET0 (FAO56-PM approx) -> ETc -> su dengesi -> risk -> öneri
*/

(function () {
    const el = (id) => document.getElementById(id);
  
    // ---- Kc tabloları (basitleştirilmiş) ----
    // FAO56'a yakın bir yaklaşım; gerçek Kc bölge/çeşit/iklimle değişir.
    const KC_DB = {
      "Buğday":   { ini: 0.30, mid: 1.15, end: 0.40, Lini: 20, Ldev: 30, Lmid: 40, Llate: 30 },
      "Mısır":    { ini: 0.30, mid: 1.20, end: 0.60, Lini: 20, Ldev: 30, Lmid: 40, Llate: 30 },
      "Pamuk":    { ini: 0.35, mid: 1.15, end: 0.65, Lini: 25, Ldev: 35, Lmid: 45, Llate: 30 },
      "Ayçiçeği": { ini: 0.35, mid: 1.10, end: 0.50, Lini: 20, Ldev: 30, Lmid: 40, Llate: 30 },
      "Domates":  { ini: 0.45, mid: 1.15, end: 0.80, Lini: 25, Ldev: 30, Lmid: 35, Llate: 25 },
      "Patates":  { ini: 0.45, mid: 1.15, end: 0.75, Lini: 25, Ldev: 30, Lmid: 35, Llate: 25 },
      "Diğer":    { ini: 0.35, mid: 1.10, end: 0.60, Lini: 20, Ldev: 30, Lmid: 40, Llate: 30 },
      "":         { ini: 0.35, mid: 1.10, end: 0.60, Lini: 20, Ldev: 30, Lmid: 40, Llate: 30 }
    };
  
    // Sulama verimi (gross hesap için)
    const EFF = { "Damla": 0.90, "Yağmurlama": 0.75, "Salma": 0.60, "Center Pivot": 0.80, "Diğer": 0.70, "": 0.75 };
  
    // Arazi heterojenliği güvenlik katsayısı (yüksekse biraz daha “pay bırak”)
    const HET_FACTOR = {
      "Düşük (toprak/egim benzer)": 1.00,
      "Orta (kısmi farklılık)":    1.08,
      "Yüksek (toprak/egim çok farklı)": 1.15,
      "": 1.08
    };
  
    // Toprak su tutma kapasitesi için basit varsayımlar (mm / m kök derinliği)
    // Detaylı toprak yoksa bunu kullanacağız.
    // Bu değerler “TAW per meter” gibi düşün.
    const TAW_PER_M = {
      low:  110, // düşük tutan / kumlu
      mid:  150, // orta / tınlı
      high: 190  // yüksek / killi-tınlı
    };
  
    // Heterojenliği ayrıca “TAW düşürür” gibi de ele alıyoruz (yüksek heterojen = etkin kapasite daha düşük)
    const TAW_HET_MULT = {
      "Düşük (toprak/egim benzer)": 1.00,
      "Orta (kısmi farklılık)":    0.92,
      "Yüksek (toprak/egim çok farklı)": 0.85,
      "": 0.92
    };
  
    function daysSince(dateStr) {
      if (!dateStr) return null;
      const d = new Date(dateStr + "T00:00:00");
      if (Number.isNaN(d.getTime())) return null;
      const now = new Date();
      const diff = now.getTime() - d.getTime();
      return Math.floor(diff / (1000 * 60 * 60 * 24));
    }
  
    function kcFromStage(crop, plantingDateStr) {
      const cfg = KC_DB[crop] || KC_DB["Diğer"];
      const d = daysSince(plantingDateStr);
      if (d == null || d < 0) return { kc: cfg.ini, stage: "Başlangıç" };
  
      const { ini, mid, end, Lini, Ldev, Lmid, Llate } = cfg;
      const a = Lini;
      const b = Lini + Ldev;
      const c = Lini + Ldev + Lmid;
      const e = Lini + Ldev + Lmid + Llate;
  
      if (d <= a) return { kc: ini, stage: "Başlangıç" };
  
      if (d <= b) {
        // ini -> mid linear
        const f = (d - a) / (b - a);
        return { kc: ini + (mid - ini) * f, stage: "Gelişme" };
      }
  
      if (d <= c) return { kc: mid, stage: "Orta" };
  
      if (d <= e) {
        // mid -> end linear
        const f = (d - c) / (e - c);
        return { kc: mid + (end - mid) * f, stage: "Son" };
      }
  
      return { kc: end, stage: "Hasat Sonu" };
    }
  
    // ---- ET0: FAO56 Penman–Monteith approx (daily) ----
    // Gerekli: Tmax, Tmin, RHmean, u10max, Rs_sum (MJ/m²/day)
    // Basınç yok -> 101.3 kPa varsayım (deniz seviyesi). Yeterince iyi demo/uygulama başlangıcı.
    function et0_fao56_daily(tmax, tmin, rhMean, u10, rsMJ) {
      if ([tmax, tmin, rhMean, u10, rsMJ].some(v => v == null || !Number.isFinite(Number(v)))) return null;
  
      tmax = Number(tmax);
      tmin = Number(tmin);
      rhMean = Number(rhMean);
      u10 = Number(u10);
      rsMJ = Number(rsMJ);
  
      const tmean = (tmax + tmin) / 2;
  
      // saturation vapour pressure (kPa)
      const es_tmax = 0.6108 * Math.exp((17.27 * tmax) / (tmax + 237.3));
      const es_tmin = 0.6108 * Math.exp((17.27 * tmin) / (tmin + 237.3));
      const es = (es_tmax + es_tmin) / 2;
  
      // actual vapour pressure from RHmean
      const ea = es * (rhMean / 100);
  
      // slope of vapour pressure curve (kPa/°C)
      const delta = (4098 * (0.6108 * Math.exp((17.27 * tmean) / (tmean + 237.3)))) / Math.pow(tmean + 237.3, 2);
  
      // psychrometric constant gamma (kPa/°C) using P≈101.3 kPa
      const P = 101.3;
      const gamma = 0.000665 * P;
  
      // wind speed at 2m from 10m
      const u2 = u10 * (4.87 / Math.log(67.8 * 10 - 5.42));
  
      // Net radiation approx:
      // Rns = (1 - albedo) * Rs
      const albedo = 0.23;
      const Rns = (1 - albedo) * rsMJ;
  
      // Longwave net radiation (Rnl) needs cloudiness/ea; we approximate with a modest fraction
      // This is the biggest approximation here. Good enough for “risk + öneri” başlangıcı.
      const Rnl = 0.10 * rsMJ; // simple proxy
      const Rn = Math.max(0, Rns - Rnl);
  
      // Soil heat flux G ~ 0 for daily
      const G = 0;
  
      // FAO56 PM (mm/day)
      const num = 0.408 * delta * (Rn - G) + gamma * (900 / (tmean + 273)) * u2 * (es - ea);
      const den = delta + gamma * (1 + 0.34 * u2);
      const et0 = num / den;
  
      return Math.max(0, et0);
    }
  
    function effectiveRain_mm(rain) {
      // Basit “etkin yağış” yaklaşımı: küçük yağışın çoğu etkindir, büyükte kayıp olur.
      // İstersen bunu daha gelişmiş yaparız.
      rain = Number(rain || 0);
      if (rain <= 0) return 0;
      if (rain <= 10) return rain * 0.9;
      if (rain <= 30) return rain * 0.75;
      return rain * 0.6;
    }
  
    function irrigationToMm(value, unit) {
      const x = Number(value || 0);
      if (!Number.isFinite(x) || x < 0) return 0;
      if (unit === "mm") return x;
      // L ve m3 için arazi alanı lazım (hektar/dönüm) — yoksa mm'e çeviremeyiz.
      // Şimdilik 0 döndürüyoruz ve not düşüyoruz.
      return null;
    }
  
    // Toprak su dengesi: Dr = Dr_prev + ETc - Pe - I
    // Başlangıç Dr_prev: 0 kabul (dolu) veya localStorage'dan devam
    function loadDepletion() {
      const raw = localStorage.getItem("sude_depletion_mm");
      const n = Number(raw);
      return Number.isFinite(n) ? n : 0;
    }
    function saveDepletion(mm) {
      localStorage.setItem("sude_depletion_mm", String(mm));
    }
  
    function riskColor(depl, RAW, TAW) {
      // Yeşil: depl <= 0.6*RAW
      // Sarı: 0.6*RAW < depl <= RAW
      // Kırmızı: depl > RAW
      if (TAW <= 0) return { label: "—", color: "#e2e8f0", text: "#0f172a" };
      if (depl <= 0.6 * RAW) return { label: "Yeşil", color: "rgba(34,197,94,.18)", text: "#166534" };
      if (depl <= RAW) return { label: "Sarı",  color: "rgba(234,179,8,.18)", text: "#854d0e" };
      return { label: "Kırmızı", color: "rgba(239,68,68,.18)", text: "#991b1b" };
    }
  
    function setBadge(r) {
      const b = el("riskBadge");
      if (!b) return;
      b.textContent = "Risk: " + r.label;
      b.style.background = r.color;
      b.style.color = r.text;
      b.style.borderColor = "rgba(2,6,23,.10)";
    }
  
    function readFarmInputs() {
      return {
        crop: el("cropType")?.value || "",
        plantingDate: el("plantingDate")?.value || "",
        method: el("irrigationMethod")?.value || "",
        heterogeneity: el("heterogeneity")?.value || "",
        waterToday: el("waterToday")?.value || "",
        waterUnit: el("waterUnit")?.value || "mm"
      };
    }
  
    // Weather: weather.js çalıştıysa, değerleri localStorage'a da yazmak istersen ekleriz.
    // Şimdilik: UI'deki değerleri değil, weather.js'in sakladığı veriyi yok.
    // Çözüm: weather.js içine bir satır ekle: localStorage.setItem("sude_weather_today", JSON.stringify(w));
    function loadWeatherToday() {
      try {
        return JSON.parse(localStorage.getItem("sude_weather_today") || "null");
      } catch {
        return null;
      }
    }
  
    function fmt(n, unit="") {
      if (n == null || !Number.isFinite(n)) return "—";
      return (Math.round(n * 10) / 10) + (unit ? " " + unit : "");
    }
  
    function computeAndRender() {
      const w = loadWeatherToday();
      const note = el("rNote");
  
      if (!w) {
        if (note) note.textContent = "Hava durumu verisi yok. Önce konum yazıp 'Getir' bas (weather.js, localStorage’a yazmalı).";
        return;
      }
  
      const f = readFarmInputs();
  
      const { kc, stage } = kcFromStage(f.crop || "Diğer", f.plantingDate);
  
      // ET0 daily
      const et0 = et0_fao56_daily(w.tmax, w.tmin, w.rhMean, w.windMax10, w.rsSum);
      const etc = et0 != null ? et0 * kc : null;
  
      // rain effective
      const pe = effectiveRain_mm(w.rain);
  
      // irrigation today (mm)
      const irrMm = irrigationToMm(f.waterToday, f.waterUnit);
      let irrNote = "";
      let I = 0;
  
      if (irrMm == null) {
        irrNote = "Bugün sulama birimi L/m³ ise, mm’e çevirmek için tarla alanı lazım (dönüm/hektar). Şimdilik sulama 0 sayıldı.";
        I = 0;
      } else {
        I = irrMm;
      }
  
      // Soil water capacity assumptions:
      // Heterojenlik arttıkça etkin kapasite düşüyor.
      // TAW = TAW_per_m * rootDepth(m)
      // rootDepth basit varsayım: damla/bitki ortalaması 0.6m; mısır 0.8; buğday 0.6; pamuk 0.9; sebze 0.5
      let Zr = 0.6;
      const crop = f.crop;
      if (crop === "Mısır") Zr = 0.8;
      else if (crop === "Pamuk") Zr = 0.9;
      else if (crop === "Domates") Zr = 0.5;
      else if (crop === "Patates") Zr = 0.5;
  
      // Base TAW choose mid
      const tawBase = TAW_PER_M.mid * Zr;
      const tawEff = tawBase * (TAW_HET_MULT[f.heterogeneity] ?? 0.92);
  
      // p (allowed depletion fraction) simplified by crop stage
      // Early stage: more sensitive -> lower p
      let p = 0.45;
      if (stage === "Başlangıç") p = 0.35;
      else if (stage === "Gelişme") p = 0.45;
      else if (stage === "Orta") p = 0.55;
      else if (stage === "Son") p = 0.50;
  
      const RAW = p * tawEff;
  
      // Water balance: depletion
      let Dr = loadDepletion(); // mm
      if (etc != null) {
        Dr = Dr + etc - pe - I;
      }
      Dr = Math.max(0, Math.min(Dr, tawEff)); // clamp
      saveDepletion(Dr);
  
      // heterogeneity factor for recommendation (safety)
      const hetFactor = HET_FACTOR[f.heterogeneity] ?? 1.08;
  
      // recommendation: if Dr > 0.6*RAW -> irrigate to bring Dr down near 0.2*TAW
      const target = 0.20 * tawEff;
      let netRec = 0;
      if (Dr > 0.6 * RAW) {
        netRec = Math.max(0, Dr - target);
      } else {
        netRec = 0;
      }
  
      // apply heterogeneity safety and irrigation efficiency
      const eff = EFF[f.method] ?? 0.75;
      const grossRec = netRec > 0 ? (netRec * hetFactor) / eff : 0;
  
      // risk
      const r = riskColor(Dr, RAW, tawEff);
      setBadge(r);
  
      // render
      el("rET0").textContent = fmt(et0, "mm/gün");
      el("rKc").textContent = (Math.round(kc * 100) / 100) + ` (${stage})`;
      el("rETc").textContent = fmt(etc, "mm/gün");
      el("rRainEff").textContent = fmt(pe, "mm");
      el("rIrr").textContent = irrMm == null ? "—" : fmt(I, "mm");
      el("rDepl").textContent = fmt(Dr, "mm");
  
      el("rRec").textContent = grossRec > 0 ? fmt(grossRec, "mm") : "Bugün sulama gerekmiyor";
  
      if (note) {
        note.textContent =
          (irrNote ? irrNote + " " : "") +
          `Varsayımlar: TAW≈${Math.round(tawEff)}mm, RAW≈${Math.round(RAW)}mm, verim=${Math.round(eff*100)}%. (Bu hesap başlangıç/demodur.)`;
      }
    }
  
    // weather.js “Getir” sonrası localStorage’a hava verisini yazsın diye:
    // weather.js içinde renderWeather’dan sonra ekle: localStorage.setItem("sude_weather_today", JSON.stringify(w));
    // Biz burada butona basılınca da hesaplayalım.
    document.addEventListener("DOMContentLoaded", () => {
      // Kaydet butonuna bastıkça hesapla
      el("saveFarmBtn")?.addEventListener("click", () => setTimeout(computeAndRender, 50));
      el("locBtn")?.addEventListener("click", () => setTimeout(computeAndRender, 1200)); // hava gelince
  
      // Sayfa açılınca da dene
      setTimeout(computeAndRender, 800);
    });
  
    // Dışarıdan çağırmak istersen:
    window.sudeCompute = computeAndRender;
  })();
  