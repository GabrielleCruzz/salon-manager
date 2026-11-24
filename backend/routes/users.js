import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken'; // Biblioteca para gerar e validar tokens de autenticação

const router = Router();

// cadastro fictício da conta
const usuarios = [];

// cadastrar conta
router.post('/usuarios', async (req, res) => { // async pq a biblioteca bcryptjs trabalha com operações assíncronas
    const { nome, telefone, email, senha, confirmarSenha } = req.body;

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

    const usuarioExiste = usuarios.find(u => u.email === email);

    if (usuarioExiste) {
        return res.status(409).json({
            mensagem: 'E-mail já cadastrado.'
        });
    }

    const senhaHash = await bcrypt.hash(senha, 10);

    const novoUsuario = {
        id: usuarios.length + 1,
        nome,
        telefone,
        email,
        senha: senhaHash
    };

    usuarios.push(novoUsuario);

    res.status(201).json({
        mensagem: 'Conta cadastrada com sucesso!'
    });
});

// fazer login
router.post('/login', async (req, res) => {
    const { email, senha } = req.body;

    if (!email || !senha) {
        return res.status(400).json({
            mensagem: 'Informe o e-mail e a senha.'
        });
    }

    const usuario = usuarios.find(u => u.email === email);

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
        { id: usuario.id }, // dados que serão armazenados no token
        process.env.JWT_SECRET_KEY, // chave secreta usada para assinar o token
        { expiresIn: '1h' } // define o tempo de validade do token
    );

    // retorna para o front-end uma resposta de sucesso com o token de autenticação
    return res.status(200).json({
        mensagem: 'Login realizado com sucesso!',
        token
    });
});

export default router;