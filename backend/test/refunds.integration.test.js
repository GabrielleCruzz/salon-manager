import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, afterEach, before, test } from 'node:test';
import jwt from 'jsonwebtoken';
import app from '../app.js';
import conexao from '../config/db.js';

let servidor;
let baseUrl;
let saloesCriados = [];

async function garantirBancoDeTeste() {
    const [registros] = await conexao.query('SELECT DATABASE() AS nome');
    assert.equal(
        registros[0]?.nome,
        'salon_manager_test',
        'Operação bloqueada: conexão não está no banco salon_manager_test.'
    );
}

function tokenPara(idSalao) {
    return jwt.sign(
        { id_salao: idSalao },
        process.env.JWT_SECRET_KEY,
        { expiresIn: '5m' }
    );
}

async function criarCenario({
    devolucoes = [100],
    valorTotal = 100,
    valorRecebido = 100,
    statusAgendamento = 'concluido'
} = {}) {
    await garantirBancoDeTeste();

    const identificador = randomUUID();
    const [salao] = await conexao.execute(
        `INSERT INTO salao (nome, telefone, email, senha)
         VALUES (?, ?, ?, ?)`,
        ['Salão automatizado', '11999990000', `teste-${identificador}@example.invalid`, 'hash-inutilizado']
    );
    const idSalao = salao.insertId;
    saloesCriados.push(idSalao);

    const [cliente] = await conexao.execute(
        `INSERT INTO cliente (id_salao, nome, telefone)
         VALUES (?, ?, ?)`,
        [idSalao, 'Cliente automatizado', '11999990001']
    );

    const [agendamento] = await conexao.execute(
        `INSERT INTO agendamento
            (id_salao, id_cliente, data, data_conclusao, horario_inicio,
             horario_fim, valor_total, status)
         VALUES (?, ?, '2026-01-10', NOW(), '10:00:00', '11:00:00', ?, ?)`,
        [idSalao, cliente.insertId, valorTotal, statusAgendamento]
    );

    const [conta] = await conexao.execute(
        `INSERT INTO conta (id_agendamento, status)
         VALUES (?, 'devolucao_pendente')`,
        [agendamento.insertId]
    );

    if (valorRecebido > 0) {
        await conexao.execute(
            `INSERT INTO recebimento (id_conta, valor, tipo, forma_pagamento)
             VALUES (?, ?, 'pagamento', 'pix')`,
            [conta.insertId, valorRecebido]
        );
    }

    const idsDevolucao = [];
    for (const valor of devolucoes) {
        const [devolucao] = await conexao.execute(
            `INSERT INTO devolucao (id_conta, valor, status)
             VALUES (?, ?, 'pendente')`,
            [conta.insertId, valor]
        );
        idsDevolucao.push(devolucao.insertId);
    }

    return {
        idSalao,
        idAgendamento: agendamento.insertId,
        idConta: conta.insertId,
        idsDevolucao,
        token: tokenPara(idSalao)
    };
}

async function requisitar(path, { token, method = 'GET', body } = {}) {
    const headers = {};
    if (token) headers.authorization = `Bearer ${token}`;
    if (body !== undefined) headers['content-type'] = 'application/json';

    return fetch(`${baseUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body)
    });
}

async function realizar(idDevolucao, token, body) {
    return requisitar(`/devolucoes/${idDevolucao}/realizar`, {
        method: 'PATCH',
        token,
        body
    });
}

async function lerEstados(idConta, idsDevolucao) {
    const [contas] = await conexao.execute(
        'SELECT status FROM conta WHERE id_conta = ?',
        [idConta]
    );
    const [devolucoes] = await conexao.execute(
        `SELECT id_devolucao, status, data_devolucao
         FROM devolucao WHERE id_devolucao IN (${idsDevolucao.map(() => '?').join(', ')})
         ORDER BY id_devolucao`,
        idsDevolucao
    );
    return { conta: contas[0]?.status, devolucoes };
}

async function limparSalao(idSalao) {
    await garantirBancoDeTeste();
    await conexao.execute(
        `DELETE d FROM devolucao d
         INNER JOIN conta c ON c.id_conta = d.id_conta
         INNER JOIN agendamento a ON a.id_agendamento = c.id_agendamento
         WHERE a.id_salao = ?`,
        [idSalao]
    );
    await conexao.execute(
        `DELETE r FROM recebimento r
         INNER JOIN conta c ON c.id_conta = r.id_conta
         INNER JOIN agendamento a ON a.id_agendamento = c.id_agendamento
         WHERE a.id_salao = ?`,
        [idSalao]
    );
    await conexao.execute(
        `DELETE c FROM conta c
         INNER JOIN agendamento a ON a.id_agendamento = c.id_agendamento
         WHERE a.id_salao = ?`,
        [idSalao]
    );
    await conexao.execute('DELETE FROM agendamento WHERE id_salao = ?', [idSalao]);
    await conexao.execute('DELETE FROM cliente WHERE id_salao = ?', [idSalao]);
    await conexao.execute('DELETE FROM salao WHERE id_salao = ?', [idSalao]);
}

before(async () => {
    await garantirBancoDeTeste();
    servidor = app.listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => {
        servidor.once('listening', resolve);
        servidor.once('error', reject);
    });
    baseUrl = `http://127.0.0.1:${servidor.address().port}`;
});

afterEach(async () => {
    const ids = [...saloesCriados];
    const falhas = [];

    for (const idSalao of ids) {
        try {
            await limparSalao(idSalao);
        } catch (erro) {
            falhas.push({ idSalao, erro });
        }
    }

    saloesCriados = falhas.map(({ idSalao }) => idSalao);

    if (falhas.length > 0) {
        throw new AggregateError(
            falhas.map(({ erro }) => erro),
            `Falha ao limpar os salões de teste: ${falhas.map(({ idSalao }) => idSalao).join(', ')}`
        );
    }
});

after(async () => {
    if (servidor) {
        await new Promise((resolve, reject) => {
            servidor.close(erro => erro ? reject(erro) : resolve());
        });
    }
    await conexao.end();
});

test('devolve todo o valor recebido e deixa a conta pendente', async () => {
    const cenario = await criarCenario();
    const resposta = await realizar(cenario.idsDevolucao[0], cenario.token);

    assert.equal(resposta.status, 200);
    assert.equal((await resposta.json()).status_conta, 'pendente');

    const estados = await lerEstados(cenario.idConta, cenario.idsDevolucao);
    assert.equal(estados.conta, 'pendente');
    assert.equal(estados.devolucoes[0].status, 'realizada');
    assert.ok(estados.devolucoes[0].data_devolucao);
});

test('rejeita realização duplicada sem alterar os estados', async () => {
    const cenario = await criarCenario();
    assert.equal((await realizar(cenario.idsDevolucao[0], cenario.token)).status, 200);
    const estadosAposPrimeiraRealizacao = await lerEstados(cenario.idConta, cenario.idsDevolucao);

    const respostaDuplicada = await realizar(cenario.idsDevolucao[0], cenario.token);
    assert.equal(respostaDuplicada.status, 400);
    const estadosAposTentativaDuplicada = await lerEstados(cenario.idConta, cenario.idsDevolucao);
    assert.equal(estadosAposTentativaDuplicada.devolucoes[0].status, 'realizada');
    assert.equal(estadosAposTentativaDuplicada.conta, estadosAposPrimeiraRealizacao.conta);
});

test('retorna 404 para devolução inexistente', async () => {
    const cenario = await criarCenario();
    const resposta = await realizar(2147483647, cenario.token);
    assert.equal(resposta.status, 404);
});

test('lista devoluções realizadas e pendentes com o total pendente correto', async () => {
    const cenario = await criarCenario({ devolucoes: [35, 65] });
    const primeira = await realizar(cenario.idsDevolucao[0], cenario.token);
    assert.equal(primeira.status, 200);

    const resposta = await requisitar('/financeiro/devolucoes', { token: cenario.token });
    assert.equal(resposta.status, 200);

    const dados = await resposta.json();
    assert.deepEqual(
        dados.devolucoes.map(item => item.id_devolucao).sort((a, b) => a - b),
        [...cenario.idsDevolucao].sort((a, b) => a - b)
    );

    const devolucoesPorId = new Map(
        dados.devolucoes.map(item => [item.id_devolucao, item])
    );
    assert.equal(devolucoesPorId.get(cenario.idsDevolucao[0]).status, 'realizada');
    assert.equal(devolucoesPorId.get(cenario.idsDevolucao[1]).status, 'pendente');
    assert.equal(dados.total_pendente, '65.00');
});

test('não permite listar nem realizar devolução de outro salão, mesmo com id_salao enviado', async () => {
    const salaoAutenticado = await criarCenario({ devolucoes: [10] });
    const outroSalao = await criarCenario({ devolucoes: [20] });

    const lista = await requisitar(
        `/financeiro/devolucoes?id_salao=${outroSalao.idSalao}`,
        { token: salaoAutenticado.token }
    );
    assert.equal(lista.status, 200);
    const dados = await lista.json();
    assert.deepEqual(dados.devolucoes.map(item => item.id_devolucao), salaoAutenticado.idsDevolucao);

    const tentativa = await realizar(
        outroSalao.idsDevolucao[0],
        salaoAutenticado.token,
        { id_salao: outroSalao.idSalao }
    );
    assert.equal(tentativa.status, 404);
    assert.equal((await lerEstados(outroSalao.idConta, outroSalao.idsDevolucao)).devolucoes[0].status, 'pendente');
});

test('rejeita requisição sem token e com JWT inválido', async () => {
    const semToken = await requisitar('/financeiro/devolucoes');
    const tokenInvalido = await requisitar('/financeiro/devolucoes', {
        token: 'token-invalido'
    });
    assert.equal(semToken.status, 401);
    assert.equal(tokenInvalido.status, 401);
});

test('mantém devolução pendente até realizar a última e então recalcula a conta', async () => {
    const cenario = await criarCenario({ devolucoes: [25, 25] });

    const primeira = await realizar(cenario.idsDevolucao[0], cenario.token);
    assert.equal(primeira.status, 200);
    assert.equal((await primeira.json()).status_conta, 'devolucao_pendente');
    assert.equal((await lerEstados(cenario.idConta, cenario.idsDevolucao)).conta, 'devolucao_pendente');

    const ultima = await realizar(cenario.idsDevolucao[1], cenario.token);
    assert.equal(ultima.status, 200);
    assert.equal((await ultima.json()).status_conta, 'parcial');

    const estados = await lerEstados(cenario.idConta, cenario.idsDevolucao);
    assert.equal(estados.conta, 'parcial');
    assert.deepEqual(estados.devolucoes.map(item => item.status), ['realizada', 'realizada']);
});

test('faz rollback se a atualização da conta falhar após marcar a devolução', async t => {
    const cenario = await criarCenario();
    const nomeTrigger = `falha_teste_${randomUUID().replaceAll('-', '')}`;
    await garantirBancoDeTeste();

    try {
        await conexao.query(
            `CREATE TRIGGER \`${nomeTrigger}\`
             BEFORE UPDATE ON conta FOR EACH ROW
             BEGIN
                 IF NEW.id_conta = ${Number(cenario.idConta)} THEN
                     SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Falha intermediária injetada pelo teste';
                 END IF;
             END`
        );
    } catch (erro) {
        if (erro.code === 'ER_SPECIFIC_ACCESS_DENIED_ERROR' || erro.code === 'ER_TRG_NOT_DEFINABLE') {
            t.skip('O usuário do banco de testes precisa de permissão CREATE TRIGGER para validar rollback.');
            return;
        }
        throw erro;
    }

    try {
        const resposta = await realizar(cenario.idsDevolucao[0], cenario.token);
        assert.equal(resposta.status, 500);

        const estados = await lerEstados(cenario.idConta, cenario.idsDevolucao);
        assert.equal(estados.conta, 'devolucao_pendente');
        assert.equal(estados.devolucoes[0].status, 'pendente');
        assert.equal(estados.devolucoes[0].data_devolucao, null);
    } finally {
        await garantirBancoDeTeste();
        await conexao.query(`DROP TRIGGER \`${nomeTrigger}\``);
    }
});
