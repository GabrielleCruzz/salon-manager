(async () => {
    const list = document.getElementById("lista-clientes");
    const detailForm = document.getElementById("form-detalhes-cliente");

    function mostrarData() {
        const agora = new Date();
        const data = agora.toLocaleDateString("pt-BR", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
        });
        const campoData = document.getElementById("data");
        if (campoData) campoData.textContent = `${data.charAt(0).toLocaleUpperCase("pt-BR")}${data.slice(1)}`;
    }

    function formatarTelefone(campo) {
        let valor = campo.value.replace(/\D/g, "").slice(0, 11);

        if (valor.length > 2) {
            const ddd = valor.slice(0, 2);
            const numero = valor.slice(2);

            if (numero.length > 8) {
                valor = `(${ddd}) ${numero.slice(0, 5)}-${numero.slice(5)}`;
            } else if (numero.length > 4) {
                valor = `(${ddd}) ${numero.slice(0, 4)}-${numero.slice(4)}`;
            } else {
                valor = `(${ddd}) ${numero}`;
            }
        }

        campo.value = valor;
    }

    mostrarData();

    if (list) {
        const search = document.getElementById("busca-cliente");
        const empty = document.getElementById("nenhum-cliente");
        const overlay = document.getElementById("overlay-add-cliente");
        const form = document.getElementById("form-add-cliente");
        const addButton = document.getElementById("abrir-modal");
        const closeButton = document.getElementById("fechar-modal");
        let clientes = [];

        function renderizarClientes(clientes) {
            list.replaceChildren();
            clientes.forEach(cliente => {
                const card = document.createElement("article");
                card.className = "cliente-card";

                const info = document.createElement("div");
                info.className = "cliente-card-info";
                const nome = document.createElement("h2");
                nome.textContent = cliente.nome;
                const telefone = document.createElement("p");
                telefone.textContent = cliente.telefone;
                info.append(nome, telefone);

                const link = document.createElement("a");
                link.className = "btn-ver-cliente";
                link.href = `./client-details.html?id=${encodeURIComponent(cliente.id)}`;
                link.setAttribute("aria-label", `Ver informações de ${cliente.nome}`);
                const texto = document.createElement("span");
                texto.textContent = "Mais informações";
                const icone = document.createElement("i");
                icone.className = "ti ti-arrow-up-right";
                icone.setAttribute("aria-hidden", "true");
                link.append(texto, icone);
                card.append(info, link);
                list.appendChild(card);
            });
            empty.hidden = clientes.length > 0;
        }

        try {
            const token = localStorage.getItem("salonManager.token.v1")

            const resposta = await fetch("http://localhost:3000/clientes", {
                method: "GET",
                headers: {
                    "Authorization": `Bearer ${token}`
                }
            });

            clientes = await resposta.json();

            if (resposta.status === 401) {
                localStorage.removeItem("salonManager.token.v1");
                window.location.href = "index.html";
                return;
            }

            if (!resposta.ok) {
                throw new Error("Erro ao carregar clientes");
            }

            renderizarClientes(clientes);
        } catch (erro) {
            console.error("Erro ao carregar clientes:", erro);
        }

        search.addEventListener("input", () => {
            const termo = search.value.trim().toLocaleLowerCase("pt-BR");
            renderizarClientes(clientes.filter(cliente =>
                `${cliente.nome} ${cliente.telefone}`.toLocaleLowerCase("pt-BR").includes(termo)
            ));
        });

        function fecharModal() {
            overlay.classList.remove("abrir");
            document.body.style.overflow = "";
            form.reset();
        }

        addButton.addEventListener("click", () => {
            overlay.classList.add("abrir");
            document.body.style.overflow = "hidden";
        });
        closeButton.addEventListener("click", fecharModal);
        overlay.addEventListener("click", evento => {
            if (evento.target === overlay) fecharModal();
        });
        document.getElementById("tel").addEventListener("input", evento => {
            formatarTelefone(evento.currentTarget);
        });

        form.addEventListener("submit", async (evento) => {
            evento.preventDefault();

            const nome = document.getElementById("nome").value.trim();
            const telefone = document.getElementById("tel").value.trim();
            const observacao = document.getElementById("obs").value.trim();

            if (!nome || !telefone) return;

            try {
                const token = localStorage.getItem("salonManager.token.v1")

                const resposta = await fetch("http://localhost:3000/clientes", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        nome,
                        telefone,
                        observacao
                    })
                });

                if (resposta.status === 401) {
                    localStorage.removeItem("salonManager.token.v1");
                    window.location.href = "index.html";
                    return;
                }

                if (!resposta.ok) {
                    throw new Error("Erro ao cadastrar clientes");
                }

                const dados = await resposta.json();

                clientes = [...clientes, dados.cliente];  // ...clientes copia os clientes que já estavam no array e dados.cliente adiciona o novo cliente retornado pelo backend.

                renderizarClientes(clientes);
                fecharModal();

            } catch (erro) {
                console.error("Erro ao cadastrar clientes:", erro);
            }
        });

    }

    if (!detailForm) return;

    const clienteId = new URLSearchParams(window.location.search).get("id");
    const detalhes = document.getElementById("detalhes-cliente");

    let cliente;

    try {
        const token = localStorage.getItem("salonManager.token.v1");

        const resposta = await fetch(`http://localhost:3000/clientes/${encodeURIComponent(clienteId)}`, { // encodeURIComponent codificar o ID para evitar problemas com caracteres especiais na URL
            method: "GET",
            headers: {
                "Authorization": `Bearer ${token}`
            }
        });

        if (resposta.status === 401) {
            localStorage.removeItem("salonManager.token.v1");
            window.location.href = "index.html";
            return;
        }

        if (!resposta.ok) {
            throw new Error("Erro ao buscar cliente.");
        }

        cliente = await resposta.json();

    } catch (erro) {
        console.error("Erro ao carregar detalhes do cliente:", erro);
        return;
    }

    if (!cliente) return;

    detalhes.hidden = false;
    document.title = `${cliente.nome} | Informações da cliente`;
    document.getElementById("titulo-cliente").textContent = cliente.nome;
    const nome = document.getElementById("detalhe-nome");
    const telefone = document.getElementById("detalhe-telefone");
    const observacao = document.getElementById("detalhe-observacoes");
    const btnSalvar = document.querySelector(".btn-salvar-alteracoes");
    const formDetalhes = document.getElementById("form-detalhes-cliente");
    const btnExcluir = document.querySelector(".btn-excluir-cliente");

    btnExcluir.addEventListener('click', async () => {
        const confirmar = confirm(`Tem certeza que deseja excluir ${cliente.nome}?`);

        if (!confirmar) return;

        try {
            const resposta = await fetch(`http://localhost:3000/clientes/${cliente.id}`, {
                method: 'DELETE',
                headers: {
                    "Authorization": `Bearer ${localStorage.getItem("salonManager.token.v1")}`
                }
            });

            const resultado = await resposta.json();

            if (resposta.status === 401) {
                localStorage.removeItem("salonManager.token.v1");
                window.location.href = "index.html";
                return;
            }

            if (!resposta.ok) {
                alert(resultado.mensagem || "Não foi possível excluir o cliente.");
                return;
            }

            alert(resultado.mensagem);
            window.location.href = "clients.html";

        } catch (erro) {
            console.error("Erro ao excluir cliente:", erro);
            alert("Não foi possível conectar ao servidor.");
        }
    });

    // verifica se algum campo das informações do cliente é alterado
    function verificarAlteracoes() {
        if (cliente.nome !== nome.value ||
            cliente.telefone !== telefone.value ||
            (cliente.observacao || '') !== observacao.value) {
            btnSalvar.classList.remove('inativo');
            btnSalvar.disabled = false;
        } else {
            btnSalvar.classList.add('inativo');
            btnSalvar.disabled = true;
        }
    }

    // compara sempre que algo é alterado nos campos
    nome.addEventListener('input', verificarAlteracoes);
    telefone.addEventListener('input', () => {
        formatarTelefone(telefone);
        verificarAlteracoes();
    });
    observacao.addEventListener('input', verificarAlteracoes);


    formDetalhes.addEventListener('submit', async (event) => {
        event.preventDefault();

        const dadosAtualizados = {
            nome: nome.value,
            telefone: telefone.value,
            observacao: observacao.value || ''
        }

        const resposta = await fetch(`http://localhost:3000/clientes/${cliente.id}`, {
            method: 'PUT',
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${localStorage.getItem("salonManager.token.v1")}`
            },
            body: JSON.stringify(dadosAtualizados)
        });

        const resultado = await resposta.json();

        if (!resposta.ok) {
            alert(resultado.mensagem || 'Não foi possível atualizar a cliente.');
            return;
        }
        alert(resultado.mensagem);

        cliente.nome = dadosAtualizados.nome;
        cliente.telefone = dadosAtualizados.telefone;
        cliente.observacao = dadosAtualizados.observacao;

        verificarAlteracoes();
    });

    function preencherFormulario() {
        nome.value = cliente.nome;
        telefone.value = cliente.telefone;
        observacao.value = cliente.observacao || '';
    }

    preencherFormulario();
    verificarAlteracoes();
})();
