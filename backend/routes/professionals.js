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

export default router; // disponibiliza as rotas para o servidor.