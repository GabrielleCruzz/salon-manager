import mysql from 'mysql2/promise'; // mysql2 é uma biblioteca que permite que o JavaScript execute comandos SQL no MySQL. mysql2/promise É uma versão do mysql2 que permite utilizar async/await e Promises.

const conexao = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
});

export default conexao;