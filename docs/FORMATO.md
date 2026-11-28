# Formato do documento .mathstruct

O MathStruct lê as versões 1 e 2 do arquivo JSON em UTF-8 e grava a versão 2. Uma região tem uma posição no documento inteiro. As informações que permitem imprimir uma folha em A4 ficam em `print`. Os resultados e os gráficos são recalculados ao abrir.

## Campos da versão 2

| Campo | Significado |
|---|---|
| `format`, `version` | Identificador `openstruct.mathstruct` e inteiro `2` |
| `documentId` | Identifica a memória de origem de uma seleção. Arquivos antigos recebem um ID na abertura, registrado ao salvar. **Salvar como** cria uma memória com ID próprio |
| `title` | Nome da memória, usado no arquivo sugerido e no rodapé |
| `blocks` | Lista única de regiões do documento |
| `block.id`, `kind`, `label` | Identidade estável, tipo e descrição da região |
| `block.x`, `block.y`, `block.w` | Coordenadas do canto superior esquerdo e largura em pixels lógicos. A origem `(0, 0)` corresponde ao início da área de conteúdo da primeira folha |
| `print.paper`, `print.orientation` | A impressão desta versão usa `A4` e `portrait` |
| `print.breaks` | Inícios de página em ordem crescente, incluindo as páginas vazias |
| `break.id`, `break.name`, `break.startY` | ID estável da página, título e coordenada vertical da quebra no documento |

A primeira quebra começa em zero. Cada faixa inclui sua coordenada inicial e vai até a próxima quebra, que já pertence à faixa seguinte. A última acolhe também as regiões mais distantes no documento. As coordenadas aceitam números finitos a partir de zero, inclusive fracionários. A largura mínima é 90 px. Uma região em `(2450.25, 3270.75)` mantém essa posição ao salvar e reabrir.

O cálculo percorre as regiões por `y` crescente, depois por `x` crescente. Em coordenadas idênticas, compara o ID pelas unidades de código UTF-16, sem normalização. A posição na lista JSON, o zoom e as configurações de impressão são independentes dessa ordem.

Os parâmetros de uma função recebem seus valores na chamada. Os demais nomes conservam a definição visível na posição da função. Por exemplo, com `a := 2`, `f(x) := a*x` e depois `a := 10`, a expressão `a + f(3)` vale 16. O inspetor permite visitar as duas definições de `a`. Quando uma expressão usa um nome antes da primeira definição, o diagnóstico identifica o símbolo na região do uso e o inspetor permite saltar para a definição posterior.

O vínculo guarda o ID da equação de origem. Se a origem for removida, o vínculo indica a ausência. A precisão exibida é expressa em algarismos significativos.

A **Área livre** exibe as regiões em suas coordenadas contínuas. Rolar, alternar a grade ou mostrar contornos são operações de visualização. Inserir ou mover uma região nessa vista conserva as quebras de impressão. A vista **Páginas** e o PDF mostram o papel A4 de cada faixa. As regiões além do papel ficam acessíveis na Área livre e pelo navegador de regiões.

## Migração de uma memória da v0.1

Na versão 1, cada página guardava sua própria lista `pages[i].blocks` e as coordenadas começavam de novo no corpo de cada folha. Ao abrir um arquivo ou rascunho antigo, o leitor aplica a seguinte transformação em memória.

1. Para a página de índice `i`, a partir de zero, registre uma quebra com `startY = i × 1123`. Copie o ID e o título da página, mesmo quando ela estiver vazia.
2. Copie as regiões para `blocks`. Conserve `id`, `x`, `w`, expressões, unidades, rótulos e alvos dos vínculos. A posição vertical passa a ser `yDocumento = startY + yAntigo`.
3. Para reproduzir a folha antiga, use seu título, selecione as regiões da faixa e desenhe cada uma em `(x, yDocumento − startY)` dentro do corpo. O corpo lógico tem 682 × 902 px e começa a 56 px da esquerda e 135 px do topo de uma folha de 794 × 1123 px. Assim, uma região em `y = 120` na segunda página passa a `y = 1243` no documento e volta a `120` ao ser impressa.

Abrir o arquivo faz apenas a leitura. **Salvar** grava o formato 2 e **Salvar como** permite escolher uma cópia. Os rascunhos automáticos usam IndexedDB, separados do arquivo portátil. Na primeira abertura, rascunhos válidos das chaves antigas de localStorage v1/v2 são importados sem apagar a origem. As revisões são identificadas por `documentId`, data, tamanho e identidade da janela, com gravação e retenção atômicas. O catálogo de recuperação não faz parte do formato `.mathstruct`. [Arquivo de duas páginas usado no teste de migração](../tests/fixtures/v1-duas-paginas.mathstruct)

## Regiões

| Tipo | Campos próprios |
|---|---|
| `equation` | `source`, `unit`, `precision` e `substitution` |
| `text` | `text` e `style`, com `body` ou `heading`. Em `text`, LF (U+000A) inicia um parágrafo e U+2028 insere uma quebra manual dentro dele. A quebra visual depende da largura |
| `plot` | `expression`, `variable`, `start`, `end`, `xUnit` e `yUnit` |
| `image` | `height` e `src`. Aceita PNG, JPEG e WebP incorporados e os croquis internos `sketch:beam` e `sketch:oscillator` |
| `summary` | `target` identifica a equação que fornece o resultado. Um vínculo externo colado em outra memória conserva o ID anterior em `missingTarget` e mantém `target` vazio até a escolha da nova origem |

A expressão `source` é a origem editável. Ao salvar uma equação reconhecida, o escritor também inclui `syntax`, com `name`, `parameters` e `expression`. Os nós da expressão representam número (`n`), nome (`symbol`), unidade explícita (`unit`), operação (`op` e `args`) ou chamada (`call` e `args`). Uma região em edição pode ter uma expressão incompleta. O leitor reconstrói a árvore a partir de `source`.

## Exemplo mínimo

```json
{
  "format": "openstruct.mathstruct",
  "version": 2,
  "title": "Ensaio",
  "blocks": [{
    "id": "vao", "kind": "equation", "label": "Vão livre",
    "x": 0, "y": 0, "w": 300, "source": "L := 600 cm",
    "unit": "m", "precision": 4, "substitution": false
  }],
  "print": {
    "paper": "A4",
    "orientation": "portrait",
    "breaks": [{ "id": "p1", "name": "Comprimento", "startY": 0 }]
  }
}
```

O leitor valida os IDs de páginas e regiões no mesmo documento, coordenadas, imagens e quebras de impressão. O limite é 16 MiB, 60 quebras e 650 regiões. Encontrar uma versão futura exibe a versão recebida e orienta a atualizar o MathStruct. A memória aberta continua disponível.
