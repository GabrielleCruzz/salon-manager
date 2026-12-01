import jwt from 'jsonwebtoken';

function autenticar(req, res, next){ // next para permitir que a requisição continue até chegar à rota solicitada se o token for válido.
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.split(' ')[1]; // executa o split somente se tiver algum valor em authHeader, e separa onde tiver um espaço (' ')

    if (!token) {
        return res.status(401).json({
            mensagem: "Acesso não autorizado. Token não informado"
        });
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET_KEY);
        req.usuario = decoded;
        next(); // informa ao Express que o middleware terminou e que a requisição pode continuar para a próxima etapa.
    } catch (erro) {
        return res.status(401).json({
            mensagem: "Token inválido ou expirado."
        });
    }
}

export default autenticar;