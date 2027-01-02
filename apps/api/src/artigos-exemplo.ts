// Três artigos de exemplo, só para ver como o blog fica. A administração edita ou apaga depois.
export interface ArtigoExemplo {
  slug: string;
  titulo: string;
  resumo: string;
  autor: string;
  cor: string;
  referencias: string;
  corpo: string;
}

export const ARTIGOS_EXEMPLO: ArtigoExemplo[] = [
  {
    slug: 'exemplo-quando-deus-nos-ensina-a-esperar',
    titulo: 'Quando Deus nos ensina a esperar',
    resumo: 'Esperar não é perder tempo. Às vezes é o lugar onde a fé aprende a respirar.',
    autor: 'Keise',
    cor: '#75d9d2',
    referencias: 'Salmos 27\nIsaías 40',
    corpo: `>> Esperar em Deus não é ficar parado. É continuar caminhando sem a pressa de quem quer controlar o fim da estrada.

Existe uma espera que cansa e existe uma espera que cura. A primeira é a de quem olha o relógio o tempo todo. A segunda é a de quem aprendeu que **o tempo também pertence a Deus**.

Quando a resposta demora, a tentação é concluir que ela não virá. Mas a Bíblia mostra, muitas vezes, pessoas que ==esperaram anos== e descobriram depois que cada dia de silêncio estava preparando algo.

>>#b99af7 Deus nunca está atrasado. Ele só não tem o mesmo relógio que o nosso.

Hoje, experimente trocar a pergunta "quando?" por "o que o Senhor quer me ensinar enquanto isso?". Pode ser paciência, pode ser confiança, pode ser simplesmente ++descansar++.

Se o seu coração está apertado agora, abra a sua Bíblia, leia devagar um trecho e converse com Deus do jeito que você é. Ele ouve.

>>#d9e85b Que a sua espera seja cheia de presença, e não de ansiedade.`,
  },
  {
    slug: 'exemplo-um-capitulo-por-dia',
    titulo: 'Um capítulo por dia',
    resumo: 'Pouco, todos os dias, transforma mais do que muito, de vez em quando.',
    autor: 'Keise',
    cor: '#f6cbd9',
    referencias: 'Salmos 119\nJosué 1',
    corpo: `Ninguém termina a Bíblia de uma vez. Termina-se **um capítulo de cada vez**, em dias comuns, com sono, com pressa e, às vezes, sem vontade nenhuma.

>> Constância não é sentir vontade todos os dias. É voltar quando a vontade não veio.

Comece pequeno. Um capítulo, de manhã ou à noite, no ônibus ou antes de dormir. O importante é que vire ==um encontro==, e não uma tarefa.

Quando você perder um dia, não recomece do zero e nem se cobre. Apenas volte. A graça não conta as vezes em que você tropeçou; ela ++celebra++ o fato de você ter levantado.

>>#ffe49a Pouco, todos os dias, vale mais do que muito, de vez em quando.

Leia na sua Bíblia, registre aqui o que você leu e caminhe com quem ama a mesma jornada. Sem cobrança e sem pressa.`,
  },
  {
    slug: 'exemplo-gratidao-nas-coisas-pequenas',
    titulo: 'Gratidão nas coisas pequenas',
    resumo: 'O café quente, o abraço no fim do dia, o ônibus que chegou. Deus também está nos detalhes.',
    autor: 'Keise',
    cor: '#d4f3e5',
    referencias: '1 Tessalonicenses 5\nSalmos 103',
    corpo: `>>#75d9d2 A gratidão é o jeito mais simples de enxergar que Deus já estava ali.

Quase sempre procuramos Deus nos grandes acontecimentos. Mas ele também mora no **café quente da manhã**, na mensagem de alguém que lembrou de você, no ônibus que chegou na hora.

Tente hoje um exercício curto: antes de dormir, agradeça por ==três coisas pequenas==. Não precisam ser espirituais. Só precisam ser verdadeiras.

Com o tempo, algo muda. Os olhos se acostumam a ver o bem, e o coração fica mais leve, mesmo nos dias difíceis.

>>#f6cbd9 Quem agradece pelo pouco aprende a reconhecer o muito.

Que hoje você perceba pelo menos um detalhe de cuidado, e diga obrigada a quem cuida de você.`,
  },
];
