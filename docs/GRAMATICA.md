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

## Definir variáveis e funções globais

Use `g ::= 4` ou `f(x) ::= g*x` na entrada linear. Na notação visual, abra **Escopo global** e use **Definir global (≡)**. O mesmo menu sugere as globais disponíveis na posição da fórmula.

O motor calcula primeiro as globais na ordem da folha, de cima para baixo e da esquerda para a direita quando estão na mesma altura. Uma global usa constantes, unidades e globais anteriores. O restante da folha vem depois e pode ler as globais de qualquer posição. Uma definição ordinária com `:=` substitui o nome a partir de sua posição. Uma função global, porém, continua usando as origens capturadas quando foi definida.

Por exemplo, coloque `g` no topo, `g := 10` no meio, outro `g` logo abaixo e `g ::= 4` no final. Os dois resultados são **4** e **10**, respectivamente. Se houver mais de uma global com o mesmo nome, vale a primeira na ordem da folha. O diagnóstico na duplicata aponta para ela.

O inspetor distingue **Variável global** e **Função global** e permite navegar até as origens. Se `f(x) ::= a*x` estiver antes de `a ::= 2` na parte global, a referência a `a` é antecipada. Se `a` também passar a chamar `f`, o rastreamento mostra a dependência circular. Uma referência em um ramo que não é avaliado não impede as outras chamadas da função.

## Condições e funções por trechos

Escreva `f(x) := casos{x <= 3; 2*x; 6}` para obter `2*x` até 3, inclusive, e 6 acima do limite. Cada par contém uma condição seguida do valor de seu trecho. O último valor é a alternativa obrigatória. O motor testa as condições em ordem e avalia apenas o valor selecionado. Para acrescentar outra condição, insira outro par antes do último valor.

As comparações `==`, `!=`, `<`, `<=`, `>` e `>=` devolvem 1 ou 0. As duas grandezas comparadas devem ter a mesma dimensão. Em um limite, `<=` e `>=` incluem a igualdade, com a tolerância numérica de math.js. Use `&&` para E, `||` para OU e `not` para negar. A ordem de precedência passa por potências, operadores prefixos, produtos, somas, comparações, E e OU. Para negar a comparação inteira, escreva `not (x > 0)`. Zero é falso e valores adimensionais diferentes de zero são verdadeiros.

O lado direito de E só é avaliado quando o esquerdo é verdadeiro. O lado direito de OU só é avaliado quando o esquerdo é falso. Assim, `casos{x != 0 && 1/x > 0; 7; 9}` vale 9 em zero.

No editor visual, abra **Condições e trechos** e insira um modelo com chave. Preencha o valor à esquerda e a condição à direita. A linha final tem o valor de **senão**. Ao avaliar uma função, a folha mostra o trecho usado. No gráfico XY, passe o ponteiro sobre a curva ou focalize o gráfico e use as setas para consultar o ramo da amostra.

## Encontrar uma raiz em um intervalo

Defina uma função contínua de um único parâmetro na folha e informe seu nome, sem os parênteses. Na notação visual, abra **Raiz em intervalo** e use **Inserir busca de raiz**.

| Equações em ordem de cálculo | Resultado |
|---|---|
| `f(x) := x^2 - 2` e `r := raiz(f; 1; 2; 1e-10; 100)` | `r` vale aproximadamente **1,41421356**. |
| `g(x) := x - 2 m` e `d := raiz(g; 1 m; 3 m; 0,001 mm; 100)` | `d` vale **2 m** e o resíduo é **0 m**. |

O primeiro extremo deve ser menor que o segundo. Os extremos e a tolerância positiva devem ter unidades compatíveis. Para um domínio de temperatura, informe a tolerância como uma variação (`Δ°C`, `Δ°F` ou `ΔK`), e use uma diferença de temperatura como resíduo. O limite aceita de 1 a 1024 iterações.

A **bisseção** verifica os extremos antes de iterar. Um resíduo igual a zero em um deles encerra a busca imediatamente. Caso contrário, os resíduos dos extremos precisam ter sinais opostos. A cada passo, o método avalia o ponto médio e conserva o subintervalo com a mudança de sinal. Ele para quando encontra um resíduo numericamente igual a zero ou quando a maior distância da estimativa aos extremos do subintervalo atual não supera a tolerância em `x`. As iterações contam os passos após as duas avaliações iniciais.

Selecione a equação para ver no inspetor o estado, a estimativa, o erro estimado em `x`, o resíduo `f(x)`, a tolerância em `x` e as iterações. Erro estimado e tolerância usam a escala do primeiro extremo. O resíduo usa a unidade da primeira avaliação de `f`. O resumo da solução também acompanha a folha na impressão.

Se o limite de iterações ou a precisão numérica impedirem a convergência, a estimativa fica visível no inspetor como **não confirmada** e não é usada nas contas seguintes. Quando os extremos têm o mesmo sinal, o diagnóstico mostra os dois resíduos. Isso pode acontecer mesmo com uma raiz no intervalo. Por exemplo, `(x - 2)^2` vale 1 nos dois extremos de `[1, 3]`. O método pressupõe continuidade e não a verifica automaticamente. Um intervalo estreito não implica, por si só, um resíduo pequeno.

## Agrupamento, nomes e unidades

| Escrita | Interpretação |
|---|---|
| `(-2)^2` e `-(2^2)` | A potência tem prioridade sobre o sinal unário. Os resultados são **4** e **−4**. |
| `2^3^2` e `(2^3)^2` | Potências se associam à direita. Os resultados são **512** e **64**. |
| `48/4/3` e `1/(2/(3+1))` | Divisões explícitas seguidas se associam à esquerda. O segundo exemplo forma uma fração aninhada. |
| `2 + 3*4` | Produtos e divisões explícitos precedem somas e subtrações, que por sua vez precedem as comparações. |
| `2*x`, `2 x`, `2(x+1)` | São produtos. `qL` é um nome único. `f(x)` é uma chamada de função. |
| `a/(b*c)` e `(a/b)*c` | Use parênteses para escolher o denominador quando combinar divisão e justaposição. A multiplicação implícita segue a precedência de math.js. |
| `α` e `alpha`, `ω_d` e `omega_d` | Cada par identifica o mesmo nome. Maiúsculas e minúsculas distinguem nomes. |
| `M_max`, `M_2` e `N_sd_max` | O subscrito literal compõe o nome da variável. Aceita letras, dígitos e sublinhados. |
| `f(x;y) := x+y`, `f(1,25;2.5)` | Separe argumentos com ponto e vírgula. Use vírgula ou ponto decimal. `1,25` e `1.25` têm o mesmo valor. |
| `3 m` e `m * @m` | Um sufixo de unidade após um número representa uma grandeza. `@m` designa explicitamente metro mesmo quando existe uma variável chamada `m`. |
| `sqrt(9/16)`, `abs(-5)`, `1,25e-9` | A raiz quadrada aparece como radical. A entrada aceita notação científica e conserva os algarismos da constante ao alternar entre os modos. |

O inspetor permite escolher **Multiplicação na folha → Com ponto** ou **Sem sinal** por equação. Na impressão vale a mesma escolha. O editor usa o ponto entre fatores para tornar a expressão editável inequívoca. A escolha de apresentação e a precisão do resultado preservam a árvore e o valor usado nas contas seguintes.

## Vetores e índices

| Escrita | Efeito na folha |
|---|---|
| `v := [2 mm; 4 mm; 6 mm]` | Define um vetor. Separe os elementos com ponto e vírgula e use unidades compatíveis entre eles. |
| `v[1]` | Na base 1, lê o primeiro elemento, **2 mm**. A expressão dentro dos colchetes deve resultar em um inteiro adimensional. |
| `v_1 := 70` | Define um nome com subscrito literal. A expressão `v_1` continua valendo **70** independentemente de `v[1]`. |
| `v * [1; 2; 3]` | Calcula o produto escalar de vetores com o mesmo comprimento e retorna **28 mm**. A escrita `v · [1; 2; 3]` tem o mesmo efeito. |

No editor, abra **Vetores e índices** para consultar a base da memória. Em modo visual, use **Inserir vetor** para preencher as duas posições iniciais. Para acrescentar componentes, digite um ponto e vírgula dentro dos colchetes. Posicione o cursor após o nome do vetor e use **Inserir índice** para preencher o índice de acesso.

Com nenhuma região selecionada, abra o **Inspetor** e escolha **Base dos índices**. Arquivos novos e antigos sem a configuração usam base 1. Na base 0, `v[0]` lê o primeiro elemento. A opção acompanha o arquivo salvo e recalcula as expressões que usam índices.

Quando o fator à direita é exibido como um vetor entre colchetes, o produto mantém o ponto mesmo com a opção **Sem sinal**. Assim, o produto não se confunde com um acesso por índice.

## Editar matrizes e operar com linhas e colunas

Na entrada linear, escreva `A := [[1; 2; 3]; [4; 5; 6]]`. Cada par interno de colchetes é uma linha. Use ponto e vírgula para separar células e linhas, inclusive quando uma célula tem vírgula decimal, como em `[[1,25; 2]; [3; 4]]`. Uma matriz de uma única linha conserva os colchetes duplos, diferentemente de um vetor.

| Escrita em uma memória de base 1 | Efeito |
|---|---|
| `A[2; 1]` | Lê a célula da segunda linha e primeira coluna, que vale **4**. |
| `transposta(A)` | Troca linhas por colunas e devolve uma matriz **3 × 2**. |
| `linha(A; 1)` | Extrai `[[1; 2; 3]]` como matriz **1 × 3**. |
| `coluna(A; 2)` | Extrai `[[2]; [5]]` como matriz **2 × 1**. |
| `A * transposta(A)` | Calcula o produto matricial, que tem dimensão **2 × 2** neste exemplo. |
| `[u; v] := coluna(A; 2)` | Define `u = 2` e `v = 5` na mesma operação. |

O editor abre uma matriz literal em uma grade de células. Em uma equação nova, abra **Matrizes → Abrir editor de células** para começar com uma grade 2 × 2. As setas para cima e para baixo percorrem a coluna. As laterais mudam de célula ao chegar ao início ou fim do texto. **Tab** percorre as células, **Ctrl/⌘+Enter** aplica a região e **Ctrl/⌘+Z** desfaz uma edição dentro da grade. Os comandos de inserção e exclusão usam a linha ou coluna da célula selecionada. Os cabeçalhos seguem a base 0 ou 1 da memória.

Cada matriz precisa ser retangular, ter células preenchidas e usar grandezas da mesma dimensão. Por exemplo, `1 kN` e `2000 N` são compatíveis. Use zero com a mesma unidade das outras células quando a matriz tiver unidade. As duas matrizes de um produto podem ter unidades diferentes, e o resultado conserva a unidade composta. O número de colunas da primeira deve ser igual ao número de linhas da segunda.

A atribuição conjunta com `:=` aceita um vetor, uma linha ou uma coluna com exatamente a quantidade de nomes distintos à esquerda. Os valores são lidos na ordem dos elementos e só são publicados depois da validação. Se a forma for incompatível, as definições anteriores não são modificadas.

## Intervalos e somatórios

Abra **Intervalos e somatórios** no editor. O botão **Inserir somatório Σ** abre o índice, o início, o limite, o passo `Δ` e a parcela na notação visual. Na entrada linear, use chaves para os operadores desta seção. Os parênteses continuam disponíveis para chamadas de funções da folha.

| Escrita na entrada linear | Efeito |
|---|---|
| `v := intervalo{5; 3; -2}` | Materializa o vetor `[5; 3; 1; -1]`. O passo é `3 − 5 = −2`. |
| `somatorio{A}` | Soma todas as parcelas do vetor `A`. |
| `somatorio{i; 1; 1; 5; A[i]}` | Soma as parcelas `A[i]` usando início 1, passo 1 e limite 5. |
| `somatorio{i; 5; -1; 1; A[i]}` | Percorre o mesmo vetor em ordem inversa, na base 1. |
| `somatorio{i; intervalo{1; 2; 5}; A[i]}` | Usa os elementos do intervalo como valores de `i`. |
| `M := matriz{i; j; 2; 3; i+j}` | Preenche uma matriz de duas linhas e três colunas. Na base 1, `M[2; 3]` vale 5. |

O primeiro termo sempre entra no intervalo. A sequência cresce ou decresce conforme o sinal do passo. O limite entra quando a sequência o alcança na precisão do cálculo. Se o último passo ultrapassaria o limite, a sequência termina na parcela anterior. O passo deve ser diferente de zero e apontar para o limite. Cada intervalo tem até 1.000 termos, e iterações grandes ou aninhadas também respeitam o limite de complexidade da expressão.

Os termos do intervalo aceitam unidades compatíveis. Em `A := [10 mm²; 20 mm²; 30 mm²; 40 mm²; 50 mm²]`, as somas acima valem **150 mm²**. As parcelas de cada soma precisam ter dimensões compatíveis. As unidades personalizadas da memória continuam disponíveis dentro das parcelas. O somatório compensa os erros de arredondamento da acumulação, o que ajuda quando parcelas de sinais opostos se cancelam. O diagnóstico indica o passo inválido ou a parcela que falhou.

O índice local existe apenas na parcela e pode ter o mesmo nome de uma variável da folha. Em `somatorio{i; 1; 1; 3; somatorio{i; 1; 1; i; i}}`, o limite da soma interna usa o `i` externo e a parcela interna usa seu próprio `i`. As dimensões da matriz são avaliadas antes de criar os índices locais `i` e `j`. Cada dimensão aceita de 1 a 20 células e os índices começam na base escolhida para a memória.

## Resolver um sistema linear

Use `u := resolverLinear(K; F)` para resolver `K*u = F`. Defina `K` como matriz quadrada. Defina `F` como vetor ou matriz de uma coluna, com tantos termos quantas forem as linhas de `K`. Na notação visual, abra **Sistemas lineares → Inserir sistema linear**.

```text
K := [[2 kN/m; -1 kN/m; 0 kN/m]; [-1 kN/m; 2 kN/m; -1 kN/m]; [0 kN/m; -1 kN/m; 2 kN/m]]
F := [0 kN; 0 kN; 4 kN]
u := resolverLinear(K; F)
```

O resultado é uma coluna com **1 m, 2 m e 3 m**. A saída em coluna pode ser multiplicada por `K` e acessada por `u[i; j]`, na base da memória. Também pode ser desmembrada em nomes com `[u1; u2; u3] := u`.

Os elementos de `K` devem ter unidades compatíveis entre si, assim como os de `F`. Os dois grupos podem ter dimensões diferentes. O motor converte os valores a uma base coerente e devolve a solução com dimensão **unidade de F dividida pela de K**, em unidades do SI. Use **Unidade de saída** para exibir outra escala compatível. O resíduo conserva a unidade do primeiro termo de `F`. Temperaturas absolutas não entram no sistema, mas variações de temperatura são aceitas.

A **fatoração LU com pivoteamento parcial** troca linhas para usar o maior pivô em módulo na coluna corrente. O motor muda a escala por potências de dois antes de fatorar. Um pivô que não supera `n · ε · max|K[i,j]|`, com a escala aplicada aos dois lados da comparação e `ε = Number.EPSILON`, é tratado como numericamente nulo.

O inspetor mostra o vetor `r = K*u − F`, recalculado com os dados originais e a solução efetivamente armazenada, e a norma `‖r‖∞`, o maior módulo dos seus elementos. Também informa o resíduo relativo escalonado `‖r‖∞ / (‖K‖∞·‖u‖∞ + ‖F‖∞)`. Na matriz, a norma infinita é a maior soma de módulos em uma linha. Se o numerador e o denominador forem zero, o indicador é zero. [Referência para o resíduo escalonado](https://nhigham.com/wp-content/uploads/2023/08/cohi99c.pdf)

O condicionamento é informado por `rcond∞ ≈ 1 / (‖K‖∞·‖K⁻¹‖∞)`. O motor estima a norma do inverso resolvendo os vetores da identidade com a mesma fatoração, sem formar uma matriz inversa. A identidade dá 1. Valores abaixo de `√ε ≈ 1,49×10⁻⁸` disparam um alerta de sensibilidade, mas mantêm a solução. Um resíduo pequeno, nesse caso, não elimina a sensibilidade. Se a matriz for numericamente singular, o motor não publica uma solução e invalida as contas que usam aquele resultado. O método, o indicador e as normas do resíduo também aparecem na prévia de impressão. [Definição de rcond na documentação LAPACK](https://www.netlib.org/lapack/explore-html/d4/daf/group__gecon_ga4f9b830e19e12c7f082ddb497a57af18.html)

## Registrar uma verificação na folha

Insira uma região **Verificação** e escolha o critério no inspetor. S identifica o lado esquerdo e R, o direito. Em cada lado, digite uma expressão escalar ou selecione o resultado de uma equação anterior. A expressão usa as mesmas regras de escopo da folha. O vínculo por resultado acompanha o ID da equação, mesmo se a expressão ou o rótulo mudar. Se a equação for removida ou passar para depois da verificação, o vínculo fica indisponível.

Por exemplo, defina `Sd := 80 kN` e `Rd := 100 kN` nas equações anteriores. Use `Sd` e `Rd` nas expressões da verificação e escolha `S ≤ R`. A folha mostra a relação `0,80` e **Atende**. Com `Sd := 110 kN`, o resultado muda para `1,10` e **Não atende**. Se os valores forem iguais, `≤` inclui o limite e `<` não inclui.

O motor apresenta os valores compatíveis na unidade de R e usa os valores internos e a tolerância das comparações da gramática, sem depender da precisão de exibição das equações. Temperaturas absolutas compatíveis são comparadas e apresentadas em kelvin. A relação sempre é S dividido por R, inclusive para critérios como `S ≥ R`. Se as dimensões forem incompatíveis, uma origem estiver inválida ou a divisão não tiver resultado finito, a conclusão será **Não foi possível avaliar**. Em particular, R igual a zero deixa a relação indefinida, mesmo quando S também é zero.

Os atalhos **Ir à origem** na região levam à equação ou tabela consultada. Na impressão, o critério, os valores, os nomes e expressões de origem e a conclusão aparecem por escrito. Quando uma origem é rascunho, sua identificação aparece, mas a região de origem continua omitida do PDF.

## Sobrepor séries no gráfico XY

Selecione o gráfico e use **Adicionar série** no inspetor. Cada série tem nome, linha, marcador e controle de visibilidade. A legenda identifica as séries e informa o número de pares usados. O inspetor também mostra o domínio e as unidades de cada série.

| Origem | Como informar os dados |
|---|---|
| Função | Informe a expressão, a variável horizontal e os limites do domínio. A curva usa amostragem adaptativa. |
| Vetores | Informe as ordenadas e, opcionalmente, as abscissas com o mesmo comprimento. Com as abscissas vazias, `[5; 8; 13]` traça `(1, 5)`, `(2, 8)` e `(3, 13)` na base 1. |
| Colunas da tabela | Selecione as colunas X e Y de tabelas de entrada. As alterações de valores recalculam o gráfico, e os títulos podem mudar com o vínculo preservado. |

As unidades X e Y do gráfico valem para todas as séries. Deixe uma unidade em branco para usar a escala da primeira série válida e visível naquele eixo. Uma função definida de `0 mm` a `4 mm`, outra de `0 cm` a `0,4 cm` e uma coluna em `cm` compartilham as posições físicas quando o eixo X está em `mm`. Uma série com segundos no eixo de comprimento recebe um diagnóstico próprio. O domínio do gráfico cobre as séries visíveis e válidas.

Linhas contínuas, tracejadas ou pontilhadas e formas de marcador identificam as séries mesmo em preto e branco. A legenda acompanha o gráfico na impressão. Cada gráfico admite até oito séries.

## Amostragem de curvas no gráfico XY

O eixo horizontal mantém o domínio configurado, inclusive onde a expressão fica indefinida. O motor começa com uma malha uniforme de 81 pontos, incluindo os extremos. Agrupa essa malha em 20 intervalos e usa três pontos internos de cada intervalo para conferir a reta que ligaria seus extremos. Pontos coincidentes por arredondamento não são avaliados novamente.

Quando os cinco valores são reais e finitos, o erro é a maior diferença absoluta entre as ordenadas internas calculadas e as previstas pela reta nas mesmas abscissas. O motor aceita a ligação se o erro couber na maior destas tolerâncias.

- 0,25% da faixa central das ordenadas iniciais, entre os quantis de 10% e 90%. Essa faixa reduz o efeito de amostras muito próximas de polos.
- 7,5% da diferença entre a menor e a maior ordenada entre os cinco pontos do intervalo.
- Uma margem de arredondamento proporcional à maior magnitude usada na comparação.

Se o erro ultrapassar a tolerância ou um dos pontos ficar indefinido, o motor subdivide o intervalo e testa as partes que tenham ao menos uma amostra válida. Se não houver uma abscissa representável entre os extremos, a ligação só é traçada se ambos tiverem ordenadas reais e finitas. O refinamento avança por nível ao longo do domínio, até 12 níveis adicionais e 1.025 avaliações por série. O orçamento de cálculo da expressão também pode encerrar a amostragem. O inspetor informa quantas avaliações foram feitas e avisa quando o orçamento interrompe o refinamento. Cada abscissa amostrada consome uma avaliação.

As ligações verificadas formam trechos contínuos. Amostras reais isoladas aparecem como pontos. A folha e a impressão usam os mesmos trechos e lacunas. Por exemplo, `1/(x − 0,37)` em `[0; 1]` fica separado no polo, `sqrt(x)` em `[−1; 1]` aparece a partir de zero e `1000*x` permanece uma reta contínua com 81 avaliações. Feições muito estreitas entre as amostras podem exigir um domínio menor para aparecer.

## Tabelas de dados

Insira **Tabela** e abra **Editar tabela**. O título e a unidade de cada coluna ficam acima das células. Digite medições numéricas, com vírgula ou ponto decimal. A unidade da coluna se aplica a todas as linhas. Uma célula vazia ou inválida recebe um diagnóstico com linha e coluna e impede o uso daquela coluna no cálculo. As demais colunas continuam disponíveis.

Em cada cabeçalho, **Referência** copia uma expressão como `dados(colForca)`, em que `colForca` representa o identificador gravado daquela coluna. Cole a referência em uma equação pela entrada linear. Por exemplo, `F := dados(colForca)` cria o vetor de forças. Na base 1, `F[2]` vale **10 kN** se as três células da coluna em kN contiverem `0`, `10` e `20`. Ao trocar `10` por `12`, o resultado passa a **12 kN**. O cabeçalho exibido pode ser renomeado sem refazer a referência. As colunas de entrada são acessíveis em qualquer posição da folha, inclusive em definições globais e expressões usadas por gráficos.

Use **Tab**, **Enter** e as setas para percorrer as células. **Shift** com as setas ou com um clique seleciona um retângulo. **Inserir linha** e **Remover linha** atuam sobre a linha ativa. **Desfazer** recupera a última edição da memória. Para colar um retângulo de outra planilha, posicione-se na célula inicial e use **Ctrl/⌘+V**. Confira as coordenadas e confirme em **Aplicar colagem**. A tabela ganha linhas ou colunas quando necessário. Uma colagem com erro não altera os dados. Se você editar a tabela durante a prévia, cole novamente para confirmar a área atualizada. **Copiar seleção** leva as células na ordem das linhas, com tabulações entre as colunas.

No inspetor, escolha **Origem dos dados → Resultado de equação** e vincule uma equação. **Ver resultados** mostra os valores calculados em uma grade de leitura. Use as setas ao lado da contagem de linhas para percorrer a tabela. **Selecionar toda a tabela** inclui as linhas fora da janela na cópia. A folha e a prévia de impressão mostram até as quatro primeiras linhas e indicam a contagem total. Cada tabela de entrada admite até 1.000 linhas e 20 colunas.

### Importar e exportar CSV

Em **Editar tabela**, escolha **Importar CSV**. O padrão é ponto e vírgula entre campos, vírgula decimal e primeira linha como cabeçalho. Também é possível usar vírgula ou tabulação como delimitador e ponto decimal. O leitor aceita UTF-8 com ou sem BOM, quebras de linha de Windows e Linux e campos entre aspas. Dentro de um campo entre aspas, duplique cada aspa literal.

Associe as unidades nas colunas da prévia. Um erro nos dados indica a linha e a coluna. Um arquivo que não é UTF-8 é rejeitado antes da prévia. A tabela muda apenas ao confirmar em **Aplicar importação**. Os identificadores das colunas que permanecem na mesma posição são conservados. **Desfazer** restaura a tabela anterior.

Em uma tabela de entrada ou de resultado, selecione o retângulo com **Shift** e as setas. **Exportar CSV** mostra o intervalo escolhido. **Gravar CSV** leva apenas as linhas e colunas selecionadas, na mesma ordem, com os cabeçalhos e todos os dígitos das células. O arquivo é gravado em UTF-8 com BOM e quebras CRLF.

Se houver unidades, o arquivo inclui um registro de unidades logo após o cabeçalho. O primeiro campo começa com `#unidades:` e contém a unidade da primeira coluna. Cada campo seguinte contém a unidade da coluna correspondente. A importação reconhece esse registro e preenche as unidades da prévia. Neste exemplo há duas colunas e duas linhas de dados.

```text
"Deslocamento; medição";Força
#unidades:mm;kN
0;0
2,5;12,5
```

### Interpolar uma curva tabulada

Use `interpolar(X; Y; x)` para obter a ordenada correspondente à consulta `x`. Informe pelo menos dois pares em vetores ou matrizes de uma coluna. Os comprimentos devem ser iguais e as abscissas devem crescer estritamente. As unidades podem variar de escala dentro de cada coleção, como `mm` e `cm`, desde que tenham a mesma dimensão. A consulta precisa ter a dimensão de `X`. O resultado usa a unidade da primeira ordenada, a menos que a região especifique uma unidade de saída.

```text
X := [0 mm; 2 mm; 4 mm]
Y := [0 kN; 10 kN; 30 kN]
interpolar(X; Y; 3 mm)
```

Entre dois pontos, a função calcula a fração percorrida na abscissa e aplica a mesma fração ao segmento entre as ordenadas. Tanto `3 mm` quanto `0,3 cm` retornam **20 kN**. O domínio inclui os dois extremos. Consultar `4 mm` retorna **30 kN**. Uma consulta ligeiramente fora do intervalo pode ser ajustada ao extremo para compensar o arredondamento de conversões de unidade. Consultas internas são interpoladas. Fora dessa margem, a função mostra os limites do domínio e não extrapola.

Para manter o vínculo com medições, use as referências copiadas da tabela, como `interpolar(dados(colX); dados(colForca); 3 mm)`. Alterar a última força de `30` para `34 kN` recalcula a consulta para **22 kN**. No editor, procure **interpolar** em **Sugestões** e pressione **F1** para consultar a assinatura e inserir o modelo ou o exemplo.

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

Pressione **F1** para abrir a ajuda offline da sugestão selecionada ou do símbolo sob o cursor, inclusive variáveis com letras gregas. Para funções nativas, a ajuda inclui assinatura, ordem dos argumentos, domínio, unidades e um exemplo que pode ser inserido na fórmula. **Inserir modelo** posiciona o cursor no primeiro argumento. **Esc** ou **Voltar à fórmula** restauram a seleção e o texto em edição. Se já houver uma chamada com parênteses, a conclusão completa apenas o nome e preserva os argumentos. [Percurso com teclado e leitor de tela](ACESSIBILIDADE.md)

## Unidades do documento

Em **Arquivo → Unidades do documento**, cadastre um símbolo, um fator positivo e sua referência. Por exemplo, para `uFrc = 2 kN`, informe `uFrc`, `2` e `kN`. Use `3 uFrc` ou `3*@uFrc` para obter 6 kN. Em outra equação, `10 kN` com **Unidade de saída** `uFrc` exibe 5 uFrc. A lista de sugestões e sua ajuda por **F1** mostram o fator, a referência e a dimensão.

Referências podem ser compostas, como `N/mm²`, e usar outras unidades do cadastro em qualquer ordem. O painel aponta símbolos reservados ou repetidos, referências ausentes, ciclos e escalas inválidas. As unidades válidas continuam disponíveis. O cadastro guarda escalas proporcionais. Para temperaturas com deslocamento use as escalas já disponíveis no editor. Uma conversão incompatível mostra a dimensão calculada e a pedida na saída. A definição física permanece disponível para outras equações. Por exemplo, uma tensão de 4 MPa também vale 4 N/mm² e não pode ser exibida em metros.

## Retomar uma expressão incompleta

Ao aplicar uma fórmula incompleta ou uma construção ainda sem representação, o editor indica o problema e oferece **Guardar rascunho**. Use essa ação e salve a memória. Ao reabrir, um duplo clique recupera a entrada linear original ou a estrutura do MathLive, inclusive o espaço vazio de uma fração. Complete a expressão e pressione **Enter** para recalcular. As regiões independentes continuam disponíveis durante a correção.

O conjunto de referência publica expressões em ordem de leitura, com o valor e a unidade esperados ou a árvore para definições de função. Os testes percorrem edição visual e linear, gravação e reabertura. [Expressões de referência](../examples/gramatica.json)
