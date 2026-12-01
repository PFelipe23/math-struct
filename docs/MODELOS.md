# Modelos do MathStruct

Em **Arquivo → Novo a partir de modelo…**, selecione **Consultar ficha e roteiro** antes de usar um modelo. A galeria vem junto com o aplicativo. Cada cópia tem identidade própria e pode ser editada sem alterar a versão da galeria. Os arquivos que alimentam a galeria estão em [examples/modelos](../examples/modelos).

Em **Arquivo → Ficha do modelo…**, atualize a descrição, as hipóteses ou as referências para o seu caso e use **Adicionar revisão** para registrar código, data, autor e alteração. O histórico da cópia começa pela revisão do modelo, e a origem continua identificada mesmo após novas revisões. **Usar a vista atual ao abrir** registra a vista, a grade e a configuração de contornos da cópia.

Em **Exportar PDF → Todo o conteúdo**, a ficha aparece como anexo após as folhas de cálculo e pode ser selecionada no intervalo de páginas. O recorte por área imprime só as regiões da área. O modelo em branco permite imprimir a ficha antes mesmo de adicionar cálculos.

## Viga biapoiada

Use a [viga biapoiada](../examples/modelos/viga-biapoiada.mathstruct) para conferir os esforços de uma viga com dois apoios simples e carga vertical distribuída uniforme em todo o vão. O modelo calcula esforços, sem dimensionar a seção.

**Derivação.** Tomando momentos em torno do apoio esquerdo, a carga total `q·L` atua no meio do vão. Resulta `R_B = q·L/2`, e o equilíbrio vertical dá `R_A = q·L/2`. Num corte a uma distância `x` do apoio esquerdo, `M(x) = R_A·x − q·x²/2`. O cortante `R_A − q·x` zera em `L/2`, onde `M_max = q·L²/8` para a carga descendente adotada.

1. Abra o modelo, selecione **Vão livre** e troque `L := 6 m` por `L := 8 m`. Mantenha `q := 12 kN/m`.
2. Confira o **Momento máximo** passar de 54 para 96 kN·m e o pico do diagrama passar para 4 m. Na conferência de equilíbrio, compare `2·R_A` com `q·L`.
3. Registre a alteração na ficha, salve a cópia e exporte o PDF. Usar o modelo outra vez devolve o vão de 6 m e o momento de 54 kN·m.

## Oscilador amortecido

Use o [oscilador amortecido](../examples/modelos/oscilador-amortecido.mathstruct) para explorar a vibração livre de um sistema linear massa–mola–amortecedor. A solução usa deslocamento inicial `A_0`, velocidade inicial nula, massa e rigidez positivas e `0 < ζ < 1`.

**Derivação.** Dividindo a equação de movimento pela massa, obtém-se `u″ + 2·ζ·ω·u′ + ω²·u = 0`, com `ω = √(k/m_s)`. As raízes têm parte real `−ζ·ω` e parte imaginária de magnitude `ω_d = ω·√(1−ζ²)`. Assim, `u(t)` é o produto de `exp(−ζ·ω·t)` por uma soma de seno e cosseno. A condição `u(0)=A_0` fixa o coeficiente do cosseno. A condição `u′(0)=0` fixa o coeficiente do seno em `A_0·ζ·ω/ω_d`.

Altere a massa, a rigidez ou a razão de amortecimento e compare as frequências e o gráfico. A conferência usa a igualdade `u(0) = A_0`.

## Memória técnica A4

A [memória técnica A4](../examples/modelos/memoria-tecnica-a4.mathstruct) começa sem regiões. Ela conserva as margens, o rodapé, a numeração e a vista de abertura. Equações novas recebem a fonte, o tamanho e a cor do modelo. Use **Papel e quebras** para ajustar a impressão e a **Ficha do modelo** para documentar seu caso.
