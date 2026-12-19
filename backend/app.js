import express from 'express';
import cors from 'cors';
import clientsRoutes from './routes/clients.js';
import usersRoutes from './routes/users.js';
import professionalsRoutes from './routes/professionals.js';
import schedulesRoutes from './routes/schedules.js';
import proceduresRoutes from './routes/procedures.js';
import financeRoutes from './routes/finance.js';

const app = express();

app.use(cors({ origin: 'http://127.0.0.1:5500' }));
app.use(express.json());
app.use(usersRoutes);
app.use(clientsRoutes);
app.use(professionalsRoutes);
app.use(proceduresRoutes);
app.use(schedulesRoutes);
app.use(financeRoutes);

app.get('/', (req, res) => {
    res.send('API funcionando!');
});

export default app;
