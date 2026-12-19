# Frequência. | Hub Escolar v2

Hub local de frequência, horário, agenda e notas para o Boletim 2026 da 2ª Série, Turma 205. Desenvolvido com Next.js App Router, TypeScript estrito e Tailwind CSS. Tema escuro por padrão, com opções Claro e Sistema. Não requer backend, login ou chaves de API.

## Executar
```sh
npm ci
npm run dev
```

Abra http://localhost:3000. Use Node.js 22.13+ (recomendado 24 LTS). Na primeira visita, aparecem Hyago, com saldo inicial de 180 faltas, e quatro alunos fictícios. O saldo inicial é um lançamento acumulado editável, não um registro de 180 faltas naquele dia.

- **Minha visão:** selecione um aluno, consulte indicadores e edite ou exclua lançamentos. **Nova falta** abre o foco do formulário de lançamento rápido: dia inteiro ou quantidade manual, data, descrição opcional e abono.
- **Visão da turma:** cadastre, edite ou exclua alunos, filtre a tabela por status e compare percentuais no gráfico. A média é simples, isto é, cada aluno pesa o mesmo. A mediana usa os dois valores centrais quando a quantidade é par. O filtro altera a tabela, não os indicadores nem o gráfico da turma.
- **Configurações:** altere o total anual padrão da turma, aulas por dia e frequência mínima. Um aluno pode ter um total anual próprio. Salvar regras não modifica o valor de lançamentos antigos.
- **Backup de dados:** JSON e CSV exportam a turma, seus alunos e todos os lançamentos. A importação valida o arquivo antes de pedir confirmação e substitui todos os dados do Hub; exporte antes se precisar mantê-los.

## Horário e faltas por aula

1. Na aba **Horário**, escolha Semana A ou B e use **Importar PDF**. O PDF.js roda no navegador; o documento não é enviado ao servidor. O app tenta reconstruir colunas de segunda a sexta a partir das coordenadas do texto. Pode detectar a turma em um rótulo como “Turma 205” e oferecer mais de uma grade quando o arquivo contém vários blocos.
2. Confira a turma deste painel e corrija, na prévia editável, as cinco colunas de seis aulas. A detecção é assistida, não garantida para todo modelo. O app guarda uma turma ativa por backup. Limites: 10 MB e 20 páginas.
3. Não há OCR para PDFs escaneados, nem preenchimento automático quando o formato não é reconhecido. Use **Colar horário em texto** ou preencha a matriz manualmente. No texto, use uma linha por aula com cinco campos, separados por ponto e vírgula, tabulação ou barra vertical. O prefixo de aula em uma sexta coluna é opcional (como no exemplo). Para usar A/B, selecione a segunda-feira que inicia a Semana A; a alternância inclui semanas anteriores. Na mesma tela, adicione exceções por data, marcando **Sem aula** ou forçando A/B. Salve a grade para aplicar alterações e exceções.

Exemplo de texto:

```text
Turma 205
Aula;Segunda;Terça;Quarta;Quinta;Sexta
1ª;Matemática;Português;História;Geografia;Inglês
2ª;Física;Química;Arte;Matemática;Biologia
```

Em **Minha visão**, selecione uma data. Se o dia estiver na grade, o formulário mostra as seis aulas; no modo **Dia inteiro**, todas ficam marcadas, e desmarcar uma passa para **Por aula da grade**. Um dia na grade conta até seis faltas, não seis mais um lançamento diário. O modo manual continua disponível quando não há dados ou quando não é preciso detalhar disciplinas. Com grade preenchida ou uma exceção “Sem aula”, o dia fechado não aceita novos registros. O app bloqueia misturar manual e grade para o mesmo aluno/data, ou repetir um período já salvo, inclusive abonado. Edite o histórico para corrigir um lançamento. A disciplina é armazenada como estava no lançamento, sem reescrever o histórico ao alterar a grade.

**Pendências Pós-Falta** cruza atividades não concluídas com a data e as disciplinas dos períodos já lançados para o aluno; o abono não oculta essas pendências. O resumo por disciplina conta apenas períodos não abonados. Faltas antigas agregadas continuam no total anual, sem inventar uma distribuição por matéria.

## Agenda, checklist e calendário

Crie **Trabalho**, **Prova**, **Entrega** ou **Recuperação**, com disciplina, descrição, prazo local, checklist e status. A contagem indica tempo até o prazo, vencido ou concluído. Nas **Preferências de alerta**, informe dias inteiros, como `7, 3, 1`; `0` permite lembrete no próprio dia. O banner interno mostra prazos da janela configurada. A notificação do navegador precisa de permissão e de contexto seguro (localhost ou HTTPS) e é detectada enquanto o Hub está aberto; não é agendamento em segundo plano. O banner continua disponível sem a permissão.

**Exportar .ics** funciona para uma atividade ou para a agenda inteira. O app converte horários locais em UTC usando o fuso do navegador no momento da exportação. Importe o arquivo no Google Calendar, Apple Calendar ou outro calendário compatível. **Importar .ics** mostra uma prévia e acrescenta eventos únicos com dia e hora; repetidos, eventos de dia inteiro, recorrências e fusos não reconhecidos são ignorados. Eventos externos entram como entrega pendente na disciplina “A classificar”, até edição. Isso não sincroniza calendários; novas alterações exigem nova exportação.

## Notas e simulador

Na aba **Notas**, escolha um aluno. Cadastre disciplinas e preencha as notas de 0 a 10 do **1º, 2º e 3º trimestres**, com pesos iguais por padrão e meta inicial de 7,0 (ajustável; confirme o critério da escola). A média ponderada divide a soma de nota × peso pela soma dos pesos. Quando faltam notas, o Hub destaca que o cálculo é **parcial**; a média final só aparece com os três períodos preenchidos. Campo vazio significa “não lançado”, diferente de zero. As notas começam em branco para não inventar dados do boletim.

No **Simulador de média**, selecione a disciplina, teste notas ou pesos e compare a média projetada com a meta. O cenário não modifica as notas nem os pesos salvos. Quando ainda faltam trimestres, o simulador pode indicar a média necessária no restante ou avisar quando a meta exige mais de 10.

## Cálculos

O módulo `src/lib/attendance.ts` calcula com precisão integral de aulas e arredonda o percentual só para exibição. Abonos ficam no histórico, mas não entram em faltas contabilizadas (é uma regra do app; confira a regra aplicada pela escola).

| Campo | Regra |
|---|---|
| Frequência | `((totalAulasAno - totalFaltas) / totalAulasAno) * 100` |
| Limite de faltas | `floor(totalAulasAno * (1 - minimoPercentual / 100))` |
| Faltas restantes | `limiteMaximoFaltas - totalFaltas` |
| Dias restantes | `floor(faltasRestantes / aulasPorDia)` |

Com 1.250 aulas, 180 faltas e mínimo de 75%, a frequência é **85,60%**: limite de 312, saldo de 132 aulas ou 22 dias inteiros. Com 1.200 aulas, as mesmas 180 faltas deixam **85,00%**, e o limite passa a 300. A jornada inicial é de seis aulas por dia, cinco dias por semana. A frequência é uma projeção sobre a carga anual, não sobre aulas já ministradas.

**Seguro:** 82% ou mais, desde que atinja o mínimo. **Atenção:** atingiu o mínimo, mas está abaixo de 82%. **Risco:** abaixo do mínimo configurado (75% por padrão). Se o mínimo passar de 82%, ele prevalece. Saldo de aulas negativo indica que o limite já foi ultrapassado; a interface mostra o excesso no lugar de margem positiva. Faltas que excedam o total anual permanecem no histórico e podem produzir percentual negativo, sem distorcer a escala de 0–100% do gráfico.

## Dados e privacidade

Os registros ficam no `localStorage` desse navegador e desse endereço. Não são enviados para um servidor; limpar os dados do site, mudar de endereço ou de dispositivo não transfere a turma. O armazenamento local não é criptografado pelo app. Não compartilhe backups em espaços abertos. Uma exclusão de aluno também remove seus lançamentos e notas, mediante confirmação. A agenda é da turma.

O formato atual é versão 2. Backups JSON/CSV da v1 continuam aceitos, e o armazenamento local usa a mesma chave; com o mesmo navegador e endereço não é preciso reinstalar os dados. Se mudar de endereço, exporte antes pela v1. Restaurar um backup v1 não restaura módulos que não existiam nele. O arquivo CSV completo usa UTF-8 com BOM, linhas dos tipos `turma`, `aluno` e `falta`, e os cabeçalhos emitidos pelo aplicativo. A leitura também aceita ponto e vírgula. Datas de lançamento usam `AAAA-MM-DD`, aulas são inteiras, e `abonada` usa `0` ou `1`. Campos de texto com início interpretável como fórmula são prefixados no CSV e restaurados na importação. O CSV v2 guarda a estrutura do Hub e os períodos em células JSON. Prefira JSON para restauração completa, especialmente se você for abrir ou editar o CSV no Excel. A importação aceita até 5 MB.

## Verificação

```sh
npm test
npm run typecheck
npm run lint
npm run build
npx playwright install chromium
npm run test:e2e
```

Para usar Chromium já instalado, defina `PLAYWRIGHT_CHROMIUM_EXECUTABLE` com o caminho absoluto. Os testes de navegação levantam o build local e usam somente dados fictícios. Eles exercitam o PDF cliente e a deduplicação, a notificação com permissão simulada, importação/exportação de calendários e backups, o simulador e os fluxos da v1.
