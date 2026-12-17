(() => {
    const meses = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
    const anoAtual = String(new Date().getFullYear());
    const seletoresAno = [
        document.getElementById("ano-analise-financeira")
    ];

    seletoresAno.forEach(seletor => {
        for (let ano = Number(anoAtual); ano >= Number(anoAtual) - 4; ano -= 1) {
            const opcao = document.createElement("option");
            opcao.value = String(ano);
            opcao.textContent = String(ano);
            seletor.appendChild(opcao);
        }
    });

    const opcoesComuns = {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { intersect: false, mode: "index" },
        plugins: {
            legend: { display: false },
            tooltip: { displayColors: false }
        },
        scales: {
            x: {
                grid: { display: false },
                ticks: {
                    color: "#8a82a0",
                    font: { size: window.matchMedia("(max-width: 560px)").matches ? 9 : 11 },
                    maxRotation: 0,
                    autoSkip: false
                }
            },
            y: {
                beginAtZero: true,
                grid: { color: "#f0edf4" },
                ticks: { color: "#8a82a0", precision: 0 }
            }
        }
    };

    new Chart(document.getElementById("graficoAtendimentos"), {
        type: "line",
        data: {
            labels: meses,
            datasets: [{
                label: "Atendimentos",
                data: Array(12).fill(0),
                borderColor: "#9b6bd3",
                backgroundColor: "rgba(205, 151, 241, 0.16)",
                tension: 0.32,
                fill: true,
                pointRadius: 3,
                pointHoverRadius: 6,
                pointBackgroundColor: "#9b6bd3"
            }]
        },
        options: opcoesComuns
    });

    new Chart(document.getElementById("graficoRecebimentos"), {
        type: "line",
        data: {
            labels: meses,
            datasets: [{
                label: "Recebimentos efetivos",
                data: Array(12).fill(0),
                borderColor: "#388b63",
                backgroundColor: "rgba(56, 139, 99, 0.12)",
                tension: 0.32,
                fill: true,
                pointRadius: 3,
                pointHoverRadius: 6,
                pointBackgroundColor: "#388b63"
            }]
        },
        options: {
            ...opcoesComuns,
            plugins: {
                ...opcoesComuns.plugins,
                tooltip: {
                    ...opcoesComuns.plugins.tooltip,
                    callbacks: {
                        label: contexto => contexto.raw.toLocaleString("pt-BR", {
                            style: "currency",
                            currency: "BRL"
                        })
                    }
                }
            },
            scales: {
                ...opcoesComuns.scales,
                y: {
                    ...opcoesComuns.scales.y,
                    ticks: {
                        ...opcoesComuns.scales.y.ticks,
                        callback: valor => `R$ ${Number(valor).toLocaleString("pt-BR")}`
                    }
                }
            }
        }
    });

    const graficoPagamentos = document.getElementById("graficoPagamentos");
    const estadoGraficoPagamentos = document.getElementById("estado-grafico-pagamentos");
    graficoPagamentos.hidden = true;

    new Chart(graficoPagamentos, {
        type: "doughnut",
        data: {
            labels: ["Pix", "Dinheiro", "Cartão de crédito", "Cartão de débito"],
            datasets: [{
                data: [0, 0, 0, 0],
                backgroundColor: ["#7a4fc4", "#56a879", "#d5a34d", "#7f9eb7"],
                borderColor: "#ffffff",
                borderWidth: 3,
                hoverOffset: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: "68%",
            plugins: {
                legend: { display: false },
                tooltip: {
                    displayColors: false,
                    callbacks: {
                        label: contexto => contexto.raw.toLocaleString("pt-BR", {
                            style: "currency",
                            currency: "BRL"
                        })
                    }
                }
            }
        }
    });

    estadoGraficoPagamentos.hidden = false;

    const tipoPeriodo = document.getElementById("tipo-periodo");
    const seletorDia = document.getElementById("periodo-dia");
    const seletorSemana = document.getElementById("periodo-semana");
    const seletorMes = document.getElementById("periodo-mes");
    const seletorQuinzena = document.getElementById("parte-quinzena");
    const inicioPersonalizado = document.getElementById("periodo-inicio-personalizado");
    const fimPersonalizado = document.getElementById("periodo-fim-personalizado");

    function atualizarCamposPeriodo() {
        const tipo = tipoPeriodo.value;
        document.getElementById("campo-dia").hidden = tipo !== "dia";
        seletorDia.hidden = tipo !== "dia";
        document.getElementById("campo-semana").hidden = tipo !== "semana";
        seletorSemana.hidden = tipo !== "semana";
        const usarMes = tipo === "mes" || tipo === "quinzena";
        document.getElementById("campo-mes").hidden = !usarMes;
        seletorMes.hidden = !usarMes;
        document.getElementById("campo-parte-quinzena").hidden = tipo !== "quinzena";
        seletorQuinzena.hidden = tipo !== "quinzena";
        const usarPersonalizado = tipo === "personalizado";
        document.getElementById("campo-inicio-personalizado").hidden = !usarPersonalizado;
        inicioPersonalizado.hidden = !usarPersonalizado;
        document.getElementById("campo-fim-personalizado").hidden = !usarPersonalizado;
        fimPersonalizado.hidden = !usarPersonalizado;
    }

    function validarPeriodoPersonalizado() {
        fimPersonalizado.setCustomValidity(
            inicioPersonalizado.value &&
                fimPersonalizado.value &&
                fimPersonalizado.value < inicioPersonalizado.value
                ? "A data final deve ser igual ou posterior à data inicial."
                : ""
        );
    }

    tipoPeriodo.addEventListener("change", atualizarCamposPeriodo);
    inicioPersonalizado.addEventListener("change", validarPeriodoPersonalizado);
    fimPersonalizado.addEventListener("change", validarPeriodoPersonalizado);
    atualizarCamposPeriodo();

    const formularioHistorico = document.getElementById("filtros-historico-financeiro");
    const tipoMovimentacao = document.getElementById("tipo-movimentacao");
    const formaPagamento = document.getElementById("forma-pagamento-financeiro");
    const dataInicial = document.getElementById("data-inicial-financeiro");
    const dataFinal = document.getElementById("data-final-financeiro");
    const buscaHistoricoCliente = document.getElementById("busca-historico-cliente");
    const limparFiltros = document.getElementById("limpar-filtros-financeiro");
    const filtrosSaldos = document.getElementById("filtros-saldos-pendentes");
    const limparFiltrosSaldos = document.getElementById("limpar-filtros-saldos");
    const buscaSaldos = document.getElementById("busca-saldos");
    const periodoSaldos = document.getElementById("periodo-saldos");
    const situacaoSaldos = document.getElementById("situacao-saldos");
    const listaSaldos = document.getElementById("lista-saldos-pendentes");
    const modeloPendencia = document.getElementById("modelo-pendencia-cliente");
    const totalPendente = document.querySelector("#saldos-pendentes .resumo-secao strong");
    const listaDevolucoesPendentes = document.getElementById("lista-devolucoes-pendentes");
    const listaDevolucoesRealizadas = document.getElementById("lista-devolucoes-realizadas");

    const modeloDevolucaoPendente = document.getElementById("modelo-devolucao-pendente");
    const modeloDevolucaoRealizada = document.getElementById("modelo-devolucao-realizada");
    const totalDevolucoesPendentes = document.querySelector("#devolucoes-pendentes .resumo-secao strong");

    const API_URL = "http://localhost:3000";

    async function carregarSaldos() {
        try {
            const token = localStorage.getItem("salonManager.token.v1");

            const parametros = new URLSearchParams();

            if (buscaSaldos.value.trim()) {
                parametros.append("busca", buscaSaldos.value.trim());
            }

            if (periodoSaldos.value) {
                parametros.append("periodo", periodoSaldos.value);
            }

            if (situacaoSaldos.value) {
                parametros.append("situacao", situacaoSaldos.value);
            }

            const resposta = await fetch(
                `${API_URL}/financeiro/saldos?${parametros.toString()}`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            const dados = await resposta.json();

            if (!resposta.ok) {
                throw new Error(dados.mensagem || "Erro ao consultar saldos.");
            }

            return dados;

        } catch (erro) {
            console.error("Erro ao carregar saldos pendentes:", erro);
            throw erro;
        }
    }

    async function carregarDevolucoes() {
        try {
            const token = localStorage.getItem("salonManager.token.v1");

            const resposta = await fetch(
                `${API_URL}/financeiro/devolucoes`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            const dados = await resposta.json();

            if (!resposta.ok) {
                throw new Error(dados.mensagem || "Erro ao consultar devoluções.");
            }

            return dados;

        } catch (erro) {
            console.error("Erro ao carregar devoluções:", erro);
            throw erro;
        }
    }

    function formatarMoeda(valor) {
        return Number(valor).toLocaleString("pt-BR", {
            style: "currency",
            currency: "BRL"
        });
    }

    function formatarData(data) {
        if (!data) return "—";

        const dataFormatada = String(data).slice(0, 10);
        const [ano, mes, dia] = dataFormatada.split("-");

        return `${dia}/${mes}/${ano}`;
    }

    function formatarHorario(horario) {
        return horario ? String(horario).slice(0, 5) : "";
    }

    // calcula há quantos dias a devolução está aguardando
    function calcularTempoEspera(data) {
        const dataCriacao = new Date(data);

        if (Number.isNaN(dataCriacao.getTime())) {
            return "—";
        }

        const dias = Math.floor(
            (Date.now() - dataCriacao.getTime()) / (1000 * 60 * 60 * 24)
        );

        if (dias <= 0) return "Hoje";

        return dias === 1 ? "1 dia" : `${dias} dias`;
    }

    function renderizarDevolucoes(dados) {
        listaDevolucoesPendentes.innerHTML = "";
        listaDevolucoesRealizadas.innerHTML = "";

        totalDevolucoesPendentes.textContent =
            formatarMoeda(dados.total_pendente);

        const pendentes = dados.devolucoes.filter(
            devolucao => devolucao.status === "pendente"
        );

        const realizadas = dados.devolucoes.filter(
            devolucao => devolucao.status === "realizada"
        );

        if (pendentes.length === 0) {
            listaDevolucoesPendentes.innerHTML = `
            <p class="estado-lista">
                Nenhuma devolução pendente.
            </p>
        `;
        }

        if (realizadas.length === 0) {
            listaDevolucoesRealizadas.innerHTML = `
            <p class="estado-lista">
                Nenhuma devolução realizada.
            </p>
        `;
        }

        pendentes.forEach(devolucao => {
            const elemento = modeloDevolucaoPendente.content.cloneNode(true);

            elemento.querySelector(".nome-cliente-financeiro").textContent =
                devolucao.nome_cliente;

            elemento.querySelector(".valor-devolucao").textContent =
                formatarMoeda(devolucao.valor);

            elemento.querySelector(".data-pendencia").textContent =
                formatarData(devolucao.data_criacao);

            elemento.querySelector(".tempo-espera").textContent =
                calcularTempoEspera(devolucao.data_criacao);

            listaDevolucoesPendentes.appendChild(elemento);
        });

        realizadas.forEach(devolucao => {
            const elemento = modeloDevolucaoRealizada.content.cloneNode(true);

            elemento.querySelector(".nome-cliente-financeiro").textContent =
                devolucao.nome_cliente;

            elemento.querySelector(".referencia-agendamento").textContent =
                `${formatarData(devolucao.data_agendamento)} · ${formatarHorario(devolucao.horario_inicio)}`;

            elemento.querySelector(".valor-devolucao").textContent =
                formatarMoeda(devolucao.valor);

            elemento.querySelector(".data-realizacao").textContent =
                formatarData(devolucao.data_devolucao);

            listaDevolucoesRealizadas.appendChild(elemento);
        });
    }

    async function atualizarListaDevolucoes() {
        try {
            const dados = await carregarDevolucoes();
            renderizarDevolucoes(dados);

        } catch (erro) {
            console.error("Erro ao atualizar lista de devoluções:", erro);

            listaDevolucoesPendentes.innerHTML = `
            <p class="estado-lista">
                Não foi possível carregar as devoluções.
            </p>
        `;

            listaDevolucoesRealizadas.innerHTML = `
            <p class="estado-lista">
                Não foi possível carregar as devoluções.
            </p>
        `;
        }
    }

    function renderizarSaldos(dados) {
        listaSaldos.innerHTML = "";

        totalPendente.textContent = formatarMoeda(dados.total_pendente);

        if (dados.saldos.length === 0) {
            listaSaldos.innerHTML = `
            <p class="estado-lista">
                Nenhuma pendência financeira para exibir.
            </p>
        `;
            return;
        }

        dados.saldos.forEach(conta => {
            const elemento = modeloPendencia.content.cloneNode(true);

            elemento.querySelector(".nome-cliente-financeiro").textContent =
                conta.nome_cliente;

            elemento.querySelector(".situacao-financeira").textContent =
                conta.status === "parcial" ? "Parcial" : "Pendente";

            elemento.querySelector(".descricao-servicos").textContent =
                conta.servicos || "Serviços não informados";

            elemento.querySelector(".data-agendamento").textContent =
                `${formatarData(conta.data_agendamento)} · ${formatarHorario(conta.horario_inicio)}`;

            elemento.querySelector(".ultimo-recebimento").textContent =
                formatarData(conta.ultimo_recebimento);

            elemento.querySelector(".valor-total-agendamento").textContent =
                formatarMoeda(conta.valor_total);

            elemento.querySelector(".valor-ja-recebido").textContent =
                formatarMoeda(conta.total_recebido);

            elemento.querySelector(".saldo-pendente").textContent =
                formatarMoeda(conta.saldo_pendente);

            listaSaldos.appendChild(elemento);
        });
    }

    async function atualizarListaSaldos() {
        try {
            const dados = await carregarSaldos();
            renderizarSaldos(dados);

        } catch (erro) {
            console.error("Erro ao atualizar lista de saldos:", erro);

            listaSaldos.innerHTML = `
            <p class="estado-lista">
                Não foi possível carregar as pendências financeiras.
            </p>
        `;
        }
    }

    function configurarToggleFiltros(buttonId, formId) {
        const button = document.getElementById(buttonId);
        const form = document.getElementById(formId);

        function fecharFiltros() {
            button.setAttribute("aria-expanded", "false");
            button.setAttribute(
                "aria-label",
                `Mostrar ${buttonId === "btn-filtros-saldos"
                    ? "filtros de saldos pendentes"
                    : "filtros do histórico financeiro"}`
            );
            form.hidden = true;
        }

        button.addEventListener("click", () => {
            const isOpen = button.getAttribute("aria-expanded") === "true";
            if (isOpen) {
                fecharFiltros();
                return;
            }

            button.setAttribute("aria-expanded", "true");
            button.setAttribute(
                "aria-label",
                `Ocultar ${buttonId === "btn-filtros-saldos"
                    ? "filtros de saldos pendentes"
                    : "filtros do histórico financeiro"}`
            );
            form.hidden = false;
        });

        document.addEventListener("click", event => {
            if (
                !form.hidden &&
                !button.contains(event.target) &&
                !form.contains(event.target)
            ) {
                fecharFiltros();
            }
        });

        document.addEventListener("keydown", event => {
            if (event.key === "Escape" && !form.hidden) {
                fecharFiltros();
                button.focus();
            }
        });
    }

    configurarToggleFiltros("btn-filtros-saldos", "filtros-saldos-pendentes");
    configurarToggleFiltros("btn-filtros-historico", "filtros-historico-financeiro");

    buscaSaldos.addEventListener("input", () => {
        atualizarListaSaldos();
    });

    periodoSaldos.addEventListener("change", () => {
        atualizarListaSaldos();
    });

    situacaoSaldos.addEventListener("change", () => {
        atualizarListaSaldos();
    });

    limparFiltrosSaldos.addEventListener("click", () => {
        filtrosSaldos.reset();
        atualizarListaSaldos();
    });

    atualizarListaSaldos();
    atualizarListaDevolucoes();

    function atualizarFiltroFormaPagamento() {
        const usarFormaPagamento = tipoMovimentacao.value === "" ||
            tipoMovimentacao.value === "recebimento" ||
            tipoMovimentacao.value === "sinal";
        formaPagamento.disabled = !usarFormaPagamento;
        if (!usarFormaPagamento) formaPagamento.value = "";
    }

    function validarPeriodoHistorico() {
        dataFinal.setCustomValidity(
            dataInicial.value && dataFinal.value && dataFinal.value < dataInicial.value
                ? "A data final deve ser igual ou posterior à data inicial."
                : ""
        );
    }

    tipoMovimentacao.addEventListener("change", atualizarFiltroFormaPagamento);
    dataInicial.addEventListener("change", validarPeriodoHistorico);
    dataFinal.addEventListener("change", validarPeriodoHistorico);
    formularioHistorico.addEventListener("submit", event => {
        event.preventDefault();
        validarPeriodoHistorico();
        formularioHistorico.reportValidity();
    });
    limparFiltros.addEventListener("click", () => {
        formularioHistorico.reset();
        dataFinal.setCustomValidity("");
        atualizarFiltroFormaPagamento();
    });

    document.querySelectorAll("[data-payment-filter]").forEach(button => {
        button.addEventListener("click", () => {
            document.querySelectorAll("[data-payment-filter]").forEach(item => {
                item.classList.toggle("ativo", item === button);
            });
            tipoMovimentacao.value = "recebimento";
            formaPagamento.value = button.dataset.paymentFilter;
            atualizarFiltroFormaPagamento();
            document.getElementById("historico-financeiro").scrollIntoView({
                behavior: "smooth",
                block: "start"
            });
            buscaHistoricoCliente.focus({ preventScroll: true });
        });
    });

    atualizarFiltroFormaPagamento();
})();
