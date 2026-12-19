# Frequência. | Controle de frequência escolar

Painel local para o Boletim 2026 da 2ª Série, Turma 205. Desenvolvido com Next.js App Router, TypeScript estrito e Tailwind CSS. Tema escuro por padrão, com opções Claro e Sistema. Não requer backend, login ou chaves de API.

## Executar
```sh
npm ci
npm run dev
```

Abra http://localhost:3000. Use Node.js 22.13+ (recomendado 24 LTS). Na primeira visita, aparecem Hyago, com saldo inicial de 180 faltas, e quatro alunos fictícios. O saldo inicial é um lançamento acumulado editável, não um registro de 180 faltas naquele dia.

- **Minha visão:** selecione um aluno, consulte indicadores e edite ou exclua lançamentos. **Nova falta** abre o foco do formulário de lançamento rápido: dia inteiro ou quantidade manual, data, descrição opcional e abono.
- **Visão da turma:** cadastre, edite ou exclua alunos, filtre a tabela por status e compare percentuais no gráfico. A média é simples, isto é, cada aluno pesa o mesmo. A mediana usa os dois valores centrais quando a quantidade é par. O filtro altera a tabela, não os indicadores nem o gráfico da turma.
- **Configurações:** altere o total anual padrão da turma, aulas por dia e frequência mínima. Um aluno pode ter um total anual próprio. Salvar regras não modifica o valor de lançamentos antigos.
- **Backup de dados:** JSON e CSV exportam a turma, seus alunos e todos os lançamentos. A importação valida o arquivo antes de pedir confirmação e substitui os dados existentes; exporte antes se precisar mantê-los.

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

Os registros ficam no `localStorage` desse navegador e desse endereço. Não são enviados para um servidor; limpar os dados do site, mudar de endereço ou de dispositivo não transfere a turma. O armazenamento local não é criptografado pelo app. Não compartilhe backups em espaços abertos. Uma exclusão de aluno também remove seus lançamentos, mediante confirmação.

O formato atual é versão 1. O arquivo CSV completo usa UTF-8 com BOM, linhas dos tipos `turma`, `aluno` e `falta`, e os cabeçalhos emitidos pelo aplicativo. A leitura também aceita ponto e vírgula. Datas de lançamento usam `AAAA-MM-DD`, aulas são inteiras, e `abonada` usa `0` ou `1`. Campos de texto com início interpretável como fórmula são prefixados no CSV e restaurados na importação. Para edição manual ou migração, JSON preserva melhor tipos e IDs. A importação aceita até 5 MB.

## Verificação

```sh
npm test
npm run typecheck
npm run lint
npm run build
npx playwright install chromium
npm run test:e2e
```

Para usar Chromium já instalado, defina `PLAYWRIGHT_CHROMIUM_EXECUTABLE` com o caminho absoluto. Os testes de navegação levantam o build local e usam somente dados de exemplo.
