import { Router } from 'express';
import autenticar from '../middleware/autenticar.js'; // importa a função que valida os tokens de acesso
import conexao from '../config/db.js'; // conexão com o banco

const router = Router();

// cadastrar cliente
router.post('/clientes', autenticar, async (req, res) => {
    const { nome, telefone, observacao = '' } = req.body;

    // verificar se os campos foram preenchidos corretamente
    if (
        typeof nome !== 'string' ||
        typeof telefone !== 'string' ||
        typeof observacao !== 'string' ||
        !nome.trim() ||
        !telefone.trim()
    ) {
        return res.status(400).json({
            mensagem: 'Nome e telefone são obrigatórios.'
        });
    }

    if (!/^\(\d{2}\) \d{4,5}-\d{4}$/.test(telefone.trim())) {
        return res.status(400).json({
            mensagem: 'Telefone inválido. Informe um número completo.'
        });
    }

    try {
        const [resultado] = await conexao.execute(
            `INSERT INTO cliente (id_salao, nome, telefone, observacao)
            VALUES (?, ?, ?, ?)`,
            [
                req.usuario.id_salao,
                nome.trim(),
                telefone.trim(),
                observacao.trim()
            ]
        );

        const novoCliente = {
            id: resultado.insertId,
            nome: nome.trim(),
            telefone: telefone.trim(),
            observacao: observacao.trim()
        };

        return res.status(201).json({
            mensagem: 'Cliente cadastrado com sucesso!',
            cliente: novoCliente
        });
    } catch (erro){
        console.error('Erro ao cadastrar cliente:', erro);

        return res.status(500).json({
            mensagem: 'Erro ao cadastrar cliente.'
        });
    }
});

// buscar cliente
router.get('/clientes/:id', autenticar, async (req, res) => { // "autenticar" é a função que valida o token de acesso
    const id = Number(req.params.id); // por padrão o parâmetro é uma string

    const idValido = Number.isInteger(id);
    if (!idValido || id <= 0) {
        return res.status(400).json({
            mensagem: 'ID do cliente inválido.'
        });
    }

    try {
        const [busca] = await conexao.execute(
            `SELECT id_cliente AS id, nome, telefone, observacao
            FROM cliente
            WHERE id_cliente = ?
            AND id_salao = ?`,
            [id, req.usuario.id_salao]
        )

        if (busca.length === 0) {
            return res.status(404).json({
                mensagem: 'Cliente não encontrado.'
            });
        }

        return res.json(busca[0]);
    } catch (erro){
        console.error('Erro ao buscar cliente:', erro);

        return res.status(500).json({
            mensagem: 'Erro ao buscar cliente.'
        });
    }
});

// listar clientes do salão autenticado
router.get('/clientes', autenticar, async (req, res) => {
    try {
        const [clientes] = await conexao.execute(
            `SELECT
                id_cliente AS id,
                nome,
                telefone,
                observacao
            FROM cliente
            WHERE id_salao = ?
            ORDER BY nome`,
            [req.usuario.id_salao]
        );

        return res.json(clientes);

    } catch (erro) {
        console.error('Erro ao listar clientes:', erro);

        return res.status(500).json({
            mensagem: 'Erro ao listar clientes.'
        });
    }
});

// atualizar cliente
router.put('/clientes/:id', autenticar, async (req, res) => {
    const id = Number(req.params.id);

    const idValido = Number.isInteger(id);
    if (!idValido || id <= 0) {
        return res.status(400).json({
            mensagem: 'ID do cliente inválido.'
        });
    }

    const { nome, telefone, observacao = '' } = req.body;

    if (
        typeof nome !== 'string' ||
        typeof telefone !== 'string' ||
        typeof observacao !== 'string' ||
        !nome.trim() ||
        !telefone.trim()
    ) {
        return res.status(400).json({
            mensagem: 'Nome e telefone são obrigatórios.'
        });
    }

    if (!/^\(\d{2}\) \d{4,5}-\d{4}$/.test(telefone.trim())) {
        return res.status(400).json({
            mensagem: 'Telefone inválido. Informe um número completo.'
        });
    }

    try {

        // verifica se o cliente existe
        const [busca] = await conexao.execute(
            `SELECT id_cliente FROM cliente
            WHERE id_cliente = ? AND id_salao = ?`,
            [id, req.usuario.id_salao]
        );

        if (busca.length === 0) {
            return res.status(404).json({
                mensagem: 'Cliente não encontrado.'
            });
        }

        // atualiza o cliente
        await conexao.execute(
            `UPDATE cliente
            SET nome = ?, telefone = ?, observacao = ?
            WHERE id_cliente = ? AND id_salao = ?`,
            [
                nome.trim(),
                telefone.trim(),
                observacao.trim(),
                id,
                req.usuario.id_salao
            ]
        );

        return res.status(200).json({
                mensagem: 'Cliente atualizado com sucesso!'
            });

    } catch (erro) {
        console.error('Não foi possível atualizar cliente', erro);

        return res.status(500).json({
            mensagem: 'Não foi possível atualizar cliente'
        });
    }
});

// deletar um cliente
router.delete('/clientes/:id', autenticar, async (req, res) => {
    const id = Number(req.params.id);
    const idValido = Number.isInteger(id);
    if (!idValido || id <= 0) {
        return res.status(400).json({
            mensagem: 'ID do cliente inválido.'
        });
    }

    try {
        const [deletar] = await conexao.execute(
            `DELETE FROM cliente
            WHERE id_cliente = ? AND id_salao = ?;`,
            [id, req.usuario.id_salao]
        );

        // verifica se algum cliente foi excluído
        if (deletar.affectedRows === 0) {
            return res.status(404).json({
                mensagem: 'Cliente não encontrado.'
            });
        }

        return res.json({
            mensagem: 'Cliente excluído com sucesso!'
        });
    } catch (erro) {
        if (erro.code === 'ER_ROW_IS_REFERENCED_2'){
            return res.status(409).json({
                mensagem: 'Não é possível excluir esse cliente porque ele possui agendamentos vinculados.'
            })
        }

        console.error('Não foi possível excluir cliente', erro);

        return res.status(500).json({
            mensagem: 'Não foi possível excluir cliente'
        });
    }
});

export default router;