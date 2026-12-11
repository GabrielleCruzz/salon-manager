import { Router } from 'express';
import autenticar from '../middleware/autenticar.js'; // importa a função que valida os tokens de acesso
import conexao from '../config/db.js'; // conexão com o banco

const router = Router();

// listar agendamentos
router.get('/agendamentos', autenticar, async (req, res) => {
    try {
        const [agendamentos] = await conexao.execute(
            `SELECT
                a.id_agendamento AS id,
                a.id_cliente AS cliente_id,
                c.nome AS cliente,
                DATE_FORMAT(a.data, '%Y-%m-%d') AS data,
                TIME_FORMAT(a.horario_inicio, '%H:%i:%s') AS horario_inicio,
                TIME_FORMAT(a.horario_fim, '%H:%i:%s') AS horario_fim,
                a.valor_total AS valor,
                a.status,
                a.observacao AS observacoes,

                s.id_procedimento,
                s.id_profissional,
                s.nome_procedimento AS procedimento,
                p.nome AS profissional,
                s.valor AS valor_servico,
                s.percentual_remuneracao

            FROM agendamento a

            INNER JOIN cliente c
                ON c.id_cliente = a.id_cliente
                AND c.id_salao = a.id_salao

            INNER JOIN agendamento_servico s
                ON s.id_agendamento = a.id_agendamento
                AND s.id_salao = a.id_salao

            INNER JOIN profissional p
                ON p.id_profissional = s.id_profissional
                AND p.id_salao = s.id_salao

            WHERE a.id_salao = ?

            ORDER BY a.data, a.horario_inicio, a.id_agendamento`,
            [req.usuario.id_salao]
        );

        // Organizar os agendamentos retornados pelo banco em objetos com seus respectivos procedimentos.
        const resultado = [];

        agendamentos.forEach(agendamento => {
            let existente = resultado.find(item => item.id === agendamento.id);

            if (!existente) {
                existente = {
                    id: agendamento.id,
                    cliente_id: agendamento.cliente_id,
                    cliente: agendamento.cliente,
                    data: agendamento.data,
                    horario_inicio: agendamento.horario_inicio,
                    horario_fim: agendamento.horario_fim,
                    valor: agendamento.valor,
                    status: agendamento.status,
                    observacoes: agendamento.observacoes,
                    procedimentos: []
                };

                resultado.push(existente);
            }

            existente.procedimentos.push({
                id_procedimento: agendamento.id_procedimento,
                id_profissional: agendamento.id_profissional,
                procedimento: agendamento.procedimento,
                profissional: agendamento.profissional,
                valor: agendamento.valor_servico,
                percentual_remuneracao: agendamento.percentual_remuneracao
            });
        });

        return res.json(resultado);

    } catch (erro) {
        console.error('Erro ao listar agendamentos:', erro);

        return res.status(500).json({
            mensagem: 'Erro ao listar agendamentos.'
        });
    }
});

export default router;