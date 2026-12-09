export function mostrarData() {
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


export function formatarTelefone(campo) {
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