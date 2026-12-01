# Âncoras e vínculos no MathStruct

## Montar um sumário

1. Selecione a região da derivação e abra **Âncora e navegação** no inspetor. Digite um nome, como **Momento fletor**, e pressione **Salvar âncora**.
2. Na região do sumário, escolha **Adicionar vínculo de navegação** e selecione a âncora de destino. Em uma região de texto, também é possível selecionar um trecho e pressionar **Ctrl/⌘+K**.
3. Ative o vínculo com **Enter**. Use **Alt+←** na folha ou o botão **Voltar pelo vínculo** para retomar o foco no sumário.

Mover ou renomear a derivação não quebra o vínculo. Ao duplicar o sumário e a derivação juntos, a nova entrada leva à cópia, enquanto o sumário original continua levando à derivação original. Se a âncora for removida, o vínculo indica que o destino foi perdido e abre a edição para selecionar outro. Para trazer um valor calculado a outro ponto da folha, use **Resultado vinculado**.

## Ligar duas memórias

Escolha **Outra memória (.mathstruct)**. Informe um caminho relativo, como `anexos/derivacao.mathstruct`. Se a pasta inteira mudar de lugar, o vínculo continua válido enquanto os arquivos mantiverem a mesma posição relativa.

- **Navegador.** Abra a memória de origem. Ao seguir o vínculo, use **Selecionar pasta** para indicar a pasta que contém as duas memórias. O MathStruct resolve o caminho dentro dela. A opção **Escolher arquivo manualmente** permite apontar o arquivo pelo nome quando a pasta não foi selecionada.
- **Desktop.** Abra ou salve a origem antes de seguir o vínculo. O destino é resolvido a partir do caminho atual. Quando o arquivo ainda não está autorizado, o seletor nativo sugere o caminho e pede a escolha explícita do destino.

Se apenas o destino for renomeado, siga o vínculo e escolha **Reparar vínculo**. Selecione o arquivo novo ou corrija o caminho manualmente e salve a memória de origem. No navegador, ao escolher o substituto pelo seletor de arquivos, o MathStruct mantém a pasta relativa já escrita. Se o arquivo também mudou de pasta, ajuste o caminho no campo.

Ao voltar de outra memória, o editor devolve o foco ao vínculo e restaura as alterações ainda não salvas na origem. Se houver alterações na memória visitada, salve-as antes de voltar ou confirme a troca.

## Referências da web

Escolha **Endereço web** e informe uma URL HTTP ou HTTPS. Seguir um vínculo desse tipo mostra o endereço e pede confirmação. A edição continua aberta. A navegação faz parte do editor e não cria links ativos no PDF.
