(() => {
    const meses = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
    const anoAtual = String(new Date().getFullYear());
    const seletoresAno = [
        document.getElementById("ano-faturamento"),
        document.getElementById("ano-atendimentos")
    ];

    seletoresAno.forEach(seletor => {
        const opcao = document.createElement("option");
        opcao.value = anoAtual;
        opcao.textContent = anoAtual;
        seletor.appendChild(opcao);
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

    new Chart(document.getElementById("graficoFinanceiro"), {
        type: "bar",
        data: {
            labels: meses,
            datasets: [{
                label: "Faturamento",
                data: Array(12).fill(0),
                backgroundColor: "#c8a9eb",
                hoverBackgroundColor: "#7A4FC4",
                borderRadius: 6,
                maxBarThickness: 26,
                categoryPercentage: 0.72,
                barPercentage: 0.82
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

    const tipoPeriodo = document.getElementById("tipo-periodo");
    const seletorDia = document.getElementById("periodo-dia");
    const seletorSemana = document.getElementById("periodo-semana");
    const seletorMes = document.getElementById("periodo-mes");
    const seletorQuinzena = document.getElementById("parte-quinzena");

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
    }

    tipoPeriodo.addEventListener("change", atualizarCamposPeriodo);
    atualizarCamposPeriodo();
})();
