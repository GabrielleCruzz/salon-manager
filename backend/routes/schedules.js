import { Router } from 'express';
import autenticar from '../middleware/autenticar.js';
import conexao from '../config/db.js';

const router = Router();

const VALOR_MAXIMO_CENTAVOS = 9_999_999_999;
const FORMAS_PAGAMENTO = new Set([
    'pix',
    'dinheiro',
    'cartao_credito',
    'cartao_debito'
]);

class ErroRequisicao extends Error {
    constructor(status, mensagem) {
        super(mensagem);
        this.status = status;
    }
}

function rejeitar(status, mensagem) {
    throw new ErroRequisicao(status, mensagem);
}

function dataValida(data) {
    if (typeof data !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data)) {
        return false;
    }

    const [ano, mes, dia] = data.split('-').map(Number);

    if (ano < 1000) return false;

    const convertida = new Date(Date.UTC(ano, mes - 1, dia));

    return (
        convertida.getUTCFullYear() === ano &&
        convertida.getUTCMonth() === mes - 1 &&
        convertida.getUTCDate() === dia
    );
}

function horarioValido(horario) {
    return (
        typeof horario === 'string' &&
        /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(horario)
    );
}

function horarioEmSegundos(horario) {
    const [horas, minutos, segundos = 0] = horario.split(':').map(Number);
    return horas * 3600 + minutos * 60 + segundos;
}

// Converte valores enviados como número em centavos sem arredondar valores
// que tenham mais de duas casas decimais.
function valorParaCentavos(valor, permitirZero = true) {
    if (typeof valor !== 'number' || !Number.isFinite(valor)) {
        return null;
    }

    if (valor < 0 || (!permitirZero && valor === 0)) {
        return null;
    }

    const escalado = valor * 100;
    const centavos = Math.round(escalado);

    if (
        !Number.isSafeInteger(centavos) ||
        centavos > VALOR_MAXIMO_CENTAVOS ||
        Math.abs(escalado - centavos) > 0.00001
    ) {
        return null;
    }

    return centavos;
}

// percentual DECIMAL(5,2): 10,25% é representado por 1025 pontos-base.
function percentualParaPontosBase(percentual) {
    if (
        typeof percentual !== 'number' ||
        !Number.isFinite(percentual) ||
        percentual < 0 ||
        percentual > 100
    ) {
        return null;
    }

    const escalado = percentual * 100;
    const pontosBase = Math.round(escalado);

    if (Math.abs(escalado - pontosBase) > 0.000001) {
        return null;
    }

    return pontosBase;
}

function decimalBancoParaCentavos(valor) {
    const numero = Number(valor);

    if (!Number.isFinite(numero)) {
        throw new Error('Valor monetário inválido retornado pelo banco.');
    }

    return Math.round(numero * 100);
}

function centavosParaDecimal(centavos) {
    return centavos / 100;
}

function validarPeriodo(data, horarioInicio, horarioFim) {
    if (!dataValida(data)) rejeitar(400, 'Data inválida.');
    if (!horarioValido(horarioInicio)) rejeitar(400, 'Horário de início inválido.');
    if (!horarioValido(horarioFim)) rejeitar(400, 'Horário de término inválido.');

    if (horarioEmSegundos(horarioFim) <= horarioEmSegundos(horarioInicio)) {
        rejeitar(400, 'O horário de término deve ser posterior ao início.');
    }
}

function validarObservacao(observacao) {
    if (
        observacao !== undefined &&
        observacao !== null &&
        typeof observacao !== 'string'
    ) {
        rejeitar(400, 'Observação inválida.');
    }
}

function validarProcedimentos(procedimentos) {
    if (!Array.isArray(procedimentos) || procedimentos.length === 0) {
        rejeitar(400, 'O agendamento deve possuir pelo menos um procedimento.');
    }

    return procedimentos.map(procedimento => {
        if (
            !procedimento ||
            typeof procedimento !== 'object' ||
            !Number.isInteger(procedimento.id_procedimento) ||
            procedimento.id_procedimento <= 0 ||
            !Number.isInteger(procedimento.id_profissional) ||
            procedimento.id_profissional <= 0
        ) {
            rejeitar(400, 'Dados de procedimento inválidos.');
        }

        const valorCentavos = valorParaCentavos(procedimento.valor);

        if (valorCentavos === null) {
            rejeitar(400, 'O valor informado é inválido. Verifique o valor e tente novamente.');
        }

        return {
            id_procedimento: procedimento.id_procedimento,
            id_profissional: procedimento.id_profissional,
            valor_centavos: valorCentavos,
            valor: centavosParaDecimal(valorCentavos)
        };
    });
}

function calcularTotalCentavos(procedimentosValidados) {
    const total = procedimentosValidados.reduce(
        (soma, procedimento) => soma + procedimento.valor_centavos,
        0
    );

    if (!Number.isSafeInteger(total) || total > VALOR_MAXIMO_CENTAVOS) {
        rejeitar(400, 'O valor total do agendamento ultrapassa o limite permitido.');
    }

    return total;
}

function calcularValorSinalCentavos(totalCentavos, percentualPontosBase) {
    return Math.round(totalCentavos * percentualPontosBase / 10000);
}

function validarIdParametro(id, descricao = 'Agendamento') {
    if (!/^\d+$/.test(String(id)) || !Number.isSafeInteger(Number(id)) || Number(id) <= 0) {
        rejeitar(400, `ID ${descricao.toLowerCase()} inválido.`);
    }

    return Number(id);
}

function normalizarServicos(lista) {
    return lista.map(servico => ({
        id_procedimento: Number(servico.id_procedimento),
        id_profissional: Number(servico.id_profissional),
        valor_centavos: decimalBancoParaCentavos(servico.valor)
    })).sort((a, b) => (
        a.id_procedimento - b.id_procedimento ||
        a.id_profissional - b.id_profissional ||
        a.valor_centavos - b.valor_centavos
    ));
}

// Mantém os snapshots de serviços que continuam sendo o mesmo procedimento
// realizado pelo mesmo profissional. Alterar apenas preço/horário não pode
// atualizar retroativamente o nome ou a remuneração histórica do serviço.
function preservarSnapshotsServicos(procedimentos, servicosAtuais, nomesProcedimentos, profissionaisPorId) {
    const servicosPorChave = new Map();

    for (const servico of servicosAtuais) {
        const idProcedimento = Number(servico.id_procedimento);
        const idProfissional = Number(servico.id_profissional);
        const chave = `${idProcedimento}:${idProfissional}`;

        if (!servicosPorChave.has(chave)) {
            servicosPorChave.set(chave, []);
        }

        servicosPorChave.get(chave).push(servico);
    }

    return procedimentos.map(procedimento => {
        const chave = `${procedimento.id_procedimento}:${procedimento.id_profissional}`;
        const servicosCorrespondentes = servicosPorChave.get(chave);
        const servicoAnterior = servicosCorrespondentes?.shift();
        const profissional = profissionaisPorId.get(procedimento.id_profissional);

        return {
            id_procedimento: procedimento.id_procedimento,
            id_profissional: procedimento.id_profissional,
            nome_procedimento: servicoAnterior?.nome_procedimento ?? nomesProcedimentos.get(procedimento.id_procedimento),
            valor: procedimento.valor,
            percentual_remuneracao: servicoAnterior
                ? Number(servicoAnterior.percentual_remuneracao)
                : Number(profissional.percentual_remuneracao)
        };
    });
}

async function configurarReadCommitted(conexaoDB) {
    // Afeta somente a próxima transação desta conexão.
    await conexaoDB.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
}

async function bloquearProfissionais(conexaoDB, idSalao, idsProfissionais) {
    const profissionais = [];
    const idsOrdenados = [...new Set(idsProfissionais)].sort((a, b) => a - b);

    // Uma consulta por profissional garante a ordem real de aquisição dos locks,
    // independentemente do plano escolhido pelo otimizador do MariaDB.
    for (const idProfissional of idsOrdenados) {
        const [registros] = await conexaoDB.execute(
            `SELECT id_profissional, ativo, percentual_remuneracao
             FROM profissional
             WHERE id_profissional = ?
             AND id_salao = ?
             FOR UPDATE`,
            [idProfissional, idSalao]
        );

        if (registros.length > 0) profissionais.push(registros[0]);
    }

    return profissionais;
}

async function desfazerTransacao(conexaoDB, transacaoIniciada) {
    if (transacaoIniciada && conexaoDB) {
        try {
            await conexaoDB.rollback();
        } catch (erroRollback) {
            console.error('Erro ao desfazer transação:', erroRollback);
        }
    }
}

function montarStatusConta(totalRecebidoCentavos, totalDevolvidoCentavos, totalCentavos) {
    const liquido = totalRecebidoCentavos - totalDevolvidoCentavos;

    if (liquido < 0) {
        throw new Error('O total devolvido ultrapassa o total recebido.');
    }

    if (liquido > totalCentavos) {
        throw new Error('O total líquido recebido ultrapassa o valor total do agendamento.');
    }

    if (liquido === 0) return 'pendente';
    if (liquido < totalCentavos) return 'parcial';
    return 'quitado';
}

// Listar agendamentos.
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
                a.percentual_sinal,
                a.valor_sinal,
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
            ORDER BY a.data, a.horario_inicio, a.id_agendamento, s.id_agendamento_servico`,
            [req.usuario.id_salao]
        );

        const porId = new Map();

        for (const item of agendamentos) {
            let existente = porId.get(item.id);

            if (!existente) {
                existente = {
                    id: item.id,
                    cliente_id: item.cliente_id,
                    cliente: item.cliente,
                    data: item.data,
                    horario_inicio: item.horario_inicio,
                    horario_fim: item.horario_fim,
                    valor: item.valor,
                    percentual_sinal: item.percentual_sinal,
                    valor_sinal: item.valor_sinal,
                    status: item.status,
                    observacoes: item.observacoes,
                    procedimentos: []
                };

                porId.set(item.id, existente);
            }

            existente.procedimentos.push({
                id_procedimento: item.id_procedimento,
                id_profissional: item.id_profissional,
                procedimento: item.procedimento,
                profissional: item.profissional,
                valor: item.valor_servico,
                percentual_remuneracao: item.percentual_remuneracao
            });
        }

        return res.json([...porId.values()]);
    } catch (erro) {
        console.error('Erro ao listar agendamentos:', erro);
        return res.status(500).json({ mensagem: 'Erro ao listar agendamentos.' });
    }
});

// buscar agendamentos
router.get('/agendamentos/:id', autenticar, async (req, res) => {
    let conexaoDB;
    let transacaoIniciada = false;

    try {
        const idAgendamento = validarIdParametro(req.params.id);
        const idSalao = req.usuario.id_salao;

        conexaoDB = await conexao.getConnection();
        await conexaoDB.beginTransaction();
        transacaoIniciada = true;

        const [agendamentos] = await conexaoDB.execute(
            `SELECT
                a.id_agendamento AS id,
                a.id_cliente AS cliente_id,
                c.nome AS cliente,
                DATE_FORMAT(a.data, '%Y-%m-%d') AS data,
                TIME_FORMAT(a.horario_inicio, '%H:%i:%s') AS horario_inicio,
                TIME_FORMAT(a.horario_fim, '%H:%i:%s') AS horario_fim,
                a.valor_total AS valor,
                a.percentual_sinal,
                a.valor_sinal,
                a.status,
                a.observacao AS observacoes,
                co.id_conta,
                DATE_FORMAT(co.data_criacao, '%Y-%m-%d %H:%i:%s') AS conta_data_criacao,
                co.status AS status_conta
             FROM agendamento a
             INNER JOIN cliente c
                ON c.id_cliente = a.id_cliente
                AND c.id_salao = a.id_salao
             LEFT JOIN conta co
                ON co.id_agendamento = a.id_agendamento
             WHERE a.id_agendamento = ?
             AND a.id_salao = ?`,
            [idAgendamento, idSalao]
        );

        if (agendamentos.length === 0) {
            rejeitar(404, 'Agendamento não encontrado.');
        }

        const agendamento = agendamentos[0];

        if (!agendamento.id_conta) {
            throw new Error('Conta do agendamento não encontrada.');
        }

        const [procedimentos] = await conexaoDB.execute(
            `SELECT
                s.id_procedimento,
                s.id_profissional,
                s.nome_procedimento AS procedimento,
                p.nome AS profissional,
                s.valor,
                s.percentual_remuneracao
             FROM agendamento_servico s
             INNER JOIN profissional p
                ON p.id_profissional = s.id_profissional
                AND p.id_salao = s.id_salao
             WHERE s.id_agendamento = ?
             AND s.id_salao = ?
             ORDER BY s.id_agendamento_servico`,
            [idAgendamento, idSalao]
        );

        const [recebimentos] = await conexaoDB.execute(
            `SELECT
                id_recebimento,
                valor,
                tipo,
                forma_pagamento,
                DATE_FORMAT(data_recebimento, '%Y-%m-%d %H:%i:%s') AS data_recebimento
             FROM recebimento
             WHERE id_conta = ?
             ORDER BY id_recebimento`,
            [agendamento.id_conta]
        );

        const [devolucoes] = await conexaoDB.execute(
            `SELECT
                id_devolucao,
                valor,
                status,
                DATE_FORMAT(data_criacao, '%Y-%m-%d %H:%i:%s') AS data_criacao,
                DATE_FORMAT(data_devolucao, '%Y-%m-%d %H:%i:%s') AS data_devolucao
             FROM devolucao
             WHERE id_conta = ?
             ORDER BY id_devolucao`,
            [agendamento.id_conta]
        );

        const totalRecebidoCentavos = recebimentos.reduce(
            (total, recebimento) => total + decimalBancoParaCentavos(recebimento.valor),
            0
        );
        const totalDevolvidoCentavos = devolucoes
            .filter(devolucao => devolucao.status === 'realizada')
            .reduce(
                (total, devolucao) => total + decimalBancoParaCentavos(devolucao.valor),
                0
            );
        const totalDevolucaoPendenteCentavos = devolucoes
            .filter(devolucao => devolucao.status === 'pendente')
            .reduce(
                (total, devolucao) => total + decimalBancoParaCentavos(devolucao.valor),
                0
            );
        const valorTotalCentavos = decimalBancoParaCentavos(agendamento.valor);
        const valorLiquidoRecebidoCentavos =
            totalRecebidoCentavos - totalDevolvidoCentavos;
        const saldoNaoAplicavel =
            agendamento.status_conta === 'encerrado' ||
            agendamento.status_conta === 'devolucao_pendente' ||
            totalDevolucaoPendenteCentavos > 0;

        if (valorLiquidoRecebidoCentavos < 0) {
            throw new Error('O total devolvido ultrapassa o total recebido.');
        }

        if (!saldoNaoAplicavel && valorLiquidoRecebidoCentavos > valorTotalCentavos) {
            throw new Error('O total líquido recebido ultrapassa o valor total do agendamento.');
        }

        const saldoRestanteCentavos = saldoNaoAplicavel
            ? null
            : valorTotalCentavos - valorLiquidoRecebidoCentavos;

        await conexaoDB.commit();
        transacaoIniciada = false;

        return res.json({
            id: agendamento.id,
            cliente_id: agendamento.cliente_id,
            cliente: agendamento.cliente,
            data: agendamento.data,
            horario_inicio: agendamento.horario_inicio,
            horario_fim: agendamento.horario_fim,
            valor: Number(agendamento.valor),
            percentual_sinal: Number(agendamento.percentual_sinal),
            valor_sinal: Number(agendamento.valor_sinal),
            status: agendamento.status,
            observacoes: agendamento.observacoes,
            procedimentos: procedimentos.map(procedimento => ({
                id_procedimento: procedimento.id_procedimento,
                id_profissional: procedimento.id_profissional,
                procedimento: procedimento.procedimento,
                profissional: procedimento.profissional,
                valor: Number(procedimento.valor),
                percentual_remuneracao: Number(procedimento.percentual_remuneracao)
            })),
            conta: {
                id_conta: agendamento.id_conta,
                data_criacao: agendamento.conta_data_criacao,
                status: agendamento.status_conta
            },
            recebimentos: recebimentos.map(recebimento => ({
                id_recebimento: recebimento.id_recebimento,
                valor: Number(recebimento.valor),
                tipo: recebimento.tipo,
                forma_pagamento: recebimento.forma_pagamento,
                data_recebimento: recebimento.data_recebimento
            })),
            devolucoes: devolucoes.map(devolucao => ({
                id_devolucao: devolucao.id_devolucao,
                valor: Number(devolucao.valor),
                status: devolucao.status,
                data_criacao: devolucao.data_criacao,
                data_devolucao: devolucao.data_devolucao
            })),
            financeiro: {
                total_recebido: centavosParaDecimal(totalRecebidoCentavos),
                total_devolvido: centavosParaDecimal(totalDevolvidoCentavos),
                total_devolucao_pendente: centavosParaDecimal(
                    totalDevolucaoPendenteCentavos
                ),
                saldo_restante: saldoRestanteCentavos === null
                    ? null
                    : centavosParaDecimal(saldoRestanteCentavos)
            }
        });
    } catch (erro) {
        await desfazerTransacao(conexaoDB, transacaoIniciada);

        if (erro instanceof ErroRequisicao) {
            return res.status(erro.status).json({ mensagem: erro.message });
        }

        console.error('Erro ao buscar detalhes do agendamento:', erro);
        return res.status(500).json({
            mensagem: 'Erro ao buscar detalhes do agendamento.'
        });
    } finally {
        if (conexaoDB) conexaoDB.release();
    }
});

// Cadastrar agendamento.
router.post('/agendamentos', autenticar, async (req, res) => {
    let conexaoDB;
    let transacaoIniciada = false;

    try {
        const idSalao = req.usuario.id_salao;
        const {
            id_cliente,
            data,
            horario_inicio,
            horario_fim,
            observacao,
            procedimentos,
            percentual_sinal
        } = req.body ?? {};

        if (!Number.isInteger(id_cliente) || id_cliente <= 0) {
            rejeitar(400, 'Cliente inválido.');
        }

        validarPeriodo(data, horario_inicio, horario_fim);
        validarObservacao(observacao);

        const procedimentosRecebidos = validarProcedimentos(procedimentos);
        const valorTotalCentavos = calcularTotalCentavos(procedimentosRecebidos);
        const percentualSinalInformado = percentual_sinal === undefined || percentual_sinal === null
            ? 0
            : percentual_sinal;
        const percentualSinalPontosBase = percentualParaPontosBase(percentualSinalInformado);

        if (percentualSinalPontosBase === null) {
            rejeitar(400, 'Percentual do sinal inválido.');
        }

        const idsProfissionais = [...new Set(
            procedimentosRecebidos.map(item => item.id_profissional)
        )].sort((a, b) => a - b);

        const idsProcedimentos = [...new Set(
            procedimentosRecebidos.map(item => item.id_procedimento)
        )];

        conexaoDB = await conexao.getConnection();
        await configurarReadCommitted(conexaoDB);
        await conexaoDB.beginTransaction();
        transacaoIniciada = true;

        // Bloqueio dos profissionais em ordem crescente serializa cadastros
        // e edições que disputam a agenda de um mesmo profissional.
        const profissionais = await bloquearProfissionais(
            conexaoDB,
            idSalao,
            idsProfissionais
        );

        if (profissionais.length !== idsProfissionais.length) {
            rejeitar(400, 'Um ou mais profissionais são inválidos ou não existem.');
        }

        const profissionaisPorId = new Map(
            profissionais.map(profissional => [Number(profissional.id_profissional), profissional])
        );

        for (const profissional of profissionais) {
            if (Number(profissional.ativo) !== 1) {
                rejeitar(400, 'Profissional inválido ou não encontrado.');
            }
        }

        const [clientes] = await conexaoDB.execute(
            `SELECT id_cliente
             FROM cliente
             WHERE id_cliente = ?
             AND id_salao = ?
             AND ativo = 1`,
            [id_cliente, idSalao]
        );

        if (clientes.length === 0) {
            rejeitar(400, 'Cliente inválido ou não encontrado.');
        }

        const placeholdersProcedimentos = idsProcedimentos.map(() => '?').join(', ');
        const [procedimentosEncontrados] = await conexaoDB.execute(
            `SELECT id_procedimento, nome
             FROM procedimento
             WHERE id_salao = ?
             AND id_procedimento IN (${placeholdersProcedimentos})`,
            [idSalao, ...idsProcedimentos]
        );

        if (procedimentosEncontrados.length !== idsProcedimentos.length) {
            rejeitar(400, 'Procedimento inválido ou não encontrado.');
        }

        const nomesProcedimentos = new Map(
            procedimentosEncontrados.map(item => [Number(item.id_procedimento), item.nome])
        );

        // A consulta é feita depois dos bloqueios, com um snapshot READ COMMITTED.
        for (const idProfissional of idsProfissionais) {
            const [conflitos] = await conexaoDB.execute(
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
                [idSalao, data, horario_fim, horario_inicio, idProfissional]
            );

            if (conflitos.length > 0) {
                rejeitar(400, 'O profissional já possui um agendamento nesse horário.');
            }
        }

        const valorSinalCentavos = calcularValorSinalCentavos(
            valorTotalCentavos,
            percentualSinalPontosBase
        );

        const [resultadoAgendamento] = await conexaoDB.execute(
            `INSERT INTO agendamento (
                id_salao, id_cliente, data, horario_inicio, horario_fim,
                valor_total, percentual_sinal, valor_sinal, observacao
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                idSalao,
                id_cliente,
                data,
                horario_inicio,
                horario_fim,
                centavosParaDecimal(valorTotalCentavos),
                percentualSinalPontosBase / 100,
                centavosParaDecimal(valorSinalCentavos),
                observacao ?? null
            ]
        );

        const idAgendamento = resultadoAgendamento.insertId;

        for (const procedimento of procedimentosRecebidos) {
            const profissional = profissionaisPorId.get(procedimento.id_profissional);

            await conexaoDB.execute(
                `INSERT INTO agendamento_servico (
                    id_salao, id_agendamento, id_procedimento, id_profissional,
                    nome_procedimento, valor, percentual_remuneracao
                ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [
                    idSalao,
                    idAgendamento,
                    procedimento.id_procedimento,
                    procedimento.id_profissional,
                    nomesProcedimentos.get(procedimento.id_procedimento),
                    procedimento.valor,
                    profissional.percentual_remuneracao
                ]
            );
        }

        await conexaoDB.execute(
            `INSERT INTO conta (id_agendamento, data_criacao)
             VALUES (?, NOW())`,
            [idAgendamento]
        );

        await conexaoDB.commit();
        transacaoIniciada = false;

        return res.status(201).json({
            mensagem: 'Agendamento cadastrado com sucesso.',
            id_agendamento: idAgendamento,
            valor_total: centavosParaDecimal(valorTotalCentavos),
            percentual_sinal: percentualSinalPontosBase / 100,
            valor_sinal: centavosParaDecimal(valorSinalCentavos)
        });
    } catch (erro) {
        await desfazerTransacao(conexaoDB, transacaoIniciada);

        if (erro instanceof ErroRequisicao) {
            return res.status(erro.status).json({ mensagem: erro.message });
        }

        console.error('Erro ao cadastrar agendamento:', erro);
        return res.status(500).json({ mensagem: 'Erro ao cadastrar agendamento.' });
    } finally {
        if (conexaoDB) conexaoDB.release();
    }
});

// Atualizar agendamento.
router.put('/agendamentos/:id', autenticar, async (req, res) => {
    let conexaoDB;
    let transacaoIniciada = false;

    try {
        const idAgendamento = validarIdParametro(req.params.id);
        const idSalao = req.usuario.id_salao;
        const {
            id_cliente,
            data,
            horario_inicio,
            horario_fim,
            observacao,
            procedimentos,
            percentual_sinal
        } = req.body ?? {};

        if (!Number.isInteger(id_cliente) || id_cliente <= 0) {
            rejeitar(400, 'Cliente inválido.');
        }

        validarPeriodo(data, horario_inicio, horario_fim);
        validarObservacao(observacao);

        const procedimentosRecebidos = validarProcedimentos(procedimentos);
        const novoValorTotalCentavos = calcularTotalCentavos(procedimentosRecebidos);

        conexaoDB = await conexao.getConnection();
        await configurarReadCommitted(conexaoDB);
        await conexaoDB.beginTransaction();
        transacaoIniciada = true;

        const [agendamentos] = await conexaoDB.execute(
            `SELECT id_agendamento, id_cliente, data, horario_inicio, horario_fim,
                valor_total, status, observacao, percentual_sinal, valor_sinal
             FROM agendamento
             WHERE id_agendamento = ?
             AND id_salao = ?
             FOR UPDATE`,
            [idAgendamento, idSalao]
        );

        if (agendamentos.length === 0) rejeitar(404, 'Agendamento não encontrado.');

        const agendamento = agendamentos[0];

        if (['concluido', 'cancelado'].includes(agendamento.status)) {
            rejeitar(400, 'Agendamentos concluídos ou cancelados não podem ser editados.');
        }

        if (
            agendamento.status === 'em_andamento' &&
            Number(id_cliente) !== Number(agendamento.id_cliente)
        ) {
            rejeitar(400, 'Não é possível alterar o cliente de um agendamento em andamento.');
        }

        let percentualSinalRecebidoPontosBase = null;

        if (agendamento.status === 'nao_iniciado') {
            const percentualSinalInformado = percentual_sinal === undefined
                ? Number(agendamento.percentual_sinal)
                : percentual_sinal === null ? 0 : percentual_sinal;

            percentualSinalRecebidoPontosBase = percentualParaPontosBase(percentualSinalInformado);

            if (percentualSinalRecebidoPontosBase === null) {
                rejeitar(400, 'Percentual do sinal inválido.');
            }
        }

        const [contas] = await conexaoDB.execute(
            `SELECT id_conta, status
             FROM conta
             WHERE id_agendamento = ?
             FOR UPDATE`,
            [idAgendamento]
        );

        if (contas.length === 0) {
            throw new Error('Conta do agendamento não encontrada.');
        }

        const conta = contas[0];

        const [devolucoesPendentes] = await conexaoDB.execute(
            `SELECT id_devolucao, valor
             FROM devolucao
             WHERE id_conta = ?
             AND status = 'pendente'
             ORDER BY id_devolucao
             FOR UPDATE`,
            [conta.id_conta]
        );

        const possuiDevolucaoPendente = devolucoesPendentes.length > 0;
        const valorDevolucaoPendenteCentavos = devolucoesPendentes.reduce(
            (total, devolucao) => total + decimalBancoParaCentavos(devolucao.valor),
            0
        );

        const [financeiro] = await conexaoDB.execute(
            `SELECT
                COALESCE((SELECT SUM(valor) FROM recebimento WHERE id_conta = ?), 0) AS total_recebido,
                COALESCE((SELECT SUM(valor) FROM recebimento WHERE id_conta = ? AND tipo = 'sinal'), 0) AS sinal_recebido,
                COALESCE((SELECT SUM(valor) FROM devolucao WHERE id_conta = ? AND status = 'realizada'), 0) AS total_devolvido`,
            [conta.id_conta, conta.id_conta, conta.id_conta]
        );

        const totalRecebidoCentavos = decimalBancoParaCentavos(financeiro[0].total_recebido);
        const sinalRecebidoCentavos = decimalBancoParaCentavos(financeiro[0].sinal_recebido);
        const totalDevolvidoCentavos = decimalBancoParaCentavos(financeiro[0].total_devolvido);
        const valorLiquidoRecebidoCentavos = totalRecebidoCentavos - totalDevolvidoCentavos;

        if (valorLiquidoRecebidoCentavos < 0) {
            throw new Error('O total devolvido ultrapassa o total recebido.');
        }

        const percentualSinalAtualPontosBase = percentualParaPontosBase(
            Number(agendamento.percentual_sinal)
        );

        let novoPercentualSinalPontosBase = percentualSinalAtualPontosBase;
        let novoValorSinalCentavos = decimalBancoParaCentavos(agendamento.valor_sinal);

        if (agendamento.status === 'nao_iniciado') {
            if (
                sinalRecebidoCentavos > 0 &&
                percentualSinalRecebidoPontosBase !== percentualSinalAtualPontosBase
            ) {
                rejeitar(400, 'Não é possível alterar o sinal após receber qualquer valor.');
            }

            if (sinalRecebidoCentavos === 0) {
                novoPercentualSinalPontosBase = percentualSinalRecebidoPontosBase;
                novoValorSinalCentavos = calcularValorSinalCentavos(
                    novoValorTotalCentavos,
                    novoPercentualSinalPontosBase
                );
            }
        }

        let procedimentosValidados;
        let idsProfissionais;

        if (possuiDevolucaoPendente) {
            const [servicosAtuais] = await conexaoDB.execute(
                `SELECT id_procedimento, id_profissional, nome_procedimento,
                    valor, percentual_remuneracao
                 FROM agendamento_servico
                 WHERE id_agendamento = ?
                 AND id_salao = ?`,
                [idAgendamento, idSalao]
            );

            const servicosIguais = JSON.stringify(normalizarServicos(procedimentosRecebidos)) ===
                JSON.stringify(normalizarServicos(servicosAtuais));
            const clienteIgual = Number(id_cliente) === Number(agendamento.id_cliente);
            const sinalIgual = agendamento.status !== 'nao_iniciado' ||
                percentualSinalRecebidoPontosBase === percentualSinalAtualPontosBase;

           if (!clienteIgual) {
                rejeitar(400, 'Não é possível alterar o cliente enquanto houver uma devolução pendente. Registre a devolução para continuar.');
            }

            if (!servicosIguais) {
                rejeitar(400, 'Não é possível alterar os procedimentos, profissionais ou valores enquanto houver uma devolução pendente. Registre a devolução para continuar.');
            }

            if (!sinalIgual) {
                rejeitar(400, 'Não é possível alterar o sinal enquanto houver uma devolução pendente. Registre a devolução para continuar.');
            }

            procedimentosValidados = servicosAtuais.map(servico => ({
                id_procedimento: Number(servico.id_procedimento),
                id_profissional: Number(servico.id_profissional),
                nome_procedimento: servico.nome_procedimento,
                valor: Number(servico.valor),
                percentual_remuneracao: Number(servico.percentual_remuneracao)
            }));
        } else {
            // Um cliente inativo não pode ser associado a um agendamento novo,
            // mas a desativação não deve impedir a edição de um agendamento que
            // já pertence a esse cliente. Só validamos atividade ao trocar o cliente.
            if (Number(id_cliente) !== Number(agendamento.id_cliente)) {
                const [clientes] = await conexaoDB.execute(
                    `SELECT id_cliente
                     FROM cliente
                     WHERE id_cliente = ?
                     AND id_salao = ?
                     AND ativo = 1`,
                    [id_cliente, idSalao]
                );

                if (clientes.length === 0) {
                    rejeitar(400, 'Cliente inválido ou não encontrado.');
                }
            }

            const [servicosAtuais] = await conexaoDB.execute(
                `SELECT id_procedimento, id_profissional, nome_procedimento,
                    valor, percentual_remuneracao
                 FROM agendamento_servico
                 WHERE id_agendamento = ?
                 AND id_salao = ?
                 ORDER BY id_agendamento_servico`,
                [idAgendamento, idSalao]
            );

            const associacoesAtuais = new Map();

            for (const servico of servicosAtuais) {
                const chave = `${servico.id_procedimento}:${servico.id_profissional}`;
                associacoesAtuais.set(chave, (associacoesAtuais.get(chave) ?? 0) + 1);
            }

            const idsProcedimentos = [...new Set(
                procedimentosRecebidos.map(item => item.id_procedimento)
            )];
            const placeholders = idsProcedimentos.map(() => '?').join(', ');
            const [procedimentosEncontrados] = await conexaoDB.execute(
                `SELECT id_procedimento, nome
                 FROM procedimento
                 WHERE id_salao = ?
                 AND id_procedimento IN (${placeholders})`,
                [idSalao, ...idsProcedimentos]
            );

            if (procedimentosEncontrados.length !== idsProcedimentos.length) {
                rejeitar(400, 'Procedimento inválido ou não encontrado.');
            }

            const nomesProcedimentos = new Map(
                procedimentosEncontrados.map(item => [Number(item.id_procedimento), item.nome])
            );

            idsProfissionais = [...new Set(
                procedimentosRecebidos.map(item => item.id_profissional)
            )].sort((a, b) => a - b);

            const profissionais = await bloquearProfissionais(
                conexaoDB,
                idSalao,
                idsProfissionais
            );

            if (profissionais.length !== idsProfissionais.length) {
                rejeitar(400, 'Um ou mais profissionais são inválidos ou não existem.');
            }

            const profissionaisPorId = new Map(
                profissionais.map(item => [Number(item.id_profissional), item])
            );

            for (const procedimento of procedimentosRecebidos) {
                const chave = `${procedimento.id_procedimento}:${procedimento.id_profissional}`;
                const quantidadeExistente = associacoesAtuais.get(chave) ?? 0;

                if (quantidadeExistente > 0) {
                    associacoesAtuais.set(chave, quantidadeExistente - 1);
                    continue;
                }

                const profissional = profissionaisPorId.get(procedimento.id_profissional);

                if (Number(profissional.ativo) !== 1) {
                    rejeitar(400, 'Profissional inválido ou não encontrado.');
                }
            }

            procedimentosValidados = preservarSnapshotsServicos(
                procedimentosRecebidos,
                servicosAtuais,
                nomesProcedimentos,
                profissionaisPorId
            );
        }

        if (possuiDevolucaoPendente) {
            idsProfissionais = [...new Set(
                procedimentosValidados.map(item => item.id_profissional)
            )].sort((a, b) => a - b);

            const profissionaisBloqueados = await bloquearProfissionais(
                conexaoDB,
                idSalao,
                idsProfissionais
            );

            if (profissionaisBloqueados.length !== idsProfissionais.length) {
                throw new Error('Um profissional vinculado ao agendamento não foi encontrado.');
            }
        }

        // A edição e o cadastro adquirem os bloqueios de profissionais na mesma
        // ordem e consultam conflitos depois deles.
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
                [idSalao, data, idAgendamento, horario_fim, horario_inicio, idProfissional]
            );

            if (conflitos.length > 0) {
                rejeitar(400, 'O profissional já possui um agendamento nesse horário.');
            }
        }

        if (possuiDevolucaoPendente) {
            await conexaoDB.execute(
                `UPDATE agendamento
                 SET data = ?, horario_inicio = ?, horario_fim = ?, observacao = ?
                 WHERE id_agendamento = ? AND id_salao = ?`,
                [data, horario_inicio, horario_fim, observacao ?? null, idAgendamento, idSalao]
            );

            await conexaoDB.commit();
            transacaoIniciada = false;

            return res.status(200).json({
                mensagem: 'Agendamento atualizado com sucesso.',
                id_agendamento: idAgendamento,
                valor_total: Number(agendamento.valor_total),
                percentual_sinal: Number(agendamento.percentual_sinal),
                valor_sinal: Number(agendamento.valor_sinal),
                valor_devolucao: centavosParaDecimal(valorDevolucaoPendenteCentavos)
            });
        }

        const valorDevolucaoCentavos = Math.max(
            0,
            valorLiquidoRecebidoCentavos - novoValorTotalCentavos
        );

        await conexaoDB.execute(
            `UPDATE agendamento
             SET id_cliente = ?, data = ?, horario_inicio = ?, horario_fim = ?,
                 valor_total = ?, percentual_sinal = ?, valor_sinal = ?, observacao = ?
             WHERE id_agendamento = ? AND id_salao = ?`,
            [
                id_cliente,
                data,
                horario_inicio,
                horario_fim,
                centavosParaDecimal(novoValorTotalCentavos),
                novoPercentualSinalPontosBase / 100,
                centavosParaDecimal(novoValorSinalCentavos),
                observacao ?? null,
                idAgendamento,
                idSalao
            ]
        );

        await conexaoDB.execute(
            `DELETE FROM agendamento_servico
             WHERE id_agendamento = ? AND id_salao = ?`,
            [idAgendamento, idSalao]
        );

        for (const procedimento of procedimentosValidados) {
            await conexaoDB.execute(
                `INSERT INTO agendamento_servico (
                    id_salao, id_agendamento, id_procedimento, id_profissional,
                    nome_procedimento, valor, percentual_remuneracao
                ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [
                    idSalao,
                    idAgendamento,
                    procedimento.id_procedimento,
                    procedimento.id_profissional,
                    procedimento.nome_procedimento,
                    procedimento.valor,
                    procedimento.percentual_remuneracao
                ]
            );
        }

        if (valorDevolucaoCentavos > 0) {
            await conexaoDB.execute(
                `INSERT INTO devolucao (id_conta, valor, status)
                 VALUES (?, ?, 'pendente')`,
                [conta.id_conta, centavosParaDecimal(valorDevolucaoCentavos)]
            );

            await conexaoDB.execute(
                `UPDATE conta SET status = 'devolucao_pendente'
                 WHERE id_conta = ?`,
                [conta.id_conta]
            );
        } else {
            const novoStatusConta = montarStatusConta(
                totalRecebidoCentavos,
                totalDevolvidoCentavos,
                novoValorTotalCentavos
            );

            await conexaoDB.execute(
                `UPDATE conta SET status = ? WHERE id_conta = ?`,
                [novoStatusConta, conta.id_conta]
            );
        }

        await conexaoDB.commit();
        transacaoIniciada = false;

        return res.status(200).json({
            mensagem: 'Agendamento atualizado com sucesso.',
            id_agendamento: idAgendamento,
            valor_total: centavosParaDecimal(novoValorTotalCentavos),
            percentual_sinal: novoPercentualSinalPontosBase / 100,
            valor_sinal: centavosParaDecimal(novoValorSinalCentavos),
            valor_devolucao: centavosParaDecimal(valorDevolucaoCentavos)
        });
    } catch (erro) {
        await desfazerTransacao(conexaoDB, transacaoIniciada);

        if (erro instanceof ErroRequisicao) {
            return res.status(erro.status).json({ mensagem: erro.message });
        }

        console.error('Erro ao editar agendamento:', erro);
        return res.status(500).json({ mensagem: 'Erro interno ao editar agendamento.' });
    } finally {
        if (conexaoDB) conexaoDB.release();
    }
});

// Excluir agendamento ainda não iniciado e sem qualquer movimentação financeira.
router.delete('/agendamentos/:id', autenticar, async (req, res) => {
    let conexaoDB;
    let transacaoIniciada = false;

    try {
        const idAgendamento = validarIdParametro(req.params.id);
        const idSalao = req.usuario.id_salao;

        conexaoDB = await conexao.getConnection();
        await conexaoDB.beginTransaction();
        transacaoIniciada = true;

        const [agendamentos] = await conexaoDB.execute(
            `SELECT status FROM agendamento
             WHERE id_agendamento = ? AND id_salao = ?
             FOR UPDATE`,
            [idAgendamento, idSalao]
        );

        if (agendamentos.length === 0) rejeitar(404, 'Agendamento não encontrado.');

        if (agendamentos[0].status !== 'nao_iniciado') {
            rejeitar(400, 'Somente agendamentos não iniciados podem ser excluídos.');
        }

        const [contas] = await conexaoDB.execute(
            `SELECT id_conta FROM conta
             WHERE id_agendamento = ?
             FOR UPDATE`,
            [idAgendamento]
        );

        if (contas.length === 0) {
            rejeitar(400, 'Não foi possível localizar a conta do agendamento.');
        }

        const idConta = contas[0].id_conta;

        const [recebimentos] = await conexaoDB.execute(
            `SELECT id_recebimento FROM recebimento
             WHERE id_conta = ? ORDER BY id_recebimento
             FOR UPDATE`,
            [idConta]
        );

        if (recebimentos.length > 0) {
            rejeitar(400, 'Este agendamento possui recebimentos e não pode ser excluído. Registre o cancelamento.');
        }

        const [devolucoes] = await conexaoDB.execute(
            `SELECT id_devolucao FROM devolucao
             WHERE id_conta = ? ORDER BY id_devolucao
             FOR UPDATE`,
            [idConta]
        );

        if (devolucoes.length > 0) {
            rejeitar(400, 'Este agendamento possui devoluções registradas e não pode ser excluído.');
        }

        await conexaoDB.execute('DELETE FROM conta WHERE id_conta = ?', [idConta]);

        const [resultado] = await conexaoDB.execute(
            `DELETE FROM agendamento
             WHERE id_agendamento = ? AND id_salao = ?`,
            [idAgendamento, idSalao]
        );

        if (resultado.affectedRows !== 1) {
            throw new Error('Não foi possível excluir o agendamento.');
        }

        await conexaoDB.commit();
        transacaoIniciada = false;

        return res.status(200).json({ mensagem: 'Agendamento excluído com sucesso.' });
    } catch (erro) {
        await desfazerTransacao(conexaoDB, transacaoIniciada);

        if (erro instanceof ErroRequisicao) {
            return res.status(erro.status).json({ mensagem: erro.message });
        }

        console.error('Erro ao excluir agendamento:', erro);
        return res.status(500).json({ mensagem: 'Erro interno ao excluir agendamento.' });
    } finally {
        if (conexaoDB) conexaoDB.release();
    }
});

// Iniciar agendamento. O recebimento do sinal não é pré-requisito.
router.post('/agendamentos/:id/iniciar', autenticar, async (req, res) => {
    let conexaoDB;
    let transacaoIniciada = false;

    try {
        const idAgendamento = validarIdParametro(req.params.id);
        const idSalao = req.usuario.id_salao;

        conexaoDB = await conexao.getConnection();
        await conexaoDB.beginTransaction();
        transacaoIniciada = true;

        const [agendamentos] = await conexaoDB.execute(
            `SELECT status FROM agendamento
             WHERE id_agendamento = ? AND id_salao = ?
             FOR UPDATE`,
            [idAgendamento, idSalao]
        );

        if (agendamentos.length === 0) rejeitar(404, 'Agendamento não encontrado.');

        if (agendamentos[0].status !== 'nao_iniciado') {
            rejeitar(400, 'Somente agendamentos não iniciados podem ser iniciados.');
        }

        await conexaoDB.execute(
            `UPDATE agendamento SET status = 'em_andamento'
             WHERE id_agendamento = ? AND id_salao = ? AND status = 'nao_iniciado'`,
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
        await desfazerTransacao(conexaoDB, transacaoIniciada);

        if (erro instanceof ErroRequisicao) {
            return res.status(erro.status).json({ mensagem: erro.message });
        }

        console.error('Erro ao iniciar agendamento:', erro);
        return res.status(500).json({ mensagem: 'Erro interno ao iniciar agendamento.' });
    } finally {
        if (conexaoDB) conexaoDB.release();
    }
});

// Concluir agendamento.
router.post('/agendamentos/:id/concluir', autenticar, async (req, res) => {
    let conexaoDB;
    let transacaoIniciada = false;

    try {
        const idAgendamento = validarIdParametro(req.params.id);
        const idSalao = req.usuario.id_salao;

        conexaoDB = await conexao.getConnection();
        await conexaoDB.beginTransaction();
        transacaoIniciada = true;

        const [agendamentos] = await conexaoDB.execute(
            `SELECT status FROM agendamento
             WHERE id_agendamento = ? AND id_salao = ?
             FOR UPDATE`,
            [idAgendamento, idSalao]
        );

        if (agendamentos.length === 0) rejeitar(404, 'Agendamento não encontrado.');

        if (agendamentos[0].status !== 'em_andamento') {
            rejeitar(400, 'Somente agendamentos em andamento podem ser concluídos.');
        }

        await conexaoDB.execute(
            `UPDATE agendamento
            SET status = 'concluido',
                data_conclusao = CURRENT_TIMESTAMP
            WHERE id_agendamento = ? AND id_salao = ? AND status = 'em_andamento'`,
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
        await desfazerTransacao(conexaoDB, transacaoIniciada);

        if (erro instanceof ErroRequisicao) {
            return res.status(erro.status).json({ mensagem: erro.message });
        }

        console.error('Erro ao concluir agendamento:', erro);
        return res.status(500).json({ mensagem: 'Erro interno ao concluir agendamento.' });
    } finally {
        if (conexaoDB) conexaoDB.release();
    }
});

// Registrar um recebimento. Sinal e pagamento são movimentos distintos, mas ambos compõem o total recebido da conta.
router.post('/agendamentos/:id/recebimentos', autenticar, async (req, res) => {
    let conexaoDB;
    let transacaoIniciada = false;

    try {
        const idAgendamento = validarIdParametro(req.params.id);
        const idSalao = req.usuario.id_salao;
        const { valor, tipo, forma_pagamento } = req.body ?? {};
        const valorCentavos = valorParaCentavos(valor, false);

        if (valorCentavos === null) {
            rejeitar(400, 'Valor do recebimento inválido. Informe um valor positivo com no máximo duas casas decimais.');
        }

        if (!['sinal', 'pagamento'].includes(tipo)) {
            rejeitar(400, 'Tipo de recebimento inválido.');
        }

        if (!FORMAS_PAGAMENTO.has(forma_pagamento)) {
            rejeitar(400, 'Forma de pagamento inválida.');
        }

        conexaoDB = await conexao.getConnection();
        await configurarReadCommitted(conexaoDB);
        await conexaoDB.beginTransaction();
        transacaoIniciada = true;

        // A ordem de bloqueio é sempre agendamento -> conta -> recebimentos/devoluções.
        const [agendamentos] = await conexaoDB.execute(
            `SELECT id_agendamento, status, valor_total, percentual_sinal, valor_sinal
             FROM agendamento
             WHERE id_agendamento = ? AND id_salao = ?
             FOR UPDATE`,
            [idAgendamento, idSalao]
        );

        if (agendamentos.length === 0) rejeitar(404, 'Agendamento não encontrado.');

        const agendamento = agendamentos[0];

        if (agendamento.status === 'cancelado') {
            rejeitar(400, 'Não é possível registrar recebimentos em um agendamento cancelado.');
        }

        const [contas] = await conexaoDB.execute(
            `SELECT id_conta, status FROM conta
             WHERE id_agendamento = ?
             FOR UPDATE`,
            [idAgendamento]
        );

        if (contas.length === 0) {
            throw new Error('Conta do agendamento não encontrada.');
        }

        const conta = contas[0];

        const [recebimentos] = await conexaoDB.execute(
            `SELECT id_recebimento, valor, tipo
             FROM recebimento
             WHERE id_conta = ?
             ORDER BY id_recebimento
             FOR UPDATE`,
            [conta.id_conta]
        );

        const [devolucoes] = await conexaoDB.execute(
            `SELECT id_devolucao, valor, status
             FROM devolucao
             WHERE id_conta = ?
             ORDER BY id_devolucao
             FOR UPDATE`,
            [conta.id_conta]
        );

        if (devolucoes.some(item => item.status === 'pendente')) {
            rejeitar(400, 'Não é possível registrar novos recebimentos enquanto houver uma devolução pendente.');
        }

        if (tipo === 'sinal') {
            if (agendamento.status === 'concluido') {
                rejeitar(400, 'Não é possível registrar sinal após a conclusão do agendamento.');
            }

            const valorSinalCentavos = decimalBancoParaCentavos(agendamento.valor_sinal);

            if (valorSinalCentavos <= 0) {
                rejeitar(400, 'Este agendamento não possui sinal configurado.');
            }

            const sinalRecebidoCentavos = recebimentos
                .filter(item => item.tipo === 'sinal')
                .reduce((total, item) => total + decimalBancoParaCentavos(item.valor), 0);

            if (sinalRecebidoCentavos + valorCentavos > valorSinalCentavos) {
                rejeitar(400, 'O recebimento ultrapassa o valor de sinal configurado.');
            }
        }

        const totalRecebidoCentavos = recebimentos.reduce(
            (total, item) => total + decimalBancoParaCentavos(item.valor),
            0
        );
        const totalDevolvidoCentavos = devolucoes
            .filter(item => item.status === 'realizada')
            .reduce((total, item) => total + decimalBancoParaCentavos(item.valor), 0);
        const valorTotalCentavos = decimalBancoParaCentavos(agendamento.valor_total);
        const novoLiquidoRecebidoCentavos =
            totalRecebidoCentavos + valorCentavos - totalDevolvidoCentavos;

        if (novoLiquidoRecebidoCentavos > valorTotalCentavos) {
            rejeitar(400, 'O recebimento ultrapassa o valor total ainda devido pelo agendamento.');
        }

        if (novoLiquidoRecebidoCentavos < 0) {
            throw new Error('O total devolvido ultrapassa o total recebido.');
        }

        const [resultadoRecebimento] = await conexaoDB.execute(
            `INSERT INTO recebimento (id_conta, valor, tipo, data_recebimento, forma_pagamento)
             VALUES (?, ?, ?, NOW(), ?)`,
            [conta.id_conta, centavosParaDecimal(valorCentavos), tipo, forma_pagamento]
        );

        const novoStatusConta = montarStatusConta(
            totalRecebidoCentavos + valorCentavos,
            totalDevolvidoCentavos,
            valorTotalCentavos
        );

        await conexaoDB.execute(
            `UPDATE conta SET status = ? WHERE id_conta = ?`,
            [novoStatusConta, conta.id_conta]
        );

        await conexaoDB.commit();
        transacaoIniciada = false;

        return res.status(201).json({
            mensagem: 'Recebimento registrado com sucesso.',
            id_recebimento: resultadoRecebimento.insertId,
            id_agendamento: idAgendamento,
            valor: centavosParaDecimal(valorCentavos),
            tipo,
            forma_pagamento,
            status_conta: novoStatusConta
        });
    } catch (erro) {
        await desfazerTransacao(conexaoDB, transacaoIniciada);

        if (erro instanceof ErroRequisicao) {
            return res.status(erro.status).json({ mensagem: erro.message });
        }

        console.error('Erro ao registrar recebimento:', erro);
        return res.status(500).json({ mensagem: 'Erro interno ao registrar o recebimento.' });
    } finally {
        if (conexaoDB) conexaoDB.release();
    }
});

// Cancelar agendamento que ainda não começou, mas já possui recebimento.
router.post('/agendamentos/:id/cancelar', autenticar, async (req, res) => {
    let conexaoDB;
    let transacaoIniciada = false;

    try {
        const idAgendamento = validarIdParametro(req.params.id);
        const idSalao = req.usuario.id_salao;

        conexaoDB = await conexao.getConnection();
        await conexaoDB.beginTransaction();
        transacaoIniciada = true;

        const [agendamentos] = await conexaoDB.execute(
            `SELECT status FROM agendamento
             WHERE id_agendamento = ? AND id_salao = ?
             FOR UPDATE`,
            [idAgendamento, idSalao]
        );

        if (agendamentos.length === 0) rejeitar(404, 'Agendamento não encontrado.');

        if (agendamentos[0].status !== 'nao_iniciado') {
            rejeitar(400, 'Somente agendamentos não iniciados podem ser cancelados.');
        }

        const [contas] = await conexaoDB.execute(
            `SELECT id_conta FROM conta
             WHERE id_agendamento = ?
             FOR UPDATE`,
            [idAgendamento]
        );

        if (contas.length === 0) {
            throw new Error('Conta do agendamento não encontrada.');
        }

        const idConta = contas[0].id_conta;

        const [recebimentos] = await conexaoDB.execute(
            `SELECT id_recebimento
             FROM recebimento
             WHERE id_conta = ?
             ORDER BY id_recebimento
             FOR UPDATE`,
            [idConta]
        );

        if (recebimentos.length === 0) {
            rejeitar(400, 'Este agendamento não possui recebimentos. Exclua-o em vez de cancelá-lo.');
        }

        const [devolucoesPendentes] = await conexaoDB.execute(
            `SELECT id_devolucao
             FROM devolucao
             WHERE id_conta = ?
             AND status = 'pendente'
             ORDER BY id_devolucao
             FOR UPDATE`,
            [idConta]
        );

        await conexaoDB.execute(
            `UPDATE agendamento SET status = 'cancelado'
             WHERE id_agendamento = ? AND id_salao = ?`,
            [idAgendamento, idSalao]
        );

        const novoStatusConta = devolucoesPendentes.length > 0
            ? 'devolucao_pendente'
            : 'encerrado';

        await conexaoDB.execute(
            `UPDATE conta SET status = ? WHERE id_conta = ?`,
            [novoStatusConta, idConta]
        );

        await conexaoDB.commit();
        transacaoIniciada = false;

        return res.status(200).json({
            mensagem: 'Agendamento cancelado com sucesso.',
            id_agendamento: idAgendamento,
            status: 'cancelado',
            status_conta: novoStatusConta
        });
    } catch (erro) {
        await desfazerTransacao(conexaoDB, transacaoIniciada);

        if (erro instanceof ErroRequisicao) {
            return res.status(erro.status).json({ mensagem: erro.message });
        }

        console.error('Erro ao cancelar agendamento:', erro);
        return res.status(500).json({ mensagem: 'Erro interno ao cancelar o agendamento.' });
    } finally {
        if (conexaoDB) conexaoDB.release();
    }
});

// Registrar devolução como realizada. Armazena apenas valor e data/hora,
// conforme a regra definida para a primeira versão.
router.patch('/devolucoes/:id/realizar', autenticar, async (req, res) => {
    let conexaoDB;
    let transacaoIniciada = false;

    try {
        const idDevolucao = validarIdParametro(req.params.id, 'Devolução');
        const idSalao = req.usuario.id_salao;

        conexaoDB = await conexao.getConnection();
        await configurarReadCommitted(conexaoDB);
        await conexaoDB.beginTransaction();
        transacaoIniciada = true;

        // Consulta inicial identifica os pais. Os bloqueios efetivos são
        // adquiridos na ordem agendamento -> conta -> devoluções.
        const [registros] = await conexaoDB.execute(
            `SELECT d.id_conta, c.id_agendamento
             FROM devolucao d
             INNER JOIN conta c ON c.id_conta = d.id_conta
             INNER JOIN agendamento a ON a.id_agendamento = c.id_agendamento
             WHERE d.id_devolucao = ? AND a.id_salao = ?`,
            [idDevolucao, idSalao]
        );

        if (registros.length === 0) rejeitar(404, 'Devolução não encontrada.');

        const { id_conta: idConta, id_agendamento: idAgendamento } = registros[0];

        const [agendamentos] = await conexaoDB.execute(
            `SELECT status, valor_total
             FROM agendamento
             WHERE id_agendamento = ? AND id_salao = ?
             FOR UPDATE`,
            [idAgendamento, idSalao]
        );

        if (agendamentos.length === 0) {
            throw new Error('Agendamento da devolução não encontrado.');
        }

        const agendamento = agendamentos[0];

        const [contas] = await conexaoDB.execute(
            `SELECT id_conta
             FROM conta
             WHERE id_conta = ? AND id_agendamento = ?
             FOR UPDATE`,
            [idConta, idAgendamento]
        );

        if (contas.length === 0) {
            throw new Error('Conta da devolução não encontrada.');
        }

        const [devolucoes] = await conexaoDB.execute(
            `SELECT id_devolucao, valor, status
             FROM devolucao
             WHERE id_conta = ?
             ORDER BY id_devolucao
             FOR UPDATE`,
            [idConta]
        );

        const devolucaoAtual = devolucoes.find(
            item => Number(item.id_devolucao) === idDevolucao
        );

        if (!devolucaoAtual) rejeitar(404, 'Devolução não encontrada.');
        if (devolucaoAtual.status === 'realizada') {
            rejeitar(400, 'Esta devolução já foi realizada.');
        }

        await conexaoDB.execute(
            `UPDATE devolucao
             SET status = 'realizada', data_devolucao = NOW()
             WHERE id_devolucao = ? AND id_conta = ? AND status = 'pendente'`,
            [idDevolucao, idConta]
        );

        const existemOutrasPendentes = devolucoes.some(
            item => Number(item.id_devolucao) !== idDevolucao && item.status === 'pendente'
        );

        let novoStatusConta;

        if (existemOutrasPendentes) {
            novoStatusConta = 'devolucao_pendente';
        } else if (agendamento.status === 'cancelado') {
            novoStatusConta = 'encerrado';
        } else {
            const [financeiro] = await conexaoDB.execute(
                `SELECT
                    COALESCE((SELECT SUM(valor) FROM recebimento WHERE id_conta = ?), 0) AS total_recebido,
                    COALESCE((SELECT SUM(valor) FROM devolucao WHERE id_conta = ? AND status = 'realizada'), 0) AS total_devolvido`,
                [idConta, idConta]
            );

            novoStatusConta = montarStatusConta(
                decimalBancoParaCentavos(financeiro[0].total_recebido),
                decimalBancoParaCentavos(financeiro[0].total_devolvido),
                decimalBancoParaCentavos(agendamento.valor_total)
            );
        }

        await conexaoDB.execute(
            `UPDATE conta SET status = ? WHERE id_conta = ?`,
            [novoStatusConta, idConta]
        );

        await conexaoDB.commit();
        transacaoIniciada = false;

        return res.status(200).json({
            mensagem: 'Devolução registrada como realizada.',
            id_devolucao: idDevolucao,
            status: 'realizada',
            status_conta: novoStatusConta
        });
    } catch (erro) {
        await desfazerTransacao(conexaoDB, transacaoIniciada);

        if (erro instanceof ErroRequisicao) {
            return res.status(erro.status).json({ mensagem: erro.message });
        }

        console.error('Erro ao realizar devolução:', erro);
        return res.status(500).json({ mensagem: 'Erro interno ao registrar a devolução.' });
    } finally {
        if (conexaoDB) conexaoDB.release();
    }
});

export default router;