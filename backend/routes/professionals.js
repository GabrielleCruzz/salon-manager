import { Router } from 'express';
import autenticar from '../middleware/autenticar.js'; // protege as rotas, exigindo um token válido.
import conexao from '../config/db.js';

const router = Router();

// cadastrar profissional
router.post('/profissionais', autenticar, async (req, res) => {
    const { nome, telefone, observacao = '', percentual_remuneracao = 100 } = req.body;

    // verificar se os campos foram preenchidos corretamente
    if (
        typeof nome !== 'string' ||
        typeof telefone !== 'string' ||
        typeof observacao !== 'string' ||
        !nome.trim() ||
        !telefone.trim() ||
        typeof percentual_remuneracao !== 'number' ||
        !Number.isFinite(percentual_remuneracao) ||
        percentual_remuneracao <= 0 ||
        percentual_remuneracao > 100
    ) {
        return res.status(400).json({
            mensagem: 'Preencha os campos corretamente. A remuneração deve estar entre 0 e 100%.'
        });
    }

    if (!/^\(\d{2}\) \d{4,5}-\d{4}$/.test(telefone.trim())) {
        return res.status(400).json({
            mensagem: 'Telefone inválido. Informe um número completo.'
        });
    }

    try {
        const [resultado] = await conexao.execute(
            `INSERT INTO profissional
            (id_salao, nome, telefone, observacao, percentual_remuneracao)
            VALUES (?, ?, ?, ?, ?)`,
            [
                req.usuario.id_salao,
                nome.trim(),
                telefone.trim(),
                observacao.trim(),
                percentual_remuneracao
            ]
        );

        const novaProfissional = {
            id: resultado.insertId,
            nome: nome.trim(),
            telefone: telefone.trim(),
            observacao: observacao.trim(),
            percentual_remuneracao
        };

        return res.status(201).json({
            mensagem: 'Profissional cadastrada com sucesso!',
            profissional: novaProfissional
        });
    } catch (erro) {
        console.error('Erro ao cadastrar profissional:', erro);

        return res.status(500).json({
            mensagem: 'Erro ao cadastrar profissional.'
        });
    }
});

// listar profissionais
router.get('/profissionais', autenticar, async (req, res) => {
    try {
        const [profissional] = await conexao.execute(
            `SELECT
                id_profissional AS id,
                nome,
                telefone,
                observacao,
                percentual_remuneracao
            FROM profissional
            WHERE id_salao = ?
            AND ativo = 1
            ORDER BY nome `,
            [req.usuario.id_salao]
        );

        return res.json(profissional);

    } catch (erro) {
        console.error('Erro ao listar profissionais:', erro);

        return res.status(500).json({
            mensagem: 'Erro ao listar profissionais.'
        });
    }
});

// busacar profissional
router.get('/profissionais/:id', autenticar, async (req, res) => {
    const id = Number(req.params.id); // por padrão o parâmetro é uma string

    const idValido = Number.isInteger(id);
    if (!idValido || id <= 0) {
        return res.status(400).json({
            mensagem: 'ID do profissional inválido.'
        });
    }

    try {
        const [busca] = await conexao.execute(
            `SELECT id_profissional AS id, nome, telefone, observacao, percentual_remuneracao
            FROM profissional
            WHERE id_profissional = ?
            AND id_salao = ?`,
            [id, req.usuario.id_salao]
        );

        if(busca.length === 0){
            return res.status(404).json({
                mensagem: 'Profissional não encontrado.'
            });
        }

        return res.json(busca[0]);

    } catch (erro){
        console.error('Erro ao buscar profissional:', erro);

        return res.status(500).json({
            mensagem: 'Erro ao buscar profissional.'
        });
    }
});

// atualizar profissional
router.put('/profissionais/:id', autenticar, async (req, res) => {
    const id = Number(req.params.id);

    const idValido = Number.isInteger(id);
    if (!idValido || id <= 0) {
        return res.status(400).json({
            mensagem: 'ID do profissional inválido.'
        });
    }

    const { nome, telefone, observacao = '', percentual_remuneracao } = req.body;

    if (
        typeof nome !== 'string' ||
        typeof telefone !== 'string' ||
        typeof observacao !== 'string' ||
        typeof percentual_remuneracao !== 'number' ||
        !Number.isFinite(percentual_remuneracao) ||
        percentual_remuneracao <= 0 ||
        percentual_remuneracao > 100 ||
        !nome.trim() ||
        !telefone.trim() 
    ) {
        return res.status(400).json({
            mensagem: 'Nome, telefone e percentual de remuneração são obrigatórios.'
        });
    }

    if (!/^\(\d{2}\) \d{4,5}-\d{4}$/.test(telefone.trim())) {
        return res.status(400).json({
            mensagem: 'Telefone inválido. Informe um número completo.'
        });
    }

    try {

        // verifica se o profissional existe
        const [busca] = await conexao.execute(
            `SELECT id_profissional FROM profissional
            WHERE id_profissional = ? AND id_salao = ? AND ativo = 1` ,
            [id, req.usuario.id_salao]
        );

        if (busca.length === 0) {
            return res.status(404).json({
                mensagem: 'Profissional não encontrado.'
            });
        }

        // atualiza o profissional
        await conexao.execute(
            `UPDATE profissional
            SET nome = ?, telefone = ?, observacao = ?, percentual_remuneracao = ?
            WHERE id_profissional = ? AND id_salao = ? AND ativo = 1`,
            [
                nome.trim(),
                telefone.trim(),
                observacao.trim(),
                percentual_remuneracao,
                id,
                req.usuario.id_salao
            ]
        );

        return res.status(200).json({
                mensagem: 'Profissional atualizado com sucesso!'
            });

    } catch (erro) {
        console.error('Não foi possível atualizar profissional', erro);

        return res.status(500).json({
            mensagem: 'Não foi possível atualizar profissional'
        });
    }
});

// deletar profissional (preservando histórico)
router.delete('/profissionais/:id', autenticar, async (req, res) => {
    const id = Number(req.params.id);
    const idValido = Number.isInteger(id);
    if (!idValido || id <= 0) {
        return res.status(400).json({
            mensagem: 'ID do profissional inválido.'
        });
    }

    try {
        const [deletar] = await conexao.execute(
            `UPDATE profissional
            SET ativo = 0
            WHERE id_profissional = ? AND id_salao = ? AND ativo = 1`,
            [id, req.usuario.id_salao]
        );

        // verifica se algum profissional foi excluído
        if (deletar.affectedRows === 0) {
            return res.status(404).json({
                mensagem: 'Profissional não encontrado.'
            });
        }

        return res.json({
            mensagem: 'Profissional excluído com sucesso!'
        });
    } catch (erro) {
        console.error('Não foi possível excluir profissional', erro);

        return res.status(500).json({
            mensagem: 'Não foi possível excluir profissional'
        });
    }
});

export default router; // disponibiliza as rotas para o servidor.