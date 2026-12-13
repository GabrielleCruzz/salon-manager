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


// atualizar agendamento
router.put('/agendamentos/:id', autenticar, async (req, res) => {
    let conexaoDB;
    let transacaoIniciada = false;

    try {
        const { id } = req.params;
        const idSalao = req.usuario.id_salao;

        const {
            id_cliente,
            data,
            horario_inicio,
            horario_fim,
            observacao,
            procedimentos,
            percentual_sinal
        } = req.body;

        // Validar ID do agendamento
        if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
            return res.status(400).json({
                mensagem: 'ID do agendamento inválido.'
            });
        }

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

        // Validar dados de cada procedimento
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
        const valor_total = Number(
            procedimentos.reduce(
                (total, procedimento) => total + procedimento.valor,
                0
            ).toFixed(2)
        );

        // Obter conexão e iniciar transação
        conexaoDB = await conexao.getConnection();

        await conexaoDB.beginTransaction();
        transacaoIniciada = true;

        // Buscar agendamento e bloquear registro
        const [agendamentos] = await conexaoDB.execute(
            `SELECT id_agendamento, id_cliente, data,
                horario_inicio, horario_fim, valor_total,
                status, observacao, percentual_sinal, valor_sinal
             FROM agendamento
             WHERE id_agendamento = ? AND id_salao = ?
             FOR UPDATE`,
            [id, idSalao]
        );

        // Verificar se o agendamento existe
        if (agendamentos.length === 0) {
            await conexaoDB.rollback();
            transacaoIniciada = false;

            return res.status(404).json({
                mensagem: 'Agendamento não encontrado.'
            });
        }

        const agendamento = agendamentos[0];

        // Impedir edição de agendamentos concluídos ou cancelados
        if (
            agendamento.status === 'concluido' ||
            agendamento.status === 'cancelado'
        ) {
            await conexaoDB.rollback();
            transacaoIniciada = false;

            return res.status(400).json({
                mensagem: 'Agendamentos concluídos ou cancelados não podem ser editados.'
            });
        }

        // Impedir alteração do cliente em agendamento em andamento
        if (
            agendamento.status === 'em_andamento' &&
            Number(id_cliente) !== Number(agendamento.id_cliente)
        ) {
            await conexaoDB.rollback();
            transacaoIniciada = false;

            return res.status(400).json({
                mensagem: 'Não é possível alterar o cliente de um agendamento em andamento.'
            });
        }

        // Validar percentual do sinal somente antes do início
        if (agendamento.status === 'nao_iniciado') {
            if (
                typeof percentual_sinal !== 'number' ||
                !Number.isFinite(percentual_sinal) ||
                percentual_sinal < 0 ||
                percentual_sinal > 100
            ) {
                await conexaoDB.rollback();
                transacaoIniciada = false;

                return res.status(400).json({
                    mensagem: 'Percentual do sinal inválido.'
                });
            }
        }

        // Buscar conta e bloquear registro
        const [contas] = await conexaoDB.execute(
            `SELECT id_conta, status
             FROM conta
             WHERE id_agendamento = ?
             FOR UPDATE`,
            [id]
        );

        if (contas.length === 0) {
            throw new Error('Conta do agendamento não encontrada.');
        }

        const conta = contas[0];

        // Verificar devoluções pendentes
        const [devolucoesPendentes] = await conexaoDB.execute(
            `SELECT id_devolucao, valor
             FROM devolucao
             WHERE id_conta = ?
             AND status = 'pendente'
             FOR UPDATE`,
            [conta.id_conta]
        );

        const possuiDevolucaoPendente =
            devolucoesPendentes.length > 0;

        const valorDevolucaoPendente = Number(
            devolucoesPendentes.reduce(
                (total, devolucao) => total + Number(devolucao.valor),
                0
            ).toFixed(2)
        );

        // Consultar recebimentos e devoluções realizadas
        const [financeiro] = await conexaoDB.execute(
            `SELECT
                COALESCE((
                    SELECT SUM(valor)
                    FROM recebimento
                    WHERE id_conta = ?
                ), 0) AS total_recebido,

                COALESCE((
                    SELECT SUM(valor)
                    FROM recebimento
                    WHERE id_conta = ?
                    AND tipo = 'sinal'
                ), 0) AS sinal_recebido,

                COALESCE((
                    SELECT SUM(valor)
                    FROM devolucao
                    WHERE id_conta = ?
                    AND status = 'realizada'
                ), 0) AS total_devolvido`,
            [
                conta.id_conta,
                conta.id_conta,
                conta.id_conta
            ]
        );

        const totalRecebido = Number(financeiro[0].total_recebido);
        const sinalRecebido = Number(financeiro[0].sinal_recebido);
        const totalDevolvido = Number(financeiro[0].total_devolvido);

        // Calcular valor líquido recebido
        const valorLiquidoRecebido = Number(
            (totalRecebido - totalDevolvido).toFixed(2)
        );

        // Preservar configuração original do sinal
        const percentualSinalAtual = Number(
            agendamento.percentual_sinal
        );

        let novoPercentualSinal = percentualSinalAtual;
        let novoValorSinal = Number(agendamento.valor_sinal);

        if (agendamento.status === 'nao_iniciado') {

            // Não permitir alteração do sinal após receber qualquer valor
            if (
                sinalRecebido > 0 &&
                percentual_sinal !== percentualSinalAtual
            ) {
                await conexaoDB.rollback();
                transacaoIniciada = false;

                return res.status(400).json({
                    mensagem: 'Não é possível alterar o sinal após receber qualquer valor.'
                });
            }

            // Recalcular sinal quando ainda não houve recebimento
            if (sinalRecebido === 0) {
                novoPercentualSinal = percentual_sinal;

                novoValorSinal = Number(
                    (valor_total * novoPercentualSinal / 100).toFixed(2)
                );
            }
        }

        // Em andamento, os dados originais do sinal são preservados.

        // Preparar procedimentos
        let procedimentosValidados = [];
        let idsProfissionais = [];

        if (possuiDevolucaoPendente) {

            // Buscar serviços atualmente vinculados ao agendamento
            const [servicosAtuais] = await conexaoDB.execute(
                `SELECT id_procedimento, id_profissional,
                    nome_procedimento, valor, percentual_remuneracao
                 FROM agendamento_servico
                 WHERE id_agendamento = ?
                 AND id_salao = ?`,
                [id, idSalao]
            );

            // Normalizar serviços para comparação
            const normalizarServicos = (lista) => {
                return lista.map(servico => ({
                    id_procedimento: Number(servico.id_procedimento),
                    id_profissional: Number(servico.id_profissional),
                    valor: Math.round(Number(servico.valor) * 100)
                })).sort((a, b) => {
                    return (
                        a.id_procedimento - b.id_procedimento ||
                        a.id_profissional - b.id_profissional ||
                        a.valor - b.valor
                    );
                });
            };

            const servicosEnviados = normalizarServicos(procedimentos);
            const servicosSalvos = normalizarServicos(servicosAtuais);

            const servicosIguais =
                JSON.stringify(servicosEnviados) ===
                JSON.stringify(servicosSalvos);

            const clienteIgual =
                Number(id_cliente) === Number(agendamento.id_cliente);

            const sinalIgual =
                agendamento.status !== 'nao_iniciado' ||
                Number(percentual_sinal) === percentualSinalAtual;

            // Com devolução pendente, somente dados não financeiros
            // podem ser alterados.
            if (
                !clienteIgual ||
                !servicosIguais ||
                !sinalIgual
            ) {
                await conexaoDB.rollback();
                transacaoIniciada = false;

                return res.status(400).json({
                    mensagem: 'Não é possível alterar os dados financeiros enquanto houver uma devolução pendente. Registre a devolução para continuar.'
                });
            }

            // Reutilizar os serviços já salvos, sem alterá-los
            procedimentosValidados = servicosAtuais.map(servico => ({
                id_procedimento: Number(servico.id_procedimento),
                id_profissional: Number(servico.id_profissional),
                nome_procedimento: servico.nome_procedimento,
                valor: Number(servico.valor),
                percentual_remuneracao: Number(servico.percentual_remuneracao)
            }));

        } else {

            // Verificar se o cliente pertence ao salão e está ativo
            const [clientes] = await conexaoDB.execute(
                `SELECT id_cliente
                 FROM cliente
                 WHERE id_cliente = ?
                 AND id_salao = ?
                 AND ativo = 1`,
                [id_cliente, idSalao]
            );

            if (clientes.length === 0) {
                await conexaoDB.rollback();
                transacaoIniciada = false;

                return res.status(400).json({
                    mensagem: 'Cliente inválido ou não encontrado.'
                });
            }

            // Validar procedimentos
            for (const procedimento of procedimentos) {

                // Verificar se o procedimento pertence ao salão
                const [procedimentosEncontrados] = await conexaoDB.execute(
                    `SELECT id_procedimento, nome
                     FROM procedimento
                     WHERE id_procedimento = ?
                     AND id_salao = ?`,
                    [
                        procedimento.id_procedimento,
                        idSalao
                    ]
                );

                if (procedimentosEncontrados.length === 0) {
                    await conexaoDB.rollback();
                    transacaoIniciada = false;

                    return res.status(400).json({
                        mensagem: 'Procedimento inválido ou não encontrado.'
                    });
                }

                // Verificar se o profissional pertence ao salão e está ativo
                const [profissionais] = await conexaoDB.execute(
                    `SELECT id_profissional, percentual_remuneracao
                     FROM profissional
                     WHERE id_profissional = ?
                     AND id_salao = ?
                     AND ativo = 1`,
                    [
                        procedimento.id_profissional,
                        idSalao
                    ]
                );

                if (profissionais.length === 0) {
                    await conexaoDB.rollback();
                    transacaoIniciada = false;

                    return res.status(400).json({
                        mensagem: 'Profissional inválido ou não encontrado.'
                    });
                }

                // Guardar dados necessários para a atualização
                procedimentosValidados.push({
                    id_procedimento: procedimento.id_procedimento,
                    id_profissional: procedimento.id_profissional,
                    nome_procedimento: procedimentosEncontrados[0].nome,
                    valor: procedimento.valor,
                    percentual_remuneracao:
                        profissionais[0].percentual_remuneracao
                });
            }
        }

        // Obter profissionais únicos e ordenar os IDs
        idsProfissionais = [
            ...new Set(
                procedimentosValidados.map(
                    procedimento => procedimento.id_profissional
                )
            )
        ].sort((a, b) => a - b);

        // Bloquear registros dos profissionais durante a verificação
        const placeholders = idsProfissionais.map(() => '?').join(', ');

        const [profissionaisBloqueados] = await conexaoDB.execute(
            `SELECT id_profissional
             FROM profissional
             WHERE id_salao = ?
             AND id_profissional IN (${placeholders})
             ORDER BY id_profissional
             FOR UPDATE`,
            [idSalao, ...idsProfissionais]
        );

        if (profissionaisBloqueados.length !== idsProfissionais.length) {
            await conexaoDB.rollback();
            transacaoIniciada = false;

            return res.status(400).json({
                mensagem: 'Um ou mais profissionais são inválidos ou não existem.'
            });
        }

        // Verificar conflito de horário para cada profissional
        for (const idProfissional of idsProfissionais) {
            const [conflitos] = await conexaoDB.execute(
                `SELECT a.id_agendamento
                 FROM agendamento a
                 INNER JOIN agendamento_servico s
                    ON s.id_agendamento = a.id_agendamento
                    AND s.id_salao = a.id_salao
                 WHERE a.id_salao = ?
                 AND a.data = ?
                 AND a.id_agendamento <> ?
                 AND a.status IN ('nao_iniciado', 'em_andamento')
                 AND a.horario_inicio < ?
                 AND a.horario_fim > ?
                 AND s.id_profissional = ?
                 LIMIT 1`,
                [
                    idSalao,
                    data,
                    id,
                    horario_fim,
                    horario_inicio,
                    idProfissional
                ]
            );

            if (conflitos.length > 0) {
                await conexaoDB.rollback();
                transacaoIniciada = false;

                return res.status(400).json({
                    mensagem: 'O profissional já possui um agendamento nesse horário.'
                });
            }
        }

        // Calcular eventual valor a devolver
        const valorDevolucao = possuiDevolucaoPendente
            ? 0
            : Number(
                Math.max(0, valorLiquidoRecebido - valor_total).toFixed(2)
            );

        if (possuiDevolucaoPendente) {

            // Com devolução pendente, atualizar somente dados não financeiros
            await conexaoDB.execute(
                `UPDATE agendamento
                 SET data = ?,
                     horario_inicio = ?,
                     horario_fim = ?,
                     observacao = ?
                 WHERE id_agendamento = ?
                 AND id_salao = ?`,
                [
                    data,
                    horario_inicio,
                    horario_fim,
                    observacao ?? null,
                    id,
                    idSalao
                ]
            );

        } else {

            // Atualizar agendamento normalmente
            await conexaoDB.execute(
                `UPDATE agendamento
                 SET id_cliente = ?,
                     data = ?,
                     horario_inicio = ?,
                     horario_fim = ?,
                     valor_total = ?,
                     percentual_sinal = ?,
                     valor_sinal = ?,
                     observacao = ?
                 WHERE id_agendamento = ?
                 AND id_salao = ?`,
                [
                    id_cliente,
                    data,
                    horario_inicio,
                    horario_fim,
                    valor_total,
                    novoPercentualSinal,
                    novoValorSinal,
                    observacao ?? null,
                    id,
                    idSalao
                ]
            );

            // Remover procedimentos anteriores
            await conexaoDB.execute(
                `DELETE FROM agendamento_servico
                 WHERE id_agendamento = ?
                 AND id_salao = ?`,
                [id, idSalao]
            );

            // Inserir procedimentos atualizados
            for (const procedimento of procedimentosValidados) {
                await conexaoDB.execute(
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
                        idSalao,
                        id,
                        procedimento.id_procedimento,
                        procedimento.id_profissional,
                        procedimento.nome_procedimento,
                        procedimento.valor,
                        procedimento.percentual_remuneracao
                    ]
                );
            }

            // Registrar devolução pendente, se houver valor excedente
            if (valorDevolucao > 0) {
                await conexaoDB.execute(
                    `INSERT INTO devolucao (
                        id_conta,
                        valor,
                        status
                    ) VALUES (?, ?, 'pendente')`,
                    [
                        conta.id_conta,
                        valorDevolucao
                    ]
                );

                await conexaoDB.execute(
                    `UPDATE conta
                     SET status = 'devolucao_pendente'
                     WHERE id_conta = ?`,
                    [conta.id_conta]
                );

            } else {

                // Atualizar situação financeira da conta
                let novoStatusConta;

                if (valorLiquidoRecebido === 0) {
                    novoStatusConta = 'pendente';
                } else if (valorLiquidoRecebido < valor_total) {
                    novoStatusConta = 'parcial';
                } else {
                    novoStatusConta = 'quitado';
                }

                await conexaoDB.execute(
                    `UPDATE conta
                     SET status = ?
                     WHERE id_conta = ?`,
                    [
                        novoStatusConta,
                        conta.id_conta
                    ]
                );
            }
        }

        // Confirmar transação
        await conexaoDB.commit();
        transacaoIniciada = false;

        return res.status(200).json({
            mensagem: 'Agendamento atualizado com sucesso.',
            id_agendamento: Number(id),
            valor_total: possuiDevolucaoPendente
                ? Number(agendamento.valor_total)
                : valor_total,
            percentual_sinal: novoPercentualSinal,
            valor_sinal: novoValorSinal,
            valor_devolucao: possuiDevolucaoPendente
                ? valorDevolucaoPendente
                : valorDevolucao
        });

    } catch (erro) {

        // Desfazer transação em caso de erro
        if (transacaoIniciada) {
            try {
                await conexaoDB.rollback();
            } catch (erroRollback) {
                console.error('Erro ao desfazer transação:', erroRollback);
            }
        }

        console.error('Erro ao editar agendamento:', erro);

        return res.status(500).json({
            mensagem: 'Erro interno ao editar agendamento.'
        });

    } finally {

        // Liberar conexão
        if (conexaoDB) {
            conexaoDB.release();
        }
    }
});



router.delete('/agendamentos/:id', autenticar, async (req, res) => {
    const idAgendamento = Number(req.params.id);
    const idSalao = req.usuario.id_salao;

    if (!Number.isInteger(idAgendamento) || idAgendamento <= 0) {
        return res.status(400).json({
            mensagem: 'ID do agendamento inválido.'
        });
    }

    let conexaoDB;
    let transacaoIniciada = false;

    try {
        conexaoDB = await conexao.getConnection();

        await conexaoDB.beginTransaction();
        transacaoIniciada = true;

        // Bloqueia o agendamento para impedir alterações concorrentes.
        const [agendamentos] = await conexaoDB.execute(`
            SELECT id_agendamento, status
            FROM agendamento
            WHERE id_agendamento = ?
              AND id_salao = ?
            FOR UPDATE
        `, [idAgendamento, idSalao]);

        if (agendamentos.length === 0) {
            await conexaoDB.rollback();
            transacaoIniciada = false;

            return res.status(404).json({
                mensagem: 'Agendamento não encontrado.'
            });
        }

        const agendamento = agendamentos[0];

        if (agendamento.status !== 'nao_iniciado') {
            await conexaoDB.rollback();
            transacaoIniciada = false;

            return res.status(400).json({
                mensagem: 'Somente agendamentos não iniciados podem ser excluídos.'
            });
        }

        // Bloqueia a conta para proteger a operação financeira.
        const [contas] = await conexaoDB.execute(`
            SELECT id_conta
            FROM conta
            WHERE id_agendamento = ?
            FOR UPDATE
        `, [idAgendamento]);

        if (contas.length === 0) {
            await conexaoDB.rollback();
            transacaoIniciada = false;

            return res.status(400).json({
                mensagem: 'Não foi possível localizar a conta do agendamento.'
            });
        }

        const idConta = contas[0].id_conta;

        // Verifica se existe algum recebimento.
        const [recebimentos] = await conexaoDB.execute(`
            SELECT id_recebimento
            FROM recebimento
            WHERE id_conta = ?
            LIMIT 1
            FOR UPDATE
        `, [idConta]);

        if (recebimentos.length > 0) {
            await conexaoDB.rollback();
            transacaoIniciada = false;

            return res.status(400).json({
                mensagem: 'Este agendamento possui recebimentos e não pode ser excluído. Registre o cancelamento.'
            });
        }

        // Preserva o histórico de devoluções.
        const [devolucoes] = await conexaoDB.execute(`
            SELECT id_devolucao
            FROM devolucao
            WHERE id_conta = ?
            LIMIT 1
            FOR UPDATE
        `, [idConta]);

        if (devolucoes.length > 0) {
            await conexaoDB.rollback();
            transacaoIniciada = false;

            return res.status(400).json({
                mensagem: 'Este agendamento possui devoluções registradas e não pode ser excluído.'
            });
        }

        // A conta precisa ser excluída antes do agendamento
        // por causa da chave estrangeira.
        await conexaoDB.execute(`
            DELETE FROM conta
            WHERE id_conta = ?
        `, [idConta]);

        const [resultado] = await conexaoDB.execute(`
            DELETE FROM agendamento
            WHERE id_agendamento = ?
              AND id_salao = ?
        `, [idAgendamento, idSalao]);

        if (resultado.affectedRows !== 1) {
            throw new Error('Não foi possível excluir o agendamento.');
        }

        await conexaoDB.commit();
        transacaoIniciada = false;

        return res.status(200).json({
            mensagem: 'Agendamento excluído com sucesso.'
        });

    } catch (erro) {
        if (transacaoIniciada && conexaoDB) {
            try {
                await conexaoDB.rollback();
            } catch (erroRollback) {
                console.error('Erro ao desfazer exclusão do agendamento:', erroRollback);
            }
        }

        console.error('Erro ao excluir agendamento:', erro);

        return res.status(500).json({
            mensagem: 'Erro interno ao excluir agendamento.'
        });

    } finally {
        if (conexaoDB) {
            conexaoDB.release();
        }
    }
});

// Iniciar agendamento
router.post('/agendamentos/:id/iniciar', autenticar, async (req, res) => {
    let conexaoDB;
    let transacaoIniciada = false;

    try {
        const idAgendamento = Number(req.params.id);
        const idSalao = req.usuario.id_salao;

        if (!Number.isInteger(idAgendamento) || idAgendamento <= 0) {
            return res.status(400).json({
                mensagem: 'ID do agendamento inválido.'
            });
        }

        conexaoDB = await conexao.getConnection();

        await conexaoDB.beginTransaction();
        transacaoIniciada = true;

        const [agendamentos] = await conexaoDB.execute(
            `SELECT id_agendamento, status
             FROM agendamento
             WHERE id_agendamento = ?
             AND id_salao = ?
             FOR UPDATE`,
            [idAgendamento, idSalao]
        );

        if (agendamentos.length === 0) {
            await conexaoDB.rollback();
            transacaoIniciada = false;

            return res.status(404).json({
                mensagem: 'Agendamento não encontrado.'
            });
        }

        if (agendamentos[0].status !== 'nao_iniciado') {
            await conexaoDB.rollback();
            transacaoIniciada = false;

            return res.status(400).json({
                mensagem: 'Somente agendamentos não iniciados podem ser iniciados.'
            });
        }

        await conexaoDB.execute(
            `UPDATE agendamento
             SET status = 'em_andamento'
             WHERE id_agendamento = ?
             AND id_salao = ?
             AND status = 'nao_iniciado'`,
            [idAgendamento, idSalao]
        );

        await conexaoDB.commit();
        transacaoIniciada = false;

        return res.status(200).json({
            mensagem: 'Agendamento iniciado com sucesso.',
            id_agendamento: idAgendamento,
            status: 'em_andamento'
        });

    } catch (erro) {
        if (transacaoIniciada && conexaoDB) {
            try {
                await conexaoDB.rollback();
            } catch (erroRollback) {
                console.error('Erro ao desfazer início do agendamento:', erroRollback);
            }
        }

        console.error('Erro ao iniciar agendamento:', erro);

        return res.status(500).json({
            mensagem: 'Erro interno ao iniciar agendamento.'
        });

    } finally {
        if (conexaoDB) {
            conexaoDB.release();
        }
    }
});

// Concluir agendamento
router.post('/agendamentos/:id/concluir', autenticar, async (req, res) => {
    let conexaoDB;
    let transacaoIniciada = false;

    try {
        const idAgendamento = Number(req.params.id);
        const idSalao = req.usuario.id_salao;

        if (!Number.isInteger(idAgendamento) || idAgendamento <= 0) {
            return res.status(400).json({
                mensagem: 'ID do agendamento inválido.'
            });
        }

        conexaoDB = await conexao.getConnection();

        await conexaoDB.beginTransaction();
        transacaoIniciada = true;

        const [agendamentos] = await conexaoDB.execute(
            `SELECT id_agendamento, status
             FROM agendamento
             WHERE id_agendamento = ?
             AND id_salao = ?
             FOR UPDATE`,
            [idAgendamento, idSalao]
        );

        if (agendamentos.length === 0) {
            await conexaoDB.rollback();
            transacaoIniciada = false;

            return res.status(404).json({
                mensagem: 'Agendamento não encontrado.'
            });
        }

        if (agendamentos[0].status !== 'em_andamento') {
            await conexaoDB.rollback();
            transacaoIniciada = false;

            return res.status(400).json({
                mensagem: 'Somente agendamentos em andamento podem ser concluídos.'
            });
        }

        await conexaoDB.execute(
            `UPDATE agendamento
             SET status = 'concluido'
             WHERE id_agendamento = ?
             AND id_salao = ?
             AND status = 'em_andamento'`,
            [idAgendamento, idSalao]
        );

        await conexaoDB.commit();
        transacaoIniciada = false;

        return res.status(200).json({
            mensagem: 'Agendamento concluído com sucesso.',
            id_agendamento: idAgendamento,
            status: 'concluido'
        });

    } catch (erro) {
        if (transacaoIniciada && conexaoDB) {
            try {
                await conexaoDB.rollback();
            } catch (erroRollback) {
                console.error('Erro ao desfazer conclusão do agendamento:', erroRollback);
            }
        }

        console.error('Erro ao concluir agendamento:', erro);

        return res.status(500).json({
            mensagem: 'Erro interno ao concluir agendamento.'
        });

    } finally {
        if (conexaoDB) {
            conexaoDB.release();
        }
    }
});

// Registrar devolução como realizada
router.patch('/devolucoes/:id/realizar', autenticar, async (req, res) => {
    let conexaoDB;
    let transacaoIniciada = false;

    try {
        const { id } = req.params;
        const idSalao = req.usuario.id_salao;

        // Validar ID da devolução
        if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
            return res.status(400).json({
                mensagem: 'ID da devolução inválido.'
            });
        }

        conexaoDB = await conexao.getConnection();

        await conexaoDB.beginTransaction();
        transacaoIniciada = true;

        // Localizar a devolução e identificar seu agendamento
        const [registros] = await conexaoDB.execute(
            `SELECT d.id_conta, c.id_agendamento
             FROM devolucao d
             INNER JOIN conta c
                ON c.id_conta = d.id_conta
             INNER JOIN agendamento a
                ON a.id_agendamento = c.id_agendamento
             WHERE d.id_devolucao = ?
             AND a.id_salao = ?`,
            [id, idSalao]
        );

        if (registros.length === 0) {
            await conexaoDB.rollback();
            transacaoIniciada = false;

            return res.status(404).json({
                mensagem: 'Devolução não encontrada.'
            });
        }

        const { id_conta, id_agendamento } = registros[0];

        // Bloquear agendamento
        const [agendamentos] = await conexaoDB.execute(
            `SELECT status, valor_total
             FROM agendamento
             WHERE id_agendamento = ?
             AND id_salao = ?
             FOR UPDATE`,
            [id_agendamento, idSalao]
        );

        if (agendamentos.length === 0) {
            throw new Error('Agendamento da devolução não encontrado.');
        }

        const agendamento = agendamentos[0];

        // Bloquear conta
        const [contas] = await conexaoDB.execute(
            `SELECT id_conta
             FROM conta
             WHERE id_conta = ?
             AND id_agendamento = ?
             FOR UPDATE`,
            [id_conta, id_agendamento]
        );

        if (contas.length === 0) {
            throw new Error('Conta da devolução não encontrada.');
        }

        // Bloquear devoluções da conta
        const [devolucoes] = await conexaoDB.execute(
            `SELECT id_devolucao, status
             FROM devolucao
             WHERE id_conta = ?
             ORDER BY id_devolucao
             FOR UPDATE`,
            [id_conta]
        );

        const devolucaoAtual = devolucoes.find(
            devolucao => Number(devolucao.id_devolucao) === Number(id)
        );

        if (!devolucaoAtual) {
            throw new Error('Devolução não encontrada na conta.');
        }

        // Impedir que uma devolução seja realizada duas vezes
        if (devolucaoAtual.status === 'realizada') {
            await conexaoDB.rollback();
            transacaoIniciada = false;

            return res.status(400).json({
                mensagem: 'Esta devolução já foi realizada.'
            });
        }

        // Registrar a devolução efetivamente realizada
        await conexaoDB.execute(
            `UPDATE devolucao
             SET status = 'realizada',
                 data_devolucao = NOW()
             WHERE id_devolucao = ?
             AND id_conta = ?
             AND status = 'pendente'`,
            [id, id_conta]
        );

        // Verificar se ainda existem outras devoluções pendentes
        const possuiOutrasPendentes = devolucoes.some(
            devolucao =>
                Number(devolucao.id_devolucao) !== Number(id) &&
                devolucao.status === 'pendente'
        );

        let novoStatusConta;

        if (possuiOutrasPendentes) {

            // Manter a conta aguardando as demais devoluções
            novoStatusConta = 'devolucao_pendente';

        } else if (agendamento.status === 'cancelado') {

            // Agendamento cancelado não volta a gerar valores a receber
            novoStatusConta = 'encerrado';

        } else {

            // Consultar totais financeiros atualizados
            const [financeiro] = await conexaoDB.execute(
                `SELECT
                    COALESCE((
                        SELECT SUM(valor)
                        FROM recebimento
                        WHERE id_conta = ?
                    ), 0) AS total_recebido,

                    COALESCE((
                        SELECT SUM(valor)
                        FROM devolucao
                        WHERE id_conta = ?
                        AND status = 'realizada'
                    ), 0) AS total_devolvido`,
                [id_conta, id_conta]
            );

            const totalRecebido = Number(
                financeiro[0].total_recebido
            );

            const totalDevolvido = Number(
                financeiro[0].total_devolvido
            );

            const valorLiquidoRecebido = Math.round(
                (totalRecebido - totalDevolvido) * 100
            );

            const valorTotal = Math.round(
                Number(agendamento.valor_total) * 100
            );

            if (valorLiquidoRecebido < 0) {
                throw new Error(
                    'O total devolvido ultrapassa o total recebido.'
                );
            }

            if (valorLiquidoRecebido === 0) {
                novoStatusConta = 'pendente';
            } else if (valorLiquidoRecebido < valorTotal) {
                novoStatusConta = 'parcial';
            } else {
                novoStatusConta = 'quitado';
            }
        }

        // Atualizar situação financeira da conta
        await conexaoDB.execute(
            `UPDATE conta
             SET status = ?
             WHERE id_conta = ?`,
            [novoStatusConta, id_conta]
        );

        await conexaoDB.commit();
        transacaoIniciada = false;

        return res.status(200).json({
            mensagem: 'Devolução registrada como realizada.',
            id_devolucao: Number(id),
            status: 'realizada',
            status_conta: novoStatusConta
        });

    } catch (erro) {

        if (transacaoIniciada) {
            try {
                await conexaoDB.rollback();
            } catch (erroRollback) {
                console.error('Erro ao desfazer transação:', erroRollback);
            }
        }

        console.error('Erro ao realizar devolução:', erro);

        return res.status(500).json({
            mensagem: 'Erro interno ao registrar a devolução.'
        });

    } finally {

        if (conexaoDB) {
            conexaoDB.release();
        }
    }
});

export default router;