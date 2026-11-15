import express from 'express';

const app = express();
app.use(express.json()); // recebe o json e transforma o conteúdo em objeto 

const PORT = 3000;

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

app.get('/', (req, res) => {
    res.send('Beauty Studio API funcionando!');
});

app.listen(PORT, () => {
    console.log(`Servidor rodando na porta ${PORT}`);
});

// cadastrar cliente
app.post('/clientes', (req, res) => {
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
app.get('/clientes/:id', (req, res) => {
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

// lista clientes por nome
app.get('/clientes', (req, res) => {
    const nomes = clientes.map(cliente => cliente.nome);
    res.json(nomes);
});