# Plano: trocar o layout para o estilo do shadcn/ui

Estado: **proposta, nada foi feito.** Os custos abaixo são estimativas minhas, em dias de trabalho com o Claude, e têm margem grande.

## O que é o shadcn/ui (e por que isso importa para nós)

Segundo a documentação (ui.shadcn.com, lida em 25/12/2026):

- Não é uma biblioteca instalada: o `npx shadcn@latest add button` **copia o código do componente para o projeto**, e ele passa a ser nosso.
- Os componentes são **React**, estilizados com **Tailwind CSS**, e a instalação em Vite pede o template React + TypeScript. Os ícones vêm do `lucide`.
- O tema é feito de **variáveis CSS** (`--background`, `--primary`, `--card`, `--border`, `--radius`, `--chart-1`…), com um bloco `:root` e um `.dark`. As cores padrão usam `oklch`.
- O componente de gráficos usa **Recharts** (não o ECharts que temos).
- A documentação não descreve uma versão sem React.

Ou seja: "trocar o layout por shadcn" pode querer dizer **a aparência** (tokens, cartões, tabelas, botões) ou **a tecnologia** (React + Tailwind + componentes). São custos muito diferentes.

## Onde estamos hoje

| Item | Hoje |
|---|---|
| Front | JavaScript puro, sem build, servido por `node:http` (`backend/public/`) |
| Tamanho | ~3.600 linhas (app.js 839, modelos.js 657, style.css 598, index.html 307) |
| Gráficos | ECharts (1,1 MB), tooltip em `richText` por causa da política de segurança (CSP) |
| Mapas | Leaflet; PDF com jsPDF |
| Tema | já tem `:root` e `:root[data-tema="escuro"]` em variáveis CSS |
| Testes de tela | 79 cenários, 237 execuções (3 tamanhos de tela), 1.580 linhas, quase todos por `id` e texto |
| Dependência de execução | uma só (`pg`) |

O tema por variáveis CSS que já temos é a parte mais próxima do shadcn.

## Três caminhos

### A. Só a aparência (CSS puro, sem React) — recomendado
Trazer o visual do shadcn: paleta neutra, raio, bordas finas, sombras leves, tipografia, cartões, abas, tabelas, botões, badges, campos e alertas, escrito em CSS nosso com as mesmas variáveis (`--background`, `--card`, `--primary`…). O HTML e os `id`s ficam.

- **O que muda:** `style.css`, pequenos ajustes de classes no `index.html`, as cores do ECharts e do Leaflet lidas dos mesmos tokens, e o modo escuro.
- **Custo:** 3 a 5 dias. Os testes de tela quase não mudam, porque os seletores são `id` e texto.
- **Riscos:** baixos. Layout responsivo em 3 tamanhos, impressão/PDF e o contraste do modo escuro.
- **Sem build, sem dependência nova.**

### B. Híbrido: Vite + Tailwind, JavaScript puro
Adotar o Tailwind e módulos com Vite, copiando o visual dos componentes do shadcn para HTML/JS nossos, sem React.

- **Custo:** 1 a 2 semanas. Entram Dockerfile em duas etapas, passo de build na pipeline e ajuste da CSP.
- **Ganho extra:** ECharts menor (uns 300 a 400 KB importando só o que usamos) e módulos de verdade.
- **Riscos:** médios. Mais ~100 pacotes de ferramenta e um passo que pode quebrar.

### C. Migração completa: React + TypeScript + Tailwind + shadcn
Reescrever o front em componentes React, com os componentes do shadcn.

- **Custo:** 3 a 6 semanas. São as 3.600 linhas reescritas, os 79 cenários de tela refeitos (os `id`s mudam), SSE e estado em hooks, `react-leaflet`, jsPDF e relatório, e a decisão de trocar o ECharts pelo Recharts ou embrulhar o ECharts em React.
- **Riscos:** altos. Regressões visuais e de comportamento, e o projeto passa de "uma dependência" para uma cadeia de build.
- **Faz sentido se:** o objetivo for aprender React e Tailwind, ou o painel for crescer bastante.

## Recomendação

Começar pelo **A**, e só considerar B ou C depois de ver o resultado. O A entrega o que se vê (a aparência) com 3 a 5 dias e sem mudar a base técnica, e deixa o caminho aberto: os tokens em variáveis CSS são exatamente o que o Tailwind e o shadcn usam depois.

## Passos do A

1. **Cenários** em Gherkin para o que é visível: tema claro e escuro, cartões, tabelas, abas e botões nos 3 tamanhos, e o PDF.
2. **Tokens:** `--background`, `--foreground`, `--card`, `--muted`, `--primary`, `--destructive`, `--border`, `--ring`, `--radius` e `--chart-1…5`, claro e escuro. Gerar a paleta e conferir o contraste com a ferramenta de validação de cores.
3. **Componentes em CSS:** botão, cartão, aba, tabela, badge, campo, alerta, tooltip. Substituir as cores soltas do `style.css`.
4. **Gráficos e mapas:** ECharts e Leaflet lendo as cores dos tokens; legendas e tooltip no mesmo estilo.
5. **Fotos de tela antes e depois** (Playwright, desktop, tablet e celular, claro e escuro) para revisão.
6. **Rodar as suítes** (Node, Python, 237 execuções de tela) e a pipeline; atualizar README e imagens/vídeo do `docs/`.

## Perguntas para decidir

1. O que no shadcn você quer: o **visual** (cartões, tipografia, cores neutras) ou aprender a **tecnologia** (React, Tailwind)?
2. Quer **modo escuro** nos dois (já temos) e uma barra lateral como nos exemplos do shadcn, ou manter o layout atual em abas?
3. Pode mudar a cor de destaque? Hoje o painel usa o vermelho dos Bombeiros.
