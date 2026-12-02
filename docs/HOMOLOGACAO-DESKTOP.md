# Homologação desktop do MathStruct

O roteiro exercita o instalador NSIS por usuário e o AppImage, desde a abertura do pacote até a preservação da memória após desinstalar. Use VMs ou contas descartáveis e guarde os documentos em uma pasta fora da instalação.

## Identificar os pacotes e o ambiente

1. Em **Actions → MathStruct**, abra uma execução do commit candidato. Baixe `MathStruct-nsis`, `MathStruct-appimage` e os respectivos artefatos `-manifest` dessa execução. Confira que os dois manifestos têm a mesma revisão Git e versão. Guarde os nomes, tamanhos e SHA-256 calculados após extrair os ZIPs. [CI](../.github/workflows/ci.yml)
2. Baixe o NSIS e o AppImage da versão anterior. Confira os hashes contra `SHA256SUMS.txt` da publicação. O ensaio de atualização inicial usa a 0.1.0. [Publicação 0.1.0](https://github.com/ricardocorsini/openstruct-catalog/releases/tag/mathstruct-v0.1.0)
3. Registre versão e compilação do Windows e versão do WebView2 Runtime. No Linux registre a distribuição, o kernel e se o pacote abre via FUSE ou pelo modo de extração do próprio AppImage. Registre o ID ou link da execução de CI, a revisão, a versão exibida no rodapé e o comando usado para calcular o hash.

```powershell
Get-CimInstance Win32_OperatingSystem | Select-Object Caption, Version, BuildNumber, OSArchitecture
Get-FileHash -Algorithm SHA256 .\MathStruct_0.2.0_x64-setup.exe
```

```sh
cat /etc/os-release
uname -m -r
sha256sum MathStruct_0.2.0_amd64.AppImage
```

## Instalação limpa e uso offline

| Windows x64 | Linux x86_64 |
|---|---|
| Prepare o WebView2 Runtime antes de desconectar. Execute o NSIS na conta do ensaio e abra o MathStruct pelo menu Iniciar. Confira a entrada em Aplicativos instalados e a versão. | Copie o AppImage para uma pasta do usuário, por exemplo `~/Aplicativos`. Dê permissão de execução e abra o pacote. Registre o caminho usado e a versão da janela. Em ambiente sem FUSE, execute o mesmo arquivo com `--appimage-extract-and-run` e registre esse modo. |

1. Desconecte a rede da VM e mantenha o aplicativo em execução. Abra **Arquivo → Novo documento**. Insira uma equação pela entrada linear, digite `prova := 9^2` e confirme o resultado 81. Edite o número para 8, confira 64, salve em `Ensaios de cálculo/Prova de recuperação.mathstruct` e reabra pelo diálogo nativo.
2. Edite a equação para `prova := 7^2`. Aguarde **Rascunho salvo neste dispositivo**. Encerre o processo do aplicativo e reabra. Confira 49 na revisão local e 64 no arquivo salvo. Guarde uma captura do retorno e anote qual revisão foi recuperada.
3. Abra os exemplos **Oscilador amortecido** e **Viga biapoiada** pelo navegador da folha. Na viga use `L := 8 m` e confira 96 kN·m. Selecione **Diagrama de momento fletor**. Em **Posição e tamanho**, informe `Y = 1090 px`. Localize a região pelo navegador e confira a curva. Salve em `Ensaios de cálculo/Parábola da viga.mathstruct`, abra novamente pelo diálogo nativo e confira o valor e a posição.
4. Na viga, use papel A4 retrato, **Exportar PDF → Imprimir ou salvar PDF** e todas as folhas. No Windows escolha o destino de PDF e confira o tamanho do papel no painel do driver. No Linux escolha **Print to File** e PDF. Compare o tamanho, a contagem e o conteúdo do PDF com a prévia. Com A4 selecionado no destino, espera-se duas páginas A4, o valor 96 kN·m na primeira e o diagrama na segunda.

```sh
pdfinfo viga-a4.pdf
pdftotext -f 1 -l 1 -layout viga-a4.pdf -
pdftotext -f 2 -l 2 -layout viga-a4.pdf -
```

## Atualização e desinstalação

Restaure uma conta limpa para a sequência de atualização. Instale ou coloque a 0.1.0 no local de execução, abra a viga, salve uma memória na pasta de ensaio e registre o hash. Encerre o aplicativo. No Windows execute o NSIS candidato sobre a instalação anterior. No Linux substitua o AppImage pelo candidato no mesmo caminho, com a mesma conta e os mesmos diretórios XDG. Confira a versão, reabra a memória e compare o hash antes de editar.

Desinstale no Windows por **Aplicativos instalados**. No Linux remova apenas o AppImage de `~/Aplicativos` e o atalho local criado para ele, se houver. Confira se o executável foi removido e se os documentos ainda têm os mesmos hashes. Use o registro de instalação por usuário no Windows e o caminho executado no Linux como evidências.

## Repetir a verificação no Windows da CI

O disparo manual com `desktop_qualification=true` exercita os instaladores NSIS reais numa conta descartável. A CI registra sistema, revisão, SHA-256, entrada de instalação por usuário, atualização, arquivo do usuário e remoção. A automação da janela usa Windows UI Automation para os controles do WebView2 e espera os diálogos nativos de arquivo em inglês na sessão da CI. Regras de saída temporárias se aplicam ao executável instalado e ao WebView2 durante o teste offline. O artefato `MathStruct-windows-qualification` contém `resultado.json`, capturas, a memória e o PDF gerados até o último passo executado.

```sh
gh workflow run ci.yml --ref RAMO_DO_CANDIDATO -f desktop_qualification=true
gh workflow run ci.yml --ref RAMO_COM_O_ROTEIRO -f desktop_artifact_run=46764217142
```

O segundo comando reutiliza o NSIS já empacotado. A execução confere o SHA-256 contra o manifesto e registra a revisão do binário separada da revisão do roteiro.

## Registro da rodada

O primeiro ensaio no Linux usou o AppImage do par de pacotes da revisão `0b5d492ab4cf7e1c548a5173dc9fc71b7b76cc2e`, versão 0.2.0. A versão anterior veio da tag `v0.1.0`, que aponta para `bccccea2fdc37d4b53b79fe5894333b87471a0d8`. [Execução de origem da 0.2.0](https://github.com/ricardocorsini/math-struct/actions/runs/46747198395) · [Pacotes anteriores](https://github.com/ricardocorsini/openstruct-catalog/releases/tag/mathstruct-v0.1.0)

| Pacote | Tamanho em bytes | SHA-256 |
|---|---:|---|
| AppImage 0.2.0 | 82.766.328 | `9030c533a804988f0d7d939cf1333181dc36e047bfe957059e55a50a7b85390c` |
| NSIS 0.2.0 | 3.639.076 | `959b96ce47f190bf75e86e774145f3e48561a0b742f28a147110ba0ebb8fecd3` |
| AppImage 0.1.0 | 82.627.064 | `324e2f14baa1bda63e9ed18888aab1a1fb257a2f940885899b96df4178623a68` |
| NSIS 0.1.0 | 3.538.019 | `f9f5346bb1cf26a418972baf3cb18becf16af49ee327e8115a0d2c90ed77fffe` |

### Linux

Debian 13.7 x86_64, kernel 6.18.64, Xorg 21.1.16. A rede do aplicativo ficou isolada em um namespace próprio e a tentativa de conexão externa falhou. O AppImage foi aberto pelo modo de extração porque faltava o auxiliar `fusermount` no ambiente. O primeiro teste começou com diretórios XDG novos.

- A viga abriu, recalculou de 54 para 96 kN·m e foi salva em `Ensaios de cálculo/Parábola da viga.mathstruct`. O arquivo armazenou o gráfico em `Y = 1090 px`.
- Uma memória nova com `prova := 9^2` recuperou o resultado 81 por uma revisão local após encerramento abrupto.
- A prévia apontou duas páginas. O diálogo nativo **Print to File** gerou quatro páginas A4, com folhas em branco nas posições 2 e 4. O rodapé do executável 0.2.0 também mostrou 0.1.0. Esses dois achados motivaram correções nesta contribuição.

## Resultado após as correções

O AppImage e o NSIS abaixo foram gerados para a mesma revisão `239dc7fab725ff69ff33fd0dc54ce47907bd9a31`, versão 0.2.0. [Pacotes, manifestos e registro do Windows](https://github.com/PFelipe23/math-struct/actions/runs/46761901314)

| Pacote | Tamanho em bytes | SHA-256 |
|---|---:|---|
| `MathStruct_0.2.0_amd64.AppImage` | 82.770.424 | `d02ccfd5f3e41803bc6d2df95efaf2db76e39c6e7da02bd527d2c61b458a45bd` |
| `MathStruct_0.2.0_x64-setup.exe` | 3.642.770 | `d9a217048baa2273b09da3eff3cedac4f08bcd75ffcbbea374c66c18aef0fe12` |

### Linux

- O AppImage corrigido mostrou a versão 0.2.0 na janela. A prévia e o PDF produzido pelo diálogo nativo concordaram em **duas páginas A4**. O PDF mediu 595 × 842 pontos. A página 1 mostrou 96 kN·m e a página 2 continha o diagrama. SHA-256 do PDF `df7ff2daf94a77e5c319f67cac6f4876991626100f15a4e53f315cc4da90c044`.
- A versão 0.1.0 foi executada a partir da cópia instalada na pasta do usuário e salvou a viga. Ao substituir o AppImage pelo 0.2.0, a janela importou o rascunho antigo e reabriu a viga anterior com 54 kN·m. O SHA-256 da memória continuou `641e87782fcb9a51237cbc20a2fc1c4ed5d8f9705fee5358ba6af597d0355257`.
- O aplicativo reabriu também a viga editada e a prova de recuperação, salvas com espaços e acentos no caminho. O oscilador abriu offline e mostrou deslocamento inicial de 20 mm. Após remover o AppImage instalado, os três arquivos de ensaio conservaram os respectivos hashes.

### Windows

Windows Server 2025 Datacenter x64, build 26100, WebView2 157.0.4341.60, em conta descartável da CI. A execução confirmou no registro a instalação por usuário da 0.1.0, a atualização para 0.2.0 no mesmo caminho e a remoção da entrada e do executável. O título da janela apareceu nas duas versões. Na abertura da candidata, as regras de saída estavam aplicadas ao MathStruct e ao WebView2.

A tentativa de acessar a janela por DevTools do WebView2 recebeu conexão recusada. Para verificar a preservação na atualização e na desinstalação, o ensaio usou uma cópia do exemplo. O SHA-256 de `Viga · ensaio.mathstruct` foi `886dbbff8010435eea60037081fc64ab403be5b5eeb0187196884fe1b1751030` antes da atualização e após desinstalar. O artefato `MathStruct-windows-qualification` da execução registra as etapas concluídas e a falha da automação. [Artefatos da execução](https://github.com/PFelipe23/math-struct/actions/runs/46761901314#artifacts)

A rodada seguinte, pela interface de acessibilidade, registrou o diálogo nativo de salvamento da 0.1.0 e a revisão local importada na 0.2.0. As capturas constam no artefato de homologação. [Rodada Windows UI Automation](https://github.com/PFelipe23/math-struct/actions/runs/46763192245#artifacts)

### Reteste após sincronizar com o repositório original

A revisão `f265e2b212eb2a28108b629baadcc40278e93d36` gerou novamente o par de artefatos 0.2.0. [Execução e manifestos](https://github.com/PFelipe23/math-struct/actions/runs/46764217142)

| Pacote | Tamanho em bytes | SHA-256 |
|---|---:|---|
| AppImage | 82.766.328 | `310c65dfa43ea31e52debe3924d852b9e9a1105f448c03078632d553eec2e682` |
| NSIS | 3.638.023 | `e1a450378670bce3d1c86bee6c185768c9ca077b53bd36a7c49dbd60187e8c36` |

No Linux, o pacote posterior à sincronização reabriu a viga em um perfil novo e voltou a produzir duas páginas A4 no diálogo nativo. Os 96 kN·m saíram na primeira página e a curva na segunda. SHA-256 do PDF `cd5cdbc18e9f7b9a63a6d7496a472048bf8956bedd5cbd57e759938806da9f43`.

No Windows, a 0.1.0 salvou `Memórias de cálculo\Viga · ensaio.mathstruct` pelo diálogo nativo. A 0.2.0 reabriu essa memória com as regras de saída ativas. A remoção preservou o hash do arquivo salvo `092a4b1ac8d47159421ebd0198f37cf441188adc36ee7e35d72677b4a9addef5`. O teste que tentou usar o campo de edição do inspetor interrompeu a edição nessa resolução de tela. A automação passou a abrir a entrada linear direto na folha.

### Reensaio Windows com o mesmo NSIS

Uma tentativa pela entrada linear da folha parou na identificação do controle pela automação. O reensaio com o mesmo NSIS da revisão `f265e2b` encontrou o campo pela fórmula existente. A 0.2.0 reabriu o arquivo da 0.1.0, alterou `L := 6 m` para `L := 8 m` com a saída de rede bloqueada e salvou no caminho com espaços e acentos. O SHA-256 do arquivo editado foi `907e5edb32c50a9686fb3640dd90bcb604c74d05f9cd985be8d5701bfe6dc2eb` antes e depois de desinstalar. [Reteste aprovado](https://github.com/PFelipe23/math-struct/actions/runs/46766405709)

O reensaio também abriu uma cópia dessa memória com `beam-plot.y = 1090`, localizou a curva pelo navegador e imprimiu pelo painel nativo do WebView2. **Microsoft Print to PDF** produziu duas páginas Carta de 612 × 792 pontos, com 96 kN·m na primeira e o diagrama na segunda, conferidos visualmente. O documento estava configurado em A4. Confira o papel no diálogo nativo quando precisar conservar esse formato no Windows. O PDF registrado teve SHA-256 `90522971560c1eedb38d710b2d8f6b25142b736d937daa2030ee37acf629adb0`. [Impressão Windows pelo mesmo NSIS](https://github.com/PFelipe23/math-struct/actions/runs/46767634403#artifacts)

A execução final reutilizou o NSIS de `f265e2b` e repetiu o ciclo completo com as regras de saída ativas. Na 0.2.0, criou uma folha vazia, digitou `prova := 9^2` e aguardou a confirmação do rascunho. O aplicativo recuperou a equação e o resultado 81 após o encerramento abrupto. A memória recuperada foi gravada pelo diálogo nativo com o nome `Prova de recuperação.mathstruct`. A desinstalação preservou os arquivos da viga editada e da memória recuperada. [Execução final e artefatos](https://github.com/PFelipe23/math-struct/actions/runs/46893820338#artifacts)

| Evidência Windows da execução final | SHA-256 |
|---|---|
| Viga editada e preservada na desinstalação | `452aae2fabc1e3e02aec2c012eda560ee68df44ae8564cc7ee59ecae0e4511de` |
| Memória recuperada e preservada na desinstalação | `f837feff6005fd4224c57ac830e09ba32224960639ea5a0944431b318a680433` |
| PDF nativo de duas páginas Carta | `11c4712a68343607e3babcdd111468513955d6ac997d30490a9fb9ad50aba811` |
