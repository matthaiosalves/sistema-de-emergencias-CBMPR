// Configurações que o painel muda sem reiniciar: Discord (liga/desliga e URL) e intervalo da consulta.
// Ficam num arquivo do volume de dados; o que não estiver lá vale o que veio do .env.
const fs = require("fs");

const WEBHOOK = /^https:\/\/(?:(?:canary|ptb)\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/;
const MINIMO_S = 10;
const MAXIMO_S = 3600;

const recusar = (mensagem) => Object.assign(new Error(mensagem), { status: 400 });

function abrirConfiguracao({ arquivo, padrao }) {
    let salvo = {};
    if (arquivo && fs.existsSync(arquivo)) {
        try {
            salvo = JSON.parse(fs.readFileSync(arquivo, "utf8")) || {};
        } catch {
            salvo = {}; // arquivo estragado: valem os padrões
        }
    }

    const url = () => salvo.webhook ?? padrao.webhook ?? "";
    const ativo = () => Boolean(url()) && (salvo.discordAtivo ?? true);
    // Valor guardado fora da faixa (arquivo editado à mão) não vale: cai no padrão, que nunca é menor que o mínimo.
    const valido = (s) => Number.isInteger(s) && s >= MINIMO_S && s <= MAXIMO_S;
    const intervaloS = () => (valido(salvo.intervaloS) ? salvo.intervaloS : Math.max(MINIMO_S, padrao.intervaloS));

    function gravar() {
        if (!arquivo) return;
        // Temporário e renomeia, para não corromper se o processo cair; o arquivo guarda um segredo.
        fs.writeFileSync(`${arquivo}.tmp`, JSON.stringify(salvo), { mode: 0o600 });
        fs.renameSync(`${arquivo}.tmp`, arquivo);
    }

    return {
        // O que o monitor usa: vazio quando o envio está desligado.
        webhookAtivo: () => (ativo() ? url() : ""),
        webhook: url,
        intervaloMs: () => intervaloS() * 1000,
        // O que vai ao navegador: nunca a URL inteira.
        publico: () => ({
            discord: { ativo: ativo(), configurado: Boolean(url()), final: url().slice(-6) },
            intervaloS: intervaloS(),
            minimoS: MINIMO_S,
            maximoS: MAXIMO_S,
        }),
        salvar(pedido = {}) {
            const novo = { ...salvo };
            if ("webhook" in pedido) {
                const candidato = String(pedido.webhook ?? "").trim();
                if (candidato && !WEBHOOK.test(candidato)) {
                    throw recusar("Essa não parece uma URL de webhook do Discord (https://discord.com/api/webhooks/…).");
                }
                const tinha = Boolean(novo.webhook ?? padrao.webhook);
                novo.webhook = candidato;
                // Sem URL não há envio; a primeira URL que se cola já liga o Discord, a menos que se peça o contrário.
                if (!candidato) novo.discordAtivo = false;
                else if (!tinha && !("discordAtivo" in pedido)) novo.discordAtivo = true;
            }
            if ("discordAtivo" in pedido) {
                if (typeof pedido.discordAtivo !== "boolean") throw recusar("Informe ligado ou desligado.");
                if (pedido.discordAtivo && !(novo.webhook ?? padrao.webhook)) throw recusar("Informe a URL do webhook antes de ligar o Discord.");
                novo.discordAtivo = pedido.discordAtivo;
            }
            if ("intervaloS" in pedido) {
                const s = pedido.intervaloS;
                if (!Number.isInteger(s) || s < MINIMO_S || s > MAXIMO_S) throw recusar(`O intervalo precisa ser entre ${MINIMO_S} e ${MAXIMO_S} segundos.`);
                novo.intervaloS = s;
            }
            salvo = novo;
            gravar();
            return this.publico();
        },
    };
}

module.exports = { abrirConfiguracao, MINIMO_S, MAXIMO_S };
