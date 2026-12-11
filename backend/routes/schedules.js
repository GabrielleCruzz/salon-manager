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

// Verificar se a data existe e está no formato AAAA-MM-DD.
function dataValida(data) {
    if (typeof data !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data)) {
        return false;
    }

    const [ano, mes, dia] = data.split('-').map(Number);
    const dataConvertida = new Date(Date.UTC(ano, mes - 1, dia));

    return (
        dataConvertida.getUTCFullYear() === ano &&
        dataConvertida.getUTCMonth() === mes - 1 &&
        dataConvertida.getUTCDate() === dia
    );
}

// Verificar se o horário segue o formato HH:mm ou HH:mm:ss.
function horarioValido(horario) {
    return (
        typeof horario === 'string' &&
        /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(horario)
    );
}

// Converter o horário para segundos desde a meia-noite.
function horarioEmSegundos(horario) {
    const partes = horario.split(':').map(Number);
    const [horas, minutos, segundos = 0] = partes;

    return horas * 3600 + minutos * 60 + segundos;
}


// cadastrar agendamento
router.post('/agendamentos', autenticar, async (req, res) => {
    try {
        const {
            id_cliente,
            data,
            horario_inicio,
            horario_fim,
            observacao,
            procedimentos,
            percentual_sinal
        } = req.body;

        // Validar cliente
        if (!Number.isInteger(id_cliente) || id_cliente <= 0) {
            return res.status(400).json({
                mensagem: 'Cliente inválido.'
            });
        }

        // Validar data
        if (!data || !dataValida(data)) {
            return res.status(400).json({
                mensagem: 'Data inválida.'
            });
        }

        // Validar horários
        if (!horario_inicio || !horarioValido(horario_inicio)) {
            return res.status(400).json({
                mensagem: 'Horário de início inválido.'
            });
        }

        if (!horario_fim || !horarioValido(horario_fim)) {
            return res.status(400).json({
                mensagem: 'Horário de término inválido.'
            });
        }

        // Validar se o horário de término é posterior ao início
        if (
            horarioEmSegundos(horario_fim) <=
            horarioEmSegundos(horario_inicio)
        ) {
            return res.status(400).json({
                mensagem: 'O horário de término deve ser posterior ao início.'
            });
        }

        // Validar procedimentos
        if (!Array.isArray(procedimentos) || procedimentos.length === 0) {
            return res.status(400).json({
                mensagem: 'O agendamento deve possuir pelo menos um procedimento.'
            });
        }

        // Validar os dados de cada procedimento
        for (const procedimento of procedimentos) {
            if (
                !procedimento ||
                typeof procedimento !== 'object' ||
                !Number.isInteger(procedimento.id_procedimento) ||
                procedimento.id_procedimento <= 0 ||
                !Number.isInteger(procedimento.id_profissional) ||
                procedimento.id_profissional <= 0 ||
                typeof procedimento.valor !== 'number' ||
                !Number.isFinite(procedimento.valor) ||
                procedimento.valor < 0
            ) {
                return res.status(400).json({
                    mensagem: 'Dados de procedimento inválidos.'
                });
            }
        }

        // Validar percentual do sinal
        if (
            typeof percentual_sinal !== 'number' ||
            !Number.isFinite(percentual_sinal) ||
            percentual_sinal < 0 ||
            percentual_sinal > 100
        ) {
            return res.status(400).json({
                mensagem: 'Percentual do sinal inválido.'
            });
        }

        // Validar observação
        if (
            observacao !== undefined &&
            observacao !== null &&
            typeof observacao !== 'string'
        ) {
            return res.status(400).json({
                mensagem: 'Observação inválida.'
            });
        }

        // Calcular valor total
        const valor_total = procedimentos.reduce(
            (total, procedimento) => total + procedimento.valor,
            0
        );

        // Calcular valor do sinal
        const valor_sinal = Number(
            (valor_total * percentual_sinal / 100).toFixed(2)
        );

        // Verificar se o cliente pertence ao salão
        const [clientes] = await conexao.execute(
            `SELECT id_cliente
             FROM cliente
             WHERE id_cliente = ?
             AND id_salao = ?
             AND ativo = 1`,
            [id_cliente, req.usuario.id_salao]
        );

        if (clientes.length === 0) {
            return res.status(400).json({
                mensagem: 'Cliente inválido ou não encontrado.'
            });
        }

        // Guardar os dados dos procedimentos validados
        const procedimentosValidados = [];

        for (const procedimento of procedimentos) {

            // Verificar se o procedimento pertence ao salão
            const [procedimentosEncontrados] = await conexao.execute(
                `SELECT id_procedimento, nome
                 FROM procedimento
                 WHERE id_procedimento = ?
                 AND id_salao = ?`,
                [
                    procedimento.id_procedimento,
                    req.usuario.id_salao
                ]
            );

            if (procedimentosEncontrados.length === 0) {
                return res.status(400).json({
                    mensagem: 'Procedimento inválido ou não encontrado.'
                });
            }

            // Verificar se o profissional pertence ao salão e está ativo
            const [profissionais] = await conexao.execute(
                `SELECT id_profissional, percentual_remuneracao
                 FROM profissional
                 WHERE id_profissional = ?
                 AND id_salao = ?
                 AND ativo = 1`,
                [
                    procedimento.id_profissional,
                    req.usuario.id_salao
                ]
            );

            if (profissionais.length === 0) {
                return res.status(400).json({
                    mensagem: 'Profissional inválido ou não encontrado.'
                });
            }

            // Guardar os dados necessários para a inserção
            procedimentosValidados.push({
                id_procedimento: procedimento.id_procedimento,
                id_profissional: procedimento.id_profissional,
                nome_procedimento: procedimentosEncontrados[0].nome,
                valor: procedimento.valor,
                percentual_remuneracao:
                    profissionais[0].percentual_remuneracao
            });

            // Verificar conflito de horário do profissional
            const [conflitos] = await conexao.execute(
                `SELECT a.id_agendamento
                 FROM agendamento a
                 INNER JOIN agendamento_servico s
                    ON s.id_agendamento = a.id_agendamento
                    AND s.id_salao = a.id_salao
                 WHERE a.id_salao = ?
                 AND a.data = ?
                 AND a.status IN ('nao_iniciado', 'em_andamento')
                 AND a.horario_inicio < ?
                 AND a.horario_fim > ?
                 AND s.id_profissional = ?
                 LIMIT 1`,
                [
                    req.usuario.id_salao,
                    data,
                    horario_fim,
                    horario_inicio,
                    procedimento.id_profissional
                ]
            );

            if (conflitos.length > 0) {
                return res.status(400).json({
                    mensagem: 'O profissional já possui um agendamento nesse horário.'
                });
            }
        }

        // Obter uma conexão exclusiva do pool
        const conexaoTransacao = await conexao.getConnection();

        let transacaoIniciada = false;

        try {
            // Iniciar transação
            await conexaoTransacao.beginTransaction();
            transacaoIniciada = true;

            // Inserir agendamento
            const [resultadoAgendamento] = await conexaoTransacao.execute(
                `INSERT INTO agendamento (
                    id_salao,
                    id_cliente,
                    data,
                    horario_inicio,
                    horario_fim,
                    valor_total,
                    percentual_sinal,
                    valor_sinal,
                    observacao
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    req.usuario.id_salao,
                    id_cliente,
                    data,
                    horario_inicio,
                    horario_fim,
                    valor_total,
                    percentual_sinal,
                    valor_sinal,
                    observacao ?? null
                ]
            );

            const id_agendamento = resultadoAgendamento.insertId;

            // Inserir os procedimentos do agendamento
            for (const procedimento of procedimentosValidados) {
                await conexaoTransacao.execute(
                    `INSERT INTO agendamento_servico (
                        id_salao,
                        id_agendamento,
                        id_procedimento,
                        id_profissional,
                        nome_procedimento,
                        valor,
                        percentual_remuneracao
                    ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
                    [
                        req.usuario.id_salao,
                        id_agendamento,
                        procedimento.id_procedimento,
                        procedimento.id_profissional,
                        procedimento.nome_procedimento,
                        procedimento.valor,
                        procedimento.percentual_remuneracao
                    ]
                );
            }

            // Criar a conta do agendamento
            await conexaoTransacao.execute(
                `INSERT INTO conta (
                    id_agendamento,
                    data_criacao
                ) VALUES (?, NOW())`,
                [id_agendamento]
            );

            // Confirmar transação
            await conexaoTransacao.commit();
            transacaoIniciada = false;

            return res.status(201).json({
                mensagem: 'Agendamento cadastrado com sucesso.',
                id_agendamento
            });

        } catch (erro) {

            // Desfazer as operações caso ocorra algum erro
            if (transacaoIniciada) {
                await conexaoTransacao.rollback();
            }

            throw erro;

        } finally {

            // Devolver a conexão ao pool
            conexaoTransacao.release();
        }

    } catch (erro) {
        console.error('Erro ao cadastrar agendamento:', erro);

        return res.status(500).json({
            mensagem: 'Erro ao cadastrar agendamento.'
        });
    }
});

export default router;