import 'dotenv/config'; // Carrega as variáveis que estão no arquivo .env
import express from 'express';
import clientsRoutes from './routes/clients.js';
import usersRoutes from './routes/users.js';
import conexao from './config/db.js';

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

async function testarConexao() {
    try {
        const [resultado] = await conexao.query('SELECT 1'); // query retorna um array com 2 elementos (resultadoDaConsulta e informacoesDaConsulta) e o [] pega o primeiro elemento
        console.log('Conexão com MySQL estabelecida!');
        return true;
    } catch (erro) {
        console.error('Erro ao conectar com o banco:', erro);
        return false;
    }
}

const conectado = await testarConexao();

if (conectado) { // so inicia se tiver conexão com o banco
    // inicia o servidor
    app.listen(PORT, () => {
        console.log(`Servidor rodando na porta ${PORT}`);
    });
}