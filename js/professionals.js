import { mostrarData, formatarTelefone } from "./utils.js";

(async () => {
    const list = document.getElementById("lista-profissionais");
    const detailForm = document.getElementById("form-detalhes-profissional");

    mostrarData();

    if (list) {
        const search = document.getElementById("busca-profissional");
        const empty = document.getElementById("nenhum-profissional");
        const overlay = document.getElementById("overlay-add-profissional");
        const form = document.getElementById("form-add-profissional");
        const addButton = document.getElementById("abrir-modal-profissional");
        const closeButton = document.getElementById("fechar-modal-profissional");
        const modeloRemuneracao = document.getElementById("modelo-remuneracao");
        const campoPorcentagem = document.getElementById("campo-porcentagem");
        let profissionais = [];

        modeloRemuneracao.addEventListener("change", () => {
            campoPorcentagem.hidden = modeloRemuneracao.value !== "personalizado";
        });

        function renderizarProfissionais(profissionais) {
            list.replaceChildren();
            profissionais.forEach(profissional => {
                const card = document.createElement("article");
                card.className = "profissional-card";

                const info = document.createElement("div");
                info.className = "profissional-card-info";
                const nome = document.createElement("h2");
                nome.textContent = profissional.nome;
                const telefone = document.createElement("p");
                telefone.textContent = profissional.telefone;
                const remuneracao = document.createElement("p");
                remuneracao.textContent = `Remuneração: ${Number(profissional.percentual_remuneracao)}%`;
                info.append(nome, telefone, remuneracao);

                const link = document.createElement("a");
                link.className = "btn-ver-profissional";
                link.href = `./professional-details.html?id=${encodeURIComponent(profissional.id)}`;
                link.setAttribute("aria-label", `Ver informações de ${profissional.nome}`);
                const texto = document.createElement("span");
                texto.textContent = "Mais informações";
                const icone = document.createElement("i");
                icone.className = "ti ti-arrow-up-right";
                icone.setAttribute("aria-hidden", "true");
                link.append(texto, icone);
                card.append(info, link);
                list.appendChild(card);
            });
            empty.hidden = profissionais.length > 0;
        }

        try {
            const token = localStorage.getItem("salonManager.token.v1")

            const resposta = await fetch("http://localhost:3000/profissionais", {
                method: "GET",
                headers: {
                    "Authorization": `Bearer ${token}`
                }
            });

            profissionais = await resposta.json();

            if (resposta.status === 401) {
                localStorage.removeItem("salonManager.token.v1");
                window.location.href = "index.html";
                return;
            }

            if (!resposta.ok) {
                throw new Error("Erro ao carregar profissionais");
            }

            renderizarProfissionais(profissionais);
        } catch (erro) {
            console.error("Erro ao carregar profissionais:", erro);
        }

        search.addEventListener("input", () => {
            const termo = search.value.trim().toLocaleLowerCase("pt-BR");
            renderizarProfissionais(profissionais.filter(profissional =>
                `${profissional.nome}`.toLocaleLowerCase("pt-BR").includes(termo)
            ));
        });

        function fecharModal() {
            overlay.classList.remove("abrir");
            document.body.style.overflow = "";
            form.reset();
            campoPorcentagem.hidden = true;
        }

        addButton.addEventListener("click", () => {
            overlay.classList.add("abrir");
            document.body.style.overflow = "hidden";
        });
        closeButton.addEventListener("click", fecharModal);
        overlay.addEventListener("click", evento => {
            if (evento.target === overlay) fecharModal();
        });
        document.getElementById("telefone-profissional").addEventListener("input", evento => {
            formatarTelefone(evento.currentTarget);
        });

        form.addEventListener("submit", async (evento) => {
            evento.preventDefault();

            const nome = document.getElementById("nome-profissional").value.trim();
            const telefone = document.getElementById("telefone-profissional").value.trim();
            const observacao = document.getElementById("obs-profissional").value.trim();
            const modeloRemuneracao = document.getElementById("modelo-remuneracao").value;
            const porcentagem = document.getElementById("porcentagem-profissional").value;

            const percentualRemuneracao = modeloRemuneracao === "integral"
                ? 100
                : Number(porcentagem);

            if (!nome || !telefone || !modeloRemuneracao) return;

            if (!Number.isFinite(percentualRemuneracao) ||
                percentualRemuneracao <= 0 ||
                percentualRemuneracao > 100) {
                alert("Informe uma porcentagem entre 0 e 100.");
                return;
            }

            const botaoSalvar = form.querySelector('button[type="submit"]');
            botaoSalvar.disabled = true;

            try {
                const token = localStorage.getItem("salonManager.token.v1")

                const resposta = await fetch("http://localhost:3000/profissionais", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        nome,
                        telefone,
                        observacao,
                        percentual_remuneracao: percentualRemuneracao
                    })
                });

                if (resposta.status === 401) {
                    localStorage.removeItem("salonManager.token.v1");
                    window.location.href = "index.html";
                    return;
                }

                if (!resposta.ok) {
                    throw new Error("Erro ao cadastrar profissional");
                }

                const dados = await resposta.json();

                profissionais = [...profissionais, dados.profissional];  // ...profissionais copia os profissionais que já estavam no array e dados.profissional adiciona o novo profissional retornado pelo backend.

                renderizarProfissionais(profissionais);
                fecharModal();

            } catch (erro) {
                console.error("Erro ao cadastrar profissionais:", erro);
            } finally {
                botaoSalvar.disabled = false;
            }
        });
    }

    if (detailForm) {
        const profissionalId = new URLSearchParams(window.location.search).get("id");
        const detalhes = document.getElementById("detalhes-profissional");
        const modeloRemuneracaoDetalhes = document.getElementById("detalhe-modelo-remuneracao");
        const campoPorcentagemDetalhes = document.getElementById("detalhe-campo-porcentagem");

        modeloRemuneracaoDetalhes.addEventListener("change", () => {
            campoPorcentagemDetalhes.hidden = modeloRemuneracaoDetalhes.value !== "personalizado";
        });

        let profissional;

        try {
            const token = localStorage.getItem("salonManager.token.v1");

            const resposta = await fetch(`http://localhost:3000/profissionais/${encodeURIComponent(profissionalId)}`, {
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
                throw new Error("Erro ao buscar profissional.");
            }

            profissional = await resposta.json();
            console.log("Profissional recebida da API:", profissional);

        } catch (erro) {
            console.error("Erro ao carregar detalhes do profissional:", erro);
            return;
        }

        if (!profissional) return;

        detalhes.hidden = false;
        document.title = `${profissional.nome} | Informações do profissional`;
        document.getElementById("titulo-profissional").textContent = profissional.nome;

        const demonstracao = {
            faturamentoTotal: 4850,
            quantidadeServicos: 32,
            historico: [
                { servico: "Escova modelada", data: "08/12/2026", valor: 180 },
                { servico: "Corte e finalização", data: "06/12/2026", valor: 150 },
                { servico: "Hidratação capilar", data: "03/12/2026", valor: 220 }
            ]
        };
        const percentualRemuneracao = Number(profissional.percentual_remuneracao) / 100;
        const formatarMoeda = new Intl.NumberFormat("pt-BR", {
            style: "currency",
            currency: "BRL"
        });

        document.getElementById("faturamento-total-profissional").textContent =
            formatarMoeda.format(demonstracao.faturamentoTotal);
        document.getElementById("remuneracao-total-profissional").textContent =
            formatarMoeda.format(demonstracao.faturamentoTotal * percentualRemuneracao);
        document.getElementById("quantidade-servicos-profissional").textContent =
            String(demonstracao.quantidadeServicos);

        const linhasHistorico = demonstracao.historico.map(item => {
            const linha = document.createElement("tr");
            const valores = [
                item.servico,
                profissional.nome,
                item.data,
                formatarMoeda.format(item.valor),
                formatarMoeda.format(item.valor * percentualRemuneracao)
            ];

            valores.forEach((valor, indice) => {
                const celula = document.createElement("td");
                celula.textContent = valor;
                if (indice >= 3) celula.className = "valor-coluna";
                linha.appendChild(celula);
            });

            return linha;
        });
        document.getElementById("historico-servicos-profissional").replaceChildren(...linhasHistorico);
        document.getElementById("historico-vazio-profissional").hidden = true;

        const nome = document.getElementById("detalhe-nome-profissional");
        const telefone = document.getElementById("detalhe-telefone-profissional");
        const observacao = document.getElementById("detalhe-observacoes");
        const modeloRemuneracao = modeloRemuneracaoDetalhes;
        const porcentagem = document.getElementById("detalhe-porcentagem");
        const btnSalvar = document.querySelector(".btn-salvar-alteracoes");
        const formDetalhes = document.getElementById("form-detalhes-profissional");
        const btnExcluir = document.querySelector(".btn-excluir-profissional");

        // Excluir profissional
        btnExcluir.addEventListener("click", async () => {
            const confirmar = confirm(`Tem certeza que deseja excluir ${profissional.nome}?`);

            if (!confirmar) return;

            try {
                const resposta = await fetch(`http://localhost:3000/profissionais/${profissional.id}`, {
                    method: "DELETE",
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
                    alert(resultado.mensagem || "Não foi possível excluir a profissional.");
                    return;
                }

                alert(resultado.mensagem);
                window.location.href = "professionals.html";

            } catch (erro) {
                console.error("Erro ao excluir profissional:", erro);
                alert("Não foi possível conectar ao servidor.");
            }
        });

        // Verifica se algum campo foi alterado
        function verificarAlteracoes() {
            const percentualRemuneracao = modeloRemuneracao.value === "integral"
                ? 100
                : Number(porcentagem.value);

            if (
                profissional.nome !== nome.value ||
                profissional.telefone !== telefone.value ||
                (profissional.observacao || "") !== observacao.value ||
                Number(profissional.percentual_remuneracao) !== percentualRemuneracao
            ) {
                btnSalvar.classList.remove("inativo");
                btnSalvar.disabled = false;
            } else {
                btnSalvar.classList.add("inativo");
                btnSalvar.disabled = true;
            }
        }

        // Compara sempre que algum campo é alterado
        nome.addEventListener("input", verificarAlteracoes);

        telefone.addEventListener("input", () => {
            formatarTelefone(telefone);
            verificarAlteracoes();
        });

        observacao.addEventListener("input", verificarAlteracoes);

        modeloRemuneracao.addEventListener("change", () => {
            campoPorcentagemDetalhes.hidden = modeloRemuneracao.value !== "personalizado";
            verificarAlteracoes();
        });

        porcentagem.addEventListener("input", verificarAlteracoes);

        // Salvar alterações
        formDetalhes.addEventListener("submit", async (evento) => {
            evento.preventDefault();

            const percentualRemuneracao = modeloRemuneracao.value === "integral"
                ? 100
                : Number(porcentagem.value);

            if (!nome.value.trim() || !telefone.value.trim()) {
                alert("Preencha o nome e o telefone.");
                return;
            }

            if (
                !Number.isFinite(percentualRemuneracao) ||
                percentualRemuneracao <= 0 ||
                percentualRemuneracao > 100
            ) {
                alert("Informe uma porcentagem entre 0 e 100.");
                return;
            }

            const dadosAtualizados = {
                nome: nome.value.trim(),
                telefone: telefone.value.trim(),
                observacao: observacao.value.trim(),
                percentual_remuneracao: percentualRemuneracao
            };

            btnSalvar.disabled = true;

            try {
                const resposta = await fetch(`http://localhost:3000/profissionais/${profissional.id}`, {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${localStorage.getItem("salonManager.token.v1")}`
                    },
                    body: JSON.stringify(dadosAtualizados)
                });

                if (resposta.status === 401) {
                    localStorage.removeItem("salonManager.token.v1");
                    window.location.href = "index.html";
                    return;
                }

                const resultado = await resposta.json();

                if (!resposta.ok) {
                    alert(resultado.mensagem || "Não foi possível atualizar a profissional.");
                    return;
                }

                alert(resultado.mensagem);

                profissional.nome = dadosAtualizados.nome;
                profissional.telefone = dadosAtualizados.telefone;
                profissional.observacao = dadosAtualizados.observacao;
                profissional.percentual_remuneracao = dadosAtualizados.percentual_remuneracao;

            } catch (erro) {
                console.error("Erro ao atualizar profissional:", erro);
                alert("Não foi possível conectar ao servidor.");
            } finally {
                verificarAlteracoes();
            }
        });

        // Preenche o formulário
        function preencherFormulario() {
            nome.value = profissional.nome;
            telefone.value = profissional.telefone;
            observacao.value = profissional.observacao || "";

            const percentual = Number(profissional.percentual_remuneracao);

            modeloRemuneracao.value = percentual === 100
                ? "integral"
                : "personalizado";

            porcentagem.value = percentual;

            campoPorcentagemDetalhes.hidden = percentual === 100;
        }

        preencherFormulario();
        verificarAlteracoes();
    }
})();