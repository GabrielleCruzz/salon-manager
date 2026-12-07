(() => {
    const profissionaisIniciais = [
        { id: "val", nome: "Val", telefone: "(11) 97990-6052", modeloRemuneracao: "integral", porcentagem: "100% do valor do serviço" },
        { id: "anny", nome: "Anny", telefone: "", modeloRemuneracao: "", porcentagem: "" }
    ];
    const profissionais = profissionaisIniciais;
    const lista = document.getElementById("lista-profissionais");
    const nenhumResultado = document.getElementById("nenhum-profissional");
    const busca = document.getElementById("busca-profissional");
    const overlay = document.getElementById("overlay-add-profissional");
    const formulario = document.getElementById("form-add-profissional");
    const seletorModelo = document.getElementById("modelo-remuneracao");
    const campoPorcentagem = document.getElementById("campo-porcentagem");
    const entradaPorcentagem = document.getElementById("porcentagem-profissional");
    function mostrarData() {
        const agora = new Date();
        const texto = agora.toLocaleDateString("pt-BR", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
        });
        const data = document.getElementById("data");
        data.textContent = `${texto.charAt(0).toLocaleUpperCase("pt-BR")}${texto.slice(1)}`;
    }

    function formatarModelo(profissional) {
        if (profissional.modeloRemuneracao === "integral") return "100% do valor do serviço";
        if (profissional.modeloRemuneracao === "personalizado" && profissional.porcentagem) {
            return `${profissional.porcentagem}% do valor do serviço`;
        }
        return "";
    }

    function renderizarProfissionais() {
        const termo = busca.value.trim().toLocaleLowerCase("pt-BR");
        const filtradas = profissionais.filter(profissional =>
            `${profissional.nome} ${profissional.telefone}`.toLocaleLowerCase("pt-BR").includes(termo)
        );
        lista.replaceChildren();

        filtradas.forEach(profissional => {
            const card = document.createElement("article");
            card.className = "cliente-card profissional-card";
            const info = document.createElement("div");
            info.className = "cliente-card-info";
            const nome = document.createElement("h2");
            nome.textContent = profissional.nome;
            info.appendChild(nome);
            if (profissional.telefone) {
                const telefone = document.createElement("p");
                telefone.textContent = profissional.telefone;
                info.appendChild(telefone);
            }
            const modeloRemuneracao = formatarModelo(profissional);
            if (modeloRemuneracao) {
                const modelo = document.createElement("p");
                modelo.textContent = modeloRemuneracao;
                info.appendChild(modelo);
            }

            const link = document.createElement("a");
            link.className = "btn-ver-cliente";
            link.href = `./professional-details.html?id=${encodeURIComponent(profissional.id)}`;
            link.setAttribute("aria-label", `Ver informações de ${profissional.nome}`);
            const texto = document.createElement("span");
            texto.textContent = "Mais informações";
            const icone = document.createElement("i");
            icone.className = "ti ti-arrow-up-right";
            icone.setAttribute("aria-hidden", "true");
            link.append(texto, icone);
            card.append(info, link);
            lista.appendChild(card);
        });

        nenhumResultado.hidden = filtradas.length > 0;
    }

    function formatarTelefone(campo) {
        const digitos = campo.value.replace(/\D/g, "").slice(0, 11);
        if (digitos.length <= 2) {
            campo.value = digitos ? `(${digitos}` : "";
            return;
        }
        const ddd = digitos.slice(0, 2);
        const numero = digitos.slice(2);
        campo.value = numero.length > 8
            ? `(${ddd}) ${numero.slice(0, 5)}-${numero.slice(5)}`
            : numero.length > 4
                ? `(${ddd}) ${numero.slice(0, 4)}-${numero.slice(4)}`
                : `(${ddd}) ${numero}`;
    }

    function atualizarCampoPorcentagem() {
        const personalizado = seletorModelo.value === "personalizado";
        campoPorcentagem.hidden = !personalizado;
        entradaPorcentagem.required = personalizado;
    }

    function abrirModal() {
        overlay.classList.add("abrir");
        document.body.style.overflow = "hidden";
        document.getElementById("nome-profissional").focus();
    }

    function fecharModal() {
        overlay.classList.remove("abrir");
        document.body.style.overflow = "";
        formulario.reset();
        atualizarCampoPorcentagem();
    }

    mostrarData();
    renderizarProfissionais();

    busca.addEventListener("input", renderizarProfissionais);
    seletorModelo.addEventListener("change", atualizarCampoPorcentagem);
    document.getElementById("telefone-profissional").addEventListener("input", evento => {
        formatarTelefone(evento.currentTarget);
    });
    document.getElementById("abrir-modal-profissional").addEventListener("click", abrirModal);
    document.getElementById("fechar-modal-profissional").addEventListener("click", fecharModal);
    document.getElementById("cancelar-modal-profissional").addEventListener("click", fecharModal);
    overlay.addEventListener("click", evento => {
        if (evento.target === overlay) fecharModal();
    });
    document.addEventListener("keydown", evento => {
        if (evento.key === "Escape" && overlay.classList.contains("abrir")) fecharModal();
    });
    formulario.addEventListener("submit", evento => evento.preventDefault());
})();
