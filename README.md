# Incubadora TIS — site

Site da Incubadora TIS: Hero animada, cards em rotação, percursos, esteira 3D das cinco fases (Three.js) e secções de chamada, impacto e percurso.

## Como abrir

O site usa módulos JavaScript, por isso não abre com duplo clique no `index.html`: precisa de um servidor local.

No Terminal, dentro desta pasta:

```bash
ruby -run -e httpd . -p 8080
```

Depois abre <http://localhost:8080> no browser.

## Estrutura

| Caminho | O que é |
|---|---|
| `index.html` | Página do site |
| `style.css` | Estilos (cores da marca em `:root`) |
| `main.js` | Animações da Hero, dos cards e das secções (GSAP + Lenis) |
| `esteira-mount.js` | Carrega a esteira 3D quando a secção se aproxima |
| `esteira/src/incubator/` | Esteira 3D: cena, fases, painéis, som |
| `esteira/src/incubator/data/incubation-stages.js` | Conteúdo das cinco fases |
| `assets/` | Imagens, logótipo e bibliotecas (GSAP, Lenis) |

## Imagens provisórias

- `assets/card-mentoria.jpg` e `assets/card-validacao.jpg`: fotos dos cards 3 e 4, a trocar por fotos finais (idealmente 1600 px de largura ou mais).
