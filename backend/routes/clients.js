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
    const novoCliente = {
        id: clientes.length + 1,
        nome: req.body.nome,
        telefone: req.body.telefone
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
    const cliente = clientes.find(c => c.id === id);

    if(cliente){
        res.json(cliente);
    } else {
        res.status(404).json({
            mensagem: "Erro: Cliente não cadastrado"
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
    const cliente = clientes.find(c => c.id === id);

    if(cliente){
        cliente.nome = req.body.nome;
        cliente.telefone = req.body.telefone;

        res.json({
            mensagem: 'Cliente atualizado com sucesso!',
            cliente: cliente
        });

    } else {
        res.status(404).json({
            mensagem: 'Erro ao editar cliente.'
        });
    }
});

// deletar um cliente
router.delete('/clientes/:id', autenticar, (req, res) => {
    const id = Number(req.params.id);
    const indice = clientes.findIndex(c => c.id === id);

    if(indice !== -1){
        clientes.splice(indice, 1);

        res.json({
            mensagem: 'Cliente excluído com sucesso!'
        });

    } else {
        res.status(404).json({
            mensagem: 'Erro ao excluir cliente.'
        });
    }
});

export default router;