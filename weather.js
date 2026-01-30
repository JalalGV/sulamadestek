/* weather.js — SuDe Hava Durumu (Open-Meteo, API key yok)
   - Konum yaz -> bugünkü: sıcaklık, nem, rüzgar, güneş ışınımı, yağış
   - Ayrı dosya olarak kullan: <script src="weather.js"></script>
*/

(function () {
    const el = (id) => document.getElementById(id);
  
    async function geocodeLocation(name) {
      const url =
        "https://geocoding-api.open-meteo.com/v1/search?name=" +
        encodeURIComponent(name) +
        "&count=1&language=tr&format=json";
  
      const res = await fetch(url);
      if (!res.ok) throw new Error("Konum servisine ulaşılamadı.");
  
      const data = await res.json();
      if (!data.results || data.results.length === 0) {
        throw new Error("Konum bulunamadı. Örn: Konya, TR yaz.");
      }
  
      const r = data.results[0];
      return {
        label:
          r.name +
          (r.admin1 ? " / " + r.admin1 : "") +
          (r.country ? " (" + r.country + ")" : ""),
        lat: r.latitude,
        lon: r.longitude,
        timezone: r.timezone || "auto",
      };
    }
  
    async function fetchTodayWeather(lat, lon, timezone) {
      const url =
        "https://api.open-meteo.com/v1/forecast" +
        `?latitude=${lat}&longitude=${lon}` +
        `&timezone=${encodeURIComponent(timezone || "auto")}` +
        "&current=temperature_2m,windspeed_10m" +
        "&hourly=relativehumidity_2m,shortwave_radiation" +
        "&daily=precipitation_sum";
  
      const res = await fetch(url);
      if (!res.ok) throw new Error("Hava durumu servisine ulaşılamadı.");
      const data = await res.json();
  
      const temp = data.current?.temperature_2m; // °C
      const wind = data.current?.windspeed_10m; // km/h
  
      // Nem & ışınım: "şimdi" saatine en yakın index
      const times = data.hourly?.time || [];
      const nowISO = data.current?.time;
      let idx = times.indexOf(nowISO);
  
      if (idx === -1 && times.length && nowISO) {
        const now = new Date(nowISO).getTime();
        let best = 0,
          bestDiff = Infinity;
        for (let i = 0; i < times.length; i++) {
          const t = new Date(times[i]).getTime();
          const d = Math.abs(t - now);
          if (d < bestDiff) {
            bestDiff = d;
            best = i;
          }
        }
        idx = best;
      }
  
      const hum = data.hourly?.relativehumidity_2m?.[idx]; // %
      const sun = data.hourly?.shortwave_radiation?.[idx]; // W/m²
      const rainToday = data.daily?.precipitation_sum?.[0]; // mm
      const tmax = data.daily?.temperature_2m_max?.[0];
      const tmin = data.daily?.temperature_2m_min?.[0];
      const rain = data.daily?.precipitation_sum?.[0];
      const rsSum = data.daily?.shortwave_radiation_sum?.[0]; // MJ/m²/day (Open-Meteo daily sum)
      const windMax10 = data.daily?.windspeed_10m_max?.[0];
      const rhMean = data.daily?.relativehumidity_2m_mean?.[0];

      return { temp, hum, wind, sun, rainToday, tmax, tmin, rain, rsSum, windMax10, rhMean };

    }
  
    function setText(id, value) {
      const node = el(id);
      if (node) node.textContent = value;
    }
  
    function renderWeather(label, w) {
      setText("weatherStatus", `📍 ${label} • Bugünkü değerler`);
      setText("wTemp", w.temp != null ? `${w.temp} °C` : "—");
      setText("wHum", w.hum != null ? `${w.hum} %` : "—");
      setText("wWind", w.wind != null ? `${w.wind} km/sa` : "—");
      setText("wSun", w.sun != null ? `${w.sun} W/m²` : "—");
      setText("wRain", w.rainToday != null ? `${w.rainToday} mm` : "—");
    }
  
    async function runWeather() {
      const input = el("locInput");
      const status = el("weatherStatus");
      if (!input) return;
  
      const loc = (input.value || "").trim();
      if (!loc) {
        if (status) status.textContent = "Konum yaz (örn. Konya, Selçuklu).";
        return;
      }
  
      try {
        if (status) status.textContent = "Yükleniyor...";
        const geo = await geocodeLocation(loc);
        const w = await fetchTodayWeather(geo.lat, geo.lon, geo.timezone);
        renderWeather(geo.label, w);
        localStorage.setItem("sude_weather_today", JSON.stringify(w));
        localStorage.setItem("sude_location", loc);
      } catch (err) {
        if (status) status.textContent = "Hata: " + (err?.message || err);
      }
    }
  
    document.addEventListener("DOMContentLoaded", () => {
      const btn = el("locBtn");
      const input = el("locInput");
      if (!btn || !input) return;
  
      // Kaydedilmiş konum varsa doldur
      const saved = localStorage.getItem("sude_location");
      if (saved) input.value = saved;
  
      btn.addEventListener("click", runWeather);
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") runWeather();
      });
    });
  })();
  