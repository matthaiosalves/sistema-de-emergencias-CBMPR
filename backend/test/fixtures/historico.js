// Histórico fictício: 60 dias completos (01/01 a 01/03/2026) e um pedaço de 02/03.
const linha = (dia, hora, municipio, natureza, vitimas_total = 0, gravidade = "") => ({
    dia, hora, municipio, natureza, vitimas_total, gravidade,
    endereco: "AVENIDA BRASIL, nº 100", veiculos: natureza.startsWith("Acidente") ? "Motocicleta - HONDA - CG, Cor: Preto" : "",
});

const linhas = [];
for (let i = 0; i <= 60; i++) {
    const data = new Date(Date.UTC(2026, 0, 1 + i));
    const dia = data.toISOString().slice(0, 10);
    const fimDeSemana = data.getUTCDay() % 6 === 0;
    linhas.push(linha(dia, 18, "CASCAVEL", "Incêndio - Vegetação", 1, fimDeSemana ? "Grave" : "Leve"));
    linhas.push(linha(dia, 7, "MARINGA", "Acidente de Transito - Colisão", 1, "Leve"));
    // Um dia fora do comum.
    if (dia === "2026-02-14") for (let k = 0; k < 9; k++) linhas.push(linha(dia, 18, "CASCAVEL", "APH - Problema clínico"));
}
linhas.push(linha("2026-01-05", 3, "CIDADE INVENTADA", "Busca e Salvamento - Animal", 1));

module.exports = linhas;
