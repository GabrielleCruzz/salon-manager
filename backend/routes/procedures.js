import { Router } from 'express';
import autenticar from '../middleware/autenticar.js';
import conexao from '../config/db.js';

const router = Router();

router.get('/procedimentos', autenticar, async (req, res) => {
    try {
        const [procedimentos] = await conexao.execute(
            `SELECT id_procedimento AS id, nome
             FROM procedimento
             WHERE id_salao = ?
             ORDER BY nome`,
            [req.usuario.id_salao]
        );

        return res.json(procedimentos);
    } catch (erro) {
        console.error('Erro ao listar procedimentos:', erro);
        return res.status(500).json({
            mensagem: 'Erro ao listar procedimentos.'
        });
    }
});

router.post('/procedimentos', autenticar, async (req, res) => {
    const { nome } = req.body ?? {};

    if (
        typeof nome !== 'string' ||
        !nome.trim() ||
        Array.from(nome.trim()).length > 150
    ) {
        return res.status(400).json({
            mensagem: 'Informe um nome de procedimento com até 150 caracteres.'
        });
    }

    const nomeNormalizado = nome.trim();

    try {
        const [resultado] = await conexao.execute(
            `INSERT INTO procedimento (id_salao, nome)
             VALUES (?, ?)`,
            [req.usuario.id_salao, nomeNormalizado]
        );

        return res.status(201).json({
            mensagem: 'Procedimento cadastrado com sucesso.',
            procedimento: {
                id: resultado.insertId,
                nome: nomeNormalizado
            }
        });
    } catch (erro) {
        if (erro.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({
                mensagem: 'Já existe um procedimento com esse nome.'
            });
        }

        console.error('Erro ao cadastrar procedimento:', erro);
        return res.status(500).json({
            mensagem: 'Erro ao cadastrar procedimento.'
        });
    }
});

export default router;
