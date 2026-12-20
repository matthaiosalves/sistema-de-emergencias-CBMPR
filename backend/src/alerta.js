// Avisa no canal quando o monitor para de funcionar, para o silêncio não parecer "sem ocorrências".
function criarAlerta({ avisar, limite = 5 }) {
    let seguidas = 0;
    let avisado = false;

    // O aviso pode falhar (Discord fora do ar); nesse caso o estado não muda e tenta no próximo ciclo.
    const tentar = async (texto) => {
        try {
            await avisar(texto);
            return true;
        } catch (erro) {
            console.error(`Não foi possível enviar o aviso: ${erro.message}`);
            return false;
        }
    };

    return {
        async falha(erro) {
            seguidas++;
            if (avisado || seguidas < limite) return;
            avisado = await tentar(
                `O monitoramento falhou em ${seguidas} tentativas seguidas e pode haver ocorrências não enviadas.\n` +
                    `Último erro: ${erro.message}`,
            );
        },
        async sucesso() {
            seguidas = 0;
            if (avisado) avisado = !(await tentar("O monitoramento voltou a funcionar."));
        },
    };
}

module.exports = { criarAlerta };
