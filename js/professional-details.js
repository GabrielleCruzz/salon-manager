(() => {
    const profissionais = [
        { id: "val", nome: "Val", telefone: "", modeloRemuneracao: "", porcentagem: "" },
        { id: "anny", nome: "Anny", telefone: "", modeloRemuneracao: "", porcentagem: "" }
    ];
    const mensagemErro = document.getElementById("erro-detalhes-profissional");
    const detalhes = document.getElementById("detalhes-profissional");
    const nomeCampo = document.getElementById("detalhe-nome-profissional");
    const telefoneCampo = document.getElementById("detalhe-telefone-profissional");
    const modeloCampo = document.getElementById("detalhe-modelo-remuneracao");
    const porcentagemCampo = document.getElementById("detalhe-porcentagem");
    const porcentagemContainer = document.getElementById("detalhe-campo-porcentagem");
    const botaoSalvar = document.getElementById("salvar-profissional");

    function mostrarErro(mensagem) {
        mensagemErro.textContent = mensagem;
        mensagemErro.hidden = false;
    }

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

    function formatarTelefone() {
        const digitos = telefoneCampo.value.replace(/\D/g, "").slice(0, 11);
        if (digitos.length <= 2) {
            telefoneCampo.value = digitos ? `(${digitos}` : "";
            return;
        }
        const ddd = digitos.slice(0, 2);
        const numero = digitos.slice(2);
        telefoneCampo.value = numero.length > 8
            ? `(${ddd}) ${numero.slice(0, 5)}-${numero.slice(5)}`
            : numero.length > 4
                ? `(${ddd}) ${numero.slice(0, 4)}-${numero.slice(4)}`
                : `(${ddd}) ${numero}`;
    }

    function preencherFormulario(profissional) {
        document.getElementById("titulo-profissional").textContent = profissional.nome;
        document.title = `${profissional.nome} | Informações da profissional`;
        nomeCampo.value = profissional.nome;
        telefoneCampo.value = profissional.telefone;
        modeloCampo.value = profissional.modeloRemuneracao;
        porcentagemCampo.value = profissional.porcentagem;
        porcentagemContainer.hidden = modeloCampo.value !== "personalizado";
    }

    function atualizarEstadoBotaoSalvar(profissional) {
        const modeloRemuneracao = modeloCampo.value;
        const porcentagem = modeloRemuneracao === "personalizado"
            ? porcentagemCampo.value.trim()
            : "";
        const porcentagemOriginal = profissional.modeloRemuneracao === "personalizado"
            ? String(profissional.porcentagem)
            : "";
        const alterado = nomeCampo.value.trim() !== profissional.nome
            || telefoneCampo.value.trim() !== profissional.telefone
            || modeloRemuneracao !== profissional.modeloRemuneracao
            || porcentagem !== porcentagemOriginal;
        botaoSalvar.disabled = !alterado;
        botaoSalvar.classList.toggle("inativo", !alterado);
    }

    mostrarData();
    const profissionalId = new URLSearchParams(window.location.search).get("id");
    const profissional = profissionais.find(item => item.id === profissionalId);
    if (!profissional) {
        mostrarErro("Não foi encontrada uma profissional com esse identificador.");
        return;
    }

    preencherFormulario(profissional);
    detalhes.hidden = false;

    nomeCampo.addEventListener("input", () => atualizarEstadoBotaoSalvar(profissional));
    telefoneCampo.addEventListener("input", () => {
        formatarTelefone();
        atualizarEstadoBotaoSalvar(profissional);
    });
    modeloCampo.addEventListener("change", () => {
        porcentagemContainer.hidden = modeloCampo.value !== "personalizado";
        atualizarEstadoBotaoSalvar(profissional);
    });
    porcentagemCampo.addEventListener("input", () => atualizarEstadoBotaoSalvar(profissional));
})();
