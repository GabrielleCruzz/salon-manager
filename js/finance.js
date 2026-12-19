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

    // Armazena a instância do gráfico de atendimentos concluídos
    const chartAtendimentos = new Chart(
        document.getElementById("graficoAtendimentos"), {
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

    // Armazena a instância do gráfico de faturamento líquido
    const chartFaturamentoLiquido = new Chart(
        document.getElementById("graficoRecebimentos"), {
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

    const valoresFormasPagamento = {
        pix: document.querySelector('[data-payment-filter="pix"] strong'),
        dinheiro: document.querySelector('[data-payment-filter="dinheiro"] strong'),
        cartao_credito: document.querySelector('[data-payment-filter="cartao_credito"] strong'),
        cartao_debito: document.querySelector('[data-payment-filter="cartao_debito"] strong')
    };

    const totalRecebidoFormas = document.getElementById("total-recebido-formas");

    graficoPagamentos.hidden = true;

    // Armazena a instância do gráfico de formas de pagamento
    const chartPagamentos = new Chart(graficoPagamentos, {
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

    // Botão para aplicar os filtros do resumo financeiro
    const botaoAplicarFiltrosPeriodo = document.getElementById("aplicar-filtros-periodo");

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


    // Filtro independente de recebimentos por forma de pagamento
    const tipoPeriodoPagamentos = document.getElementById("tipo-periodo-pagamentos");
    const seletorDiaPagamentos = document.getElementById("periodo-dia-pagamentos");
    const seletorSemanaPagamentos = document.getElementById("periodo-semana-pagamentos");
    const seletorMesPagamentos = document.getElementById("periodo-mes-pagamentos");
    const seletorQuinzenaPagamentos = document.getElementById("parte-quinzena-pagamentos");
    const inicioPersonalizadoPagamentos = document.getElementById("periodo-inicio-personalizado-pagamentos");
    const fimPersonalizadoPagamentos = document.getElementById("periodo-fim-personalizado-pagamentos");

    // Botão para aplicar os filtros das formas de pagamento
    const botaoAplicarFiltrosPagamentos = document.getElementById("aplicar-filtros-pagamentos");

    function atualizarCamposPeriodoPagamentos() {
        const tipo = tipoPeriodoPagamentos.value;

        document.getElementById("campo-dia-pagamentos").hidden = tipo !== "dia";
        seletorDiaPagamentos.hidden = tipo !== "dia";

        document.getElementById("campo-semana-pagamentos").hidden = tipo !== "semana";
        seletorSemanaPagamentos.hidden = tipo !== "semana";

        const usarMes = tipo === "mes" || tipo === "quinzena";

        document.getElementById("campo-mes-pagamentos").hidden = !usarMes;
        seletorMesPagamentos.hidden = !usarMes;

        document.getElementById("campo-parte-quinzena-pagamentos").hidden =
            tipo !== "quinzena";
        seletorQuinzenaPagamentos.hidden = tipo !== "quinzena";

        const usarPersonalizado = tipo === "personalizado";

        document.getElementById("campo-inicio-personalizado-pagamentos").hidden =
            !usarPersonalizado;
        inicioPersonalizadoPagamentos.hidden = !usarPersonalizado;

        document.getElementById("campo-fim-personalizado-pagamentos").hidden =
            !usarPersonalizado;
        fimPersonalizadoPagamentos.hidden = !usarPersonalizado;
    }

    function validarPeriodoPersonalizadoPagamentos() {
        fimPersonalizadoPagamentos.setCustomValidity(
            inicioPersonalizadoPagamentos.value &&
                fimPersonalizadoPagamentos.value &&
                fimPersonalizadoPagamentos.value < inicioPersonalizadoPagamentos.value
                ? "A data final deve ser igual ou posterior à data inicial."
                : ""
        );
    }

    // Define os valores iniciais dos campos
    const hojePagamentos = new Date();

    const dataHojePagamentos = [
        hojePagamentos.getFullYear(),
        String(hojePagamentos.getMonth() + 1).padStart(2, "0"),
        String(hojePagamentos.getDate()).padStart(2, "0")
    ].join("-");

    const mesAtualPagamentos = dataHojePagamentos.slice(0, 7);

    const quintaSemanaPagamentos = new Date(Date.UTC(
        hojePagamentos.getFullYear(),
        hojePagamentos.getMonth(),
        hojePagamentos.getDate()
    ));

    quintaSemanaPagamentos.setUTCDate(
        quintaSemanaPagamentos.getUTCDate() +
        4 -
        (quintaSemanaPagamentos.getUTCDay() || 7)
    );

    const anoSemanaPagamentos = quintaSemanaPagamentos.getUTCFullYear();

    const inicioAnoPagamentos = new Date(Date.UTC(anoSemanaPagamentos, 0, 1));

    const numeroSemanaPagamentos = Math.ceil(
        (((quintaSemanaPagamentos - inicioAnoPagamentos) / 86400000) + 1) / 7
    );

    seletorDiaPagamentos.value = dataHojePagamentos;
    seletorSemanaPagamentos.value =
        `${anoSemanaPagamentos}-W${String(numeroSemanaPagamentos).padStart(2, "0")}`;
    seletorMesPagamentos.value = mesAtualPagamentos;
    inicioPersonalizadoPagamentos.value = dataHojePagamentos;
    fimPersonalizadoPagamentos.value = dataHojePagamentos;

    tipoPeriodoPagamentos.addEventListener(
        "change",
        atualizarCamposPeriodoPagamentos
    );

    inicioPersonalizadoPagamentos.addEventListener(
        "change",
        validarPeriodoPersonalizadoPagamentos
    );

    fimPersonalizadoPagamentos.addEventListener(
        "change",
        validarPeriodoPersonalizadoPagamentos
    );

    atualizarCamposPeriodoPagamentos();

    // Converte os filtros selecionados em um intervalo de datas
    function obterPeriodoSelecionado(
        tipo,
        dia,
        semana,
        mes,
        quinzena,
        inicio,
        fim
    ) {
        if (tipo === "dia") {
            return {
                data_inicio: dia,
                data_fim: dia
            };
        }

        if (tipo === "semana") {
            const [ano, numeroSemana] = semana.split("-W").map(Number);

            const quatroDeJaneiro = new Date(Date.UTC(ano, 0, 4));

            const diaSemana = quatroDeJaneiro.getUTCDay() || 7;

            const segundaSemana = new Date(quatroDeJaneiro);

            segundaSemana.setUTCDate(
                quatroDeJaneiro.getUTCDate() - diaSemana + 1 +
                (numeroSemana - 1) * 7
            );

            const domingoSemana = new Date(segundaSemana);

            domingoSemana.setUTCDate(domingoSemana.getUTCDate() + 6);

            const formatarDataISO = data =>
                data.toISOString().slice(0, 10);

            return {
                data_inicio: formatarDataISO(segundaSemana),
                data_fim: formatarDataISO(domingoSemana)
            };
        }

        if (tipo === "mes" || tipo === "quinzena") {
            const [ano, numeroMes] = mes.split("-").map(Number);

            const ultimoDia = new Date(ano, numeroMes, 0).getDate();

            if (tipo === "mes") {
                return {
                    data_inicio: `${mes}-01`,
                    data_fim: `${mes}-${String(ultimoDia).padStart(2, "0")}`
                };
            }

            return quinzena === "primeira"
                ? {
                    data_inicio: `${mes}-01`,
                    data_fim: `${mes}-15`
                }
                : {
                    data_inicio: `${mes}-16`,
                    data_fim: `${mes}-${String(ultimoDia).padStart(2, "0")}`
                };
        }

        if (tipo === "personalizado") {
            return {
                data_inicio: inicio,
                data_fim: fim
            };
        }

        return null;
    }

    // Define os valores iniciais dos campos do resumo financeiro
    seletorDia.value = dataHojePagamentos;
    seletorSemana.value = seletorSemanaPagamentos.value;
    seletorMes.value = mesAtualPagamentos;
    seletorQuinzena.value =
        hojePagamentos.getDate() <= 15 ? "primeira" : "segunda";

    inicioPersonalizado.value = dataHojePagamentos;
    fimPersonalizado.value = dataHojePagamentos;

    const formularioHistorico = document.getElementById("filtros-historico-financeiro");
    const listaMovimentacoes = document.getElementById("lista-movimentacoes-financeiras");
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
    const totalRecebidoAcumulado = document.getElementById("total-recebido-acumulado");
    const saldoPendenteAcumulado = document.getElementById("saldo-pendente-acumulado");
    const devolucoesPendentesAcumulado = document.getElementById("devolucoes-pendentes-acumulado");

    const API_URL = "http://localhost:3000";

    async function atualizarCardsAcumulados() {
        try {
            const token = localStorage.getItem("salonManager.token.v1");

            const resposta = await fetch(`${API_URL}/financeiro/resumo`, {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });

            const dados = await resposta.json();

            if (!resposta.ok) {
                throw new Error(
                    dados.mensagem || "Erro ao consultar resumo financeiro."
                );
            }

            totalRecebidoAcumulado.textContent =
                formatarMoeda(dados.total_recebido);

            saldoPendenteAcumulado.textContent =
                formatarMoeda(dados.saldo_pendente);

        } catch (erro) {
            console.error("Erro ao atualizar cards acumulados:", erro);

            totalRecebidoAcumulado.textContent = "—";
            saldoPendenteAcumulado.textContent = "—";
        }
    }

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

    async function carregarMovimentacoes() {
        try {
            const token = localStorage.getItem("salonManager.token.v1");

            const parametros = new URLSearchParams();

            const filtros = [
                ["cliente", buscaHistoricoCliente.value.trim()],
                ["data_inicio", dataInicial.value],
                ["data_fim", dataFinal.value],
                ["tipo", tipoMovimentacao.value],
                ["forma_pagamento", formaPagamento.value],
            ];

            filtros.forEach(([nome, valor]) => {
                if (valor) parametros.set(nome, valor);
            });

            const resposta = await fetch(
                `${API_URL}/financeiro/movimentacoes?${parametros.toString()}`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            const dados = await resposta.json();

            if (!resposta.ok) {
                throw new Error(dados.mensagem || "Erro ao consultar movimentações.");
            }

            return dados;

        } catch (erro) {
            console.error("Erro ao carregar movimentações:", erro);
            throw erro;
        }
    }

    function renderizarMovimentacoes(dados) {
        listaMovimentacoes.innerHTML = "";

        if (!dados.movimentacoes || dados.movimentacoes.length === 0) {
            const linha = document.createElement("tr");
            const celula = document.createElement("td");

            celula.colSpan = 5;
            celula.classList.add("estado-tabela-financeira");
            celula.textContent = "Nenhuma movimentação financeira para exibir.";

            linha.appendChild(celula);
            listaMovimentacoes.appendChild(linha);

            return;
        }

        const formatadorData = new Intl.DateTimeFormat("pt-BR", {
            dateStyle: "short",
            timeStyle: "short"
        });

        const formatadorMoeda = new Intl.NumberFormat("pt-BR", {
            style: "currency",
            currency: "BRL"
        });

        const formasPagamento = {
            pix: "Pix",
            dinheiro: "Dinheiro",
            cartao_credito: "Cartão de crédito",
            cartao_debito: "Cartão de débito"
        };

        dados.movimentacoes.forEach(movimentacao => {
            const linha = document.createElement("tr");

            const data = formatadorData.format(
                new Date(movimentacao.data_movimentacao)
            );

            const valor = formatadorMoeda.format(
                Number(movimentacao.valor)
            );

            const valores = [
                data,
                movimentacao.cliente,
                movimentacao.tipo === "devolucao" ? "Devolução" : "Recebimento",
                movimentacao.tipo === "devolucao"
                    ? "—"
                    : formasPagamento[movimentacao.forma_pagamento] || "—",
                movimentacao.tipo === "devolucao" ? `- ${valor}` : valor
            ];

            valores.forEach(valorCelula => {
                const celula = document.createElement("td");
                celula.textContent = valorCelula;
                linha.appendChild(celula);
            });

            listaMovimentacoes.appendChild(linha);
        });
    }

    async function atualizarListaMovimentacoes() {
        try {
            const dados = await carregarMovimentacoes();

            renderizarMovimentacoes(dados);
            return true;

        } catch (erro) {
            console.error("Erro ao atualizar histórico financeiro:", erro);

            listaMovimentacoes.innerHTML = "";

            const linha = document.createElement("tr");
            const celula = document.createElement("td");

            celula.colSpan = 5;
            celula.classList.add("estado-tabela-financeira");
            celula.textContent = "Não foi possível carregar as movimentações.";

            linha.appendChild(celula);
            listaMovimentacoes.appendChild(linha);
            return false;
        }
    }

    // Consulta os dados das análises financeiras na API
    async function carregarAnalises(ano = anoAtual, periodoIndicadores = null, periodoPagamentos = null) {
        try {
            const token = localStorage.getItem("salonManager.token.v1");

            const parametros = new URLSearchParams();
            parametros.append("ano", ano);

            if (periodoIndicadores) {
                parametros.append("data_inicio", periodoIndicadores.data_inicio);
                parametros.append("data_fim", periodoIndicadores.data_fim);
            }

            if (periodoPagamentos) {
                parametros.append("pagamentos_data_inicio", periodoPagamentos.data_inicio);
                parametros.append("pagamentos_data_fim", periodoPagamentos.data_fim);
            }

            const resposta = await fetch(
                `${API_URL}/financeiro/analises?${parametros.toString()}`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            const dados = await resposta.json();

            if (!resposta.ok) {
                throw new Error(dados.mensagem || "Erro ao consultar análises financeiras.");
            }

            return dados;

        } catch (erro) {
            console.error("Erro ao carregar análises financeiras:", erro);
            throw erro;
        }
    }

    const indicadoresPeriodo = document.querySelectorAll(
        ".indicador-periodo strong"
    );

    // Atualiza os gráficos com os dados retornados pela API
    async function atualizarGraficosAnalises() {
        try {
            const dados = await carregarAnalises(seletoresAno[0].value);

            // Atualiza o gráfico de atendimentos concluídos
            chartAtendimentos.data.datasets[0].data =
                dados.graficos.atendimentos_concluidos.map(Number);

            chartAtendimentos.update();

            // Atualiza o gráfico de faturamento líquido
            chartFaturamentoLiquido.data.datasets[0].data =
                dados.graficos.faturamento_liquido.map(Number);

            chartFaturamentoLiquido.update();

        } catch (erro) {
            console.error("Erro ao atualizar gráficos financeiros:", erro);
        }
    }

    // Atualiza o gráfico de formas de pagamento conforme o período selecionado
    async function atualizarGraficoPagamentos() {
        try {
            validarPeriodoPersonalizadoPagamentos();

            const periodo = obterPeriodoSelecionado(
                tipoPeriodoPagamentos.value,
                seletorDiaPagamentos.value,
                seletorSemanaPagamentos.value,
                seletorMesPagamentos.value,
                seletorQuinzenaPagamentos.value,
                inicioPersonalizadoPagamentos.value,
                fimPersonalizadoPagamentos.value
            );

            const camposPeriodo = {
                dia: seletorDiaPagamentos,
                semana: seletorSemanaPagamentos,
                mes: seletorMesPagamentos,
                quinzena: seletorMesPagamentos,
                personalizado: inicioPersonalizadoPagamentos
            };

            const campoAtivo = camposPeriodo[tipoPeriodoPagamentos.value];

            if (!campoAtivo || !campoAtivo.value) {
                campoAtivo?.reportValidity();
                return;
            }

            if (
                tipoPeriodoPagamentos.value === "personalizado" &&
                (!inicioPersonalizadoPagamentos.value ||
                    !fimPersonalizadoPagamentos.value ||
                    fimPersonalizadoPagamentos.value < inicioPersonalizadoPagamentos.value)
            ) {
                inicioPersonalizadoPagamentos.reportValidity();
                fimPersonalizadoPagamentos.reportValidity();
                return;
            }

            const dados = await carregarAnalises(
                seletoresAno[0].value,
                null,
                periodo
            );

            const pagamentos = dados.formas_pagamento.valores;

            Object.entries(valoresFormasPagamento).forEach(([forma, elemento]) => {
                elemento.textContent = formatarMoeda(pagamentos[forma] ?? 0);
            });

            totalRecebidoFormas.textContent = formatarMoeda(
                dados.formas_pagamento.total_recebido
            );

            chartPagamentos.data.datasets[0].data = [
                Number(pagamentos.pix),
                Number(pagamentos.dinheiro),
                Number(pagamentos.cartao_credito),
                Number(pagamentos.cartao_debito)
            ];

            chartPagamentos.update();
            const possuiDados = chartPagamentos.data.datasets[0].data.some(
                valor => valor > 0
            );

            graficoPagamentos.hidden = !possuiDados;
            estadoGraficoPagamentos.hidden = possuiDados;

        } catch (erro) {
            console.error("Erro ao atualizar gráfico de pagamentos:", erro);
        }
    }

    function formatarMoeda(valor) {
        return Number(valor).toLocaleString("pt-BR", {
            style: "currency",
            currency: "BRL"
        });
    }

    function atualizarIndicadoresPeriodo(indicadores) {
        const valores = [
            formatarMoeda(indicadores.valor_servicos_realizados),
            formatarMoeda(indicadores.total_recebido),
            Number(indicadores.atendimentos_concluidos).toLocaleString("pt-BR"),
            formatarMoeda(indicadores.total_devolvido),
            formatarMoeda(indicadores.total_devolucoes_pendentes),
            formatarMoeda(indicadores.ticket_medio)
        ];

        if (indicadoresPeriodo.length !== valores.length) {
            console.error("A quantidade de indicadores no HTML está incorreta.");
            return;
        }

        indicadoresPeriodo.forEach((indicador, indice) => {
            indicador.textContent = valores[indice];
        });
    }

    async function atualizarResumoFinanceiro() {
        try {
            validarPeriodoPersonalizado();

            const periodo = obterPeriodoSelecionado(
                tipoPeriodo.value,
                seletorDia.value,
                seletorSemana.value,
                seletorMes.value,
                seletorQuinzena.value,
                inicioPersonalizado.value,
                fimPersonalizado.value
            );

            const camposPeriodo = {
                dia: seletorDia,
                semana: seletorSemana,
                mes: seletorMes,
                quinzena: seletorMes,
                personalizado: inicioPersonalizado
            };

            const campoAtivo = camposPeriodo[tipoPeriodo.value];

            if (!campoAtivo || !campoAtivo.value) {
                campoAtivo?.reportValidity();
                return;
            }

            if (!periodo) {
                console.error("Não foi possível obter o período selecionado.");
                return;
            }

            if (
                tipoPeriodo.value === "personalizado" &&
                (!inicioPersonalizado.value || !fimPersonalizado.value ||
                    fimPersonalizado.value < inicioPersonalizado.value)
            ) {
                inicioPersonalizado.reportValidity();
                fimPersonalizado.reportValidity();
                return;
            }

            const dados = await carregarAnalises(
                seletoresAno[0].value,
                periodo
            );

            atualizarIndicadoresPeriodo(dados.indicadores);

        } catch (erro) {
            console.error("Erro ao atualizar o resumo financeiro:", erro);
        }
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

        totalDevolucoesPendentes.textContent = formatarMoeda(dados.total_pendente);
        devolucoesPendentesAcumulado.textContent = formatarMoeda(dados.total_pendente);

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

        return fecharFiltros;
    }

    configurarToggleFiltros("btn-filtros-saldos", "filtros-saldos-pendentes");
    const fecharFiltrosHistorico = configurarToggleFiltros(
        "btn-filtros-historico",
        "filtros-historico-financeiro"
    );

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

    atualizarCardsAcumulados();
    atualizarListaSaldos();
    atualizarListaDevolucoes();
    atualizarListaMovimentacoes();

    // Atualiza os gráficos anuais quando o ano mudar
    seletoresAno[0].addEventListener("change", atualizarGraficosAnalises);

    // Aplica os filtros dos indicadores
    botaoAplicarFiltrosPeriodo.addEventListener(
        "click",
        atualizarResumoFinanceiro
    );

    // Aplica os filtros das formas de pagamento
    botaoAplicarFiltrosPagamentos.addEventListener(
        "click",
        atualizarGraficoPagamentos
    );

    // Carrega os dados iniciais
    atualizarGraficosAnalises();
    atualizarResumoFinanceiro();
    atualizarGraficoPagamentos();

    function atualizarFiltroFormaPagamento() {
        const usarFormaPagamento = tipoMovimentacao.value === "" ||
            tipoMovimentacao.value === "recebimento" ||
            tipoMovimentacao.value === "sinal";
        formaPagamento.disabled = !usarFormaPagamento;
        if (!usarFormaPagamento) formaPagamento.value = "";
    }

    function validarPeriodoHistorico() {
        dataInicial.setCustomValidity("");
        dataFinal.setCustomValidity("");

        if (dataInicial.value && !dataFinal.value) {
            dataFinal.setCustomValidity("Informe a data final para completar o período.");
        } else if (!dataInicial.value && dataFinal.value) {
            dataInicial.setCustomValidity("Informe a data inicial para completar o período.");
        } else if (dataFinal.value < dataInicial.value) {
            dataFinal.setCustomValidity("A data final não pode ser anterior à data inicial.");
        }
    }

    tipoMovimentacao.addEventListener("change", atualizarFiltroFormaPagamento);
    dataInicial.addEventListener("input", validarPeriodoHistorico);
    dataFinal.addEventListener("input", validarPeriodoHistorico);
    formularioHistorico.addEventListener("submit", async event => {
        event.preventDefault();
        validarPeriodoHistorico();
        if (!formularioHistorico.reportValidity()) return;

        if (await atualizarListaMovimentacoes()) {
            fecharFiltrosHistorico();
        }
    });
    limparFiltros.addEventListener("click", async () => {
        formularioHistorico.reset();
        dataInicial.setCustomValidity("");
        dataFinal.setCustomValidity("");
        atualizarFiltroFormaPagamento();
        await atualizarListaMovimentacoes();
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
