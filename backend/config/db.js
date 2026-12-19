import mysql from 'mysql2/promise';

const emTeste = process.env.NODE_ENV === 'test';
const configuracao = emTeste
    ? {
        host: process.env.DB_TEST_HOST,
        user: process.env.DB_TEST_USER,
        password: process.env.DB_TEST_PASSWORD,
        database: process.env.DB_TEST_NAME
    }
    : {
        host: process.env.DB_HOST,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME
    };

if (emTeste) {
    if (!configuracao.database) {
        throw new Error('DB_TEST_NAME precisa apontar para o banco exclusivo de testes.');
    }

    if (configuracao.database.toLowerCase() !== 'salon_manager_test') {
        throw new Error('Execução de testes bloqueada: DB_TEST_NAME deve ser exatamente salon_manager_test.');
    }

    if (!configuracao.host || !configuracao.user) {
        throw new Error('Configure DB_TEST_HOST e DB_TEST_USER para executar os testes de integração.');
    }

    if (configuracao.user.toLowerCase() === 'root') {
        throw new Error('Execução de testes bloqueada: utilize um usuário exclusivo para o banco de testes.');
    }

    if (configuracao.host !== '127.0.0.1') {
        throw new Error('Execução de testes bloqueada: DB_TEST_HOST deve ser 127.0.0.1.');
    }

    if (!configuracao.password) {
        throw new Error('Configure DB_TEST_PASSWORD para executar os testes.');
    }
}

const conexao = mysql.createPool(configuracao);

export default conexao;
