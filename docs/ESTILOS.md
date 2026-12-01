# Texto formatado e estilos no MathStruct

## Formatar na folha

Abra uma região de texto com **Enter** ou dois cliques. Posicione o cursor no parágrafo ou selecione vários parágrafos. A barra permite aplicar um estilo, trocar o alinhamento, definir o recuo e criar listas com marcadores ou numeradas. Itens consecutivos do mesmo tipo formam uma única lista.

| Teclas | No editor de texto |
|---|---|
| Ctrl/⌘+B, Ctrl/⌘+I, Ctrl/⌘+U | Alterna negrito, itálico ou sublinhado no trecho selecionado. |
| Enter / Shift+Enter | Inicia um parágrafo / insere uma quebra de linha no mesmo parágrafo. |
| Alt+T | Insere uma tabulação real. A largura em espaços pode ser ajustada na barra. |
| Ctrl/⌘+C / Ctrl/⌘+V | Copia e cola o conteúdo no campo de texto, incluindo acentos e tabulações. |
| Ctrl/⌘+Z / Ctrl/⌘+Shift+Z | Desfaz ou refaz alterações de conteúdo e formatação da edição atual. |
| Ctrl/⌘+Enter / Esc | Confirma a região ou cancela a edição. |

A prévia formatada dentro do editor acompanha o rascunho. Redimensionar uma região muda onde o texto quebra automaticamente, mas mantém os parágrafos, as quebras manuais e os itens da lista. A cópia da região inteira conserva a formatação e os estilos na mesma memória.

## Reutilizar um estilo

Em **Arquivo → Estilos da memória**, edite um estilo existente ou crie um novo nas categorias **Parágrafos** e **Matemática**. Um estilo nomeado pode ser usado como padrão da memória ou escolhido para parágrafos ou equações específicos. Renomear ou editar o estilo atualiza todas as regiões que o usam.

- **Texto.** O parágrafo usa seu estilo escolhido ou o padrão da memória. Um título legado continua associado ao estilo de título. Recuo, alinhamento, tabulação e ênfase aplicados localmente têm precedência sobre o estilo. **Herdar estilo** retira os ajustes locais do parágrafo, mantendo sua lista e a ênfase dos trechos.
- **Matemática.** Escolha o estilo em **Apresentação matemática**, no inspetor. Fonte, tamanho, cor e negrito ajustados na região prevalecem. **Herdar aparência do estilo** remove esses ajustes. Nenhum desses controles muda a expressão ou o resultado de uma equação.

## Conferir no PDF

Use **Estilos da memória** para escolher o fundo da folha e **Borda e fundo da região** no inspetor para personalizar uma região. Confira as cores e os tamanhos em **Exportar PDF**. A prévia indica regiões de texto ou equações com contraste estimado abaixo de 4,5:1. O PDF mantém o texto como texto, pesquisável e selecionável.

Arquivos antigos são interpretados como parágrafos ou títulos ao abrir. Os metadados de formatação são registrados ao aplicar a formatação, sem alterar o texto original nem a versão geral do arquivo. [Formato .mathstruct](FORMATO.md#texto-formatado-e-estilos)
