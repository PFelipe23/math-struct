# Referências numéricas e recálculo do motor

## Referências de precisão

Execute `npm ci` e `npm test -- tests/numerical-references.test.ts` no checkout que deseja avaliar. Os casos usam `calculate`, o motor da folha. Os testes convertem o valor escalar de `Result.value` para a unidade indicada antes da comparação. Para curvas, leem a coordenada numérica amostrada. Para os solucionadores, leem também os relatórios de resíduo.

| Caso | Referência independente | Valor interno observado | Limite de erro e justificativa |
|---|---|---|---|
| Viga biapoiada com `q = 12 kN/m` e `L = 600 cm` | `M = qL²/8 = 54 kN·m` e `R = qL/2 = 36 kN` | `54 kN·m` e `36 kN` | Absoluto de `1e-12 kN·m` e `1e-12 kN`. Dá margem ao arredondamento da conversão para metros e das poucas operações nos valores nominais. |
| Primeiro ponto do [oscilador do exemplo](../examples/oscilador-amortecido.mathstruct) | Em `t = 0 s`, `exp(0) = cos(0) = 1` e `sin(0) = 0`. O deslocamento é `A_0 = 20 mm`. | `20 mm` no parâmetro e no gráfico | Absoluto de `1e-12 mm`, suficiente para arredondamento das operações e conversão de unidade. |
| Funções encadeadas com escalas extremas | `somarBase(x) = x + base` e `duplicar(x) = 2 × somarBase(x)`. Em `x = base/2`, o resultado é `3 × base`, convertido de N para kN. | `3e-253 kN` e `3e247 kN` para `base` de `1e-250 N` e `1e250 N` | Relativo de `1e-14` nos dois casos. O limite escala com o valor de referência e detecta até a perda total do valor pequeno. |
| Terço em uma chamada de função | `1/3` e `3 × (1/3) = 1` | `0.3333333333333333` e `1`, adimensionais | Absoluto de `2.220446049250313e-16` (`Number.EPSILON`). Corresponde ao espaçamento entre números consecutivos em torno de 1 pelo lado superior. |
| Sistema de rigidez | Com `K = [[3; 1]; [2; 7]] kN/m` e `F = [1000 N; 2 kN]`, a eliminação dá `u = [5/19; 4/19] m`. | `[0.2631578947368421; 0.21052631578947373] m` | Absoluto de `3e-15 m`, para diferenças de arredondamento nas operações da fatoração e substituição em um sistema de ordem 2. |
| Resíduo do sistema | `K·u − F = [0; 0] N` para a solução exata. O teste também multiplica os coeficientes originais pela solução calculada. | `[-2.842170943040401e-14; 2.2737367544323206e-13] N`. Norma máxima de `2.2737367544323206e-13 N` e resíduo escalonado de `5.204939558339048e-17`, adimensional. | Absoluto de `2e-12 N` por componente e na norma, da ordem do arredondamento acumulado de forças de milhares de newtons. Limite de `1e-15` para o escalonado, de poucas vezes a precisão da máquina. |
| Raiz dimensional | Para `f(x) = ((x / (1 m))² − 2) kN`, a raiz positiva é `√2 m`. Intervalo entre `1 m` e `200 cm`. | `1.4142135614529252 m` | Absoluto de `1e-9 m`, a tolerância de convergência em `x` passada como `0,000001 mm`. O intervalo final da bisseção fornece a cota de erro. |
| Resíduo da raiz | `f(√2 m) = 0 kN`. Avaliar `x² − 2` com `x` em metros dá uma conferência independente do resíduo reportado. | `−2.6026334580819822e-9 kN` | Absoluto de `3e-9 kN` em relação a zero, pois o módulo da derivada perto da raiz é inferior a `3 kN/m`. O teste aceita `2e-15 kN` entre o resíduo reportado e a avaliação independente, devido à aritmética de ponto flutuante e à conversão. |

O erro absoluto é `|observado − referência|`, na unidade do valor. O erro relativo divide essa diferença por `|referência|` e é adimensional. O resíduo escalonado do sistema divide `‖K·u − F‖∞` por `‖K‖∞‖u‖∞ + ‖F‖∞`. A bisseção mede a convergência em unidades de `x`, enquanto `f(x)` dá o resíduo na unidade da função.

A precisão de exibição do MathStruct limita algarismos significativos. A configuração 2 mostra `1/3` como `0,33` e a função que o triplica devolve `1`. Os testes alternam a precisão de 10 para 2 nas regiões dos solucionadores e conferem a igualdade dos valores internos e de toda a auditoria, incluindo a tolerância em `x` e os resíduos.

## Benchmark reproduzível de 300 regiões

No mesmo checkout, execute o comando abaixo depois de `npm ci`. Use um caminho novo para a cópia opcional do documento. Abra a cópia `.mathstruct` pela opção **Arquivo → Abrir arquivo** para inspecionar o caso na folha.

```sh
npm run --silent benchmark:engine -- --warmup 5 --repetitions 15 \
  --write-document /tmp/ms27-300.mathstruct > /tmp/ms27-300.json
```

O documento tem 298 equações, uma tabela e um gráfico XY de três séries. As equações incluem a definição `carga := 12 kN`, duas funções encadeadas e 295 chamadas da segunda função com posições de `1 cm` a `295 cm`. O gráfico sobrepõe as duas previsões e três medições. Ele usa cm nas abscissas e kN nas ordenadas, com a tabela em mm.

Cada repetição começa com o documento original e mede as três etapas abaixo em milissegundos.

1. **Carregamento** lê o arquivo local em UTF-8 e valida e desserializa suas regiões. As repetições usam o cache de arquivos do sistema operacional.
2. **Recálculo completo** executa `calculate` na folha carregada com `carga = 12 kN`.
3. **Edição e recálculo** troca o parâmetro para `16 kN` na memória e executa `calculate` novamente, como na edição feita na folha.

O aquecimento repete esse mesmo ciclo e é descartado. A cronometragem usa `performance.now()` e cobre as operações do motor em Node.js. A geração do caso, a validação dos resultados, a interface, a renderização e a inicialização do Vite ficam fora da medição. O relatório JSON inclui todas as amostras em ordem, as medianas, a versão, a revisão Git e o estado do checkout, o sistema operacional, o Node.js, a CPU e o paralelismo disponível. O tamanho e o SHA-256 identificam o documento.

O comando verifica, nas duas fases, as 295 respostas calculadas pela fórmula independente `1 + i × carga / 100` em kN e o último ponto de cada série. A resposta em `295 cm` passa de `36,4 kN` para `48,2 kN`. Em `300 cm`, as previsões passam de `36 kN` e `37 kN` para `48 kN` e `49 kN`, com a medição em `36 kN` nas duas fases. A tolerância absoluta é `1e-12` em cm e kN, para arredondamento das operações e conversões nos valores do caso.

### Medição de referência

MathStruct `0.2.0`, motor da revisão `0b5d492`, com o script MS-27 antes do commit. Debian 13, Linux `6.18.64` x64, Node.js `22.23.5`, AMD EPYC 9V74 e dois processadores lógicos disponíveis ao processo. Foram cinco ciclos de aquecimento e 15 repetições de uma folha de 300 regiões e 193.042 bytes.

| Etapa | Mediana (ms) | Mínimo a máximo (ms) |
|---|---:|---:|
| Carregamento | 1,64 | 1,56 a 3,31 |
| Recálculo completo em `12 kN` | 28,54 | 25,07 a 48,37 |
| Edição para `16 kN` e recálculo | 28,46 | 26,10 a 44,24 |

O SHA-256 do documento medido é `bcb9e9aa10b5c9fd9a75a64152b15888f3deaa9174c4833aabe26d42ee292851`. Para comparar duas revisões, registre o JSON de cada uma em uma máquina com o mesmo Node.js, as mesmas contagens e pouca carga concorrente. Confira o SHA-256 e compare as medianas junto com a dispersão observada nas amostras. A CI produz o artefato `MathStruct-engine-benchmark` com dois ciclos de aquecimento e cinco repetições. O tempo é informativo. Erros de cálculo ou divergências nas referências reprovam a execução.
