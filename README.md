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

## 🎀 Sobre o projeto ˚ʚ♡ɞ˚

💗 **Weather Dress-Up** é um papel de parede interativo (**Web Wallpaper**) feito em **HTML, CSS e JavaScript puro**, pronto para rodar no **Wallpaper Engine** ou direto no navegador.

🌷 A janela acompanha o clima real da sua cidade em tempo real via **Open-Meteo** (sem precisar de API key), anima o céu, nuvens, sol, lua, vento e chuva lá fora por trás de uma moldura ilustrada vazada, exibe 1 dica prática rotativa e sugere o look do dia numa bonequinha chibi.

---

## 🌸 Como funciona (100% automático) ₊˚⊹♡

- 🌐 **Localização automática por IP:** ao carregar, consulta `https://ipwho.is/` (sem chave de API) para obter cidade e coordenadas da conexão; se falhar, usa o último local salvo no `localStorage` — sem depender de popup de permissão do navegador.
- ☁️ **Clima real a cada 30 min:** busca temperatura, sensação térmica, mínima/máxima, umidade, chance de chuva (próximas 4h), vento e código WMO via **Open-Meteo**.
- 🌙 **Tema automático + botão discreto `☾`:** alterna sozinho entre **Pastel Girly** (dia) e **Dark Coquette** (noite/tempestade), com botão `☾` no cabeçalho para forçar ou voltar ao automático quando quiser.
- 🎀 **Dicas práticas:** exibe 1 dica aleatória compatível com o clima atual, trocando automaticamente a cada 30 minutos.

---

## ⚙️ Configurações recomendadas no Wallpaper Engine

- 🌐 **Localização:** 100% automática por IP (`ipwho.is`), sem popup de permissão. Para fixar uma cidade, preencha **Cidade fixa opcional** nas propriedades do papel de parede.
- 💗 **Interação com mouse:** para clicar em `☾` (alternar tema) e `↻` (atualizar agora), ative a interação do mouse com o papel de parede nas Configurações do Wallpaper Engine. Se preferir deixar 100% automático, não precisa mexer.
- 🌙 **Economia de PC:** em **Configurações → Desempenho**, defina **Outros aplicativos em tela cheia** (e *maximizados*, se quiser) como **Pausar**; o app recebe `setPaused` e congela chuva, nuvens, relógio e canvas automaticamente.

---

## 🧪 Segurança, Confiabilidade & Desempenho ₊˚⊹♡

- 🔒 **Zero chaves no front-end:** usa apenas APIs públicas (`ipwho.is` e Open-Meteo), sem secrets, sem `eval()` e com **zero `innerHTML`** no código (textos via `textContent` e ícones SVG via `createElementNS`).
- 💗 **Validação e sanitização:** coordenadas, faixas numéricas, chaves de cache (`Object.create(null)`), propriedades do Wallpaper Engine e respostas das APIs são validadas antes de entrar no DOM.
- 🌱 **Confiabilidade:** requisições com timeout (`AbortController` de 6–9,5 s), cache `stale-while-revalidate` com aviso discreto (`Offline · cache HH:MM`), retry com backoff exponencial (`1 → 2 → 4 → 8 → 16 min`, máx. 5 tentativas) e botão `↻` idempotente.
- ⚙️ **Baixo uso de CPU/GPU:** canvas limitado a ~36 FPS com `delta-time`, bokeh pré-renderizado, assets otimizados (`~2 MB` no total) e pausa automática com aba oculta (`visibilitychange`), Wallpaper Engine pausado (`setPaused`) ou `prefers-reduced-motion`, com limpeza de timers/listeners no `pagehide`.

---

## 🎀 Estrutura do projeto ⋆｡‧˚ʚ♡ɞ˚‧｡⋆

```text
Weather-Dress-Up/
├── index.html          # Janela minimalista, cena externa em 3 camadas e medalhão
├── project.json        # Manifesto oficial e propriedades do Wallpaper Engine
├── preview.jpg         # Thumbnail oficial (512×512)
├── css/
│   └── style.css       # Temas Pastel Girly & Dark Coquette + animações leves
├── js/
│   ├── weatherApi.js   # Localização automática por IP (ipwho.is + cache) + Open-Meteo
│   ├── dressUpRules.js # Regras clima → look chibi + badge + dicas práticas
│   ├── rainCanvas.js   # Chuva, gotas no vidro e bokeh em Canvas 2D (36 FPS + delta-time)
│   └── app.js          # Orquestração automática, relógio e wallpaperPropertyListener
└── assets/
    ├── windows/        # Molduras vazadas ilustradas (frame_light.png e frame_dark.png)
    └── dolls/          # 5 ilustrações chibi transparentes centralizadas
```

`HTML5` `CSS3` `JavaScript` `Canvas 2D` `Open-Meteo` `Wallpaper Engine` `QA` `Security`

---

<div align="center">

˚₊‧꒰ა 🎀 ໒꒱ ‧₊˚

### 💗 feito com carinho, clima real e estética coquette 💗

🌷 por [Danna Souza](https://github.com/DannSouz) 🌷

⋆｡‧˚ʚ♡ɞ˚‧｡⋆

</div>
