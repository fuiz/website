title: Se o Fuiz não funcionar
description: O que fazer se o Fuiz não funcionar: se ele está fora do ar, quais dispositivos servem e o que a rede da escola precisa liberar.
words: problema erro bug travou travando quebrado fora do ar caiu offline status lento carregando bloqueado firewall rede internet wifi wi-fi escola liberar desbloquear domínios proxy navegador requisitos chromebook ipad tablet notebook suporte contato servidor próprio

## Verificar se o Fuiz está fora do ar {#check-if-fuiz-is-down}

[status.fuiz.org](https://status.fuiz.org) mostra se o site, as partidas e as imagens estão funcionando.

## Quais dispositivos funcionam {#which-devices-work}

O Fuiz funciona no navegador de celulares, tablets e computadores. Use uma versão atualizada do Chrome, Edge, Firefox ou Safari. Cada jogador precisa de um dispositivo, mesmo em equipe.

## Se uma escola ou empresa bloquear o Fuiz {#if-a-school-or-company-blocks-fuiz}

Teste o Fuiz com os dados móveis. Se funcionar, é a rede que o bloqueia. Envie estes endereços a quem cuida da rede e peça que libere todos eles:

- `fuiz.org` é o site.
- `api.fuiz.org` faz as partidas funcionarem. Usa WebSockets seguros na porta 443.
- `corkboard.fuiz.org` tem as imagens durante uma partida.
- `api.openverse.org` e `upload.wikimedia.org` servem apenas para buscar imagens.

## Se um jogador não conseguir entrar {#if-a-player-can-t-join}

[Entrar em uma partida](/help/join) explica o que fazer quanto ao código, ao nome e à perda de conexão.

## Usar o Fuiz no próprio servidor {#run-fuiz-on-your-own-server}

Qualquer pessoa pode manter uma cópia do Fuiz. [O guia no GitLab](https://gitlab.com/fuiz/self-hosted) explica como fazer isso com o Docker.

## Escrever para nós {#write-to-us}

Se algo ainda não funciona, escreva para [info@fuiz.org](mailto:info@fuiz.org). Diga o que acontece e qual dispositivo e navegador você usa.
