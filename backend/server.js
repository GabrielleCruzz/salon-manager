import express from 'express';

const app = express();
app.use(express.json()); // recebe o json e transforma o conteúdo em objeto 

const PORT = 3000;

app.get('/', (req, res) => {
    res.send('Beauty Studio API funcionando!');
});

app.listen(PORT, () => {
    console.log(`Servidor rodando na porta ${PORT}`);
});