# Escrita matemática no MathStruct

Na folha, dê dois cliques em uma equação. **Notação matemática** permite editar o numerador, o denominador, o radicando e o expoente nas suas posições. **Entrada linear** permite digitar a fórmula em uma linha. Os dois modos usam a mesma gramática.

## Escrever uma sequência pelo teclado

Na área livre ou na vista em páginas, **Alt+Enter** insere uma equação. Digite `b := 200 mm` e pressione **Shift+Enter** para confirmar e abrir outra equação na mesma coluna. Continue com `h := 300 mm`, `A := b*h` e `A =`. Na última região, **Enter** confirma e devolve o foco à folha. Com a região em foco, **Alt+U** abre a unidade de saída. Use `mm^2` para ver 60.000 mm² ou `cm^2` para ver 600 cm².

| Teclas | Ação |
|---|---|
| Enter sobre uma região / Esc durante a edição | Retomar a edição / cancelar as alterações e voltar à região. |
| Alt+M | Alternar entre a entrada linear e a notação matemática. A próxima equação aberta com Shift+Enter usa o mesmo modo. |
| Setas / Tab / Shift+Tab | Na notação matemática, percorrer as partes da expressão e avançar ou voltar entre campos disponíveis. |
| Alt+↑ / Alt+↓ | Ampliar a seleção matemática ou voltar ao passo anterior. Em `(a+b)/(c+d)`, com o cursor após `d`, três ampliações selecionam `d`, `c+d` e a fração inteira. |
| Ctrl/⌘+C / Alt+P | Copiar a parte selecionada / envolvê-la em parênteses. |
| Digitar sobre a seleção / Ctrl/⌘+Z | Substituir a parte selecionada / desfazer a edição na fórmula. |

## Definir, avaliar e comparar

| Escrita | Efeito na folha |
|---|---|
| `L := 1 m + 25 cm` | Define `L` e mostra **1,25 m** na mesma região. |
| `2*L =` | Pede o valor da expressão e mostra **2,5 m**. Expressões isoladas também são calculadas. |
| `n := 4 =` | Define `n` e pede explicitamente que o resultado apareça, inclusive em uma definição literal. |
| `L == 125 cm` | Compara as duas grandezas. O resultado é **1** para verdadeiro e **0** para falso. |
| `L = 1 m =` | O primeiro sinal compara os operandos e o último pede o valor. O resultado é **0**. A definição de `L` continua valendo 1,25 m. |

Use `:=` para atribuir e `==` ou um `=` entre operandos para comparar. A notação visual apresenta a comparação com `=`. A igualdade usa a comparação numérica de math.js e requer dimensões compatíveis. [Operadores booleanos no Mathcad](https://support.ptc.com/help/mathcad/r12.0/en/PTC_Mathcad_Help/about_boolean_operators.html)

## Agrupamento, nomes e unidades

| Escrita | Interpretação |
|---|---|
| `(-2)^2` e `-(2^2)` | A potência tem prioridade sobre o sinal unário. Os resultados são **4** e **−4**. |
| `2^3^2` e `(2^3)^2` | Potências se associam à direita. Os resultados são **512** e **64**. |
| `48/4/3` e `1/(2/(3+1))` | Divisões explícitas seguidas se associam à esquerda. O segundo exemplo forma uma fração aninhada. |
| `2 + 3*4` | Produtos e divisões explícitos precedem somas e subtrações. A igualdade tem a menor precedência. |
| `2*x`, `2 x`, `2(x+1)` | São produtos. `qL` é um nome único. `f(x)` é uma chamada de função. |
| `a/(b*c)` e `(a/b)*c` | Use parênteses para escolher o denominador quando combinar divisão e justaposição. A multiplicação implícita segue a precedência de math.js. |
| `α` e `alpha`, `ω_d` e `omega_d` | Cada par identifica o mesmo nome. Maiúsculas e minúsculas distinguem nomes. |
| `M_max`, `M_2` e `N_sd_max` | O subscrito literal compõe o nome da variável. Aceita letras, dígitos e sublinhados. |
| `f(x;y) := x+y`, `f(1,25;2.5)` | Separe argumentos com ponto e vírgula. Use vírgula ou ponto decimal. `1,25` e `1.25` têm o mesmo valor. |
| `3 m` e `m * @m` | Um sufixo de unidade após um número representa uma grandeza. `@m` designa explicitamente metro mesmo quando existe uma variável chamada `m`. |
| `sqrt(9/16)`, `abs(-5)`, `1,25e-9` | A raiz quadrada aparece como radical. A entrada aceita notação científica e conserva os algarismos da constante ao alternar entre os modos. |

O inspetor permite escolher **Multiplicação na folha → Com ponto** ou **Sem sinal** por equação. Na impressão vale a mesma escolha. O editor usa o ponto entre fatores para tornar a expressão editável inequívoca. A escolha de apresentação e a precisão do resultado preservam a árvore e o valor usado nas contas seguintes.

## Consultar e escolher o papel de um símbolo

O inspetor lista **Símbolos da expressão**, com o papel de cada nome e acesso à definição efetivamente usada. Distingue variável, parâmetro local, função da memória, função nativa, unidade, constante e nome ainda indisponível. Uma função conserva as origens capturadas no ponto de sua definição; se duas versões de um nome participam do resultado, ambas aparecem na consulta.

No editor, abra **Papéis dos símbolos**, escolha uma **Ocorrência na expressão** e seu **Papel do símbolo**. A escolha substitui somente aquele nome, nas notações visual e linear. Os indicadores são textuais e também estão disponíveis na descrição acessível da fórmula.

| Forma | Significado |
|---|---|
| `m` | Automático: procura parâmetro/definição em escopo, depois constante e depois unidade conhecida. |
| `$m` | Exige variável ou parâmetro; nunca recorre à unidade metro. |
| `@m` | Exige a unidade metro, mesmo com uma variável `m` definida. |
| `6 m` | Grandeza literal: o sufixo conhecido fixa a unidade, assim como `6*@m`. |
| `pi`, `π`, `e` | Constantes reservadas. O inspetor mostra também seu valor. |

Com `m := 3`, `2*m` e `2*$m` valem 6, e `6*@m` vale 6 m. Se uma definição de `m` existe somente abaixo, `2*m` indica o uso antecipado e permite navegar até essa definição; não usa a unidade no lugar da variável. `6*@m` continua válido. Sem nenhuma definição, `2*m` pode usar metro; `$m` torna a exigência de variável explícita. Uma redefinição inválida também impede o uso silencioso do valor anterior.

### Identidade e apresentação

Os nomes começam por uma letra Unicode e continuam com letras, marcas combinantes, números ou `_`. São normalizados em NFC; por exemplo, `café` e sua escrita com acento combinante identificam a mesma variável. As equivalências gregas publicadas acima permanecem válidas. `σ_sd`, `ação`, `力` e funções com parâmetros Unicode são aceitos. Os subscritos de `M_max` e `M_2` são parte literal do nome, não operações de indexação.

Maiúsculas e minúsculas distinguem nomes: `F := 2`, `f := 3` e `F+f` produzem 5, com origens separadas. `pi`/`π`, `e` e os nomes das funções nativas são reservados para definições e parâmetros; `u__` e `v__` são prefixos internos reservados. Unidades diferenciam maiúsculas e minúsculas: `N` é newton; `L` e `l` são nomes aceitos para litro. Estes nomes de unidade podem ser usados como variáveis, com `@` para desambiguar a unidade.

Em **Apresentação matemática**, no inspetor, escolha fonte serifada/sem serifa, tamanho, cor e negrito por equação. As opções ficam no arquivo e na impressão, separadas de `source` e da árvore matemática. Alterar fonte ou estilo de um nome no editor também conserva sua identidade. Na notação editável, unidades e variáveis explícitas levam metadados sem depender de cor ou fonte. A conversão pública de LaTeX anterior continua aceitando unidades em `\mathrm`; no editor atual, o papel é controlado pela sintaxe e pelos metadados.

Um [exemplo de variáveis, unidades, constantes e apresentação](../examples/simbolos.mathstruct) pode ser aberto diretamente no aplicativo.

## Sugestões e ajuda de funções

Ao digitar um prefixo, a lista mostra nomes que podem completá-lo nas duas notações. Use **Ctrl/⌘+Espaço** ou **Sugestões** para consultar a lista inteira ou um nome já completo. **↑/↓** percorrem as opções, **Enter** insere a opção selecionada e **Esc** fecha a lista. **Ctrl/⌘+Enter** continua confirmando a fórmula diretamente.

As variáveis e funções vêm das definições válidas anteriores na ordem de cálculo. A lista mostra a redefinição em vigor com seu rótulo e valor ou assinatura. No corpo de uma função, os parâmetros locais têm prioridade. Use `@` para buscar apenas unidades e `$` para buscar apenas variáveis e parâmetros. A escolha de uma unidade insere a forma explícita `@nome`.

Com uma função nativa selecionada na lista, pressione **F1** para abrir a ajuda offline. A ajuda inclui assinatura, ordem dos argumentos, domínio, unidades e um exemplo que pode ser inserido na fórmula. **Inserir modelo** posiciona o cursor no primeiro argumento. **Esc** ou **Voltar à fórmula** restauram a seleção e o texto em edição. Se já houver uma chamada com parênteses, a conclusão completa apenas o nome e preserva os argumentos.

## Retomar uma expressão incompleta

Ao aplicar uma fórmula incompleta ou uma construção ainda sem representação, o editor indica o problema e oferece **Guardar rascunho**. Use essa ação e salve a memória. Ao reabrir, um duplo clique recupera a entrada linear original ou a estrutura do MathLive, inclusive o espaço vazio de uma fração. Complete a expressão e pressione **Enter** para recalcular. As regiões independentes continuam disponíveis durante a correção.

O conjunto de referência publica expressões em ordem de leitura, com o valor e a unidade esperados ou a árvore para definições de função. Os testes percorrem edição visual e linear, gravação e reabertura. [Expressões de referência](../examples/gramatica.json)
