/**
 * dressUpRules.js
 * Traduz o clima real (temperatura, sensação térmica, umidade, chuva, vento e horário local) em:
 * - ilustração chibi do look sugerido
 * - dicas práticas estruturadas (sem HTML solto) com unidade °C padronizada
 * - badge scrapbook e micro-história de vibe para o cabeçalho
 */
(function (global) {
  // Mini ícones SVG estruturados (sem strings HTML — montados via createElementNS)
  const ICONS = Object.freeze({
    umbrella: [
      ["path", { d: "M2 8.5a6 6 0 0 1 12 0z" }],
      ["path", { d: "M8 8.5v4.2a1.3 1.3 0 0 1-2.6 0" }],
    ],
    hair: [
      ["circle", { cx: "8", cy: "5.5", r: "2.6" }],
      ["path", { d: "M4.5 11.5c1-2.2 6-2.2 7 0" }],
    ],
    coat: [
      ["path", { d: "M5.2 2.8 8 4.5l2.8-1.7 2.7 2.5-1.4 2.3-1-.6V13H4.9V7l-1 .6-1.4-2.3z" }],
      ["path", { d: "M8 4.5V13" }],
    ],
    sun: [
      ["circle", { cx: "8", cy: "8", r: "2.8" }],
      ["path", { d: "M8 2v1.4M8 12.6V14M2 8h1.4M12.6 8H14M3.8 3.8l1 1M11.2 11.2l1 1M12.2 3.8l-1 1M4.8 11.2l-1 1" }],
    ],
    wind: [
      ["path", { d: "M2.5 6.2h7.6a1.6 1.6 0 1 0-1.6-1.6" }],
      ["path", { d: "M2.5 9.8h9.4a1.6 1.6 0 1 1-1.6 1.6" }],
    ],
    sparkle: [
      ["path", { d: "M8 2.2 9.4 6.6 13.8 8 9.4 9.4 8 13.8 6.6 9.4 2.2 8 6.6 6.6z" }],
    ],
    scarf: [
      ["rect", { x: "3.2", y: "4", width: "9.6", height: "3.6", rx: "1.8" }],
      ["path", { d: "M9.6 7.6V13H12V7.6" }],
    ],
    drop: [
      ["path", { d: "M8 2.4C6 5.4 4.2 7.5 4.2 9.7a3.8 3.8 0 0 0 7.6 0C11.8 7.5 10 5.4 8 2.4z" }],
    ],
    moon: [
      ["path", { d: "M11.8 10.6A4.8 4.8 0 0 1 5.4 4.2a4.8 4.8 0 1 0 6.4 6.4z" }],
    ],
  });

  function buildCityVibe(weather) {
    const hour = typeof weather.localHour === "number" ? weather.localHour : new Date().getHours();
    let period = "tarde";
    if (!weather.isDay) {
      period = "noite";
    } else if (hour < 12) {
      period = "manhã";
    } else if (hour >= 17) {
      period = "fim de tarde";
    }

    let vibe = "suave";
    if (weather.scene === "storm") {
      vibe = "com tempestade";
    } else if (weather.rainLevel > 0) {
      vibe = period === "fim de tarde" ? "chuvoso" : "chuvosa";
    } else if (!weather.isDay) {
      vibe = weather.humidity >= 78 ? "abafada" : "estrelada";
    } else if (weather.scene === "sunset") {
      vibe = "dourado";
    } else if (weather.feelsLike >= 32 && weather.humidity >= 72) {
      vibe = period === "fim de tarde" ? "abafado" : "abafada";
    } else if (weather.feelsLike >= 32) {
      vibe = period === "fim de tarde" ? "quente" : "ensolarada";
    } else if (weather.windSpeed >= 24) {
      vibe = period === "fim de tarde" ? "ventoso" : "com brisa forte";
    } else if (weather.feelsLike <= 18) {
      vibe = period === "fim de tarde" ? "fresquinho" : "fresquinha";
    } else if (weather.scene === "cloudy") {
      vibe = period === "fim de tarde" ? "nublado" : "nublada";
    } else {
      vibe = period === "fim de tarde" ? "agradável" : "luminosa";
    }

    return `${weather.city} · ${period} ${vibe}`;
  }

  function buildScrapBadge(weather) {
    if (weather.rainLevel > 0 || weather.rainChance >= 45) {
      return `${weather.rainChance}% chuva`;
    }
    if (weather.humidity >= 78) {
      return `${weather.humidity}% umidade`;
    }
    if (weather.feelsLike <= 18) {
      return `${weather.feelsLike}°C · cozy`;
    }
    if (weather.isDay && weather.uvIndex >= 6) {
      return `UV ${Math.round(weather.uvIndex)} · sol forte`;
    }
    if (weather.windSpeed >= 22) {
      return `${weather.windSpeed} km/h vento`;
    }
    return `${weather.feelsLike}°C sensação`;
  }

  function evaluateWeather(weather) {
    const feels = weather.feelsLike;
    const humidity = weather.humidity;
    const rainChance = weather.rainChance;
    const isRaining = weather.rainLevel > 0;
    const isStorm = weather.scene === "storm" || weather.rainLevel >= 3;
    const wind = weather.windSpeed;
    const isDay = weather.isDay;
    const isSunny = isDay && (weather.scene === "sunny" || weather.uvIndex >= 6);

    const tips = [];

    // Mood do look sugerido
    let mood = "Confortável";
    if (isStorm || (isRaining && weather.rainLevel >= 2 && feels <= 26)) {
      mood = isStorm ? "Proteção total" : "Mood chuvoso";
    } else if (feels >= 30) {
      mood = "Leve & fresquinho";
    } else if (feels >= 24) {
      mood = "Casual & fresco";
    } else if (feels >= 18) {
      mood = "Meia-estação cozy";
    } else {
      mood = "Friozinho cozy";
    }

    // Dicas práticas estruturadas (título + corpo) para renderização segura sem innerHTML
    if (isStorm) {
      tips.push({
        icon: "umbrella",
        title: "Chuva forte e vento:",
        body: "leva guarda-chuva reforçado ou capa e prefira calçado fechado.",
      });
    } else if (isRaining || rainChance >= 55) {
      tips.push({
        icon: "umbrella",
        title: "Leva guarda-chuva!",
        body: isRaining
          ? "Está chovendo agora lá fora."
          : `Chance de chuva em ${rainChance}% nas próximas horas.`,
      });
    } else if (rainChance >= 25) {
      tips.push({
        icon: "umbrella",
        title: "Por garantia:",
        body: `${rainChance}% de chance de chuva — um guarda-chuva compacto na bolsa resolve.`,
      });
    }

    if (humidity >= 80) {
      tips.push({
        icon: "hair",
        title: `Umidade alta (${humidity}%):`,
        body: "vale prender num coque ou caprichar na finalização contra frizz.",
      });
    } else if (humidity >= 75) {
      tips.push({
        icon: "sparkle",
        title: `Ar mais úmido (${humidity}%):`,
        body: "um óleo reparador ou prendedor na bolsa salva o cabelo.",
      });
    } else if (humidity <= 38) {
      tips.push({
        icon: "drop",
        title: `Ar seco (${humidity}%):`,
        body: "hidratação, garrafinha d'água e lip balm por perto.",
      });
    }

    if (feels >= 29) {
      tips.push({
        icon: "coat",
        title: `Sensação de ${feels}°C lá fora:`,
        body: "vai de tecido leve, mas leva um casaquinho pro ar-condicionado.",
      });
    } else if (feels <= 17) {
      tips.push({
        icon: "scarf",
        title: `Friozinho (${feels}°C):`,
        body: "aposta em tricô com casaco ou cachecol pra sair bem quentinha.",
      });
    } else if (feels <= 22) {
      tips.push({
        icon: "coat",
        title: `Clima ameno (${feels}°C):`,
        body: "terceira peça (cardigã ou jaquetinha leve) cai super bem.",
      });
    }

    if (isSunny && !isRaining) {
      tips.push({
        icon: "sun",
        title: "Sol aberto:",
        body: "protetor solar, óculos escuros e roupas claras deixam o dia bem mais leve.",
      });
    }

    if (wind >= 22) {
      tips.push({
        icon: "wind",
        title: `Ventinho forte (${wind} km/h):`,
        body: "melhor evitar saia muito solta e levar prendedor de cabelo.",
      });
    }

    if (!isDay && !isRaining) {
      tips.push({
        icon: "moon",
        title: "Noite tranquila:",
        body: "look confortável com uma camada leve se for voltar mais tarde.",
      });
    }

    if (!tips.length) {
      tips.push({
        icon: "sparkle",
        title: "Clima estável:",
        body: "look leve e confortável resolve bem o dia de hoje.",
      });
    }

    // Ilustração chibi correspondente ao look do clima
    let dollImage = "assets/dolls/doll_casual.png";
    if (isStorm || (isRaining && weather.rainLevel >= 2 && feels <= 26)) {
      dollImage = "assets/dolls/doll_raincoat.png";
    } else if (feels <= 17) {
      dollImage = "assets/dolls/doll_cool.png";
    } else if (isRaining || rainChance >= 40) {
      dollImage = "assets/dolls/doll_ac_rain.png";
    } else if (isSunny && feels >= 29) {
      dollImage = "assets/dolls/doll_sunny.png";
    }

    return {
      dollImage,
      tips,
      mood,
      cityVibe: buildCityVibe(weather),
      scrapBadge: buildScrapBadge(weather),
      icons: ICONS,
    };
  }

  global.DressUpRules = {
    evaluateWeather,
    ICONS,
  };
})(window);
