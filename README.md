# Fluxo de TMA — Patologia

Site simples para **organizar o mapeamento de um papel de TMA** (Tissue Microarray)
foco a foco (core a core).

## O que faz

1. Você informa quantas **bolinhas na vertical** (linhas) e na **horizontal** (colunas) o papel de TMA tem.
2. O site monta o **esquema/mapa** com as bolinhas numeradas.
3. Ele **percorre foco a foco**, mostrando a **coordenada atual** (ex.: `A1`, `B2`),
   e você digita as informações de cada um.
4. O mapa vai sendo preenchido visualmente conforme você avança.
5. No fim você **exporta os dados** em CSV (para Excel) ou JSON.

## Recursos

- Escolha do rótulo das linhas: letras (A, B, C…) ou números.
- Ordem de percurso **linha por linha** ou **serpentina** (alternando o sentido — comum na leitura de TMA).
- Campos de informação **personalizáveis** (padrão: Identificação, Diagnóstico, Observações).
- Clique em qualquer bolinha do mapa para **pular direto** até ela.
- Botão **Pular** marca focos vazios/danificados.
- **Salvamento automático** no navegador (localStorage) — pode fechar e continuar depois.
- **Exportar CSV/JSON** e **importar JSON** para retomar em outra máquina.
- Atalho: tecle **Enter** num campo para salvar e ir ao próximo foco.

## Como usar

É um site estático, sem dependências. Basta abrir o `index.html` no navegador.

Para servir localmente (opcional):

```bash
python3 -m http.server 8000
# abra http://localhost:8000
```

## Privacidade

Nenhum dado sai do seu navegador. Tudo fica salvo localmente até você exportar
ou apagar. Não há servidor nem envio de informações.
