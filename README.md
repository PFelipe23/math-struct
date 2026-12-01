# MathStruct

Editor de memórias de cálculo em folha livre do [OpenStruct](https://openstruct.com.br). Escreva equações com unidades, posicione textos, croquis e gráficos, revise a origem dos resultados e imprima o próprio documento em A4, A3 ou Carta. A versão 0.1.0 funciona no navegador e tem um aplicativo Tauri 2 para Windows e Linux.

![Folha da viga biapoiada aberta no MathStruct](docs/mathstruct.png)

## Experimentar

[Abra o MathStruct no navegador](https://mathstruct-openstruct.vercel.app/) ou execute a versão local com as instruções a seguir.

Use Node.js 22.12 ou superior e npm. A instalação das dependências requer internet. Os cálculos, o editor, as fontes, os exemplos e os arquivos funcionam localmente depois da instalação.

```sh
git clone https://github.com/ricardocorsini/math-struct.git
cd math-struct
npm ci
npm run dev
```

Abra **http://127.0.0.1:1420**. Para servir a compilação de produção, execute `npm run build` e `npm run preview`.

1. Abra a folha **Viga biapoiada**. Selecione **Vão livre** e mude a expressão no inspetor para `L := 8 m`. O momento máximo passa de 54 para 96 kN·m e o diagrama passa a ter seu pico em 4 m.
2. Digite `L := 600 cm` e confira o retorno a 54 kN·m. Na equação do momento, ative **Mostrar substituição** e clique em uma das definições usadas para conferir sua origem.
3. Dê dois cliques em uma equação para abrir o editor matemático. Outra opção é clicar em um espaço livre e começar a digitar. A área cresce para a direita e para baixo à medida que você rola. Arraste a alça esquerda para mover uma região e a direita para mudar a largura. O navegador localiza qualquer região do documento.
4. Selecione **Páginas**, crie uma página, insira **Vínculo** e escolha a equação do momento. Selecione o título da página no navegador e use **Subir página** para transformá-la na capa. O vínculo leva à equação em outra página.
5. **Salvar** grava um arquivo `.mathstruct`. **Arquivo → Abrir arquivo** restaura a memória. **Exportar PDF** abre a prévia. Confira as páginas e clique em **Imprimir ou salvar PDF**. Selecione o destino PDF, o papel e a orientação configurados em **Papel e quebras**, escala de 100% e desative cabeçalhos do navegador quando oferecidos.

Na **Área livre**, arraste com a ferramenta **Mão** ou com o botão central do mouse para percorrer a memória. Use **Ctrl** (ou **⌘**) com a roda para aproximar um símbolo sob o ponteiro. Com o teclado, **Ctrl/⌘ + mais ou menos** aplica zoom no foco e as **setas** rolam a área quando não há regiões selecionadas. **Enquadrar conteúdo** (`Alt+1`) mostra todas as regiões. **Voltar à seleção** (`Alt+2`) centraliza a região e recupera o zoom que você usava antes de enquadrar. O botão **1:1** restaura 100%.

### Editar na folha

Dê dois cliques em uma região ou pressione **Enter** com a região em foco. O campo de edição aparece na mesma posição nas vistas **Área livre** e **Páginas**. Nas equações, escolha a notação matemática ou a entrada linear. Dois cliques na descrição editam o rótulo. **Shift+Enter** também abre o rótulo de equações, gráficos, imagens e vínculos quando estão em foco.

No texto, **Enter** começa um parágrafo e **Shift+Enter** insere uma quebra de linha no mesmo parágrafo. A largura controla a quebra visual das linhas. Use a alça direita para ajustar a largura enquanto escreve. O seletor **Título de seção** transforma o texto em título.

**Ctrl/⌘+Enter** ou o botão **Aplicar** confirma a edição. **Esc** cancela e devolve o foco à região. Em equações e rótulos, **Enter** também confirma. Ao selecionar outra região ou salvar, o MathStruct aplica a edição válida. **Desfazer** recupera o conteúdo anterior de uma vez.

### Rastrear um erro de cálculo

Clique na contagem de erros no rodapé e escolha o **Resultado investigado**. O inspetor mostra o caminho da **Causa inicial** até esse resultado. Clique em uma etapa para localizar a região na folha e ver o operador ou argumento destacado. Na origem, abra **Resultados afetados** para ver quais cálculos dependem dela. **Voltar ao resultado investigado** recupera a seleção inicial. Ao corrigir ou mover uma definição, a cadeia acompanha o recálculo da memória.

### Selecionar e reorganizar regiões

Arraste no espaço vazio para desenhar um retângulo: todas as regiões que ele tocar, mesmo parcialmente, entram na seleção. **Shift**, **Ctrl** ou **⌘ + clique** adicionam ou retiram uma região; o retângulo com modificador acrescenta regiões à seleção atual. O rodapé informa a quantidade selecionada. **Esc** limpa a seleção ou cancela a prévia de um arraste.

Arraste a alça esquerda de qualquer região selecionada para mover o grupo. As **setas** movem em 1 px lógico; **Shift + setas**, em 8 px. O grupo mantém o espaçamento, inclusive com grade, zoom, rolagem e no limite da origem. Um arraste ou uma sequência de repetições de uma seta mantida pressionada é uma única edição para **desfazer/refazer**. A posição resultante determina a ordem espacial de cálculo.

**Ctrl/⌘ + A** seleciona todas as regiões, inclusive em outras páginas. **Delete** ou **Backspace** excluem o grupo. Para duplicar a seleção, use o botão **Duplicar seleção** ou **Ctrl/⌘ + D**. Uma única ação de desfazer remove a cópia inteira.

**Ctrl/⌘ + C**, **X** e **V** copiam, recortam e colam regiões. Clique em um espaço vazio para marcar o canto superior esquerdo da colagem. Colagens sucessivas deslocam o grupo em 16 px. Ao copiar uma equação junto com seu vínculo, o novo vínculo acompanha a cópia. Um vínculo copiado sozinho mantém sua origem na mesma memória. Em outra memória, aparece **Origem ausente** até você escolher a **Equação de origem** no inspetor.

Em um editor de texto, a seleção de regiões é colada como texto legível. Dentro da fórmula, selecione o trecho desejado para copiar, por exemplo, só o numerador de uma fração. Os editores de texto e matemática usam seus próprios atalhos de seleção e área de transferência.

### Vistas e impressão

**Área livre** é a vista inicial. **Limites** sobrepõe a área útil, as margens e as quebras manuais ao mesmo espaço de cálculo. **Páginas** mostra cada faixa no papel, com cabeçalho e rodapé. Alternar entre as vistas conserva seleção, posições, vínculos e resultados; ao voltar à Área livre, a região ativa recupera o foco.

Em **Papel e quebras**, escolha A4, A3 ou Carta, retrato/paisagem e as quatro margens em milímetros. As alterações atualizam Limites, Páginas e o tamanho de papel enviado à impressão. O modelo mantém a reserva de cabeçalho e rodapé dos documentos antigos. Margens que deixam menos de 90 px de conteúdo são recusadas.

No inspetor, marque **Rascunho (omitir do relatório)** para manter uma conta auxiliar na folha. As regiões seguintes continuam usando o valor calculado. A prévia identifica as origens de rascunho dos resultados e permite abri-las no editor. Desmarque a opção para voltar a emitir a região.

Em **Papel e quebras → Identificação do relatório e padrão do escritório**, informe obra, autor, revisão e rodapé. Você pode incluir o nome do arquivo e incorporar uma imagem PNG, JPEG ou WebP de até 512 KiB. **Primeira página diferente** permite acrescentar um texto de abertura e mostrar a imagem apenas na primeira folha. A numeração usa as folhas físicas do relatório completo, inclusive quando você emite só um intervalo.

**Salvar padrão do escritório** reutiliza papel, margens e identificação nos novos documentos deste perfil. **Aplicar padrão nesta memória** copia as configurações para o arquivo aberto. Cada arquivo salvo leva a própria identificação e imagem.

Na saída em papel, somas, diferenças e comparações podem continuar na linha seguinte. Frações, subscritos, sinais unários e valores com unidade permanecem agrupados. Quando possível, a paginação antecipa a quebra para imprimir a equação, a substituição e o resultado juntos. Se um grupo exceder o espaço útil, confira o aviso na prévia e ajuste a escala, a orientação ou o formato do papel.

O **Diagnóstico de impressão** identifica sobreposições, cortes no papel ou na área selecionada e exclusões previstas. Escolha uma região para localizá-la na área livre. Em **Prévia da separação**, confira a nova coordenada Y e as mudanças na ordem de cálculo e nas definições usadas. **Aplicar separação** move apenas a região escolhida. Use **Desfazer** para restaurar a posição anterior.

Na prévia de **Exportar PDF**, escolha todo o conteúdo ou delimite um retângulo por X, Y, largura e altura em pixels lógicos. Em **Manter 100%**, regiões que atravessam uma margem continuam na folha seguinte. **Ajustar à largura** reduz o conteúdo largo para uma coluna. Leia as páginas da esquerda para a direita e depois de cima para baixo. Os botões de página permitem conferir os recortes. Para emitir apenas algumas folhas, informe números ou intervalos como `2-3, 5`. Cada plano admite até 256 páginas.

Informe uma coordenada **Y** para inserir uma quebra. Selecione uma quebra existente para movê-la ou removê-la. Em **Limites**, também é possível arrastar a linha (Esc cancela) ou usar ↑/↓ (Shift: 10 px). Cada gesto entra no histórico e pode ser desfeito/refeito. Estas operações mudam apenas a projeção de impressão: nenhuma região é deslocada. A origem Y=0 é fixa. Os comandos antigos **Subir/Descer/Excluir página**, no inspetor, continuam operando sobre a página e seu conteúdo.

A vista **Páginas** usa as faixas das quebras manuais. Conteúdo além do papel continua disponível em **Área livre** e **Limites**. Ao exportar, a prévia de **Manter 100%** mostra os recortes em ambos os eixos, e **Ajustar à largura** organiza o conteúdo largo em uma coluna.

### Alinhar, distribuir e ajustar espaço

Abra **Organizar** para alinhar duas ou mais regiões pelas bordas esquerda/direita/topo/base ou pelos centros. Os comandos usam o retângulo total da seleção como referência e medem a apresentação real em escala lógica, inclusive texto quebrado, fórmulas e regiões fora da tela. **Distribuir horizontalmente/verticalmente** exige pelo menos três regiões: mantém os extremos e iguala os espaços livres entre as bordas. Quando não há espaço suficiente, o comando pede que os extremos sejam afastados. A grade não arredonda estes comandos. Cada operação é uma edição única; os cálculos acompanham a nova ordem espacial.

Para inserir espaço entre linhas, informe a **Linha Y** e o **Espaço**, em pixels lógicos, ou clique no vazio e use **Usar ponto de inserção**. São movidas todas as regiões com o topo na linha ou abaixo dela, preservando X e a distância entre elas; as que começam acima ficam fixas. **Retirar espaço…** mostra contornos na posição prevista, avisa sobre sobreposições entre regiões movidas e fixas e sobre mudanças na ordem de cálculo. Confira a prévia e use **Aplicar retirada** ou **Cancelar retirada**. Editar a memória invalida a prévia; Esc também a cancela. Nenhuma retirada desloca regiões para coordenadas negativas.

**Mostrar réguas** oferece px, mm, cm ou polegadas (conversão do documento: 96 px = 1 pol = 25,4 mm). A unidade da régua não altera o documento nem as unidades físicas das equações. Adicione guias verticais/horizontais no ponto de inserção, na região ativa ou na área visível. Arraste a linha ou use setas (Shift: 8 px); Delete remove a guia em foco. **Alinhar à guia** usa a borda esquerda/topo e a última guia da direção escolhida. Réguas e guias acompanham zoom/rolagem, são auxiliares da sessão, não são gravadas no arquivo e não aparecem na impressão. Movê-las não altera o histórico da memória.

### Modelos offline e revisões

Abra **Arquivo → Novo a partir de modelo…** para ver a galeria offline. **Viga biapoiada** e **Oscilador amortecido** vêm com cálculos e uma conferência. **Memória técnica A4** traz papel, margens, rodapé e estilo de equação, sem cálculos preenchidos. Cada uso cria uma memória independente e mantém os vínculos internos.

Consulte as hipóteses, as referências e o passo a passo em **Arquivo → Ficha do modelo…**. Registre uma revisão com código, data, autoria e resumo para documentar o que mudou. Salve o `.mathstruct` para guardar a ficha junto com os cálculos. Ao exportar **Todo o conteúdo**, a ficha recebe páginas próprias no PDF. [Guia e arquivos dos modelos](docs/MODELOS.md)

O formato de arquivo v2 guarda as regiões em coordenadas contínuas e registra a configuração de papel e as quebras separadamente. As memórias da v0.1 abrem com os mesmos títulos, vínculos e resultados. Sem uma preferência de modelo, a edição começa em **Área livre**. A exportação pagina o conteúdo nas duas direções, respeitando margens e quebras. A conversão do arquivo em disco ocorre ao salvar. [Formato e exemplo de migração](docs/FORMATO.md)

## Cálculo e revisão

Use `°C`, `°F` e `K` para temperaturas absolutas e `Δ°C`, `Δ°F` e `ΔK` para variações. Por exemplo, `30 °C − 20 °C` produz `10 Δ°C`, e `20 °C + 18 Δ°F` produz `30 °C`. O campo **Unidade de saída** muda a escala de apresentação. Uma variação exibida em kelvin conserva o rótulo `ΔK`.

O inspetor mostra **Símbolos da expressão** e a origem de cada variável. No editor, **Papéis dos símbolos** permite escolher uma ocorrência: `@m` fixa a unidade metro e `$m` exige uma variável, enquanto `m` usa o escopo. **Apresentação matemática** configura fonte, tamanho, cor e negrito sem alterar nomes ou valores. [Política de nomes, constantes e unidades](docs/GRAMATICA.md#consultar-e-escolher-o-papel-de-um-símbolo)

Para comparar grandezas, use `L == 125 cm`. Para escolher como exibir produtos, use **Multiplicação na folha** no inspetor. Uma expressão incompleta pode ser guardada como rascunho e retomada após reabrir o arquivo. [Gramática e exemplos de referência](docs/GRAMATICA.md)

- Defina variáveis e funções com `:=`. Uma expressão isolada ou terminada em `=` exibe seu resultado. `M_max` possui subscrito literal. Use `;` entre argumentos e vírgula ou ponto para decimais.
- Use `+`, `-`, `*`, `/`, `^`, parênteses, `sqrt`, `abs`, `sin`, `cos`, `tan`, `exp`, `ln`, `log`, `min` e `max`. `ln` é o logaritmo natural e `log` usa base 10. Há constantes `pi` e `e`. A multiplicação pode ser escrita como `q * L`. `qL` é um único nome.
- Grandezas incluem comprimentos, massas, forças, tensões, tempos e ângulos, com unidades como mm, cm, m, kg, N, kN, kgf, tf, MPa, s, rad e deg. Indique a unidade de saída no inspetor, inclusive composta, como `kN*m`, `N/mm^2` ou `cm^4`. A precisão de apresentação é independente do valor usado nas contas seguintes.
- Uma unidade junto a um valor, como `3 m`, é identificada na expressão. Use `@m` para escrever a unidade explicitamente em uma expressão onde `m` também é um nome de variável. O editor visual aceita um subconjunto de LaTeX para frações, potências, raízes, nomes, letras gregas e funções.
- Para resolver uma raiz de `f(x) := x^2 - 2` entre 1 e 2, escreva `r := raiz(f; 1; 2; 1e-10; 100)`. O inspetor mostra separadamente estimativa, erro em `x`, resíduo e convergência. [Bisseção e exemplos com unidades](docs/GRAMATICA.md#encontrar-uma-raiz-em-um-intervalo)
- Em **Matrizes**, edite as células e ajuste linhas e colunas na folha. Use `transposta(A)`, `A*B`, `linha(A; i)` e `coluna(A; j)` para calcular com a matriz. [Sintaxe, índices e exemplos de matrizes](docs/GRAMATICA.md#editar-matrizes-e-operar-com-linhas-e-colunas)
- `u := resolverLinear(K; F)` resolve `K*u = F` e devolve uma coluna. Confira o método, o resíduo e o alerta de condicionamento no inspetor e na prévia de impressão. [Sistemas lineares e unidades](docs/GRAMATICA.md#resolver-um-sistema-linear)
- Em **Intervalos e somatórios**, gere vetores crescentes ou decrescentes, some parcelas com Σ e preencha matrizes por índice. [Intervalos e somatórios](docs/GRAMATICA.md#intervalos-e-somatórios)
- Em **Editar tabela → Importar CSV**, traga medições com cabeçalhos e unidades. Use **Referência** para levar uma coluna à fórmula e **Exportar CSV** para gravar só o trecho selecionado. [Tabelas de dados e CSV](docs/GRAMATICA.md#tabelas-de-dados)
- Use **Arquivo → Unidades do documento** para cadastrar escalas próprias. No editor, **Sugestões** completa símbolos e funções disponíveis. Pressione **F1** para consultar a ajuda offline. [Sugestões e ajuda](docs/GRAMATICA.md#sugestões-e-ajuda-de-funções)
- Use **Alt+Page Up / Page Down** para focar as regiões pela ordem da folha, inclusive fora da tela. O leitor de tela anuncia a expressão, o valor, a unidade ou o erro. [Atalhos e verificação com leitor de tela](docs/ACESSIBILIDADE.md)
- Em **Âncora e navegação**, no inspetor, nomeie uma região e crie vínculos para ela, para outra memória ou para um site. **Alt+←** leva de volta ao vínculo. **Resultado vinculado** continua sendo o recurso para mostrar o valor de uma equação. [Como criar e reparar vínculos](docs/NAVEGACAO.md)
- Em **Arquivo → Estilos da memória**, crie e reutilize estilos de parágrafo e matemática. O editor de texto aceita títulos, listas e ênfase por trecho. As cores e a formatação podem ser conferidas na prévia do PDF. [Guia de estilos](docs/ESTILOS.md)
- Em **Arquivo → Central de ajuda**, pesquise funções, operadores e erros. Abra os cadernos como cópia ou insira só um exercício na memória. Favoritos e anotações são locais, e o conteúdo da ajuda funciona sem conexão depois de carregar o editor. [Guia da ajuda e dos cadernos](docs/AJUDA.md)
- O motor percorre as regiões por posição vertical e horizontal no documento. Uma redefinição vale da sua posição em diante. Cada função conserva as definições disponíveis na sua criação. Um erro de cálculo invalida seus consumidores. O vínculo exibe o resultado de uma região específica após a avaliação da memória.
- Use **Verificação** para registrar um critério como `S ≤ R`. Informe expressões com unidades ou vincule equações anteriores. A folha e o PDF mostram os valores, suas origens, a relação S/R e a conclusão por escrito. [Verificações com critério e conclusão](docs/GRAMATICA.md#registrar-uma-verificação-na-folha)
- O gráfico XY começa com 81 pontos e refina os trechos que precisam de mais amostras. As lacunas são mantidas na folha e na impressão. O inspetor informa o número de avaliações. [Amostragem de curvas](docs/GRAMATICA.md#amostragem-de-curvas-no-gráfico-xy)
- Rascunhos automáticos são gravados no IndexedDB do navegador ou aplicativo, separados dos arquivos `.mathstruct`. O rodapé confirma quando a transação terminou; **Arquivo → Rascunhos e revisões…** permite recuperar versões anteriores com data e tamanho. Um arquivo salvo explicitamente continua sendo a cópia portátil.

## Rascunhos e recuperação local

Após confirmar uma alteração na folha, a gravação automática aguarda uma pausa de 250 ms e conserva as cinco últimas revisões confirmadas de cada documento. Metadados e conteúdo são atualizados na mesma transação IndexedDB; uma interrupção ou falha de quota não remove a revisão válida anterior. O aplicativo tenta iniciar a gravação pendente quando a janela é ocultada ou fechada, mas um encerramento abrupto pode perder alterações que ainda não receberam a confirmação no rodapé.

Na inicialização, a última revisão válida da memória usada pela janela é aberta como ponto de partida. O painel **Rascunhos locais e revisões anteriores** apresenta a escolha de revisão; ele também está disponível no menu **Arquivo**. Recuperar uma revisão abre um rascunho, sem escrever no arquivo original. Use **Salvar** ou **Salvar como** para produzir o arquivo portátil. O painel distingue revisões automáticas, importações antigas, revisões concorrentes e a data do último salvamento explícito registrado.

Os rascunhos válidos antigos de localStorage (v1 e v2) são importados uma única vez por conteúdo; as chaves antigas são preservadas. Dados grandes novos ficam apenas no IndexedDB. Ao abrir um documento diferente, a revisão pendente é encaminhada para gravação antes da troca. O arquivo portátil mantém o limite de 16 MiB existente.

Duas janelas usam controle de revisão dentro da transação. Uma janela não troca automaticamente o conteúdo em edição quando outra grava. Se ambas alterarem a mesma memória, a versão concorrente é preservada em um ramo separado e a gravação automática daquela janela é pausada. **Salvar uma cópia** gera outra identidade de documento; recuperar uma revisão permite retomá-la deliberadamente. Além das cinco revisões normais, a última versão concorrente de cada janela é mantida. As janelas também notificam novas revisões quando BroadcastChannel está disponível; a proteção transacional independe desse canal.

Se IndexedDB ou a quota não estiverem disponíveis, o aviso permite salvar uma cópia pelo fluxo normal e tentar a gravação local novamente. O aplicativo não substitui nem remove arquivos salvos por causa de uma falha de rascunho. Armazenamento local pode ser removido pelo navegador ou pelo usuário: mantenha também arquivos explícitos.

## Desktop e distribuição

Com os [pré-requisitos do Tauri 2](https://v2.tauri.app/start/prerequisites/) instalados, use `npm run desktop:dev`. Para empacotar, execute `npm run desktop:build -- --bundles nsis` no Windows ou `npm run desktop:build -- --bundles appimage` no Linux. Os pacotes ficam em `src-tauri/target/release/bundle`.

O identificador desktop é `br.com.openstruct.mathstruct`. Instale pelo Struct Launcher ou baixe um pacote assinado no hub do OpenStruct. A configuração do Windows x86_64 usa NSIS por usuário. O Linux x86_64 usa AppImage. A esteira gera artefatos de teste de ambos os sistemas e o pacote web. A identidade do MathStruct reúne o retrato de Pitágoras e o símbolo de somatório sobre fundo carmim. [Notas de versão](.github/release-notes) · [Instaladores](https://github.com/ricardocorsini/openstruct-catalog/releases?q=mathstruct)

O roteiro de homologação documenta como repetir a instalação, o uso offline, a impressão, a atualização e a desinstalação dos pacotes. [Homologação desktop](docs/HOMOLOGACAO-DESKTOP.md)

## Código e validação

| Área | Localização |
|---|---|
| Avaliação escalar e dimensional, notação, formato aberto | [src/core](src/core) |
| Folha, gráficos, editor, impressão e navegação | [src/ui](src/ui) |
| Documentos didáticos | [src/data](src/data) |
| Integração nativa e salvamento com troca atômica | [src-tauri](src-tauri) |
| Especificação e tarefas | [Formato do documento](docs/FORMATO.md) · [40 tarefas do MVP](docs/MVP.md) · [Revisão do guia do Mathcad e 37 tarefas pós-MVP](docs/GUIA-MATHCAD-14.md) |

O [JSON Schema do MathStruct](schemas/mathstruct.schema.json) e os [arquivos de referência](docs/FORMATO.md#esquema-e-arquivos-de-referência) permitem verificar documentos v1 e v2 fora do aplicativo.

```sh
npm run check
npm run benchmark:engine
npm run build
npx playwright install chromium
npm run test:e2e
cargo test --locked --manifest-path src-tauri/Cargo.toml
```

As [referências numéricas e medições do motor](docs/BENCHMARKS.md) explicam as tolerâncias dos testes e como repetir o benchmark de recálculo em 300 regiões.

Os testes de exportação no navegador usam o executável `pdftotext` (Poppler) para conferir o texto de cada página do PDF. Os testes verificam resultados analíticos da viga e do oscilador, unidades incompatíveis, escopo, edição visual, arquivos e impressão em diferentes formatos. O motor consome as operações permitidas de math.js. MathLive cuida da escrita e apresentação. A interface é React com TypeScript e Vite. O código do MathStruct usa a [licença MIT](LICENSE).
