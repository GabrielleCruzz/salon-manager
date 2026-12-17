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

export default router