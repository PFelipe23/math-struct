# Teclado e leitor de tela no MathStruct

## Navegar e editar

| Teclas | Ação |
|---|---|
| Alt+Page Down / Alt+Page Up | Foca a região seguinte ou anterior na ordem da folha e a traz para a área visível. |
| Tab / Shift+Tab | Percorre as regiões visíveis e seus controles. Em um vínculo, use Tab para chegar a **Ir à equação de origem** e Enter para seguir. |
| Alt+Enter / Enter | Insere uma equação / edita a região em foco. |
| Alt+M / Ctrl+Enter | Alterna a notação matemática e a entrada linear / confirma a edição e volta à folha. Shift+Enter confirma e insere a próxima equação. |
| F1 / Esc | No editor, abre a ajuda do símbolo ou da sugestão selecionada e devolve o cursor com Esc. Na folha, abre a central ou explica o erro da região em foco. Ctrl+Espaço consulta as sugestões no editor. |
| Alt+I / Esc | Leva o foco ao inspetor / fecha o inspetor e volta à região. Alt+U foca diretamente a unidade de saída da equação. |
| Delete / Ctrl+Z | Exclui a região e leva o foco à próxima disponível / desfaz a exclusão e volta à região restaurada. |
| Ctrl+P / Esc | Abre e fecha a prévia de impressão. A saída devolve o foco ao controle que a abriu ou à região de origem. |

Em um leitor de tela, use o modo de foco para digitar dentro do editor. Se o leitor capturar um atalho, encaminhe a tecla ao navegador pelo comando do próprio leitor.

## Roteiro com leitor de tela

1. Em uma folha em branco, use Alt+Enter, Alt+M e digite `L := 3 m`. Pressione Shift+Enter, digite `alpha := L^2/(2*L)` e confirme com Ctrl+Enter. O nome `alpha` aparece como α.
2. Insira outra equação na entrada linear, digite `alpha =` e confirme. Use Alt+U, preencha `m` e pressione Esc. Leia o resultado e a unidade.
3. Reabra a avaliação. Na entrada linear, use Home e duas vezes → para posicionar o cursor dentro de `alpha`. Pressione Ctrl+Espaço e F1 para abrir **Variável α**. Pressione Esc e confira se o cursor voltou ao mesmo ponto.
4. Substitua a avaliação por `alpha + 2 kN =`, confirme, confira o diagnóstico e corrija para `alpha =`. Depois, insira `alpha >= 1 m` e confira que o leitor distingue a comparação da avaliação.
5. Pressione Ctrl+P. Confira o nome da prévia e o botão **Fechar prévia**. Use Esc para voltar à equação a partir da qual a abriu.

## Registro da verificação MS-26

Verificado em Linux com **Firefox ESR 153.7.0**, **Orca 48.1** e **Speech Dispatcher com eSpeak NG**. O teste usou eventos reais de teclado e registrou as frases encaminhadas pelo Orca ao sintetizador em português do Brasil.

| Ação | Trecho do anúncio registrado |
|---|---|
| Focar a definição de α | “Definição. Define alfa como fração. Numerador, L elevado a 2, fim do expoente. Denominador, abre parênteses, 2 vezes L, fecha parênteses. Fim da fração.” |
| Avaliar α com saída em metros | “Avaliação. alfa. Resultado 1,5. Unidade metro.” |
| Somar α e 2 kN | “Erro. Grandezas incompatíveis nesta operação. Confira as unidades.” |
| Comparar α com 1 m | “Comparação. alfa é maior ou igual a 1 metro. Resultado 1.” |
| Abrir ajuda ou prévia | “Variável α” e “Prévia de impressão”, com foco no botão “Fechar prévia”. |

O [teste de interface](../tests/e2e/accessibility.spec.ts) também verifica, só com teclas após abrir o documento, a correção do erro, a criação e o seguimento do vínculo, a exclusão com desfazer e o retorno à posição exata do cursor após F1. Em uma folha longa e larga, o teste segue um vínculo até uma região fora da tela, verifica que o foco está visível e confirma que a prévia devolve o foco à região no mesmo zoom de 120%.

```sh
npm run test:e2e -- tests/e2e/accessibility.spec.ts
```

Nesta combinação, o Orca pode repetir a descrição ao retornar do editor à folha. O registro não cobre outros leitores de tela nem a leitura do arquivo PDF exportado.
