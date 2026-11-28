# MathStruct

Editor de memórias de cálculo em folha livre do [OpenStruct](https://openstruct.com.br). Escreva equações com unidades, posicione textos, croquis e gráficos, revise a origem dos resultados e imprima o próprio documento em A4. A versão 0.1.0 funciona no navegador e tem um aplicativo Tauri 2 para Windows e Linux.

![Folha da viga biapoiada aberta no MathStruct](docs/mathstruct.png)

## Experimentar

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
5. **Salvar** grava um arquivo `.mathstruct`. **Arquivo → Abrir arquivo** restaura a memória. **Exportar PDF** abre a impressão do sistema. Selecione o destino PDF, papel A4, escala de 100% e desative cabeçalhos do navegador quando oferecidos.

Na **Área livre**, arraste com a ferramenta **Mão** ou com o botão central do mouse para percorrer a memória. Use **Ctrl** (ou **⌘**) com a roda para aproximar um símbolo sob o ponteiro. Com o teclado, **Ctrl/⌘ + mais ou menos** aplica zoom no foco e as **setas** rolam a área quando não há regiões selecionadas. **Enquadrar conteúdo** (`Alt+1`) mostra todas as regiões. **Voltar à seleção** (`Alt+2`) centraliza a região e recupera o zoom que você usava antes de enquadrar. O botão **1:1** restaura 100%.

### Editar na folha

Dê dois cliques em uma região ou pressione **Enter** com a região em foco. O campo de edição aparece na mesma posição nas vistas **Área livre** e **Páginas**. Nas equações, escolha a notação matemática ou a entrada linear. Dois cliques na descrição editam o rótulo. **Shift+Enter** também abre o rótulo de equações, gráficos, imagens e vínculos quando estão em foco.

No texto, **Enter** começa um parágrafo e **Shift+Enter** insere uma quebra de linha no mesmo parágrafo. A largura controla a quebra visual das linhas. Use a alça direita para ajustar a largura enquanto escreve. O seletor **Título de seção** transforma o texto em título.

**Ctrl/⌘+Enter** ou o botão **Aplicar** confirma a edição. **Esc** cancela e devolve o foco à região. Em equações e rótulos, **Enter** também confirma. Ao selecionar outra região ou salvar, o MathStruct aplica a edição válida. **Desfazer** recupera o conteúdo anterior de uma vez.

### Selecionar e reorganizar regiões

Arraste no espaço vazio para desenhar um retângulo: todas as regiões que ele tocar, mesmo parcialmente, entram na seleção. **Shift**, **Ctrl** ou **⌘ + clique** adicionam ou retiram uma região; o retângulo com modificador acrescenta regiões à seleção atual. O rodapé informa a quantidade selecionada. **Esc** limpa a seleção ou cancela a prévia de um arraste.

Arraste a alça esquerda de qualquer região selecionada para mover o grupo. As **setas** movem em 1 px lógico; **Shift + setas**, em 8 px. O grupo mantém o espaçamento, inclusive com grade, zoom, rolagem e no limite da origem. Um arraste ou uma sequência de repetições de uma seta mantida pressionada é uma única edição para **desfazer/refazer**. A posição resultante determina a ordem espacial de cálculo.

**Ctrl/⌘ + A** seleciona todas as regiões, inclusive em outras páginas. **Delete** ou **Backspace** excluem o grupo. Para duplicar a seleção, use o botão **Duplicar seleção** ou **Ctrl/⌘ + D**. Uma única ação de desfazer remove a cópia inteira.

**Ctrl/⌘ + C**, **X** e **V** copiam, recortam e colam regiões. Clique em um espaço vazio para marcar o canto superior esquerdo da colagem. Colagens sucessivas deslocam o grupo em 16 px. Ao copiar uma equação junto com seu vínculo, o novo vínculo acompanha a cópia. Um vínculo copiado sozinho mantém sua origem na mesma memória. Em outra memória, aparece **Origem ausente** até você escolher a **Equação de origem** no inspetor.

Em um editor de texto, a seleção de regiões é colada como texto legível. Dentro da fórmula, selecione o trecho desejado para copiar, por exemplo, só o numerador de uma fração. Os editores de texto e matemática usam seus próprios atalhos de seleção e área de transferência.

### Alinhar, distribuir e ajustar espaço

Abra **Organizar** para alinhar duas ou mais regiões pelas bordas esquerda/direita/topo/base ou pelos centros. Os comandos usam o retângulo total da seleção como referência e medem a apresentação real em escala lógica, inclusive texto quebrado, fórmulas e regiões fora da tela. **Distribuir horizontalmente/verticalmente** exige pelo menos três regiões: mantém os extremos e iguala os espaços livres entre as bordas. Quando não há espaço suficiente, o comando pede que os extremos sejam afastados. A grade não arredonda estes comandos. Cada operação é uma edição única; os cálculos acompanham a nova ordem espacial.

Para inserir espaço entre linhas, informe a **Linha Y** e o **Espaço**, em pixels lógicos, ou clique no vazio e use **Usar ponto de inserção**. São movidas todas as regiões com o topo na linha ou abaixo dela, preservando X e a distância entre elas; as que começam acima ficam fixas. **Retirar espaço…** mostra contornos na posição prevista, avisa sobre sobreposições entre regiões movidas e fixas e sobre mudanças na ordem de cálculo. Confira a prévia e use **Aplicar retirada** ou **Cancelar retirada**. Editar a memória invalida a prévia; Esc também a cancela. Nenhuma retirada desloca regiões para coordenadas negativas.

**Mostrar réguas** oferece px, mm, cm ou polegadas (conversão do documento: 96 px = 1 pol = 25,4 mm). A unidade da régua não altera o documento nem as unidades físicas das equações. Adicione guias verticais/horizontais no ponto de inserção, na região ativa ou na área visível. Arraste a linha ou use setas (Shift: 8 px); Delete remove a guia em foco. **Alinhar à guia** usa a borda esquerda/topo e a última guia da direção escolhida. Réguas e guias acompanham zoom/rolagem, são auxiliares da sessão, não são gravadas no arquivo e não aparecem na impressão. Movê-las não altera o histórico da memória.

Outros pontos de partida são **Arquivo → Novo documento** e o exemplo de vibração livre **Oscilador amortecido**. As duas [folhas de exemplo](examples) também podem ser abertas como arquivos.

O formato de arquivo v2 guarda as regiões em coordenadas contínuas e registra as quebras A4 separadamente. As memórias da v0.1 abrem com os mesmos títulos, vínculos e resultados. A edição começa em **Área livre**. A grade e os contornos são opções de edição. A impressão usa as folhas da vista **Páginas** e recorta as regiões que ultrapassam suas margens físicas. A conversão do arquivo em disco ocorre ao salvar. [Formato e exemplo de migração](docs/FORMATO.md)

## Cálculo e revisão

- Defina variáveis e funções com `:=`. Uma expressão isolada ou terminada em `=` exibe seu resultado. `M_max` possui subscrito literal. Use `;` entre argumentos e vírgula ou ponto para decimais.
- Use `+`, `-`, `*`, `/`, `^`, parênteses, `sqrt`, `abs`, `sin`, `cos`, `tan`, `exp`, `ln`, `log`, `min` e `max`. `ln` é o logaritmo natural e `log` usa base 10. Há constantes `pi` e `e`. A multiplicação pode ser escrita como `q * L`. `qL` é um único nome.
- Grandezas incluem comprimentos, massas, forças, tensões, tempos e ângulos, com unidades como mm, cm, m, kg, N, kN, kgf, tf, MPa, s, rad e deg. Indique a unidade de saída no inspetor, inclusive composta, como `kN*m`, `N/mm^2` ou `cm^4`. A precisão de apresentação é independente do valor usado nas contas seguintes.
- Uma unidade junto a um valor, como `3 m`, é identificada na expressão. Use `@m` para escrever a unidade explicitamente em uma expressão onde `m` também é um nome de variável. O editor visual aceita um subconjunto de LaTeX para frações, potências, raízes, nomes, letras gregas e funções.
- O motor percorre as regiões por posição vertical e horizontal no documento. Uma redefinição vale da sua posição em diante. Cada função conserva as definições disponíveis na sua criação. Um erro de cálculo invalida seus consumidores. O vínculo exibe o resultado de uma região específica após a avaliação da memória.
- O gráfico XY avalia 81 amostras, incluindo os extremos. Pontos sem valor real interrompem o traçado. Em funções com polos, escolha intervalos contínuos. A amostragem desta versão é uniforme.
- Rascunhos automáticos são gravados no IndexedDB do navegador ou aplicativo, separados dos arquivos `.mathstruct`. O rodapé confirma quando a transação terminou; **Arquivo → Rascunhos e revisões…** permite recuperar versões anteriores com data e tamanho. Um arquivo salvo explicitamente continua sendo a cópia portátil.

## Rascunhos e recuperação local

Após confirmar uma alteração na folha, a gravação automática aguarda uma pausa de 250 ms e conserva as cinco últimas revisões confirmadas de cada documento. Metadados e conteúdo são atualizados na mesma transação IndexedDB; uma interrupção ou falha de quota não remove a revisão válida anterior. O aplicativo tenta iniciar a gravação pendente quando a janela é ocultada ou fechada, mas um encerramento abrupto pode perder alterações que ainda não receberam a confirmação no rodapé.

Na inicialização, a última revisão válida da memória usada pela janela é aberta como ponto de partida. O painel **Rascunhos locais e revisões anteriores** apresenta a escolha de revisão; ele também está disponível no menu **Arquivo**. Recuperar uma revisão abre um rascunho, sem escrever no arquivo original. Use **Salvar** ou **Salvar como** para produzir o arquivo portátil. O painel distingue revisões automáticas, importações antigas, revisões concorrentes e a data do último salvamento explícito registrado.

Os rascunhos válidos antigos de localStorage (v1 e v2) são importados uma única vez por conteúdo; as chaves antigas são preservadas. Dados grandes novos ficam apenas no IndexedDB. Ao abrir um documento diferente, a revisão pendente é encaminhada para gravação antes da troca. O arquivo portátil mantém o limite de 16 MiB existente.

Duas janelas usam controle de revisão dentro da transação. Uma janela não troca automaticamente o conteúdo em edição quando outra grava. Se ambas alterarem a mesma memória, a versão concorrente é preservada em um ramo separado e a gravação automática daquela janela é pausada. **Salvar uma cópia** gera outra identidade de documento; recuperar uma revisão permite retomá-la deliberadamente. Além das cinco revisões normais, a última versão concorrente de cada janela é mantida. As janelas também notificam novas revisões quando BroadcastChannel está disponível; a proteção transacional independe desse canal.

Se IndexedDB ou a quota não estiverem disponíveis, o aviso permite salvar uma cópia pelo fluxo normal e tentar a gravação local novamente. O aplicativo não substitui nem remove arquivos salvos por causa de uma falha de rascunho. Armazenamento local pode ser removido pelo navegador ou pelo usuário: mantenha também arquivos explícitos.

## Desktop e distribuição

Com os [pré-requisitos do Tauri 2](https://v2.tauri.app/start/prerequisites/) instalados, use `npm run desktop:dev`. Para empacotar, execute `npm run desktop:build -- --bundles nsis` no Windows ou `npm run desktop:build -- --bundles appimage` no Linux. Os pacotes ficam em `src-tauri/target/release/bundle`.

O identificador desktop é `br.com.openstruct.mathstruct`. A configuração do Windows usa NSIS por usuário. O Linux usa AppImage. A esteira gera artefatos de teste de ambos os sistemas e o pacote web. A publicação no catálogo assinado do Launcher é uma etapa futura. O ícone com o símbolo de somatório é provisório.

## Código e validação

| Área | Localização |
|---|---|
| Avaliação escalar e dimensional, notação, formato aberto | [src/core](src/core) |
| Folha, gráficos, editor, impressão e navegação | [src/ui](src/ui) |
| Documentos didáticos | [src/data](src/data) |
| Integração nativa e salvamento com troca atômica | [src-tauri](src-tauri) |
| Especificação e tarefas | [Formato do documento](docs/FORMATO.md) · [40 tarefas do MVP](docs/MVP.md) · [Revisão do guia do Mathcad e 37 tarefas pós-MVP](docs/GUIA-MATHCAD-14.md) |

```sh
npm run check
npm run build
npx playwright install chromium
npm run test:e2e
cargo test --locked --manifest-path src-tauri/Cargo.toml
```

Os testes verificam resultados analíticos da viga e do oscilador, unidades incompatíveis, escopo, edição visual, arquivos e impressão A4. O motor consome as operações permitidas de math.js. MathLive cuida da escrita e apresentação. A interface é React com TypeScript e Vite. O código do MathStruct usa a [licença MIT](LICENSE).
