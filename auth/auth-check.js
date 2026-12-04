// Verifica se existe um token salvo no navegador
const token = localStorage.getItem("salonManager.token.v1");

// Se não existir token, volta para o login
if (!token) {
    window.location.href = "index.html";
} else {
    verificarAcesso();
}

// Confirma com o backend se o token ainda é válido
async function verificarAcesso() {
    document.body.style.display = "none";

    try {
        const resposta = await fetch("http://localhost:3000/verificar-token", {
            method: "GET",
            headers: {
                "Authorization": `Bearer ${token}`
            }
        });

        if (!resposta.ok) {
            localStorage.removeItem("salonManager.token.v1");
            window.location.href = "index.html";
            return;
        }

        // Libera a visualização do painel
        document.body.style.display = "block";

    } catch (erro) {
        console.error("Erro ao verificar autenticação:", erro);
        alert("Não foi possível verificar sua autenticação. Tente novamente.");
        window.location.href = "index.html";
    }
}