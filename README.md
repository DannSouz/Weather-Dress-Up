<div align="center">

# ₊˚⊹♡ Weather Dress-Up ♡⊹˚₊

🎀 **Janela de Clima & Sugestor de Look • Web Wallpaper** 🎀

🌸 pastel girly de dia • dark coquette à noite • 100% automático 🌸

<br>

<img src="preview.jpg" alt="Prévia do Weather Dress-Up no modo Dark Coquette" width="420" />

<br><br>

![HTML5](https://img.shields.io/badge/HTML5-FF69B4?style=for-the-badge&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-FF8FAB?style=for-the-badge&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-DDA0DD?style=for-the-badge&logo=javascript&logoColor=white)
![Wallpaper Engine](https://img.shields.io/badge/Wallpaper_Engine-FFB6C1?style=for-the-badge&logo=steam&logoColor=white)

</div>

---

## 🎀 Sobre o projeto

**Weather Dress-Up** é um papel de parede interativo (**Web Wallpaper**) desenvolvido em **HTML, CSS e JavaScript puro**, compatível com **Wallpaper Engine** e navegadores modernos.

A interface consulta o clima real via **Open-Meteo** (sem chave de API), anima céu, nuvens, sol, lua, vento e chuva por trás de uma moldura ilustrada vazada, exibe 1 dica prática rotativa e sugere o look do dia em uma ilustração chibi.

---

## ☁️ Como funciona

- **Localização automática por IP:** ao carregar, consulta `https://ipwho.is/` (sem chave de API) para obter cidade e coordenadas aproximadas da conexão; em caso de falha, usa o último local salvo no `localStorage`, sem depender de popup de permissão do navegador.
- **Clima em tempo real (30 min):** consulta temperatura, sensação térmica, mínima/máxima, umidade, chance de chuva (próximas 4h), vento e código WMO via **Open-Meteo**.
- **Tema automático + alternância manual (`☾`):** alterna automaticamente entre **Pastel Girly** (dia) e **Dark Coquette** (noite/tempestade), com botão discreto `☾` no cabeçalho para forçar o tema ou retornar ao modo automático.
- **Dicas práticas:** exibe 1 dica aleatória compatível com o clima atual, atualizada automaticamente a cada 30 minutos.

---

## ✧ Configurações no Wallpaper Engine

- **Localização:** 100% automática por IP (`ipwho.is`). Para fixar uma cidade específica, preencha **Cidade fixa opcional** nas propriedades do papel de parede.
- **Interação com mouse:** para usar os botões `☾` (tema) e `↻` (atualizar agora), habilite a interação do mouse com o papel de parede nas Configurações do Wallpaper Engine. No modo 100% automático, nenhum ajuste extra é necessário.
- **Economia de recursos:** em **Configurações → Desempenho**, defina **Outros aplicativos em tela cheia** como **Pausar**; o app escuta `setPaused` e congela chuva, nuvens, relógio e canvas automaticamente.

---

## 🌷 Segurança, confiabilidade e desempenho

- **Zero secrets no front-end:** consome apenas APIs públicas (`ipwho.is` e Open-Meteo), sem chaves expostas, sem `eval()` e sem `innerHTML` (textos inseridos via `textContent` e ícones SVG montados com `createElementNS`).
- **Validação e sanitização:** coordenadas, faixas numéricas, chaves de cache (`Object.create(null)`), propriedades do Wallpaper Engine e respostas das APIs são validadas antes de chegar ao DOM.
- **Confiabilidade de rede:** timeout via `AbortController` (6–9,5 s), cache `stale-while-revalidate` com indicador discreto (`Offline · cache HH:MM`), retry com backoff exponencial (`1 → 2 → 4 → 8 → 16 min`, máx. 5 tentativas) e botão `↻` idempotente.
- **Baixo uso de CPU/GPU:** canvas limitado a ~36 FPS com `delta-time`, bokeh pré-renderizado, assets otimizados (`~2 MB` no total) e pausa automática com aba oculta (`visibilitychange`), Wallpaper Engine pausado (`setPaused`) ou `prefers-reduced-motion`, com limpeza de timers e listeners no `pagehide`.

---

## ୨୧ Estrutura do projeto

```text
Weather-Dress-Up/
├── index.html          # Janela principal, cena externa em 3 camadas e medalhão
├── project.json        # Manifesto e propriedades do Wallpaper Engine
├── preview.jpg         # Thumbnail oficial (512×512)
├── css/
│   └── style.css       # Temas Pastel Girly & Dark Coquette e animações leves
├── js/
│   ├── weatherApi.js   # Localização por IP (ipwho.is + cache) e Open-Meteo
│   ├── dressUpRules.js # Regras clima → look chibi, badge e dicas práticas
│   ├── rainCanvas.js   # Chuva, gotas no vidro e bokeh em Canvas 2D (36 FPS)
│   └── app.js          # Orquestração automática, relógio e wallpaperPropertyListener
└── assets/
    ├── windows/        # Molduras vazadas ilustradas (frame_light.png e frame_dark.png)
    └── dolls/          # 5 ilustrações chibi transparentes centralizadas
```

`HTML5` `CSS3` `JavaScript` `Canvas 2D` `Open-Meteo` `Wallpaper Engine` `QA` `Security`

---

<div align="center">

˚₊‧꒰ა 🎀 ໒꒱ ‧₊˚

💗 feito com cuidado, clima real e estética coquette 💗

🌷 por [Danna Souza](https://github.com/DannSouz) 🌷

⋆｡‧˚ʚ♡ɞ˚‧｡⋆

</div>
