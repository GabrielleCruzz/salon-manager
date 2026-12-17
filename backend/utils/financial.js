function conversaoCentavos(valor) {
    const valorTexto = String(valor);

    if (!/^-?\d+(\.\d{1,2})?$/.test(valorTexto)) {
        throw new Error('Valor monetário inválido.');
    }

    const [reais, centavos = ''] = valorTexto.split('.');

    const valorEmCentavos =
        Number(reais) * 100 +
        Number(centavos.padEnd(2, '0'));

    if (!Number.isSafeInteger(valorEmCentavos)) {
        throw new Error('Valor monetário fora do limite permitido.');
    }

    return valorEmCentavos;
}

function conversaoValor(centavos) {
    const reais = Math.floor(Math.abs(centavos) / 100);
    const parteCentavos = Math.abs(centavos) % 100;

    const sinal = centavos < 0 ? '-' : '';

    return `${sinal}${reais}.${String(parteCentavos).padStart(2, '0')}`;
}

export { conversaoCentavos, conversaoValor };