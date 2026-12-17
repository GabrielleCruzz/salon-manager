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

export default router