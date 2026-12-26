// Resultados fictícios do serviço de modelos.
const dias = (total) => Array.from({ length: 7 }, (_, i) => ({
    dia: `2026-03-0${i + 2}`, total: total + i, horas: Array.from({ length: 24 }, (_, h) => (h === 18 ? total / 4 : 1)),
}));

module.exports = {
    previsao: {
        geradoEm: "2026-03-02T08:00", teste: ["2026-01-01", "2026-03-01"], escolhido: "Gradient boosting",
        modelos: [
            { nome: "Média das 8 semanas", erroHora: 0.42, desvio: 1.38, erroDiaEstado: 31 },
            { nome: "Gradient boosting", erroHora: 0.41, desvio: 0.71, erroDiaEstado: 35 },
        ],
        horas: {
            colunas: ["codigo", "hora", "dia_semana", "mes", "media_semana", "semana_anterior", "media_28d", "feriado", "vespera"],
            regioes: {
                CASCAVEL: {
                    "2026-03-02": {
                        base: Array(24).fill(0.8),
                        efeitos: Array.from({ length: 24 }, (_, h) => (h === 18 ? [0, 2.5, 0.2, 0, 1.1, 0.3, 0.6, 0, 0] : [0, -0.1, 0, 0, 0.1, 0, 0, 0, 0])),
                        valores: Array.from({ length: 24 }, (_, h) => (h === 18 ? [4.2, 5, 3.1] : [1, 1, 1])),
                    },
                },
            },
        },
        explicacao: {
            "2026-03-02": { base: 300, total: 305, tipico: 300, fatores: [{ nome: "Chuva", efeito: 3 }, { nome: "Dia da semana", efeito: 2 }] },
            "2026-03-03": { base: 300, total: 306, tipico: 300, fatores: [{ nome: "Feriado e emendas", efeito: -8 }, { nome: "Chuva", efeito: 14 }] },
        },
        grupos: {
            APH: { futuro: { "2026-03-02": 120, "2026-03-03": 118 }, erro: 9.1, media: 115.5 },
            "Acidente de Transito": { futuro: { "2026-03-02": 60, "2026-03-03": 55 }, erro: 7.2, media: 58 },
        },
        versao: { modelo: "diario-ridge-arvores-v4", meiaVidaDias: 365, alfaVies: 0.05, treinadoAte: "2026-03-01", dias: 2252 },
        avaliacao: {
            periodo: ["2025-03-02", "2026-03-01"],
            modelo: { erro: 26.7, vies: -3.3, erroPct: 8.4, acertos: 66, dias: 364 },
            referencias: [
                { nome: "Mesmo dia da semana (8 semanas)", erro: 31.4, vies: -1.8, erroPct: 10, acertos: 60, dias: 364 },
                { nome: "Média dos últimos 7 dias", erro: 33.4, vies: -0.5, erroPct: 10.7, acertos: 59, dias: 364 },
                { nome: "Igual à semana passada", erro: 41.5, vies: -0.8, erroPct: 13.2, acertos: 47, dias: 364 },
            ],
            melhorReferencia: "Mesmo dia da semana (8 semanas)",
            ganhoPct: 15,
            calibracao: { nominal: 80, dias: 334, observado: 76.3, abaixo: 11.1, acima: 12.6 },
            segmentos: [
                { grupo: "Dia da semana", nome: "terça-feira", dias: 52, erro: 25, vies: -14.2 },
                { grupo: "Tipo de dia", nome: "Feriado", dias: 13, erro: 39, vies: 1.1 },
                { grupo: "Movimento do dia", nome: "Dias mais movimentados", dias: 91, erro: 33.3, vies: -29.3 },
            ],
        },
        saude: { nivel: "alerta", erroRecente: 41.2, erroTeste: 26.4, acertosRecentes: 21, dias: 14, base: "registradas" },
        horizontes: [1, 2, 3, 4, 5, 6, 7].map((h) => ({
            h, dias: 180, erro: [22.6, 23.4, 24.5, 25.1, 24.9, 28.1, 29.7][h - 1], vies: 2, erroSimples: 31.5, baixo: -0.11, alto: 0.12 + h * 0.003,
            ganhoPct: [28, 26, 22, 20, 21, 5, 1][h - 1], largura: 70 + h, correcao: h >= 6 ? 9.5 : 0, erroSemCorrecao: h >= 6 ? 30 : null,
        })),
        gravidade: {
            graves: [{ dia: "2026-03-02", esperado: 6.4, min: 3, max: 10, chance: 0.998 }, { dia: "2026-03-03", esperado: 5.1, min: 2, max: 8, chance: 0.994 }],
            obitos: [{ dia: "2026-03-02", esperado: 0.62, min: 0, max: 1, chance: 0.462 }, { dia: "2026-03-03", esperado: 0.55, min: 0, max: 1, chance: 0.423 }],
            taxas: { graves: 2.1, obitos: 0.2 },
            avaliacao: { graves: { dias: 90, erroModelo: 2.1, erroSimples: 2.4, dentroDaFaixa: 81.1, mediaReal: 6 }, obitos: { dias: 90, erroModelo: 0.7, erroSimples: 0.8, dentroDaFaixa: 90, mediaReal: 0.6 } },
        },
        intervalos: { "2026-03-02": [270, 335], "2026-03-03": [268, 340] },
        alertas: [{ dia: "2026-03-03", pct: 18, nivel: "alto", fatores: [{ nome: "Chuva", efeito: 14 }] }],
        conferencia: [
            { dia: "2026-03-01", previsto: 290, real: 300, diferenca: -10, acertou: true, simulada: false },
            { dia: "2026-02-28", previsto: 400, real: 300, diferenca: 100, acertou: false, simulada: true },
            { dia: "2026-02-27", previsto: 380, real: 192, diferenca: 188, acertou: null, simulada: false, incompleto: 10 },
        ],
        passado: {
            "2026-02-28": {
                previsto: 395, comTempoReal: 395, efeitoTempo: 0, tipico: 300, tempo: { chuva: { previsto: 0, real: 0 } },
                fatores: [], grupos: [], cidades: [],
            },
            "2026-03-01": {
                previsto: 290, comTempoReal: 304, efeitoTempo: 14, tipico: 280,
                tempo: { chuva: { previsto: 2, real: 18 }, temperatura: { previsto: 27, real: 28.5 }, rajada: { previsto: 30, real: 42 } },
                fatores: [{ nome: "Dia da semana", detalhe: "domingo", efeito: -12.4, nivel: false }, { nome: "Chuva prevista", detalhe: "2,0 mm", efeito: 3.1, nivel: false }],
                grupos: [{ nome: "APH", real: 130, normal: 112 }, { nome: "Incêndio", real: 6, normal: 11 }],
                cidades: [{ nome: "CURITIBA", real: 60, normal: 50 }, { nome: "LONDRINA", real: 8, normal: 14 }],
                tipos: [{ nome: "APH", real: 130, normal: 112 }, { nome: "Acidente de Transito", real: 70, normal: 65 }, { nome: "Incêndio", real: 6, normal: 11 }],
            },
        },
        cidades: {
            periodo: ["2026-01-31", "2026-03-01"],
            resumo: [
                { nome: "DEMAIS", dias: 30, porDia: 88, erro: 9, vies: 1, erroSimples: 8, ganhoPct: -13, dentroDaFaixa: 55 },
                { nome: "CASCAVEL", dias: 30, porDia: 20.4, erro: 3.1, vies: -0.4, erroSimples: 4.2, ganhoPct: 26, dentroDaFaixa: 70 },
            ],
            conferencia: {
                CASCAVEL: [
                    { dia: "2026-03-01", previsto: 21, real: 20, diferenca: 1, acertou: true, simulada: false, min: 15, max: 27 },
                    { dia: "2026-02-28", previsto: 15, real: 22, diferenca: -7, acertou: false, simulada: true, min: 10, max: 20 },
                ],
                DEMAIS: [{ dia: "2026-03-01", previsto: 90, real: 88, diferenca: 2, acertou: true, simulada: false, min: 78, max: 102 }],
            },
        },
        regioes: { PARANA: dias(300), CASCAVEL: dias(20), DEMAIS: dias(90) },
    },
    cobertura: {
        geradoEm: "2026-03-02T08:00", periodo: ["2025-03-02", "2026-03-01"], raios: [20, 30], maximo: 3, total: 1000, estradas: true, atual: {
            bases: ["TOLEDO"], pct: { 20: 10, 30: 10 }, otimo: { 20: 60, 30: 60 },
            descobertas: {
                20: [{ nome: "CURITIBA", atendimentos: 600, km: 480 }, { nome: "CASCAVEL", atendimentos: 300, km: 47 }],
                30: [{ nome: "CURITIBA", atendimentos: 600, km: 480 }, { nome: "CASCAVEL", atendimentos: 300, km: 47 }],
            },
        }, semCoordenada: 0,
        validacao: { dias: 60, bases: 1, raios: { 20: { bases: ["CURITIBA"], passado: 60, recente: 55, otimoRecente: 58, perda: 3 }, 30: { bases: ["CURITIBA"], passado: 60, recente: 58.2, otimoRecente: 58.4, perda: 0.2 } } },
        locais: { CURITIBA: [-25.43, -49.27, 600], CASCAVEL: [-24.95, -53.46, 300], TOLEDO: [-24.72, -53.74, 100] },
        cenarios: {
            20: { 1: { bases: ["CURITIBA"], pct: 60 }, 2: { bases: ["CURITIBA", "CASCAVEL"], pct: 90 }, 3: { bases: ["CURITIBA", "CASCAVEL", "TOLEDO"], pct: 100 } },
            30: { 1: { bases: ["CURITIBA"], pct: 60 }, 2: { bases: ["CURITIBA", "CASCAVEL"], pct: 100 }, 3: { bases: ["CURITIBA", "CASCAVEL"], pct: 100 } },
        },
    },
};
