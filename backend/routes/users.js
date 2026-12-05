import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken'; // Biblioteca para gerar e validar tokens de autenticação
import conexao from '../config/db.js'; // Conexão com o banco de dados
import autenticar from '../middleware/autenticar.js';

const router = Router();

// cadastrar conta
router.post('/usuarios', async (req, res) => { // async pq a biblioteca bcryptjs trabalha com operações assíncronas
    const { nome, telefone, email, senha, confirmarSenha } = req.body;

    try {
        if (!nome || !telefone || !email || !senha || !confirmarSenha) {
            return res.status(400).json({
                mensagem: 'Preencha todos os campos.'
            });
        }

        if (senha !== confirmarSenha) {
            return res.status(400).json({
                mensagem: 'As senhas não coincidem.'
            });
        }

        const [usuarios] = await conexao.query(
            'SELECT id_salao FROM salao WHERE email = ?',
            [email]
        );

        if (usuarios.length > 0) {
            return res.status(409).json({
                mensagem: 'E-mail já cadastrado.'
            });
        }

        const senhaHash = await bcrypt.hash(senha, 10);

        await conexao.query(
            `INSERT INTO salao (nome, telefone, email, senha)
            VALUES (?, ?, ?, ?)`,
            [nome, telefone, email, senhaHash]
        );

        res.status(201).json({
            mensagem: 'Conta cadastrada com sucesso!'
        });
    } catch (erro) {
        console.error('Erro ao cadastrar usuário:', erro);

        return res.status(500).json({
            mensagem: 'Erro interno ao cadastrar usuário.'
        });
    }
});

// fazer login
router.post('/login', async (req, res) => {
    const { email, senha } = req.body;

    try {
        if (!email || !senha) {
            return res.status(400).json({
                mensagem: 'Informe o e-mail e a senha.'
            });
        }

        const [usuarios] = await conexao.query(
            'SELECT * FROM salao WHERE email = ?',
            [email]
        );

        const usuario = usuarios[0];

        // só é true se o usuário existir e a senha estiver correta
        const senhaCorreta = usuario && await bcrypt.compare(senha, usuario.senha);

        // se não, roda o erro
        if (!senhaCorreta) {
            return res.status(401).json({
                mensagem: 'E-mail ou senha incorretos.'
            });
        }

        // gera o token JWT para identificar o usuário autenticado
        const token = jwt.sign(
            { id_salao: usuario.id_salao }, // dados que serão armazenados no token
            process.env.JWT_SECRET_KEY, // chave secreta usada para assinar o token
            { expiresIn: '12h' } // define o tempo de validade do token
        );

        // retorna para o front-end uma resposta de sucesso com o token de autenticação
        return res.status(200).json({
            mensagem: 'Login realizado com sucesso!',
            token
        });
    } catch (erro) {
        console.error('Erro ao fazer login:', erro);

        return res.status(500).json({
            mensagem: 'Erro interno ao fazer login.'
        });
    }
});

// verificar se o token ainda é válido
router.get('/verificar-token', autenticar, (req, res) => {
    return res.status(200).json({
        mensagem: 'Token válido.'
    });
});

export default router;