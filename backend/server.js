import 'dotenv/config'; // Carrega as variáveis que estão no arquivo .env
import express from 'express';
import clientsRoutes from './routes/clients.js';
import usersRoutes from './routes/users.js';

const app = express();

// registra as rotas
app.use(express.json());
app.use(usersRoutes);

const PORT = 3000;

// registra as rotas de clientes
app.use(clientsRoutes);

app.get('/', (req, res) => {
    res.send('API funcionando!');
});

// inicia o servidor
app.listen(PORT, () => {
    console.log(`Servidor rodando na porta ${PORT}`);
});