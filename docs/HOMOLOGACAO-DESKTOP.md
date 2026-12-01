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
4. Na viga, use papel A4 retrato, **Exportar PDF → Imprimir ou salvar PDF** e todas as folhas. No Windows escolha o destino de PDF do diálogo do sistema. No Linux escolha **Print to File** e PDF. Compare o tamanho, a contagem e o conteúdo do PDF com a prévia. Para a viga fora da margem espera-se duas páginas A4, o valor 96 kN·m na primeira e o diagrama na segunda.

```sh
pdfinfo viga-a4.pdf
pdftotext -f 1 -l 1 -layout viga-a4.pdf -
pdftotext -f 2 -l 2 -layout viga-a4.pdf -
```

## Atualização e desinstalação

Restaure uma conta limpa para a sequência de atualização. Instale ou coloque a 0.1.0 no local de execução, abra a viga, salve uma memória na pasta de ensaio e registre o hash. Encerre o aplicativo. No Windows execute o NSIS candidato sobre a instalação anterior. No Linux substitua o AppImage pelo candidato no mesmo caminho, com a mesma conta e os mesmos diretórios XDG. Confira a versão, reabra a memória e compare o hash antes de editar.

Desinstale no Windows por **Aplicativos instalados**. No Linux remova apenas o AppImage de `~/Aplicativos` e o atalho local criado para ele, se houver. Confira se o executável foi removido e se os documentos ainda têm os mesmos hashes. Use o registro de instalação por usuário no Windows e o caminho executado no Linux como evidências.

## Repetir a verificação no Windows da CI

O disparo manual com `desktop_qualification=true` exercita os instaladores NSIS reais numa conta descartável. A CI registra sistema, revisão, SHA-256, entrada de instalação por usuário, atualização, arquivo do usuário e remoção. A automação da janela usa o WebView2 e os diálogos nativos de arquivo. Regras de saída temporárias se aplicam ao executável instalado e ao WebView2 durante o teste offline. O artefato `MathStruct-windows-qualification` contém `resultado.json` e os arquivos gerados até o último passo executado. Use o roteiro interativo para confirmar a recuperação, o gráfico distante e o PDF nativo.

```sh
gh workflow run ci.yml --ref RAMO_DO_CANDIDATO -f desktop_qualification=true
```

## Registro da rodada

Primeiro ensaio com os dois artefatos do commit `0b5d492ab4cf7e1c548a5173dc9fc71b7b76cc2e`, versão 0.2.0. A versão anterior veio da tag `v0.1.0`, que aponta para `bccccea2fdc37d4b53b79fe5894333b87471a0d8`. [Execução de origem da 0.2.0](https://github.com/ricardocorsini/math-struct/actions/runs/46747198395) · [Pacotes anteriores](https://github.com/ricardocorsini/openstruct-catalog/releases/tag/mathstruct-v0.1.0)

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
