import 'dotenv/config'; // Carrega as variáveis que estão no arquivo .env
import express from 'express';
import clientsRoutes from './routes/clients.js';
import usersRoutes from './routes/users.js';
import conexao from './config/db.js';
import cors from 'cors'; // Permite que o frontend acesse o backend mesmo estando em outra porta.
import professionalsRoutes from './routes/professionals.js'; 
import schedulesRoutes from './routes/schedules.js';
import proceduresRoutes from './routes/procedures.js';

const app = express();

app.use(cors({
    origin: 'http://127.0.0.1:5500'
}));

// registra as rotas
app.use(express.json());
app.use(usersRoutes);

const PORT = 3000;

app.use(clientsRoutes); // registra as rotas de clientes
app.use(professionalsRoutes); // registra as rotas de profissionais
app.use(proceduresRoutes); // registra as rotas de procedimentos
app.use(schedulesRoutes); // registra as rotas de agendamentos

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