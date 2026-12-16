# Vitrola

![Prévia da Vitrola](docs/previa.png)

Plataforma para ouvir música como num toca-discos: escolha um disco na estante,
tire da capa, coloque no prato e baixe a agulha. A música vem do player oficial
do YouTube, que aparece numa TV antiga, e o chiado do vinil é gerado pelo
próprio site e tocado por cima.

## Como abrir

O YouTube não toca em páginas abertas direto do arquivo (`file://`), então use
um servidor local. Na pasta do projeto:

```bash
python3 -m http.server 8000
```

Depois abra http://localhost:8000 no navegador.

Para publicar de graça: arraste a pasta para https://app.netlify.com/drop,
ou use GitHub Pages ou Vercel.

## Como usar

- **Estante:** clique numa capa. O disco sai da capa.
- **Colocar na vitrola:** arraste o vinil até o prato, ou clique nele ou na capa.
- **Tocar:** "Baixar agulha", clique numa faixa ou clique direto nos sulcos do
  disco (mais perto da borda é o começo do lado; mais perto do rótulo, o fim).
- **Virar disco:** troca entre Lado A e Lado B.
- **Contracapa:** "Ver contracapa" vira a capa; "Ampliar" (ou clicar na
  contracapa) mostra em tamanho grande.
- **Volumes:** "Música" controla o YouTube; "Chiado" controla o ruído do vinil.

## Adicionar discos

**Pelo site:** em "Adicionar disco", cole os links das músicas, uma por linha:

```
Ela Partiu | https://music.youtube.com/watch?v=syqJAgTQdlU
https://www.youtube.com/watch?v=rd3LEsKIjNI
```

Funcionam links do YouTube e do YouTube Music. Os discos criados assim ficam
guardados só neste navegador. Use "Exportar biblioteca" e cole o resultado em
`discos.json` para deixá-los fixos no site.

**Pelo arquivo `discos.json`:**

```json
{
  "id": "meu-disco",
  "titulo": "Nome do disco",
  "artista": "Artista",
  "cores": ["#e4572e", "#f2b134", "#1b998b"],
  "estilo": "sol",
  "capa": "capas/meu-disco-frente.jpg",
  "contracapa": "capas/meu-disco-verso.jpg",
  "ladoA": [ { "titulo": "Faixa", "artista": "Artista", "id": "ID_DO_VIDEO" } ],
  "ladoB": [ ]
}
```

Para um **LP duplo**, acrescente `ladoC` e `ladoD` (o segundo disco). Os
botões "Lado A/B/C/D" trocam de lado, e "Virar disco" vira o disco que está
no prato.

Use `"semPausa": true` em álbuns cujas faixas emendam uma na outra (como
The Dark Side of the Moon): a agulha passa direto, sem o intervalo de chiado.

Uma faixa com `"oficial": false` usa um vídeo enviado por fã (quando o canal
oficial não tem a música disponível); serve para saber quais trocar depois.

`capa` e `contracapa` são opcionais e aceitam um link ou uma imagem da pasta
`capas/`. Sem `capa`, o site desenha uma usando `estilo` (`sol`, `listras`,
`circulos` ou `ondas`) e as `cores`; sem `contracapa`, desenha uma com a lista
de faixas. A segunda cor de `cores` é a do rótulo do disco.

Dica: no YouTube Music, as versões "faixa de arte" dos canais "Artista – Topic"
mostram só a capa do álbum, o que fica ótimo na TV.

## Regras do YouTube

- O player precisa ficar visível (mínimo de 200×200 px) e sem nada por cima.
  Por isso ele fica na tela da TV.
- O som do YouTube não é alterado; o chiado é um som separado, tocado junto.
- Alguns vídeos não permitem tocar fora do YouTube. Nesses casos o site avisa,
  mostra um link para abrir no YouTube e pula para a próxima faixa.

## Arquivos

- `index.html`: estrutura da página e o desenho da vitrola (SVG)
- `style.css`: visual
- `app.js`: estante, arrastar, braço, prato, player do YouTube e o chiado (Web Audio API)
- `discos.json`: a biblioteca
