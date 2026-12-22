/**
 * weatherApi.js
 * Detecção automática de localização por IP (ipwho.is) -> último local salvo -> Manaus, AM
 * e previsão em tempo real via Open-Meteo (gratuita, sem chave de API) com cache resiliente.
 */
(function (global) {
  const DEFAULT_COORDS = {
    name: "Manaus",
    country: "BR",
    lat: -3.119,
    lon: -60.0217,
    source: "default",
  };

  const CACHE_KEY = "weather_dressup_last_weather_v2";
  const AUTO_LOC_KEY = "weather_dressup_auto_location_v1";
  const GEO_CACHE_KEY = "weather_dressup_geo_cache_v1";
  const MAX_GEO_CACHE_ENTRIES = 20;

  let sessionLocation = null;

  /**
   * Fetch com timeout via AbortController e tratamento explícito de erro de rede/HTTP/JSON.
   */
  async function fetchJsonWithTimeout(url, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs || 9000);
    try {
      let res;
      try {
        res = await fetch(url, {
          signal: controller.signal,
          cache: "no-store",
          credentials: "omit",
          referrerPolicy: "no-referrer",
        });
      } catch (err) {
        throw new Error(err && err.name === "AbortError" ? "Timeout de rede" : "Falha de rede");
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      if (text.length > 500000) throw new Error("Resposta grande demais");
      let data;
      try {
        data = JSON.parse(text);
      } catch (_) {
        throw new Error("JSON inválido");
      }
      if (!data || typeof data !== "object") throw new Error("JSON inesperado");
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  function loadJson(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function saveJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {
      // Ignora erros de quota/storage em ambientes restritos
    }
  }

  const CONTROL_CHARS = /[\u0000-\u001F\u007F-\u009F<>]/g;
  const VALID_SCENES = ["sunny", "partly_cloudy", "cloudy", "rain", "storm", "windy", "cool", "sunset"];

  function sanitizeText(value, maxLen) {
    if (typeof value !== "string") return "";
    return value.replace(CONTROL_CHARS, "").replace(/\s+/g, " ").trim().slice(0, maxLen || 60);
  }

  function sanitizeCountry(value) {
    const v = typeof value === "string" ? value.trim().toUpperCase() : "";
    return /^[A-Z]{2}$/.test(v) ? v : "";
  }

  function toNumberInRange(value, min, max) {
    const n =
      typeof value === "number"
        ? value
        : typeof value === "string" && value.trim() !== ""
          ? Number(value)
          : NaN;
    return Number.isFinite(n) && n >= min && n <= max ? n : null;
  }

  function sanitizeLocation(raw, source) {
    if (!raw || typeof raw !== "object") return null;
    const lat = toNumberInRange(raw.lat, -90, 90);
    const lon = toNumberInRange(raw.lon, -180, 180);
    if (lat === null || lon === null) return null;
    return {
      name: sanitizeText(raw.name, 40) || DEFAULT_COORDS.name,
      country: sanitizeCountry(raw.country),
      lat,
      lon,
      source: source || sanitizeText(raw.source, 20) || "cache",
      savedAt: toNumberInRange(raw.savedAt, 0, 8.64e15) || undefined,
    };
  }

  function formatCacheTime(iso) {
    const d = new Date(typeof iso === "string" ? iso : NaN);
    if (Number.isNaN(d.getTime())) return "--:--";
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }

  /**
   * Mapeia códigos WMO da Open-Meteo para descrição em português e cena visual.
   */
  function mapWmoCode(code, isDay, windSpeed) {
    const isWindy = windSpeed >= 24;

    if (code === 0) {
      return {
        label: isDay ? "Céu limpo" : "Noite estrelada",
        scene: isWindy && isDay ? "windy" : "sunny",
        rainLevel: 0,
        icon: isDay ? "☀" : "☾",
      };
    }
    if (code === 1 || code === 2) {
      return {
        label: code === 1 ? "Predominantemente limpo" : "Parcialmente nublado",
        scene: isWindy && isDay ? "windy" : "partly_cloudy",
        rainLevel: 0,
        icon: isDay ? "⛅" : "☁",
      };
    }
    if (code === 3) {
      return {
        label: "Nublado",
        scene: "cloudy",
        rainLevel: 0,
        icon: "☁",
      };
    }
    if (code === 45 || code === 48) {
      return {
        label: "Neblina leve",
        scene: "cloudy",
        rainLevel: 0,
        icon: "🌫",
      };
    }
    if (code >= 51 && code <= 57) {
      return {
        label: "Garoa fina",
        scene: "rain",
        rainLevel: 1,
        icon: "🌦",
      };
    }
    if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
      const heavy = code === 65 || code === 82;
      return {
        label: heavy ? "Chuva forte" : "Chuva",
        scene: "rain",
        rainLevel: heavy ? 3 : 2,
        icon: "🌧",
      };
    }
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
      return {
        label: code === 75 || code === 86 ? "Neve intensa" : "Neve leve",
        scene: "cool",
        rainLevel: 0,
        icon: "❄",
      };
    }
    if (code >= 95 && code <= 99) {
      return {
        label: "Tempestade com raios",
        scene: "storm",
        rainLevel: 3,
        icon: "⛈",
      };
    }
    return {
      label: "Tempo variável",
      scene: "partly_cloudy",
      rainLevel: 0,
      icon: "🌤",
    };
  }

  /**
   * Detecção automática por IP (ipwho.is · HTTPS · sem API key · CORS liberado).
   * Método principal: o navegador embutido do Wallpaper Engine ignora o popup de geolocalização.
   */
  async function detectLocationByIp() {
    try {
      const data = await fetchJsonWithTimeout("https://ipwho.is/", 6000);
      if (data.success === false) return null;
      return sanitizeLocation(
        {
          name: sanitizeText(data.city, 40) || sanitizeText(data.region, 40),
          country: data.country_code,
          lat: data.latitude,
          lon: data.longitude,
        },
        "ip"
      );
    } catch (_) {
      // Sem resposta da API de IP -> fallback seguro
    }
    return null;
  }

  const FORBIDDEN_KEYS = new Set(["__proto__", "prototype", "constructor"]);

  /**
   * Geocodificação opcional caso o usuário informe uma cidade fixa na barra lateral do Wallpaper Engine.
   */
  async function geocodeCity(cityName) {
    const clean = sanitizeText(cityName, 60);
    if (!clean) return null;

    const key = clean.toLowerCase();
    if (FORBIDDEN_KEYS.has(key)) return null;

    const rawCache = loadJson(GEO_CACHE_KEY);
    const cache = Object.create(null);
    if (rawCache && typeof rawCache === "object" && !Array.isArray(rawCache)) {
      for (const k of Object.keys(rawCache)) {
        if (!FORBIDDEN_KEYS.has(k)) {
          cache[k] = rawCache[k];
        }
      }
    }

    const hit = Object.prototype.hasOwnProperty.call(cache, key)
      ? sanitizeLocation(cache[key], "manual_property")
      : null;
    if (hit) return hit;

    const url =
      "https://geocoding-api.open-meteo.com/v1/search?name=" +
      encodeURIComponent(clean) +
      "&count=1&language=pt&format=json";

    const data = await fetchJsonWithTimeout(url, 8000);
    if (!Array.isArray(data.results) || !data.results.length) {
      throw new Error("Cidade não encontrada");
    }

    const r = data.results[0];
    const resolved = sanitizeLocation(
      {
        name: r.name,
        country: r.country_code,
        lat: r.latitude,
        lon: r.longitude,
      },
      "manual_property"
    );
    if (!resolved) {
      throw new Error("Coordenadas inválidas");
    }

    const keys = Object.keys(cache);
    if (keys.length >= MAX_GEO_CACHE_ENTRIES) {
      delete cache[keys[0]];
    }
    cache[key] = resolved;
    saveJson(GEO_CACHE_KEY, cache);
    return resolved;
  }

  /**
   * Resolve automaticamente a localização:
   * Cidade fixa opcional (Wallpaper Engine) -> IP (ipwho.is) -> último local salvo -> Manaus, AM.
   * O IP é consultado a cada carregamento da página; refreshes de 30 min reutilizam a sessão.
   */
  async function resolveLocation(optionalCityOverride, forceRedetect) {
    const cleanOverride = sanitizeText(optionalCityOverride, 60);
    if (cleanOverride) {
      try {
        const manual = await geocodeCity(cleanOverride);
        if (manual) return manual;
      } catch (_) {
        // Override inválido -> segue para detecção automática por IP
      }
    }

    if (!forceRedetect && sessionLocation) {
      return sessionLocation;
    }

    // 1. Detecção automática por IP
    const ipLoc = await detectLocationByIp();
    if (ipLoc) {
      sessionLocation = { ...ipLoc, savedAt: Date.now() };
      saveJson(AUTO_LOC_KEY, sessionLocation);
      return sessionLocation;
    }

    // 2. Último local salvo no localStorage
    const saved = sanitizeLocation(loadJson(AUTO_LOC_KEY), "cache");
    if (saved) {
      sessionLocation = saved;
      return saved;
    }

    // 3. Manaus, AM
    sessionLocation = DEFAULT_COORDS;
    return DEFAULT_COORDS;
  }

  /**
   * Extrai a hora local da cidade (0–23) diretamente do timestamp ISO da Open-Meteo.
   */
  function extractLocalHour(isoLocalTime) {
    if (typeof isoLocalTime === "string" && isoLocalTime.length >= 13) {
      const parsed = parseInt(isoLocalTime.slice(11, 13), 10);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 23) {
        return parsed;
      }
    }
    return new Date().getHours();
  }

  function buildOfflineFallback(location) {
    const hour = new Date().getHours();
    const isDay = hour >= 6 && hour < 18;
    return {
      city: location?.name || DEFAULT_COORDS.name,
      country: location?.country || DEFAULT_COORDS.country,
      temp: 28,
      feelsLike: 31,
      minTemp: 24,
      maxTemp: 31,
      humidity: 78,
      rainChance: 35,
      windSpeed: 12,
      uvIndex: isDay ? 6 : 0,
      isDay,
      localHour: hour,
      condition: isDay ? "Sol entre nuvens" : "Noite estrelada",
      scene: isDay ? "partly_cloudy" : "sunny",
      rainLevel: 0,
      icon: isDay ? "⛅" : "☾",
      fromCache: true,
      stale: true,
      notice: "Modo offline",
      updatedAt: new Date().toISOString(),
    };
  }

  /**
   * Valida schema e normaliza resposta da Open-Meteo antes de atualizar estado/DOM.
   */
  function normalizeForecast(data, location) {
    const cur = data && data.current && typeof data.current === "object" ? data.current : null;
    if (!cur) throw new Error("Schema inválido: current ausente");

    const tempRaw = toNumberInRange(cur.temperature_2m, -90, 60);
    const codeRaw = toNumberInRange(cur.weather_code, 0, 99);
    if (tempRaw === null || codeRaw === null) throw new Error("Schema inválido");

    const daily = data.daily && typeof data.daily === "object" ? data.daily : {};
    const hourly = data.hourly && typeof data.hourly === "object" ? data.hourly : {};
    const curTime = typeof cur.time === "string" ? cur.time : "";
    const localHour = extractLocalHour(curTime);

    let hourIdx = localHour;
    if (Array.isArray(hourly.time) && curTime) {
      const prefix = curTime.slice(0, 13);
      const found = hourly.time.findIndex((t) => typeof t === "string" && t.startsWith(prefix));
      if (found >= 0) hourIdx = found;
    }

    let rainChance = 0;
    if (Array.isArray(hourly.precipitation_probability)) {
      const windowSlice = hourly.precipitation_probability.slice(hourIdx, hourIdx + 4);
      const numeric = windowSlice
        .map((n) => toNumberInRange(n, 0, 100))
        .filter((n) => n !== null);
      if (numeric.length) {
        rainChance = Math.max(...numeric);
      }
    }
    if (!rainChance && Array.isArray(daily.precipitation_probability_max)) {
      rainChance = toNumberInRange(daily.precipitation_probability_max[0], 0, 100) || 0;
    }

    const uvIndex = Array.isArray(hourly.uv_index)
      ? toNumberInRange(hourly.uv_index[hourIdx], 0, 20) || 0
      : 0;

    const isDay = toNumberInRange(cur.is_day, 0, 1) === 1;
    const windSpeed = Math.round(toNumberInRange(cur.wind_speed_10m, 0, 300) ?? 0);
    const temp = Math.round(tempRaw);
    const feelsLike = Math.round(toNumberInRange(cur.apparent_temperature, -90, 70) ?? temp);
    const humidity = Math.round(toNumberInRange(cur.relative_humidity_2m, 0, 100) ?? 70);
    const minDaily = Array.isArray(daily.temperature_2m_min)
      ? toNumberInRange(daily.temperature_2m_min[0], -90, 60)
      : null;
    const maxDaily = Array.isArray(daily.temperature_2m_max)
      ? toNumberInRange(daily.temperature_2m_max[0], -90, 60)
      : null;

    const wmo = mapWmoCode(Math.round(codeRaw), isDay, windSpeed);

    let scene = wmo.scene;
    if (!wmo.rainLevel && isDay && feelsLike <= 20 && scene !== "cloudy") {
      scene = "cool";
    }
    if (isDay && localHour === 17 && wmo.rainLevel === 0 && (scene === "sunny" || scene === "partly_cloudy")) {
      scene = "sunset";
    }

    return {
      city: location.name,
      country: location.country,
      temp,
      feelsLike,
      minTemp: Math.round(minDaily ?? temp - 3),
      maxTemp: Math.round(maxDaily ?? temp + 3),
      humidity,
      rainChance: Math.round(rainChance),
      windSpeed,
      uvIndex,
      isDay,
      localHour,
      condition: wmo.label,
      scene,
      rainLevel: wmo.rainLevel,
      icon: wmo.icon,
      fromCache: false,
      updatedAt: new Date().toISOString(),
    };
  }

  function sanitizeCachedWeather(raw) {
    if (!raw || typeof raw !== "object") return null;
    const t = toNumberInRange(raw.temp, -90, 60);
    if (t === null) return null;
    const temp = Math.round(t);
    const num = (v, min, max, fb) => {
      const n = toNumberInRange(v, min, max);
      return n === null ? fb : Math.round(n);
    };
    return {
      city: sanitizeText(raw.city, 40) || DEFAULT_COORDS.name,
      country: sanitizeCountry(raw.country),
      temp,
      feelsLike: num(raw.feelsLike, -90, 70, temp),
      minTemp: num(raw.minTemp, -90, 60, temp - 3),
      maxTemp: num(raw.maxTemp, -90, 60, temp + 3),
      humidity: num(raw.humidity, 0, 100, 70),
      rainChance: num(raw.rainChance, 0, 100, 0),
      windSpeed: num(raw.windSpeed, 0, 300, 0),
      uvIndex: toNumberInRange(raw.uvIndex, 0, 20) || 0,
      isDay: raw.isDay === true,
      localHour: num(raw.localHour, 0, 23, new Date().getHours()),
      condition: sanitizeText(raw.condition, 40) || "Tempo variável",
      scene: VALID_SCENES.includes(raw.scene) ? raw.scene : "partly_cloudy",
      rainLevel: num(raw.rainLevel, 0, 3, 0),
      icon: sanitizeText(raw.icon, 4) || "☀",
      updatedAt:
        typeof raw.updatedAt === "string" && !Number.isNaN(Date.parse(raw.updatedAt))
          ? raw.updatedAt
          : new Date(0).toISOString(),
    };
  }

  /**
   * Consulta previsão real atual + horária (48h para cruzar meia-noite) + diária na Open-Meteo.
   */
  async function fetchRealWeather(optionalCityOverride, options) {
    const location = await resolveLocation(optionalCityOverride, Boolean(options?.forceRedetect));

    const url =
      "https://api.open-meteo.com/v1/forecast" +
      "?latitude=" + location.lat.toFixed(4) +
      "&longitude=" + location.lon.toFixed(4) +
      "&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,weather_code,cloud_cover,wind_speed_10m" +
      "&hourly=precipitation_probability,uv_index" +
      "&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max" +
      "&timezone=auto&forecast_days=2";

    try {
      const data = await fetchJsonWithTimeout(url, 9500);
      const weather = normalizeForecast(data, location);
      saveJson(CACHE_KEY, weather);
      return weather;
    } catch (_) {
      const cached = sanitizeCachedWeather(loadJson(CACHE_KEY));
      if (cached) {
        return {
          ...cached,
          fromCache: true,
          stale: true,
          notice: `Offline · cache ${formatCacheTime(cached.updatedAt)}`,
        };
      }
      return buildOfflineFallback(location);
    }
  }

  function getCachedWeather() {
    const c = sanitizeCachedWeather(loadJson(CACHE_KEY));
    return c
      ? { ...c, fromCache: true, stale: true, notice: `Atualizando · cache ${formatCacheTime(c.updatedAt)}` }
      : null;
  }

  global.WeatherAPI = {
    fetchRealWeather,
    getCachedWeather,
  };
})(window);
