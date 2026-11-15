import express from 'express';
import clientsRoutes from './routes/clients.js';

const app = express();
app.use(express.json());

const PORT = 3000;

// registra as rotas de clientes
app.use(clientsRoutes);

app.get('/', (req, res) => {
    res.send('Beauty Studio API funcionando!');
});

// inicia o servidor
app.listen(PORT, () => {
    console.log(`Servidor rodando na porta ${PORT}`);
});