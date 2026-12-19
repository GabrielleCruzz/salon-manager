import { Router } from 'express';
import autenticar from '../middleware/autenticar.js';
import conexao from '../config/db.js';
import { conversaoCentavos, conversaoValor } from '../utils/financial.js';

const router = Router();

// Retorna os indicadores gerais do financeiro do salão.
router.get('/financeiro/resumo', autenticar, async (req, res) => {
    try {
        const [totalRecebido] = await conexao.execute(
            `SELECT COALESCE(SUM(r.valor), 0) AS total_recebido
             FROM recebimento r
             INNER JOIN conta c
                ON c.id_conta = r.id_conta
             INNER JOIN agendamento a
                ON a.id_agendamento = c.id_agendamento
             WHERE a.id_salao = ?`,
            [req.usuario.id_salao]
        );

        const [totalDevolvido] = await conexao.execute(
            `SELECT COALESCE(SUM(d.valor), 0) AS total_devolvido
             FROM devolucao d
             INNER JOIN conta c
                 ON c.id_conta = d.id_conta
             INNER JOIN agendamento a
                 ON a.id_agendamento = c.id_agendamento
             WHERE d.status = 'realizada'
             AND a.id_salao = ?`,
            [req.usuario.id_salao]
        );

        const [saldoPendente] = await conexao.execute(
            `SELECT COALESCE(
                SUM(
                    a.valor_total -
                    (
                        COALESCE(r.total_recebido, 0) -
                        COALESCE(d.total_devolvido, 0)
                    )
                ),
                0
            ) AS saldo_pendente
            FROM conta c
            INNER JOIN agendamento a
                ON a.id_agendamento = c.id_agendamento
            LEFT JOIN (
                SELECT
                    id_conta,
                    SUM(valor) AS total_recebido
                FROM recebimento
                GROUP BY id_conta
            ) r
                ON r.id_conta = c.id_conta
            LEFT JOIN (
                SELECT
                    id_conta,
                    SUM(valor) AS total_devolvido
                FROM devolucao
                WHERE status = 'realizada'
                GROUP BY id_conta
            ) d
                ON d.id_conta = c.id_conta
            WHERE a.id_salao = ?
            AND a.status IN ('em_andamento', 'concluido')
            AND c.status NOT IN ('encerrado', 'devolucao_pendente')
            AND NOT EXISTS (
                SELECT 1
                FROM devolucao dp
                WHERE dp.id_conta = c.id_conta
                AND dp.status = 'pendente')`,
            [req.usuario.id_salao]
        );

        // converte total recebido para centavos
        const totalRecebidoCentavos = conversaoCentavos(
            totalRecebido[0].total_recebido
        );

        // converte total devolvido para centavos
        const totalDevolvidoCentavos = conversaoCentavos(
            totalDevolvido[0].total_devolvido
        );

        const entradasLiquidasCentavos = totalRecebidoCentavos - totalDevolvidoCentavos;
        const entradasLiquidas = conversaoValor(entradasLiquidasCentavos);

        return res.json({
            total_recebido: totalRecebido[0].total_recebido,
            total_devolvido: totalDevolvido[0].total_devolvido,
            entradas_liquidas: entradasLiquidas,
            saldo_pendente: saldoPendente[0].saldo_pendente
        });

    } catch (erro) {
        console.error('Erro ao consultar resumo financeiro:', erro);

        return res.status(500).json({
            mensagem: 'Erro ao consultar resumo financeiro.'
        });
    }
});

// Retorna as contas com saldo pendente do salão.
router.get('/financeiro/saldos', autenticar, async (req, res) => {
    try {
        const busca = typeof req.query.busca === 'string'
            ? req.query.busca.trim() : '';

        const periodo = typeof req.query.periodo === 'string'
            ? req.query.periodo : '';

        const situacao = typeof req.query.situacao === 'string'
            ? req.query.situacao : '';

        if (periodo && !['hoje', 'semana', 'mes'].includes(periodo)) {
            return res.status(400).json({
                mensagem: 'Período inválido.'
            });
        }

        if (situacao && !['pendente', 'parcial'].includes(situacao)) {
            return res.status(400).json({
                mensagem: 'Situação inválida.'
            });
        }

        const condicoes = [
            'a.id_salao = ?',
            "a.status IN ('em_andamento', 'concluido')",
            "c.status IN ('pendente', 'parcial')",
            `NOT EXISTS (
                SELECT 1
                FROM devolucao dp
                WHERE dp.id_conta = c.id_conta
                AND dp.status = 'pendente'
            )`
        ];

        const parametros = [req.usuario.id_salao];

        if (busca) {
            condicoes.push('cl.nome LIKE ?');
            parametros.push(`%${busca}%`);
        }

        if (situacao) {
            condicoes.push('c.status = ?');
            parametros.push(situacao);
        }

        if (periodo === 'hoje') {
            condicoes.push('a.data = CURDATE()');
        }

        if (periodo === 'semana') {
            condicoes.push('YEARWEEK(a.data, 1) = YEARWEEK(CURDATE(), 1)');
        }

        if (periodo === 'mes') {
            condicoes.push(
                'YEAR(a.data) = YEAR(CURDATE()) AND MONTH(a.data) = MONTH(CURDATE())'
            );
        }

        const [saldos] = await conexao.execute(
            `SELECT
                c.id_conta,
                a.id_agendamento,
                cl.nome AS nome_cliente,
                a.data AS data_agendamento,
                a.horario_inicio,
                a.horario_fim,
                a.valor_total,
                c.status,
                COALESCE(r.total_recebido, 0) AS total_recebido,
                r.ultimo_recebimento,
                COALESCE(d.total_devolvido, 0) AS total_devolvido,
                a.valor_total - (
                    COALESCE(r.total_recebido, 0) -
                    COALESCE(d.total_devolvido, 0)
                ) AS saldo_pendente,
                COALESCE(s.servicos, '') AS servicos
            FROM conta c
            INNER JOIN agendamento a
                ON a.id_agendamento = c.id_agendamento
            INNER JOIN cliente cl
                ON cl.id_cliente = a.id_cliente
                AND cl.id_salao = a.id_salao
            LEFT JOIN (
                SELECT
                    id_conta,
                    SUM(valor) AS total_recebido,
                    MAX(data_recebimento) AS ultimo_recebimento
                FROM recebimento
                GROUP BY id_conta
            ) r ON r.id_conta = c.id_conta
            LEFT JOIN (
                SELECT
                    id_conta,
                    SUM(valor) AS total_devolvido
                FROM devolucao
                WHERE status = 'realizada'
                GROUP BY id_conta
            ) d ON d.id_conta = c.id_conta
            LEFT JOIN (
                SELECT
                    id_agendamento,
                    GROUP_CONCAT(
                        nome_procedimento
                        ORDER BY id_agendamento_servico
                        SEPARATOR ' • '
                    ) AS servicos
                FROM agendamento_servico
                GROUP BY id_agendamento
            ) s ON s.id_agendamento = a.id_agendamento
            WHERE ${condicoes.join(' AND ')}
            HAVING saldo_pendente > 0
            ORDER BY a.data DESC, a.horario_inicio DESC`,
            parametros
        );

        let totalPendenteCentavos = 0;

        const saldosFormatados = saldos.map(conta => {
            const valorTotalCentavos = conversaoCentavos(conta.valor_total);
            const totalRecebidoCentavos = conversaoCentavos(conta.total_recebido);
            const totalDevolvidoCentavos = conversaoCentavos(conta.total_devolvido);
            const saldoPendenteCentavos = conversaoCentavos(conta.saldo_pendente);

            totalPendenteCentavos += saldoPendenteCentavos;

            return {
                ...conta,
                valor_total: conversaoValor(valorTotalCentavos),
                total_recebido: conversaoValor(totalRecebidoCentavos),
                total_devolvido: conversaoValor(totalDevolvidoCentavos),
                saldo_pendente: conversaoValor(saldoPendenteCentavos)
            };
        });

        return res.json({
            saldos: saldosFormatados,
            total_pendente: conversaoValor(totalPendenteCentavos)
        });

    } catch (erro) {
        console.error('Erro ao consultar saldos pendentes:', erro);

        return res.status(500).json({
            mensagem: 'Erro ao consultar saldos pendentes.'
        });
    }
});


// Retorna as devoluções pendentes e realizadas do salão.
router.get('/financeiro/devolucoes', autenticar, async (req, res) => {
    try {
        const [devolucoes] = await conexao.execute(
            `SELECT
                d.id_devolucao,
                c.id_conta,
                a.id_agendamento,
                cl.nome AS nome_cliente,
                a.data AS data_agendamento,
                a.horario_inicio,
                a.horario_fim,
                d.valor,
                d.status,
                d.data_criacao,
                d.data_devolucao,
                COALESCE(s.servicos, '') AS servicos
            FROM devolucao d
            INNER JOIN conta c
                ON c.id_conta = d.id_conta
            INNER JOIN agendamento a
                ON a.id_agendamento = c.id_agendamento
            INNER JOIN cliente cl
                ON cl.id_cliente = a.id_cliente
                AND cl.id_salao = a.id_salao
            LEFT JOIN (
                SELECT
                    id_salao,
                    id_agendamento,
                    GROUP_CONCAT(
                        nome_procedimento
                        ORDER BY id_agendamento_servico
                        SEPARATOR ' • '
                    ) AS servicos
                FROM agendamento_servico
                GROUP BY id_salao, id_agendamento
            ) s
                ON s.id_agendamento = a.id_agendamento
                AND s.id_salao = a.id_salao
            WHERE a.id_salao = ?
            AND d.status IN ('pendente', 'realizada')
            ORDER BY
                CASE
                    WHEN d.status = 'pendente' THEN 0
                    ELSE 1
                END ASC,
                CASE
                    WHEN d.status = 'pendente' THEN d.data_criacao
                END ASC,
                CASE
                    WHEN d.status = 'realizada' THEN d.data_devolucao
                END DESC,
                d.id_devolucao ASC`,
            [req.usuario.id_salao]
        );

        let totalPendenteCentavos = 0;

        const devolucoesFormatadas = devolucoes.map(devolucao => {
            const valorCentavos = conversaoCentavos(devolucao.valor);

            if (devolucao.status === 'pendente') {
                totalPendenteCentavos += valorCentavos;
            }

            return {
                ...devolucao,
                valor: conversaoValor(valorCentavos)
            };
        });

        return res.json({
            devolucoes: devolucoesFormatadas,
            total_pendente: conversaoValor(totalPendenteCentavos)
        });

    } catch (erro) {
        console.error('Erro ao consultar devoluções:', erro);

        return res.status(500).json({
            mensagem: 'Erro ao consultar devoluções.'
        });
    }
});

// Valida se uma data existe e está no formato AAAA-MM-DD
function dataValida(data) {
    if (
        typeof data !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(data)
    ) {
        return false;
    }

    const dataConvertida = new Date(`${data}T00:00:00.000Z`);

    if (Number.isNaN(dataConvertida.getTime())) {
        return false;
    }

    const [anoData, mes, dia] = data.split('-').map(Number);

    return (
        dataConvertida.getUTCFullYear() === anoData &&
        dataConvertida.getUTCMonth() === mes - 1 &&
        dataConvertida.getUTCDate() === dia
    );
}

// Busca dados para os gráficos de análises financeiras e comportamento dos filtros
router.get('/financeiro/analises', autenticar, async (req, res) => {
    try {
        const {
            ano,
            data_inicio,
            data_fim,
            pagamentos_data_inicio,
            pagamentos_data_fim
        } = req.query;

        const hoje = new Date();

        // Validação do ano
        const anoInformado = ano === undefined
            ? String(hoje.getFullYear())
            : ano;

        if (
            typeof anoInformado !== 'string' ||
            !/^\d{4}$/.test(anoInformado)
        ) {
            return res.status(400).json({
                mensagem: 'Ano inválido.'
            });
        }

        const anoSelecionado = Number(anoInformado);

        if (anoSelecionado < 2000 || anoSelecionado > 2100) {
            return res.status(400).json({
                mensagem: 'Ano inválido.'
            });
        }

        // Verifica se as duas datas foram informadas
        const temDataInicio = data_inicio !== undefined;
        const temDataFim = data_fim !== undefined;

        if (temDataInicio !== temDataFim) {
            return res.status(400).json({
                mensagem: 'Informe as duas datas do período.'
            });
        }

        // Define o período padrão
        const dataHoje = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`;

        const dataInicio = temDataInicio ? data_inicio : dataHoje;
        const dataFim = temDataFim ? data_fim : dataHoje;

        // Validação do período do gráfico de formas de pagamento
        const temDataInicioPagamentos = pagamentos_data_inicio !== undefined;
        const temDataFimPagamentos = pagamentos_data_fim !== undefined;

        if (temDataInicioPagamentos !== temDataFimPagamentos) {
            return res.status(400).json({
                mensagem: 'Informe as duas datas do período de pagamentos.'
            });
        }

        let pagamentosDataInicio;
        let pagamentosDataFim;

        if (temDataInicioPagamentos && temDataFimPagamentos) {
            pagamentosDataInicio = pagamentos_data_inicio;
            pagamentosDataFim = pagamentos_data_fim;
        } else {
            const anoAtual = hoje.getFullYear();
            const mesAtual = String(hoje.getMonth() + 1).padStart(2, '0');

            const ultimoDia = new Date(
                anoAtual,
                hoje.getMonth() + 1,
                0
            ).getDate();

            pagamentosDataInicio = `${anoAtual}-${mesAtual}-01`;
            pagamentosDataFim = `${anoAtual}-${mesAtual}-${String(ultimoDia).padStart(2, '0')}`;
        }

        if (
            !dataValida(pagamentosDataInicio) ||
            !dataValida(pagamentosDataFim)
        ) {
            return res.status(400).json({
                mensagem: 'Período de pagamentos inválido.'
            });
        }

        if (pagamentosDataInicio > pagamentosDataFim) {
            return res.status(400).json({
                mensagem: 'A data inicial dos pagamentos não pode ser posterior à data final.'
            });
        }

        if (!dataValida(dataInicio) || !dataValida(dataFim)) {
            return res.status(400).json({
                mensagem: 'Informe datas válidas no formato AAAA-MM-DD.'
            });
        }

        // Verifica se a data inicial não é posterior à final
        if (dataInicio > dataFim) {
            return res.status(400).json({
                mensagem: 'A data inicial não pode ser posterior à data final.'
            });
        }

        // Consulta serviços realizados e atendimentos concluídos no período
        const [resumoServicos] = await conexao.execute(
            `SELECT
                COALESCE(SUM(a.valor_total), 0) AS valor_servicos_realizados,
                COUNT(*) AS atendimentos_concluidos
            FROM agendamento a
            WHERE a.id_salao = ?
            AND a.status = 'concluido'
            AND a.data_conclusao >= ?
            AND a.data_conclusao < DATE_ADD(?, INTERVAL 1 DAY)`,
            [
                req.usuario.id_salao,
                dataInicio,
                dataFim
            ]
        );

        // Consulta o total recebido no período
        const [recebimentosPeriodo] = await conexao.execute(
            `SELECT
                COALESCE(SUM(r.valor), 0) AS total_recebido
            FROM recebimento r
            INNER JOIN conta c
                ON c.id_conta = r.id_conta
            INNER JOIN agendamento a
                ON a.id_agendamento = c.id_agendamento
            WHERE a.id_salao = ?
            AND r.data_recebimento >= ?
            AND r.data_recebimento < DATE_ADD(?, INTERVAL 1 DAY)`,
            [
                req.usuario.id_salao,
                dataInicio,
                dataFim
            ]
        );

        // Consulta o total devolvido no período
        const [devolucoesPeriodo] = await conexao.execute(
            `SELECT
                COALESCE(SUM(d.valor), 0) AS total_devolvido
            FROM devolucao d
            INNER JOIN conta c
                ON c.id_conta = d.id_conta
            INNER JOIN agendamento a
                ON a.id_agendamento = c.id_agendamento
            WHERE a.id_salao = ?
            AND d.status = 'realizada'
            AND d.data_devolucao >= ?
            AND d.data_devolucao < DATE_ADD(?, INTERVAL 1 DAY)`,
            [
                req.usuario.id_salao,
                dataInicio,
                dataFim
            ]
        );

        // Consulta o total atual de devoluções pendentes
        const [devolucoesPendentes] = await conexao.execute(
            `SELECT
                COALESCE(SUM(d.valor), 0) AS total_devolucoes_pendentes
            FROM devolucao d
            INNER JOIN conta c
                ON c.id_conta = d.id_conta
            INNER JOIN agendamento a
                ON a.id_agendamento = c.id_agendamento
            WHERE a.id_salao = ?
            AND d.status = 'pendente'`,
            [req.usuario.id_salao]
        );

        // Consulta os recebimentos agrupados por forma de pagamento
        const [recebimentosPorForma] = await conexao.execute(
            `SELECT
                r.forma_pagamento,
                COALESCE(SUM(r.valor), 0) AS total
            FROM recebimento r
            INNER JOIN conta c
                ON c.id_conta = r.id_conta
            INNER JOIN agendamento a
                ON a.id_agendamento = c.id_agendamento
            WHERE a.id_salao = ?
            AND r.data_recebimento >= ?
            AND r.data_recebimento < DATE_ADD(?, INTERVAL 1 DAY)
            GROUP BY r.forma_pagamento`,
            [
                req.usuario.id_salao,
                pagamentosDataInicio,
                pagamentosDataFim
            ]
        );

        // Consulta os atendimentos concluídos agrupados por mês
        const [atendimentosPorMes] = await conexao.execute(
            `SELECT
                MONTH(a.data_conclusao) AS mes,
                COUNT(*) AS total
            FROM agendamento a
            WHERE a.id_salao = ?
            AND a.status = 'concluido'
            AND a.data_conclusao >= ?
            AND a.data_conclusao < ?
            GROUP BY MONTH(a.data_conclusao)
            ORDER BY mes`,
            [
                req.usuario.id_salao,
                `${anoSelecionado}-01-01`,
                `${anoSelecionado + 1}-01-01`
            ]
        );

        // Consulta os recebimentos agrupados por mês no ano selecionado
        const [recebimentosPorMes] = await conexao.execute(
            `SELECT
                MONTH(r.data_recebimento) AS mes,
                COALESCE(SUM(r.valor), 0) AS total
            FROM recebimento r
            INNER JOIN conta c
                ON c.id_conta = r.id_conta
            INNER JOIN agendamento a
                ON a.id_agendamento = c.id_agendamento
            WHERE a.id_salao = ?
            AND r.data_recebimento >= ?
            AND r.data_recebimento < ?
            GROUP BY MONTH(r.data_recebimento)
            ORDER BY mes`,
            [
                req.usuario.id_salao,
                `${anoSelecionado}-01-01`,
                `${anoSelecionado + 1}-01-01`
            ]
        );

        // Consulta as devoluções efetivamente realizadas agrupadas por mês no ano selecionado
        const [devolucoesPorMes] = await conexao.execute(
            `SELECT
                MONTH(d.data_devolucao) AS mes,
                COALESCE(SUM(d.valor), 0) AS total
            FROM devolucao d
            INNER JOIN conta c
                ON c.id_conta = d.id_conta
            INNER JOIN agendamento a
                ON a.id_agendamento = c.id_agendamento
            WHERE a.id_salao = ?
            AND d.status = 'realizada'
            AND d.data_devolucao >= ?
            AND d.data_devolucao < ?
            GROUP BY MONTH(d.data_devolucao)
            ORDER BY mes`,
            [
                req.usuario.id_salao,
                `${anoSelecionado}-01-01`,
                `${anoSelecionado + 1}-01-01`
            ]
        );

        // Inicializa os recebimentos e as devoluções dos 12 meses em centavos
        const recebimentosMes = Array(12).fill(0);
        const devolucoesMes = Array(12).fill(0);

        // Preenche os recebimentos de cada mês
        for (const recebimento of recebimentosPorMes) {
            recebimentosMes[Number(recebimento.mes) - 1] = conversaoCentavos(
                recebimento.total
            );
        }

        // Preenche as devoluções realizadas de cada mês
        for (const devolucao of devolucoesPorMes) {
            devolucoesMes[Number(devolucao.mes) - 1] = conversaoCentavos(
                devolucao.total
            );
        }

        // Calcula o faturamento líquido mensal e converte os valores para reais
        const faturamentoLiquidoMes = recebimentosMes.map(
            (recebimento, indice) => conversaoValor(
                recebimento - devolucoesMes[indice]
            )
        );

        // Inicializa os 12 meses com zero atendimentos
        const atendimentosMes = Array(12).fill(0);

        // Preenche os meses que possuem atendimentos
        for (const atendimento of atendimentosPorMes) {
            atendimentosMes[Number(atendimento.mes) - 1] = Number(
                atendimento.total
            );
        }

        // Inicializa todas as formas de pagamento com valor zero
        const valoresFormasPagamento = {
            pix: '0.00',
            dinheiro: '0.00',
            cartao_credito: '0.00',
            cartao_debito: '0.00'
        };

        let totalRecebidoFormasCentavos = 0;

        // Preenche os valores retornados pelo banco
        for (const recebimento of recebimentosPorForma) {
            const formaPagamento = recebimento.forma_pagamento;

            if (Object.hasOwn(valoresFormasPagamento, formaPagamento)) {
                const valorCentavos = conversaoCentavos(recebimento.total);

                valoresFormasPagamento[formaPagamento] = conversaoValor(
                    valorCentavos
                );

                totalRecebidoFormasCentavos += valorCentavos;
            }
        }

        const totalRecebidoFormas = conversaoValor(
            totalRecebidoFormasCentavos
        );

        // Calcula o ticket médio dos atendimentos concluídos
        const valorServicosCentavos = conversaoCentavos(
            resumoServicos[0].valor_servicos_realizados
        );

        const atendimentosConcluidos = Number(
            resumoServicos[0].atendimentos_concluidos
        );

        const ticketMedio = atendimentosConcluidos > 0
            ? conversaoValor(
                Math.round(valorServicosCentavos / atendimentosConcluidos)
            )
            : '0.00';

        return res.status(200).json({
            ano: anoSelecionado,
            data_inicio: dataInicio,
            data_fim: dataFim,

            indicadores: {
                valor_servicos_realizados: conversaoValor(
                    valorServicosCentavos
                ),

                total_recebido: conversaoValor(
                    conversaoCentavos(recebimentosPeriodo[0].total_recebido)
                ),

                atendimentos_concluidos: atendimentosConcluidos,

                total_devolvido: conversaoValor(
                    conversaoCentavos(devolucoesPeriodo[0].total_devolvido)
                ),

                total_devolucoes_pendentes: conversaoValor(
                    conversaoCentavos(
                        devolucoesPendentes[0].total_devolucoes_pendentes
                    )
                ),

                ticket_medio: ticketMedio
            },

            formas_pagamento: {
                data_inicio: pagamentosDataInicio,
                data_fim: pagamentosDataFim,

                total_recebido: totalRecebidoFormas,

                valores: valoresFormasPagamento
            },

            // Dados utilizados na construção dos gráficos
            graficos: {
                atendimentos_concluidos: atendimentosMes,
                faturamento_liquido: faturamentoLiquidoMes
            }
        });

    } catch (erro) {
        console.error('Erro ao buscar análises financeiras:', erro);

        return res.status(500).json({
            mensagem: 'Erro interno ao buscar análises financeiras.'
        });
    }
});

router.get('/financeiro/movimentacoes', autenticar, async (req, res) => {
    try {
        const {
            cliente,
            data_inicio,
            data_fim,
            tipo,
            forma_pagamento,
            situacao
        } = req.query;

        const tiposPermitidos = ['recebimento', 'sinal', 'devolucao'];

        if (tipo && !tiposPermitidos.includes(tipo)) {
            return res.status(400).json({
                mensagem: 'Tipo de movimentação inválido.'
            });
        }

        const formasPagamentoPermitidas = ['pix', 'dinheiro', 'cartao_credito', 'cartao_debito'];

        if (forma_pagamento && !formasPagamentoPermitidas.includes(forma_pagamento)) {
            return res.status(400).json({
                mensagem: 'Forma de pagamento inválida.'
            });
        }

        const situacoesPermitidas = ['registrado', 'pendente', 'realizada'];

        if (situacao && !situacoesPermitidas.includes(situacao)) {
            return res.status(400).json({
                mensagem: 'Situação inválida.'
            });
        }

        if ((tipo === 'devolucao') && forma_pagamento) {
            return res.status(400).json({
                mensagem: 'Devolução não deve ter forma de pagamento.'
            });
        }

        if ((data_inicio && !data_fim) || (!data_inicio && data_fim)) {
            return res.status(400).json({
                mensagem: 'Informe as duas datas do período.'
            });
        }

        const inicioValido = dataValida(data_inicio);

        if (data_inicio && !inicioValido) {
            return res.status(400).json({
                mensagem: 'Data de início inválida.'
            });
        }

        const fimValido = dataValida(data_fim);

        if (data_fim && !fimValido) {
            return res.status(400).json({
                mensagem: 'Data de fim inválida.'
            });
        }

        // se as duas datas forem informadas e a de fim for anterior que a de início
        if (data_inicio && data_fim && data_fim < data_inicio) {
            return res.status(400).json({
                mensagem: 'A data final não pode ser anterior à data inicial.'
            });
        }

        const condicoes = [];
        const parametros = [];

        if (cliente !== undefined && typeof cliente !== 'string') {
            return res.status(400).json({
                mensagem: 'Nome do cliente inválido.'
            });
        }

        const clienteNormalizado = cliente?.trim();

        if (clienteNormalizado) {
            condicoes.push('mov.cliente LIKE ?');
            parametros.push(`%${clienteNormalizado}%`);
        }

        if (data_inicio) {
            condicoes.push('mov.data_movimentacao >= ?');
            parametros.push(data_inicio);
        }

        if (data_fim) {
            condicoes.push('mov.data_movimentacao < DATE_ADD(?, INTERVAL 1 DAY)');
            parametros.push(data_fim);
        }

        if (tipo) {
            condicoes.push('mov.tipo = ?');
            parametros.push(tipo);
        }

        if (forma_pagamento) {
            condicoes.push('mov.forma_pagamento = ?');
            parametros.push(forma_pagamento);
        }

        if (situacao) {
            condicoes.push('mov.situacao = ?');
            parametros.push(situacao);
        }

        const sql = `
            SELECT *
            FROM (
                SELECT
                    r.data_recebimento AS data_movimentacao,
                    c.nome AS cliente,

                    CASE
                        WHEN r.tipo = 'pagamento' THEN 'recebimento'
                        ELSE r.tipo
                    END AS tipo,

                    CASE
                        WHEN r.tipo = 'sinal' THEN 'Sinal'
                        ELSE 'Pagamento'
                    END AS descricao,

                    a.id_agendamento AS id_agendamento,
                    r.forma_pagamento AS forma_pagamento,
                    r.valor AS valor,
                    'registrado' AS situacao

                FROM recebimento r

                INNER JOIN conta co
                    ON co.id_conta = r.id_conta

                INNER JOIN agendamento a
                    ON a.id_agendamento = co.id_agendamento

                INNER JOIN cliente c
                    ON c.id_cliente = a.id_cliente
                    AND c.id_salao = a.id_salao

                WHERE a.id_salao = ?

                UNION ALL

                SELECT
                    CASE
                        WHEN d.status = 'realizada' THEN d.data_devolucao
                        ELSE d.data_criacao
                    END AS data_movimentacao,

                    c.nome AS cliente,
                    'devolucao' AS tipo,
                    'Devolução' AS descricao,
                    a.id_agendamento AS id_agendamento,
                    NULL AS forma_pagamento,
                    d.valor AS valor,
                    d.status AS situacao

                FROM devolucao d

                INNER JOIN conta co
                    ON co.id_conta = d.id_conta

                INNER JOIN agendamento a
                    ON a.id_agendamento = co.id_agendamento

                INNER JOIN cliente c
                    ON c.id_cliente = a.id_cliente
                    AND c.id_salao = a.id_salao

                WHERE a.id_salao = ?
                
                ) AS mov

                ${condicoes.length ? `WHERE ${condicoes.join(' AND ')}` : ''}

                ORDER BY mov.data_movimentacao DESC 
            `;

        const parametrosConsulta = [
            req.usuario.id_salao,
            req.usuario.id_salao,
            ...parametros
        ];

        const [movimentacoes] = await conexao.execute(
            sql,
            parametrosConsulta
        );

        return res.json({
            movimentacoes
        });

    } catch (erro) {
        console.error('Erro ao consultar movimentações financeiras:', erro);

        return res.status(500).json({
            mensagem: 'Erro ao consultar movimentações financeiras.'
        });
    }
});

export default router;