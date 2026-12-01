import { Router } from 'express';
import autenticar from '../middleware/autenticar.js'; // importa a função que valida os tokens de acesso

const router = Router();

// cadastro fictício de clientes
const clientes = [
    {
        id: 1,
        nome: 'Maria',
        telefone: '11999999999'
    },
    {
        id: 2,
        nome: 'Ana',
        telefone: '11988888888'
    }
];

// cadastrar cliente
router.post('/clientes', autenticar, (req, res) => {
    const { nome, telefone } = req.body;

    // verificar se os campos foram preenchidos corretamente
    if (
        typeof nome !== 'string' ||
        typeof telefone !== 'string' ||
        !nome.trim() ||
        !telefone.trim()
    ) {
        return res.status(400).json({
            mensagem: 'Nome e telefone são obrigatórios.'
        });
    }

    const novoCliente = {
        id: clientes.length + 1,
        nome: nome.trim(),
        telefone: telefone.trim()
    };

    clientes.push(novoCliente);

    res.status(201).json({
        mensagem: 'Cliente cadastrado com sucesso!',
        cliente: novoCliente
    });
});

// buscar cliente
router.get('/clientes/:id', autenticar, (req, res) => { // "autenticar" é a função que valida o token de acesso
    const id = Number(req.params.id); // por padrão o parâmetro é uma string

    const idValido = Number.isInteger(id);
    if (!idValido || id <= 0) {
        return res.status(400).json({
            mensagem: 'ID do cliente inválido.'
        });
    }

    const cliente = clientes.find(c => c.id === id);

    if(cliente){
        res.json(cliente);
    } else {
        res.status(404).json({
            mensagem: "Erro: Cliente não encontrado"
        });
    }
});

// lista clientes
router.get('/clientes', autenticar, (req, res) => {
    res.json(clientes);
});

// atualizar cliente
router.put('/clientes/:id', autenticar, (req, res) => {
    const id = Number(req.params.id);

    const idValido = Number.isInteger(id);
    if (!idValido || id <= 0) {
        return res.status(400).json({
            mensagem: 'ID do cliente inválido.'
        });
    }
    const cliente = clientes.find(c => c.id === id);

    if (!cliente) {
        return res.status(404).json({
            mensagem: 'Cliente não encontrado.'
        });
    }

    const { nome, telefone } = req.body;

    if (
        typeof nome !== 'string' ||
        typeof telefone !== 'string' ||
        !nome.trim() ||
        !telefone.trim()
    ) {
        return res.status(400).json({
            mensagem: 'Nome e telefone são obrigatórios.'
        });
    }

    cliente.nome = nome.trim();
    cliente.telefone = telefone.trim();

    res.json({
        mensagem: 'Cliente atualizado com sucesso!',
        cliente
    });
});

// deletar um cliente
router.delete('/clientes/:id', autenticar, (req, res) => {
    const id = Number(req.params.id);
    const idValido = Number.isInteger(id);
    if (!idValido || id <= 0) {
        return res.status(400).json({
            mensagem: 'ID do cliente inválido.'
        });
    }

    const indice = clientes.findIndex(c => c.id === id);

    if(indice === -1){
        return res.status(404).json({
            mensagem: 'Cliente não encontrado.'
        });
    }

    clientes.splice(indice, 1);

    res.json({
        mensagem: 'Cliente excluído com sucesso!'
    });
});

export default router;