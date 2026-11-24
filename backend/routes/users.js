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

export default router;