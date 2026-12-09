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

    }
})();