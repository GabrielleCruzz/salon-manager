import 'dotenv/config';
import app from './app.js';
import conexao from './config/db.js';

const PORT = 3000;

async function testarConexao() {
    try {
        await conexao.query('SELECT 1');
        console.log('Conexão com MySQL estabelecida!');
        return true;
    } catch (erro) {
        console.error('Erro ao conectar com o banco:', erro);
        return false;
    }
}

const conectado = await testarConexao();

if (conectado) {
    app.listen(PORT, () => {
        console.log(`Servidor rodando na porta ${PORT}`);
    });
}
