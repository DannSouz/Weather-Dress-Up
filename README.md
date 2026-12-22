# Weather Dress-Up — Janela de Clima & Sugestor de Look

<p align="center">
  <img src="preview.jpg" alt="Prévia do Weather Dress-Up no modo Dark Coquette" width="380" />
</p>

Papel de parede interativo (**Web Wallpaper** para Wallpaper Engine e navegador) 100% automático em HTML/CSS/JS puro com estética **Pastel Girly** (dia) e **Dark Coquette** (noite/tempestade), detecção automática de localização, clima em tempo real via **Open-Meteo** (sem chave de API), efeitos climáticos animados lá fora através de moldura vazada, 1 dica prática rotativa a cada 30 minutos e bonequinha chibi com look sugerido.

## Como funciona (100% automático)
- **Localização automática por IP:** ao carregar, consulta `https://ipwho.is/` (sem chave de API) para obter cidade e coordenadas da conexão; se falhar, usa o último local salvo no `localStorage` e, sem cache, Manaus, AM. Não depende de popup de permissão do navegador.
- **Clima real a cada 30 min:** consulta temperatura, sensação térmica, mínima/máxima, umidade, chance de chuva (próximas 4h), vento e código WMO via Open-Meteo.
- **Tema automático + ícone discreto `☾`:** alterna automaticamente entre Pastel Claro (dia) e Dark Coquette (noite/tempestade), com botão `☾` no cabeçalho para forçar ou voltar ao automático quando quiser.
- **Dicas práticas:** exibe 1 dica aleatória por clima, trocando automaticamente a cada 30 minutos.

## Como instalar no Wallpaper Engine

### Opção 1 — Importação completa (recomendada)
1. Abra o **Wallpaper Engine** na Steam.
2. Clique em **Editor de Papel de Parede** → **Criar Papel de Parede**.
3. Escolha `index.html` dentro desta pasta (`weather-dressup-wallpaper`).
4. O arquivo `project.json` expõe automaticamente as opções discretas na barra lateral do Wallpaper Engine:
   - **Cidade fixa opcional** *(deixe vazio para detecção automática)*
   - **Tema Dark Coquette / Soturno** (`Automático`, `Sempre Dark Coquette` ou `Sempre Pastel Claro`)
   - **Atualizar clima a cada (minutos)** (padrão: `30`)
   - **Posição na tela** (`Centro`, `Direita` ou `Esquerda`)
   - **Tamanho da Janela (%)**
   - **Mostrar relógio e data** e **Mostrar botões discretos na barra (`☾` e `↻`)**
5. Salve e aplique no monitor desejado!

### Opção 2 — Abertura rápida
1. Na tela principal do **Wallpaper Engine**, clique em **Abrir Papel de Parede** → **Abrir do arquivo**.
2. Selecione `project.json` (ou `index.html`) desta pasta.

## Configurações recomendadas no Wallpaper Engine
- **Localização:** 100% automática por IP (`ipwho.is`), sem popup de permissão. Para fixar uma cidade, preencha **Cidade fixa opcional** nas propriedades do papel de parede.
- **Interação com mouse:** para clicar em `☾` (alternar tema) e `↻` (atualizar agora), ative a interação do mouse com o papel de parede nas Configurações do Wallpaper Engine. Se preferir deixar 100% automático, não precisa mexer.
- **Economia de PC:** em **Configurações → Desempenho**, defina **Outros aplicativos em tela cheia** (e *maximizados*, se quiser) como **Pausar**; o app recebe `setPaused` e congela chuva, nuvens, relógio e o canvas automaticamente.

## Segurança e desempenho
- **Zero chaves no front-end:** usa apenas APIs públicas (`ipwho.is` e Open-Meteo), sem secrets nem `eval()`.
- **Validação e sanitização:** coordenadas, faixas numéricas e nomes de cidade retornados pelas APIs e pelo `localStorage` são validados/sanitizados antes de entrar no DOM, sempre via `textContent`.
- **Confiabilidade:** requisições com timeout (`AbortController` de 6–9,5 s), cache `stale-while-revalidate` com aviso discreto (`Offline · cache HH:MM`), retry com backoff exponencial (`1 → 2 → 4 → 8 → 16 min`, máx. 5 tentativas) e botão `↻` idempotente.
- **Baixo uso de CPU/GPU:** canvas e animações pausam automaticamente com aba oculta (`visibilitychange`), Wallpaper Engine pausado (`setPaused`) ou `prefers-reduced-motion`, com limpeza de timers/listeners no `pagehide`.

## Estrutura do projeto
- `project.json` — Manifesto oficial e propriedades do Wallpaper Engine.
- `index.html` — Janela minimalista, cena externa em 3 camadas, métricas, dica prática e medalhão da bonequinha chibi.
- `css/style.css` — Temas Pastel Girly & Dark Coquette, animações climáticas leves e pausa automática.
- `js/weatherApi.js` — Localização automática por IP (ipwho.is → cache → Manaus, AM) + Open-Meteo + cache local.
- `js/dressUpRules.js` — Regras `clima → look chibi + badge + dica prática`.
- `js/rainCanvas.js` — Chuva, gotas no vidro e bokeh urbano em Canvas 2D com FPS controlado (36 FPS) e delta-time.
- `js/app.js` — Orquestração automática, relógio sincronizado e `window.wallpaperPropertyListener`.
- `assets/windows/` — Molduras vazadas ilustradas (`frame_light.png` e `frame_dark.png`).
- `assets/dolls/` — 5 ilustrações chibi transparentes centralizadas.
